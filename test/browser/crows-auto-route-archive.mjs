import assert from 'node:assert/strict';
import {freshR4,tab} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
import {waitVttResume} from './vtt-start.mjs';

const map=regionFixture();
map.map.crowsSettlements={starterGranted:true,byPoi:{'poi:1:2,0':{home:true,prosperity:0,buildings:[{type:'beacon',level:5}]}}};
map.map.roads=[{id:1,regionId:1,segments:[{from:{q:2,r:0},to:{q:1,r:0},kind:'road'},{from:{q:1,r:0},to:{q:0,r:0},kind:'road'}]}];
map.map.biomeOverrideByHexKey={};
map.counters.nextRoadId=2;
map.map.rivers=[];map.map.crossings=[];
const {gm,guests:[guest],errors,close}=await freshR4({map,guestCount:1});
async function openJournal(){
 const journal=gm.locator('[data-vtt-route-journal]');
 // v27 movement is inline; the integrated movement-subtab build may need
 // the one tab click first. No additional application actions.
 if(!await journal.isVisible()){
  const move=gm.getByRole('button',{name:'Перемещение',exact:true});
  if(await move.count())await move.first().click();
 }
 await journal.waitFor();
 return journal;
}
const current=/^Текущий маршрут/;
const move=async(direction,key)=>{
 await clickVttNeighbor(gm,direction);await gm.locator('[data-vtt-confirm]').click();
 await gm.locator('[data-vtt-party="'+key+'"]').waitFor({state:'attached'});
};
try{
 let journal=await openJournal();
 assert.equal(await journal.locator('[data-vtt-end-expedition]').count(),0);
 assert.equal(await journal.locator('details').count(),0);
 await move(3,'1,0');
 await journal.locator('[data-vtt-route-archive]').click();await journal.getByRole('button',{name:current}).click();
 await journal.getByText('2, 0 → 1, 0',{exact:false}).waitFor();
 await journal.locator('[data-vtt-route-last]').click();
 await move(0,'2,0');
 await journal.locator('[data-vtt-route-last]').filter({hasText:'Шагов 1'}).waitFor();
 await journal.getByText('1, 0 → 2, 0',{exact:false}).waitFor();
 await journal.locator('[data-vtt-route-archive]').click();
 await journal.getByRole('button',{name:/^Вылазка 1/}).click();
 await journal.getByRole('button',{name:'Ход 1',exact:true}).click();
 await journal.getByText('2, 0 → 1, 0',{exact:false}).waitFor();
 await journal.getByRole('button',{name:'Ход 2',exact:true}).click();
 await journal.getByText('1, 0 → 2, 0',{exact:false}).waitFor();
 assert.equal(await journal.locator('details').count(),0);
 assert.equal(await guest.locator('[data-vtt-route-journal]').count(),0);
 await gm.reload();await waitVttResume(gm);await tab(gm,'hexcrawl');
 journal=await openJournal();
 await journal.locator('[data-vtt-route-archive]').click();await journal.getByRole('button',{name:/^Вылазка 1/}).waitFor();
 assert.equal(await journal.getByRole('button',{name:current}).count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS real Crows confirmed return closes archive once; current and archived turns accessible, no finish/disclosures, F5.');
}finally{await close();}
