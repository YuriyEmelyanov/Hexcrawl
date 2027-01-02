import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const top=resolve(process.argv[2]??resolve(import.meta.dirname,'../v7-thisway-browser-sync'));
const load=p=>import(pathToFileURL(resolve(top,p)).href);
const {candidateRoom,nextRoom,roomView,roomHeroView,serialiseRoom,restoreRoom,editedRoom,roomMapVersion}=await load('scripts/vtt-preview/room-model.mjs');
const {emptyExpedition}=await load('scripts/vtt-preview/expedition.mjs');
const {pace}=await load('src/expedition.ts');
const {vttCalendarMinute}=await load('src/vttCalendar.ts');
const {regionFixture}=await load('test/helpers/region-fixture.mjs');
const icon='/poi/v2/land/village.svg',icons=new Set([icon]);
const p=q=>({q,r:0}), uid=()=>crypto.randomUUID(), a=uid(),b=uid(),pa=uid(),pb=uid(),ta='a'.repeat(64),tb='b'.repeat(64);
const mkSave=(changed=false)=>{const s=regionFixture();s.ui.crowsEnabled=false;s.ui.generationMode='classic';s.map.regions[0].hexes=[0,1,2,3,4,5,6].map(p);s.map.regions[0].heightLevel=1;s.map.regions[0].biomeId='open_plains';s.map.regions[0].pointsOfInterest=[];s.map.regions[0].pointOfInterestKinds={};s.map.regions[0].suppressCentralPoi=true;s.map.regions[1].hexes=[p(20)];s.map.regions[1].heightLevel=1;s.map.regions[1].pointsOfInterest=[];s.map.regions[1].suppressCentralPoi=true;s.map.regions[1].pointOfInterestKinds={};s.map.biomeOverrideByHexKey=changed?{'1,0':'mountains'}:{};s.map.roads=[];s.map.rivers=[];s.map.crossings=[];return s;};
const mk=(changed,position=p(0))=>({...candidateRoom({save:mkSave(changed),position,routes:[],marks:[],pois:[]},icons),mapDigest:(changed?'1':'0').repeat(64)});
const opts=token=>({sharedHeroControl:true,heroAccessToken:token,digestMap:async x=>x});
const act=(r,kind,fields={},master=true, token=ta)=>nextRoom(r,{kind,revision:r.state.revision,...fields},master,opts(master?undefined:token));
const summary=r=>({position:r.state.position,minutes:vttCalendarMinute(r.calendar),time:r.calendar.time,date:r.calendar.date,turns:r.routeJournal?.active?.turns.length??0,proposal:r.state.proposedRoute});
const reload=r=>restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),icons);
const settled=r=>r.travelMemory?{...r,travelMemory:{...r.travelMemory,startedAt:Date.now()-10000}}:r;
const state=async(r)=>{const m=roomView(r,true),u=roomView(r,false,undefined,pa),v=roomView(r,false,undefined,pb);const av=await roomHeroView(r,ta,async x=>x,true),bv=await roomHeroView(r,tb,async x=>x,true);
 const x=(j)=>({steps:j.steps,segments:j.segments,minutes:pace(j).mins,km:pace(j).km,arrival:pace(j).arrival,classic:!j.day});
 assert.ok(av&&bv);assert.deepEqual(x(av.expedition),x(bv.expedition));assert.equal(av.expedition.day,undefined);assert.equal(bv.expedition.day,undefined);
 return {master:x(m.expedition),A:x(av.expedition),B:x(bv.expedition),positions:[m.position,u.position,v.position],known:u.cells.map(c=>[c.q,c.r,c.biome]),remembered:u.rememberedKeys,proposal:u.proposedRoute,calendar:u.calendarDisplay};};
let r={...mk(false),masterKey:'m'.repeat(32),playerPath:'/play/'+'p'.repeat(22),retiredPlayerKeys:[],calendar:{mode:'date-time',date:{year:100,month:7,day:1},time:'20:00',parts:['date','time']},heroCards:[{id:a,name:'Ada',revision:0,description:''},{id:b,name:'Bram',revision:0,description:''}],heroAccess:{revision:1,players:[{id:pa,name:'P1',digest:ta},{id:pb,name:'P2',digest:tb}],assignments:{[a]:pa,[b]:pb}},expedition:{...emptyExpedition(),clock:true,km:8.04672,profiles:[a,b].map(id=>({id,away:false,pace:5,load:0,limit:10,color:'#ff947b'})),costs:[{terrain:'open_plains',factor:1},{terrain:'mountains',factor:3}]}};
r=await act(r,'set-visibility-mode',{mode:'remembered'});assert.ok(r);assert.equal(await act(r,'set-visibility-mode',{mode:'current'},false),null);
r=await act(r,'propose-route',{route:[0,0,0,0]},false);assert.ok(r);const outward=await state(r);assert.equal(outward.master.steps,4);assert.equal(outward.A.steps,0);assert.equal(outward.B.steps,0);assert.deepEqual(outward.proposal,[0,0,0,0]);assert.equal(await act(r,'confirm',{},false),null);assert.equal(await act(r,'cancel',{},false,tb),null);const outset=summary(r);assert.equal(outset.time,'20:00');
const old=await act(r,'confirm');assert.ok(old);assert.equal(old.state.position.q,4);assert.equal(vttCalendarMinute(old.calendar)-vttCalendarMinute(r.calendar),outward.master.minutes);assert.equal(await act(old,'confirm'),null);r=settled(old);const arrived=await state(r);assert.ok(arrived.remembered.includes('1,0'));assert.equal(arrived.known.find(c=>c[0]===1)[2],'open_plains');
// Proposed return into previously visited land; a GM map edit changes one unseen hex.
r=await act(r,'propose-route',{route:[3,3,3,3]},false,tb);assert.ok(r);const knownBefore=await state(r);assert.equal(knownBefore.A.steps,4);assert.equal(knownBefore.A.minutes,knownBefore.master.minutes);
const staleCommand={kind:'confirm',revision:r.state.revision,routeBasis:r.routeInputRevision};
const edited=editedRoom(r,mk(true,r.state.position),r.state.revision,uid());assert.ok(edited);assert.equal(await nextRoom(edited,staleCommand,true,opts()),null);assert.deepEqual(summary(edited),summary(r));r=edited;
const postEdit=await state(r);assert.equal(postEdit.known.find(c=>c[0]===1)[2],'open_plains');assert.equal(postEdit.A.minutes,knownBefore.A.minutes);assert.ok(postEdit.master.minutes>postEdit.A.minutes);assert.ok(!postEdit.A.segments.some(s=>s.terrain==='mountains'));
// Reload retains actual and remembered terrain separately, and proposal.
r=reload(r);const restored=await state(r);assert.deepEqual(restored,postEdit);
// GM Hide makes same route cost unknown to guests, but declared four-step intention remains. No state/cost leakage on cancellation.
let hidden=await act(r,'set-object-visibility',{visibility:'hide',targets:['hex:1,0']});assert.ok(hidden);const hiddenView=await state(hidden);assert.equal(hiddenView.A.steps,0);assert.equal(hiddenView.B.steps,0);assert.deepEqual(hiddenView.proposal,[3,3,3,3]);assert.equal(hiddenView.known.some(c=>c[0]===1),false);
const hiddenBefore=summary(hidden);hidden=await act(hidden,'cancel',{},false,tb);assert.ok(hidden);assert.equal(summary(hidden).minutes,hiddenBefore.minutes);assert.equal(summary(hidden).turns,hiddenBefore.turns);assert.deepEqual(summary(hidden).position,hiddenBefore.position);
// Confirm latest known-intent route in non-hidden branch, actual time is GM forecast and memory catches up.
const ret=await act(r,'confirm',{routeBasis:r.routeInputRevision});assert.ok(ret);assert.equal(ret.state.position.q,0);assert.equal(vttCalendarMinute(ret.calendar)-vttCalendarMinute(r.calendar),postEdit.master.minutes);assert.equal(ret.routeJournal.active.turns.length,2);assert.equal(await act(ret,'confirm'),null);const returnView=await state(reload(ret));assert.equal(returnView.known.find(c=>c[0]===1)[2],'mountains');
// Relocate explicitly as GM to q6 without charging or inventing a route; no guest permission and old command rejected after relocation.
const beforeReloc=settled(reload(ret)), rel={position:p(6),origin:p(0),routeBasis:beforeReloc.routeInputRevision,mapVersion:roomMapVersion(beforeReloc)};assert.equal(await act(beforeReloc,'relocate-party',rel,false),null);const relocated=await act(beforeReloc,'relocate-party',rel,true);assert.ok(relocated);assert.equal(summary(relocated).minutes,summary(beforeReloc).minutes);assert.equal(summary(relocated).turns,summary(beforeReloc).turns);assert.equal(relocated.state.position.q,6);assert.equal(await act(relocated,'relocate-party',rel),null);const afterReloc=await state(reload(relocated));assert.ok(afterReloc.known.some(c=>c[0]===0));
console.log(JSON.stringify({profile:'Classic',outwardProposal:outward,afterOutward:summary(old),knownReturn:knownBefore,afterUnseenMapEdit:postEdit,hiddenReturn:hiddenView,afterCancelled:{...summary(hidden)},confirmedReturn:summary(ret),actualReturn: returnView,relocation:summary(relocated),afterRelocation:afterReloc,sourceCue:'Party.tsx Trip hides all distance/time when j.steps=0; the declared public route remains 4 directions. This is source inference, not browser DOM.',checks:{permission:true,guestProposalOwner:true,staleConfirmRejected:true,confirmationOnce:true,reload:true,oldMapMemory:true,privateCorrection:true,actualTime:true,hiddenRouteNoForecast:true,cancelNoCharge:true,relocationNoCharge:true}}));
