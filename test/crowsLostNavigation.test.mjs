import test from 'node:test';
import assert from 'node:assert/strict';
import {regionFixture} from './helpers/region-fixture.mjs';
import {candidateRoom,nextRoom,roomView,serialiseRoom,restoreRoom,guestTravelReplay} from '../scripts/vtt-preview/room-model.mjs';
import {changeCrowDay} from '../scripts/vtt-preview/crow-day-procedure.mjs';
import {navigationFor,validCrowNavigation,currentNavigationPlan} from '../scripts/vtt-preview/crow-navigation.mjs';
import {expeditionView,emptyExpedition,readExpedition} from '../scripts/vtt-preview/expedition.mjs';
import {emptyProcedure} from '../src/crowsProcedure.ts';
import {lostDirection,navigationPath,navigationChoices,validNavigationDraft,privateRouteBasis} from '../src/crowsNavigation.ts';
import {dawn} from '../src/crowsDay.ts';
import {rollHistoryPage} from '../scripts/vtt-preview/roll-history.mjs';
const icons=new Set();
function fixture(){
 const map=regionFixture();map.ui.crowsEnabled=true;map.map.roads=[];map.map.rivers=[];map.map.crossings=[];map.map.terrainByHexKey={};
 map.map.regions[0].biomeId='open_plains';map.map.regions[0].heightLevel=1;map.map.regions[0].pointsOfInterest=[];map.map.regions[0].pointOfInterestKinds={};map.map.regions[0].suppressCentralPoi=true;
 map.map.regions[0].hexes=[];for(let q=-4;q<=4;q++)for(let r=-4;r<=4;r++)if(Math.abs(q+r)<=4)map.map.regions[0].hexes.push({q,r});
 map.map.regions[0].centerHex=map.map.regions[0].anchorHex={q:0,r:0};
 map.map.regions[1].hexes=[{q:6,r:0}];map.map.regions[1].centerHex=map.map.regions[1].anchorHex={q:6,r:0};map.map.regions[1].pointsOfInterest=[];map.map.regions[1].pointOfInterestKinds={};map.map.regions[1].suppressCentralPoi=true;
 let room=candidateRoom({save:map,position:{q:0,r:0},routes:[],marks:[],connectedOverview:true,pois:[]},icons);
 const hero=crypto.randomUUID(),other=crypto.randomUUID(),base={version:1,edition:'PT3',stamina:7,maxStamina:7,effort:1,maxEffort:2,speed:5,mind:0,agility:0,strength:1,level:1,xp:0,restedXP:0};
 const heroCards=[{id:hero,name:'Ada',revision:0,description:'',crow:{...base}},{id:other,name:'Bram',revision:0,description:'',crow:{...base}}];
 room={...room,masterKey:'m'.repeat(32),playerPath:'/play/'+'p'.repeat(22),mapDigest:'0'.repeat(64),heroCards,expedition:{...emptyExpedition(),day:{...dawn},profiles:heroCards.map(({id})=>({id,away:false,pace:5,load:0,limit:10,color:'#ff947b'})),assets:[],stores:[],procedure:emptyProcedure()}};
 return {room,hero,other};
}
const op=(r,op,extra={},master=true,controlled=[],random=()=>.9)=>changeCrowDay(r,{op,revision:r.state.revision,serial:r.expedition.procedure.serial,...extra},master,controlled,{random});
const act=(r,kind,extra={},master=true,random=()=>.9)=>nextRoom(r,{kind,revision:r.state.revision,...extra},master,{random,sharedHeroControl:true});
const save=r=>restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),icons);
const exactGuest=(a,b)=>{for(let i=0;i<2;i++){assert.deepEqual(expeditionView(a,[a.heroCards[i]]),expeditionView(b,[b.heroCards[i]]));assert.deepEqual(roomView(a,false),roomView(b,false))}};
const newDay=r=>({...r,expedition:{...r.expedition,day:{...dawn},procedure:emptyProcedure(r.expedition.procedure.serial+1)}});
const lost=(r)=>({...r,expedition:{...r.expedition,navigation:{lost:true,sinceSerial:1}}});
function recoveryMorning(tier){
 let {room:r,hero}=fixture();r=newDay(lost(r));r=op(r,'crow-role',{hero,task:'normalRoute'});
 r=op(r,'crow-roles-all',{},true,[],()=>tier===1?0:tier===2?.55:.9);
 return r;
}
test('real failure remains after complete ordinary rest, master restore, and next day',()=>{
 let {room:r,hero}=fixture();r=op(r,'crow-role',{hero,task:'shortcut',stat:'mind'});
 r=op(r,'crow-role-roll',{hero},true,[],()=>0);assert.ok(navigationFor(r).lost);
 for(let i=0;i<2;i++)r=op(r,'crow-check',{kindOf:'travel',skip:true});
 r=op(r,'crow-camp-request');r=op(r,'crow-camp-set',{field:'miasma',value:false});r=op(r,'crow-camp-set',{field:'foodDefault',value:'equivalent'});r=op(r,'crow-camp-plan',{key:'all',enabled:false});
 r=op(r,'crow-confirm-camp',{requestId:crypto.randomUUID()});assert.ok(r);assert.equal(r.expedition.procedure.serial,2);assert.ok(navigationFor(r).lost);
 r=save(r);assert.equal(navigationFor(r).lost,true);assert.equal(expeditionView(r).navigation.lost,true);
 assert.equal(expeditionView(r,[r.heroCards[0]]).navigation,undefined);
 assert.ok(readExpedition(r.expedition,r.heroCards));
});
test('legacy current failure preserved on a day boundary, not inferred from arbitrary previous role history',async()=>{
 const {room:r,hero}=fixture();r.expedition.procedure.roles=[{hero,task:'shortcut',stat:'mind',targets:[],targetText:'',modifier:0,edge:0,tier:1,faces:[1,1],total:2}];
 assert.equal(navigationFor(r).lost,true);
 let next=await act(r,'expedition',{op:'rest'});assert.ok(next);assert.equal(navigationFor(next).lost,true);
 assert.equal(next.expedition.procedure.serial,2);
});
test('matching guest mornings: no anchor vs Lost have identical public controls, payload and planned Guide math',()=>{
 let {room:r,hero,other}=fixture();r=newDay(r);
 let a=save(r),b=save(lost(r));exactGuest(a,b);
 for(let i=0;i<2;i++){
  a=op(a,'crow-role',{hero:i===0?hero:other,task:i===0?'normalRoute':'scoutDanger'},false,[a.heroCards[i]]);
  b=op(b,'crow-role',{hero:i===0?hero:other,task:i===0?'normalRoute':'scoutDanger'},false,[b.heroCards[i]]);
  exactGuest(a,b);
 }
 assert.equal(expeditionView(a).roleGuide,1);assert.equal(expeditionView(b).roleGuide,0);
 a=op(a,'crow-roles-all',{},true,[],()=>0);b=op(b,'crow-roles-all',{},true,[],()=>0);
 exactGuest(a,b);assert.equal(expeditionView(b,[b.heroCards[0]]).roleGuide,1);assert.equal(expeditionView(b).roleGuide,0);
 assert.equal(b.expedition.navigation.recovery.tier,1);
 assert.equal(rollHistoryPage(b.rollHistory,null,false).rows.length,0);
});
test('risky guide numerical outcome is secret for both failure and success; only known plan is projected',()=>{
 let {room:r,hero}=fixture();r=op(r,'crow-role',{hero,task:'shortcut',stat:'mind'});
 const a=op(r,'crow-role-roll',{hero},true,[],()=>0),b=op(r,'crow-role-roll',{hero},true,[],()=>.9);
 assert.equal(navigationFor(a).lost,true);assert.equal(navigationFor(b),undefined);
 exactGuest(a,b);
 assert.equal(expeditionView(a).roleGuide,0);assert.equal(expeditionView(b).roleGuide,2);
});
test('private Mind recovery tiers: I stays lost, II requires actual journey end, III recovers at start',()=>{
 const one=recoveryMorning(1);assert.equal(navigationFor(one).lost,true);assert.equal(navigationFor(one).recovery.tier,1);
 const two=recoveryMorning(2);assert.equal(navigationFor(two).lost,true);assert.equal(navigationFor(two).recovery.tier,2);
 assert.equal(op(two,'crow-navigation-end'),null);
 const travelled={...two,expedition:{...two.expedition,day:{...dawn,spent:1}}};
 assert.equal(op(travelled,'crow-navigation-end'),null,'there is no early recovery shortcut');assert.equal(navigationFor(travelled).lost,true);
 const three=recoveryMorning(3);assert.equal(navigationFor(three).lost,false);assert.equal(navigationFor(three).reason,'start');assert.equal(expeditionView(three).roleGuide,0);
 assert.equal(expeditionView(three,[three.heroCards[0]]).roleGuide,1);
 const corrected=op(three,'crow-navigation-override',{tier:1});assert.equal(navigationFor(corrected).lost,true);
 assert.equal(op(corrected,'crow-navigation-override',{tier:3},false,[corrected.heroCards[0]]),null);
});
test('explicit in-fiction recovery is GM-only; ordinary observation does not equal Lost or auto-clear',()=>{
 const {room:r}=fixture();const b=lost(r);for(const reason of ['map','landmark','npc','gm']){
  assert.equal(op(b,'crow-navigation-recover',{reason},false,[b.heroCards[0]]),null);
  const a=op(b,'crow-navigation-recover',{reason});assert.equal(navigationFor(a).lost,false);assert.equal(navigationFor(a).reason,reason);
 }
 assert.equal(op(b,'crow-navigation-recover',{reason:'no anchor'}),null);
});
test('d6 plan uses world-space clockwise direction per step, private across reload and explicit confirm; no reroll',async()=>{
 assert.deepEqual(Array.from({length:6},(_,i)=>lostDirection(i+1)),[2,1,0,5,4,3]);
 let {room:r}=fixture();r=lost(r);r=await act(r,'propose-route',{route:[0,0]},false);
 let used=0;const sequence=[.01,.2]; // d6 1 then 2, actual NW then NE
 // Existing encounters must not steal direction rolls.
 r=op(r,'crow-check',{kindOf:'travel',skip:true});r=op(r,'crow-check',{kindOf:'travel',skip:true});
 const request={op:'crow-navigation-plan',serial:1,routeBasis:r.routeInputRevision,revision:r.state.revision};
 assert.equal(await act(r,'expedition',request,false,()=>{used++;return 0}),null);assert.equal(used,0);
 const staged=await act(r,'expedition',request,true,()=>{used++;return sequence[used-1]??.9});
 assert.ok(staged);assert.equal(used,2);assert.deepEqual(currentNavigationPlan(staged).route,[2,1]);assert.deepEqual(staged.state.proposedRoute,[0,0]);assert.deepEqual(staged.state.position,{q:0,r:0});
 assert.deepEqual(roomView(staged,false).proposedRoute,[0,0]);assert.equal(expeditionView(staged,[staged.heroCards[0]]).navigation,undefined);
 assert.equal(rollHistoryPage(staged.rollHistory,null,false).rows.length,0);
 const restored=save(staged);assert.deepEqual(currentNavigationPlan(restored).faces,[1,2]);
 assert.equal(await act(restored,'expedition',{...request,revision:restored.state.revision},true,()=>{used++;return 0}),restored);assert.equal(used,2);
 const moved=await act(restored,'confirm',{routeBasis:restored.routeInputRevision,crowLostMode:'rolled'},true,()=>{used++;return 0});
 assert.ok(moved);assert.deepEqual(moved.state.position,{q:1,r:-2});assert.equal(moved.expedition.day.spent,2);
 assert.equal(moved.expedition.navigation.plan,undefined);assert.equal(used,2);assert.equal(navigationFor(moved).lost,true);
 assert.deepEqual(moved.routeJournal.active.turns[0].steps.map(s=>s.direction),[2,1]);
 assert.equal(guestTravelReplay(moved,String(staged.state.revision)),null);
});
test('frontier invalid rolled paths are atomically refused, Ref can stop/override privately',async()=>{
 let {room:r}=fixture();r=lost(r);r=await act(r,'relocate-party',{position:{q:-4,r:0}});r=await act(r,'propose-route',{route:[0,0]},false);
 r=op(r,'crow-check',{kindOf:'travel',skip:true});r=op(r,'crow-check',{kindOf:'travel',skip:true});
 const staged=await act(r,'expedition',{op:'crow-navigation-plan',serial:1,routeBasis:r.routeInputRevision},true,()=>.99);
 assert.ok(staged);assert.equal(expeditionView(staged).navigation.plan.valid,false);
 assert.equal(await act(staged,'confirm',{routeBasis:staged.routeInputRevision,crowLostMode:'rolled'}),null);
 assert.equal(await act(staged,'confirm',{routeBasis:staged.routeInputRevision,crowLostMode:'override',actualRoute:[0,0,0]}),null);
 const moved=await act(staged,'confirm',{routeBasis:staged.routeInputRevision,crowLostMode:'override',actualRoute:[0]});
 assert.ok(moved);assert.deepEqual(moved.state.position,{q:-3,r:0});assert.equal(moved.expedition.day.spent,1);
 assert.equal(validCrowNavigation({...navigationFor(staged),plan:{...currentNavigationPlan(staged),faces:[0,6]}}),false);
});
test('a zero public baseline never becomes a pre-departure oracle for a risky Guide result',async()=>{
 let {room:r,hero}=fixture();r.expedition.clock=true;r.expedition.day={...dawn,mode:1,base:2};
 r=op(r,'crow-role',{hero,task:'shortcut',stat:'mind'});
 const failure=op(r,'crow-role-roll',{hero},true,[],()=>0),success=op(r,'crow-role-roll',{hero},true,[],()=>.9);
 exactGuest(failure,success);
 assert.equal(expeditionView(failure,[failure.heroCards[0]]).guideOutcomePrivate,true);
 assert.equal(roomView(failure,false).crowRange.exhausted,undefined);
 assert.ok(await act(failure,'propose-route',{route:[0]},false));
 assert.ok(await act(success,'propose-route',{route:[0]},false));
});
test('tier II remains lost during an unfinished journey and recovers when its actual daily path ends',async()=>{
 let r=recoveryMorning(2);r.expedition.clock=true;
 r=op(r,'crow-check',{kindOf:'travel',skip:true});r=op(r,'crow-check',{kindOf:'travel',skip:true});
 r=await act(r,'propose-route',{route:[0]},false);
 r=await act(r,'confirm',{routeBasis:r.routeInputRevision,crowLostMode:'override',actualRoute:[0]});
 assert.ok(r);assert.equal(r.expedition.day.spent,1);assert.equal(navigationFor(r).lost,true);assert.equal(op(r,'crow-navigation-end'),null);
 r=await act(r,'propose-route',{route:[0]},false);
 r=await act(r,'confirm',{routeBasis:r.routeInputRevision,crowLostMode:'override',actualRoute:[0]});
 assert.ok(r);assert.equal(r.expedition.day.spent,2);assert.equal(navigationFor(r).lost,false);assert.equal(navigationFor(r).reason,'end');
});
test('a cave disclosed as a rumor but not physically reached is not recognition or recovery',async()=>{
 let {room:r}=fixture();r=lost(r);
 const cave={q:3,r:0,icon:'/poi/v2/land/cave.svg',visibilityKey:'poi:rumoredCave',label:'Rumored cave',fill:'#aaaaaa',discovery:'interaction'};
 r={...r,pois:new Map([['3,0',[cave]]])};
 r=await act(r,'set-object-visibility',{visibility:'show',targets:[cave.visibilityKey]});
 assert.ok(r);assert.equal(roomView(r,false).pois.some(p=>p.label==='Rumored cave'),true);
 r=op(r,'crow-check',{kindOf:'travel',skip:true});r=op(r,'crow-check',{kindOf:'travel',skip:true});
 r=await act(r,'propose-route',{route:[0]},false);
 r=await act(r,'confirm',{routeBasis:r.routeInputRevision,crowLostMode:'override',actualRoute:[2]});
 assert.ok(r);assert.deepEqual(r.state.position,{q:0,r:-1});assert.equal(navigationFor(r).lost,true);
 assert.equal(roomView(r,false).pois.some(p=>p.label==='Rumored cave'),false);
});

test('actual exhaustion is a neutral end-of-day cue; the planned range remains explanatory, not actionable',async()=>{
 let {room:r,hero}=fixture();r=newDay(r);r.expedition.clock=true;
 let a=r,b=lost(r);
 a=op(a,'crow-role',{hero,task:'normalRoute'});b=op(b,'crow-role',{hero,task:'normalRoute'});
 a=op(a,'crow-roles-all',{},true,[],()=>0);b=op(b,'crow-roles-all',{},true,[],()=>0);
 for(let i=0;i<2;i++){a=op(a,'crow-check',{kindOf:'travel',skip:true});b=op(b,'crow-check',{kindOf:'travel',skip:true});}
 exactGuest(a,b);
 for(let i=0;i<2;i++){
 a=await act(a,'propose-route',{route:[0]},false);b=await act(b,'propose-route',{route:[0]},false);
 a=await act(a,'confirm',{routeBasis:a.routeInputRevision},true);b=await act(b,'confirm',{routeBasis:b.routeInputRevision,crowLostMode:'override',actualRoute:[0]});
 assert.ok(a&&b);assert.deepEqual(a.state.position,b.state.position);
 if(!i)exactGuest(a,b);
 }
 const aGuest=expeditionView(a,[a.heroCards[0]]),bGuest=expeditionView(b,[b.heroCards[0]]);
 assert.equal(aGuest.movementExhausted,undefined);assert.equal(bGuest.movementExhausted,true);
 assert.equal(aGuest.roleGuide,bGuest.roleGuide);assert.equal(bGuest.navigation,undefined);
 const range=roomView(b,false).crowRange;assert.equal(range.exhausted,true);assert.equal(range.remaining,0);assert.equal(range.plannedRemaining,1);assert.deepEqual(range.eligible,[]);
 assert.ok(await act(a,'propose-route',{route:[0]},false));assert.equal(await act(b,'propose-route',{route:[0]},false),null);
});

test('private Back-on-Track check is not alterable through the obsolete public-intent override',()=>{
 let {room:r,hero}=fixture();r=newDay(lost(r));
 r=op(r,'crow-role',{hero,task:'shortcut',stat:'mind'});r=op(r,'crow-role-roll',{hero},true,[],()=>0);
 assert.equal(navigationFor(r).recovery.tier,1);assert.equal(op(r,'crow-role-override',{hero,tier:3}),null);
 r=op(r,'crow-navigation-override',{tier:3});assert.equal(navigationFor(r).lost,false);assert.equal(navigationFor(r).recovery.tier,3);
});

test('interrupting an early camp does not recover Tier II on the still-active travel day',async()=>{
 let r=recoveryMorning(2);r.expedition.clock=true;
 for(let i=0;i<2;i++)r=op(r,'crow-check',{kindOf:'travel',skip:true});
 r=await act(r,'propose-route',{route:[0]},false);r=await act(r,'confirm',{routeBasis:r.routeInputRevision,crowLostMode:'override',actualRoute:[0]});
 assert.equal(r.expedition.day.spent,1);const serial=r.expedition.procedure.serial;
 r=op(r,'crow-camp-request');r=op(r,'crow-camp-set',{field:'miasma',value:false});r=op(r,'crow-camp-set',{field:'foodDefault',value:'equivalent'});
 r=op(r,'crow-confirm-camp',{requestId:crypto.randomUUID()},true,[],()=>0);assert.ok(r);assert.equal(r.expedition.procedure.rest.phase,'event');assert.equal(navigationFor(r).lost,true);
 r=op(r,'crow-interrupt');assert.ok(r);assert.equal(r.expedition.procedure.serial,serial);assert.equal(navigationFor(r).lost,true);
 r=op(r,'crow-camp-request');r=op(r,'crow-camp-plan',{key:'all',enabled:false});r=op(r,'crow-confirm-camp',{requestId:crypto.randomUUID()});assert.ok(r);
 assert.equal(r.expedition.procedure.serial,serial+1);assert.equal(navigationFor(r).lost,false);assert.equal(navigationFor(r).reason,'end');
});

test('private map route drafts only admit adjacent existing hexes and valid shorter prefixes',()=>{
 const origin={q:1,r:0},existing=key=>['0,0','1,0','2,0','3,0'].includes(key);
 assert.deepEqual(navigationChoices(origin,[],2,existing).map(x=>x.direction),[0,3]);
 assert.deepEqual(navigationPath(origin,[0,3,3]),[origin,{q:2,r:0},{q:1,r:0},{q:0,r:0}]);
 assert.equal(validNavigationDraft(origin,[3],2,existing),true);
 assert.equal(validNavigationDraft(origin,[],2,existing),false);
 assert.equal(validNavigationDraft(origin,[2],2,existing),false);
 assert.equal(validNavigationDraft(origin,[0,0,3],2,existing),false);
 assert.deepEqual(navigationChoices(origin,[0,0],2,existing),[]);
 assert.deepEqual(navigationChoices(origin,[2],2,existing),[]);
});
test('private map draft basis changes with room, origin, map, proposal or Lost identity',()=>{
 const origin={q:1,r:0},basis=privateRouteBasis('roomA',4,'mapA',origin,[0,3],1,2);
 assert.ok(basis);
 for(const args of [['roomB',4,'mapA',origin,[0,3],1,2],['roomA',5,'mapA',origin,[0,3],1,2],['roomA',4,'mapB',origin,[0,3],1,2],['roomA',4,'mapA',{q:2,r:0},[0,3],1,2],['roomA',4,'mapA',origin,[0],1,2],['roomA',4,'mapA',origin,[0,3],2,2],['roomA',4,'mapA',origin,[0,3],1,3]]) assert.notEqual(privateRouteBasis(...args),basis);
 assert.equal(privateRouteBasis('roomA',4,'mapA',origin,[],1,2),undefined);
});


test('completed early camp retains held proposal, but a new procedure serial invalidates the GM map draft',async()=>{
 let {room:r}=fixture();r=lost(r);r=await act(r,'propose-route',{route:[3]},false);assert.ok(r);
 const serial=r.expedition.procedure.serial,rb=r.routeInputRevision,requested=r.state.proposedRoute??[r.state.proposal],basis=privateRouteBasis('room',rb,'map',r.state.position,requested,navigationFor(r).sinceSerial,serial);
 r=op(r,'crow-camp-request');assert.ok(r);r=op(r,'crow-camp-set',{field:'miasma',value:false});r=op(r,'crow-camp-set',{field:'foodDefault',value:'equivalent'});r=op(r,'crow-camp-plan',{key:'all',enabled:false});
 r=op(r,'crow-confirm-camp',{requestId:crypto.randomUUID()});assert.ok(r);assert.equal(r.expedition.procedure.serial,serial+1);
 assert.equal(r.state.proposal,3);assert.equal(r.routeInputRevision,rb);assert.equal(navigationFor(r).lost,true);
 assert.notEqual(privateRouteBasis('room',r.routeInputRevision,'map',r.state.position,r.state.proposedRoute??[r.state.proposal],navigationFor(r).sinceSerial,r.expedition.procedure.serial),basis);
});
