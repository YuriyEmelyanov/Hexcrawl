import {looseGoldGear} from '../scripts/vtt-preview/crow-money.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {changeCrowDay,campPreview,validDayProcedure,defaultMiasma} from '../scripts/vtt-preview/crow-day-procedure.mjs';
import {procedureEffects,emptyProcedure} from '../src/crowsProcedure.ts';
import {expeditionView,readExpedition,emptyExpedition} from '../scripts/vtt-preview/expedition.mjs';
import {readStoredHeroCards,changeCrowSheet} from '../src/vttHeroCards.ts';
import {readStoredInventory} from '../scripts/vtt-preview/inventory.mjs';
import {dawn} from '../src/crowsDay.ts';
import {initialVttCalendar} from '../src/vttCalendar.ts';
const uuid=()=>crypto.randomUUID();
const setup=()=>{
 const one=uuid(),two=uuid(),hench=uuid(),ration=uuid(),ration2=uuid(),feed=uuid(),purse=uuid(),money=uuid(),pet=uuid();
 const base={version:1,edition:'PT3',stamina:3,maxStamina:7,effort:0,maxEffort:2,speed:5,mind:2,agility:1,strength:1};
 const heroCards=[
  {id:one,name:'Мира',description:'',revision:0,crow:{...base,xp:100,level:1,restedXP:0,wound1:1,wound2:2,wound3:3,slotEntry4:ration,slotEntry5:feed,slotEntry6:purse}},
  {id:two,name:'Род',description:'',revision:0,crow:{...base,xp:0,level:1,restedXP:0,slotEntry1:ration2}},
  {id:hench,name:'Иллюзионист 5',description:'',revision:0,crow:{...base,hirelingProfile:'illusionist-power-5'}}
 ];
 const row=(id,holder,itemId,name,quantity,stack)=>({id,holder,name,quantity,gear:{width:1,stack,itemId,catalogue:name,...(itemId.endsWith('coin-purse')&&{coinPurse:true})}});
 const entries=[row(ration,one,'crow-pt3-item-ration','Ration',4,6),row(ration2,two,'crow-pt3-item-ration','Ration',4,6),row(feed,one,'crow-pt3-item-animal-feed','Animal feed',6,6),row(purse,one,'crow-pt3-item-coin-purse','Coin purse',1,1),{id:money,holder:one,name:'gc',quantity:50,containedIn:purse}];
 const expedition={...emptyExpedition(),day:{...dawn},profiles:heroCards.map(({id})=>({id,away:false,pace:5,load:0,limit:10,color:'#ff947b'})),assets:[],stores:[]};
 const room={state:{mapMode:'crows',position:{q:0,r:0},revision:0},heroCards,inventory:{version:1,entries,receipts:[]},expedition,roster:{version:1,pets:[{id:pet,heroId:one,type:'elephant',label:'Слон',stamina:4}],cargo:[],members:[],vehicles:[],receipts:[]},cells:new Map([['0,0',{q:0,r:0,biome:'open_plains',height:1}]]),pois:new Map(),routes:[],marks:[],history:['0,0']};
 return {room,one,two,hench,ration,ration2,feed,purse,money,pet};
};
const proc=r=>expeditionView(r).procedure;
const action=(r,op,extra={},master=true,controlled=[],random=()=>.9)=>changeCrowDay(r,{kind:'expedition',op,revision:r.state.revision,serial:proc(r).serial,...extra},master,controlled,{random});
const qty=(r,id)=>r.inventory.entries.find(x=>x.id===id).quantity;
const travel=r=>{r=action(r,'crow-check',{kindOf:'travel',skip:true});return action(r,'crow-check',{kindOf:'travel',skip:true});};
const ready=r=>{r=travel(r);r=action(r,'crow-camp-request');return action(r,'crow-camp-set',{field:'miasma',value:false});};
const history=r=>r.rollHistory?.map(x=>[x.restEvent?.kind,x.visibility,x.rolls?.map(x=>x.formula),x.context?.calendar?.time])??[];
test('R4 guest request merge/cancel and ordinary start/finish consumes only own food without blocking on hunger or wages; exact time and idempotent',()=>{
 let {room:r,one,two,hench,ration,ration2,money}=setup();
 r.expedition.clock=true;r.calendar={mode:'date-time',date:{year:100,month:12,day:31},time:'21:00'};
 r.inventory.entries=r.inventory.entries.map(x=>x.id===ration2?{...x,quantity:0}:x);
 r=travel(r);let rng=0;const random=()=>{rng++;return .99};
 const a={kind:'expedition',op:'crow-camp-request',revision:r.state.revision,serial:proc(r).serial};
 r=changeCrowDay(r,a,false,[r.heroCards[0]],{random});assert.ok(r);
 assert.equal(changeCrowDay(r,a,false,[r.heroCards[1]],{random}),r,'concurrent request merges despite stale revision');
 assert.equal(action(r,'crow-camp-cancel',{},false,[r.heroCards[1]]),null);
 assert.equal(expeditionView(r,[r.heroCards[1]]).procedureRest.canCancel,false);
 assert.equal(expeditionView(r,[r.heroCards[0]]).procedureRest.canCancel,true);
 assert.equal(expeditionView(r,[r.heroCards[0]]).procedureCamp,undefined);
 r=action(r,'crow-camp-cancel',{},false,[r.heroCards[0]],random);assert.ok(r);
 r=action(r,'crow-camp-request',{},true,[],random);r=action(r,'crow-camp-set',{field:'miasma',value:false},true,[],random);
 assert.equal(rng,0);assert.equal(r.rollHistory,undefined);
 assert.ok(campPreview(r,proc(r)).canConfirm);assert.equal(campPreview(r,proc(r)).heroRows.find(x=>x.id===two).ok,false);
 assert.equal(action(r,'crow-check',{kindOf:'camp'},true,[],random),null);assert.equal(rng,0);
 const revision=r.state.revision,serial=proc(r).serial,requestId=uuid();
 const done=action(r,'crow-confirm-camp',{requestId},true,[],random);assert.ok(done);
 assert.equal(rng,1);assert.equal(qty(done,ration),3);assert.equal(qty(done,ration2),0);assert.equal(qty(done,money),50);
 assert.equal(done.heroCards.find(c=>c.id===one).crow.stamina,7);assert.equal(done.heroCards.find(c=>c.id===two).crow.stamina,3);
 assert.deepEqual(done.calendar,{...r.calendar,date:{year:101,month:1,day:1},time:'03:00'});
 assert.deepEqual(history(done),[['start','public',[],'21:00'],['roll','gm',['1d10'],'23:00'],['finish','public',[],'03:00']]);
 assert.equal(proc(done).last.rested,1);assert.equal(proc(done).last.missed.length,2);
 assert.equal(proc(done).last.wagePending[0].id,hench);assert.equal(proc(done).last.gold,0);
 assert.equal(changeCrowDay(done,{kind:'expedition',op:'crow-confirm-camp',revision,serial,requestId},true,[],{random}),done);
 assert.equal(rng,1);
 const paid=action(done,'crow-wages-pay',{hero:hench,payer:one});assert.ok(paid);assert.equal(qty(paid,money),30);
 assert.equal(action(paid,'crow-wages-pay',{hero:hench,payer:one}),null);
 assert.ok(validDayProcedure(proc(paid)));assert.ok(readExpedition(JSON.parse(JSON.stringify(paid.expedition)),paid.heroCards));
});
test('R4 interruption at 2 h retains start debit and no recovery, retry neither re-debits nor skips newly eligible personal supply; plan dependent rolls can be disabled',()=>{
 let {room:r,one,two,hench,ration,ration2}=setup();
 r.expedition.clock=true;r.calendar={mode:'date-time',date:{year:100,month:5,day:1},time:'21:00'};
 r=ready(r);
 r=action(r,'crow-camp-plan',{key:'camp:0:category',enabled:false});
 r=action(r,'crow-camp-plan',{key:'camp:0',audience:'all'});
 let calls=0;const random=()=>{calls++;return 0};
 const requestId=uuid(),revision=r.state.revision,serial=proc(r).serial;
 let n=action(r,'crow-confirm-camp',{requestId},true,[],random);assert.ok(n);
 assert.equal(proc(n).rest.phase,'event');assert.equal(proc(n).rest.elapsed,120);assert.equal(calls,1);
 assert.equal(n.calendar.time,'23:00');assert.equal(qty(n,ration),3);assert.equal(qty(n,ration2),3);assert.equal(n.heroCards[0].crow.stamina,3);
 assert.ok(readExpedition(JSON.parse(JSON.stringify(n.expedition)),n.heroCards));
 assert.deepEqual(history(n),[['start','public',[],'21:00'],['roll','public',['1d10'],'23:00']]);
 assert.equal(changeCrowDay(n,{kind:'expedition',op:'crow-confirm-camp',revision,serial,requestId},true,[],{random}),n);
 n=action(n,'crow-interrupt');assert.ok(n);assert.equal(n.calendar.time,'23:00');assert.equal(qty(n,ration),3);assert.equal(n.heroCards[0].crow.stamina,3);assert.deepEqual(history(n).map(x=>x[0]),['start','roll','interrupt']);
 assert.ok(validDayProcedure(proc(n)));assert.ok(readExpedition(JSON.parse(JSON.stringify(n.expedition)),n.heroCards));
 n=action(n,'crow-camp-request');n=action(n,'crow-camp-plan',{key:'all',enabled:false});
 n=action(n,'crow-confirm-camp',{requestId:uuid()},true,[],random);assert.ok(n);assert.equal(qty(n,ration),3);assert.equal(qty(n,ration2),3);assert.equal(n.heroCards[0].crow.stamina,7);assert.equal(n.calendar.time,'05:00');assert.equal(calls,1);
});
test('R4 paused event resumes from saved elapsed without new roll. Disabled Miasma rolls do not execute or reset Effort/Cruelty',()=>{
 let {room:r,one,ration}=setup();r.expedition.clock=true;r.calendar={mode:'date-time',date:{year:100,month:5,day:1},time:'21:00'};
 r=ready(r);r=action(r,'crow-camp-set',{field:'miasma',value:true});r=action(r,'crow-camp-plan',{key:'all',enabled:false});r=action(r,'crow-camp-plan',{key:'camp:0',enabled:true});
 let calls=0;let n=action(r,'crow-confirm-camp',{requestId:uuid()},true,[],()=>{calls++;return 0});assert.equal(calls,1);assert.equal(proc(n).rest.phase,'event');
 n={...n,expedition:readExpedition(JSON.parse(JSON.stringify(n.expedition)),n.heroCards)};
 const done=action(n,'crow-camp-continue',{detail:'They passed without incident'},true,[],()=>{calls++;return 0});
 assert.ok(done);assert.equal(calls,1);assert.equal(qty(done,ration),3);assert.equal(done.heroCards[0].crow.stamina,7);assert.equal(done.heroCards[0].crow.effort,0);assert.equal(done.calendar.time,'03:00');
 assert.deepEqual(history(done).map(x=>x[0]),['start','roll','finish']);
});
test('watch duration is per hero; 2 h of 6 leaves 4 sleep; 3 h leaves 3; food still debited and hunger separately relieved',()=>{
 let {room:r,one,two,ration,ration2}=setup();
 r.heroCards[1].crow.wound2=2;
 r=action(r,'crow-camp-request');
 assert.ok(campPreview(r,proc(r)).canConfirm,'stationary group does not need travel checks');
 r=action(r,'crow-camp-set',{field:'miasma',value:false});
 r=action(r,'crow-camp-set',{field:'activities',hero:one,value:'watch'},false,[r.heroCards[0]]);
 r=action(r,'crow-camp-set',{field:'activities',hero:two,value:'watch'},false,[r.heroCards[1]]);
 assert.equal(action(r,'crow-camp-set',{field:'watchHours',hero:two,value:3},false,[r.heroCards[0]]),null);
 r=action(r,'crow-camp-set',{field:'watchHours',hero:two,value:3},false,[r.heroCards[1]]);
 r=action(r,'crow-camp-plan',{key:'all',enabled:false});
 const rows=campPreview(r,proc(r)).heroRows;
 assert.equal(rows[0].sleep,4);assert.equal(rows[1].sleep,3);assert.equal(rows[1].foodOk,true);
 assert.equal(rows[1].ok,false);assert.equal(campPreview(r,proc(r)).canConfirm,true);
 const done=action(r,'crow-confirm-camp',{requestId:uuid()});
 assert.ok(done);assert.equal(qty(done,ration),3);assert.equal(qty(done,ration2),3);
 assert.equal(done.heroCards[0].crow.stamina,7);assert.equal(done.heroCards[1].crow.stamina,3);
 const wounds=Array.from({length:10},(_,i)=>done.heroCards[1].crow['wound'+(i+1)]??0);assert.equal(wounds.filter(x=>x===2).length,0,'starvation removed by food');assert.equal(wounds.filter(x=>x===3).length,1,'exhaustion gained separately');
 assert.equal(proc(done).last.missed.find(x=>x.id===two).reason,'sleep');
});
test('R4 tracked date-time enforces repeat rest interval; GM may explicitly assert 3 DT elapsed without moving calendar',()=>{
 let {room:r}=setup();r.expedition.clock=true;r.calendar={mode:'date-time',date:{year:100,month:12,day:31},time:'21:00'};
 r=action(r,'crow-camp-request');r=action(r,'crow-camp-set',{field:'miasma',value:false});r=action(r,'crow-camp-plan',{key:'all',enabled:false});
 r=action(r,'crow-confirm-camp',{requestId:uuid()});assert.ok(r);
 r=action(r,'crow-camp-request');assert.equal(campPreview(r,proc(r)).cooldown,360);assert.equal(campPreview(r,proc(r)).canConfirm,false);
 assert.equal(action(r,'crow-confirm-camp',{requestId:uuid()}),null);
 r=action(r,'crow-camp-set',{field:'afterThreeDT',value:true});assert.equal(campPreview(r,proc(r)).canConfirm,true);
 assert.ok(validDayProcedure(proc(r)));
});
test('initial Crows room can project rest preview before expedition or position exists',()=>{
 const {room}=setup();
 const initial={...room,state:{...room.state,position:null},expedition:undefined,heroCards:undefined,calendar:{mode:'date-time',date:{year:100,month:12,day:31},time:'21:00'}};
 const view=expeditionView(initial);
 assert.equal(view.procedureCamp.canConfirm,false);assert.equal(view.procedureCamp.cooldown,0);assert.equal(view.procedureCamp.heroRows.length,0);
});
test('guest draft shows only own provisions and watch state, not another owner or hidden plan; transfer refreshes live preview',()=>{
 let {room:r,one,two,hench,ration,ration2}=setup();
 r.inventory.entries=r.inventory.entries.map(x=>x.id===ration2?{...x,quantity:0}:x);
 r=action(r,'crow-camp-request');
 r=action(r,'crow-camp-set',{field:'activities',hero:two,value:'watch'},false,[r.heroCards[1]]);
 r=action(r,'crow-camp-set',{field:'watchHours',hero:two,value:3},false,[r.heroCards[1]]);
 const view=expeditionView(r,[r.heroCards[1]]),text=JSON.stringify(view.procedureRest);
 assert.deepEqual(view.procedureRest.own.map(({id,watchHours,sleep,foodOk,plannedRations})=>({id,watchHours,sleep,foodOk,plannedRations})),[{id:two,watchHours:3,sleep:3,foodOk:false,plannedRations:0}]);
 assert.ok(!text.includes(one)&&!text.includes(hench));assert.ok(!text.includes('plan"')&&!text.includes('position'));
 assert.equal(view.procedure,undefined);assert.equal(view.procedureCamp,undefined);
 // The authority receives a separately approved inventory change while
 // the draft is still open; the next projection reflects it without RNG.
 const after={...r,inventory:{...r.inventory,entries:r.inventory.entries.map(x=>x.id===ration2?{...x,quantity:1}:x)}};
 assert.equal(expeditionView(after,[r.heroCards[1]]).procedureRest.own[0].foodOk,true);
 assert.equal(expeditionView(after,[r.heroCards[1]]).procedureRest.own[0].plannedRations,1);
});
test('successful sheltered camp asks actual inhabitants question after one d10, never generic travel category or detail',()=>{
 let {room:r,one}=setup();r=action(r,'crow-role',{hero:one,task:'scoutShelter',stat:'mind'});r=action(r,'crow-roles-all');
 r=travel(r);r=action(r,'crow-camp-request');
 const plan=campPreview(r,proc(r)).plan;assert.ok(plan.some(p=>p.key==='shelter'));assert.ok(!plan.some(p=>p.key.startsWith('shelter:')));
 let calls=0;
 const n=action(r,'crow-confirm-camp',{requestId:uuid()},true,[],()=>{calls++;return 0});
 assert.ok(n);assert.equal(calls,1);const p=proc(n),check=p.checks[p.rest.eventIndex];
 assert.equal(p.rest.elapsed,0);assert.equal(check.kind,'shelter');assert.equal(check.typeRoll,undefined);assert.equal(check.category,undefined);assert.equal(check.suggestion.actors,undefined);assert.match(check.suggestion.ru,/мастер определяет/);
 assert.equal(history(n).length-history(r).length,2,'only rest start and one inhabitant roll added');
});
test('guest receipt is only own completed members, persists through reload and ignores legacy receipts without members',()=>{
 let {room:r,one,two,hench,ration2}=setup();
 r.inventory.entries=r.inventory.entries.map(x=>x.id===ration2?{...x,quantity:0}:x);
 r=action(r,'crow-camp-request');
 r=action(r,'crow-camp-set',{field:'miasma',value:false});
 r=action(r,'crow-camp-plan',{key:'all',enabled:false});
 r=action(r,'crow-confirm-camp',{requestId:uuid()});
 assert.ok(r);assert.ok(validDayProcedure(proc(r)));
 const saved=JSON.parse(JSON.stringify(r.expedition));
 r={...r,expedition:readExpedition(saved,r.heroCards)};
 assert.ok(r.expedition);
 const guest0=expeditionView(r,[r.heroCards[0]]),guest1=expeditionView(r,[r.heroCards[1]]);
 assert.deepEqual(guest0.procedureRestLast,{serial:proc(r).last.serial,elapsed:360,own:[{id:one,name:'Мира',recovered:true,rations:1,meal:{stock:2,fresh:0,provided:0,hearty:0,healed:0},recoveryWounds:3,recoveryBreakdown:{ordinary:1,hunger:1,exhaustion:1}}]});
 assert.deepEqual(guest1.procedureRestLast,{serial:proc(r).last.serial,elapsed:360,own:[{id:two,name:'Род',recovered:false,reason:'food',rations:0,meal:{stock:0,fresh:0,provided:0,hearty:0,healed:0},recoveryWounds:0,recoveryBreakdown:{ordinary:0,hunger:0,exhaustion:0}}]});
 assert.ok(!JSON.stringify(guest0.procedureRestLast).includes(two)&&!JSON.stringify(guest0.procedureRestLast).includes(hench));
 assert.equal(expeditionView(r,[]).procedureRestLast,undefined);
 const converted={...r.heroCards[0],crow:{...r.heroCards[0].crow,miasmaPermanent:1}};
 assert.equal(expeditionView(r,[converted]).procedureRestLast,undefined);
 const bad=structuredClone(saved.procedure);bad.last.recovered.push(two);
 assert.equal(validDayProcedure(bad),false);
 const legacy=structuredClone(saved);delete legacy.procedure.last.members;delete legacy.procedure.last.recovered;
 const old={...r,expedition:readExpedition(legacy,r.heroCards)};
 assert.ok(old.expedition);assert.equal(expeditionView(old,[r.heroCards[0]]).procedureRestLast,undefined);
});

test('Good Night’s Rest supplies one temporary Effort even in Miasma; it is separately spent and cannot be forged, replayed or increase the permanent cap',()=>{
 let {room:r,one,two}=setup();
 r=action(r,'crow-camp-request');r=action(r,'crow-camp-set',{field:'miasma',value:true});
 r=action(r,'crow-camp-set',{field:'activities',hero:one,value:'goodSleep'},false,[r.heroCards[0]]);
 assert.equal(action(r,'crow-camp-set',{field:'activities',hero:two,value:'goodSleep'},false,[r.heroCards[0]]),null);
 r=action(r,'crow-camp-plan',{key:'all',enabled:false});r=action(r,'crow-camp-plan',{key:'miasma:'+one,enabled:true});
 let draws=0;const done=action(r,'crow-confirm-camp',{requestId:uuid()},true,[],()=>{draws++;return .65});assert.ok(done);assert.equal(draws,2);
 const a=done.heroCards[0];assert.equal(a.crow.effort,0);assert.equal(a.crow.maxEffort,2);assert.equal(a.crow.restEffort,1);
 assert.equal(done.heroCards[1].crow.restEffort,undefined);assert.equal(readStoredHeroCards(JSON.parse(JSON.stringify(done.heroCards)))[0].crow.restEffort,1);
 assert.equal(proc(done).last.activities[0].applied,true);assert.equal(expeditionView(done,[a]).procedureRestLast.own[0].activity.amount,1);
 assert.equal(expeditionView(done,[done.heroCards[1]]).procedureRestLast.own[0].activity,undefined);
 const spend={id:one,cardRevision:a.revision,requestId:uuid(),crowChange:{positions:{},values:{'crow.restEffort':0}}};
 const after=changeCrowSheet(done.heroCards,spend,'player-one',()=>true);assert.ok(after);assert.equal(after[0].crow.restEffort,0);assert.equal(after[0].crow.effort,0);
 assert.equal(changeCrowSheet(after,spend,'player-one',()=>true),after);assert.equal(changeCrowSheet(after,{...spend,requestId:uuid(),cardRevision:after[0].revision,crowChange:{positions:{},values:{'crow.restEffort':1}}},'player-one',()=>true),null);
 const next=action(done,'crow-camp-request');assert.equal(campPreview(next,proc(next)).cooldownUnknown,true);assert.equal(campPreview(next,proc(next)).canConfirmWithTimeAttestation,true);
 assert.equal(action(next,'crow-confirm-camp',{requestId:uuid()}),null);
 let n=action(next,'crow-camp-set',{field:'miasma',value:false});n=action(n,'crow-camp-plan',{key:'all',enabled:false});
 n=action(n,'crow-confirm-camp',{requestId:uuid(),afterThreeDT:true});assert.ok(n);
 assert.equal(n.heroCards[0].crow.restEffort,undefined);assert.equal(n.heroCards[0].crow.maxEffort,2);assert.equal(n.heroCards[0].crow.effort,2);
});

test('Tend Wounds and Repair Armor apply only to selected eligible members and carried instances on completion',()=>{
 let {room:r,one,two}=setup();const armor=uuid(),shield=uuid();
 r.heroCards[1].crow={...r.heroCards[1].crow,wound1:1,wound2:1,slotEntry2:armor,slotEntry4:shield};
 r.inventory.entries.push({id:armor,holder:two,name:'Light armor',quantity:1,gear:{width:2,stack:1,itemId:'crow-pt3-item-light-armor',catalogue:'Light armor',defenseRemaining:1}},
 {id:shield,holder:two,name:'Shield',quantity:1,gear:{width:1,stack:1,itemId:'crow-pt3-item-shield',catalogue:'Shield',defenseRemaining:2}});
 r=action(r,'crow-camp-request');r=action(r,'crow-camp-set',{field:'miasma',value:false});
 assert.equal(campPreview(r,proc(r)).canConfirm,true,'default rest requires no acknowledgment per hero');
 r=action(r,'crow-camp-set',{field:'activities',hero:one,value:'tend'},false,[r.heroCards[0]]);
 assert.equal(campPreview(r,proc(r)).canConfirm,false,'ordinary confirmation cannot silently discard a feasible chosen tending activity');
 assert.equal(expeditionView(r,[r.heroCards[0]]).procedureRest.own[0].activityPending,true);
 assert.equal(expeditionView(r,[r.heroCards[1]]).procedureRest.own[0].activityPending,undefined,'no foreign pending activity leaks into guest projection');
 assert.equal(action(r,'crow-confirm-camp',{requestId:uuid()}),null);
 assert.equal(action(r,'crow-camp-set',{field:'activityTarget',hero:one,value:one}),null);
 r=action(r,'crow-camp-set',{field:'activityTarget',hero:one,value:two},false,[r.heroCards[0]]);
 r=action(r,'crow-camp-set',{field:'activities',hero:two,value:'repair'},false,[r.heroCards[1]]);
 const beforePending=JSON.stringify(r);let rolled=0;
 assert.equal(campPreview(r,proc(r)).canConfirm,false,'ordinary confirmation cannot silently discard chosen repair');
 assert.equal(expeditionView(r,[r.heroCards[1]]).procedureRest.own[0].activityPending,true);
 assert.equal(action(r,'crow-confirm-camp',{requestId:uuid(),afterThreeDT:true},true,[],()=>{rolled++;return .99}),null);
 assert.equal(rolled,0);assert.equal(JSON.stringify(r),beforePending,'no inventory or state mutation before target');
 // The Ref can deliberately clear a nonresponsive player's chosen activity;
 // it is the explicit draft change, not the normal confirm button, that skips it.
 const cleared=action(r,'crow-camp-set',{field:'activities',hero:two,value:'none'});
 assert.equal(campPreview(cleared,proc(cleared)).canConfirm,true);
 assert.equal(action(r,'crow-camp-set',{field:'activityTarget',hero:two,value:armor},false,[r.heroCards[0]]),null);
 r=action(r,'crow-camp-set',{field:'activityTarget',hero:two,value:armor},false,[r.heroCards[1]]);
 assert.equal(campPreview(r,proc(r)).canConfirm,true);assert.equal(expeditionView(r,[r.heroCards[1]]).procedureRest.own[0].activityPending,undefined);
 assert.equal(expeditionView(r,[r.heroCards[0]]).procedureRest.own[0].repairChoices,undefined);
 assert.deepEqual(expeditionView(r,[r.heroCards[1]]).procedureRest.own[0].repairChoices.map(x=>x.id),[armor,shield]);
 assert.equal(r.inventory.entries.find(x=>x.id===armor).gear.defenseRemaining,1);
 assert.equal(r.heroCards[1].crow.wound2,1);
 r=action(r,'crow-camp-plan',{key:'all',enabled:false});
 const done=action(r,'crow-confirm-camp',{requestId:uuid()});assert.ok(done);
 assert.equal(done.heroCards[1].crow.wound1,0);assert.equal(done.heroCards[1].crow.wound2,0);
 assert.equal(done.inventory.entries.find(x=>x.id===armor).gear.defenseRemaining,5);
 assert.equal(done.inventory.entries.find(x=>x.id===shield).gear.defenseRemaining,2);
 assert.deepEqual(proc(done).last.activities.map(x=>[x.activity,x.applied,x.amount]),[['tend',true,1],['repair',true,4]]);
 assert.ok(validDayProcedure(proc(done)));assert.ok(readStoredInventory(JSON.parse(JSON.stringify(done.inventory)),done.heroCards));
});

test('Seclude Camp consumes one activity, lowers EN only once and can benefit an interrupted rest; no finish rewards on interruption',()=>{
 let {room:r,one,two}=setup();
 r=action(r,'crow-camp-request');r=action(r,'crow-camp-set',{field:'miasma',value:false});
 r=action(r,'crow-camp-set',{field:'activities',hero:one,value:'seclude'},false,[r.heroCards[0]]);
 assert.equal(action(r,'crow-camp-set',{field:'activities',hero:two,value:'seclude'},false,[r.heroCards[1]]),null);
 r=action(r,'crow-camp-set',{field:'activities',hero:two,value:'goodSleep'},false,[r.heroCards[1]]);
 r=action(r,'crow-camp-set',{field:'conceal',value:true}); // Explicit GM-established concealment does not stack.
 assert.equal(procedureEffects(proc(r),2).campEN,3);
 r=action(r,'crow-camp-plan',{key:'all',enabled:false});r=action(r,'crow-camp-plan',{key:'camp:0',enabled:true});
 const paused=action(r,'crow-confirm-camp',{requestId:uuid()},true,[],()=>0);assert.ok(paused);assert.equal(proc(paused).checks.at(-1).en,3);
 assert.equal(paused.heroCards[1].crow.restEffort,undefined);const interrupted=action(paused,'crow-interrupt');assert.ok(interrupted);
 assert.equal(interrupted.heroCards[1].crow.restEffort,undefined);assert.equal(interrupted.heroCards[1].crow.stamina,3);
});

test('Date-only and disabled clocks never invent elapsed hours; explicit rest attestation is one confirmation, later reliable dates unlock normally',()=>{
 for(const clock of [true,false]){
  let {room:r}=setup();r.expedition.clock=clock;r.calendar={mode:'date',date:{year:100,month:12,day:30}};
  r=action(r,'crow-camp-request');r=action(r,'crow-camp-set',{field:'miasma',value:false});r=action(r,'crow-camp-plan',{key:'all',enabled:false});r=action(r,'crow-camp-set',{field:'advanceDate',value:false});
  const done=action(r,'crow-confirm-camp',{requestId:uuid()});assert.ok(done);assert.deepEqual(done.calendar,r.calendar);
  let draft=action(done,'crow-camp-request');assert.equal(campPreview(draft).cooldownUnknown,true);assert.equal(campPreview(draft).canConfirm,false);
  assert.equal(action(draft,'crow-confirm-camp',{requestId:uuid()}),null);
  const switched={...draft,expedition:{...draft.expedition,clock:true},calendar:{mode:'date-time',date:{year:100,month:12,day:30},time:'20:00'}};assert.equal(campPreview(switched).cooldownUnknown,true,'a newly enabled clock cannot supply a missing last-rest timestamp');
  draft=action(draft,'crow-camp-plan',{key:'all',enabled:false});draft=action(draft,'crow-camp-set',{field:'advanceDate',value:false});
  const next=action(draft,'crow-confirm-camp',{requestId:uuid(),afterThreeDT:true});assert.ok(next);assert.deepEqual(next.calendar,r.calendar);
  if(clock){const late={...draft,calendar:{mode:'date',date:{year:101,month:1,day:1}}};assert.equal(campPreview(late).cooldownUnknown,false);assert.equal(campPreview(late).canConfirm,true);}
 }
});

test('R6 deferred wages stay outstanding and external settlement never debits stock',()=>{
 let {room:r,one,two,hench,money}=setup();
 r=action(r,'crow-camp-request');
 r=action(r,'crow-camp-set',{field:'miasma',value:false});
 r=action(r,'crow-camp-plan',{key:'all',enabled:false});
 r=action(r,'crow-confirm-camp',{requestId:uuid()});
 assert.ok(r);const due=proc(r).last.wagePending[0].amount;
 assert.equal(action(r,'crow-wages-pay',{hero:hench,payer:'defer'},false,[r.heroCards[0]]),null);
 const deferred=action(r,'crow-wages-pay',{hero:hench,payer:'defer'});
 assert.ok(deferred);assert.equal(qty(deferred,money),50);assert.equal(proc(deferred).last.unpaid,1);
 assert.equal(proc(deferred).last.wagePending[0].deferred,true);
 assert.equal(action(deferred,'crow-wages-pay',{hero:hench,payer:'defer'}),deferred);
 assert.ok(validDayProcedure(proc(deferred)));assert.ok(readExpedition(JSON.parse(JSON.stringify(deferred.expedition)),deferred.heroCards));
 // Existing outstanding-wage accumulation still holds; no new rule or debit.
 r=action(deferred,'crow-camp-request');
 r=action(r,'crow-camp-set',{field:'miasma',value:false});
 r=action(r,'crow-camp-plan',{key:'all',enabled:false});
 r=action(r,'crow-camp-set',{field:'afterThreeDT',value:true});
 r=action(r,'crow-confirm-camp',{requestId:uuid(),afterThreeDT:true});
 assert.ok(r);assert.equal(proc(r).last.wagePending[0].amount,due*2);
 assert.equal(proc(r).last.wagePending[0].deferred,true);
 const settled=action(r,'crow-wages-pay',{hero:hench,payer:'external'});
 assert.ok(settled);assert.equal(qty(settled,money),50);assert.equal(proc(settled).last.gold,0);
 assert.equal(proc(settled).last.unpaid,0);assert.equal(proc(settled).last.wagePending.length,0);
 assert.equal(proc(settled).last.wages[0].payment,'external');
 assert.equal(action(settled,'crow-wages-pay',{hero:hench,payer:one}),null);
 assert.ok(validDayProcedure(proc(settled)));assert.ok(readExpedition(JSON.parse(JSON.stringify(settled.expedition)),settled.heroCards));
});

for(const loose of [false,true])test('entered lodging requires current visit and owner; inn payment includes ordinary meal and home/guild remain optional'+(loose?' [loose coins]':''),()=>{
 let {room:r,one,two,hench,money,ration,ration2}=setup();
 if(loose){const moneyRow=r.inventory.entries.find(row=>row.id===money);const purseId=moneyRow.containedIn;r.inventory.entries=r.inventory.entries.filter(row=>row.id!==purseId).map(row=>row.id===money?{id:money,holder:one,name:'Gold coins',quantity:50,gear:looseGoldGear()}:row);const crow=r.heroCards[0].crow;for(const k of Object.keys(crow))if(crow[k]===purseId)crow[k]=money;}
 const locator='poi:1:0,0',noteId=uuid(),visitId=uuid();
 const point={q:0,r:0,noteId,discovery:'passage',visibilityKey:'poi:'+locator+':village',authorFields:{name:'Home'}};
 r.pois.set('0,0',[point]);r.authorSave={map:{crowsSettlements:{starterGranted:false,byPoi:{[locator]:{home:false,prosperity:0,buildings:[{type:'inn',level:1},{type:'crowsGuild',level:1}]}}}}};
 r.heroCards[0].crow.villageId=noteId;
 r=action(r,'crow-camp-request');
 assert.deepEqual(campPreview(r,proc(r)).heroRows[0].lodgings,[]);
 assert.equal(action(r,'crow-camp-set',{field:'lodging',hero:one,value:'inn',visitId},false,[r.heroCards[0]]),null);
 r={...r,villageVisit:{id:visitId,noteId,locator,position:{q:0,r:0}}};
 r=action(r,'crow-camp-set',{field:'outdoors',value:false});r=action(r,'crow-camp-set',{field:'miasma',value:false});
 assert.deepEqual(campPreview(r,proc(r)).heroRows[0].lodgings,['inn','home','guild']);
 assert.deepEqual(campPreview(r,proc(r)).heroRows[1].lodgings,['inn','guild']);
 assert.deepEqual(campPreview(r,proc(r)).heroRows[2].lodgings,['inn']);
 assert.equal(action(r,'crow-camp-set',{field:'lodging',hero:two,value:'inn',visitId},false,[r.heroCards[0]]),null);
 assert.equal(action(r,'crow-camp-set',{field:'lodging',hero:one,value:'inn',visitId:uuid()},false,[r.heroCards[0]]),null);
 r=action(r,'crow-camp-set',{field:'lodging',hero:one,value:'inn',visitId},false,[r.heroCards[0]]);
 assert.ok(r);assert.equal(qty(r,money),50);assert.equal(campPreview(r,proc(r)).heroRows[0].lodgingGold,5);
 r=action(r,'crow-camp-set',{field:'foodDefault',value:'equivalent'});
 r=action(r,'crow-camp-set',{field:'food',hero:two,value:'stock'});
 assert.equal(campPreview(r,proc(r)).heroRows[1].choice,'stock');
 assert.equal(campPreview(r,proc(r)).heroRows[2].choice,'equivalent');
 assert.equal(campPreview({...r,villageVisit:undefined},proc(r)).canConfirm,false);
 const done=action(r,'crow-confirm-camp',{requestId:uuid()});
 assert.ok(done);assert.equal(qty(done,money),45);assert.equal(qty(done,ration),4);assert.equal(qty(done,ration2),3);assert.equal(proc(done).last.gold,5);
});
test('inn includes one meal, not extra Ravenous ration; interrupted stay retains paid receipt and consumes neither again',()=>{
 let {room:r,one,money,ration}=setup();
 const locator='poi:1:0,0',noteId=uuid(),visitId=uuid();
 r.pois.set('0,0',[{q:0,r:0,noteId,discovery:'passage',visibilityKey:'poi:'+locator+':village'}]);
 r.authorSave={map:{crowsSettlements:{byPoi:{[locator]:{prosperity:0,buildings:[{type:'inn',level:1}]}}}}};
 r.villageVisit={id:visitId,noteId,locator,position:{q:0,r:0}};
 r.heroCards[0].crow.miasmaMask=2;r.heroCards[0].crow.cruelty=1;
 r=action(r,'crow-role',{hero:one,task:'scoutShelter',stat:'mind'});r=action(r,'crow-roles-all');r=travel(r);r=action(r,'crow-camp-request');
 r=action(r,'crow-camp-set',{field:'outdoors',value:false});r=action(r,'crow-camp-set',{field:'miasma',value:true});
 r=action(r,'crow-camp-set',{field:'lodging',hero:one,value:'inn',visitId},false,[r.heroCards[0]]);
 const preview=campPreview(r,proc(r));assert.equal(preview.heroRows[0].need,2);assert.equal(preview.heroRows[0].used[0].quantity,1);
 let n=action(r,'crow-confirm-camp',{requestId:uuid()},true,[],()=>0);
 assert.ok(n);assert.equal(proc(n).rest.phase,'event');assert.equal(qty(n,money),45);assert.equal(qty(n,ration),3);
 n=action(n,'crow-interrupt');assert.ok(n);assert.ok(validDayProcedure(proc(n)));assert.ok(readExpedition(JSON.parse(JSON.stringify(n.expedition)),n.heroCards));
 n=action(n,'crow-camp-request');n=action(n,'crow-camp-plan',{key:'all',enabled:false});
 assert.equal(campPreview(n,proc(n)).heroRows[0].lodgingGold,0);
 n=action(n,'crow-confirm-camp',{requestId:uuid()});assert.ok(n);
 assert.equal(qty(n,money),45);assert.equal(qty(n,ration),3);assert.equal(proc(n).last.gold,5);
});

test('watch is independent of rest activity, including no activity and legacy watch, while good sleep clears it',()=>{
 let {room:r,one,two}=setup();
 r=action(r,'crow-camp-request');
 const own=()=>[r.heroCards.find(c=>c.id===one)];
 const set=(field,value)=>{r=action(r,'crow-camp-set',{field,hero:one,value},false,own());assert.ok(r);};
 const row=()=>campPreview(r,proc(r)).heroRows.find(h=>h.id===one);
 set('watchHours',2);assert.equal(row().activity,'none');assert.equal(row().watchHours,2);
 set('activities','manual');assert.equal(row().watchHours,2);assert.equal(row().activity,'manual');assert.equal(row().sleep,4);
 set('watchHours',3);assert.equal(row().activity,'manual');assert.equal(row().sleep,3);
 set('activities','none');assert.equal(row().watchHours,3);assert.equal(row().sleep,3);
 set('watchHours',0);assert.equal(row().watchHours,0);
 set('watchHours',2);set('activities','goodSleep');assert.equal(row().watchHours,0);assert.equal(proc(r).camp.watchHours[one],undefined);
 assert.equal(action(r,'crow-camp-set',{field:'watchHours',hero:one,value:2},false,own()),null);
 assert.equal(action(r,'crow-camp-set',{field:'watchHours',hero:two,value:2},false,own()),null);
 set('activities','watch');assert.equal(row().watchHours,2);
 // A saved old-format draft may contain watch without explicit duration.
 const previous=proc(r);delete previous.camp.watchHours[one];
 r={...r,expedition:{...r.expedition,procedure:previous}};
 set('activities','repair');assert.equal(row().watchHours,2);
});

test('Selected activity with no feasible target or no recovery does not strand a rest',()=>{
 let {room:r,one,two,ration2}=setup();
 r=action(r,'crow-camp-request');r=action(r,'crow-camp-set',{field:'miasma',value:false});
 r=action(r,'crow-camp-set',{field:'activities',hero:two,value:'repair'},false,[r.heroCards[1]]);
 assert.equal(campPreview(r,proc(r)).canConfirm,true,'no damaged armor means there is no target to wait for');
 const armor=uuid();r.heroCards[1].crow={...r.heroCards[1].crow,slotEntry2:armor};
 r.inventory.entries.push({id:armor,holder:two,name:'Light armor',quantity:1,gear:{width:2,stack:1,itemId:'crow-pt3-item-light-armor',catalogue:'Light armor',defenseRemaining:1}});
 assert.equal(campPreview(r,proc(r)).canConfirm,false);
 r.inventory.entries=r.inventory.entries.map(x=>x.id===ration2?{...x,quantity:0}:x);
 assert.equal(campPreview(r,proc(r)).canConfirm,true,'hungry member cannot repair; other eligible members still rest');
 assert.equal(expeditionView(r,[r.heroCards[1]]).procedureRest.own[0].activityPending,undefined);
 r=action(r,'crow-camp-set',{field:'activities',hero:one,value:'tend'},false,[r.heroCards[0]]);
 assert.equal(campPreview(r,proc(r)).canConfirm,true,'no eligible second resting person with wounds means no target to wait for');
});

test('Pending tending never traps camp behind a reservation held by an ineligible tender',()=>{
 let {room:r,one,two,hench}=setup();
 const ration=uuid();const recipient=r.heroCards[2];delete recipient.crow.hirelingProfile;
 recipient.crow={...recipient.crow,slotEntry1:ration,wound1:1,wound2:1};
 r.inventory.entries.push({id:ration,holder:hench,name:'Ration',quantity:2,gear:{width:1,stack:6,itemId:'crow-pt3-item-ration',catalogue:'Ration'}});
 // The first tender is not another possible recipient.
 r.heroCards[0].crow={...r.heroCards[0].crow,wound1:0,wound2:0,wound3:0};
 r=action(r,'crow-camp-request');r=action(r,'crow-camp-set',{field:'miasma',value:false});
 r=action(r,'crow-camp-set',{field:'activities',hero:one,value:'tend'},false,[r.heroCards[0]]);
 r=action(r,'crow-camp-set',{field:'activityTarget',hero:one,value:hench},false,[r.heroCards[0]]);
 r=action(r,'crow-camp-set',{field:'food',hero:one,value:'none'});
 r=action(r,'crow-camp-set',{field:'activities',hero:two,value:'tend'},false,[r.heroCards[1]]);
 assert.equal(action(r,'crow-camp-set',{field:'activityTarget',hero:two,value:hench},false,[r.heroCards[1]]),null,'existing explicit reservation cannot be stolen');
 assert.equal(campPreview(r,proc(r)).canConfirm,true,'no selectable wounded ally remains, so no mandatory target');
 assert.equal(expeditionView(r,[r.heroCards[1]]).procedureRest.own[0].activityPending,undefined);
 assert.equal(proc(r).camp.activityTarget[one],hench,'first owner selection survives, not silently revoked');
 // The first owner or master can explicitly clear the reservation. Now it is
 // feasible for the second member and ordinary confirmation waits for them.
 r=action(r,'crow-camp-set',{field:'activities',hero:one,value:'none'});
 assert.equal(campPreview(r,proc(r)).canConfirm,false);
 assert.equal(expeditionView(r,[r.heroCards[1]]).procedureRest.own[0].activityPending,true);
 r=action(r,'crow-camp-set',{field:'activityTarget',hero:two,value:hench},false,[r.heroCards[1]]);
 assert.equal(campPreview(r,proc(r)).canConfirm,true);
 r=action(r,'crow-camp-plan',{key:'all',enabled:false});
 const done=action(r,'crow-confirm-camp',{requestId:uuid()});assert.ok(done);
 assert.equal(done.heroCards[2].crow.wound1,0);assert.equal(done.heroCards[2].crow.wound2,0);
 assert.equal(proc(done).last.activities.filter(h=>h.activity==='tend'&&h.applied).length,1);
 assert.ok(validDayProcedure(proc(done)));
});
