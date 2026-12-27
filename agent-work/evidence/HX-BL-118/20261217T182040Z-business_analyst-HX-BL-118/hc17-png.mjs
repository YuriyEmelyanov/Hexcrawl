import {createHash} from 'node:crypto';
import {createOneMileDraftHarness,prepareLegacyRefinedSave} from '../helpers/generation-harness.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server = await preview({preview:{host:'127.0.0.1', port:0}});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
try {
  const open = async (data, locale='ru') => {
    const context = await browser.newContext({locale, viewport:{width:390,height:844}});
    await createVttLoopbackFixture().attach(context, {simulateRtc:true});
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', console.error);
    await page.goto(server.resolvedUrls.local[0] + '?lang=' + locale);
    await page.locator('.controls--transfer > button:not([disabled])').waitFor();
    await page.locator('.controls--transfer input[type=file]').setInputFiles({
      name:'map.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(data))
    });
    return page;
  };
  const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url)));
  fixture.ui.selectedHex = {q:0,r:1};
 for (const lang of ['ru','en']){
 const p=await open(fixture,lang)
 await p.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'})
 await p.setViewportSize({width:1363,height:936})
 const menu=p.locator('details.export-menu'),co=p.locator('.hex-coordinate-toggle')
 const load=async el=>{
 if(!await menu.evaluate(e=>e.open))await menu.locator('summary').click()
 const [d]=await Promise.all([p.waitForEvent('download'),el.click()])
 return readFile(await d.path())
 }
 let base
 for(const [zoom,coords] of [[false,false],[false,true],[true,true],[true,false]]){
 if(zoom&&coords){
 const b=await p.locator('.map-viewport').boundingBox()
 await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.wheel(0,-180)
 }
 if(await co.getAttribute('aria-pressed')!==String(coords))await co.click()
 await p.waitForTimeout(500)
 const png=await load(p.getByRole('button',{name:'PNG',exact:true}))
 const json=JSON.parse(await load(p.locator('[data-export=map]')))
 base??=json.map
 assert.deepEqual(json.map,base)
 console.log(lang,coords,json.ui.mapScale,png.readUInt32BE(16),png.readUInt32BE(20),png.length,createHash('sha256').update(png).digest('hex'),'map identical')
 }
 await p.context().close()
 }
}finally{await browser.close();await server.close()}
