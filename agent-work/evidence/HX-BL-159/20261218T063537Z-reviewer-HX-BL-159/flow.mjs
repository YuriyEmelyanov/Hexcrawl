import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from '../app/test/browser/vtt-loopback-fixture.mjs';
import {chooseVttStart} from '../app/test/browser/vtt-start.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../app/test/fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex = {q:0,r:1};
async function openPage(viewport, hasTouch = false) {
  const context = await browser.newContext({viewport,hasTouch});
  await loopback.attach(context);
  return context.newPage();
}
for(const lang of ["ru","en"])for(let width of [1363,320]){let master=await openPage({width,height:width===320?640:936},width===320);
  await master.goto(origin+"?lang="+lang);
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
master.setDefaultTimeout(3000)
const p=master,chat=p.locator('[data-vtt-tab=chat]'),dice=p.locator('[data-vtt-dice-toggle]'),field=p.locator('.vtt-chat [name=message]'),trigger=p.locator('.language-toggle')
let tag=(process.env.VTT_DIST_DIR?'before':'after')+'-'+lang+width
const stat=async step=>{await p.waitForTimeout(180);console.log(tag,step,await p.evaluate(()=>[document.activeElement.className,document.querySelector('[aria-selected=true]')?.dataset.vttTab,document.querySelector('[data-vtt-dice-toggle]').ariaExpanded,document.querySelector('[data-selected-hex]')?.dataset.selectedHex,document.querySelector('.map-viewport').clientHeight]));await p.screenshot({path:'../tech/'+tag+step+'.jpg'})}
await stat('start')
await chat.press('Space')
await field.fill("WASD?")
await dice.press("Enter")
await stat('chat')
await trigger.press('Enter')
await stat('lang')
assert.equal(await field.inputValue(),'WASD?')
await dice.press('Escape')
await p.keyboard.press('Shift+Tab')
await p.keyboard.press('ArrowRight')
await stat('end')
}
await browser.close();await server.close()
