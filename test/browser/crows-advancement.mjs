import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture({traceCommands:true});
const gmContext=await browser.newContext({viewport:{width:1363,height:936}});
const guestContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
await Promise.all([loopback.attach(gmContext),loopback.attach(guestContext)]);
const [gm,guest]=await Promise.all([gmContext.newPage(),guestContext.newPage()]);
for(const p of [gm,guest])p.setDefaultTimeout(16000);
const tab=(page,name)=>page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
const existing=()=>gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/});
const anchor='0,0';
async function roomInvite(){
  await tab(gm,'settings');
  return new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
}
try {
  const origin=server.resolvedUrls.local[0];
  const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
  fixture.ui.crowsEnabled=true;
  fixture.ui.selectedHex={q:0,r:0};

  await gm.addInitScript(()=>localStorage.setItem('hexcrawl-ui-language','ru'));
  await gm.goto(origin);
  await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  await gm.locator('input[type=file]').first().setInputFiles({name:'village.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await gm.locator('[data-selected-hex="0,0"]').waitFor({state:'attached'});
  await existing().click();
  await chooseVttStart(gm);
  const marker=()=>gm.locator(`[data-vtt-party="${anchor}"]`);
  await marker().waitFor({state:'attached'});
  const invite=await roomInvite();
  invite.searchParams.set('lang','ru');
  await guest.goto(invite.href);
  await tab(guest,'characters');
  await guest.locator('#hero-player-name').filter({hasText:/^Вы: .+/}).waitFor({state:'attached'});

  await guest.locator('.crow-create-menu .crow-create-toggle').click();
  await guest.getByRole('button',{name:'Сгенерировать',exact:true}).click();
  const tabHero=guest.locator('#assigned-heroes [data-crow-hero-tab][aria-pressed=true]');
  const name=await tabHero.textContent();
  const level=guest.locator('[data-crow-level]');
  await level.getByText('Уровень 1',{exact:true}).waitFor();
  assert.equal(await level.getAttribute('data-ready'),'false');
  const xp=guest.locator('[data-crow-field="crow.xp"]');
  async function setXP(value){
    await guest.locator('[data-crow-edit-field=xp]').click();
    await xp.fill(String(value));
    await xp.press('Enter');
    await guest.locator('[data-crow-edit-field=xp]').getByText(String(value),{exact:true}).waitFor();
  }
  const progress=guest.locator('.crow-progression-header');
  await guest.waitForFunction(()=>document.querySelector('[data-crow-level]')?.title==='До уровня 2 · 100 XP');
  assert.equal(await progress.locator('[data-crow-edit-field=xp]').count(),1);
  const effort=guest.locator('[data-crow-effort-pips]');
  await effort.locator('[data-available=true]').nth(1).waitFor();
  await effort.getByRole('button',{name:'Потратить одно Усилие',exact:true}).first().click();
  await effort.getByRole('button',{name:'Вернуть одно Усилие',exact:true}).waitFor();
  assert.equal(await effort.locator('[data-available=true]').count(),1);
  await effort.getByRole('button',{name:'Вернуть одно Усилие',exact:true}).click();
  await effort.locator('[data-available=true]').nth(1).waitFor();
  await setXP(99);
  assert.equal(await level.getAttribute('data-ready'),'false');
  await guest.waitForFunction(()=>document.querySelector('[data-crow-level]')?.title==='До уровня 2 · 1 XP');
  await setXP(100);
  await guest.locator('[data-crow-level][data-ready=true]').waitFor();
  const before=Number(await guest.locator('.crow-vital-stamina .crow-play-maximum').textContent());
  await level.click();
  await guest.getByText('Бонусы можно получить после отдыха.',{exact:true}).waitFor();
  const apply=guest.getByRole('button',{name:'Получить уровень 2',exact:true});
  assert.equal(await apply.count(),0);
  await guest.getByRole('button',{name:'Отдых завершён',exact:true}).click();
  const specialty=guest.getByRole('combobox',{name:'Новая специализация',exact:true});
  await specialty.waitFor();
  const selected=await specialty.locator('option[value]:not([value=""])').first().getAttribute('value');
  await specialty.selectOption(selected);
  await apply.click();
  await level.getByText('Уровень 2',{exact:true}).waitFor();
  assert.equal(await xp.inputValue(),'100');
  assert.equal(Number(await guest.locator('.crow-vital-stamina .crow-play-maximum').textContent()),before+2);
  assert.equal(await level.getAttribute('data-ready'),'false');
  await guest.reload();
  await tab(guest,'characters');
  await guest.getByRole('button',{name,exact:true}).click();
  await level.getByText('Уровень 2',{exact:true}).waitFor();
  assert.equal(await xp.inputValue(),'100','claim never debits cumulative experience');
  assert.equal(await effort.locator('[data-available=true]').count(),2);
  assert.equal(Number(await guest.locator('.crow-vital-stamina .crow-play-maximum').textContent()),before+2);
  await guest.locator('[data-section=about]').click();
  await guest.locator('[data-crow-expertise="'+selected+'"]').waitFor();
  await guest.locator('[data-section=sheet]').click();
  await setXP(2000);
  const spend=guest.locator('[data-crow-spent-xp]'),available=guest.locator('[data-crow-available-xp]');
  await spend.getByText('Потр. 0',{exact:true}).waitFor();
  await available.getByText(/2\s?000/).waitFor();
  const fits=await progress.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,rows:[...el.children].map(c=>Math.round(c.getBoundingClientRect().top))}));
  assert.ok(fits.scroll<=fits.width+2,JSON.stringify(fits));
  await available.tap();
  const dialog=guest.locator('.crow-trait-dialog[open]');
  await dialog.waitFor();
  const trees=dialog.locator('.crow-trait-tree-select');assert.equal(await trees.locator('option').count(),23);
  await trees.selectOption('alchemy');
  assert.equal(await dialog.locator('[data-crow-trait]').count(),12);
  const starter=dialog.locator('[data-crow-trait^="trait-alchemy-"][data-trait-status=rest]').first();
  const traitId=await starter.getAttribute('data-crow-trait');
  await starter.tap();
  assert.equal(await dialog.locator('[data-crow-trait-buy]').isDisabled(),true);
  await dialog.getByRole('button',{name:'Закрыть'}).tap();
  await level.tap();
  await guest.getByRole('button',{name:'Отдых завершён',exact:true}).tap();
  await available.tap();await trees.selectOption('alchemy');
  await dialog.locator('[data-crow-trait="'+traitId+'"]').tap();
  const buy=dialog.locator('[data-crow-trait-buy]');
  await buy.and(guest.locator('button:enabled')).waitFor();
  await buy.tap();
  await dialog.locator('[data-crow-trait="'+traitId+'"][data-trait-status=owned]').waitFor();
  assert.equal(await buy.count(),0);
  // Exact connected purchase from source graph; include regular or narrow spaces used by locales.
  const next=await dialog.locator('[data-crow-trait][data-trait-status=available]').evaluateAll(nodes=>nodes.find(n=>Number(n.textContent.replace(/[^0-9]/g,''))===1000)?.dataset.crowTrait);
  assert.ok(next,'linked 1000 XP trait unlocked');
  await dialog.locator('[data-crow-trait="'+next+'"]').tap();
  await dialog.locator('[data-crow-trait-buy]').tap();
  await dialog.locator('[data-crow-trait="'+next+'"][data-trait-status=owned]').waitFor();
  await dialog.getByRole('button',{name:'Закрыть'}).tap();
  assert.match(await spend.textContent(),/1\s?500/);
  assert.match(await available.textContent(),/500/);
  assert.equal(await xp.inputValue(),'2000');
  await level.getByText('Уровень 2',{exact:true}).waitFor();
  await guest.reload();await tab(guest,'characters');
  await guest.getByRole('button',{name,exact:true}).click();
  await spend.getByText(/1\s?500/).waitFor();
  // Reload must restore the purchased progression before switching sheet section.
  // Observe the active section separately so CI distinguishes a missed touch
  // from a persisted-trait regression. Keep the actual mobile touch gesture.
  await level.getByText('Уровень 2',{exact:true}).waitFor();
  await available.getByText(/500/).waitFor();
  assert.equal(await xp.inputValue(),'2000');
  const about=guest.locator('[data-section=about]');
  await guest.locator('[data-section=sheet][aria-pressed=true]').waitFor();
  await about.tap();
  await guest.locator('[data-section=about][aria-pressed=true]').waitFor();
  const known=guest.locator('[data-crow-known-traits]');
  await known.waitFor({state:'visible'});
  await known.getByText('Черты · 3',{exact:true}).waitFor();
  const learned=known.locator('.crow-trait-owned-row > summary');
  assert.equal(await learned.count(),3);
  assert.equal(await learned.filter({visible:true}).count(),3,'all learned trait names visible without expanding a tree');
  const firstDescription=known.locator('.crow-trait-owned-row').first().locator('p').first();
  assert.equal(await firstDescription.isVisible(),false);
  await learned.first().tap();
  await firstDescription.waitFor({state:'visible'});
  await known.getByRole('button',{name:'Деревья',exact:true}).tap();
  await dialog.waitFor();
  await dialog.getByRole('button',{name:/Закрыть/}).click();

  await guest.locator('[data-section=sheet]').tap();
  const refs=guest.locator('.crow-trait-effects');
  await refs.locator('[data-crow-play-reference="'+next+'"]').waitFor();
  assert.equal(await refs.locator('[data-crow-play-reference^=trait-]').count(),3);
  assert.equal(await refs.locator('[data-crow-play-reference^="benefit:"]').count(),1);
  assert.equal(await refs.locator('[data-crow-play-reference-detail]').count(),0);
  const traitChip=refs.locator('[data-crow-play-reference="'+next+'"]');
  const traitName=await traitChip.innerText();
  await traitChip.tap();
  const detail=refs.locator('[data-crow-play-reference-detail]');
  const text=await detail.locator('p').innerText();
  assert.ok(await refs.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'references fit the mobile sheet');
  assert.ok(text.length>20);
  await tab(gm,'chat');
  const gmChat=gm.locator('#vtt-panel-chat .vtt-chat li');
  assert.equal(await gmChat.filter({hasText:traitName}).count(),0,'inspection does not announce');
  await detail.locator('.crow-play-reference-send').tap();
  await detail.getByText('Отправлено',{exact:true}).waitFor();
  await gmChat.filter({hasText:traitName}).waitFor();
  assert.match(await gmChat.filter({hasText:traitName}).innerText(),/Черта/);
  assert.ok((await gmChat.filter({hasText:traitName}).innerText()).includes(text));
  const benefit=refs.locator('[data-crow-play-reference^="benefit:"]');
  const benefitName=await benefit.innerText();
  await benefit.tap();
  const benefitText=await detail.locator('p').innerText();
  await detail.locator('.crow-play-reference-send').tap();
  await detail.getByText('Отправлено',{exact:true}).waitFor();
  await gmChat.filter({hasText:'Выгода связи · '+benefitName}).waitFor();
  assert.ok((await gmChat.filter({hasText:'Выгода связи · '+benefitName}).innerText()).includes(benefitText));
  assert.equal(await xp.inputValue(),'2000');
  await spend.getByText(/1\s?500/).waitFor();
  // Player's public declarations are not transformed into dice rolls.
  await tab(guest,'chat');
  const guestChat=guest.locator('#vtt-panel-chat .vtt-chat li');
  await guestChat.filter({hasText:'Выгода связи · '+benefitName}).waitFor();
  assert.equal(await guestChat.filter({hasText:'Выгода связи · '+benefitName}).count(),1);

  console.log('Crows PT3 advancement: XP threshold/rest, level independent of spending, 23 trees, two linked purchases, persisted after guest reload, one-line accounting.');
} catch(error){
  console.error('Advancement failure diagnostics:',JSON.stringify({
    commands:loopback.commands,
    sheet:await guest.locator('.crow-play-sheet').evaluate(el=>({section:el.dataset.folioSection,
      traits:el.querySelector('[data-crow-known-traits]')?.textContent,
      traitsHidden:el.querySelector('[data-crow-known-traits]')?.hidden,
      spent:el.querySelector('[data-crow-spent-xp]')?.textContent,
      xp:el.querySelector('[data-crow-field=\"crow.xp\"]')?.value})).catch(()=>null)
  }));
  throw error;
} finally {
  await browser.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
