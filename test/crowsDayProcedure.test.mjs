import {looseGoldGear} from '../scripts/vtt-preview/crow-money.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {changeCrowDay,campPreview,validDayProcedure,defaultMiasma} from '../scripts/vtt-preview/crow-day-procedure.mjs';
import {procedureEffects,emptyProcedure} from '../src/crowsProcedure.ts';
import {expeditionView,readExpedition,emptyExpedition} from '../scripts/vtt-preview/expedition.mjs';
import {readStoredHeroCards} from '../src/vttHeroCards.ts';
import {readStoredInventory} from '../scripts/vtt-preview/inventory.mjs';
import {dawn} from '../src/crowsDay.ts';
import {partyRoleReadiness} from '../src/expedition.ts';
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
const action=(r,op,extra={},master=true,controlled=[],random=()=>.9)=>changeCrowDay(r,{kind:'expedition',op,revision:r.state.revision,serial:proc(r).serial,...((op.startsWith('crow-track-')||op==='crow-role-roll')&&{trackRequestId:proc(r).roles.find(x=>x.hero===extra.hero)?.trackRequestId,planId:proc(r).roles.find(x=>x.hero===extra.hero)?.trackEncounter?.id}),...extra},master,controlled,{random});
const qty=(r,id)=>r.inventory.entries.find(x=>x.id===id).quantity;
test('roles respect ownership and unique slots; support resolves before guide; tempo and EN derived, not client-written',()=>{
 let {room:r,one,two,hench}=setup();
 assert.equal(action(r,'crow-role',{hero:two,task:'normalRoute'},false,[r.heroCards[0]]),null);
 r=action(r,'crow-role',{hero:one,task:'supportAll',stat:'mind',targets:[two]});assert.ok(r);
 r=action(r,'crow-role',{hero:two,task:'shortcut',stat:'agility'});assert.ok(r);
 assert.equal(action(r,'crow-role',{hero:hench,task:'normalRoute'}),null);
 assert.equal(action(r,'crow-role-roll',{hero:two}),null);
 r=action(r,'crow-roles-all');assert.ok(r);
 assert.equal(proc(r).roles[0].tier,3);assert.equal(proc(r).roles[1].tier,3);
 assert.equal(expeditionView(r).roleGuide,2);
 assert.equal(expeditionView(r).roleEncounterDelta,0);
 const guest=expeditionView(r,[r.heroCards[0]]);
 assert.equal(guest.procedure,undefined);assert.equal(guest.procedureCamp,undefined);assert.equal(guest.procedureRoles.length,1);assert.equal(guest.procedureRoles[0].tier,3);assert.deepEqual(guest.procedureRoles[0].faces,proc(r).roles[0].faces);const guide=expeditionView(r,[r.heroCards[1]]);assert.equal(guide.procedureRoles[0].tier,undefined);assert.equal(guide.procedureRoles[0].faces,undefined);assert.equal(guide.procedureRoles[0].total,undefined);
 assert.ok(validDayProcedure(proc(r)));assert.ok(readExpedition(r.expedition,r.heroCards));
});
for(const loose of [false,true])test('R4 camp: personal provisions and pet feed, no automatic wages; one confirmation, recovery and replay'+(loose?' [loose coins]':''),()=>{
 let {room:r,one,two,hench,ration,ration2,feed,money,pet}=setup();
 if(loose){const moneyRow=r.inventory.entries.find(row=>row.id===money);const purseId=moneyRow.containedIn;r.inventory.entries=r.inventory.entries.filter(row=>row.id!==purseId).map(row=>row.id===money?{id:money,holder:one,name:'Gold coins',quantity:50,gear:looseGoldGear()}:row);const crow=r.heroCards[0].crow;for(const k of Object.keys(crow))if(crow[k]===purseId)crow[k]=money;}
 r=action(r,'crow-role',{hero:one,task:'normalRoute'});r=action(r,'crow-role',{hero:two,task:'forage'});r=action(r,'crow-roles-all');assert.equal(procedureEffects(proc(r),2).food,1);
 for(let i=0;i<2;i++)r=action(r,'crow-check',{kindOf:'travel',skip:true});
 r=action(r,'crow-camp-request');r=action(r,'crow-camp-set',{field:'miasma',value:false});r=action(r,'crow-camp-set',{field:'feed',value:'stock'});r=action(r,'crow-camp-set',{field:'wages',hero:hench,value:one});r=action(r,'crow-camp-plan',{key:'all',enabled:false});
 let p=campPreview(r,proc(r));assert.equal(p.wages[0].amount,20);assert.equal(p.petRows[0].need,4);assert.equal(p.canConfirm,true);
 const initial=r;assert.equal(qty(r,money),50);assert.equal(qty(r,feed),6);assert.equal(r.heroCards[0].crow.stamina,3);
 const requestId=uuid(),revision=r.state.revision,serial=proc(r).serial;
 const done=action(r,'crow-confirm-camp',{requestId});assert.ok(done);
 assert.equal(qty(done,money),50);assert.equal(qty(done,feed),2);assert.equal(qty(done,ration)+qty(done,ration2),7); // own forage, hench has no food
 assert.equal(done.heroCards[0].crow.stamina,7);assert.equal(done.heroCards[0].crow.effort,2);assert.equal(done.heroCards[0].crow.wound1,0);assert.equal(done.heroCards[0].crow.wound2,0);assert.equal(done.heroCards[0].crow.wound3,0);
 assert.equal(done.heroCards[0].crow.restedXP,100);assert.equal(done.heroCards[2].crow.restedXP,undefined);assert.equal(done.roster.pets[0].stamina,25);
 assert.equal(done.expedition.day.spent,0);assert.equal(proc(done).serial,serial+1);
 assert.equal(changeCrowDay(done,{kind:'expedition',op:'crow-confirm-camp',revision,serial,requestId},true),done);
 assert.equal(changeCrowDay(done,{kind:'expedition',op:'crow-confirm-camp',revision:done.state.revision,serial,requestId:uuid()},true),null);
 const paid=action(done,'crow-wages-pay',{hero:hench,payer:one});assert.equal(qty(paid,money),30);
 assert.equal(initial.inventory.entries.find(x=>x.id===money).quantity,50);
 assert.ok(readExpedition(paid.expedition,paid.heroCards));
});
test('unresolved travel encounter blocks R4 start; shortages and wages do not block recovery of others',()=>{
 let {room:r,one,hench}=setup();
 r=action(r,'crow-check',{kindOf:'travel'},true,[],()=>0);assert.equal(proc(r).checks[0].category,'monster');
 assert.equal(action(r,'crow-check',{kindOf:'travel'}),null);
 r=action(r,'crow-camp-request');assert.equal(campPreview(r,proc(r)).canConfirm,false);
 r=action(r,'crow-check-done',{index:0,detail:'Avoided'});r=action(r,'crow-check',{kindOf:'travel',skip:true});
 r=action(r,'crow-camp-set',{field:'outdoors',value:false});r=action(r,'crow-camp-set',{field:'miasma',value:false});
 assert.equal(campPreview(r,proc(r)).canConfirm,true);
 const done=action(r,'crow-confirm-camp',{requestId:uuid()});assert.ok(done);assert.equal(proc(done).last.unpaid,1);
 assert.equal(done.heroCards[0].crow.stamina,7);assert.equal(done.heroCards[2].crow.stamina,3);
});
test('encounter table: all habitat and monster outputs reference existing bestiary profiles',async()=>{
 const {generateTravelEncounter}=await import('../scripts/vtt-preview/crow-travel-encounters.mjs');
 const {getCrowOpponent}=await import('../scripts/vtt-preview/crow-opponents-catalog.mjs');
 const {room}=setup();
 for(const [category,options] of [['animal',['coast','cold','desert','forest','plains','highlands','swamp']],['monster',['angel','blood-creature','demon','plant','undead']]])for(const option of options)for(let i=0;i<100;i++){
  const result=generateTravelEncounter(room,category,()=>i/100,option);
  assert.ok(result.ru&&result.en);for(const a of result.actors)assert.ok(getCrowOpponent(a.id),a.id+' / '+option);
 }
});
test('Miasma/clock: camp does not recover Effort in Miasma and simple effect applies automatically after final roll; optional calendar +1',()=>{
 let {room:r,one}=setup();r.expedition.profiles=r.expedition.profiles.map(p=>p.id!==one?{...p,away:true}:p);
 r.expedition.clock=true;r.calendar={mode:'date',date:{year:100,month:12,day:31}};
 r=action(r,'crow-camp-request');r=action(r,'crow-camp-set',{field:'miasma',value:true});r=action(r,'crow-camp-plan',{key:'camp:0',enabled:false});
 assert.equal(action(r,'crow-resist',{hero:one}),null);
 const done=action(r,'crow-confirm-camp',{requestId:uuid()},true,[],()=>0);assert.ok(done);
 assert.equal(done.heroCards[0].crow.cruelty,1);assert.equal(done.heroCards[0].crow.effort,0);assert.equal(done.heroCards[0].crow.stamina,7);
 assert.deepEqual(done.calendar.date,{year:101,month:1,day:1});
});
test('corrupt last-day imports are rejected without crashing the master record; legacy omitted arrays still load',()=>{
 const p=emptyProcedure(2);
 p.last={serial:1,requestId:uuid(),text:'Camp completed',food:0,feed:0,gold:0,rested:0,unpaid:0};
 assert.ok(validDayProcedure(p));
 for(const field of ['roles','checks','resources','wages','miasma','miasmaLog']){
  assert.equal(validDayProcedure({...p,last:{...p.last,[field]:{}}}),false,field);
  assert.equal(validDayProcedure({...p,last:{...p.last,[field]:[null]}}),false,field+' null');
 }
 assert.equal(validDayProcedure({...p,last:{...p.last,checks:[{kind:'travel',die:1,en:4,done:true,suggestion:{ru:'x',en:'x',actors:[null]}}]}}),false);
 assert.ok(readExpedition({...emptyExpedition(),procedure:p},[]));
 assert.throws(()=>readExpedition({...emptyExpedition(),procedure:{...p,last:{...p.last,checks:{}}}},[]),/Invalid expedition/);
});

test('encounter resolution optional note; explicit sharing commits only selected text once, guest cannot disclose',async()=>{
 const {readRollHistory,rollHistoryPage}=await import('../scripts/vtt-preview/roll-history.mjs');
 let {room:r}=setup();
 r=action(r,'crow-check',{kindOf:'travel'},true,[],()=>0);
 assert.ok(r);assert.equal(proc(r).checks[0].done,false);
 const initial=r;
 assert.equal(action(initial,'crow-check-done',{index:0,detail:'Private monster',share:true},false,[initial.heroCards[0]]),null);
 assert.equal(action(initial,'crow-check-done',{index:0,detail:'',share:true}),null);
 const normal=action(initial,'crow-check-done',{index:0,detail:''});
 assert.equal(proc(normal).checks[0].done,true);
 const privateNote=action(initial,'crow-check-done',{index:0,detail:'Private monster'});
 assert.equal(rollHistoryPage(privateNote.rollHistory,null,false).rows.filter(x=>x.restEvent?.kind==='encounter').length,0);
 const shared=action(initial,'crow-check-done',{index:0,detail:'Passed peacefully',share:true});
 assert.equal(proc(shared).checks[0].detail,'Passed peacefully');
 assert.equal(action(shared,'crow-check-done',{index:0,detail:'Passed peacefully',share:true}),null);
 const events=rollHistoryPage(readRollHistory(shared.rollHistory),null,false).rows.filter(x=>x.restEvent?.kind==='encounter');
 assert.equal(events.length,1);assert.equal(events[0].restEvent.text.en,'Encounter: Passed peacefully');assert.equal(events[0].rolls.length,0);
});

test('daily pace locks even on a stationary interrupted camp and resets only after completed rest',async()=>{
 const {travelPaceLocked,canChooseDailyPace}=await import('../src/expedition.ts');
 let {room:r,one}=setup();const controlled=[r.heroCards[0]];
 r=action(r,'crow-pace',{mode:3,pacePrevious:2,paceRequester:one},false,controlled);assert.ok(r);
 r=action(r,'crow-camp-request');assert.ok(r);assert.equal(canChooseDailyPace(expeditionView(r,controlled)),false);
 r=action(r,'crow-camp-set',{field:'miasma',value:false});r=action(r,'crow-camp-set',{field:'feed',value:'stock'});
 r=action(r,'crow-confirm-camp',{requestId:uuid()},true,[],()=>0);assert.ok(r);assert.equal(proc(r).rest.phase,'event');
 r=action(r,'crow-interrupt');assert.ok(r);assert.equal(r.expedition.day.spent,0);assert.ok(travelPaceLocked(expeditionView(r,controlled)));
 assert.equal(action(r,'crow-pace',{mode:1,pacePrevious:3,paceRequester:one},false,controlled),null);
 r=action(r,'crow-camp-request');r=action(r,'crow-camp-plan',{key:'all',enabled:false});r=action(r,'crow-confirm-camp',{requestId:uuid()});
 assert.ok(r);assert.equal(r.expedition.day.mode,2);assert.equal(canChooseDailyPace(expeditionView(r,controlled)),true);
});

test('weather encounter keeps one result, applies only with GM choice, lasts 24 game hours, can override',async()=>{
 const {vttCalendarMinute,advanceVttCalendar}=await import('../src/vttCalendar.ts');
 const {roomView}=await import('../scripts/vtt-preview/room-model.mjs');
 let {room:r}=setup();
 r={...r,calendar:{mode:'date-time',date:{year:100,month:1,day:1},time:'12:00'},weather:{enabled:true,current:'clear',format:'icon'}};
 let count=0;const sequence=[0,.41,0];
 r=action(r,'crow-check',{kindOf:'travel'},true,[],()=>{if(count>=sequence.length)throw Error('unexpected additional roll');return sequence[count++];});
 assert.ok(r);assert.equal(count,3);assert.equal(proc(r).checks[0].category,'weather');
 assert.deepEqual(proc(r).checks[0].suggestion.weatherClimates.map(x=>x.weather),['blizzard','rain','heatWave','heatWave']);
 assert.equal(r.weather.current,'clear');
 assert.equal(action(r,'crow-check-suggest',{index:0},true,[],()=>{throw Error('rerolled');}),null);
 assert.equal(action(r,'crow-check-done',{index:0,detail:'',weather:'blizzard'},false,[r.heroCards[0]]),null);
 assert.equal(action(r,'crow-check-done',{index:0,detail:'',weather:'invalid'}),null);
 const cancelled=action(r,'crow-check-done',{index:0,detail:'',cancel:true});
 assert.equal(cancelled.weather.current,'clear');
 const applied=action(r,'crow-check-done',{index:0,detail:'',weather:'blizzard'},true,[],()=>{throw Error('rerolled on acceptance');});
 assert.ok(applied);assert.equal(applied.weather.current,'blizzard');assert.equal(proc(applied).checks[0].weatherApplied,'blizzard');
 assert.equal(applied.weather.expiresAt,vttCalendarMinute(applied.calendar)+1440);
 assert.equal(expeditionView(applied).weather,'blizzard');
 const within={...applied,calendar:advanceVttCalendar(applied.calendar,1439,'minutes')};
 assert.equal(roomView(within,false).weather,'blizzard');
 const expired={...applied,calendar:advanceVttCalendar(applied.calendar,24,'hours')};
 assert.equal(expeditionView(expired).weather,null);assert.equal(roomView(expired,false).weather,undefined);
 assert.equal(roomView({...expired,calendar:applied.calendar},false).weather,'blizzard');
 assert.equal(roomView({...applied,calendar:{...applied.calendar,time:'11:00'}},false).weather,undefined);
 const override=action(r,'crow-check-done',{index:0,detail:'',weather:'coldSnap'},true,[],()=>{throw Error('override rerolled');});
 assert.equal(override.weather.current,'coldSnap');assert.deepEqual(proc(override).checks[0].suggestion.weatherClimates.map(x=>x.weather),['blizzard','rain','heatWave','heatWave']);
});

test('configured climate immediately applies same encounter roll once, and leaves explicit weather hiding intact',()=>{
 let {room:r}=setup();
 r={...r,calendar:{mode:'date-time',date:{year:100,month:7,day:1},time:'12:00',climate:'winter'},weather:{enabled:false,current:'clear',format:'icon'}};
 let count=0;const sequence=[0,.41,0];
 r=action(r,'crow-check',{kindOf:'travel'},true,[],()=>{if(count>=sequence.length)throw Error('unexpected additional roll');return sequence[count++];});
 assert.ok(r);assert.equal(count,3);assert.equal(proc(r).checks[0].done,true);
 assert.equal(proc(r).checks[0].weatherApplied,'blizzard');assert.equal(r.weather.current,'blizzard');assert.equal(r.weather.enabled,false);
 assert.equal(action(r,'crow-check-done',{index:0,detail:'',weather:'blizzard'}),null);
});

test('active weather supplies only the explicit guide/scout/tracker banes, preserving safe actions and private check results',()=>{
 for(const [weather,expected] of [['clear',0],['rain',0],['coldSnap',0],['heatWave',0],['sandstorm',0],['thunderstorm',1],['blizzard',2]]){
  const {room,one,two}=setup();
  for(const a of [{task:'shortcut',stat:'agility',base:13},{task:'treasure',stat:'mind',base:14},{task:'track',stat:'mind',targetText:'следы',base:14},{task:'supportAll',stat:'mind',targets:[two],base:14},{task:'normalRoute',base:0}]){
   let r={...room,weather:{enabled:true,current:weather}};const {base,...assignment}=a;
   r=action(r,'crow-role',{hero:one,...assignment});assert.ok(r,assignment.task);
   if(a.task==='track'){r=action(r,'crow-track-approval',{hero:one,targetText:a.targetText,decision:'approved'});assert.ok(r);}
   let calls=0;r=action(r,'crow-roles-all',{},true,[],()=>{calls++;return .55;});assert.ok(r);
   const check=proc(r).roles[0],bane=['shortcut','treasure','track'].includes(a.task)?expected:0;
   if(a.task==='normalRoute'){assert.equal(calls,0);assert.equal(check.tier,3);assert.equal(check.weatherBanes,undefined);continue;}
   assert.equal(calls,2+(a.task==='treasure'&&check.tier>=2?(r.expedition.treasures[0].trace.reduce((n,x)=>n+x.faces.length,0)):0));assert.equal(check.weatherBanes,bane||undefined);assert.equal(check.total,base-(bane===1?2:0));
   assert.equal(check.tier,Math.max(1,(check.total<=11?1:2)-(bane===2?1:0)));
   assert.ok(validDayProcedure(proc(r)));const own=expeditionView(r,[r.heroCards[0]]).procedureRoles[0];assert.equal(own.weatherBanes,a.task==='shortcut'?undefined:bane||undefined);assert.deepEqual(own.faces,a.task==='shortcut'?undefined:check.faces);assert.equal(own.total,a.task==='shortcut'?undefined:check.total);
   assert.equal(action({...r,weather:{enabled:true,current:'clear'}},'crow-roles-all',{},true,[],()=>{throw Error('repeated role roll');}).expedition.procedure.roles[0].weatherBanes,bane||undefined);
  }
 }
});

test('weather banes respect calendar bounds and disabled weather, and cancel with separately capped edges',async()=>{
 const {vttCalendarMinute,advanceVttCalendar}=await import('../src/vttCalendar.ts');
 const {room,one}=setup();const calendar={mode:'date-time',date:{year:100,month:1,day:1},time:'12:00',climate:'winter'};const start=vttCalendarMinute(calendar);
 for(const [at,enabled,bane] of [[-1,true,0],[0,true,2],[1439,true,2],[1440,true,0],[0,false,0]]){
  let r={...room,calendar:at===-1?{...calendar,time:'11:59'}:at===0?calendar:advanceVttCalendar(calendar,at,'minutes'),weather:{enabled,current:'blizzard',startsAt:start,expiresAt:start+1440}};
  r=action(r,'crow-role',{hero:one,task:'shortcut',stat:'agility'});r=action(r,'crow-role-roll',{hero:one},false,[r.heroCards[0]],()=>.55);assert.ok(r);
  assert.equal(proc(r).roles[0].weatherBanes,bane||undefined);assert.equal(proc(r).roles[0].tier,bane===2?1:2);
 }
 // Manual double edge + cautious pace = three edges; a double bane still
 // cancels them, because PT3 caps both sides separately before subtraction.
 let r={...room,calendar,weather:{enabled:true,current:'blizzard'},expedition:{...room.expedition,day:{...room.expedition.day,mode:1}}};
 r=action(r,'crow-role',{hero:one,task:'shortcut',stat:'agility',edge:2});r=action(r,'crow-roles-all',{},true,[],()=>.55);assert.ok(r);
 assert.equal(proc(r).roles[0].total,13);assert.equal(proc(r).roles[0].tier,2);assert.equal(proc(r).roles[0].weatherBanes,2);
 const original=proc(r).roles[0];r=action(r,'crow-role-override',{hero:one,tier:3},true,[],()=>{throw Error('override rerolled');});assert.ok(r);
 const overridden=proc(r).roles[0];assert.deepEqual(overridden.faces,original.faces);assert.equal(overridden.weatherBanes,2);assert.equal(overridden.tier,3);
});

test('specific NPC prepaid first day does not produce second wage; next day uses existing explicit payment',()=>{
 let {room:r,hench,one,money}=setup();
 r={...r,villageNpcs:{version:1,people:[{id:hench,prepaid:true,employment:{playerId:uuid(),payerId:one}}],links:{}}};
 const rest=room=>{let s=room;for(let i=0;i<2;i++)s=action(s,'crow-check',{kindOf:'travel',skip:true});s=action(s,'crow-camp-request');s=action(s,'crow-camp-set',{field:'miasma',value:false});s=action(s,'crow-camp-plan',{key:'all',enabled:false});return s;};
 let pending=rest(r);assert.equal(campPreview(pending,proc(pending)).wages.length,0);
 const done=action(pending,'crow-confirm-camp',{requestId:uuid()});assert.ok(done);assert.equal(qty(done,money),50);assert.equal(proc(done).last.unpaid,0);assert.equal(done.villageNpcs.people[0].prepaid,false);
 pending=rest(done);assert.equal(campPreview(pending,proc(pending)).wages[0].amount,20);
 pending=action(pending,'crow-camp-set',{field:'wages',hero:hench,value:one});pending=action(pending,'crow-camp-set',{field:'afterThreeDT',value:true});const second=action(pending,'crow-confirm-camp',{requestId:uuid(),afterThreeDT:true});assert.ok(second);assert.equal(proc(second).last.unpaid,1);assert.equal(qty(second,money),50);
 const paid=action(second,'crow-wages-pay',{hero:hench,payer:one});assert.ok(paid);assert.equal(qty(paid,money),30);assert.equal(action(paid,'crow-wages-pay',{hero:hench,payer:one}),null);
});

test('public role readiness exposes only unfinished risky checks, and safe roles never wait for a roll',()=>{
 let {room:r,one,two}=setup();
 r=action(r,'crow-role',{hero:one,task:'supportAll',stat:'mind',targets:[two]});assert.ok(r);
 r=action(r,'crow-role',{hero:two,task:'shortcut',stat:'agility'});assert.ok(r);
 const own=()=>expeditionView(r,[r.heroCards[0]]),hero=(view,id)=>view.heroes.find(h=>h.id===id);
 assert.equal(hero(own(),one).roleCheckPending,true);assert.equal(hero(own(),two).roleCheckPending,true);
 assert.equal(hero(own(),two).roleCanRoll,undefined);assert.equal(hero(own(),two).roleOutcome,undefined);
 assert.ok(!own().procedureRoles.some(x=>x.hero===two),'foreign task and roll are not projected');
 r=action(r,'crow-role-roll',{hero:one},false,[r.heroCards[0]],()=>.9);assert.ok(r);
 assert.equal(hero(own(),one).roleCheckPending,undefined);assert.equal(hero(own(),one).roleCommitted,true);
 assert.equal(hero(own(),two).roleCheckPending,true);assert.equal(hero(own(),two).roleOutcome,undefined);
 r=action(r,'crow-role-roll',{hero:two},false,[r.heroCards[1]],()=>.9);assert.ok(r);
 assert.equal(hero(own(),two).roleCheckPending,undefined);assert.equal(hero(own(),two).roleCommitted,true);
 assert.equal(hero(own(),two).roleOutcome,undefined);
 // Safe normal route never needs a role check even before the travel action applies it.
 let safe=setup();safe.room=action(safe.room,'crow-role',{hero:safe.one,task:'normalRoute'});
 const safeView=expeditionView(safe.room,[safe.room.heroCards[1]]);
 assert.equal(hero(safeView,safe.one).roleCheckPending,undefined);
 assert.equal(hero(safeView,safe.one).roleCommitted,undefined);
});

test('converted GM NPC stays in travel pace without requiring a role; explicit NPC checks stay ordered and private',()=>{
 let {room:r,one,two,hench}=setup();
 r={...r,heroCards:r.heroCards.filter(c=>c.id!==hench).map(c=>c.id===two?{...c,crow:{...c.crow,miasmaPermanent:1}}:c),expedition:{...r.expedition,profiles:r.expedition.profiles.filter(p=>p.id!==hench)}};
 const gm=()=>expeditionView(r),guest=()=>expeditionView(r,[r.heroCards[0]]),npc=view=>view.heroes.find(h=>h.id===two);
 for(const view of [gm(),guest()]){assert.equal(view.heroes.length,2);assert.equal(npc(view).roleRequired,false);assert.equal(partyRoleReadiness(view.heroes).eligibleRoleCount,1);assert.deepEqual(partyRoleReadiness(view.heroes).unsetRoles.map(h=>h.id),[one]);}
 r=action(r,'crow-role',{hero:one,task:'normalRoute'});assert.ok(r);
 for(const view of [gm(),guest()])assert.equal(partyRoleReadiness(view.heroes).hasAllRoles,true);
 r=action(r,'crow-role',{hero:two,task:'hunt',stat:'strength'});assert.ok(r);
 assert.equal(npc(gm()).roleGroup,'tracker');assert.equal(npc(gm()).roleCanRoll,true);assert.equal(npc(guest()).roleGroup,'none');assert.equal(npc(guest()).roleCheckPending,true);assert.equal(npc(guest()).roleCanRoll,undefined);assert.equal(npc(guest()).roleOutcome,undefined);
 assert.ok(!guest().procedureRoles.some(x=>x.hero===two));
 r=action(r,'crow-role-roll',{hero:two});assert.ok(r);assert.equal(proc(r).roles.find(x=>x.hero===two).tier,3);
 for(const view of [gm(),guest()]){assert.equal(partyRoleReadiness(view.heroes).hasAllRoles,true);assert.equal(npc(view).roleCheckPending,undefined);}
 assert.equal(npc(guest()).roleOutcome,undefined);assert.equal(partyRoleReadiness([npc(gm())]).hasAllRoles,true);
 r=action(r,'crow-check',{kindOf:'travel',skip:true});assert.ok(r);
});

test('four-person party: first scout check leaves the two unassigned members editable until travel checks',()=>{
 let {room:r,one:guide,two:scout,hench:other}=setup();
 // Four ordinary PCs, two unassigned when the scout rolls.
 const fourth=uuid(),base={...r.heroCards[1],id:fourth,name:'Орин'};
 r={...r,heroCards:[...r.heroCards.map(c=>c.id===other?{...c,crow:{...c.crow,hirelingProfile:undefined}}:c),base],expedition:{...r.expedition,profiles:[...r.expedition.profiles,{...r.expedition.profiles[0],id:fourth}]}};
 r=action(r,'crow-role',{hero:guide,task:'normalRoute'});
 r=action(r,'crow-role',{hero:scout,task:'treasure',stat:'mind'});
 r=action(r,'crow-role-roll',{hero:scout},false,[r.heroCards.find(c=>c.id===scout)],()=>.5);
 assert.ok(r);
 const committed=structuredClone(proc(r).roles);
 const guest=expeditionView(r,[r.heroCards.find(c=>c.id===other)]);
 assert.equal(guest.procedureRoleOpen,true);assert.equal(guest.procedureLocked,true,'pace remains locked');
 assert.equal(guest.heroes.find(h=>h.id===scout).roleCommitted,true);
 assert.equal(guest.heroes.find(h=>h.id===scout).roleOutcome,undefined,'foreign roll outcome stays private');
 assert.equal(action(r,'crow-role',{hero:scout,task:'none'}),null);
 assert.equal(action(r,'crow-role-roll',{hero:scout}),null);
 assert.equal(action(r,'crow-role',{hero:other,task:'supportAll',stat:'mind',targets:[scout]}),null,'support cannot retroactively modify a committed roll');
 assert.equal(action(r,'crow-role',{hero:fourth,task:'forage'},false,[r.heroCards.find(c=>c.id===other)]),null,'cannot edit another player');
 r=action(r,'crow-role',{hero:other,task:'hunt',stat:'agility'},false,[r.heroCards.find(c=>c.id===other)]);assert.ok(r);
 r=action(r,'crow-role',{hero:fourth,task:'supportAll',stat:'mind',targets:[other]});assert.ok(r);
 assert.equal(action(r,'crow-role-roll',{hero:other}),null,'support first');
 r=action(r,'crow-role-roll',{hero:fourth},true,[],()=>.9);assert.ok(r);
 r=action(r,'crow-role-roll',{hero:other},false,[r.heroCards.find(c=>c.id===other)],()=>.9);assert.ok(r);
 assert.deepEqual(proc(r).roles.filter(x=>x.hero===guide||x.hero===scout),committed);
 assert.ok(proc(r).roles.every(x=>x.tier!==undefined));assert.ok(validDayProcedure(proc(r)));
 r=action(r,'crow-check',{kindOf:'travel',skip:true});assert.ok(r);
 assert.equal(expeditionView(r,[r.heroCards[0]]).procedureRoleOpen,false);
 assert.equal(action(r,'crow-role',{hero:other,task:'forage'}),null);
});

test('tier III hunt yields food and typed animal parts independently, preserves totals and prevents duplicate claims',()=>{
 let {room:r,one,two}=setup();
 r=action(r,'crow-role',{hero:two,task:'hunt',stat:'agility'});r=action(r,'crow-role-roll',{hero:two},true,[],()=>.99);
 assert.ok(r);assert.equal(proc(r).roles[0].tier,3);assert.equal(proc(r).roles[0].food,18);assert.equal(proc(r).roles[0].parts,6);
 const command={hero:two,holder:two,yield:'parts',quantity:5,requestId:uuid()};
 assert.equal(action(r,'crow-role-claim',command,false,[r.heroCards[1]]),null);
 assert.equal(action(r,'crow-role-claim',{...command,quantity:6}),null);
 const packed=action(r,'crow-role-claim',command);assert.ok(packed);
 assert.equal(proc(packed).roles[0].claimedParts,5);assert.equal(proc(packed).roles[0].claimed,undefined);
 assert.equal(procedureEffects(proc(packed),2).parts,1);assert.equal(procedureEffects(proc(packed),2).food,18);
 assert.equal(action(packed,'crow-role-claim',command),null);
 assert.equal(action(packed,'crow-role-override',{hero:two,tier:1}),null);
 const finalPart=action(packed,'crow-role-claim',{...command,quantity:1,requestId:uuid()});assert.ok(finalPart);
 const food=action(finalPart,'crow-role-claim',{...command,yield:'food',quantity:6,requestId:uuid()});assert.ok(food);
 assert.equal(food.inventory.entries.filter(x=>x.gear?.itemId==='crow-pt3-item-creature-part-animal').reduce((n,x)=>n+x.quantity,0),6);
 assert.equal(procedureEffects(proc(food),2).food,12);assert.equal(procedureEffects(proc(food),2).parts,0);
 assert.ok(readExpedition(food.expedition,food.heroCards));assert.deepEqual(readStoredInventory(food.inventory,food.heroCards),food.inventory);
});

test('no-roll guide and danger scout modify day numbers immediately without locking or double applying',()=>{
 let {room:r,one,two}=setup();
 r=action(r,'crow-role',{hero:one,task:'normalRoute'});
 assert.equal(expeditionView(r).roleGuide,1);
 assert.equal(expeditionView(r,[r.heroCards[1]]).roleGuide,1);
 assert.equal(proc(r).roles[0].tier,undefined,'assignment stays editable until committed');
 r=action(r,'crow-role',{hero:two,task:'scoutDanger'});
 assert.equal(expeditionView(r).roleEncounterDelta,-1);
 assert.equal(expeditionView(r,[r.heroCards[0]]).roleEncounterDelta,-1);
 r=action(r,'crow-role',{hero:one,task:'shortcut',stat:'agility'});
 assert.equal(expeditionView(r).roleGuide,0,'risky pending role has no preview effect');
 r=action(r,'crow-role',{hero:one,task:'normalRoute'});
 r=action(r,'crow-role',{hero:two,task:'none'});
 assert.equal(expeditionView(r).roleEncounterDelta,0,'removing assignment removes deterministic modifier');
 r=action(r,'crow-role',{hero:two,task:'scoutDanger'});
 let dice=0;
 r=action(r,'crow-roles-all',{},true,[],()=>{dice++;return .9});
 assert.equal(dice,0);
 assert.equal(expeditionView(r).roleGuide,1);
 assert.equal(expeditionView(r).roleEncounterDelta,-1);
 assert.equal(procedureEffects(proc(r),2).travelEN,3);
});

test('GM rolls all daily encounters once, including unresolved hits, no guest or replay',()=>{
 let {room:r,one,two}=setup();
 r=action(r,'crow-role',{hero:one,task:'normalRoute'});
 r=action(r,'crow-role',{hero:two,task:'scoutDanger'});
 const previous=r;
 assert.equal(action(r,'crow-check-all',{},false,[r.heroCards[0]]),null);
 r=action(r,'crow-check-all',{},true,[],()=>0);
 assert.ok(r);const plan=proc(r).checks;
 assert.equal(plan.length,2);
 assert.ok(plan.every(c=>c.kind==='travel'&&c.en===3&&c.die===1&&!c.done&&c.plannedFrom&&!c.hex));
 assert.equal(action(r,'crow-check-all'),r,'already planned day cannot roll again');
 assert.equal(changeCrowDay(r,{op:'crow-check-all',revision:previous.state.revision,serial:proc(r).serial},true),null);
 assert.equal(expeditionView(r,[r.heroCards[0]]).procedure,undefined);
});

for(const [tier,random] of [[1,()=>0],[2,()=>.55],[3,()=>.999]])test('track target must be approved before any role resolution; tier '+tier+' private plan and exact detour',()=>{
 let {room:r,one,two}=setup();const owner=()=>[r.heroCards[0]],other=()=>[r.heroCards[1]];r.cells.set('1,0',{q:1,r:0,biome:'open_plains',height:1});r.cells.set('0,1',{q:0,r:1,biome:'open_plains',height:1});r.cells.set('1,-1',{q:1,r:-1,biome:'open_plains',height:1});
 r=action(r,'crow-role',{hero:one,task:'track',stat:'mind',targetText:'Impossible bear'},false,owner());assert.ok(r);
 assert.equal(action(r,'crow-role-roll',{hero:one},false,owner(),()=>{throw Error('must not roll')}),null);
 assert.equal(action(r,'crow-roles-all',{},true,[],()=>{throw Error('must not roll')}),null);
 assert.equal(action(r,'crow-check',{kindOf:'travel'},true,[],()=>{throw Error('must not roll')}),null);
 assert.equal(action(r,'crow-track-approval',{hero:one,targetText:'Impossible bear',decision:'approved'},false,owner()),null);
 assert.equal(action(r,'crow-track-approval',{hero:one,targetText:'other',decision:'approved'}),null);
 const rejectedRequest=proc(r).roles[0].trackRequestId;assert.ok(rejectedRequest);
 r=action(r,'crow-track-approval',{hero:one,targetText:'Impossible bear',decision:'rejected'});assert.ok(r);
 assert.equal(expeditionView(r,owner()).procedureRoles[0].trackApproval,'rejected');assert.equal(expeditionView(r,other()).procedureRoles.length,0);
 assert.equal(action(r,'crow-role-roll',{hero:one},false,owner()),null);
 r=action(r,'crow-role',{hero:one,task:'track',stat:'mind',targetText:'Bear'},false,owner());assert.ok(r);assert.equal(proc(r).roles[0].trackApproval,undefined);assert.notEqual(proc(r).roles[0].trackRequestId,rejectedRequest);assert.equal(action(r,'crow-track-approval',{hero:one,targetText:'Bear',trackRequestId:rejectedRequest,decision:'approved'}),null);
 r=action(r,'crow-track-approval',{hero:one,targetText:'Bear',decision:'approved'});assert.ok(r);
 assert.equal(expeditionView(r,owner()).heroes.find(h=>h.id===one).roleCanRoll,true);assert.equal(expeditionView(r,owner()).procedureRoles[0].trackRequestId,proc(r).roles[0].trackRequestId);assert.equal(action(r,'crow-role-roll',{hero:one,trackRequestId:rejectedRequest},false,owner(),()=>{throw Error('wrong request token')}),null);assert.equal(action(r,'crow-role-roll',{hero:one,trackRequestId:undefined},true,[],()=>{throw Error('missing current request token')}),null);
 r=action(r,'crow-role-roll',{hero:one},false,owner(),random);assert.ok(r);assert.equal(proc(r).roles[0].tier,tier);
 assert.equal(action(r,'crow-role-roll',{hero:one},false,owner()),null);
 assert.ok(validDayProcedure(proc(r)));assert.ok(readExpedition(r.expedition,r.heroCards));
 if(tier===1){assert.equal(procedureEffects(proc(r),2).travelChecks,3);assert.equal(action(r,'crow-track-plan',{hero:one,hex:{q:1,r:0},timing:''}),null);return;}
 assert.equal(procedureEffects(proc(r),2).travelChecks,2);
 r={...r,state:{...r.state,proposedRoute:[0],proposal:0}};
 const chosen=tier===2?{q:0,r:1}:{q:1,r:0};
 assert.equal(action(r,'crow-track-plan',{hero:one,hex:{q:50,r:50},timing:'secret'}),null);
 if(tier===2)assert.equal(action(r,'crow-track-plan',{hero:one,hex:{q:1,r:0},timing:''}),null);
 assert.equal(action(r,'crow-track-plan',{hero:one,hex:chosen,timing:'SECRET TIME'},false,owner()),null);
 r=action(r,'crow-track-plan',{hero:one,hex:chosen,timing:'SECRET TIME'});assert.ok(r);
 assert.deepEqual(proc(r).roles[0].trackEncounter.hex,chosen);assert.ok(proc(r).roles[0].trackEncounter.id);assert.equal(action(r,'crow-track-done',{hero:one,planId:uuid()}),null);assert.equal(proc(r).roles[0].trackEncounter.timing,'SECRET TIME');
 assert.equal(expeditionView(r,owner()).procedureRoles[0].trackEncounter,undefined);assert.equal(expeditionView(r,owner()).trackOptions,undefined);assert.doesNotMatch(JSON.stringify(expeditionView(r,other())),/SECRET TIME|"targetText":"Bear"/);
 assert.equal(action(r,'crow-track-done',{hero:one}),null);
 for(let i=0;i<2;i++){r=action(r,'crow-check',{kindOf:'travel',skip:true});assert.ok(r);}
 r={...r,expedition:{...r.expedition,day:{...r.expedition.day,spent:1}}};
 r=action(r,'crow-camp-request');assert.ok(r);assert.equal(campPreview(r,proc(r)).trackPending,true);assert.equal(campPreview(r,proc(r)).canConfirm,false);
 assert.equal(action(r,'crow-confirm-camp',{requestId:uuid()}),null);
 r=action(r,'crow-camp-cancel');assert.ok(r);
 if(tier===3)assert.equal(action(r,'crow-track-done',{hero:one,decline:true}),null);
 r={...r,state:{...r.state,position:chosen}};r=action(r,'crow-track-done',{hero:one});assert.ok(r);assert.equal(proc(r).roles[0].trackEncounter.done,true);r=action(r,'crow-camp-request');assert.ok(r);assert.equal(campPreview(r,proc(r)).trackPending,undefined);r=action(r,'crow-camp-cancel');assert.ok(r);assert.equal(action(r,'crow-track-done',{hero:one}),null);assert.ok(validDayProcedure(proc(r)));
});

test('legacy saved unresolved tracker is migrated on explicit approval; no target identity guessed before approval',()=>{
 let {room:r,one}=setup();r=action(r,'crow-role',{hero:one,task:'track',stat:'mind',targetText:'Bear'});
 const {trackRequestId,...legacy}=proc(r).roles[0];r={...r,expedition:{...r.expedition,procedure:{...r.expedition.procedure,roles:[legacy]}}};
 assert.ok(validDayProcedure(proc(r)));assert.equal(action(r,'crow-role-roll',{hero:one},true,[],()=>{throw Error('legacy not approved')}),null);
 r=action(r,'crow-track-approval',{hero:one,targetText:'Bear',decision:'approved'});assert.ok(r);assert.ok(proc(r).roles[0].trackRequestId);assert.notEqual(proc(r).roles[0].trackRequestId,trackRequestId);
 assert.equal(action(r,'crow-role-roll',{hero:one,trackRequestId:undefined}),null);
 assert.ok(action(r,'crow-role-roll',{hero:one}));
});
