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
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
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
  await Promise.all([guest.goto(invite),other.goto(english.href)]);
  assert.equal(await other.locator('html').getAttribute('lang'),'en');
  for (const page of [guest,other]) {
    await tab(page,'characters');
    await page.locator('#hero-player-name').waitFor();
  }
  for(const page of [guest,other,master]) await tab(page,'chat');
  const chat=guest.locator('.vtt-chat');
  await chat.locator('[data-profile]').waitFor();
  await other.locator('.vtt-chat [data-profile]').waitFor();
  await chat.locator('li').getByText('earlier public message').waitFor();
  assert.doesNotMatch(await chat.locator('ol').innerText(),/earlier protected message/);
  await chat.locator('[name=message]').fill('public-before');
  await chat.locator('[data-message] button').click();
  for (const page of [master,other]) await page.getByText('public-before',{exact:false}).first().waitFor();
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
  await tab(master,'hexcrawl');
  await clickVttNeighbor(master,2);
  await master.locator('[data-vtt-confirm]').click();
  await tab(master,'chat');
  const movement = /\(0, 1\) → \(0, 0\)/;
  const hostChat=master.locator('.vtt-chat');
  await hostChat.locator('li').filter({hasText:movement}).waitFor();
  for(let i=0;i<42;i++){
    await hostChat.locator('[name=message]').fill('1d6+'+(10+i));
    await hostChat.locator('[data-message] button').click();
  }
  for (const page of [guest,master,other]) {
    const box=page.locator('.vtt-chat'), history=box.locator('[data-game-history]');
    const act=el=>page===guest?el.tap():el.click();
    const moved=box.locator('li').filter({hasText:movement});
    const roll=box.locator('li').filter({hasText:'2d6+23'});
    const draft=box.locator('[name=message]');
    const last=box.locator('li').filter({hasText:'1d6+51'});
    await last.waitFor();
    await draft.fill('unsent');
    console.log(page.viewportSize(),await history.innerText(),await page.locator('[role=tab][data-vtt-tab]').allInnerTexts());
    console.log('visible',await moved.evaluate(e=>e.getBoundingClientRect().bottom>e.closest('ol').getBoundingClientRect().top));
    await act(history);
    await last.waitFor();
    const idle=()=>box.locator('ol[aria-busy]').waitFor({state:'detached'});
    await idle();
    console.log('initial',await box.locator('li').count(),await moved.count(),await roll.count());
    assert.equal(await moved.count()+await roll.count(),0);
    const field=box.getByLabel(/^(Искать по|Search by)$/);
    const query=box.getByLabel(/^(Поиск в истории|Search history)$/);
    const find=box.getByRole('button',{name:/^(Найти|Find)$/});
    console.log('mode',await field.inputValue(),await query.getAttribute('placeholder'));
    if(page===guest){
      const log=await box.locator('ol').boundingBox(),top=await history.boundingBox();
      console.log('list height vs tools',log.height,log.y-top.y,'overflow',await box.evaluate(e=>e.scrollWidth-e.clientWidth));
      await box.screenshot({path:'/tmp/search-portrait.png'});
    }
    await act(query); await query.fill('0,1'); await act(find);
    await idle();console.log('results',await box.locator('li').count(),(await box.locator('ol').innerText()).slice(0,125));
    await moved.waitFor();
    console.log('match',await moved.innerText(),await moved.boundingBox(),await query.boundingBox());
    if(page===guest){
      await page.setViewportSize({width:844,height:390});
      console.log('landscape',await moved.boundingBox(),await query.boundingBox(),await find.boundingBox());
      await page.setViewportSize({width:390,height:844});
    }
    await query.fill('2d6+23'); await act(find);
    await box.getByText(/^(Совпадений нет|No matches)$/).waitFor();
    console.log('formula miss',await query.inputValue());
    await query.fill(speaker);
    await field.selectOption('actor'); await idle();
    console.log('retained',await query.inputValue()===speaker);
    await field.selectOption('place'); await idle();
    await act(history); await last.waitFor();
    await act(history); await idle();
    console.log('reopen mode',await field.inputValue());
    assert.equal(await field.inputValue(),'place');
    await field.selectOption('actor'); await idle();
    await act(query); await query.fill(speaker); await act(find); await roll.waitFor();
    console.log('actor',await roll.innerText(),await box.locator('li').count());
    if(page===other)assert.doesNotMatch(await box.innerText(),/2d6\+37|1d17\+43/);
    await act(history); await last.waitFor();
    assert.equal(await draft.inputValue(),'unsent');
    console.log('returned, draft OK');
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
