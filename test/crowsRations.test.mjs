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

import {rationUnits,consumeRationUnits,splitRationStock} from '../scripts/vtt-preview/crow-packing.mjs';
import {procedureFor} from '../scripts/vtt-preview/crow-day-procedure.mjs';
const types=(r,id)=>r.heroCards.find(c=>c.id===id).crow;
const stock=(r,id)=>r.inventory.entries.find(x=>x.id===id);
const half=c=>Object.assign(c,{xp:3500,restedXP:3500,spentXP:3000,purchasedTraits:['trait-leverage-1','trait-leverage-4','trait-leverage-8']});
const hearty=r=>({...r,name:'Hearty ration',gear:{...r.gear,itemId:'crow-pt3-item-hearty-ration',catalogue:'Hearty ration'}});
const settle=r=>action(r,'crow-confirm-camp',{requestId:uuid()});
test('Hearty has exactly one extra selectable ordinary wound and a regular control; actual typed debit survives interruption and reload',()=>{
 let {room:r,one,two,ration,ration2}=setup();
 r.heroCards.slice(0,2).forEach(c=>Object.assign(c.crow,{wound1:1,wound2:1,wound3:1}));
 r.inventory.entries=r.inventory.entries.map(x=>x.id===ration?hearty(x):x);
 r=ready(r);r=action(r,'crow-camp-set',{field:'heartyWounds',value:[3],hero:one},false,[r.heroCards[0]]);assert.ok(r);
 assert.equal(action(r,'crow-camp-set',{field:'heartyWounds',value:[2],hero:one},false,[r.heroCards[1]]),null);
 r=action(r,'crow-camp-plan',{key:'camp:0:category',enabled:false});
 r=action(r,'crow-confirm-camp',{requestId:uuid()},true,[],()=>0);assert.equal(proc(r).rest.phase,'event');assert.equal(qty(r,ration),3);assert.equal(types(r,one).wound3,1);
 r=action(r,'crow-interrupt');r={...r,expedition:readExpedition(JSON.parse(JSON.stringify(r.expedition)),r.heroCards)};assert.ok(r.expedition);
 r=action(r,'crow-camp-request');r=action(r,'crow-camp-plan',{key:'all',enabled:false});
 r=settle(r);assert.ok(r);assert.equal(qty(r,ration),3);assert.equal(qty(r,ration2),3);
 assert.deepEqual([types(r,one).wound1,types(r,one).wound2,types(r,one).wound3],[0,1,0]);
 assert.deepEqual([types(r,two).wound1,types(r,two).wound2,types(r,two).wound3],[0,1,1]);
 assert.equal(proc(r).last.food,2);
});
test('Half Portions consumes actual half, keeps half packet through save, strong daily starvation requirement, ordinary counterpart full',()=>{
 let {room:r,one,two,ration,ration2}=setup();half(types(r,one));r=ready(r);
 assert.equal(campPreview(r,proc(r)).heroRows.find(h=>h.id===one).need,.5);
 r=settle(r);assert.ok(r);assert.equal(types(r,one).stamina,7);assert.notEqual(types(r,one).wound1,1);assert.equal(types(r,one).wound1,2);assert.equal(types(r,one).wound2,2);assert.equal(types(r,two).stamina,7);
 assert.deepEqual(stock(r,ration).rationUnits,[1,2,2,2]);assert.equal(rationUnits(stock(r,ration)),7);
 assert.equal(qty(r,ration2),3);assert.equal(proc(r).last.food,1.5);
 assert.equal(procedureFor(r,false,[r.heroCards[0]]).procedureRestLast.own[0].rations,.5);
 assert.ok(validDayProcedure(proc(r)));assert.ok(readStoredInventory(JSON.parse(JSON.stringify(r.inventory)),r.heroCards));
});
test('half packets split exact carried prefix and cargo suffix, nonfood cannot forge fractional stock',()=>{
 let {room:r,ration,feed}=setup();let row={...stock(r,ration),rationUnits:[1,2,1,2]};
 const split=splitRationStock(row,2,2);assert.deepEqual(split.taken.rationUnits,[1,2]);assert.deepEqual(split.remaining.rationUnits,[1,2]);
 assert.deepEqual(consumeRationUnits(row,2,3).rationUnits,undefined); // two half packets gone, full suffix untouched
 r.inventory.entries=r.inventory.entries.map(x=>x.id===feed?{...x,rationUnits:[1,2,2,2,2,2]}:x);
 assert.throws(()=>readStoredInventory(r.inventory,r.heroCards));
});
test('half fresh forage preserves a physical leftover and cannot claim it a second time after interrupted rest',()=>{
 let {room:r,one,ration}=setup();half(types(r,one));r.inventory.entries=r.inventory.entries.map(x=>x.id===ration?{...x,quantity:0}:x);
 r=action(r,'crow-role',{hero:one,task:'forage'});assert.ok(r);
 r=action(r,'crow-role-roll',{hero:one});assert.ok(r);
 r=ready(r);r=action(r,'crow-camp-plan',{key:'camp:0:category',enabled:false});r=action(r,'crow-confirm-camp',{requestId:uuid()},true,[],()=>0);assert.ok(r);
 assert.equal(proc(r).rest.phase,'event');const stockHalf=()=>r.inventory.entries.filter(x=>x.holder===one&&x.gear?.itemId==='crow-pt3-item-ration').reduce((n,x)=>n+rationUnits(x),0);
 assert.equal(stockHalf(),1);assert.equal(proc(r).roles.find(x=>x.hero===one).claimed,1);
 r=action(r,'crow-interrupt');r=action(r,'crow-camp-request');r=action(r,'crow-camp-plan',{key:'all',enabled:false});r=settle(r);assert.ok(r);assert.equal(stockHalf(),1);assert.equal(types(r,one).stamina,7);
});
test('legacy Russian ration aliases retain valid fractional saved stock',()=>{
 let {room:r,one,ration}=setup();half(types(r,one));r.inventory.entries=r.inventory.entries.map(x=>x.id===ration?{...x,name:'Рацион',gear:{width:1,stack:6,catalogue:'Рацион'}}:x);
 assert.ok(readStoredInventory(r.inventory,r.heroCards));r=ready(r);r=settle(r);assert.ok(r);assert.equal(rationUnits(stock(r,ration)),7);
 assert.ok(readStoredInventory(JSON.parse(JSON.stringify(r.inventory)),r.heroCards));
});
test('tracked overland two rests in same calendar day count half plus half as daily full ration without new hunger',()=>{
 let {room:r,one,ration}=setup();half(types(r,one));r.expedition.clock=true;r.calendar={mode:'date-time',date:{year:100,month:1,day:1},time:'00:00'};
 delete types(r,one).wound2;delete types(r,one).wound3;
 r=ready(r);r=action(r,'crow-camp-plan',{key:'all',enabled:false});r=settle(r);assert.ok(r);
 const count=()=>Object.entries(types(r,one)).filter(([k,v])=>/^wound\d+$/.test(k)&&v===2).length;
 assert.equal(r.calendar.date.day,1);assert.equal(count(),0);assert.equal(rationUnits(stock(r,ration)),7);
 r=ready(r);r=action(r,'crow-camp-plan',{key:'all',enabled:false});r=action(r,'crow-camp-set',{field:'afterThreeDT',value:true});r=settle(r);assert.ok(r);
 assert.equal(r.calendar.date.day,1);assert.equal(count(),0);assert.equal(rationUnits(stock(r,ration)),6);assert.equal(proc(r).last.dailyFood[one],2);
});
test('Half Portions can elect full Hearty portion for additional wound; default half does not duplicate bonus',()=>{
 let {room:r,one,ration}=setup();half(types(r,one));r.inventory.entries=r.inventory.entries.map(x=>x.id===ration?hearty(x):x);types(r,one).wound2=1;types(r,one).wound3=1;
 r=ready(r);const plan=campPreview(r,proc(r)).heroRows.find(h=>h.id===one);assert.equal(plan.need,.5);assert.equal(plan.meal.hearty,1);assert.deepEqual(plan.heartyWounds,[]);
 assert.equal(plan.canFullRation,true);r=action(r,'crow-camp-set',{hero:one,field:'fullRation',value:true},false,[r.heroCards[0]]);assert.ok(r);
 assert.equal(campPreview(r,proc(r)).heroRows.find(h=>h.id===one).need,1);
 r=settle(r);assert.ok(r);assert.equal(rationUnits(stock(r,ration)),6);assert.equal(proc(r).last.meals[one].healed,1);
});
test('previous known partial calendar day is not dropped if clock advances before next rest',()=>{
 let {room:r,one,ration}=setup();half(types(r,one));r.expedition.clock=true;r.calendar={mode:'date-time',date:{year:100,month:1,day:1},time:'00:00'};
 delete types(r,one).wound2;delete types(r,one).wound3;
 r=ready(r);r=action(r,'crow-camp-plan',{key:'all',enabled:false});r=settle(r);assert.ok(r);
 r.calendar={...r.calendar,date:{year:100,month:1,day:2},time:'12:00'};
 r=ready(r);r=action(r,'crow-camp-plan',{key:'all',enabled:false});r=settle(r);assert.ok(r);
 const count=()=>Object.entries(types(r,one)).filter(([k,v])=>/^wound\d+$/.test(k)&&v===2).length;
 assert.equal(count(),1);assert.equal(rationUnits(stock(r,ration)),6);assert.equal(proc(r).last.dailyFoodDay,proc(r).last.endedDay);
});
import {nextRoom} from '../scripts/vtt-preview/room-model.mjs';
import {readCrowPortable} from '../scripts/vtt-preview/crow-portable.mjs';
test('actual half packet transfer to other PC then stash preserves total units and portable validation',async()=>{
 let {room:r,one,two,ration}=setup();half(types(r,one));r=ready(r);r=settle(r);assert.ok(r);assert.equal(rationUnits(stock(r,ration)),7);
 const move=async(entryId,holder,requestId=uuid())=>nextRoom(r,{kind:'inventory-transfer',entryId,holder,quantity:1,requestId,revision:r.state.revision},true,{sharedHeroControl:true});
 const taken=uuid();r=await move(ration,two,taken);assert.ok(r);assert.equal(rationUnits(stock(r,ration)),6);assert.deepEqual(stock(r,taken).rationUnits,[1]);assert.equal(rationUnits(stock(r,taken)),1);
 const owner=r.heroCards.find(c=>c.id===two);const bundle={schema:'hexcrawl-crows-hero',version:1,edition:'PT3',hero:{name:owner.name,description:owner.description,crow:owner.crow},items:r.inventory.entries.filter(x=>x.holder===two&&x.quantity).map(({holder,...x})=>x),pets:[],cargo:[]};
 assert.ok(readCrowPortable(bundle));assert.deepEqual(readCrowPortable(bundle).items.find(x=>x.id===taken).rationUnits,[1]);
 const stash=uuid();r=await nextRoom(r,{kind:'expedition',op:'store',storeId:stash,name:'Local',revision:r.state.revision},true,{sharedHeroControl:true});assert.ok(r);
 r=await move(taken,stash);assert.ok(r);assert.equal(stock(r,taken).holder,stash);assert.deepEqual(stock(r,taken).rationUnits,[1]);
 r={...r,inventory:readStoredInventory(JSON.parse(JSON.stringify(r.inventory)),[...r.heroCards,...r.expedition.stores])};assert.deepEqual(stock(r,taken).rationUnits,[1]);
 r=await move(taken,one);assert.ok(r);assert.equal(rationUnits(stock(r,taken))+rationUnits(stock(r,ration)),7);
});

test('legacy boolean day meal is satiation only; no guessed hearty wound or second debit',()=>{
 let {room:r,one,ration}=setup();r.inventory.entries=r.inventory.entries.map(x=>x.id===ration?hearty(x):x);types(r,one).wound2=1;types(r,one).wound3=1;
 r=ready(r);r={...r,expedition:{...r.expedition,procedure:{...proc(r),dayMeals:[one]}}};assert.ok(validDayProcedure(proc(r)));
 const pre=campPreview(r,proc(r)).heroRows.find(x=>x.id===one);assert.equal(pre.meal.hearty,0);assert.equal(pre.used.length,0);assert.deepEqual(pre.heartyWounds,[]);
 r=settle(r);assert.ok(r);assert.equal(qty(r,ration),4);assert.deepEqual([types(r,one).wound1,types(r,one).wound2,types(r,one).wound3],[0,1,1]);
});

import {readStoredRoster} from "../scripts/vtt-preview/roster.mjs";
test('oversize legacy catalogue with reserved cargo must not provide free half',()=>{
 let {room:r,one,ration,pet}=setup();half(types(r,one));r.inventory.entries=r.inventory.entries.map(x=>x.id===ration?{...x,quantity:501,gear:{width:1,stack:6,catalogue:'Рацион'}}:x);r.roster.cargo=[{entryId:ration,quantity:2,petId:pet,stackSize:6,slotsPerStack:1}];
 assert.ok(readStoredInventory(r.inventory,r.heroCards));assert.ok(readStoredRoster(r.roster,r.heroCards));r=ready(r);r=settle(r);assert.ok(r);assert.notEqual(types(r,one).stamina,7);assert.equal(qty(r,ration),501);
});

test('same-date daily half credit should survive temporary absence from party',async()=>{
 let {room:r,one}=setup();half(types(r,one));r.expedition.clock=true;r.calendar={mode:'date-time',date:{year:100,month:1,day:1},time:'00:00'};
 r=ready(r);r=action(r,'crow-camp-plan',{key:'all',enabled:false});r=settle(r);assert.ok(r);assert.equal(proc(r).last.dailyFood[one],1);
 r=await nextRoom(r,{kind:'expedition',op:'hero',hero:one,fields:{away:true},revision:r.state.revision},true,{sharedHeroControl:true});assert.ok(r);
 r=ready(r);r=action(r,'crow-camp-plan',{key:'all',enabled:false});r=action(r,'crow-camp-set',{field:'afterThreeDT',value:true});r=settle(r);assert.ok(r);
 assert.equal(r.calendar.date.day,1);assert.equal(proc(r).last.dailyFood[one],1);
});
test('paid interrupted half meal persists in daily ledger if owner goes to base before replacement',async()=>{
 let {room:r,one}=setup();half(types(r,one));r.expedition.clock=true;r.calendar={mode:'date-time',date:{year:100,month:1,day:1},time:'00:00'};
 r=ready(r);r=action(r,'crow-camp-plan',{key:'camp:0:category',enabled:false});r=action(r,'crow-confirm-camp',{requestId:uuid()},true,[],()=>0);assert.ok(r);assert.equal(proc(r).rest.phase,'event');r=action(r,'crow-interrupt');assert.ok(r);
 r=await nextRoom(r,{kind:'expedition',op:'hero',hero:one,fields:{away:true},revision:r.state.revision},true,{sharedHeroControl:true});assert.ok(r);
 r=action(r,'crow-camp-request');r=action(r,'crow-camp-plan',{key:'all',enabled:false});r=settle(r);assert.ok(r);assert.equal(proc(r).last.dailyFood[one],1);
});
test('private rest display previews actual meal and ordinary wound recovery; interruption reports paid food without recovery',()=>{
 let {room:r,one,two,ration}=setup();half(types(r,one));r.inventory.entries=r.inventory.entries.map(x=>x.id===ration?hearty(x):x);types(r,one).wound2=1;types(r,one).wound3=1;
 r=ready(r);r=action(r,'crow-camp-set',{hero:one,field:'fullRation',value:true},false,[r.heroCards[0]]);assert.ok(r);
 const own=procedureFor(r,false,[r.heroCards[0]]).procedureRest.own;assert.equal(own.length,1);assert.equal(own[0].meal.hearty,2);assert.equal(own[0].recoveryWounds,2);
 r=action(r,'crow-camp-plan',{key:'camp:0:category',enabled:false});r=action(r,'crow-confirm-camp',{requestId:uuid()},true,[],()=>0);assert.ok(r);
 assert.equal(types(r,one).wound1,1);assert.equal(types(r,one).wound2,1);assert.equal(proc(r).rest.phase,'event');
 r=action(r,'crow-interrupt');assert.ok(r);
 const paused=procedureFor(r,false,[r.heroCards[0]]);assert.deepEqual(paused.procedureRestInterrupted.own,[{id:one,name:'Мира',paid:1,provided:0}]);assert.equal(paused.procedureRestLast,undefined);
 assert.ok(!JSON.stringify(paused.procedureRestInterrupted).includes(two));
 r=action(r,'crow-camp-request');r=action(r,'crow-camp-plan',{key:'all',enabled:false});r=settle(r);assert.ok(r);
 const completed=procedureFor(r,false,[r.heroCards[0]]);assert.equal(completed.procedureRestInterrupted,undefined);assert.equal(completed.procedureRestLast.own[0].recoveryWounds,2);
});
test('rest summary total includes real automatically removed starvation and exhaustion wounds',()=>{
 let {room:r,one}=setup();r=ready(r);
 const planned=procedureFor(r,false,[r.heroCards[0]]).procedureRest.own[0];
 assert.equal(planned.recoveryWounds,3);assert.deepEqual(planned.recoveryBreakdown,{ordinary:1,hunger:1,exhaustion:1});
 r=settle(r);assert.ok(r);
 const receipt=procedureFor(r,false,[r.heroCards[0]]).procedureRestLast.own[0];
 assert.equal(receipt.recoveryWounds,3);assert.deepEqual(receipt.recoveryBreakdown,{ordinary:1,hunger:1,exhaustion:1});
});
