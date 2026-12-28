import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {readFile} from 'node:fs/promises';
import {openEditorTab} from './editor-tabs.mjs';
import {rollCrowsPoint} from '../../src/crowsSettlements.ts';
const server=await preview({build:{outDir:process.env.VTT_DIST_DIR??'dist'},preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--disable-gpu']});
const base=JSON.parse(await readFile('test/fixtures/classic-coastal-seed42.json','utf8'));
const errors=[];
try {
 for(const mode of ['classic','crows']){
  const page=await browser.newPage({viewport:{width:1363,height:936}});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(server.resolvedUrls.local[0]+'?lang=ru');
  await page.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  const load=async map=>{
   await page.locator('input[type=file]').first().setInputFiles({name:mode+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(map))});
   await page.locator('[data-selected-hex="-3,3"]').waitFor({state:'attached'});
   await openEditorTab(page,'generation');
   await page.locator('.gen-params select').nth(0).selectOption('auto');
  };
  const save=async()=>{
   await openEditorTab(page,'generation');
   const menu=page.locator('details.export-menu');
   if(await menu.getAttribute('open')===null)await menu.locator('summary').click();
   const [down]=await Promise.all([page.waitForEvent('download'),page.locator('[data-export="map"]').click()]);
   return JSON.parse(await readFile(await down.path(),'utf8'));
  };
  const map=structuredClone(base);map.generation.streams.geography=4;
  if(mode==='crows'){map.ui.crowsEnabled=true;map.map.regions[1].pointOfInterestKinds['-1,3']='village';map.map.crowsSettlements={starterGranted:true,byPoi:{'poi:2:-1,3':{home:true,prosperity:2,buildings:[{type:'shop',level:1}]}},standaloneByPoi:{},institutionSitesByPoi:{}};}
  await load(map);
  const old=await save();
  const candidate=page.locator('polygon[data-hex-key="2,3"]');
  assert.equal(await candidate.getAttribute('data-growth-kind'),'marine');
  assert.equal(await page.locator('polygon[data-hex-key="3,3"]').getAttribute('data-sea-depth'),'deep');
  await page.screenshot({path:'/tmp/marine-'+mode+'-frontier.png'});
  await candidate.click();
  await page.locator('polygon[data-hex-key="2,3"].sea').waitFor();
  const next=await save();
  assert.equal(next.map.terrainByHexKey['2,3'].terrainOverride,'sea');
  assert.deepEqual(next.map.rivers.slice(0,old.map.rivers.length),old.map.rivers);
  assert.deepEqual(next.map.regions.slice(0,old.map.regions.length),old.map.regions);
  const islands=next.map.regions.slice(old.map.regions.length);
  assert.equal(islands.length,2,JSON.stringify(islands.map(r=>r.id)));
  assert.deepEqual(islands.map(r=>r.centralPoiKind),['village','cursed_place']);
  if(mode==='crows'){
   assert.deepEqual(next.map.crowsSettlements.byPoi['poi:2:-1,3'],old.map.crowsSettlements.byPoi['poi:2:-1,3']);
   const r=islands[0],owner='poi:'+r.id+':'+r.centerHex.q+','+r.centerHex.r;
   assert.deepEqual(next.map.crowsSettlements.byPoi[owner],rollCrowsPoint('village',next.generation.masterSeed,r.id,r.centerHex,r.biomeLandType==='settled',false).settlement);
   assert.equal(next.map.crowsSettlements.byPoi[owner].home,false);
   assert.equal(next.map.crowsSettlements.starterGranted,true);
   assert.equal(next.ui.crowsEnabled,true);
  } else assert.equal(next.map.crowsSettlements,undefined);
  await page.getByRole('button',{name:'Отменить',exact:true}).click();
  assert.deepEqual((await save()).map,old.map);
  await page.getByRole('button',{name:'Повторить',exact:true}).click();
  assert.deepEqual((await save()).map,next.map);
  // Reimport of the actual generated backup keeps island and marine frontier.
  const expectedMarine=await page.locator('[data-growth-kind=marine]').count();
  console.log(mode,'after generation/redo marine count',expectedMarine);
  await page.locator('input[type=file]').first().setInputFiles({name:mode+'-expanded.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(next))});
  await page.locator('[data-selected-hex="2,3"]').waitFor({state:'attached'});
  await page.waitForFunction(() => document.querySelector('input[type=file]').value === '' && document.querySelector('[data-author-workspace]')?.getAttribute('aria-busy')==='false');
  await openEditorTab(page,'generation');
  await page.locator('polygon[data-hex-key="-1,9"][data-growth-kind=marine]').waitFor();
  assert.deepEqual((await save()).map,next.map);
  console.log(mode,'PASS 2 marine candidates; two islands; existing map retained; mode/settlement state; undo/redo; real JSON reimport.');
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r))}
