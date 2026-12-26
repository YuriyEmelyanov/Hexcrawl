import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {regionFixture} from './helpers/region-fixture.mjs';
import {candidateRoom,nextRoom,roomView,confirmedRoomSnapshot,restoreRoom,serialiseRoom} from '../scripts/vtt-preview/room-model.mjs';
import {anchorVttVillageCycle,villageCycleProgress,advanceVttCalendar,vttCalendarDay,projectVttCalendar,readVttCalendar} from '../src/vttCalendar.ts';
import {crowVillageCycleHome,resolveCrowVillageCycle,villageCycleEvent} from '../scripts/vtt-preview/crow-village-cycle.mjs';
import {rollHistoryPage} from '../scripts/vtt-preview/roll-history.mjs';
const date={mode:'date-time',date:{year:2000,month:1,day:1},time:'12:00',climate:'spring'};
const home='poi:1:2,0',other='poi:1:1,0';
const digestMap=async data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
async function room(prosperity=0,crows=true){
 const save=regionFixture();save.ui.crowsEnabled=crows;save.map.crowsSettlements={starterGranted:true,byPoi:{[home]:{home:true,prosperity,buildings:[{type:'beacon',level:1}]},[other]:{home:false,prosperity:7,buildings:[{type:'shop',level:1}]}}};
 const value=candidateRoom({save,position:{q:2,r:0},routes:[],marks:[],pois:[]},new Set());
 return {...value,masterKey:'m'.repeat(32),playerPath:'/play/'+'p'.repeat(22),mapDigest:await digestMap([value.state.mapMode,save.map]),retiredPlayerKeys:[],calendar:anchorVttVillageCycle(date)};
}
const advance=(r,n)=>({...r,calendar:advanceVttCalendar(r.calendar,n,'days')});
const complete=(r,growth,random=()=>.5,master=true,revision=r.state.revision)=>nextRoom(r,{kind:'complete-village-cycle',revision,growth},master,{digestMap,random});
const getHome=r=>r.authorSave.map.crowsSettlements.byPoi[home];
test('all 30 village event results exist and only unambiguous prosperity effects apply',async()=>{
 for(let i=-9;i<=20;i++)assert.ok(villageCycleEvent(i),String(i));
 assert.equal(villageCycleEvent(-10),undefined);assert.equal(villageCycleEvent(21),undefined);
 for(const [prev,growth,random,pros,event,result] of [[0,'none',.5,-1,5,-1],[0,'already',.5,0,6,0],[0,'spending',.5,1,7,1],[10,'spending',.9,10,20,10],[-10,'none',0,-10,-9,-10],[-7,'already',0,-7,-6,-8],[7,'already',.9,7,17,8],[10,'already',.6,10,17,10]]){
  const r=await room(prev);let calls=0;const changed=resolveCrowVillageCycle(r,growth,vttCalendarDay(date),()=>{calls++;return random;});assert.ok(changed);
  assert.equal(calls,1);assert.equal(changed.result.prosperity,pros);assert.equal(changed.result.event,event);assert.equal(changed.result.resultProsperity,result);assert.equal(getHome(changed.room).prosperity,result);assert.equal(getHome(r).prosperity,prev);assert.equal(changed.room.authorSave.map.crowsSettlements.byPoi[other].prosperity,7);assert.equal(changed.room.rollHistory.length,1);
  assert.equal(rollHistoryPage(changed.room.rollHistory,null,false).rows.length,0);
 }
});
test('cycle completion is GM-only, due-only, single roll; canonical map hash/export and date remain consistent',async()=>{
 let r=await room();assert.ok(crowVillageCycleHome(r));assert.equal(await complete(advance(r,19),'none'),null);
 r=advance(r,20);assert.equal(await complete(r,'none',()=>{throw Error('guest rolled');},false),null);
 assert.equal(await complete(r,'none',()=>{throw Error('stale rolled');},true,r.state.revision-1),null);
 assert.equal(await complete(r,'invalid',()=>{throw Error('invalid rolled');}),null);
 let calls=0;const done=await complete(r,'none',()=>{calls++;return .5;});assert.ok(done);assert.equal(calls,1);
 assert.equal(getHome(done).prosperity,-1);assert.deepEqual(done.calendar.date,r.calendar.date);assert.equal(done.calendar.time,r.calendar.time);assert.equal(done.calendar.climate,r.calendar.climate);assert.equal(villageCycleProgress(done.calendar).progress,0);
 assert.equal(done.calendar.villageCycleLast.day,vttCalendarDay(r.calendar));assert.ok(readVttCalendar(done.calendar));assert.equal(projectVttCalendar(done.calendar).villageCycleLast,undefined);
 assert.notEqual(done.mapDigest,r.mapDigest);assert.equal(done.mapDigest,await digestMap(['crows',done.authorSave.map]));assert.equal(roomView(done,true).villageCycleHome,home);assert.equal(roomView(done,false).villageCycleHome,undefined);
 assert.equal(await complete(done,'none',()=>{throw Error('duplicate rolled');}),null);
 const restored=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(done))),new Set());assert.equal(getHome(restored).prosperity,-1);assert.deepEqual(confirmedRoomSnapshot(restored).calendar,done.calendar);
 const overdue=advance(done,45);const next=await complete(overdue,'already',()=>.5);assert.equal(villageCycleProgress(next.calendar).elapsed,25);assert.equal(next.calendar.villageCycleLast.day,done.calendar.villageCycleAnchor+20);assert.deepEqual(next.calendar.date,overdue.calendar.date);
 const badHome={...r,authorSave:{...r.authorSave,map:{...r.authorSave.map,crowsSettlements:{starterGranted:false,byPoi:{}}}}};assert.equal(await complete(badHome,'none',()=>{throw Error('no home rolled');}),null);
 const classic=advance(await room(0,false),20);assert.equal(await complete(classic,'none',()=>{throw Error('classic rolled');}),null);
});
