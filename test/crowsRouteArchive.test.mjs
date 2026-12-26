import test from 'node:test';
import assert from 'node:assert/strict';
import {regionFixture} from './helpers/region-fixture.mjs';
import {candidateRoom,nextRoom,roomView,restoreRoom,serialiseRoom,confirmedRoomSnapshot} from '../scripts/vtt-preview/room-model.mjs';
import {routeArchivePage,movementHistoryPage} from '../scripts/vtt-preview/confirmed-route.mjs';

const home={q:2,r:0},away={q:1,r:0};
const room=(position=home,{crows=true,hasHome=true,orphan=false}={})=>{
 const save=regionFixture();save.ui.crowsEnabled=crows;
 save.map.crowsSettlements={starterGranted:true,byPoi:{
  [orphan?'poi:2:2,0':'poi:1:2,0']:{home:hasHome,prosperity:0,buildings:[]}
 }};
 return {...candidateRoom({save,position,routes:[],marks:[],pois:[]},new Set()),calendar:{mode:'date',date:{year:100,month:1,day:1}},
  masterKey:'m'.repeat(32),playerPath:'/play/'+'p'.repeat(22),mapDigest:'a'.repeat(64),retiredPlayerKeys:[]};
};
const act=(r,kind,fields={},master=true)=>nextRoom(r,{kind,revision:r.state.revision,...fields},master,{});
const settle=r=>r.travelMemory?{...r,travelMemory:{...r.travelMemory,startedAt:Date.now()-10_000}}:r;
const move=async(r,route)=>{
 r=await act(settle(r),'propose-route',{route});assert.ok(r);
 const moved=await act(r,'confirm');assert.ok(moved);
 return moved;
};
test('real Crows confirmed return archives exactly once, retains latest move and starts a fresh route on departure',async()=>{
 const initial=room();
 const departed=await move(initial,[3]);
 assert.deepEqual(departed.state.position,away);
 const id=departed.routeJournal.active.id;
 const first=departed.routeJournal.active.turns[0];
 assert.equal(departed.routeJournal.archive.length,0);
 const proposed=await act(departed,'propose',{direction:0});
 assert.equal(proposed.routeJournal.active.id,id,'proposal is not arrival');
 assert.equal(await act(proposed,'confirm',{},false),null);
 const arrived=await act(proposed,'confirm');assert.ok(arrived);
 assert.deepEqual(arrived.state.position,home);
 assert.equal(arrived.routeJournal.active,null);
 assert.equal(arrived.routeJournal.archive.length,1);
 assert.equal(arrived.routeJournal.archive[0].id,id);
 assert.equal(arrived.routeJournal.archive[0].turns[0].id,first.id);
 assert.equal(arrived.routeJournal.archive[0].turns[1].order,2);
 assert.equal(roomView(arrived,true).lastRouteTurn.order,2);
 assert.equal(roomView(arrived,true).routeExpeditionId,undefined);
 assert.equal(roomView(arrived,false).lastRouteTurn,undefined);
 assert.equal(await act(arrived,'confirm'),null,'duplicate confirm cannot rearchive');
 const oldAPI={kind:'finish-route-expedition',revision:arrived.state.revision,expeditionId:id};
 assert.deepEqual((await nextRoom(arrived,oldAPI,true,{})).routeJournal,arrived.routeJournal);
 const restored=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(arrived))),new Set());
 assert.deepEqual(restored.routeJournal,arrived.routeJournal);
 assert.equal(confirmedRoomSnapshot(restored).position.q,home.q);
 const second=await move(restored,[3]);assert.notEqual(second.routeJournal.active.id,id);
 assert.equal(second.routeJournal.active.turns[0].order,3);
 assert.deepEqual(second.routeJournal.archive,arrived.routeJournal.archive);
 assert.deepEqual(movementHistoryPage(second.routeJournal,null,undefined).rows.map(r=>r.id),
  [second.routeJournal.active.turns[0].id,...arrived.routeJournal.archive[0].turns.slice().reverse().map(t=>t.id)]);
});
test('started away, crossed home, and relocated home are distinguished; no additional resource/visibility/date changes',async()=>{
 const outside=room(away);
 const direct=await move(outside,[0]);
 assert.equal(direct.routeJournal.archive.length,1,'confirmed first arrival from outside closes the first ever route');
 const crossed=await move(outside,[0,0]);assert.deepEqual(crossed.state.position,{q:3,r:0});
 assert.equal(crossed.routeJournal.archive.length,0,'crossing home but finishing elsewhere is not arrival');
 const relocated=await act(settle(crossed),'relocate-party',{position:home});assert.ok(relocated);
 assert.deepEqual(relocated.routeJournal,crossed.routeJournal,'absolute relocation records no turn or finish');
 const left=await move(relocated,[3]);assert.equal(left.routeJournal.active.id,crossed.routeJournal.active.id);
 const returned=await move(left,[0]);assert.equal(returned.routeJournal.archive.length,1);
 assert.equal(returned.routeJournal.archive[0].turns.length,3,'no invented relocation turn');
 const ordinary=await move(room(away,{hasHome:false}),[0]);
 assert.equal(ordinary.routeJournal.archive.length,0);
 for(const field of ['calendar','inventory','expedition','visibilityOverrides','history','mapMemory']){
  assert.deepEqual(direct[field],ordinary[field],field+' must be identical to normal movement');
 }
 assert.equal((await move(room(away,{orphan:true}),[0])).routeJournal.archive.length,0,'orphaned home locator is not a real settlement');
});
test('Classic never auto-archives; ongoing route is accessible only via optional archive listing alongside old archived expeditions',async()=>{
 const legacy=await move(room(away,{crows:false}),[0]);
 assert.equal(legacy.routeJournal.archive.length,0);
 const active=legacy.routeJournal.active;
 assert.deepEqual(routeArchivePage(legacy.routeJournal,null,0),{expeditions:[],nextOffset:null});
 assert.equal(routeArchivePage(legacy.routeJournal,active.id,0),null);
 assert.deepEqual(routeArchivePage(legacy.routeJournal,null,0,10,true),{expeditions:[{id:active.id,number:1,active:true,from:away,to:home,stepCount:1}],nextOffset:null});
 assert.deepEqual(routeArchivePage(legacy.routeJournal,active.id,0,10,true).turns,active.turns);
 assert.equal(await act(legacy,'finish-route-expedition',{expeditionId:active.id},false),null,'guest cannot archive');
 const finished=await act(legacy,'finish-route-expedition',{expeditionId:active.id});
 assert.ok(finished);assert.equal(finished.routeJournal.active,null);assert.equal(finished.routeJournal.archive.length,1);
 for(const field of ['calendar','inventory','expedition','visibilityOverrides','history','mapMemory'])assert.deepEqual(finished[field],legacy[field],field+' unchanged by archive');
 assert.deepEqual((await act(finished,'finish-route-expedition',{expeditionId:active.id})).routeJournal,finished.routeJournal,'retry idempotent');
 const restored=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(finished))),new Set());assert.deepEqual(restored.routeJournal,finished.routeJournal);
 const withCurrent=await move(finished,[3]);
 const newId=withCurrent.routeJournal.active.id;
 assert.deepEqual(routeArchivePage(withCurrent.routeJournal,null,0,1,true).expeditions.map(r=>r.id),[newId]);
 assert.equal(routeArchivePage(withCurrent.routeJournal,null,0,1,true).nextOffset,1);
 assert.deepEqual(routeArchivePage(withCurrent.routeJournal,null,1,1,true).expeditions.map(r=>r.id),[active.id]);
 assert.deepEqual(routeArchivePage(withCurrent.routeJournal,null,0).expeditions.map(r=>r.id),[active.id]);
});
