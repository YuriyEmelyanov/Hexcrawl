import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const cell=(page,key)=>page.locator(`#map [data-cell="${key}"]`);
const point=(page,key)=>page.locator(`#map [data-poi="${key}"]`);
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`);
const selectTab=async(page,key)=>{if(await tab(page,key).getAttribute('aria-selected')!=='true')await tab(page,key).click();};
const clickMarker=async(page,key)=>{
 const circle=page.locator(`[data-engraved-poi="${key}"] circle`).first();
 const screen=await circle.evaluate(node=>new DOMPoint(node.cx.baseVal.value,node.cy.baseVal.value).matrixTransform(node.getScreenCTM()).toJSON());
 await page.mouse.click(screen.x,screen.y);
};
try {
 for(const crows of [false,true]){
  const loop=createVttLoopbackFixture({traceCommands:true});
  const contexts=await Promise.all([browser.newContext({viewport:{width:1363,height:936}}),browser.newContext({viewport:{width:390,height:844},hasTouch:true})]);
  try{
   await Promise.all(contexts.map(c=>loop.attach(c)));
   const [gm,guest]=await Promise.all(contexts.map(c=>c.newPage()));
   const errors=[];for(const p of [gm,guest])p.on('pageerror',e=>errors.push(e.message));
   const file=regionFixture();
   file.ui.crowsEnabled=crows;file.ui.selectedHex={q:0,r:0};
   const coords=[[0,0],[1,0],[2,0],[3,0],[3,1],[4,0],[4,1],[5,0]];
   const r1=file.map.regions[0],r2=file.map.regions[1];
   r1.hexes=coords.map(([q,r])=>({q,r}));r1.centerHex=r1.anchorHex={q:0,r:0};
   r1.biomeId='open_plains';r1.heightLevel=1;r1.pointsOfInterest=[{q:0,r:0},{q:1,r:0},{q:5,r:0}];r1.pointOfInterestKinds={'0,0':'village','1,0':'tower','5,0':'tower'};
   r2.hexes=[{q:6,r:0}];r2.centerHex=r2.anchorHex={q:6,r:0};r2.pointsOfInterest=[];r2.pointOfInterestKinds={};
   file.map.biomeOverrideByHexKey=Object.fromEntries(coords.map(([q,r])=>[`${q},${r}`,'plain_mixed_forest']));
   file.map.biomeOverrideByHexKey['5,0']='open_plains';file.map.biomeOverrideByHexKey['6,0']='plain_mixed_forest';
   file.map.poiDiscovery={'poi:1:0,0':'passage','poi:1:1,0':'landmark','poi:1:5,0':'interaction'};
   file.map.gmEntityNotes={world:'PRIVATE-GM-ONLY'};file.map.gmNotesByHexKey={'0,0':'PUBLISHED-PLACE'};
   file.map.roads=[];file.map.crossings=[];file.map.rivers=[];file.map.terrainByHexKey={};
   await gm.goto(new URL('/?lang=ru',server.resolvedUrls.local[0]).href);
   await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
   await gm.locator('input[type=file]').first().setInputFiles({name:'world-context.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
   await gm.locator('[data-selected-hex="0,0"]').waitFor({state:'attached'});
   await selectTab(gm,'hexcrawl');
   await gm.locator('[data-editor-detail="hex"]').click();
   assert.equal(await gm.locator('[data-vtt-area-mode]').count(),0,'no visibility actions before play');
   assert.equal(await gm.locator('[data-vtt-overview-height]').count(),0);
   await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).first().click();await chooseVttStart(gm);
   await selectTab(gm,'settings');
   await guest.goto(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
   await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
   await selectTab(gm,'world');await selectTab(guest,'world');
   // A06: two GM clicks, no eye mode, publish exactly the existing point description.
   const eye=gm.locator('[data-vtt-visibility-dock-toggle]');
   assert.equal(await eye.getAttribute('aria-expanded'),'false');
   await clickMarker(gm,'0,0');
   const grant=gm.locator('[data-vtt-point-field="description"]:visible').first();
   await grant.click();await grant.and(gm.locator('[aria-pressed=true]')).waitFor();
   await point(guest,'0,0').locator('circle').click();
   await guest.locator('#point-description').filter({hasText:'PUBLISHED-PLACE'}).waitFor();
   assert.equal(await guest.getByText('PRIVATE-GM-ONLY',{exact:true}).count(),0);
   assert.equal(await point(guest,'5,0').count(),0);
   // B06: single directly available control, two toggles, no visibility mode switch.
   const high=gm.locator('[data-vtt-overview-height]:visible');
   assert.equal(await high.count(),1);
   assert.equal(await point(guest,'1,0').count(),0);
   await high.click();await high.and(gm.locator('[aria-pressed=true]')).waitFor();
   await point(guest,'1,0').waitFor();
   assert.equal(await point(guest,'5,0').count(),0);
   await high.click();await high.and(gm.locator('[aria-pressed=false]')).waitFor();
   assert.equal(await eye.getAttribute('aria-expanded'),'false');
   // B09: match actual local terrain, not region id or inherited region terrain.
   await gm.locator('[data-vtt-map-detail="hex"]').click();
   const area=gm.locator('[data-vtt-area-visibility="biome"]:visible');
   assert.equal(await area.getAttribute('data-vtt-area-biome'),'plain_mixed_forest');
   const pin=area.locator('[data-vtt-area-mode="pin"]');
   await pin.click();await pin.and(gm.locator('[aria-pressed=true]')).waitFor();
   await cell(guest,'6,0').waitFor({state:'attached'});
   assert.equal(await cell(guest,'5,0').count(),0);
   const hide=area.locator('[data-vtt-area-mode="hide"]');
   await hide.click();await hide.and(gm.locator('[aria-pressed=true]')).waitFor();
   await cell(guest,'6,0').waitFor({state:'detached'});
   const auto=area.locator('[data-vtt-area-mode="auto"]');
   await auto.click();await auto.and(gm.locator('[aria-pressed=true]')).waitFor();
   assert.equal(await guest.locator('[data-vtt-area-mode]').count(),0);
   assert.equal(await point(guest,'5,0').count(),0);
   await guest.reload();await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
   assert.equal(await point(guest,'5,0').count(),0);
   assert.equal(await guest.getByText('PRIVATE-GM-ONLY',{exact:true}).count(),0);
   assert.deepEqual(errors,[]);
   console.log(`${crows?'Crows':'Classic'}: direct marker publication, overview toggle and biome-specific projection passed.`);
  }finally{await Promise.all(contexts.map(c=>c.close()));}
 }
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
