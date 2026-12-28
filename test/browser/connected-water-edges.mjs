import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {getHexEdgesAsVertexPairs} from '../../src/riverModel/regionGeometry.ts';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const contexts=await Promise.all([browser.newContext({viewport:{width:1363,height:936}}),browser.newContext({viewport:{width:390,height:844},hasTouch:true})]);
await Promise.all(contexts.map(c=>loopback.attach(c)));
const [gm,guest]=await Promise.all(contexts.map(c=>c.newPage()));
for(const page of [gm,guest])page.setDefaultTimeout(20000);
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`);
const edge=(q,r,tq,tr)=>getHexEdgesAsVertexPairs({q,r}).find(e=>e.neighborHex.q===tq&&e.neighborHex.r===tr);
const river=(id,e)=>({id,regionId:1,vertexPath:[e.from,e.to],sectors:[{id:id+':sector:1',riverId:id,sectorIndex:1,vertexPath:[e.from,e.to],edgeKeys:[e.edgeKey],startVertexKey:e.from.key,endVertexKey:e.to.key,startReason:'river_start',endReason:'river_end',fullness:3,assignedRegionId:1}]});
try{
 const file=regionFixture();file.ui.crowsEnabled=true;file.ui.selectedHex={q:0,r:0};
 file.map.regions[0].hexes=[[0,0],[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1],[2,0],[0,2]].map(([q,r])=>({q,r}));
 file.map.regions[0].heightLevel=1;file.map.regions[0].biomeId='open_plains';
 file.map.regions[0].pointsOfInterest=[{q:2,r:0}];file.map.regions[0].pointOfInterestKinds={'2,0':'castle'};
 file.map.poiDiscovery={'poi:1:2,0':'landmark'};
 file.map.regions[1].hexes=[{q:6,r:0}];file.map.regions[1].centerHex={q:6,r:0};file.map.regions[1].anchorHex={q:6,r:0};
 file.map.biomeOverrideByHexKey={'0,0':'plain_mixed_forest'};
 file.map.roads=[
   {id:1,regionId:1,segments:[{from:{q:0,r:0},to:{q:1,r:0},kind:'road'}]},
   {id:2,regionId:1,segments:[{from:{q:0,r:0},to:{q:-1,r:0},kind:'road'}]},
   {id:3,regionId:1,segments:[{from:{q:0,r:0},to:{q:0,r:-1},kind:'trail'}]}
 ];file.counters.nextRoadId=4;
 file.map.crossings=[{key:'1:0,0|1,0:1',roadId:1,roadSegmentKey:'0,0|1,0',riverId:1,riverEdgeKey:edge(0,0,1,0).edgeKey,kind:'bridge'}];
 file.map.terrainByHexKey={'0,1':{terrainOverride:'lake',lakeId:1},'0,2':{terrainOverride:'lake',lakeId:1}};
 file.map.rivers=[river(1,edge(0,0,1,0)),river(2,edge(1,0,2,0))];
 file.map.toponyms.names['river:1']={ru:'Серебряная река',en:'Silver River',kind:'river',model:'germanic',revision:1};
 file.map.toponyms.names['river:2']={ru:'Тайная река',en:'Hidden River',kind:'river',model:'germanic',revision:1};
 file.counters.nextRiverId=3;
 await gm.goto(new URL('/?lang=ru',server.resolvedUrls.local[0]).href);
 await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'water-edges.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await gm.locator('[data-selected-hex="0,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 await tab(gm,'settings').click();
 const invite=await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
 await guest.goto(invite);
 await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
 const rivers=guest.locator('#map [data-route-kind="river"]');
 const shores=guest.locator('#map [data-route-kind="shore"]');
 await rivers.first().waitFor({state:'attached'});
 assert.equal(await rivers.count(),1,'local river edge is intact even when the adjoining forest hex is hidden');
 assert.equal(await rivers.locator('title').textContent(),'Серебряная река');
 assert.equal(await guest.locator('#map title').filter({hasText:'Тайная река'}).count(),0,'hidden river name is not in the guest DOM');
 assert.equal(await rivers.getAttribute('pointer-events'),'stroke','only the named visible stroke is a native tooltip target');
 assert.equal(await guest.locator('#map [data-cell]').count(),2,'ground sight shows the forest and exactly the lake tile touching its observed bank');
 assert.equal(await guest.locator('#map [data-cell="0,1"][data-legend-terrain="lake"]').count(),1);
 const kinds=await guest.locator('#map [data-route-kind]').evaluateAll(nodes=>nodes.map(el=>el.getAttribute('data-route-kind')));
 assert.ok(kinds.includes('road')&&kinds.filter(k=>k==='rail').length===2,'bridge deck and rails are present');
 const roadPoints=await guest.locator('#map [data-route-kind="road"]').evaluateAll(els=>els.flatMap(e=>e.getAttribute('points').split(' ').map(pair=>Number(pair.split(',')[0]))));
 assert.ok(Math.max(...roadPoints)>35.25&&Math.max(...roadPoints)<40,'bridge deck reaches beyond its rails but not the next center');
 assert.ok(Math.min(...roadPoints)<-29&&Math.min(...roadPoints)>-32,'ordinary road visibly extends into even the unseen neighbor');
 const trailPoints=await guest.locator('#map [data-route-kind="trail"]').evaluateAll(els=>els.flatMap(e=>e.getAttribute('points').split(' ').map(pair=>Number(pair.split(',')[1]))));
 assert.ok(Math.min(...trailPoints)<-25,'trail continues beyond the north-west edge');
 assert.ok(kinds.lastIndexOf('river')<kinds.indexOf('road')&&kinds.lastIndexOf('road')<kinds.indexOf('rail'),'bridge is painted over water');

 assert.equal(await shores.count(),0,'the lake tile replaces the angular shoreline stroke');
 assert.equal(await guest.locator('#map [data-cell="2,0"]').count(),0);
 assert.equal(await guest.locator('#map [data-cell="0,2"]').count(),0);
 assert.equal(await guest.locator('#map [data-landmark-hex="2,0"]').count(),0,'no neutral base for an unseen flatland landmark');
 assert.equal(await guest.locator('#map [data-poi="2,0"]').count(),0,'ordinary flatland castle two hexes away is hidden');
 if(process.env.WATER_EDGE_EVIDENCE)await guest.screenshot({path:process.env.WATER_EDGE_EVIDENCE});

 await gm.locator('[data-vtt-visibility-dock-toggle]').click();
 // The GM selects actual map geometry, not an object drop-down.
 const clickCenter=async(locator)=>{
   const p=await locator.evaluate(node=>{
     const pt=node instanceof SVGPolylineElement?node.getPointAtLength(node.getTotalLength()*.25):new DOMPoint(node.cx.baseVal.value,node.cy.baseVal.value);
     const screen=pt.matrixTransform(node.getScreenCTM());return {x:screen.x,y:screen.y};
   });await gm.mouse.click(p.x,p.y);
 };
 const directShore=gm.locator('[data-vtt-direct-shore]').first();
 const shoreKey=await directShore.getAttribute('data-vtt-direct-shore');
 await clickCenter(directShore);
 await gm.locator(`[data-vtt-selected="${shoreKey}"]`).waitFor({state:'attached'});
 await gm.getByRole('button',{name:'Снять выделение',exact:true}).click();
 const bridge=gm.locator('[data-vtt-direct-mark$=":bridge"]').first();
 const bridgeKey=await bridge.getAttribute('data-vtt-direct-mark');
 await clickCenter(bridge);
 await gm.locator(`[data-vtt-selected="${bridgeKey}"]`).first().waitFor({state:'attached'});
 await gm.getByRole('button',{name:'Снять выделение',exact:true}).click();
 await gm.locator('[data-vtt-overview-height]').click();
 await gm.waitForFunction(()=>document.querySelector('[data-vtt-overview-height]')?.getAttribute('aria-pressed')==='true');
 await guest.locator('#map [data-cell="2,0"]').waitFor({state:'attached'});
 await guest.locator('#map [data-cell="0,2"]').waitFor({state:'attached'});
 await guest.waitForFunction(()=>document.querySelectorAll('#map [data-route-kind="river"]').length===2);
 assert.deepEqual((await rivers.locator('title').allTextContents()).sort(),['Серебряная река','Тайная река']);
 assert.equal(await shores.count(),0,'no outline stroke even when the lake is openly visible');
 assert.equal(await guest.locator('#map [data-landmark-hex="2,0"]').count(),0);
 // The higher viewpoint exposes terrain, not a landmark two hexes away.
 assert.equal(await guest.locator('#map [data-poi="2,0"]').count(),0);
 // A manual disclosure still works with the observed terrain's actual colour.
 const castle=gm.locator('[data-engraved-poi="2,0"]');
 await gm.waitForFunction(()=>document.querySelector('[data-vtt-selection-count]')?.textContent==='Выбрано: 0');
 await clickCenter(castle.locator('circle'));
 const castleKey=await castle.getAttribute('data-vtt-poi-target');
 await gm.locator(`[data-vtt-selected="${castleKey}"]`).waitFor({state:'attached'});
 await gm.locator('[data-vtt-visibility-show]').click();
 await guest.locator('#map [data-poi="2,0"] circle').waitFor({state:'attached'});
 assert.notEqual(await guest.locator('#map [data-poi="2,0"] circle').getAttribute('fill'),'#b7af93');
 console.log('Crows water edges: local lake tile and river visible, remote lake withheld, no angular shoreline stroke');
}catch(error){
 console.error('GM high',await gm.locator('[data-vtt-overview-height]').getAttribute('aria-pressed').catch(()=>null));
 console.error('guest cells',await guest.locator('#map [data-cell]').evaluateAll(nodes=>nodes.map(el=>el.getAttribute('data-cell'))));
 console.error('master cells',await gm.locator('polygon.hex[data-hex-key]').evaluateAll(nodes=>nodes.map(el=>el.getAttribute('data-hex-key'))));
 throw error;
}finally{await Promise.all(contexts.map(c=>c.close()));await browser.close();await new Promise(r=>server.httpServer.close(r))}
