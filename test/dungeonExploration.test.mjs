import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {regionFixture} from './helpers/region-fixture.mjs';
import {candidateRoom,nextRoom,roomView,confirmedMasterBackup,recoverMasterBackup,restoreRoom,serialiseRoom} from '../scripts/vtt-preview/room-model.mjs';
import {emptyExpedition} from '../scripts/vtt-preview/expedition.mjs';
import {anchorVttVillageCycle} from '../src/vttCalendar.ts';
const uuid=()=>crypto.randomUUID(),hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const icon='/poi/v2/land/tower.svg',paths=new Set([icon]);
function fixture(){const save=regionFixture();save.ui.crowsEnabled=true;const hero=uuid(),away=uuid(),torch=uuid(),lantern=uuid(),spare=uuid(),oil=uuid();const card=(id,name,crow)=>({id,name,description:'',revision:0,crow:{version:1,edition:'PT3',stamina:5,maxStamina:7,effort:1,maxEffort:2,speed:5,mind:1,agility:1,strength:1,...crow}});const cards=[card(hero,'Scout',{handEntry1:torch,handEntry2:lantern,slotEntry1:spare,slotEntry2:oil}),card(away,'Away',{})];const mk=(id,name,itemId,stack,quantity)=>({id,name,holder:hero,quantity,gear:{width:1,stack,itemId:'crow-pt3-item-'+itemId,catalogue:name}});const rows=[mk(torch,'Torch','torch',2,1),mk(lantern,'Lantern','lantern',2,1),mk(spare,'Torch','torch',2,2),mk(oil,'Oil flask','oil-flask',2,1)];
 const r=candidateRoom({save,position:{q:2,r:0},routes:[],marks:[],pois:[{q:2,r:0,icon,fill:'#112233',visibilityKey:'poi:secret',authorFields:{name:'PRIVATE TOWER'},discovery:'interaction'},{q:1,r:0,icon,fill:'#112233',visibilityKey:'poi:remote'}]},paths);
 const room={...r,calendar:anchorVttVillageCycle({mode:'date-time',date:{year:2000,month:2,day:19},time:'17:42',parts:['date','time'],climate:'winter'}),masterKey:'m'.repeat(32),playerPath:'/play/'+'p'.repeat(22),mapDigest:hash([r.state.mapMode,save.map]),retiredPlayerKeys:[],heroCards:cards,inventory:{version:1,entries:rows,receipts:[]},expedition:{...emptyExpedition(),profiles:cards.map(c=>({id:c.id,away:c.id===away,pace:5,load:0,limit:10,color:'#ff947b'}))}};
 return {room,hero,away,torch,lantern,spare,oil,point:room.pois.get('2,0')[0].noteId,remote:room.pois.get('1,0')[0].noteId};
}
const cmd=(r,op,fields={},master=true,random=()=>0)=>nextRoom(r,{kind:'dungeon',revision:r.state.revision,dungeonId:r.dungeon?.id,op,...fields},master,{now:()=>1000,digestMap:hash,sharedHeroControl:true,random});
const row=(r,id)=>r.inventory.entries.find(e=>e.id===id);
test('specific POI, party, active held light only, end-turn EN, no fictional time, exact replay, private projection and portable restore',async()=>{
 let {room:r,hero,away,torch,lantern,spare,oil,point,remote}=fixture();const date=r.calendar;
 assert.equal(await cmd(r,'enter',{pointId:remote}),null);assert.equal(await cmd(r,'enter',{pointId:point},false),null);
 r=await cmd(r,'enter',{pointId:point});assert.ok(r);assert.deepEqual(r.dungeon.party,[hero]);assert.equal(r.dungeonClock.turn,1);const entrance=r.dungeon.id;
 assert.doesNotMatch(JSON.stringify(roomView(r,false)),/PRIVATE TOWER|"dungeon"|"dungeonEntryChoices"/);assert.equal(roomView(r,false).dungeonInside,true);
 assert.equal(await cmd(r,'enter',{pointId:point}),null);assert.equal(await cmd(r,'light',{entryId:spare}),null);assert.equal(await cmd(r,'light',{entryId:torch},false),null);
 assert.equal(await nextRoom(r,{kind:'propose',direction:0,revision:r.state.revision},false,{sharedHeroControl:true}),null);
 r=await cmd(r,'light',{entryId:torch});r=await cmd(r,'light',{entryId:lantern});
 const before=r, rolls=[0,.5,0,.2];r=await cmd(r,'next',{turn:1},true,()=>rolls.shift());assert.ok(r);assert.equal(r.dungeonClock.turn,2);assert.equal(r.dungeon.lastCheck.die,3);assert.equal(r.dungeon.encounters.length,1);assert.equal(row(r,torch).quantity,0);assert.equal(row(r,spare).quantity,2);assert.equal(row(r,lantern).gear.lightDice,1);assert.deepEqual(r.calendar,date);assert.equal(r.heroCards[0].crow.handEntry1,undefined);
 assert.equal(await cmd(r,'next',{turn:1}),null);assert.equal(await nextRoom(r,{kind:'dungeon',op:'next',dungeonId:entrance,turn:1,revision:before.state.revision},true),null);assert.equal(await nextRoom(r,{kind:'dungeon-clock',op:'next',revision:r.state.revision},true),null);
 const pending=r.dungeon.encounters[0].id;
 r=await cmd(r,'battle',{encounterId:pending});assert.equal(r.battleScene.status,'paused');assert.deepEqual(r.battleScene.participants.filter(p=>p.kind==='hero').map(p=>p.heroId),[hero]);assert.equal(roomView(r,false).battleScene,undefined);const scene=r.battleScene.id;
 r=await cmd(r,'battle',{encounterId:pending});assert.equal(r.battleScene.id,scene);assert.equal(Object.keys(r.battleSceneArchive).length,0);
 const serial=JSON.parse(JSON.stringify(serialiseRoom(r)));r=restoreRoom(serial,paths);assert.equal(r.dungeon.id,entrance);assert.equal(r.dungeon.encounters[0].sceneId,scene);assert.equal(row(r,lantern).gear.lightDice,1);
 const backup=await confirmedMasterBackup(r,hash);r=await recoverMasterBackup(r.masterKey,{snapshot:backup,save:r.authorSave},hash,paths);assert.equal(r.dungeon.id,entrance);assert.equal(r.battleScene.id,scene);assert.equal(row(r,lantern).gear.lightDice,1);
 r=await nextRoom(r,{kind:'battle-open',sceneId:scene,revision:r.battleScene.revision},true);assert.ok(r);assert.equal(await cmd(r,'exit'),null);r=await cmd(r,'resolve',{encounterId:pending});assert.equal(r.battleScene.status,'paused');assert.equal(r.dungeon.encounters.length,0);
 r=await cmd(r,'douse',{entryId:lantern},true,()=>0);assert.equal(row(r,lantern).gear.lightDice,0);r=await cmd(r,'refuel',{entryId:lantern});assert.equal(row(r,oil).quantity,0);assert.equal(row(r,lantern).gear.lightDice,2);r=await cmd(r,'exit');assert.equal(r.dungeon,undefined);assert.equal(r.dungeonClock,undefined);assert.deepEqual(r.state.position,{q:2,r:0});assert.equal(roomView(r,false).dungeonInside,undefined);assert.deepEqual(r.calendar,date);assert.equal(r.battleScene.id,scene);assert.equal(roomView(r,false).battleScene,undefined);
 assert.equal(await cmd(r,'resolve',{encounterId:pending,dungeonId:entrance}),null);
});

import {campPreview,procedureFor} from '../scripts/vtt-preview/crow-day-procedure.mjs';
import {vttCalendarMinute} from '../src/vttCalendar.ts';
import {dawn} from '../src/crowsDay.ts';
const rest=(r,op,fields={},random=()=>.99,master=true)=>nextRoom(r,{kind:'expedition',op,revision:r.state.revision,serial:r.expedition.procedure?.serial??1,...fields},master,{now:()=>1000,digestMap:hash,sharedHeroControl:true,random});
async function restFixture(){const f=fixture();f.ration=uuid();f.room.inventory.entries.push({id:f.ration,name:'Ration',holder:f.hero,quantity:4,gear:{itemId:'crow-pt3-item-ration',catalogue:'Ration',width:1,stack:6}});f.room.expedition={...f.room.expedition,clock:true,day:{...dawn}};f.room.heroCards[0].crow={...f.room.heroCards[0].crow,slotEntry3:f.ration,stamina:2,effort:0,wound1:1,cruelty:1};f.room=await cmd(f.room,'enter',{pointId:f.point});assert.ok(f.room);return f;}
const selectCamp=async(r,exposed)=>{r=await rest(r,'crow-camp-request');assert.ok(r);assert.equal(r.expedition.procedure.camp.miasma,false,'default outside Miasma');if(exposed){r=await rest(r,'crow-camp-set',{field:'miasma',value:true});assert.ok(r);}return r;};
test('dungeon quiet rest: one EN roll, no turn-end roll, exact midpoint light depletion, no invented fictional turn duration, three-DT cooldown',async()=>{
 let {room:r,torch,lantern,spare,ration,hero}=await restFixture();const t=vttCalendarMinute(r.calendar),dungeon=r.dungeon.id;
 r=await cmd(r,'light',{entryId:torch});r=await cmd(r,'light',{entryId:lantern});r=await selectCamp(r,false);assert.equal(await cmd(r,'exit'),null);assert.equal(campPreview(r).canConfirm,true);
 r=await rest(r,'crow-camp-plan',{key:'all',enabled:false});assert.equal(campPreview(r).plan.find(x=>x.key==='camp:0').enabled,true);
 let rolls=0;const requestId=uuid(),prior=r,done=await rest(r,'crow-confirm-camp',{requestId},()=>{rolls++;return .99});assert.ok(done);r=done;
 assert.equal(rolls,1);assert.equal(r.dungeon.id,dungeon);assert.equal(r.dungeonClock.turn,2);assert.equal(r.dungeonClock.runningSince,1000);assert.equal(vttCalendarMinute(r.calendar)-t,360);
 assert.equal(row(r,torch).quantity,0);assert.equal(row(r,lantern).gear.lightDice,0);assert.equal(row(r,spare).quantity,2);assert.equal(row(r,ration).quantity,3);
 assert.equal(r.heroCards[0].crow.stamina,7);assert.equal(r.heroCards[0].crow.effort,2);assert.equal(r.heroCards[0].crow.wound1,0);assert.equal(r.heroCards[0].crow.cruelty,0);
 assert.equal(r.rollHistory.find(x=>x.restEvent?.text.en.includes('halfway through rest')).context.calendar.time,'20:42');
 assert.equal(r.expedition.procedure.last.checks.filter(c=>c.kind==='camp').length,1);assert.equal(r.expedition.procedure.last.checks.find(c=>c.kind==='camp').en,3);assert.equal(r.expedition.procedure.last.checks.some(c=>c.category),false);
 assert.equal((await nextRoom(r,{kind:'expedition',op:'crow-confirm-camp',revision:prior.state.revision,serial:prior.expedition.procedure.serial,requestId},true,{sharedHeroControl:true,random:()=>{throw Error('duplicate roll')}})),r);
 r=await selectCamp(r,false);assert.equal(campPreview(r).canConfirm,false);assert.equal(await rest(r,'crow-camp-set',{field:'afterThreeDT',value:true}),null);
 const afterSix=await nextRoom(r,{kind:'advance-calendar',amount:6,unit:'hours',revision:r.state.revision},true);assert.ok(afterSix);assert.equal(campPreview(afterSix).canConfirm,true);
 for(let i=0;i<3;i++){r=await cmd(r,'next',{turn:r.dungeonClock.turn},true,()=>.99);assert.ok(r);}
 assert.equal(vttCalendarMinute(r.calendar)-t,360);assert.equal(campPreview(r).canConfirm,true);assert.equal(campPreview(r).cooldown,0);
});
test('dungeon interruption before midpoint retains active light and supplies, preserves encounter scene, resumes fresh DT, exposed rest rolls Miasma without effort',async()=>{
 let {room:r,torch,ration,hero}=await restFixture();const t=vttCalendarMinute(r.calendar),dungeon=r.dungeon.id;r=await cmd(r,'light',{entryId:torch});r=await selectCamp(r,true);r=await rest(r,'crow-camp-set',{field:'dungeonCheckMinute',value:60});r=await rest(r,'crow-camp-set',{field:'activities',hero,value:'seclude'});let rolls=0;r=await rest(r,'crow-confirm-camp',{requestId:uuid()},()=>{rolls++;return 0});assert.ok(r);assert.equal(rolls,1);assert.equal(r.expedition.procedure.rest.phase,'event');assert.equal(r.expedition.procedure.rest.elapsed,60);assert.equal(r.expedition.procedure.checks.find(c=>c.kind==='camp').en,2);assert.equal(row(r,torch).quantity,1);assert.equal(r.dungeonClock.runningSince,null);assert.equal(r.heroCards[0].crow.stamina,2);assert.equal(await cmd(r,'next',{turn:1}),null);assert.equal(await nextRoom(r,{kind:'dungeon-clock',op:'resume',revision:r.state.revision},true),null);
 const guest=procedureFor(r,false,[r.heroCards[0]]);assert.equal(guest.procedure,undefined);assert.equal(guest.procedureRest.elapsed,60);
 const serial=JSON.parse(JSON.stringify(serialiseRoom(r)));r=restoreRoom(serial,paths);assert.equal(r.dungeon.id,dungeon);assert.equal(r.expedition.procedure.rest.elapsed,60);assert.equal(vttCalendarMinute(r.calendar)-t,60);
 r=await rest(r,'crow-check-battle',{index:r.expedition.procedure.rest.eventIndex});assert.ok(r);const scene=r.battleScene.id;assert.equal(r.battleScene.dungeonPointId,r.dungeon.pointId);assert.equal(await rest(r,'crow-camp-continue',{detail:''}),null);r=await rest(r,'crow-interrupt');assert.ok(r);assert.equal(r.dungeonClock.turn,2);assert.equal(r.heroCards[0].crow.stamina,2);assert.equal(row(r,torch).quantity,1);assert.equal(row(r,ration).quantity,3);assert.equal(r.battleScene.id,scene);assert.equal(roomView(r,true).dungeon.maps[0].id,scene);
 r=await selectCamp(r,true);r=await rest(r,'crow-camp-set',{field:'activities',hero,value:'none'});const values=[.99,.5,.5];r=await rest(r,'crow-confirm-camp',{requestId:uuid()},()=>values.shift());assert.ok(r);assert.equal(r.dungeon.id,dungeon);assert.equal(r.dungeonClock.turn,3);assert.equal(row(r,torch).quantity,0);assert.equal(row(r,ration).quantity,3,'interrupted meal not double debited');assert.equal(r.heroCards[0].crow.stamina,7);assert.equal(r.heroCards[0].crow.effort,0);assert.equal(r.heroCards[0].crow.cruelty,1);assert.equal(values.length,0);assert.equal(vttCalendarMinute(r.calendar)-t,420);
});

import {bindDungeonRestSetting,dungeonRestSettingRebase} from '../scripts/vtt-preview/command-retry.mjs';
test('dungeon GM exposure draft rebase permits definitive stale independent activity only, rejects different POI/draft and changed setting',async()=>{
 let {room:r,hero}=await restFixture();r=await rest(r,'crow-camp-request');const before=roomView(r,true);const a=bindDungeonRestSetting({kind:'expedition',op:'crow-camp-set',field:'miasma',value:true,serial:r.expedition.procedure.serial,revision:r.state.revision},before);assert.equal(a.dungeonId,r.dungeon.id);
 const later=await rest(r,'crow-camp-set',{field:'activities',hero,value:'goodSleep'});let reason;assert.equal(await nextRoom(later,a,true,{sharedHeroControl:true,rejected:x=>reason=x}),null);assert.equal(reason,'room-changed');assert.equal(dungeonRestSettingRebase(a,before,roomView(later,true)),'retry');
 const after=await nextRoom(later,{...a,revision:later.state.revision},true,{sharedHeroControl:true});assert.ok(after);assert.equal(after.expedition.procedure.camp.miasma,true);assert.equal(after.expedition.procedure.camp.activities[hero],'goodSleep');assert.equal(dungeonRestSettingRebase(a,before,roomView(after,true)),'satisfied');
 const changed=await rest(later,'crow-camp-set',{field:'hours',value:8});assert.equal(dungeonRestSettingRebase(a,before,roomView(changed,true)),'reject');
 const cancelled=await rest(later,'crow-camp-cancel');const newDraft=await rest(cancelled,'crow-camp-request');assert.equal(dungeonRestSettingRebase(a,before,roomView(newDraft,true)),'reject');assert.equal(await nextRoom(newDraft,{...a,revision:newDraft.state.revision},true,{sharedHeroControl:true}),null);
});

import {changeCrowDay} from '../scripts/vtt-preview/crow-day-procedure.mjs';
test('dungeon rest defaults safe; only owned reversible food/wound choices are exposed and writable',async()=>{
 let {room:r,hero,away,point}=fixture();
 r.expedition={...r.expedition,clock:true,day:{...dawn},profiles:r.expedition.profiles.map(p=>({...p,away:false}))};
 r.heroCards=r.heroCards.map(c=>({...c,crow:{...c.crow,wound1:1,wound2:1}}));
 r=await cmd(r,'enter',{pointId:point});assert.ok(r);
 const guest=(room,op,fields={})=>changeCrowDay(room,{kind:'expedition',op,revision:room.state.revision,serial:room.expedition.procedure?.serial??1,...fields},false,[room.heroCards.find(c=>c.id===hero)]);
 r=guest(r,'crow-camp-request');assert.ok(r);assert.equal(r.expedition.procedure.camp.miasma,false);assert.equal(campPreview(r).canConfirm,true);
 const view=procedureFor(r,false,[r.heroCards.find(c=>c.id===hero)]);assert.deepEqual(view.procedureRest.own.map(h=>h.id),[hero]);assert.equal(view.procedureRest.own[0].choice,'stock');assert.deepEqual(view.procedureRest.own[0].ordinary,[1,2]);assert.equal(view.procedure,undefined);
 assert.equal(guest(r,'crow-camp-set',{field:'food',hero:away,value:'none'}),null);
 assert.equal(guest(r,'crow-camp-set',{field:'miasma',hero,value:true}),null);
 assert.equal(guest(r,'crow-camp-set',{field:'wounds',hero,value:3}),null);
 r=guest(r,'crow-camp-set',{field:'food',hero,value:'equivalent'});assert.ok(r);assert.equal(campPreview(r).heroRows.find(h=>h.id===hero).foodOk,true);
 r=guest(r,'crow-camp-set',{field:'wounds',hero,value:2});assert.ok(r);assert.equal(campPreview(r).heroRows.find(h=>h.id===hero).wound,2);
 assert.equal(guest(r,'crow-confirm-camp',{requestId:uuid()}),null,'shared time and resources commit remains master decision');
 const done=await rest(r,'crow-confirm-camp',{requestId:uuid()});assert.ok(done);assert.equal(done.heroCards.find(c=>c.id===hero).crow.wound2,0);assert.equal(done.heroCards.find(c=>c.id===hero).crow.wound1,1);
});
test('auto-next requires true clock expiry, cannot replay, and rolls only once',async()=>{
 let {room:r}=await restFixture(),calls=0;
 const action={kind:'dungeon',op:'next',dungeonId:r.dungeon.id,turn:1,auto:true,revision:r.state.revision};
 const run=(room,revision,now)=>nextRoom(room,{...action,revision},true,{sharedHeroControl:true,now:()=>now,random:()=>{calls++;return .99;}});
 assert.equal(await run(r,r.state.revision,1000),null);assert.equal(calls,0);
 const done=await run(r,r.state.revision,1000+30*60000);assert.ok(done);assert.equal(done.dungeonClock.turn,2);assert.equal(calls,1);
 assert.equal(await run(done,done.state.revision,1000+30*60000),null);assert.equal(calls,1);
});

test('generated catalogue light, owner-only guest commands, stale/replay, master view and depletion',async()=>{
 let {room:r,hero,away,torch,lantern,spare,oil,point}=fixture();const p=uuid(),q=uuid(),t='a'.repeat(64),u='b'.repeat(64);
 r.heroAccess={revision:1,players:[{id:p,name:'P',digest:t},{id:q,name:'Q',digest:u}],assignments:{[hero]:p,[away]:q}};
 // Exact generated stock schema (starterGear + starterCatalogueKey), including legacy lantern.
 for(const row of r.inventory.entries)delete row.gear.itemId;
 delete r.heroCards[0].crow.handEntry2;delete r.heroCards[0].crow.slotEntry2;r.heroCards[1].crow.handEntry1=lantern;r.heroCards[1].crow.slotEntry1=oil;r.inventory.entries.find(x=>x.id===lantern).holder=away;r.inventory.entries.find(x=>x.id===oil).holder=away;
 r.expedition.profiles=r.expedition.profiles.map(x=>({...x,away:false}));
 const op=(room,operation,entryId,token=t,revision=room.state.revision)=>nextRoom(room,{kind:'dungeon',op:operation,entryId,dungeonId:room.dungeon.id,revision},false,{sharedHeroControl:true,heroAccessToken:token,digestMap:async x=>x,random:()=>0});
 r=await cmd(r,'enter',{pointId:point});assert.ok(r);assert.deepEqual(roomView(r,true).dungeon.lightChoices.map(x=>x.id).sort(),[torch,lantern].sort());
 assert.equal(await op(r,'light',lantern),null);assert.equal(await op(r,'light',spare),null);assert.equal(await op(r,'next',torch),null);
 const a=await (await import('../scripts/vtt-preview/room-model.mjs')).roomHeroView(r,t,async x=>x,true);assert.deepEqual(a.dungeonLights.rows.map(x=>x.id),[torch]);assert.equal(a.dungeonLights.turn,undefined);
 const previous=r.state.revision;r=await op(r,'light',torch);assert.ok(r);assert.equal(await op(r,'light',torch),null);assert.equal(await op(r,'light',lantern,u,previous),null);
 r=await op(r,'light',lantern,u);assert.ok(r);assert.equal(roomView(r,true).dungeon.lightChoices.every(x=>x.lit),true);
 r=await op(r,'douse',lantern,u);assert.ok(r);assert.equal(row(r,lantern).gear.lightDice,0);assert.equal(await op(r,'refuel',lantern),null);
 r=await op(r,'refuel',lantern,u);assert.ok(r);assert.equal(row(r,lantern).gear.lightDice,2);assert.equal(row(r,oil).quantity,0);r=await op(r,'light',lantern,u);assert.ok(r);
 r=await cmd(r,'next',{turn:1});assert.equal(row(r,torch).quantity,0);assert.equal(row(r,lantern).gear.lightDice,0);
 r=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),paths);assert.equal(row(r,lantern).gear.itemId,'crow-pt3-item-lantern');
});

test('three magic wearables are safe, overload rolls direct wounds exactly once per real dungeon turn, not noise or timer progress',async()=>{
 let {room:r,hero,away,point}=fixture();
 const ring=uuid(),awayRing=uuid();
 const gear={width:1,stack:10,itemId:'crow-pt3-item-life-ring'};
 r.inventory.entries.push({id:ring,name:'Life Ring',holder:hero,quantity:4,gear},{id:awayRing,name:'Life Ring',holder:away,quantity:4,gear});
 r.heroCards[0].crow={...r.heroCards[0].crow,slotEntry3:ring,wornItems:{[ring]:3}};
 r.heroCards[1].crow={...r.heroCards[1].crow,wornItems:{[awayRing]:4}};
 const primary=()=>r.heroCards.find(c=>c.id===hero);
 const wounds=()=>Object.keys(primary().crow).filter(k=>/^wound\d+$/.test(k)&&primary().crow[k]===1);
 let calls=0;
 r=await cmd(r,'enter',{pointId:point});assert.ok(r);
 r=await cmd(r,'next',{turn:1},true,()=>{calls++;return .99});assert.equal(calls,1);assert.deepEqual(wounds(),[]);
 // Equip the last ring: free its physical anchor, preserving ownership.
 const before=primary();r=await nextRoom(r,{kind:'edit-hero',id:hero,cardRevision:before.revision,requestId:uuid(),crowChange:{values:{['crow.wornItems.'+ring]:4,'crow.slotEntry3':null},positions:{slotEntry3:ring}}},true,{sharedHeroControl:true});
 assert.ok(r);assert.equal(primary().crow.wornItems[ring],4);
 const old=r;
 r=await cmd(r,'noise',{},true,()=>{calls++;return .99});assert.equal(calls,2);assert.deepEqual(wounds(),[]);
 const start=r;
 r=await cmd(r,'next',{turn:2},true,()=>{calls++;return .5});assert.ok(r);assert.equal(r.dungeonClock.turn,3);
 assert.equal(calls,4);assert.equal(wounds().length,4);assert.equal(primary().crow.stamina,before.crow.stamina);
 assert.ok(r.rollHistory.some(x=>x.restEvent?.text.en.includes('Magic overload: 4 wounds')));
 assert.equal(r.heroCards.find(c=>c.id===away).crow.wound1,undefined);
 assert.equal(await cmd(r,'next',{turn:2},true,()=>{throw Error('replay')}),null);
 assert.equal(await nextRoom(r,{kind:'dungeon',op:'next',dungeonId:r.dungeon.id,turn:2,revision:start.state.revision},true,{random:()=>{throw Error('stale replay')}}),null);
 r=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),paths);assert.equal(wounds().length,4);
 r=await cmd(r,'next',{turn:3},true,()=>{calls++;return .99});assert.ok(r);assert.equal(wounds().length,10);assert.equal(calls,6);
 assert.equal(old.heroCards[0].crow.wound1,undefined);
});

test('overloaded hero cannot recover; another hero may rest; taking excess off permits a later rest, no repeated DT damage during rest',async()=>{
 let {room:r,hero,away,point}=fixture();
 const ring=uuid(),gear={width:1,stack:10,itemId:'crow-pt3-item-life-ring'};
 r.inventory.entries.push({id:ring,name:'Life Ring',holder:hero,quantity:4,gear});
 r.heroCards[0].crow={...r.heroCards[0].crow,wornItems:{[ring]:4}};
 r.expedition={...r.expedition,clock:true,day:{...dawn}};
 r=await cmd(r,'enter',{pointId:point});r=await rest(r,'crow-camp-request');
 assert.equal(campPreview(r).heroRows[0].magicBlocked,true);
 assert.equal(campPreview(r).canConfirm,false);
 assert.equal(await rest(r,'crow-confirm-camp',{requestId:uuid()},()=>{throw Error('no rest/no rolls')}),null);
 r=await rest(r,'crow-camp-cancel');
 // Take off a ring and put it back in a real backpack cell.
 const c=r.heroCards[0];
 r=await nextRoom(r,{kind:'edit-hero',id:hero,cardRevision:c.revision,requestId:uuid(),crowChange:{values:{['crow.wornItems.'+ring]:3,'crow.slotEntry3':ring},positions:{slotEntry3:null}}},true,{sharedHeroControl:true});
 assert.ok(r);r=await rest(r,'crow-camp-request');assert.equal(campPreview(r).heroRows[0].magicBlocked,undefined);assert.equal(campPreview(r).canConfirm,true);
 r=await rest(r,'crow-camp-set',{field:'food',hero,value:'equivalent'});
 r=await rest(r,'crow-confirm-camp',{requestId:uuid()});assert.ok(r);assert.equal(r.heroCards[0].crow.stamina,7);
 // Independent mixed-party fixture: overload fails only its wearer, with one
 // direct DT wound roll at rest initiation even across a pause/resume.
 let f=fixture();r=f.room;
 r.inventory.entries.push({id:ring,name:'Life Ring',holder:f.hero,quantity:4,gear});
 r.heroCards[0].crow={...r.heroCards[0].crow,wornItems:{[ring]:4}};
 r.expedition={...r.expedition,clock:true,day:{...dawn},profiles:r.expedition.profiles.map(p=>({...p,away:false}))};
 r=await cmd(r,'enter',{pointId:f.point});r=await rest(r,'crow-camp-request');
 r=await rest(r,'crow-camp-set',{field:'foodDefault',value:'equivalent'});
 assert.equal(campPreview(r).canConfirm,true);
 let rolls=0,requestId=uuid();const before=r;
 r=await rest(r,'crow-confirm-camp',{requestId},()=>{rolls++;return rolls===1?.4:.99});assert.ok(r);assert.equal(rolls,2);
 assert.equal(r.expedition.procedure.last.missed.find(x=>x.id===f.hero).reason,'magic');
 assert.ok(r.expedition.procedure.last.recovered.includes(f.away));
 assert.equal(r.heroCards[0].crow.stamina,5);assert.equal(r.heroCards[1].crow.stamina,7);
 const history=r.rollHistory.filter(x=>x.restEvent?.text.en.includes('Magic overload:'));assert.equal(history.length,1);
 assert.equal(await nextRoom(r,{kind:'expedition',op:'crow-confirm-camp',revision:before.state.revision,serial:before.expedition.procedure.serial,requestId},true,{sharedHeroControl:true,random:()=>{throw Error('duplicate')}}),r);
 r=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),paths);
 assert.equal(r.expedition.procedure.last.missed.find(x=>x.id===f.hero).reason,'magic');assert.equal(r.rollHistory.filter(x=>x.restEvent?.text.en.includes('Magic overload:')).length,1);
});

test('magic overload also denies direct rest progression and ordinary outdoor rest, but does not roll dungeon wounds outside',async()=>{
 const {room,hero}=fixture(),ring=uuid();
 const r0={...room,expedition:{...room.expedition,clock:true,day:{...dawn}}};
 r0.inventory.entries.push({id:ring,name:'Life Ring',holder:hero,quantity:4,gear:{width:1,stack:10,itemId:'crow-pt3-item-life-ring'}});
 r0.heroCards[0].crow={...r0.heroCards[0].crow,xp:100,wornItems:{[ring]:4}};
 assert.equal(await nextRoom(r0,{kind:'crow-progression',op:'record-rest',completed:true,id:hero,requestId:uuid(),cardRevision:0},true,{sharedHeroControl:true}),null);
 let r=await rest(r0,'crow-camp-request');
 assert.equal(campPreview(r).heroRows[0].magicBlocked,true);assert.equal(campPreview(r).canConfirm,false);
 assert.equal(await rest(r,'crow-confirm-camp',{requestId:uuid()},()=>{throw Error('blocked rest')}),null);
 assert.ok(!r.rollHistory?.some(x=>x.restEvent?.text.en.includes('Magic overload:')));
 assert.equal(r.heroCards[0].crow.wound1,undefined);
});

test('guaranteed tracking survives actual outdoor movement, dungeon rest/restore and exit; legacy next-day cannot drop it',async()=>{
 const f=fixture(),ration=uuid();let r=f.room;r.inventory.entries.push({id:ration,name:'Ration',holder:f.hero,quantity:4,gear:{itemId:'crow-pt3-item-ration',catalogue:'Ration',width:1,stack:6}});r.heroCards[0].crow.slotEntry3=ration;r.expedition={...r.expedition,clock:true,day:{...dawn}};
 const outside=(r,kind,fields={},master=true)=>nextRoom(r,{kind,revision:r.state.revision,...fields},master,{sharedHeroControl:true,random:()=>.99,digestMap:hash});
 r=await outside(r,'relocate-party',{position:{q:1,r:0}});assert.ok(r);
 r=await rest(r,'crow-role',{hero:f.hero,task:'track',stat:'mind',targetText:'Bear'});assert.ok(r);
 const trackRequestId=r.expedition.procedure.roles[0].trackRequestId;
 r=await rest(r,'crow-track-approval',{hero:f.hero,targetText:'Bear',trackRequestId,decision:'approved'});assert.ok(r);
 r=await rest(r,'crow-role-roll',{hero:f.hero,trackRequestId});assert.ok(r);assert.equal(r.expedition.procedure.roles[0].tier,3);
 r=await outside(r,'propose-route',{route:[0]},false);assert.ok(r);
 r=await rest(r,'crow-track-plan',{hero:f.hero,trackRequestId,hex:{q:2,r:0},timing:'PRIVATE TRACK TIME'});assert.ok(r);const planId=r.expedition.procedure.roles[0].trackEncounter.id;
 r=await outside(r,'confirm',{routeBasis:r.routeInputRevision});assert.ok(r);assert.equal(r.expedition.day.spent,1);
 assert.equal(await outside(r,'expedition',{op:'rest'}),null);
 r=await cmd(r,'enter',{pointId:f.point});assert.ok(r);
 r=await selectCamp(r,false);assert.equal(campPreview(r).canConfirm,true);
 r=await rest(r,'crow-confirm-camp',{requestId:uuid()});assert.ok(r);assert.equal(r.expedition.day.spent,0);assert.equal(r.expedition.procedure.roles[0].trackJourneyStarted,true);
 r=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),paths);assert.ok(r);assert.equal(r.expedition.procedure.roles[0].trackEncounter.id,planId);
 assert.doesNotMatch(JSON.stringify(roomView(r,false)),/PRIVATE TRACK TIME/);assert.equal(procedureFor(r,false,[r.heroCards[0]]).procedureRoles[0].trackEncounter,undefined);
 r=await cmd(r,'exit');assert.ok(r);assert.equal(campPreview(r).trackPending,true);
 assert.equal(await outside(r,'expedition',{op:'rest'}),null,'legacy day still blocked after dungeon reset');
 let changedParty=await outside(r,'expedition',{op:'hero',hero:f.away,fields:{away:false}});assert.ok(changedParty);
 changedParty=await outside(changedParty,'expedition',{op:'hero',hero:f.hero,fields:{away:true}});assert.ok(changedParty);
 assert.equal(campPreview(changedParty).trackPending,undefined,'departed tracker cannot orphan-block the remaining party');
 assert.ok(await outside(changedParty,'expedition',{op:'rest'}));
 r=await rest(r,'crow-track-done',{hero:f.hero,trackRequestId,planId});assert.ok(r);assert.equal(r.expedition.procedure.roles[0].trackEncounter.done,true);
 r=await outside(r,'expedition',{op:'rest'});assert.ok(r);assert.deepEqual(r.expedition.procedure.roles,[]);
});
