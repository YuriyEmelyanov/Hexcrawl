import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {getHexEdgesAsVertexPairs} from '../../src/riverModel/regionGeometry.ts';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const contexts=await Promise.all([browser.newContext({viewport:{width:1363,height:936}}),browser.newContext({viewport:{width:390,height:844},hasTouch:true})]);
await Promise.all(contexts.map(c=>loopback.attach(c)));
const [gm,guest]=await Promise.all(contexts.map(c=>c.newPage()));
for(const page of [gm,guest])page.setDefaultTimeout(20000);
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`);
const edge=(q,r,tq,tr)=>getHexEdgesAsVertexPairs({q,r}).find(e=>e.neighborHex.q===tq&&e.neighborHex.r===tr);
const river=(id,edges)=>{
  const path=[edges[0].from,edges[0].to];
  for(const e of edges.slice(1)){
    if(path.at(-1).key===e.from.key)path.push(e.to);
    else if(path.at(-1).key===e.to.key)path.push(e.from);
    else throw Error('Fixture edges should form a continuous channel');
  }
  return {id,regionId:1,vertexPath:path,sectors:[{id:id+':sector:1',riverId:id,sectorIndex:1,vertexPath:path,edgeKeys:edges.map(e=>e.edgeKey),startVertexKey:path[0].key,endVertexKey:path.at(-1).key,startReason:'river_start',endReason:'river_end',fullness:3,assignedRegionId:1}]};
};
try{
 const file=regionFixture();file.ui.crowsEnabled=!process.argv.includes('--classic');file.ui.selectedHex={q:0,r:0};
 file.map.regions[0].hexes=[[0,0],[1,0],[2,0],[0,1],[1,1],[2,1],[3,0]].map(([q,r])=>({q,r}));
 file.map.regions[0].heightLevel=1;file.map.regions[0].biomeId='open_plains';
 file.map.regions[0].pointsOfInterest=[{q:0,r:0}];file.map.regions[0].pointOfInterestKinds={'0,0':'village'};
 file.map.regions[1].hexes=[{q:6,r:0}];file.map.regions[1].centerHex={q:6,r:0};file.map.regions[1].anchorHex={q:6,r:0};
 file.map.biomeOverrideByHexKey=Object.fromEntries(file.map.regions[0].hexes.map(p=>[p.q+','+p.r,'plain_mixed_forest']));
 file.map.roads=[];file.map.crossings=[];file.map.poiDiscovery={'poi:1:0,0':'passage'};
 const a=edge(0,0,0,1),b=edge(1,0,0,1),c=edge(1,0,1,1),d=edge(2,0,1,1);
 const first=a.to.key===b.from.key||a.to.key===b.to.key?a:{...a,from:a.to,to:a.from};
 file.map.rivers=[river(1,[first,b,c,d])];file.counters.nextRiverId=2;
 file.map.toponyms.names['river:1']={ru:'Серебряная река',en:'Silver River',kind:'river',model:'germanic',revision:1};
 await gm.goto(new URL('/?lang=ru',server.resolvedUrls.local[0]).href);
 await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'riverbank.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await gm.locator('[data-selected-hex="0,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 await tab(gm,'settings').click();
 await guest.goto(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
 await tab(gm,'hexcrawl').click();await tab(guest,'hexcrawl').click();
 const map=guest.locator('#map'),home=map.locator('[data-poi="0,0"]');
 await home.waitFor();
 assert.equal(await map.locator('[data-cell]').count(),1);
 assert.equal(await map.locator('[data-route-kind=river]').count(),1);
 assert.equal(await map.locator('[data-route-kind=river] title').textContent(),'Серебряная река');
 for(let q=1;q<=2;q++){
  await clickVttNeighbor(guest,0);
  await gm.getByRole('button',{name:/Подтвердить ход|Confirm move/}).click();
  await gm.locator(`[data-vtt-party="${q},0"]`).waitFor();
  await guest.waitForFunction(value=>document.querySelector('#position')?.value===value,q+',0');
  await map.locator(`[data-cell="${q},0"]`).waitFor();
  assert.ok(await home.isVisible(),'walking on known bank preserves original point');
  for(let n=0;n<=q;n++)assert.equal(await map.locator(`[data-cell="${n},0"]`).count(),1,'every visited hex remains displayed');
  assert.equal(await map.locator('[data-cell]').count(),q+1,'no hidden neighboring terrain');
  const observedRiverEdges=await map.locator('[data-route-kind=river]').count();
  assert.equal(observedRiverEdges,q===1?3:4,'all fully observed river sections survive leaving each hex');

 }
 await guest.reload();await home.waitFor();
 assert.equal(await map.locator('[data-cell]').count(),3,'three forest hexes remain connected after reconnect');
 assert.equal(await map.locator('[data-route-kind=river]').count(),4,'all river sections survive reconnect');
 assert.deepEqual(await map.locator('[data-route-kind=river] title').allTextContents(),Array(4).fill('Серебряная река'),'all remembered river strokes retain their authorized name');
 console.log('Foot riverbank: 3 forest hexes and home remain visible over continuous bends and reconnect');
}finally{await Promise.all(contexts.map(c=>c.close()));await browser.close();await new Promise(r=>server.httpServer.close(r))}
