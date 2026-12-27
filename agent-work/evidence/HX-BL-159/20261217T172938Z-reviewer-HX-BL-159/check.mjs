import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from '../hc17-review557/test/browser/vtt-loopback-fixture.mjs';
import {chooseVttStart} from '../hc17-review557/test/browser/vtt-start.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../hc17-review557/test/fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex = {q:0,r:1};
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
const grip = page => page.locator('.workspace-panel-grip');
const map = page => page.locator('.map-viewport');
const toggle = page => page.locator('.side-panel-toggle');
const root = page => page.locator('[data-workspace-panel]');
const width = async page => (await page.locator('.side-panel').boundingBox()).width;
const height = async page => (await map(page).boundingBox()).height;

async function assertSelectedInMap(page, coordinate) {
  await page.waitForFunction(key => {
    const viewport = document.querySelector('.map-viewport')?.getBoundingClientRect();
    const selected = document.querySelector(`[data-selected-hex="${key}"]`)?.getBoundingClientRect();
    return viewport && selected && selected.left >= viewport.left && selected.right <= viewport.right
      && selected.top >= viewport.top && selected.bottom <= viewport.bottom;
  },coordinate);
}

async function openPage(viewport, hasTouch = false) {
  const context = await browser.newContext({viewport,hasTouch});
  await loopback.attach(context);
  return context.newPage();
}

try{
let master=await openPage({width:1363,height:936}),guest=await openPage({width:390,height:844},true),other=await openPage({width:1363,height:936})
for(let p of [master,guest,other])p.setDefaultTimeout(7500)
await master.goto(origin+'?lang=en')
  await master.locator('input[type=file]').first().setInputFiles({name:'same-workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
await tab(master,'settings')
  const invite = await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  assert.ok(invite);
  const englishInvite = new URL(invite);
  englishInvite.searchParams.set('lang','en');
  await Promise.all([guest.goto(englishInvite.href),other.goto(invite)]);
  await guest.locator('#weather:not([hidden])').waitFor();
for(let [n,p] of Object.entries({master,guest,other})){
await tab(p,'chat')
await p.locator('.vtt-chat [data-message] button:enabled').waitFor()
console.log(n, await p.evaluate(()=>[document.documentElement.lang,...Array.from(document.querySelectorAll('#weather,#calendar-summary,[data-vtt-weather],.vtt-calendar-widget,[role=tab],[data-vtt-dice-toggle]')).filter(e=>e.getClientRects().length).map(e=>[e.id||e.className,e.textContent,e.ariaLabel])]))
console.log('AX',await p.locator(n==='master'?'.vtt-calendar-widget':'#calendar-summary').ariaSnapshot())
await p.screenshot({path:'../hc17tech/'+process.argv[2]+n+'.jpg'})
}
}finally{await browser.close();server.httpServer.close()}
