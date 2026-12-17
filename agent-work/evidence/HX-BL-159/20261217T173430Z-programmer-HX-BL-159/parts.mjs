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
for(let p of [master,guest,other])p.setDefaultTimeout(15000)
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
const ctl=master.locator('.vtt-calendar-settings:not(.journey-settings) input')
for(const [part,en,ru] of [[1,'Date, Year','Дата, Год'],[0,'Year','Год'],[1,null,null],[0,'Date','Дата']]){
 await master.waitForTimeout(1400);const expected=!(await ctl.nth(part).isChecked());await ctl.nth(part).setChecked(expected)
 await master.waitForTimeout(1000);console.log('controls',await ctl.evaluateAll(xs=>xs.map(x=>x.checked)),await master.locator('.vtt-calendar-widget').allInnerTexts(),await guest.locator('#calendar-summary').ariaSnapshot(),await other.locator('#calendar-summary').ariaSnapshot())
 for(const [p,label] of [[guest,en],[other,ru]]){
  await p.waitForFunction(label=>{const el=document.querySelector('#calendar-summary');return el.hidden===(label===null)&&el.getAttribute('aria-label')===label},label)
  const calendar=p.locator('#calendar-summary')
  console.log(label,await calendar.ariaSnapshot(),await calendar.textContent())
  if(!label)assert.equal(await calendar.textContent(),'')
  if(label==='Date'||label==='Дата')assert.equal(await calendar.locator('[data-calendar-year]').textContent(),'')
 }
}
}finally{await browser.close();await server.close()}
