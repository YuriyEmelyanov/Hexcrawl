import test from 'node:test';import assert from 'node:assert/strict';
import {changeCrowDay,validDayProcedure,prepareCrowTravelDay,pendingCrowRoleChoice} from '../scripts/vtt-preview/crow-day-procedure.mjs';
import {expeditionView,readExpedition,emptyExpedition} from '../scripts/vtt-preview/expedition.mjs';
import {procedureEffects,emptyProcedure} from '../src/crowsProcedure.ts';
import {dawn} from '../src/crowsDay.ts';
import {canRetryCrowRoleRoll,canRetryCrowRole} from '../scripts/vtt-preview/command-retry.mjs';
const uuid=()=>crypto.randomUUID();
function fixture(task,variant='both',lost=false){
 const guide=['shortcut','normalRoute','backOnTrack'].includes(task),trait=guide?'trait-travel-2':'trait-travel-1',item=guide?'compass':'spyglass',hero=uuid(),other=uuid(),instrument=uuid(),stash=uuid();
 const base={version:1,edition:'PT3',stamina:7,maxStamina:7,effort:2,maxEffort:2,speed:5,mind:2,agility:2,strength:1};
 const hasTrait=variant!=='gearOnly'&&variant!=='neither',hasGear=variant!=='traitOnly'&&variant!=='neither';
 const cards=[{id:hero,name:'Ada',revision:0,description:'',crow:{...base,...(hasTrait&&{purchasedTraits:[trait],spentXP:500,xp:500,restedXP:500}),...(hasGear&&variant!=='otherHolder'&&variant!=='remote'&&{slotEntry2:instrument})}},{id:other,name:'Bram',revision:0,description:'',crow:{...base,...(variant==='otherHolder'&&{slotEntry2:instrument})}}];
 const rows=hasGear?[{id:instrument,holder:variant==='otherHolder'?other:variant==='remote'?stash:hero,name:item,quantity:1,gear:{width:1,stack:guide?3:2,itemId:'crow-pt3-item-'+item,catalogue:item}}]:[];
 const room={state:{mapMode:'crows',position:{q:0,r:0},revision:0},heroCards:cards,inventory:{version:1,entries:rows,receipts:[]},expedition:{...emptyExpedition(),day:{...dawn},profiles:cards.map(c=>({id:c.id,away:false,pace:5,load:0,limit:10,color:'#ff947b'})),stores:variant==='remote'?[{id:stash,owner:'',name:'Remote',location:{q:1,r:0}}]:[],procedure:emptyProcedure(lost?2:1),...(lost&&{navigation:{lost:true,sinceSerial:1}})},roster:{version:1,pets:[],cargo:[],members:[],vehicles:[],receipts:[]},cells:new Map([['0,0',{q:0,r:0,biome:'open_plains',height:1}]]),pois:new Map(),routes:[],marks:[],history:['0,0']};
 return {room,hero,other};
}
const op=(r,op,extra={},master=true,controlled=[],random=()=>.99)=>changeCrowDay(r,{op,revision:r.state.revision,serial:r.expedition.procedure.serial,...extra},master,controlled,{random});
const own=r=>[r.heroCards[0]],other=r=>[r.heroCards[1]],row=r=>r.expedition.procedure.roles[0];
function assign(r,hero,task){return op(r,'crow-role',{hero,task,...(!['normalRoute','scoutDanger'].includes(task)&&{stat:'mind'})},false,own(r))}
for(const task of ['shortcut','scoutShelter'])for(const variant of ['both','traitOnly','gearOnly','otherHolder','remote','neither'])test(task+' '+variant+' dual role eligibility, frozen alternatives and atomic selected effect',()=>{
 let {room:r,hero}=fixture(task,variant);r=assign(r,hero,task);assert.ok(r);let calls=0;const faces=[.3,.3,.8,.8],random=()=>{assert.ok(calls<faces.length);return faces[calls++]};
 r=op(r,'crow-role-roll',{hero,roleRequestId:row(r).roleRequestId},false,own(r),random);assert.ok(r);
 if(variant!=='both'){assert.equal(calls,2);assert.equal(row(r).tier,1);assert.equal(row(r).roleChoice,undefined);return;}
 assert.equal(calls,4);assert.equal(row(r).tier,undefined);assert.deepEqual(row(r).roleChoice.options.map(x=>[x.faces,x.tier]),[[[4,4],1],[[9,9],3]]);
 assert.equal(procedureEffects(r.expedition.procedure,2).lost,false);assert.equal(procedureEffects(r.expedition.procedure,2).shelter,false);
 assert.equal(op(r,'crow-role-roll',{hero,roleRequestId:row(r).roleRequestId},false,own(r),random),null);assert.equal(op(r,'crow-role',{hero,task:'none'}),null);
 assert.equal(expeditionView(r,other(r)).procedureRoles.length,0);
 const view=expeditionView(r,own(r)).procedureRoles[0];assert.equal(view.roleChoice!==undefined,task==='scoutShelter');assert.equal(view.roleChoiceWaiting===true,task==='shortcut');assert.equal(view.faces,undefined);
 const choiceId=row(r).roleChoice.id;assert.equal(op(r,'crow-role-choose',{hero,choiceId,index:1},false,other(r),random),null);assert.equal(op(r,'crow-role-choose',{hero,choiceId:uuid(),index:1}),null);
 const restored=readExpedition(JSON.parse(JSON.stringify(r.expedition)),r.heroCards);assert.deepEqual(restored.procedure.roles,r.expedition.procedure.roles);assert.ok(validDayProcedure(restored.procedure));r={...r,expedition:restored};
 if(task==='shortcut')assert.equal(op(r,'crow-role-choose',{hero,choiceId,index:1},false,own(r),random),null);
 const a=op(r,'crow-role-choose',{hero,choiceId,index:0},task==='shortcut',own(r),random),b=op(r,'crow-role-choose',{hero,choiceId,index:1},task==='shortcut',own(r),random);assert.ok(a&&b);assert.equal(calls,4);assert.equal(row(a).tier,1);assert.equal(row(b).tier,3);
 assert.equal(procedureEffects(a.expedition.procedure,2)[task==='shortcut'?'lost':'shelter'],task==='shortcut');assert.equal(procedureEffects(b.expedition.procedure,2)[task==='shortcut'?'lost':'shelter'],task==='scoutShelter');
 assert.equal(op(b,'crow-role-choose',{hero,choiceId,index:0}),null);assert.ok(validDayProcedure(b.expedition.procedure));
});
for(const task of ['normalRoute','scoutDanger'])test('safe '+task+' does not roll without private recovery',()=>{let {room:r,hero}=fixture(task);r=assign(r,hero,task);r=op(r,'crow-role-roll',{hero},true,[],()=>{throw Error('safe role rolled')});assert.ok(r);assert.equal(row(r).tier,3);assert.equal(row(r).roleChoice,undefined);});
for(const task of ['normalRoute','shortcut'])test('prior Lost '+task+' private actual recovery choices and no guest dice leak',()=>{
 let {room:r,hero}=fixture(task,'both',true);r=assign(r,hero,task);let calls=0;const seq=[.3,.3,.8,.8],random=()=>seq[calls++];
 r=op(r,'crow-role-roll',{hero,roleRequestId:row(r).roleRequestId},true,[],random);assert.ok(r);assert.equal(calls,4);assert.equal(pendingCrowRoleChoice(r),true);assert.ok(row(r).roleChoice.recovery);
 const guest=expeditionView(r,own(r)).procedureRoles[0];assert.equal(guest.roleChoice,undefined);assert.equal(guest.roleChoiceWaiting===true,task==='shortcut');assert.equal(guest.faces,undefined);assert.equal(guest.tier,undefined);
 assert.equal(r.expedition.navigation.recovery,undefined);
 const picked=op(r,'crow-role-choose',{hero,choiceId:row(r).roleChoice.id,index:1},true,[],()=>{throw Error('rerolled')});assert.ok(picked);assert.equal(picked.expedition.navigation.lost,false);assert.equal(picked.expedition.navigation.recovery.tier,3);
});
test('bulk stages choice before movement/encounters, stale ABA cannot rebase or choose',()=>{
 let {room:r,hero}=fixture('scoutShelter');r=assign(r,hero,'scoutShelter');const original=expeditionView(r,own(r));let next=assign(r,hero,'scoutDanger');next=assign(next,hero,'scoutShelter');const fresh=expeditionView(next,own(next));
 assert.equal(canRetryCrowRoleRoll({kind:'expedition',op:'crow-role-roll',hero,serial:1,roleRequestId:row(r).roleRequestId},original,fresh),false);
 assert.equal(canRetryCrowRole({kind:'expedition',op:'crow-role',hero,serial:1,task:'hunt',targets:[]},original,fresh),false);
 let calls=0;const seq=[.3,.3,.8,.8],staged=prepareCrowTravelDay(next,{random:()=>seq[calls++]});assert.ok(staged);assert.equal(calls,4);assert.equal(pendingCrowRoleChoice(staged),true);assert.equal(staged.expedition.procedure.checks.length,0);
 assert.equal(prepareCrowTravelDay(staged,{random:()=>{throw Error('replayed')}}),staged);
});
test('Miasma edge consumed once when alternatives rolled; selected treasure exactly once',()=>{
 let {room:r,hero}=fixture('scoutShelter');r.heroCards[0].crow={...r.heroCards[0].crow,cruelty:1,miasmaMask:4,miasmaEdges:1};r=assign(r,hero,'scoutShelter');let calls=0;r=op(r,'crow-role-roll',{hero,roleRequestId:row(r).roleRequestId},false,own(r),()=>{calls++;return .99});assert.ok(r);assert.equal(calls,4);assert.equal(r.heroCards[0].crow.miasmaEdges,undefined);
 const choiceId=row(r).roleChoice.id,selected=op(r,'crow-role-choose',{hero,choiceId,index:0},false,own(r),()=>{throw Error('choice rerolled')});assert.ok(selected);assert.equal(selected.heroCards[0].revision,r.heroCards[0].revision);
 let x=fixture('scoutShelter'),room=x.room;room=op(room,'crow-role',{hero:x.hero,task:'treasure',stat:'mind'},false,own(room));let n=0;room=op(room,'crow-role-roll',{hero:x.hero,roleRequestId:row(room).roleRequestId},false,own(room),()=>[.3,.3,.8,.8][n++]);assert.ok(room);assert.equal(room.expedition.treasures?.length??0,0);
 const id=row(room).roleChoice.id,none=op(room,'crow-role-choose',{hero:x.hero,choiceId:id,index:0},false,own(room),()=>{throw Error('tier I treasure roll')});assert.ok(none);assert.equal(none.expedition.treasures?.length??0,0);
 const found=op(room,'crow-role-choose',{hero:x.hero,choiceId:id,index:1},false,own(room),()=>.34);assert.ok(found);assert.equal(found.expedition.treasures.length,1);assert.equal(op(found,'crow-role-choose',{hero:x.hero,choiceId:id,index:1}),null);
});
for(const task of ['normalRoute','shortcut'])test('matched public Guide views with versus without private Lost recovery: '+task,()=>{
 let {room:r,hero}=fixture(task);r.expedition.procedure=emptyProcedure(2);r=assign(r,hero,task);const hidden={...r,expedition:{...r.expedition,navigation:{lost:true,sinceSerial:1}}};
 const seq=()=>{let i=0;return ()=>[.3,.3,.8,.8][i++];};
 const a=op(r,'crow-role-roll',{hero,roleRequestId:row(r).roleRequestId},true,[],seq()),b=op(hidden,'crow-role-roll',{hero,roleRequestId:row(hidden).roleRequestId},true,[],seq());assert.ok(a&&b);
 for(const actors of [own,other])assert.deepEqual(expeditionView(a,actors(a)),expeditionView(b,actors(b)));
});
test('stale retry cannot silently turn a dual check into a single check after removing the instrument',()=>{
 let {room:r,hero}=fixture('scoutShelter');r=assign(r,hero,'scoutShelter');const before=expeditionView(r,own(r));const afterRoom={...r,inventory:{...r.inventory,entries:[]}};const after=expeditionView(afterRoom,own(afterRoom));
 assert.equal(before.heroes[0].roleToolEligible,true);assert.equal(after.heroes[0].roleToolEligible,undefined);
 assert.equal(canRetryCrowRoleRoll({kind:'expedition',op:'crow-role-roll',hero,serial:1,roleRequestId:row(r).roleRequestId},before,after),false);
});
test('actual route confirmation stages role choices, retains proposal and only moves after explicit selection',async()=>{
 const {candidateRoom,nextRoom}=await import('../scripts/vtt-preview/room-model.mjs'),{regionFixture}=await import('./helpers/region-fixture.mjs');
 let {room:parts,hero}=fixture('scoutShelter');const map=regionFixture();map.ui.crowsEnabled=true;map.map.roads=[];map.map.rivers=[];map.map.crossings=[];map.map.biomeOverrideByHexKey={};
 let r={...candidateRoom({save:map,position:{q:2,r:0},routes:[],marks:[],connectedOverview:true,pois:[]},new Set()),heroCards:parts.heroCards,inventory:parts.inventory,expedition:parts.expedition,roster:parts.roster};
 r=assign(r,hero,'scoutShelter');assert.ok(r);
 const cmd=(r,kind,fields={},master=true,random=()=>.99)=>nextRoom(r,{kind,revision:r.state.revision,...fields},master,{sharedHeroControl:true,random});
 r=await cmd(r,'propose-route',{route:[3]},false);assert.ok(r);const pos=r.state.position,proposal=r.state.proposedRoute;
 let calls=0;const sequence=[.3,.3,.8,.8];r=await cmd(r,'confirm',{routeBasis:r.routeInputRevision},true,()=>sequence[calls++]);assert.ok(r);assert.equal(calls,4);assert.deepEqual(r.state.position,pos);assert.deepEqual(r.state.proposedRoute,proposal);assert.equal(r.expedition.day.spent,0);assert.equal(r.expedition.procedure.checks.length,0);
 assert.equal(await cmd(r,'confirm',{routeBasis:r.routeInputRevision},true,()=>{throw Error('repeated roll')}),null);
 r=await cmd(r,'expedition',{op:'crow-role-choose',serial:r.expedition.procedure.serial,hero,choiceId:row(r).roleChoice.id,index:1});assert.ok(r);let checks=0;
 r=await cmd(r,'confirm',{routeBasis:r.routeInputRevision},true,()=>{checks++;return .99});assert.ok(r);assert.deepEqual(r.state.position,{q:1,r:0});assert.equal(r.expedition.day.spent,1);assert.equal(checks,2);assert.equal(r.expedition.procedure.roles[0].tier,3);
});
test('private safe Guide on Lost morning stages the actual recovery choice before real travel',async()=>{
 const {candidateRoom,nextRoom}=await import('../scripts/vtt-preview/room-model.mjs'),{regionFixture}=await import('./helpers/region-fixture.mjs');
 let {room:parts,hero}=fixture('normalRoute','both',true);const map=regionFixture();map.ui.crowsEnabled=true;map.map.roads=[];map.map.rivers=[];map.map.crossings=[];map.map.biomeOverrideByHexKey={};
 let r={...candidateRoom({save:map,position:{q:2,r:0},routes:[],marks:[],connectedOverview:true,pois:[]},new Set()),heroCards:parts.heroCards,inventory:parts.inventory,expedition:parts.expedition,roster:parts.roster};
 r=assign(r,hero,'normalRoute');assert.ok(r);
 const cmd=(r,kind,fields={},master=true,random=()=>.99)=>nextRoom(r,{kind,revision:r.state.revision,...fields},master,{sharedHeroControl:true,random});
 r=await cmd(r,'propose-route',{route:[3]},false);assert.ok(r);const pos=r.state.position;
 let rolls=0;r=await cmd(r,'confirm',{routeBasis:r.routeInputRevision},true,()=>[.3,.3,.8,.8][rolls++]);assert.ok(r);assert.equal(rolls,4);assert.deepEqual(r.state.position,pos);assert.ok(row(r).roleChoice.recovery);assert.equal(row(r).tier,3);
 const guest=expeditionView(r,own(r));assert.equal(guest.procedureRoles[0].roleChoice,undefined);assert.equal(guest.procedureRoles[0].roleChoiceWaiting,undefined);assert.equal(guest.heroes[0].roleChoicePending,undefined);
 r=await cmd(r,'expedition',{op:'crow-role-choose',serial:r.expedition.procedure.serial,hero,choiceId:row(r).roleChoice.id,index:1});assert.ok(r);assert.equal(r.expedition.navigation.lost,false);assert.equal(r.expedition.navigation.recovery.tier,3);
 r=await cmd(r,'confirm',{routeBasis:r.routeInputRevision});assert.ok(r);assert.deepEqual(r.state.position,{q:1,r:0});
});
test('pending role is committed across legacy attendance and pace commands',async()=>{
 const {changeExpedition}=await import('../scripts/vtt-preview/expedition.mjs');
 let {room:r,hero}=fixture('scoutShelter');r=assign(r,hero,'scoutShelter');r=op(r,'crow-role-roll',{hero,roleRequestId:row(r).roleRequestId},false,own(r),()=>.3);assert.ok(r);const choice=row(r).roleChoice;
 assert.equal(changeExpedition(r,{op:'day',mode:3,revision:r.state.revision},undefined,()=>true),null);
 const away=changeExpedition(r,{op:'hero',hero,fields:{away:true},revision:r.state.revision},undefined,()=>true);assert.ok(away);assert.deepEqual(away.procedure.roles[0].roleChoice,choice);
 r={...r,expedition:away};const back=changeExpedition(r,{op:'hero',hero,fields:{away:false},revision:r.state.revision},undefined,()=>true);assert.ok(back);r={...r,expedition:back};assert.deepEqual(row(r).roleChoice,choice);
 assert.equal(op(r,'crow-role',{hero,task:'scoutShelter',stat:'mind'}),null);assert.equal(op(r,'crow-role-roll',{hero,roleRequestId:row(r).roleRequestId},true,[],()=>{throw Error('reroll')}),null);
});
test('direct safe Guide confirmation preflight is identical publicly in normal and prior Lost worlds',async()=>{
 const {candidateRoom,nextRoom}=await import('../scripts/vtt-preview/room-model.mjs'),{regionFixture}=await import('./helpers/region-fixture.mjs');
 let {room:parts,hero}=fixture('normalRoute');parts.expedition.procedure=emptyProcedure(2);const map=regionFixture();map.ui.crowsEnabled=true;map.map.roads=[];map.map.rivers=[];map.map.crossings=[];map.map.biomeOverrideByHexKey={};
 let r={...candidateRoom({save:map,position:{q:2,r:0},routes:[],marks:[],connectedOverview:true,pois:[]},new Set()),heroCards:parts.heroCards,inventory:parts.inventory,expedition:parts.expedition,roster:parts.roster};
 r=assign(r,hero,'normalRoute');const cmd=(r,kind,fields={},master=true,random=()=>.99)=>nextRoom(r,{kind,revision:r.state.revision,...fields},master,{sharedHeroControl:true,random});
 r=await cmd(r,'propose-route',{route:[3]},false);assert.ok(r);const lost={...r,expedition:{...r.expedition,navigation:{lost:true,sinceSerial:1}}};
 const a=await cmd(r,'confirm',{routeBasis:r.routeInputRevision},true,()=>{throw Error('fake aligned roll')}),b=await cmd(lost,'confirm',{routeBasis:lost.routeInputRevision},true,()=>.99);assert.ok(a&&b);assert.deepEqual(a.state,b.state);assert.equal(a.routeInputRevision,b.routeInputRevision);assert.equal(a.expedition.day.spent,0);assert.equal(a.expedition.procedure.checks.length,0);assert.equal(row(a).roleChoice,undefined);assert.ok(row(b).roleChoice);
 for(const actors of [own,other])assert.deepEqual(expeditionView(a,actors(a)),expeditionView(b,actors(b)));
 const chosen=await cmd(b,'expedition',{op:'crow-role-choose',serial:2,hero,choiceId:row(b).roleChoice.id,index:1});assert.ok(chosen);
 const x=await cmd(a,'confirm',{routeBasis:a.routeInputRevision}),y=await cmd(chosen,'confirm',{routeBasis:chosen.routeInputRevision});assert.ok(x&&y);assert.deepEqual(x.state.position,y.state.position);assert.equal(x.expedition.day.spent,1);assert.equal(y.expedition.day.spent,1);
});
test('owner can choose pending Scout result during an existing camp draft without discarding it',()=>{
 let {room:r,hero}=fixture('scoutShelter');r=assign(r,hero,'scoutShelter');r=op(r,'crow-role-roll',{hero,roleRequestId:row(r).roleRequestId},false,own(r),()=>.99);r=op(r,'crow-camp-request');assert.ok(r);const draft=r.expedition.procedure.rest.draftId;
 const chosen=op(r,'crow-role-choose',{hero,choiceId:row(r).roleChoice.id,index:0},false,own(r),()=>{throw Error('reroll')});assert.ok(chosen);assert.equal(chosen.expedition.procedure.rest.draftId,draft);assert.equal(row(chosen).tier,3);
});

test('authenticated Scout selection commits one authoritative tier in GM and owner projections, including a camp draft',async()=>{
 const {candidateRoom,nextRoom,roomView,roomHeroView}=await import('../scripts/vtt-preview/room-model.mjs'),{regionFixture}=await import('./helpers/region-fixture.mjs');
 for(const index of [0,1]){
  const {room:parts,hero,other:foreign}=fixture('scoutShelter'),ownerId=uuid(),foreignId=uuid(),ownerToken='a'.repeat(64),foreignToken='b'.repeat(64);
  const map=regionFixture();map.ui.crowsEnabled=true;map.map.roads=[];map.map.rivers=[];map.map.crossings=[];map.map.biomeOverrideByHexKey={};
  let r={...candidateRoom({save:map,position:{q:2,r:0},routes:[],marks:[],connectedOverview:true,pois:[]},new Set()),heroCards:parts.heroCards,inventory:parts.inventory,expedition:parts.expedition,roster:parts.roster,heroAccess:{revision:1,players:[{id:ownerId,name:'First',digest:ownerToken},{id:foreignId,name:'Second',digest:foreignToken}],assignments:{[hero]:[ownerId],[foreign]:[foreignId]}}};
  const send=(r,op,fields={},who=ownerToken,random=()=>.99)=>nextRoom(r,{kind:'expedition',op,revision:r.state.revision,serial:r.expedition.procedure.serial,...fields},who==='master',{sharedHeroControl:true,heroAccessToken:who,digestMap:async x=>x,random});
  r=await send(r,'crow-role',{hero,task:'scoutShelter',stat:'mind'});assert.ok(r);let rolls=0;r=await send(r,'crow-role-roll',{hero,roleRequestId:row(r).roleRequestId},ownerToken,()=>[.3,.3,.8,.8][rolls++]);assert.ok(r);assert.equal(rolls,4);
  if(index===0){r=await send(r,'crow-camp-request',{},'master');assert.ok(r);}
  const guest=async(r,token)=>(await roomHeroView(r,token,async x=>x,true)).expedition;
  const stagedMaster=roomView(r,true).expedition,stagedOwner=await guest(r,ownerToken),stagedForeign=await guest(r,foreignToken);
  const choiceId=row(r).roleChoice.id,draft=r.expedition.procedure.rest?.draftId;
  assert.equal(stagedMaster.procedure.roles[0].roleChoice.selected,undefined);assert.equal(stagedOwner.procedureRoles[0].roleChoice.selected,undefined);assert.equal(stagedForeign.procedureRoles.length,0);
  const chosen=await send(r,'crow-role-choose',{hero,choiceId,index},ownerToken,()=>{throw Error('choice rerolled')});assert.ok(chosen);
  const gm=roomView(chosen,true).expedition,owner=await guest(chosen,ownerToken),unrelated=await guest(chosen,foreignToken);
  for(const [roleView,heroView] of [[gm.procedure.roles[0],gm.heroes.find(h=>h.id===hero)],[owner.procedureRoles[0],owner.heroes.find(h=>h.id===hero)]]){assert.equal(roleView.roleChoice.selected,index);assert.equal(roleView.tier,index?3:1);assert.equal(heroView.roleChoicePending,undefined);assert.equal(heroView.roleOutcome,index?3:1);}
  assert.equal(unrelated.procedureRoles.length,0);assert.equal(unrelated.heroes.find(h=>h.id===hero).roleOutcome,undefined);assert.equal(unrelated.heroes.find(h=>h.id===hero).roleChoicePending,undefined);assert.equal(chosen.expedition.procedure.rest?.draftId,draft);
  assert.equal(await send(chosen,'crow-role-choose',{hero,choiceId,index}),null);
 }
});
