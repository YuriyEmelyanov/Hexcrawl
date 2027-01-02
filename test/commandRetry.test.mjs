import test from 'node:test';
import assert from 'node:assert/strict';
import {canRetryCrowRole,crowRoleSatisfied,canRetryResolveAll,canRetryRoute,canRetryCrowTravelAdjustment} from '../scripts/vtt-preview/command-retry.mjs';
import {nextRoom,roomView,restoreRoom,serialiseRoom} from '../scripts/vtt-preview/room-model.mjs';
import {expeditionView,emptyExpedition} from '../scripts/vtt-preview/expedition.mjs';
import {dawn} from '../src/crowsDay.ts';
const uuid=()=>crypto.randomUUID();
function fixture(){
 const one=uuid(),two=uuid(),p1=uuid(),p2=uuid(),t1='a'.repeat(64),t2='b'.repeat(64);
 const heroCards=[one,two].map((id,i)=>({id,name:'Crow '+i,description:'',revision:0,
   crow:{version:1,edition:'PT3',stamina:5,maxStamina:5,speed:5,mind:1,strength:1,agility:1}}));
 const room={state:{position:{q:0,r:0},revision:0,proposal:null,mapMode:'crows',rotated:false},
   heroCards,heroAccess:{revision:1,players:[{id:p1,name:'First',digest:t1},{id:p2,name:'Second',digest:t2}],assignments:{[one]:[p1],[two]:[p2]}},
   expedition:{...emptyExpedition(),day:{...dawn},profiles:heroCards.map(({id})=>({id,away:false,pace:5,load:0,limit:10,color:'#ff947b'}))},
   cells:new Map([[0,0],[1,0],[2,0]].map(([q,r])=>[q+','+r,{q,r,biome:'open_plains',height:1,water:null}])),
   masterKey:'m'.repeat(32),playerPath:'/play/'+'p'.repeat(22),mapDigest:'0'.repeat(64),routes:[],marks:[],pois:new Map(),history:['0,0'],retiredPlayerKeys:[]};
 const send=(r,a,who='master',rejected)=>nextRoom(r,a,who==='master',{digestMap:async x=>x,sharedHeroControl:true,heroAccessToken:who,rejected});
 const guest=(r,id)=>expeditionView(r,r.heroCards.filter(c=>c.id===id));
 const assign=(revision,hero,task,extra={})=>({kind:'expedition',op:'crow-role',serial:1,revision,hero,task,targets:[],targetText:'',modifier:0,edge:0,...extra});
 return {room,one,two,t1,t2,send,guest,assign};
}

test('two simultaneous authorized role submissions are rebased independently, not merged by weakening the host revision check',async()=>{
 const {room,one,two,t1,t2,send,guest,assign}=fixture();
 const a=assign(0,one,'normalRoute'),b=assign(0,two,'supportAll',{stat:'mind',targets:[one]});
 const before=guest(room,two);
 const r=await send(room,a,t1);
 assert.ok(r);let code;
 assert.equal(await send(r,b,t2,x=>code=x),null);
 assert.equal(code,'room-changed');
 const after=guest(r,two);
 assert.ok(canRetryCrowRole(b,before,after));
 const both=await send(r,{...b,revision:r.state.revision},t2);
 assert.ok(both);
 assert.deepEqual(both.expedition.procedure.roles.map(x=>[x.hero,x.task]),[[one,'normalRoute'],[two,'supportAll']]);
 // Retrying the first command again cannot silently overwrite a newer role.
 assert.equal(await send(both,a,t1),null);
 assert.equal(canRetryCrowRole(a,guest(room,one),guest(both,one)),false);
 assert.equal(await send(both,{...b,revision:both.state.revision},t1),null,'other player cannot access the role');
 const c=assign(both.state.revision,two,'normalRoute');
 assert.equal(await send(both,c,t2),null,'two guides remain invalid');
 const resolved=await send(both,{kind:'expedition',op:'crow-roles-all',serial:1,revision:both.state.revision});
 assert.ok(resolved);
 assert.equal(canRetryCrowRole(b,after,guest(resolved,two)),false,'resolved roles cannot be changed after a rebase');
});

test('repeated definitive conflicts keep the original role context and recognize only the exact desired no-op',async()=>{
 const {room,one,two,t1,t2,send,guest,assign}=fixture();
 const prior=await send(room,assign(0,one,'scoutDanger'),t1);
 const a=assign(prior.state.revision,one,'normalRoute'),before=guest(prior,one);
 const first=await send(prior,{kind:'expedition',op:'crow-adjust',serial:1,revision:prior.state.revision,field:'adjustTravel',value:1});
 let code;assert.equal(await send(first,a,t1,x=>code=x),null);assert.equal(code,'room-changed');assert.ok(canRetryCrowRole(a,before,guest(first,one)));
 const second=await send(first,assign(first.state.revision,two,'supportMiasma',{targets:[one]}),t2);
 code=undefined;assert.equal(await send(second,{...a,revision:first.state.revision},t1,x=>code=x),null);assert.equal(code,'room-changed');assert.ok(canRetryCrowRole(a,before,guest(second,one)));
 const done=await send(second,{...a,revision:second.state.revision},t1);assert.ok(done);assert.equal(crowRoleSatisfied(a,before,guest(done,one)),true);assert.equal(canRetryCrowRole(a,before,guest(done,one)),false,'no overwrite of newer own assignment');
 const different=await send(second,assign(second.state.revision,one,'scoutPlaces'),t1);assert.equal(crowRoleSatisfied(a,before,guest(different,one)),false);assert.equal(canRetryCrowRole(a,before,guest(different,one)),false);
 for(const changed of [{dungeonInside:true},{procedureSerial:2},{procedureRestBasis:99},{procedureLocked:true},{heroes:before.heroes.map(h=>h.id===one?{...h,editable:false}:h)}]){
  assert.equal(canRetryCrowRole(a,before,{...guest(second,one),...changed}),false);assert.equal(crowRoleSatisfied(a,before,{...guest(done,one),...changed}),false);
 }
 assert.equal(crowRoleSatisfied({...a,task:'scoutPlaces'},before,guest(done,one)),false,'different request not incorrectly reported saved');
});

test('a guest role rebases against weather already displayed at the click, not a later or undisplayed route change',async()=>{
 const {room,one,t1,send,guest,assign}=fixture();
 const command=assign(0,one,'shortcut',{stat:'agility'});
 const before={...guest(room,one),weather:'clear',procedureRestBasis:0};
 const after={...before,weather:'blizzard',procedureRestBasis:1};
 const seen={routeBasis:1,weather:'blizzard'};
 assert.equal(canRetryCrowRole(command,before,after),false);
 assert.equal(canRetryCrowRole(command,before,after,seen),true);
 for(const world of [{routeBasis:0,weather:'clear'},{routeBasis:2,weather:'blizzard'},{routeBasis:1,weather:'rain'}])assert.equal(canRetryCrowRole(command,before,after,world),false);
 for(const changed of [{procedureRestBasis:2},{procedureSerial:2},{steps:1},{day:{...before.day,used:1}},{weather:'clear'},{procedureLocked:true},{dungeonInside:true},{heroes:before.heroes.map(h=>h.id===one?{...h,editable:false}:h)}])assert.equal(canRetryCrowRole(command,before,{...after,...changed},seen),false);
 const saved=await send(room,command,t1);assert.ok(saved);
 const committed={...guest(saved,one),weather:'blizzard',procedureRestBasis:1};
 assert.equal(crowRoleSatisfied(command,before,committed,seen),true);
 assert.equal(canRetryCrowRole(command,before,committed,seen),false);
});

test('GM travel EN correction safely rebases after unresolved role submissions but never an override, role roll, check, or changed travel context',async()=>{
 const {room,one,two,t1,t2,send,assign}=fixture();
 const prior=await send(room,{kind:'expedition',op:'crow-adjust',serial:1,revision:0,field:'adjustTravel',value:1});
 const a={kind:'expedition',op:'crow-adjust',serial:1,revision:prior.state.revision,field:'adjustTravel',value:0};
 const first=await send(prior,assign(prior.state.revision,one,'normalRoute'),t1);
 const second=await send(first,assign(first.state.revision,two,'supportMiasma',{targets:[one]}),t2);
 const before=roomView(prior,true),after=roomView(second,true);
 let code;assert.equal(await send(second,a,'master',x=>code=x),null);assert.equal(code,'room-changed');
 assert.ok(canRetryCrowTravelAdjustment(a,before,after,true));
 assert.equal(canRetryCrowTravelAdjustment(a,before,after,false),false);
 assert.equal(await send(second,{...a,revision:second.state.revision},t1),null,'guest cannot alter GM adjustment');
 const done=await send(second,{...a,revision:second.state.revision});assert.equal(done.expedition.procedure.adjustTravel,0);
 const override=await send(second,{...a,revision:second.state.revision,value:2});
 assert.equal(canRetryCrowTravelAdjustment(a,before,roomView(override,true),true),false,'do not overwrite another GM correction');
 const rolled=await send(second,{kind:'expedition',op:'crow-roles-all',revision:second.state.revision,serial:1});
 assert.equal(canRetryCrowTravelAdjustment(a,before,roomView(rolled,true),true),false,'resolved checks alter the EN context');
 const checked=await send(rolled,{kind:'expedition',op:'crow-check',kindOf:'travel',skip:true,revision:rolled.state.revision,serial:1});
 assert.equal(canRetryCrowTravelAdjustment(a,before,roomView(checked,true),true),false,'never change after travel encounter roll');
 assert.equal(await send(checked,{...a,revision:checked.state.revision}),null);
 for(const change of [{mapVersion:'different'},{routeBasis:99},{position:{q:1,r:0}},{proposedRoute:[0]},{dungeonInside:true},{villageVisitBasis:'different'},{calendar:{mode:'off'}},{weather:{enabled:false}}])
  assert.equal(canRetryCrowTravelAdjustment(a,before,{...after,...change},true),false);
 for(const change of [{serial:2},{rest:{phase:'draft',draftId:uuid()}},{adjustRest:1}])
  assert.equal(canRetryCrowTravelAdjustment(a,before,{...after,expedition:{...after.expedition,procedure:{...after.expedition.procedure,...change}}},true),false);
 assert.equal(canRetryCrowTravelAdjustment({...a,value:-1},before,after,true),false,'only one-step UI adjustments retry');
 assert.equal(canRetryCrowTravelAdjustment({...a,field:'adjustRest'},before,after,true),false,'not camp editing');
});

test('Resolve All includes a new unrolled role, but never a changed/day-advanced/rolled role; stale requests are not committed by the host',async()=>{
 const {room,one,two,t1,t2,send,assign}=fixture();
 const first=await send(room,assign(0,one,'normalRoute'),t1);
 const second=await send(first,assign(1,two,'forage'),t2);
 const command={kind:'expedition',op:'crow-roles-all',serial:1,revision:1};
 let code;
 assert.equal(await send(second,command,'master',x=>code=x),null);assert.equal(code,'room-changed');
 assert.ok(canRetryResolveAll(command,expeditionView(first),expeditionView(second)));
 const rolled=await send(second,{...command,revision:second.state.revision});
 assert.ok(rolled.expedition.procedure.roles.every(x=>x.tier!==undefined));
 assert.equal(canRetryResolveAll(command,expeditionView(first),expeditionView(rolled)),false);
 assert.equal(await send(rolled,command),null,'duplicate roll command is rejected');
 const modified=await send(second,assign(second.state.revision,one,'scoutDanger'),t1);
 assert.equal(canRetryResolveAll(command,expeditionView(first),expeditionView(modified)),false);
});

test('unrelated role changes do not invalidate a route intent; changed proposals, position or equivalent-looking fog coordinates do',async()=>{
 const {room,one,t1,send,assign}=fixture();
 const before=roomView(room,false);
 const route={kind:'propose-route',revision:before.revision,routeBasis:before.routeBasis,route:[0]};
 const role=await send(room,assign(0,one,'normalRoute'),t1);let code;
 assert.equal(await send(role,route,t1,x=>code=x),null);assert.equal(code,'room-changed');
 const fresh=roomView(role,false);
 assert.equal(canRetryRoute(route,before,fresh),true);
 const proposed=await send(role,{...route,revision:role.state.revision},t1);
 assert.ok(proposed);
 const prior=roomView(proposed,true),confirm={kind:'confirm',revision:prior.revision,routeBasis:prior.routeBasis};
 assert.equal(await send(proposed,confirm,t1),null,'guest cannot confirm');
 const after=await send(proposed,confirm);assert.ok(after);
 assert.deepEqual(after.state.position,{q:1,r:0});
 assert.equal(canRetryRoute(route,before,{...fresh,routeBasis:roomView(after,false).routeBasis}),false,'same-looking local geometry cannot rebase past an actual move');
 assert.equal(await send(after,{...route,revision:after.state.revision},t1,x=>code=x),null);assert.equal(code,'route-changed');
 assert.equal(await send(after,{...confirm,revision:after.state.revision}),null,'duplicate confirmation cannot move a second time');
 assert.equal(roomView(restoreRoom(serialiseRoom(after),new Set()),false).routeBasis,roomView(after,false).routeBasis);
 const again=await send(after,{kind:'propose-route',revision:after.state.revision,routeBasis:roomView(after,false).routeBasis,route:[3]},t1);
 assert.ok(again);
 assert.equal(canRetryRoute(confirm,prior,roomView(again,true)),false);
});

test('only reversible rest draft requests retry on unchanged route basis, day and participants',async()=>{
 const {canRetryCrowRestRequest}=await import('../scripts/vtt-preview/command-retry.mjs');
 const a={kind:'expedition',op:'crow-camp-request',serial:7};
 const before={master:false,procedureSerial:7,procedureRestBasis:20,heroes:[{id:'one',editable:true,away:false}]};
 assert.equal(canRetryCrowRestRequest(a,before,{...before,procedureRest:{phase:'draft'}}),true);
 assert.equal(canRetryCrowRestRequest(a,before,{...before,procedureRestBasis:21}),false);
 assert.equal(canRetryCrowRestRequest(a,before,{...before,procedureSerial:8}),false);
 assert.equal(canRetryCrowRestRequest(a,before,{...before,procedureRest:{phase:'event'}}),false);
 assert.equal(canRetryCrowRestRequest(a,before,{...before,heroes:[{id:'one',editable:false,away:false}]}),false);
 assert.equal(canRetryCrowRestRequest({...a,op:'crow-confirm-camp'},before,before),false);
});

test('two guests can independently edit the same identified camp draft through one definitive revision rebase',async()=>{
 const {bindCrowRestDraftChoice,canRetryCrowRestDraftChoice}=await import('../scripts/vtt-preview/command-retry.mjs');
 const {room,one,two,t1,t2,send,guest}=fixture();
 const draft=await send(room,{kind:'expedition',op:'crow-camp-request',serial:1,revision:0},t1);
 assert.ok(draft);const aView=guest(draft,one),bView=guest(draft,two),draftId=draft.expedition.procedure.rest.draftId;
 assert.ok(draftId);assert.equal(aView.procedureRest.draftId,draftId);assert.equal(bView.procedureRest.draftId,draftId);
 assert.equal(bView.procedureRest.hours,6);assert.deepEqual(bView.procedureRest.own.map(h=>h.id),[two]);
 const request=(view,hero,field,value)=>bindCrowRestDraftChoice({kind:'expedition',op:'crow-camp-set',serial:1,revision:draft.state.revision,hero,field,value},view);
 const a=request(aView,one,'activities','goodSleep'),b=request(bView,two,'activities','watch');
 const first=await send(draft,a,t1);assert.ok(first);let code;
 assert.equal(await send(first,b,t2,x=>code=x),null);assert.equal(code,'room-changed');
 const fresh=guest(first,two);assert.equal(canRetryCrowRestDraftChoice(b,bView,fresh),true);
 const both=await send(first,{...b,revision:first.state.revision},t2);assert.ok(both);
 assert.deepEqual(both.expedition.procedure.camp.activities,{[one]:'goodSleep',[two]:'watch'});
 assert.equal(both.expedition.procedure.rest.draftId,draftId);assert.equal(guest(both,two).procedureRest.own[0].activityHours,2);
 const originalView=guest(first,two),updatedView=guest(both,two);
 assert.equal(canRetryCrowRestDraftChoice(b,originalView,updatedView),false,'own activity was changed by another writer');
 // A previously accepted request is not repeated or allowed to overwrite
 // a different hero; exact-revision normal validation remains in the host.
 assert.equal(await send(both,{...b,revision:both.state.revision},t1),null);
 let foreign;
 assert.equal(await send(both,b,t1,x=>foreign=x),null);assert.equal(foreign,undefined);
 const cancel=await send(both,{kind:'expedition',op:'crow-camp-cancel',serial:1,revision:both.state.revision},t1);assert.ok(cancel);
 const again=await send(cancel,{kind:'expedition',op:'crow-camp-request',serial:1,revision:cancel.state.revision},t1);assert.ok(again);
 assert.notEqual(again.expedition.procedure.rest.draftId,draftId);
 assert.equal(canRetryCrowRestDraftChoice(b,bView,guest(again,two)),false,'cancellation and reopening the same day and hex is a different draft');
 let reopened;
 assert.equal(await send(again,b,t2,x=>reopened=x),null);assert.equal(reopened,undefined,'changed draft is not a definitive rebase signal');
 assert.equal(await send(again,{...b,revision:again.state.revision},t2),null,'even updating revision cannot apply an old draft identity');
});

test('camp-choice rebase cannot cross actor changes, legacy draft identity, route, phase, time, target or changed own inputs',async()=>{
 const {bindCrowRestDraftChoice,canRetryCrowRestDraftChoice}=await import('../scripts/vtt-preview/command-retry.mjs');
 const actor=uuid(),ally=uuid(),item=uuid(),draftId=uuid();
 const own={id:actor,activity:'repair',activityTarget:'',watchHours:2,activityHours:2,sleep:4,foodOk:true,need:1,plannedRations:1,ok:true,repairChoices:[{id:item,current:1,max:5}]};
 const base={master:false,procedureSerial:1,procedureRestBasis:42,heroes:[{id:actor,editable:true,away:false},{id:ally,editable:false,away:false}],procedureRest:{phase:'draft',draftId,hours:6,own:[own]}};
 const make=(field,value,b=base)=>bindCrowRestDraftChoice({kind:'expedition',op:'crow-camp-set',serial:1,revision:9,hero:actor,field,value},b);
 const target=make('activityTarget',item),watch=make('watchHours',1);
 const changed=(projection={},row={})=>({...base,...projection,procedureRest:{...base.procedureRest,...projection.procedureRest,own:[{...own,...row}]}});
 assert.equal(canRetryCrowRestDraftChoice(target,base,base),true);
 assert.equal(canRetryCrowRestDraftChoice(watch,base,base),true);
 assert.equal(canRetryCrowRestDraftChoice(target,base,changed({procedureRest:{hours:8}})),false);
 assert.equal(canRetryCrowRestDraftChoice(target,base,changed({procedureRestBasis:43})),false);
 assert.equal(canRetryCrowRestDraftChoice(target,base,changed({procedureSerial:2})),false);
 assert.equal(canRetryCrowRestDraftChoice(target,base,changed({procedureRest:{draftId:uuid()}})),false);
 assert.equal(canRetryCrowRestDraftChoice(target,base,changed({procedureRest:{phase:'event'}})),false);
 assert.equal(canRetryCrowRestDraftChoice(target,base,changed({heroes:[{id:actor,editable:false,away:false}]})),false);
 assert.equal(canRetryCrowRestDraftChoice(target,base,changed({heroes:[{id:actor,editable:true,away:true}]})),false);
 assert.equal(canRetryCrowRestDraftChoice(target,base,changed({}, {repairChoices:[]})),false);
 assert.equal(canRetryCrowRestDraftChoice(target,base,changed({}, {activityTarget:uuid()})),false);
 assert.equal(canRetryCrowRestDraftChoice(watch,base,changed({}, {activityHours:3})),false);
 assert.equal(canRetryCrowRestDraftChoice(watch,base,changed({}, {activity:'watch'})),false);
 assert.equal(canRetryCrowRestDraftChoice(target,base,changed({}, {foodOk:false})),false);
 assert.equal(canRetryCrowRestDraftChoice(make('activityTarget',uuid()),base,base),false,'cannot rebase onto an unknown armor item');
 const legacy=changed({procedureRest:{draftId:undefined}});
 assert.equal(canRetryCrowRestDraftChoice(make('activities','watch',legacy),legacy,legacy),false);
 for(const field of ['food','miasmaWound2','wages','hours'])assert.equal(canRetryCrowRestDraftChoice(make(field,'watch'),base,base),false);
 assert.equal(canRetryCrowRestDraftChoice({...watch,op:'crow-confirm-camp'},base,base),false);
 const tend=changed({}, {activity:'tend',repairChoices:[]}),tendIntent=make('activityTarget',ally,tend);
 assert.equal(canRetryCrowRestDraftChoice(tendIntent,tend,tend),true);
 assert.equal(canRetryCrowRestDraftChoice(tendIntent,tend,{...tend,heroes:[{id:actor,editable:true,away:false}]}),false,'tending target no longer active');
});

test('watch hours rebase once for its owner; legacy draft still edits at exact revision but never auto-rebases',async()=>{
 const {bindCrowRestDraftChoice,canRetryCrowRestDraftChoice}=await import('../scripts/vtt-preview/command-retry.mjs');
 const {validDayProcedure}=await import('../scripts/vtt-preview/crow-day-procedure.mjs');
 const {room,one,two,t1,t2,send,guest}=fixture();
 const draft=await send(room,{kind:'expedition',op:'crow-camp-request',serial:1,revision:0},t1);
 const draftId=draft.expedition.procedure.rest.draftId;
 assert.equal(await send(draft,{kind:'expedition',op:'crow-camp-request',serial:1,revision:draft.state.revision},t2),draft,'repeated request does not replace draft identity');
 const action=(r,hero,field,value)=>bindCrowRestDraftChoice({kind:'expedition',op:'crow-camp-set',serial:1,revision:r.state.revision,hero,field,value},guest(r,hero));
 const watching=await send(draft,action(draft,one,'activities','watch'),t1);assert.ok(watching);
 const held=action(watching,one,'watchHours',1),before=guest(watching,one);
 const unrelated=await send(watching,action(watching,two,'activities','manual'),t2);assert.ok(unrelated);let code;
 assert.equal(await send(unrelated,held,t1,x=>code=x),null);assert.equal(code,'room-changed');
 assert.ok(canRetryCrowRestDraftChoice(held,before,guest(unrelated,one)));
 const done=await send(unrelated,{...held,revision:unrelated.state.revision},t1);assert.ok(done);
 assert.equal(done.expedition.procedure.camp.watchHours[one],1);
 assert.equal(canRetryCrowRestDraftChoice(held,before,guest(done,one)),false);
 const saved=JSON.parse(JSON.stringify(done.expedition.procedure));assert.equal(saved.rest.draftId,draftId);assert.ok(validDayProcedure(saved));
 const legacy={...done,expedition:{...done.expedition,procedure:{...saved,rest:{...saved.rest,draftId:undefined}}}};
 assert.ok(validDayProcedure(legacy.expedition.procedure));assert.equal(validDayProcedure({...saved,rest:{...saved.rest,draftId:'bad'}}),false);
 const exact=action(legacy,one,'activities','goodSleep');assert.equal(exact.draftId,undefined);assert.equal(exact.restBasis,undefined);
 const accepted=await send(legacy,exact,t1);assert.ok(accepted);let staleCode;
 assert.equal(await send(accepted,exact,t1,x=>staleCode=x),null);assert.equal(staleCode,undefined);
 assert.equal(canRetryCrowRestDraftChoice(exact,guest(legacy,one),guest(accepted,one)),false);
});

test('one explicit stale role roll rejection rebases only the same authorized eligible unresolved assignment',async()=>{
 const {room,one,two,t1,t2,send,guest,assign}=fixture();
 const guide=await send(room,assign(0,one,'shortcut',{stat:'mind'}),t1);
 const before=guest(guide,one);
 const scout=await send(guide,assign(1,two,'treasure',{stat:'mind'}),t2);
 const command={kind:'expedition',op:'crow-role-roll',serial:1,revision:1,hero:one};
 const {canRetryCrowRoleRoll}=await import('../scripts/vtt-preview/command-retry.mjs');
 let code;
 assert.equal(await send(scout,command,t1,x=>code=x),null);assert.equal(code,'room-changed');
 const after=guest(scout,one);
 assert.ok(canRetryCrowRoleRoll(command,before,after,guide.heroCards,scout.heroCards));
 const rolled=await send(scout,{...command,revision:scout.state.revision},t1);
 assert.ok(rolled);assert.ok(rolled.expedition.procedure.roles.find(x=>x.hero===one).faces);
 assert.equal(rolled.expedition.procedure.roles.find(x=>x.hero===two).tier,undefined);
 assert.ok(!canRetryCrowRoleRoll(command,before,guest(rolled,one)));
 assert.equal(await send(rolled,{...command,revision:rolled.state.revision},t1),null,'cannot roll again');
 assert.equal(await send(scout,{...command,revision:scout.state.revision},t2),null,'foreign controller cannot roll');
 const changed=await send(scout,assign(scout.state.revision,one,'secretPath',{stat:'mind'}),t1);
 assert.ok(changed);assert.ok(!canRetryCrowRoleRoll(command,before,guest(changed,one)));
 const support=await send(scout,assign(scout.state.revision,two,'supportAll',{stat:'mind',targets:[one]}),t2);
 assert.ok(support);assert.ok(!canRetryCrowRoleRoll(command,before,guest(support,one)),'new pending supporter must precede the guide');
 assert.ok(!canRetryCrowRoleRoll(command,before,{...after,procedureRestBasis:99}));
 assert.ok(!canRetryCrowRoleRoll(command,before,{...after,procedureSerial:2}));
 assert.ok(!canRetryCrowRoleRoll(command,before,after,guide.heroCards,scout.heroCards.map(c=>c.id===one?{...c,crow:{...c.crow,mind:2}}:c)));
});

test('camp request follows a displayed exact confirmed proposal, never a different proposal or unseen relocation',async()=>{
 const {room,one,t1,send,guest}=fixture();
 const {bindCrowRestRequest,canRetryCrowRestRequest}=await import('../scripts/vtt-preview/command-retry.mjs');
 const basis=roomView(room,false).routeBasis;
 const route={kind:'propose-route',revision:room.state.revision,routeBasis:basis,route:[0]};
 const proposed=await send(room,route,t1);assert.ok(proposed);
 const prior=roomView(proposed,false),before=guest(room,one);
 const command=bindCrowRestRequest({kind:'expedition',op:'crow-camp-request',serial:1,revision:room.state.revision},before,prior);
 assert.equal(command.restBasis,prior.routeBasis);assert.equal(command.restAfterProposal,true);
 assert.equal(await send(proposed,command,t1),null,'not yet confirmed');
 const arrived=await send(proposed,{kind:'confirm',routeBasis:prior.routeBasis,revision:proposed.state.revision});assert.ok(arrived);
 const after=guest(arrived,one);
 assert.equal(after.procedureRestArrival,prior.routeBasis);
 assert.equal(expeditionView(arrived).procedureRestArrival,undefined,'arrival bridge is only needed by the independent guest projection');
 assert.equal(guest({...arrived,expedition:{...arrived.expedition,procedure:{...arrived.expedition.procedure,serial:2}}},one).procedureRestArrival,undefined,'arrival does not carry into a later expedition day');
 let code;
 assert.equal(await send(arrived,command,t1,x=>code=x),null);assert.equal(code,'room-changed');
 assert.ok(canRetryCrowRestRequest(command,before,after));
 const draft=await send(arrived,{...command,revision:arrived.state.revision},t1);
 assert.ok(draft);assert.deepEqual(draft.expedition.procedure.rest.position,{q:1,r:0});
 assert.equal(draft.expedition.procedure.rest.phase,'draft');
 // Map already displaying arrival, even if its independent private roster is old.
 const atArrival=bindCrowRestRequest({kind:'expedition',op:'crow-camp-request',serial:1,revision:0},before,roomView(arrived,false));
 assert.ok(canRetryCrowRestRequest(atArrival,before,after));
 const unseen=bindCrowRestRequest({kind:'expedition',op:'crow-camp-request',serial:1,revision:0},before,roomView(room,false));
 assert.ok(!canRetryCrowRestRequest(unseen,before,after));
 assert.equal(await send(arrived,{...unseen,revision:arrived.state.revision},t1),null);
 const cancel=await send(proposed,{kind:'cancel',routeBasis:prior.routeBasis,revision:proposed.state.revision});assert.ok(cancel);
 const replaced=await send(cancel,{...route,revision:cancel.state.revision,routeBasis:roomView(cancel,false).routeBasis},t1);assert.ok(replaced);
 const newer=await send(replaced,{kind:'confirm',routeBasis:roomView(replaced,false).routeBasis,revision:replaced.state.revision});assert.ok(newer);
 assert.ok(!canRetryCrowRestRequest(command,before,guest(newer,one)),'same coordinates, different proposal');
 assert.equal(await send(newer,{...command,revision:newer.state.revision},t1),null);
 const relocated=await send(arrived,{kind:'relocate-party',revision:arrived.state.revision,position:{q:2,r:0}});assert.ok(relocated);
 assert.ok(!canRetryCrowRestRequest(command,before,guest(relocated,one)));
 assert.equal(await send(relocated,{...command,revision:relocated.state.revision},t1),null);
});

test('GM confirm rebases once across another player choice, but not changed GM controls, draft, route or debit',async()=>{
 const {room,one,t1,send}=fixture();
 const {bindCrowRestConfirm,canRetryCrowRestConfirm,bindCrowRestDraftChoice}=await import('../scripts/vtt-preview/command-retry.mjs');
 const {campPreview}=await import('../scripts/vtt-preview/crow-day-procedure.mjs');
 const draft=await send(room,{kind:'expedition',op:'crow-camp-request',serial:1,revision:0},t1);
 assert.ok(draft);
 const old=expeditionView(draft);assert.ok(campPreview(draft).canConfirm);
 const command=bindCrowRestConfirm({kind:'expedition',op:'crow-confirm-camp',serial:1,revision:draft.state.revision,requestId:uuid()},old);
 assert.ok(command.draftId);assert.equal(command.restBasis,0);
 const guest=expeditionView(draft,[draft.heroCards.find(c=>c.id===one)]);
 const choice=bindCrowRestDraftChoice({kind:'expedition',op:'crow-camp-set',serial:1,revision:draft.state.revision,hero:one,field:'activities',value:'goodSleep'},guest);
 const chosen=await send(draft,choice,t1);assert.ok(chosen);
 let code;assert.equal(await send(chosen,command,'master',x=>code=x),null);assert.equal(code,'room-changed');
 const fresh=expeditionView(chosen);
 assert.ok(canRetryCrowRestConfirm(command,old,fresh));
 const done=await send(chosen,{...command,revision:chosen.state.revision});assert.ok(done);
 assert.ok(!canRetryCrowRestConfirm(command,old,expeditionView(done)));
 assert.equal(await send(done,{...command,revision:done.state.revision}),done,'same receipt cannot restart or debit rest');
 const changed=await send(chosen,{kind:'expedition',op:'crow-camp-set',serial:1,revision:chosen.state.revision,field:'hours',value:8});assert.ok(changed);
 assert.ok(!canRetryCrowRestConfirm(command,old,expeditionView(changed)));
 const cancelled=await send(chosen,{kind:'expedition',op:'crow-camp-cancel',serial:1,revision:chosen.state.revision});assert.ok(cancelled);
 const replaced=await send(cancelled,{kind:'expedition',op:'crow-camp-request',serial:1,revision:cancelled.state.revision},t1);assert.ok(replaced);
 assert.ok(!canRetryCrowRestConfirm(command,old,expeditionView(replaced)));
 assert.equal(await send(replaced,{...command,revision:replaced.state.revision}),null);
 assert.ok(!canRetryCrowRestConfirm(command,old,{...fresh,procedureRestBasis:6}));
 assert.ok(!canRetryCrowRestConfirm(command,old,{...fresh,procedureStats:fresh.procedureStats.map(h=>h.id===one?{...h,mind:2}:h)}));
 assert.ok(!canRetryCrowRestConfirm(command,old,{...fresh,procedureCamp:{...fresh.procedureCamp,debit:[{id:uuid(),owner:one,quantity:1,kind:'food'}]}}));
 assert.ok(!canRetryCrowRestConfirm(command,old,{...fresh,procedureCamp:{...fresh.procedureCamp,canConfirm:false}}));
});

test('F02: eleven-hero camp request rebases roster growth only for the same active controlled requester',async()=>{
 const {room,one,t1,t2,send}=fixture(),p1=room.heroAccess.players[0].id,p2=room.heroAccess.players[1].id;
 const {bindCrowRestRequest,canRetryCrowRestRequest,restRequestSatisfied}=await import('../scripts/vtt-preview/command-retry.mjs');
 for(let i=2;i<11;i++){
  const id=uuid();room.heroCards.push({...room.heroCards[0],id,name:'Crow '+i});
  room.heroAccess.assignments[id]=[i%2?p2:p1];
  room.expedition.profiles.push({...room.expedition.profiles[0],id,away:i===10});
 }
 const late=room.heroCards[10].id,another=room.heroCards[2].id;
 const guest=r=>expeditionView(r,r.heroCards.filter(c=>r.heroAccess.assignments[c.id]?.includes(p1)));
 const owned=j=>j.heroes.filter(h=>h.editable&&!h.away);
 const before=guest(room),intent=bindCrowRestRequest({kind:'expedition',op:'crow-camp-request',serial:1,revision:0},before,roomView(room,false));
 assert.equal(intent.restRequester,one);assert.equal(owned(before).length,5);
 let current=await send(room,{kind:'expedition',op:'hero',hero:late,fields:{away:false},revision:0});assert.ok(current);
 for(let i=0;i<2;i++){
  current=await send(current,{kind:'expedition',op:'crow-check',kindOf:'travel',skip:true,serial:1,revision:current.state.revision});assert.ok(current);
 }
 const fresh=guest(current);assert.equal(owned(fresh).length,6);
 assert.equal(fresh.procedureRestBasis,before.procedureRestBasis);
 // The actual original submission, before polling the six-member own roster,
 // is rejected as stale. Only the identity-bound request is safe to retry.
 let code;assert.equal(await send(current,intent,t1,x=>code=x),null);assert.equal(code,'room-changed');
 const {restRequester:_legacy,...legacy}=intent;
 assert.equal(canRetryCrowRestRequest(legacy,before,fresh),false,'legacy strict roster guard remains');
 assert.equal(canRetryCrowRestRequest(intent,before,fresh),true);
 assert.equal(canRetryCrowRestRequest({...intent,restRequester:late},before,fresh),false,'cannot switch to newly active requester');
 assert.equal(canRetryCrowRestRequest({...intent,restRequester:another},before,fresh),false,'cannot change requester selected at click');
 const draft=await send(current,{...intent,revision:current.state.revision},t1);
 assert.ok(draft);assert.equal(draft.expedition.procedure.rest.requester,one);
 assert.deepEqual(draft.expedition.procedure.rest.position,current.state.position);
 assert.equal(draft.expedition.procedure.rest.phase,'draft');
 assert.deepEqual(draft.inventory,current.inventory);assert.deepEqual(draft.heroCards,current.heroCards);
 assert.equal(restRequestSatisfied(intent,before,guest(draft)),true);
 assert.equal(canRetryCrowRestRequest(intent,guest(draft),guest(draft)),false,'new bound requests are never silently reissued from an already visible draft');
 // A second stale refusal due to this requester leaving or being reassigned
 // cannot be treated as permission to request with another remaining hero.
 const left=await send(current,{kind:'expedition',op:'hero',hero:one,fields:{away:true},revision:current.state.revision});
 assert.ok(left);assert.ok(owned(guest(left)).length);
 assert.equal(canRetryCrowRestRequest(intent,before,guest(left)),false);
 let awayCode;assert.equal(await send(left,intent,t1,x=>awayCode=x),null);assert.equal(awayCode,undefined);
 assert.equal(await send(left,{...intent,revision:left.state.revision},t1),null);
 const revoked=await send(current,{kind:'assign-hero',id:one,playerIds:[p2],accessRevision:current.heroAccess.revision,revision:current.state.revision});
 assert.ok(revoked);assert.ok(owned(guest(revoked)).length);
 assert.equal(canRetryCrowRestRequest(intent,before,guest(revoked)),false);
 let foreignCode;assert.equal(await send(revoked,intent,t1,x=>foreignCode=x),null);assert.equal(foreignCode,undefined);
 assert.equal(await send(revoked,{...intent,revision:revoked.state.revision},t1),null);
 assert.equal(await send(current,{...intent,revision:current.state.revision},t2),null,'other player cannot use bound requester');
 assert.equal(await send(current,{...intent,revision:current.state.revision}),null,'master cannot impersonate bound guest');
 const relocated=await send(current,{kind:'relocate-party',revision:current.state.revision,position:{q:1,r:0}});
 assert.ok(relocated);assert.equal(canRetryCrowRestRequest(intent,before,guest(relocated)),false);
 assert.equal(await send(relocated,{...intent,revision:relocated.state.revision},t1),null);
 assert.equal(canRetryCrowRestRequest(intent,before,{...fresh,procedureSerial:2}),false);
});

test('camp request remains attributed to its original requester if an earlier owned hero becomes active',async()=>{
 const {room,one,t1,send}=fixture(),player=room.heroAccess.players[0].id;
 const {bindCrowRestRequest,canRetryCrowRestRequest}=await import('../scripts/vtt-preview/command-retry.mjs');
 const actor=uuid();room.heroCards.push({...room.heroCards[0],id:actor,name:'Later card'});room.heroAccess.assignments[actor]=[player];
 room.expedition.profiles.push({...room.expedition.profiles[0],id:actor,away:false});
 room.expedition.profiles[0]={...room.expedition.profiles[0],away:true};
 const guest=r=>expeditionView(r,r.heroCards.filter(c=>r.heroAccess.assignments[c.id]?.includes(player)));
 const before=guest(room),intent=bindCrowRestRequest({kind:'expedition',op:'crow-camp-request',serial:1,revision:0},before,roomView(room,false));
 assert.equal(intent.restRequester,actor);
 const fresh=await send(room,{kind:'expedition',op:'hero',hero:one,fields:{away:false},revision:0});assert.ok(fresh);
 let code;assert.equal(await send(fresh,intent,t1,x=>code=x),null);assert.equal(code,'room-changed');
 assert.equal(canRetryCrowRestRequest(intent,before,guest(fresh)),true);
 const draft=await send(fresh,{...intent,revision:fresh.state.revision},t1);assert.ok(draft);
 assert.equal(draft.expedition.procedure.rest.requester,actor);
});

test('master absolute relocation selection survives an unrelated owned stash write, then rebases one definitive stale refusal',async()=>{
 const {room,one,t1,send}=fixture();
 const {captureRelocation,canKeepRelocation,relocationCommandFields,canRetryRelocation}=await import('../scripts/vtt-preview/command-retry.mjs');
 const before=roomView(room,true),target={q:1,r:0},selected=captureRelocation(target,before);
 assert.ok(canKeepRelocation(selected,before,true));
 assert.ok(!canKeepRelocation(selected,before,false));
 const stashId=uuid();const created=await send(room,{kind:'expedition',op:'store',storeId:stashId,hero:one,name:'Held chest',revision:room.state.revision},t1);
 assert.ok(created);
 const entryId=uuid();const changed=await send(created,{kind:'inventory-add',requestId:entryId,holder:stashId,name:'Stashed note',quantity:1,revision:created.state.revision},t1);
 assert.ok(changed,'real authorized stash stock mutation');assert.equal(changed.inventory.entries.find(x=>x.id===entryId)?.holder,stashId);
 const fresh=roomView(changed,true);assert.ok(fresh.revision>selected.revision);assert.equal(fresh.routeBasis,before.routeBasis);
 assert.ok(canKeepRelocation(selected,fresh,true),'remote stash revision does not invalidate chosen target');
 const command={kind:'relocate-party',revision:selected.revision,...relocationCommandFields(selected)};
 let code;assert.equal(await send(changed,command,'master',x=>code=x),null);assert.equal(code,'room-changed');
 assert.ok(canRetryRelocation(command,before,fresh,true));assert.ok(!canRetryRelocation(command,before,fresh,false));
 assert.equal(await send(changed,{...command,revision:changed.state.revision},t1),null,'guest cannot relocate even with valid binding');
 const relocated=await send(changed,{...command,revision:changed.state.revision});assert.ok(relocated);
 assert.deepEqual(relocated.state.position,target);assert.equal(relocated.inventory.entries.find(x=>x.id===entryId)?.holder,stashId);
 assert.ok(!canKeepRelocation(selected,roomView(relocated,true),true));assert.ok(!canRetryRelocation(command,before,roomView(relocated,true),true));
 code=undefined;assert.equal(await send(relocated,{...command,revision:relocated.state.revision},'master',x=>code=x),null);assert.equal(code,'route-changed','a held or repeated command cannot follow an actual move');
 // A second proposal, even at same origin, invalidates the chosen intent.
 const proposed=await send(changed,{kind:'propose-route',revision:changed.state.revision,routeBasis:fresh.routeBasis,route:[0]},t1);assert.ok(proposed);
 assert.ok(!canKeepRelocation(selected,roomView(proposed,true),true));
 assert.equal(await send(proposed,{...command,revision:proposed.state.revision}),null);
 const rotated={...fresh,rotated:!fresh.rotated,mapVersion:'changed'};
 assert.ok(!canKeepRelocation(selected,rotated,true));assert.ok(!canRetryRelocation(command,before,rotated,true));
 const missing={...fresh,cells:fresh.cells.filter(c=>c.q!==target.q||c.r!==target.r)};
 assert.ok(!canKeepRelocation(selected,missing,true));assert.ok(!canRetryRelocation(command,before,missing,true));
 assert.equal(await send(changed,{...command,position:{q:30,r:30},revision:changed.state.revision}),null,'target must exist on authority');
 assert.equal(await send(changed,{...command,origin:{q:2,r:0},revision:changed.state.revision}),null,'origin must be exact');
 assert.equal(await send(changed,{...command,mapVersion:'changed',revision:changed.state.revision}),null,'map version must be exact');
 assert.ok(!canKeepRelocation(selected,{...fresh,expedition:{...fresh.expedition,procedure:{rest:{phase:'event'}}}},true));
 // Older exact-revision commands still work, but are never automatically rebased.
 const legacy={position:target,revision:before.revision};assert.ok(canKeepRelocation(legacy,before,true));assert.ok(!canKeepRelocation(legacy,fresh,true));
 const old={kind:'relocate-party',position:target,revision:before.revision};assert.equal(await send(changed,old),null);assert.ok(!canRetryRelocation(old,before,fresh,true));
 assert.ok(await send(changed,{...old,revision:changed.state.revision}));
});

test('local stash create follows current displayed relocation once, never an old held location or duplicate',async()=>{
 const {room,one,t1,send,guest}=fixture();
 const {bindLocalStashCreate,canRetryLocalStashCreate}=await import('../scripts/vtt-preview/command-retry.mjs');
 const before=guest(room,one);
 const older={kind:'expedition',op:'store',hero:one,storeId:uuid(),name:'Old',revision:0};
 const held=bindLocalStashCreate(older,before,roomView(room,false));
 const relocated={...room,state:{...room.state,position:{q:1,r:0},revision:1},routeInputRevision:1};
 assert.equal(await send(relocated,held,t1),null);
 assert.equal(canRetryLocalStashCreate(held,before,guest(relocated,one)),false);
 const current=bindLocalStashCreate({...older,storeId:uuid()},before,roomView(relocated,false));
 assert.equal(current.stashBasis,1);
 let conflict;assert.equal(await send(relocated,current,t1,x=>conflict=x),null);
 assert.equal(conflict,'room-changed');
 assert.equal(canRetryLocalStashCreate(current,before,guest(relocated,one)),true);
 const created=await send(relocated,{...current,revision:1},t1);
 assert.ok(created);assert.deepEqual(created.expedition.stores.find(s=>s.id===current.storeId).location,{q:1,r:0});
 assert.equal(canRetryLocalStashCreate(current,before,guest(created,one)),false);
 assert.equal(await send(created,{...current,revision:created.state.revision},t1),null);
});

test('same requester may rebase exact camp cancel across unrelated choice, never onto replacement',async()=>{
 const {room,one,two,t1,t2,send,guest}=fixture();
 const {bindCrowRestCancel,canRetryCrowRestCancel}=await import('../scripts/vtt-preview/command-retry.mjs');
 const draft=await send(room,{kind:'expedition',op:'crow-camp-request',serial:1,revision:0},t1);
 assert.ok(draft);const before=guest(draft,one);
 assert.equal(before.procedureRest.requester,one);
 assert.equal(guest(draft,two).procedureRest.requester,undefined);
 const intent=bindCrowRestCancel({kind:'expedition',op:'crow-camp-cancel',serial:1,revision:draft.state.revision},before);
 const updated={...draft,state:{...draft.state,revision:draft.state.revision+1}};
 let conflict;assert.equal(await send(updated,intent,t1,x=>conflict=x),null);assert.equal(conflict,'room-changed');
 assert.equal(canRetryCrowRestCancel(intent,before,guest(updated,one)),true);
 const cancelled=await send(updated,{...intent,revision:updated.state.revision},t1);assert.ok(cancelled);
 const replaced=await send(cancelled,{kind:'expedition',op:'crow-camp-request',serial:1,revision:cancelled.state.revision},t2);
 assert.ok(replaced);assert.equal(canRetryCrowRestCancel(intent,before,guest(replaced,one)),false);
 assert.equal(await send(replaced,{...intent,revision:replaced.state.revision},t1),null);
});

test('map edit can rebase unrelated activity only while map and route authority are identical',async()=>{
 const {canRebaseVttMapEdit}=await import('../scripts/vtt-preview/command-retry.mjs');
 const b={mapVersion:'old',mapMode:'crows',rotated:false,revision:3,routeBasis:2,position:{q:1,r:0},proposal:null};
 const after={...b,revision:4};
 assert.ok(canRebaseVttMapEdit(b,after,'old'));
 for(const mutation of [{routeBasis:4},{mapVersion:'changed'},{mapMode:'classic'},{rotated:true},{position:{q:2,r:0}},{proposal:2},{routeBasis:undefined},{revision:1}]){
  assert.equal(canRebaseVttMapEdit(b,{...after,...mutation},'old'),false);
 }
});

test('shared daily pace: one stale retry, no competing overwrite, lock and ownership',async()=>{
 const {bindCrowPace,canRetryCrowPace,crowPaceSatisfied}=await import('../scripts/vtt-preview/command-retry.mjs');
 const {travelPaceLocked,canChooseDailyPace}=await import('../src/expedition.ts');
 const {room,one,two,t1,t2,send,guest,assign}=fixture();
 const a=bindCrowPace({kind:'expedition',op:'crow-pace',mode:1,revision:0},guest(room,one));
 const b=bindCrowPace({kind:'expedition',op:'crow-pace',mode:3,revision:0},guest(room,two));
 assert.equal(a.paceRequester,one);assert.equal(canChooseDailyPace(guest(room,one)),true);
 assert.equal(await send(room,a,t2),null,'cannot borrow another requester');
 const unrelated=await send(room,assign(0,two,'normalRoute'),t2);
 let code;assert.equal(await send(unrelated,a,t1,x=>code=x),null);assert.equal(code,'room-changed');
 assert.equal(canRetryCrowPace(a,guest(room,one),guest(unrelated,one)),true);
 const chosen=await send(unrelated,{...a,revision:unrelated.state.revision},t1);
 assert.equal(chosen.expedition.day.mode,1);
 assert.equal(canRetryCrowPace(b,guest(room,two),guest(chosen,two)),false);
 assert.equal(crowPaceSatisfied(a,guest(room,one),guest(chosen,one)),true);
 assert.equal(await send(chosen,{...b,revision:chosen.state.revision},t2),null,'old baseline rejected even with current revision');
 const rolled=await send(chosen,{kind:'expedition',op:'crow-roles-all',serial:1,revision:chosen.state.revision});
 assert.ok(rolled);assert.equal(travelPaceLocked(guest(rolled,one)),true);
 const lock=bindCrowPace({kind:'expedition',op:'crow-pace',mode:3,revision:rolled.state.revision},guest(rolled,one));
 assert.equal(await send(rolled,lock,t1),null);
});

test('bound stash transfer retries unchanged access once, denies a held transfer after leave and return, and preserves receipt replay',async()=>{
 const {room,one,t1,send,guest}=fixture();
 const {bindLocalStashTransfer,canRetryLocalStashTransfer}=await import('../scripts/vtt-preview/command-retry.mjs');
 const storeId=uuid(),entryId=uuid();
 const stash=await send(room,{kind:'expedition',op:'store',hero:one,storeId,name:'Stash',revision:0},t1);
 const stock=await send(stash,{kind:'inventory-add',requestId:entryId,holder:storeId,name:'Note',quantity:1,revision:stash.state.revision},t1);
 assert.ok(stock);const before=guest(stock,one),rows=stock.inventory.entries;
 const action=bindLocalStashTransfer({kind:'inventory-transfer',requestId:uuid(),entryId,holder:one,quantity:1,revision:stock.state.revision},before,roomView(stock,false),rows);
 assert.equal(action.stashBasis,0);
 const bumped={...stock,state:{...stock.state,revision:stock.state.revision+1}};
 let code;assert.equal(await send(bumped,action,t1,x=>code=x),null);assert.equal(code,'room-changed');
 assert.equal(canRetryLocalStashTransfer(action,before,guest(bumped,one),rows,rows),true);
 const returned={...bumped,state:{...bumped.state,revision:bumped.state.revision+2},routeInputRevision:bumped.state.revision+2};
 assert.equal(canRetryLocalStashTransfer(action,before,guest(returned,one),rows,rows),false);
 assert.equal(await send(returned,{...action,revision:returned.state.revision},t1),null);
 const retry={...action,revision:bumped.state.revision};
 const moved=await send(bumped,retry,t1);assert.ok(moved);
 assert.equal(moved.inventory.entries.find(r=>r.id===entryId)?.holder,one);
 assert.equal(await send(moved,retry,t1),moved);
});
test('lodging choice rebases once only for same active visit, same own row and same draft',async()=>{
 const {bindCrowRestDraftChoice,canRetryCrowRestDraftChoice}=await import('../scripts/vtt-preview/command-retry.mjs');
 const actor=crypto.randomUUID(),draftId=crypto.randomUUID(),visitId=crypto.randomUUID();
 const own={id:actor,activity:'none',watchHours:0,sleep:4,foodOk:true,need:1,ok:true,plannedRations:1,lodging:'',lodgings:['inn'],lodgingVisit:visitId,lodgingPaid:false,lodgingGold:0,lodgingInvalid:false};
 const base={master:false,procedureSerial:1,procedureRestBasis:42,heroes:[{id:actor,editable:true,away:false}],procedureRest:{draftId,phase:'draft',hours:6,own:[own]}};
 const action=bindCrowRestDraftChoice({kind:'expedition',op:'crow-camp-set',serial:1,field:'lodging',hero:actor,value:'inn',visitId},base);
 assert.equal(action.draftId,draftId);assert.equal(canRetryCrowRestDraftChoice(action,base,base),true);
 const changed=patch=>({...base,procedureRest:{...base.procedureRest,own:[{...own,...patch}]}});
 for(const patch of [{lodgingVisit:crypto.randomUUID()},{lodgings:[]},{lodging:'home'},{lodgingPaid:true},{foodOk:false}])assert.equal(canRetryCrowRestDraftChoice(action,base,changed(patch)),false);
 assert.equal(canRetryCrowRestDraftChoice({...action,visitId:crypto.randomUUID()},base,base),false);
});

test('village visit rebases only the same visit, location and choices after a definitive unrelated revision',async()=>{
 const {isVillageVisitCommand,canRetryVillageVisit}=await import('../scripts/vtt-preview/command-retry.mjs');
 const old={mapMode:'crows',mapVersion:'map-a',revision:7,routeBasis:3,rotated:false,position:{q:1,r:2},villageVisitBasis:'visit-a',villageVisitNoteId:'poi-a',villageVisitChoices:[{noteId:'poi-a',label:'Cave'},{noteId:'poi-b',label:'Inn'}],expedition:{procedure:{}}};
 const fresh={...old,revision:8};const leave={kind:'leave-village',revision:7},enter={kind:'enter-village',noteId:'poi-b',revision:7};
 assert.ok(isVillageVisitCommand(leave));assert.ok(canRetryVillageVisit(leave,old,fresh,true));assert.ok(canRetryVillageVisit(enter,old,fresh,true));
 assert.equal(canRetryVillageVisit(leave,old,fresh,false),false);assert.equal(canRetryVillageVisit({...enter,noteId:'poi-x'},old,fresh,true),false);
 for(const changed of [{position:{q:1,r:3}},{routeBasis:4},{villageVisitBasis:'visit-b'},{villageVisitNoteId:'poi-b'},{villageVisitBasis:undefined,villageVisitNoteId:undefined},{villageVisitChoices:[{noteId:'poi-b',label:'Inn'}]},{mapVersion:'map-b'},{rotated:true},{proposal:2},{expedition:{procedure:{rest:{phase:'event'}}}}])assert.equal(canRetryVillageVisit(leave,old,{...fresh,...changed},true),false,JSON.stringify(changed));
});

test('late assignment can rebase after another member commits a check, never after travel or against the committed target',async()=>{
 const {room,one,two,t1,t2,send,guest,assign}=fixture();
 const first=await send(room,assign(0,one,'treasure',{stat:'mind'}),t1);assert.ok(first);
 const second=assign(first.state.revision,two,'hunt',{stat:'agility'});
 const prior=guest(first,two);
 const rolled=await send(first,{kind:'expedition',op:'crow-role-roll',hero:one,serial:1,revision:first.state.revision},t1);assert.ok(rolled);
 const fresh=guest(rolled,two);
 assert.ok(canRetryCrowRole(second,prior,fresh));
 const unsafe=assign(first.state.revision,two,'supportAll',{stat:'mind',targets:[one]});
 assert.equal(canRetryCrowRole(unsafe,prior,fresh),false);
 let code;assert.equal(await send(rolled,second,t2,x=>code=x),null);assert.equal(code,'room-changed');
 const saved=await send(rolled,{...second,revision:rolled.state.revision},t2);assert.ok(saved);
 assert.deepEqual(saved.expedition.procedure.roles.find(r=>r.hero===one),rolled.expedition.procedure.roles.find(r=>r.hero===one));
 const checked=await send(saved,{kind:'expedition',op:'crow-check',kindOf:'travel',skip:true,serial:1,revision:saved.state.revision});assert.ok(checked);
 assert.equal(canRetryCrowRole(second,prior,guest(checked,two)),false);
});

test('definitively stale master treasure roll rebases only the same actual context and recognizes exact committed receipt',async()=>{
 const {room,one,t1,send}=fixture();
 const {isCrowTreasureRoll,crowTreasureRollSatisfied,canRetryCrowTreasureRoll}=await import('../scripts/vtt-preview/command-retry.mjs');
 const a={kind:'expedition',op:'crow-treasure-roll',table:'minor',requestId:uuid(),recipient:one,serial:1,revision:0};
 assert.ok(isCrowTreasureRoll(a));
 const bumped={...room,state:{...room.state,revision:1}};
 const masterView=r=>({...roomView(r,true),expedition:expeditionView(r),heroCards:r.heroCards,inventory:[],routeBasis:0});
 // The stale host rejection is definitive; it did not roll or alter the room.
 let code;assert.equal(await send(bumped,a,'master',x=>code=x),null);assert.equal(code,'room-changed');
 const old=masterView(room),fresh=masterView(bumped);
 assert.equal(canRetryCrowTreasureRoll(a,old,fresh,true),true);
 assert.equal(canRetryCrowTreasureRoll(a,old,fresh,false),false);
 for(const patch of [{mapVersion:'different'},{position:{q:1,r:0}},{routeBasis:1},{calendar:{time:'18:00'}},{dungeonClock:{turn:2}},{heroCards:fresh.heroCards.map(c=>c.id===one?{...c,revision:1}:c)},{inventory:[{holder:one,id:uuid()}]}])assert.equal(canRetryCrowTreasureRoll(a,old,{...fresh,...patch},true),false,JSON.stringify(patch));
 const result=await nextRoom(bumped,{...a,revision:1},true,{sharedHeroControl:true,random:()=>.335});assert.ok(result);
 assert.equal(result.expedition.treasures.length,1);const id=result.expedition.treasures[0].items[0].id;
 const view=masterView(result);assert.equal(crowTreasureRollSatisfied(a,view),true);assert.equal(crowTreasureRollSatisfied({...a,table:'major'},view),false);
 assert.equal(canRetryCrowTreasureRoll(a,old,view,true),false);
 assert.equal((await nextRoom(result,{...a,revision:result.state.revision},true,{sharedHeroControl:true,random:()=>{throw Error('duplicate roll')}})).expedition.treasures[0].items[0].id,id);
 assert.equal(await nextRoom(result,{...a,table:'major',revision:result.state.revision},true,{sharedHeroControl:true,random:()=>{throw Error('wrong receipt')}}),null);
 let rejected;assert.equal(await send(bumped,a,t1,x=>rejected=x),null);assert.notEqual(rejected,'room-changed','guest is not entitled to rebase the GM operation');
});

test('private tracking decision retries only an unchanged target and route context',async()=>{
 const {canRetryCrowTrack}=await import('../scripts/vtt-preview/command-retry.mjs');
 const role={hero:'tracker',task:'track',trackRequestId:'request-A',targetText:'Bear',stat:'mind',targets:[],modifier:0,edge:0};
 const j={master:true,day:{spent:0},heroes:[{id:'tracker',editable:true}],procedureRestBasis:5,procedure:{serial:2,roles:[role],checks:[]},trackPosition:{q:0,r:0},trackOptions:{2:[{hex:{q:0,r:1},anchor:{q:0,r:0}}],3:[{hex:{q:0,r:0}}]}};
 const approval={kind:'expedition',op:'crow-track-approval',serial:2,hero:'tracker',targetText:'Bear',trackRequestId:'request-A',decision:'approved'};
 assert.ok(canRetryCrowTrack(approval,j,{...j,heroes:[...j.heroes,{id:'other',editable:true}]}));
 assert.equal(canRetryCrowTrack(approval,j,{...j,procedure:{...j.procedure,roles:[{...role,targetText:'Wolf'}]}}),false);
 assert.equal(canRetryCrowTrack(approval,j,{...j,procedure:{...j.procedure,roles:[{...role,trackApproval:'rejected'}]}}),false);
 assert.equal(canRetryCrowTrack(approval,j,{...j,procedure:{...j.procedure,roles:[{...role,trackRequestId:'request-A2'}]}}),false);
 const ready={...j,procedure:{...j.procedure,roles:[{...role,trackApproval:'approved',tier:2}]}};
 const plan={...approval,op:'crow-track-plan',hex:{q:0,r:1},timing:''};
 assert.ok(canRetryCrowTrack(plan,ready,{...ready,heroes:[...ready.heroes,{id:'other'}]}));
 assert.equal(canRetryCrowTrack(plan,ready,{...ready,trackOptions:{...ready.trackOptions,2:[]}}),false);
 assert.equal(canRetryCrowTrack(plan,ready,{...ready,trackPosition:{q:1,r:0}}),false);
 assert.equal(canRetryCrowTrack(plan,ready,{...ready,master:false}),false);
});

test('stale tracker edit and roll never rebase across another approved request with same target text',async()=>{
 const {canRetryCrowRole,canRetryCrowRoleRoll,crowRoleSatisfied}=await import('../scripts/vtt-preview/command-retry.mjs');
 const original={hero:'tracker',task:'track',targetText:'Bear',trackRequestId:'request-A',trackApproval:'approved',stat:'mind',targets:[],modifier:0,edge:0};
 for(const master of [false,true]){
  const view=(role)=>({master,day:{mode:2,spent:0},heroes:[{id:'tracker',editable:true,roleCanRoll:true}],procedureRestBasis:5,...(master?{procedure:{serial:2,roles:[role],checks:[]}}:{procedureSerial:2,procedureRoles:[role]})});
  const before=view(original),after=view({...original,trackRequestId:'request-A2'}),rejected=view({...original,trackApproval:'rejected'});
  const edit={kind:'expedition',op:'crow-role',serial:2,hero:'tracker',task:'hunt',stat:'agility',targetText:'',targets:[],modifier:0,edge:0};
  const roll={kind:'expedition',op:'crow-role-roll',serial:2,hero:'tracker',trackRequestId:'request-A'};
  assert.ok(canRetryCrowRole(edit,before,before));assert.equal(canRetryCrowRole(edit,before,after),false);assert.equal(canRetryCrowRole(edit,before,rejected),false);
  assert.ok(canRetryCrowRoleRoll(roll,before,before));assert.equal(canRetryCrowRoleRoll(roll,before,after),false);assert.equal(canRetryCrowRoleRoll(roll,before,rejected),false);assert.equal(canRetryCrowRoleRoll({...roll,trackRequestId:undefined},before,before),false);
  assert.ok(crowRoleSatisfied({...edit,task:'track',stat:'mind',targetText:'Bear'},before,after),'identical intent is a no-op, not an overwrite');
 }
});

test('GM time attestation rebases one definitive independent activity race, only on the exact same draft and elapsed-time evidence',async()=>{
 const {room,one,t1,send,guest}=fixture();
 const {bindCrowRestTimeAttestation,crowRestTimeAttestationRebase,bindCrowRestDraftChoice}=await import('../scripts/vtt-preview/command-retry.mjs');
 const {campPreview}=await import('../scripts/vtt-preview/crow-day-procedure.mjs');
 room.expedition.clock=true;room.calendar={mode:'date-time',date:{year:100,month:7,day:1},time:'21:00'};
 const dayAction=(r,op,extra={})=>send(r,{kind:'expedition',op,revision:r.state.revision,serial:r.expedition.procedure?.serial??1,...extra});
 let draft=await dayAction(room,'crow-camp-request');assert.ok(draft);
 draft=await dayAction(draft,'crow-camp-set',{field:'outdoors',value:false});draft=await dayAction(draft,'crow-camp-set',{field:'miasma',value:false});draft=await dayAction(draft,'crow-camp-plan',{key:'all',enabled:false});
 const first=await dayAction(draft,'crow-confirm-camp',{requestId:uuid()});assert.ok(first);assert.ok(first.expedition.procedure.last);
 draft=await dayAction(first,'crow-camp-request');assert.ok(draft);assert.equal(campPreview(draft).cooldown,360);
 const before=roomView(draft,true),serial=draft.expedition.procedure.serial;
 const cmd=bindCrowRestTimeAttestation({kind:'expedition',op:'crow-camp-set',field:'afterThreeDT',value:true,serial,revision:draft.state.revision},before);assert.ok(cmd.draftId);assert.equal(cmd.restBasis,0);
 const edit=bindCrowRestDraftChoice({kind:'expedition',op:'crow-camp-set',field:'activities',value:'goodSleep',hero:one,serial,revision:draft.state.revision},guest(draft,one));
 const later=await send(draft,edit,t1);assert.ok(later);let code;
 assert.equal(await send(later,cmd,'master',x=>code=x),null);assert.equal(code,'room-changed');
 const fresh=roomView(later,true);assert.equal(crowRestTimeAttestationRebase(cmd,before,fresh),'retry');
 assert.equal(await send(later,{...cmd,revision:later.state.revision},t1),null,'guest cannot attest time');
 const accepted=await send(later,{...cmd,revision:later.state.revision});assert.ok(accepted);assert.equal(accepted.expedition.procedure.camp.afterThreeDT,true);assert.equal(accepted.expedition.procedure.camp.activities[one],'goodSleep');
 assert.equal(crowRestTimeAttestationRebase(cmd,before,roomView(accepted,true)),'satisfied');
 assert.equal(crowRestTimeAttestationRebase(cmd,before,{...fresh,calendar:{...fresh.calendar,time:'03:01'}}),'reject');
 assert.equal(crowRestTimeAttestationRebase(cmd,before,{...fresh,expedition:{...fresh.expedition,procedureRestBasis:42}}),'reject');
 const changed=await dayAction(later,'crow-camp-set',{field:'hours',value:8});assert.ok(changed);assert.equal(crowRestTimeAttestationRebase(cmd,before,roomView(changed,true)),'reject');
 const cancelled=await dayAction(later,'crow-camp-cancel');const replaced=await dayAction(cancelled,'crow-camp-request');assert.ok(replaced);assert.equal(crowRestTimeAttestationRebase(cmd,before,roomView(replaced,true)),'reject');assert.equal(await send(replaced,{...cmd,revision:replaced.state.revision}),null);
});
