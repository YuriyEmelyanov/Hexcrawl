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
for(let width of [1280,360]){let master=await openPage({width,height:740},width===360);
  await master.goto(origin);
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
master.setDefaultTimeout(3500)
let snap=async name=>{await master.waitForTimeout(220);console.log(width,name,await master.evaluate(()=>[document.activeElement.title,document.querySelector('[role=tabpanel]')?.id,document.querySelector('[data-selected-hex]')?.dataset.selectedHex,document.querySelector('[data-vtt-party]')?.dataset.vttParty]));await master.screenshot({path:'../tech/'+width+name+'.png'})}
await snap('movement')
await master.getByRole('tab',{name:'Chat'}).click()
let draft=master.getByRole('textbox').last()
await draft.fill("Move south?")
await master.getByRole('button',{name:'Dice',exact:true}).click()
await snap('dice')
await master.keyboard.press('Escape')
await snap('back')
console.log(await draft.inputValue())
for(let i=0;i<12;i++){
if(await master.evaluate(()=>document.activeElement.title==='Chat'))break
await master.keyboard.press('Shift+Tab')
}
await master.keyboard.press('ArrowRight')
await snap('characters')
}
await browser.close();await server.close()
