import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
const editor = page => page.locator('.vtt-crow-sheet');
// The shared tile styling also applies to the Classic inventory host, even
// while it is hidden. Scope interactions and readbacks to the native Crows form.
const crowsPackSelector = 'form.vtt-hero-card .crow-position-pack';
const sheet = page => page.locator(crowsPackSelector);
const panel=page=>page.locator("[data-vtt-section=heroes]");
async function run(){
  const tr=(ru,en)=>ru;
  const gmContext=await browser.newContext({viewport:{width:1363,height:936}});
  const playerContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
  const otherContext=await browser.newContext({viewport:{width:390,height:844}});
  await Promise.all([gmContext,playerContext,otherContext].map(context=>loopback.attach(context)));
  const [gm,guest,other]=await Promise.all([gmContext,playerContext,otherContext].map(context=>context.newPage()));
  for (const page of [gm,guest,other]) page.setDefaultTimeout(18000);
  const fixture=regionFixture();
  fixture.ui.crowsEnabled=true;
  await gm.goto(origin);
  await gm.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
  await gm.locator('input[type=file]').first().setInputFiles({name:'folio.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
  await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(gm);
  await tab(gm,'settings');
  const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
  invite.searchParams.set('lang',tr('ru','en'));
  await Promise.all([guest.goto(invite.href),other.goto(invite.href)]);
  await Promise.all([tab(guest,'characters'),tab(other,'characters')]);
  await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
  await other.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
  await guest.locator('.crow-create-menu .crow-create-toggle').click();
  await guest.getByRole('button',{name:tr('Сгенерировать','Generate'),exact:true}).click();
  await guest.locator('[data-section=sheet]').click();
  await sheet(guest).waitFor();
  const hero=await guest.locator('#assigned-heroes [aria-pressed=true]').textContent();
  assert.ok(hero);
  assert.equal(await other.locator('#assigned-heroes').getByRole('button',{name:hero,exact:true}).count(),0);
  await tab(gm,'characters');
  await panel(gm).getByRole('button',{name:hero,exact:true}).click();
  await Promise.all([gm,guest].map(page=>page.locator('[data-section=about]').click()));
  const portrait=page=>page.locator('.hx-hero-avatar-trigger:visible');
  const source=page=>portrait(page).locator('img').getAttribute('src');
  const original=await source(guest);
  assert.match(original,/^\/tokens\/heroes\/hero-\d\d\.webp$/);
  assert.equal(await source(gm),original);
  assert.equal(await guest.locator('#assigned-heroes .hx-hero-avatar').getAttribute('src'),original);
  await portrait(guest).focus();
  await portrait(guest).press('Enter');
  const grid=guest.locator('.hx-hero-avatar-grid:visible');
  await grid.waitFor();
  assert.equal(await grid.getByRole('button').count(),40);
  await guest.keyboard.press('End');
  assert.equal(await guest.locator(':focus').getAttribute('data-avatar'),'hero-40');
  const bounds=await grid.boundingBox();
  assert.ok(bounds.x>=0&&bounds.x+bounds.width<=390);
  await guest.keyboard.press('Escape');
  await grid.waitFor({state:'hidden'});
  await portrait(guest).tap();
  const next=grid.locator('button[aria-pressed=false]').first();
  const chosen=await next.locator('img').getAttribute('src');
  await next.tap();
  await grid.waitFor({state:'hidden'});
  await gm.waitForFunction(path=>document.querySelector('.hx-hero-avatar-trigger:enabled img')?.getAttribute('src')===path,chosen);
  assert.equal(await source(guest),chosen);
  assert.equal(await other.locator('.hx-hero-avatar-trigger:visible').count(),0);
  assert.equal(await guest.locator('#assigned-heroes .hx-hero-avatar').getAttribute('src'),chosen);
  assert.equal(await guest.locator('input[type=file]:visible').count(),0);
  await portrait(gm).click();
  const masterPick=gm.locator('.hx-hero-avatar-grid button[aria-pressed=false]').last();
  const masterPath=await masterPick.locator('img').getAttribute('src');
  await masterPick.click();
  await gm.locator('.hx-hero-avatar-grid').waitFor({state:'hidden'});
  await guest.waitForFunction(path=>document.querySelector('.hx-hero-avatar-trigger:enabled img')?.getAttribute('src')===path,masterPath);
  await Promise.all([gmContext,playerContext,otherContext].map(context=>context.close()));
}
try{await run();console.log('Hero avatar picker: mobile tap, keyboard Escape, guest-to-host sync and isolated guest');}
finally{await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
