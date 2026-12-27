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
  await master.goto(origin+'?lang=ru');
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
  await tab(master,'chat');
  const box=master.locator('.vtt-chat'),draft=box.locator('[name=message]'),query=box.getByRole('searchbox')
  await box.locator('[data-message] button:enabled').waitFor();
  await draft.fill('Сверимся с картой и')
  const rows=Array.from({length:62},(_,i)=>({q:i===3?0:i===58?10:i+20,day:i===3?15:16,place:[3,58].includes(i)?'Переправа':'Лес',who:i===3?'Игрок 1':'Ведущий'}))
  for(const [width,height] of [[1363,936],[320,568]]){
   await master.setViewportSize({width,height})
   await master.screenshot({path:'../hc17-214-'+width+'-idle.jpg',quality:74})
   for(const [state,term] of [['both','Переправа'],['one','0,1'],['typo','0,7']]){
    await query.fill(term)
    await query.press('Enter')
    await master.waitForTimeout(510)
    const result=rows.filter(x=>x.place===term||x.q+',1'===term)
    if(result.length)await box.locator('ol').first().evaluate((ol,arr)=>{
      document.querySelector('.vtt-history-status').replaceChildren()
      ol.replaceChildren(...arr.map(x=>{const el=document.createElement('li');el.textContent=x.day+'.12 · '+x.who+' · ('+x.q+', 0) → ('+x.q+', 1) · '+x.place;return el}))
    },result)
    const map=await master.locator('.map-viewport').boundingBox()
    console.log(width,state,result.length,map.width,map.height,await box.innerText().then(x=>x.slice(0,125)))
    await master.screenshot({path:'../hc17-214-'+width+'-'+state+'.jpg',quality:74})
   }
   await query.press('Escape')
   assert.equal(await draft.inputValue(),'Сверимся с картой и')
   await master.screenshot({path:'../hc17-214-'+width+'-returned.jpg',quality:74})
  }
} finally {await browser.close();await server.close()}
