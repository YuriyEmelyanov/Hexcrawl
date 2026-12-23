import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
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
  await gm.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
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
  await progress.getByText('До уровня 2 · 100 XP',{exact:true}).waitFor();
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
  await progress.getByText('До уровня 2 · 1 XP',{exact:true}).waitFor();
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
  console.log('Crows PT3 advancement: 99/100 highlight, explicit rest, legal choice, no XP debit, bonuses and expertise persisted after guest reload.');
} finally {
  await browser.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
