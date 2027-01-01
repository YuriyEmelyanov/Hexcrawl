import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex = {q:0,r:1};
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
async function openPage(viewport, hasTouch = false) {
  const context = await browser.newContext({viewport,hasTouch});
  await loopback.attach(context);
  return context.newPage();
}
try {
  const [master, guest, other] = await Promise.all([
    openPage({width:1363,height:936}),openPage({width:390,height:844},true),openPage({width:1100,height:800})
  ]);
  for (const page of [master,guest,other]) page.setDefaultTimeout(15000);
  await master.goto(origin);
  await master.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  await master.locator('input[type=file]').first().setInputFiles({name:'workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
  await tab(master,'settings');
  const invite = await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  assert.ok(invite);
  const english = new URL(invite);
  english.searchParams.set('lang','en');
  await guest.goto(origin);
  const host = new URLSearchParams(new URL(invite).hash.slice(1)).get('host');
  await guest.evaluate(async scope => {
    const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(scope));
    const cacheKey = 'hexcrawl-chat:' + Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
    const message = {kind:'message',role:'player',at:Date.now()};
    localStorage.setItem(cacheKey,JSON.stringify({events:[
      {...message,sequence:1,text:'earlier public message'},
      {...message,sequence:2,text:'earlier protected message',visibility:'gm'}
    ]}));
  },host);
  // A second guest's registration redraws the first guest's map. Keyboard
  // focus must stay on the same authorized marker, not fall back to body.
  await guest.goto(invite);
  const firstMarker=guest.locator('[data-poi="0,1"][role=button]');
  await firstMarker.waitFor();
  await tab(guest,'chat');
  await firstMarker.focus();
  await guest.evaluate(() => {window.firstFocusedPoi=document.activeElement;});
  await other.goto(english.href);
  await other.locator('#hero-player-name').filter({hasText:/^(Вы: |You: ).+/}).waitFor({state:'attached'});
  await guest.waitForFunction(() => !window.firstFocusedPoi.isConnected);
  assert.equal(await firstMarker.evaluate(element => document.activeElement === element),true);
  await guest.keyboard.press('Enter');
  await guest.locator('#personal-note:focus').waitFor();
  assert.equal(await other.locator('html').getAttribute('lang'),'en');
  for (const page of [guest,other]) {
    const marker = page.locator('[data-poi="0,1"][role=button]');
    await marker.waitFor();
    const typeLabel = page === other ? 'Monastery' : 'Монастырь';
    assert.equal(await marker.getAttribute('aria-label'),typeLabel);
    assert.equal(await marker.locator('image').getAttribute('aria-hidden'), 'true');
    await tab(page,'chat');
    await marker.press('Enter');
    await page.locator('#personal-note:focus').waitFor();
    assert.equal(await page.locator('#point-title').textContent(),typeLabel);
    assert.equal(await page.locator('[data-mark-kind=bridge]').first().getAttribute('aria-label'),
      page === other ? 'Bridge' : 'Мост');
    await tab(page,'characters');
    await page.locator('#hero-player-name').filter({hasText:/^(Вы: |You: ).+/}).waitFor({state:'attached'});
  }
  for(const page of [guest,other,master]) await tab(page,'chat');
  const chat=guest.locator('.vtt-chat');
  await guest.locator('#vtt-panel-settings [data-profile]:not([hidden])').waitFor({state:'attached'});
  await other.locator('#vtt-panel-settings [data-profile]:not([hidden])').waitFor({state:'attached'});
  await chat.locator('li').getByText('earlier public message').waitFor();
  assert.doesNotMatch(await chat.locator('ol').innerText(),/earlier protected message/);
  await guest.setViewportSize({width:320,height:640});
  const divider = guest.locator('.workspace-panel-grip');
  async function panelSize(key) {
    await divider.press(key);
    const actual = await guest.locator('.side-panel').evaluate(panel => panel.clientHeight);
    assert.equal(Number(await divider.getAttribute('aria-valuenow')), actual);
    return actual;
  }
  await divider.focus();
  const initial = await guest.locator('.side-panel').evaluate(panel => panel.clientHeight);
  assert.equal(Number(await divider.getAttribute('aria-valuenow')), initial);
  assert.equal(await panelSize('ArrowUp'), initial + 16);
  assert.equal(await panelSize('ArrowDown'), initial);
  await guest.setViewportSize({width:844,height:390});
  await guest.waitForFunction(() => document.querySelector('.workspace-panel-grip').getAttribute('aria-valuemax') === '254');
  assert.equal(await panelSize('Home'),140);
  assert.equal(await panelSize('End'),254);
  await guest.setViewportSize({width:320,height:640});
  await guest.waitForFunction(() => document.querySelector('.workspace-panel-grip').getAttribute('aria-valuemax') > 254);
  const maximum = await panelSize('End');
  assert.equal(maximum,Number(await divider.getAttribute('aria-valuemax')));
  assert.equal(await panelSize('ArrowDown'), maximum - 16);
  const minimum = await panelSize('Home');
  assert.equal(minimum,Number(await divider.getAttribute('aria-valuemin')));
  assert.equal(await panelSize('ArrowUp'), minimum + 16);
  await divider.dblclick();
  await chat.locator('[name=message]').fill('public-before');
  await guest.setViewportSize({width:320,height:334});
  await guest.waitForFunction(() => {
    const form = document.querySelector('.vtt-chat [data-message]');
    const rect = form.getBoundingClientRect();
    return rect.top >= form.closest('.side-panel').getBoundingClientRect().top && rect.bottom <= innerHeight;
  });
  assert.equal(await chat.locator('[name=message]').inputValue(),'public-before');
  // Send with a panned visual viewport and unchanged layout. A locator
  // click would scroll off-screen controls into view and hide this regression.
  await guest.setViewportSize({width:320,height:640});
  await chat.locator('[name=message]').focus();
  await guest.evaluate(() => {
    Object.defineProperties(visualViewport,{
      height:{configurable:true,value:320},
      offsetTop:{configurable:true,value:210}
    });
    visualViewport.dispatchEvent(new Event('resize'));
    visualViewport.dispatchEvent(new Event('scroll'));
  });
  // The keyboard simulation queues visual viewport and ResizeObserver layout
  // work. Sample a *settled* physical hit target across consecutive frames;
  // the previous single sample could be 56px above/below the eventual button.
  const send = await guest.waitForFunction(() => {
    const view = visualViewport;
    let point;
    for (const el of document.querySelectorAll('.vtt-chat [data-message] :is(input,button)')) {
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (el.disabled || r.top < view.offsetTop || r.bottom > view.offsetTop + view.height ||
          !el.contains(document.elementFromPoint(x,y))) {
        delete window.__privateHistoryTapSample;return false;
      }
      if (el.tagName === 'BUTTON') point = {x,y};
    }
    if(!point){delete window.__privateHistoryTapSample;return false;}
    const prior=window.__privateHistoryTapSample;
    const frames=prior?.x===point.x&&prior?.y===point.y?prior.frames+1:1;
    window.__privateHistoryTapSample={...point,frames};
    if(frames<5)return false;
    delete window.__privateHistoryTapSample;return point;
  });
  const {x,y} = await send.jsonValue();
  // Never scroll the locator into view or retry a missed send.
  assert.ok(await chat.locator('[data-message] button').evaluate((el,{x,y})=>!el.disabled&&el.contains(document.elementFromPoint(x,y)),{x,y}));
  await guest.touchscreen.tap(x,y);
  for (const page of [master,other]) await page.getByText('public-before',{exact:false}).first().waitFor();
  await guest.evaluate(() => {
    delete visualViewport.height;
    delete visualViewport.offsetTop;
    visualViewport.dispatchEvent(new Event('resize'));
  });
  await guest.setViewportSize({width:390,height:844});
  const speaker = await master.locator('.vtt-chat li').filter({hasText:'public-before'}).locator('strong').innerText();
  await chat.locator('[name=visibility]').selectOption('self');
  await chat.locator('[name=message]').fill('secret-note 2d6+37');
  await chat.locator('[data-message] button').click();
  await chat.locator('li').filter({hasText:'secret-note'}).waitFor();
  await chat.locator('[name=visibility]').selectOption('public');
  await chat.locator('[name=message]').fill('public-after');
  await chat.locator('[data-message] button').click();
  for (const page of [master,other]) {
    await page.getByText('public-after',{exact:false}).first().waitFor();
    assert.doesNotMatch(await page.locator('.vtt-chat').innerText(),/secret-note|2d6\+37/);
  }
  await chat.locator('[name=message]').fill('Shared archive 2d6+23');
  await chat.locator('[data-message] button').click();
  await other.locator('.vtt-chat li').filter({hasText:'Shared archive'}).waitFor();
  await chat.locator('[name=visibility]').selectOption('gm');
  await chat.locator('[name=message]').fill('GM archive 1d17+43');
  await chat.locator('[data-message] button').click();
  await master.locator('.vtt-chat li').filter({hasText:'GM archive'}).waitFor();
  // Reaching another audience does not mean the originating guest's poll
  // has merged the shared rows. Delayed authority events are ordered by
  // receipt time, so without this handshake they may arrive after the burst
  // and legitimately remain in the live cache instead of being evicted.
  await chat.locator('li').filter({hasText:'Shared archive'}).waitFor();
  await chat.locator('li').filter({hasText:'GM archive'}).waitFor();
  await chat.locator('[name=visibility]').selectOption('self');
  await chat.locator('[data-message]').evaluate(form=>{
    for(let i=0;i<150;i++){
      form.elements.message.value='1d6';
      form.elements.message.dispatchEvent(new Event('input',{bubbles:true}));
      form.requestSubmit();
    }
  });
  assert.equal(await chat.locator('li').count(),150);
  await chat.locator('[name=message]').fill('unsent');
  await guest.reload();
  await tab(guest,'chat');
  await chat.locator('li').first().waitFor();
  assert.doesNotMatch(await chat.locator('ol').innerText(),/secret-note|2d6\+37/);
  assert.equal(await chat.locator('li').filter({hasText:/2d6\+23|1d17\+43/}).count(),0,'shared archive rolls were evicted by the local burst');
  console.log('151 local rolls, first evicted from live feed after reload');
  const capture = async name=>{
    if(process.env.HISTORY_EVIDENCE) await guest.screenshot({path:process.env.HISTORY_EVIDENCE+'/'+name+'.jpg',quality:84});
  };
  await capture('current');
  const history=chat.locator('[data-game-history]');
  const openHistory = async box => {
    const field = box.getByRole('searchbox');
    await field.waitFor();
    await field.press('Enter');
    await box.locator('[data-game-history]').waitFor();
  };
  const pageBack = async box => {
    const list = box.locator(':scope > ol');
    const before = await list.locator(':scope > li').count();
    await list.evaluate(el=>{el.scrollTop=0;});
    await list.locator(':scope > li').nth(before).waitFor({state:'attached'});
    assert.ok(await list.evaluate(el=>el.scrollTop>0),'older page preserves visible rows');
  };
  await chat.getByRole('searchbox').waitFor();
  assert.equal(await chat.locator('.vtt-history-header > :visible').count(),1);
  assert.equal(await chat.locator('[data-earlier]').count(),0);
  await chat.locator('ol').evaluate(log=>{log.scrollTop=51;});
  const liveScroll = await chat.locator('ol').evaluate(log=>log.scrollTop);
  assert.ok(liveScroll > 0);
  await openHistory(chat);
  await chat.getByLabel(/^(Тип событий|Event type)$/).selectOption('private');
  const localQuery = chat.getByRole('searchbox');
  await localQuery.fill('2d6+37');
  await chat.locator('li').filter({hasText:'2d6+37'}).waitFor();
  assert.equal(await chat.locator('li').count(),1);
  await history.click();
  await openHistory(chat);
  await chat.getByLabel(/^(Тип событий|Event type)$/).selectOption('private');
  await chat.locator('li').nth(49).waitFor();
  for(let i=0;i<3;i++) await pageBack(chat);
  await chat.locator('li').nth(150).waitFor({state:'attached'});
  assert.equal(await chat.locator('li').count(),151);
  await chat.locator('li').first().scrollIntoViewIfNeeded();
  await capture('previous');
  assert.match(await chat.locator('li').first().innerText(),/2d6\+37/);
  assert.doesNotMatch(await chat.locator('ol').innerText(),/secret-note/);
  assert.equal(await chat.locator('[name=message]').inputValue(),'unsent');
  for(const page of [master,other]){
    assert.doesNotMatch(await page.locator('.vtt-chat').innerText(),/secret-note|2d6\+37/);
    await openHistory(page.locator('.vtt-chat'));
    await page.locator('.vtt-chat ol').getByText('2d6+23',{exact:false}).waitFor();
    assert.equal(await page.locator('.vtt-chat select').filter({has:page.locator('option[value=private]:enabled')}).count(),0);
    await page.locator('[data-game-history]').click();
  }
  await history.click();
  assert.equal(await chat.locator('li').count(),150);
  await guest.waitForTimeout(100);
  assert.equal(await chat.locator('ol').evaluate(log=>log.scrollTop),liveScroll);
  // The unfiltered feed must load older shared events without entering search.
  await pageBack(chat);
  assert.equal(await chat.locator('li').filter({hasText:'2d6+23'}).count(),1);
  assert.equal(await history.isVisible(),false);
  assert.equal(await chat.locator('[name=message]').inputValue(),'unsent');
  await capture('scrolled-live');
  const anchored = await chat.locator('ol').evaluate(el=>el.scrollTop);
  await other.locator('.vtt-chat [name=message]').fill('incoming during scroll');
  await other.locator('.vtt-chat [data-message] button').click();
  await guest.waitForFunction(()=>Object.keys(localStorage).some(key=>key.startsWith('hexcrawl-chat:') &&
    localStorage.getItem(key).includes('incoming during scroll')));
  assert.equal(await chat.locator('ol').evaluate(el=>el.scrollTop),anchored);
  assert.equal(await chat.locator('li').filter({hasText:'2d6+23'}).count(),1);
  await chat.locator('ol').evaluate(el=>{el.scrollTop=el.scrollHeight;});
  await chat.locator('li').filter({hasText:'incoming during scroll'}).waitFor();
  // No archive row may duplicate a recent event on the player's transport.
  await other.locator('.vtt-chat > ol').evaluate(el=>el.dispatchEvent(new WheelEvent('wheel',{deltaY:-100})));
  await other.locator('.vtt-chat > ol[aria-busy]').waitFor({state:'detached'});
  assert.equal(await other.locator('.vtt-chat li').filter({hasText:'2d6+23'}).count(),1);
  await guest.setViewportSize({width:320,height:640});
  await openHistory(chat);
  await chat.getByLabel(/^(Тип событий|Event type)$/).selectOption('private');
  await chat.locator('li').nth(50).waitFor({state:'detached'});
  await guest.waitForFunction(()=>document.querySelector('.vtt-chat [data-message]').getBoundingClientRect().bottom<=innerHeight);
  await capture('narrow');
  assert.equal(await chat.evaluate(el=>el.scrollWidth <= el.clientWidth),true);
  console.log('Private history restored, draft retained, text excluded, other guest and GM isolated.');
  await history.click();
  await tab(master,'hexcrawl');
  await clickVttNeighbor(master,2);
  await master.locator('[data-vtt-confirm]').click();
  await tab(master,'chat');
  const movement = /\(0, 1\) → \(0, 0\)/;
  const settledRows = box => box.locator(':scope > ol:not([aria-busy]) > li');
  for (const page of [master,guest,other]) {
    const box = page.locator('.vtt-chat');
    await openHistory(box);
    const chatTab = page.locator('[role=tab][data-vtt-tab=chat]');
    assert.equal(await chatTab.innerText(),'');
    assert.match(await chatTab.getAttribute('aria-label'),/^(Чат|Chat)$/);
    const kind = box.getByLabel(/^(Тип событий|Event type)$/);
    const moved = settledRows(box).filter({hasText:movement});
    await moved.waitFor();
    await settledRows(box).filter({hasText:'2d6+23'}).waitFor();
    assert.match(await settledRows(box).last().innerText(),movement);
    await kind.selectOption('movement');
    await settledRows(box).filter({hasText:movement}).and(box.locator('li:only-child')).waitFor();
    if(process.env.HISTORY_EVIDENCE && page === master){
      await page.screenshot({path:process.env.HISTORY_EVIDENCE+'/movement-desktop.jpg',quality:84});
    }
    if(process.env.HISTORY_EVIDENCE && page === guest) await capture('movement-mobile');
    await kind.selectOption('roll');
    await settledRows(box).filter({hasText:'2d6+23'}).waitFor();
    assert.doesNotMatch(await box.locator('ol').innerText(),/Shared archive|GM archive|secret-note|2d6\+37/);
    if (page === other) assert.equal(await box.locator('li').filter({hasText:'1d17+43'}).count(),0);
    else await settledRows(box).filter({hasText:'1d17+43'}).waitFor();
  }
  assert.equal(await chat.locator('[name=message]').inputValue(),'unsent');
  await capture('rolls-mobile');
  await chat.getByLabel(/^(Тип событий|Event type)$/).selectOption('all');
  const query = chat.getByRole('searchbox',{name:/^(Поиск в чате|Search chat)$/});
  assert.equal(await chat.locator('[data-history-filters]').count(),0);
  await query.fill('0,0');
  await query.press('Enter');
  // The preceding filter can briefly show the same movement before the
  // coordinate search replaces the list. Assert the settled list as one state.
  await settledRows(chat).filter({hasText:movement}).and(chat.locator('li:only-child')).waitFor();
  assert.equal(await chat.locator('[name=message]').inputValue(),'unsent');
  await capture('place-filter-320');
  await query.fill('несуществующее-мecто');
  await chat.getByText(/^(Совпадений нет|No matches)$/).waitFor();
  await query.press('Escape');
  assert.equal(await history.isVisible(),false);
  assert.equal(await query.inputValue(),'');
  await query.fill('несуществующее-мecто');
  await query.press('Enter');
  await chat.getByText(/^(Совпадений нет|No matches)$/).waitFor();
  await query.fill('');
  assert.equal(await history.isVisible(),false);
  await query.fill('несуществующее-мecто');
  await query.press('Enter');
  await chat.getByText(/^(Совпадений нет|No matches)$/).waitFor();
  await history.click();
  assert.equal(await query.inputValue(),'');
  await query.fill('2d6+23');
  await chat.locator('li').filter({hasText:'2d6+23'}).waitFor();
  await chat.getByLabel(/^(Тип событий|Event type)$/).selectOption('movement');
  await chat.getByText(/^(Совпадений нет|No matches)$/).waitFor();
  assert.equal(await query.inputValue(),'2d6+23');
  await chat.getByLabel(/^(Тип событий|Event type)$/).selectOption('all');
  await chat.locator('li').filter({hasText:'2d6+23'}).waitFor();
  await query.fill(speaker);
  await chat.locator('li').filter({hasText:'2d6+23'}).waitFor();
  assert.equal(await chat.locator('li').filter({hasText:movement}).count(),0);
  assert.equal(await chat.locator('[name=message]').inputValue(),'unsent');
  await history.click();
  loopback.dropNextResponse(request => request.view === 'game-history' && request.historyUntil == null);
  await openHistory(chat);
  await chat.getByRole('status').filter({hasText:/Загружаем историю|Loading history/}).waitFor();
  assert.equal(await history.isEnabled(),true,'return to chat stays available while history loads');
  await history.click();
  assert.equal(await chat.locator('[name=message]').inputValue(),'unsent');
  assert.equal(await chat.locator('ol[aria-busy]').count(),0);
  await guest.setViewportSize({width:640,height:360});
  assert.equal(await chat.evaluate(el=>el.scrollWidth <= el.clientWidth),true);
  await guest.setViewportSize({width:390,height:844});
  await chat.locator('[name=visibility]').selectOption('public');
  await chat.locator('[name=message]').fill('back from filter');
  await chat.locator('[data-message] button').click();
  await chat.locator('li').filter({hasText:'back from filter'}).waitFor();
  assert.equal(await history.isVisible(),false);
  await tab(other,'settings');
  const details = other.locator('#player-archive-actions');
  if (!await details.evaluate(node=>node.open)) await details.locator(':scope > summary').click();
  const [file] = await Promise.all([other.waitForEvent('download'),other.locator('#export-player-archive').click()]);
  assert.doesNotMatch(await readFile(await file.path(),'utf8'),/rollHistory|routeJournal|1d17\+43|secret-note|2d6\+37/);
  console.log('Combined and filtered history works on all three devices; sending returns to chat; guest export excludes archives.');

  await tab(master,'hexcrawl');
  await clickVttNeighbor(master,5);
  await master.locator('[data-vtt-confirm]:enabled').click();
  await master.locator('[data-vtt-party="0,1"]').waitFor({state:'attached'});
  await clickVttNeighbor(master,2);
  await master.locator('[data-vtt-confirm]:enabled').waitFor();
  await master.locator('polygon.hex[data-hex-key="0,-1"]:not(.candidate)').click();
  await master.locator('[data-vtt-confirm]:enabled').click();
  await master.locator('[data-vtt-party="0,-1"]').waitFor({state:'attached'});
  await guest.setViewportSize({width:320,height:640});
  for (const page of [master,guest,other]) {
    const box = page.locator('.vtt-chat');
    await tab(page,'chat');
    const toggle = box.locator('[data-game-history]');
    if (await toggle.isVisible()) await toggle.click();
    await box.locator('[name=message]').fill('route draft');
    await openHistory(box);
    const route = box.locator(':scope > ol > li > details').filter({hasText:'(0, 1) → (0, -1)'});
    const summary = route.locator('summary');
    await summary.waitFor();
    assert.equal(await route.count(),1);
    const steps = route.locator('ol > li');
    assert.equal(await steps.count(),2);
    assert.equal(await steps.first().isVisible(),false);
    assert.doesNotMatch(await summary.innerText(),/\(0, 1\) → \(0, 0\)/);
    if (page === guest) await summary.tap();
    else await summary.press('Enter');
    await steps.first().waitFor();
    const lines = await steps.allInnerTexts();
    assert.match(lines[0],/\(0, 1\) → \(0, 0\)/);
    assert.match(lines[1],/\(0, 0\) → \(0, -1\)/);
    if (page === guest) {
      assert.equal(await box.evaluate(el=>el.scrollWidth <= el.clientWidth),true);
      await capture('multi-route-320');
      await summary.tap();
    } else await summary.press('Space');
    assert.equal(await steps.first().isVisible(),false);
    await toggle.click();
    assert.equal(await box.locator('[name=message]').inputValue(),'route draft');
  }
  console.log('One two-step route opens and closes with keyboard or touch, preserving the draft in RU and EN.');

  await tab(master,'reference');
  const reference = master.locator('#vtt-panel-reference');
  await reference.locator('[data-vtt-reference-new-table]').click();
  const table = reference.locator('[data-vtt-reference-table-form]');
  const drawText = 'Результат проверки у мельницы';
  await table.getByLabel(/^(Название|Title)$/).fill('Проверка у мельницы');
  await table.getByLabel(/^(Конец диапазона|Range end)$/).fill('6');
  await table.getByLabel(/^(Текст|Text)$/).fill(drawText);
  await table.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
  await reference.locator('[data-vtt-reference-roll]').click();
  const result = reference.locator('[data-vtt-reference-result]');
  await result.getByText(/^(Только мастер|GM only)$/).waitFor();
  const face = (await result.innerText()).match(/([1-6]) · Результат проверки у мельницы/)?.[1];
  assert.ok(face);
  await tab(master,'chat');
  const masterChat = master.locator('.vtt-chat');
  await openHistory(masterChat);
  await masterChat.getByLabel(/^(Тип событий|Event type)$/).selectOption('roll');
  const masterDraw = masterChat.locator(':scope > ol > li').filter({hasText:drawText});
  // A chat poll can invalidate and reload the history after a new reference
  // draw or publication. showPage(true) intentionally clears rows while the
  // current audience's history is requested. Read the settled text and count
  // atomically, rather than across several potentially different pages.
  const settledDraw = async (page, present) => {
    const snapshot = await page.waitForFunction(({text, present})=>{
      const log = document.querySelector('.vtt-chat > ol');
      if (!log || log.hasAttribute('aria-busy') || !log.children.length) return null;
      const rows = [...log.children].filter(row=>row.textContent?.includes(text)).map(row=>row.innerText);
      return !present || rows.length ? rows : null;
    },{text:drawText,present});
    const rows = await snapshot.jsonValue();
    await snapshot.dispose();
    assert.equal(rows.length,present ? 1 : 0);
    if (present) assert.match(rows[0],new RegExp('1d6: '+face));
    return rows;
  };
  const privateDraw = await settledDraw(master,true);
  assert.match(privateDraw[0],/Закрытый|Private/);
  if(process.env.HISTORY_EVIDENCE) {
    await masterDraw.evaluate(row => row.scrollIntoView({block:'nearest'}));
    await master.screenshot({path:process.env.HISTORY_EVIDENCE+'/reference-private-desktop.jpg',quality:84});
  }
  await openHistory(chat);
  await settledDraw(guest,false);
  await tab(master,'reference');
  await reference.locator('[data-vtt-reference-publish]').click();
  const publishedDraw = await settledDraw(guest,true);
  assert.doesNotMatch(publishedDraw[0],/Закрытый|Private/);
  await capture('reference-public-320');
  console.log('A genuine reference draw is private in chat history, then appears once with original faces after publication.');

  // The target must be beyond the initial 30-row archive page.
  await history.click();
  await tab(master,'chat');
  await masterChat.locator('[data-game-history]').click();
  await masterChat.locator('[name=visibility]').selectOption('public');
  for(let i=10;i<42;i++) {
    await masterChat.locator('[name=message]').fill('1d6+'+i);
    await masterChat.locator('[data-message] button').click();
  }
  await chat.locator('li').filter({hasText:'1d6+41'}).waitFor();
  await openHistory(chat);
  await chat.locator('li').filter({hasText:'1d6+41'}).waitFor();
  assert.equal(await chat.locator('li').filter({hasText:'2d6+23'}).count(),0);
  assert.ok(await chat.locator('ol').first().evaluate(el=>el.clientHeight > el.parentElement.querySelector('.vtt-history-header').offsetHeight));
  await pageBack(chat);
  await chat.locator('li').filter({hasText:'2d6+23'}).waitFor();
  await history.click();
  await query.tap();
  await chat.getByLabel(/^(Тип событий|Event type)$/).waitFor();
  await query.fill(speaker);
  await chat.locator('li').filter({hasText:'2d6+23'}).waitFor();
  await query.fill('BACK from FILTER');
  await chat.locator('li').filter({hasText:'back from filter'}).waitFor();
  assert.equal(await chat.locator('li').count(),1);
  await history.click();
  assert.equal(await chat.locator('[name=message]').inputValue(),'route draft');
  console.log('Direct search finds an older roll and recent text without losing the draft.');

  const personalLink = async page => {
    await tab(page,'settings');
    const recovery=page.locator('details').filter({has:page.locator('#hero-access-export')});
    if(!await recovery.evaluate(node=>node.open))await recovery.locator(':scope > summary').click();
    const [download] = await Promise.all([page.waitForEvent('download'),page.locator('#hero-access-export').click()]);
    const {token} = JSON.parse(await readFile(await download.path()));
    const url = new URL(invite);
    const params = new URLSearchParams(url.hash.slice(1));
    params.set('hero-access',token);
    url.hash = params.toString();
    return url.href;
  };
  const [first,second] = await Promise.all([personalLink(guest),personalLink(other)]);
  const [originalPlayer,secondPlayer] = await Promise.all([guest,other].map(async page =>
    (await page.locator('#hero-player-name').textContent()).match(/\d+$/)[0]));
  assert.notEqual(originalPlayer,secondPlayer);
  const switched = await guest.context().newPage();
  await switched.goto(second);
  await tab(switched,'characters');
  await switched.locator('#hero-player-name').filter({hasText:new RegExp(secondPlayer+'$')}).waitFor({state:'attached'});
  await tab(switched,'chat');
  const switchedChat = switched.locator('.vtt-chat');
  const switchedLog = switchedChat.locator(':scope > ol');
  await switchedChat.getByRole('searchbox').fill('2d6+23');
  await switchedLog.getByText('2d6+23',{exact:false}).waitFor();
  assert.doesNotMatch(await switchedLog.innerText(),/2d6\+37|1d17\+43/);
  assert.equal(await switchedChat.locator('option[value=private]:enabled').count(),0);
  if(process.env.HISTORY_EVIDENCE) await switched.screenshot({path:process.env.HISTORY_EVIDENCE+'/second-identity.jpg',quality:84});

  await switched.goto(first);
  await tab(switched,'characters');
  await switched.locator('#hero-player-name').filter({hasText:new RegExp(originalPlayer+'$')}).waitFor({state:'attached'});
  await tab(switched,'chat');
  await switchedChat.getByRole('searchbox').fill('1d17+43');
  await switchedLog.getByText('1d17+43',{exact:false}).waitFor();
  assert.equal(await switchedChat.locator('[name=message]').inputValue(),'route draft');
  await switchedChat.locator('[data-game-history]').click();
  await switchedChat.getByRole('searchbox').tap();
  await switchedChat.getByLabel('Тип событий').selectOption('private');
  await switchedLog.locator('li').nth(49).waitFor();
  for(let i=0;i<3;i++) await pageBack(switchedChat);
  await switchedLog.getByText('2d6+37',{exact:false}).waitFor();
  if(process.env.HISTORY_EVIDENCE) await switched.screenshot({path:process.env.HISTORY_EVIDENCE+'/original-identity.jpg',quality:84});
  console.log('Personal-link switch A → B → A on the same browser isolates both private audiences and keeps the original draft.');
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
