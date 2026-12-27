import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from '../hc557-view/test/browser/vtt-loopback-fixture.mjs';
import {chooseVttStart} from '../hc557-view/test/browser/vtt-start.mjs';
import {clickVttNeighbor} from '../hc557-view/test/browser/vtt-movement.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../hc557-view/test/fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex = {q:0,r:1};
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
async function openPage(viewport, hasTouch = false) {
  const context = await browser.newContext({viewport,hasTouch,isMobile:hasTouch});
  await loopback.attach(context);
  return context.newPage();
}
try {
  const [master, guest, other] = await Promise.all([
    openPage({width:1363,height:936}),openPage({width:390,height:844},true),openPage({width:320,height:640},true)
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
await guest.goto(english.href);await other.goto(invite)
for(const [p,lang] of [[guest,'en'],[other,'ru']]){
await p.locator('[data-poi="0,1"]').waitFor()
for(const [width,height] of [[1363,936],[320,640]]){
await p.setViewportSize({width,height});await p.waitForTimeout(300)
await p.locator('[role=tab]').first().tap()
const t=Date.now();await p.locator('[data-vtt-tab=chat]').tap();await p.locator('.vtt-chat [name=message]').waitFor();let chat=Date.now()-t
const dice=p.locator('[data-vtt-dice-toggle]')
const start=Date.now();await dice.tap()
const roll=p.locator('[data-vtt-dice-submit]')
await roll.waitFor()
console.log(lang,width,'chat',chat,'dice',Date.now()-start, 'ms')
console.log(await p.evaluate(()=>Array.from(document.querySelectorAll('[role=tab],[data-vtt-dice-toggle],.side-panel-toggle,[role=separator]'),e=>[e.ariaLabel,e.ariaSelected,e.ariaExpanded,e.querySelector('svg')?.ariaHidden,e.clientWidth,e.clientHeight])))
await roll.scrollIntoViewIfNeeded()
const r=await roll.boundingBox()
for(let i=0;i<2;i++)await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2)
console.log('disabled',await roll.isDisabled(),await p.locator('.vtt-chat li').count())
await dice.tap()
await tab(p,'characters');console.log('create',await p.getByRole('tabpanel').innerText().then(s=>s.slice(0,100)))
}}
}finally{await browser.close();await server.close()}
