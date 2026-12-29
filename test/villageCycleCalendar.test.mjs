import test from 'node:test';
import assert from 'node:assert/strict';
import {regionFixture} from './helpers/region-fixture.mjs';
import {candidateRoom,initialiseRoomWidgets,nextRoom,roomView,confirmedRoomSnapshot,restoreRoom,serialiseRoom} from '../scripts/vtt-preview/room-model.mjs';
import {anchorVttVillageCycle,villageCycleProgress,completeVttVillageCycle,advanceVttCalendar,readVttCalendar,projectVttCalendar,vttCalendarDay} from '../src/vttCalendar.ts';

const date={mode:'date-time',date:{year:2000,month:2,day:19},time:'17:42',parts:['date','time'],climate:'winter'};
const progress=(elapsed)=>({elapsed,progress:Math.min(20,elapsed),due:elapsed>=20,overdue:Math.max(0,elapsed-20)});
const fixture=(crows=true)=>{
 const save=regionFixture();save.ui.crowsEnabled=crows;
 return {...candidateRoom({save,position:null,routes:[],marks:[],pois:[]},new Set()),masterKey:'m'.repeat(32),playerPath:'/play/'+'p'.repeat(22),mapDigest:'a'.repeat(64),retiredPlayerKeys:[]};
};
const act=(r,kind,fields={},master=true)=>nextRoom(r,{kind,revision:r.state.revision,...fields},master,{});
test('village cycle starts at a calendar day and counts midnights, leap/overdue days; completion changes anchor only',()=>{
 const anchored=anchorVttVillageCycle(date);
 assert.deepEqual(villageCycleProgress(anchored),progress(0));
 assert.deepEqual(villageCycleProgress(advanceVttCalendar(anchored,6,'hours')),progress(0));
 assert.deepEqual(villageCycleProgress(advanceVttCalendar(anchored,7,'hours')),progress(1));
 assert.equal(completeVttVillageCycle(advanceVttCalendar(anchored,19,'days')),undefined);
 const overdue=advanceVttCalendar(anchored,45,'days');
 assert.deepEqual(villageCycleProgress(overdue),progress(45));
 const complete=completeVttVillageCycle(overdue);
 assert.deepEqual({...complete,villageCycleAnchor:overdue.villageCycleAnchor},overdue);
 assert.deepEqual(villageCycleProgress(complete),progress(25));
 assert.deepEqual(villageCycleProgress(completeVttVillageCycle(complete)),progress(5));
 assert.equal(projectVttCalendar(anchored).villageCycleAnchor,undefined);
 assert.equal(readVttCalendar({...anchored,villageCycleAnchor:-99999999}),undefined);
 assert.equal(readVttCalendar({...anchored,villageCycleAnchor:1.5}),undefined);
 assert.deepEqual(readVttCalendar(anchored),anchored);
});
test('authoritative Crows date anchors at placed first date; date/season edits cannot reset; restore preserves, guest/classic omit',async()=>{
 let r=fixture();
 r=await act(r,'place-party',{position:{q:2,r:0},calendar:{...date,villageCycleAnchor:1}});
 assert.ok(r);
 assert.equal(r.calendar.villageCycleAnchor,vttCalendarDay(date));
 assert.deepEqual(villageCycleProgress(r.calendar),progress(0));
 const control={...date,date:{year:2000,month:3,day:25},climate:'spring'};
 r=await act(r,'set-calendar',{calendar:{...control,villageCycleAnchor:vttCalendarDay(control)}});
 assert.equal(r.calendar.villageCycleAnchor,vttCalendarDay(date));
 assert.deepEqual(villageCycleProgress(r.calendar),progress(35));
 assert.equal(r.calendar.climate,'spring');
 assert.equal(roomView(r,false).calendar,undefined);
 assert.equal(roomView(r,false).calendarDisplay.villageCycleAnchor,undefined);
 assert.equal(confirmedRoomSnapshot(r).calendar.villageCycleAnchor,vttCalendarDay(date));
 const cycleResult={home:'Кальтенхоф',day:vttCalendarDay(control),growth:'none',previous:0,prosperity:-1,die:4,event:3,detail:{ru:'Событие',en:'Event'},resultProsperity:-1};
 r={...r,calendar:{...r.calendar,villageCycleLast:cycleResult}};
 assert.equal(readVttCalendar({...r.calendar,villageCycleLast:{...cycleResult,event:20}}),undefined);
 assert.equal(projectVttCalendar(r.calendar).villageCycleLast,undefined);
 const restored=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),new Set());
 assert.deepEqual(restored.calendar,r.calendar);
 assert.deepEqual(villageCycleProgress(restored.calendar),progress(35));
 const back=await act(restored,'set-calendar',{calendar:date});
 assert.deepEqual(villageCycleProgress(back.calendar),progress(0));
 assert.deepEqual(back.calendar.villageCycleLast,cycleResult);
 const classic=await act(fixture(false),'place-party',{position:{q:2,r:0},calendar:date});
 assert.equal(classic.calendar.villageCycleAnchor,undefined);
 assert.equal(await act(r,'set-calendar',{calendar:date},false),null);
});

test('first placement anchors the selected campaign date, independent of temporary random pre-game year',async()=>{
 const campaign={mode:'date-time',date:{year:917,month:9,day:17},time:'09:00',parts:['date','time']};
 for(const year of [1,9999]){
  const provisional={...fixture(),calendar:{...date,date:{year,month:1,day:1}}};
  assert.equal(provisional.calendar.villageCycleAnchor,undefined);
  const placed=await act(provisional,'place-party',{position:{q:2,r:0},calendar:campaign});
  assert.ok(placed);assert.equal(placed.calendar.villageCycleAnchor,vttCalendarDay(campaign));
  assert.deepEqual(villageCycleProgress(placed.calendar),progress(0));
  const later=await act(placed,'advance-calendar',{amount:45,unit:'days'});
  assert.deepEqual(villageCycleProgress(later.calendar),progress(45));
  const restored=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(later))),new Set());
  assert.deepEqual(villageCycleProgress(restored.calendar),progress(45));
 }
});

test('new Crows games automatically account for time; manual cycle corrections do not alter date, anchor, privacy, or cycle completion',async()=>{
 let r=initialiseRoomWidgets(fixture());assert.equal(r.expedition.clock,true);
 assert.equal(initialiseRoomWidgets(fixture(false)).expedition,undefined);
 r=await act(r,'place-party',{position:{q:2,r:0},calendar:date});const anchor=r.calendar.villageCycleAnchor;
 assert.equal(await act(r,'adjust-village-cycle',{delta:1},false),null);
 assert.equal(await act(r,'adjust-village-cycle',{delta:-1}),null);
 for(let i=0;i<4;i++)r=await act(r,'adjust-village-cycle',{delta:1});
 assert.deepEqual(villageCycleProgress(r.calendar),progress(4));assert.deepEqual(r.calendar.date,date.date);assert.equal(r.calendar.time,date.time);assert.equal(r.calendar.villageCycleAnchor,anchor);
 assert.equal(roomView(r,false).calendarDisplay.villageCycleOffset,undefined);
 assert.equal(await act(r,'adjust-village-cycle',{delta:99}),null);
 r=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),new Set());assert.equal(r.calendar.villageCycleOffset,4);
 r=await act(r,'adjust-village-cycle',{delta:-1});assert.deepEqual(villageCycleProgress(r.calendar),progress(3));
 const edited=await act(r,'set-calendar',{calendar:{...date,villageCycleAnchor:anchor,villageCycleOffset:100}});assert.equal(edited.calendar.villageCycleOffset,3);
 const due=advanceVttCalendar(edited.calendar,17,'days');assert.equal(villageCycleProgress(due).due,true);
 const next=completeVttVillageCycle(due);assert.deepEqual(villageCycleProgress(next),progress(0));assert.deepEqual(next.date,due.date);
});


test('cycle correction stale revision is definitive only for an authorized valid request; no progress is consumed until a current revision applies',async()=>{
 const room=await act(initialiseRoomWidgets(fixture()),'place-party',{position:{q:2,r:0},calendar:date});
 const stale={kind:'adjust-village-cycle',delta:1,revision:room.state.revision};
 const changed=await act(room,'set-weather',{operation:'choose',weather:'clear'});
 assert.ok(changed.state.revision>stale.revision);
 assert.deepEqual(changed.calendar,room.calendar);
 let rejected;
 const tryAction=(r,action,master=true)=>nextRoom(r,action,master,{rejected:code=>{rejected=code;}});
 assert.equal(await tryAction(changed,stale),null);
 assert.equal(rejected,'room-changed');
 assert.deepEqual(villageCycleProgress(changed.calendar),progress(0));
 for(const [command,master] of [[stale,false],[{...stale,delta:0},true],[{...stale,revision:changed.state.revision+1},true]]){
  rejected=undefined;assert.equal(await tryAction(changed,command,master),null);assert.equal(rejected,undefined);
 }
 const plus=await tryAction(changed,{...stale,revision:changed.state.revision});assert.deepEqual(villageCycleProgress(plus.calendar),progress(1));
 rejected=undefined;assert.equal(await tryAction(plus,stale),null);assert.equal(rejected,'room-changed');
 const minus=await tryAction(plus,{...stale,delta:-1,revision:plus.state.revision});assert.deepEqual(villageCycleProgress(minus.calendar),progress(0));
 assert.deepEqual(minus.calendar.date,room.calendar.date);assert.equal(minus.calendar.villageCycleAnchor,room.calendar.villageCycleAnchor);
});
