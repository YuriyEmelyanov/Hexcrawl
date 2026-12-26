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

test('ordinary recovery preserves item damage and does not restore an unfed hero',()=>{
 let {room:r,one,two,ration,ration2}=setup();const armor=uuid();
 r.heroCards[0].crow.slotEntry1=armor;
 r.inventory.entries.push({id:armor,holder:one,name:'Light armor',quantity:1,gear:{width:2,stack:1,itemId:'crow-pt3-item-light-armor',catalogue:'Light armor',defenseRemaining:1}});
 r.inventory.entries=r.inventory.entries.map(x=>x.id===ration2?{...x,quantity:0}:x);
 r.expedition.clock=true;r.calendar={mode:'date-time',date:{year:100,month:12,day:31},time:'21:00'};
 r=ready(r);r=action(r,'crow-camp-plan',{key:'all',enabled:false});
 assert.ok(campPreview(r,proc(r)).canConfirm);
 const done=action(r,'crow-confirm-camp',{requestId:uuid()});assert.ok(done);
 assert.equal(done.heroCards.find(c=>c.id===one).crow.stamina,7);
 assert.equal(done.heroCards.find(c=>c.id===two).crow.stamina,3);
 assert.equal(done.inventory.entries.find(x=>x.id===armor).gear.defenseRemaining,1);
 assert.equal(qty(done,ration),3);assert.equal(qty(done,ration2),0);
 console.log('ordinary: eligible stamina 3->7, ineligible 3->3, armor AD 1 unchanged, owned ration 4->3; unfed ration remains zero');
});
