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
const action=(r,op,extra={},master=true,controlled=[],random=()=>.9)=>changeCrowDay(r,{kind:'expedition',op,revision:r.state.revision,serial:proc(r).serial,...extra},master,controlled,{random});
const qty=(r,id)=>r.inventory.entries.find(x=>x.id===id).quantity;

import {crowOwnedTraits,readCrowTraitPurchases} from '../scripts/vtt-preview/crow-traits.mjs';
function prepare(variant){
 const {room,one,two}=setup();
 room.heroCards[0].crow={...room.heroCards[0].crow,agility:2,...(variant==='none'?{}:{trait:'Travel: Foraging Expert'}),...(variant==='stack'?{purchasedTraits:['trait-travel-6','trait-travel-9'],xp:3000,restedXP:3000,spentXP:2500}:{})};
 room.heroCards[1].crow={...room.heroCards[1].crow,agility:2};
 assert.deepEqual(crowOwnedTraits(room.heroCards[0].crow).map(t=>t.id),variant==='none'?[]:variant==='stack'?['trait-travel-3','trait-travel-6','trait-travel-9']:['trait-travel-3']);
 assert.equal(readCrowTraitPurchases(room.heroCards[0].crow),true);
 return {room,one,two};
}
const rationTotal=(r,h)=>r.inventory.entries.filter(x=>x.holder===h&&x.gear?.itemId==='crow-pt3-item-ration').reduce((n,x)=>n+x.quantity,0);
for(const scenario of [{task:'forage',random:.55,tier:3,base:1},{task:'hunt',random:.1,tier:1,base:0},{task:'hunt',random:.55,tier:2,base:4},{task:'hunt',random:.99,tier:3,base:18}]){
 for(const variant of ['none','expert','stack']){
  let {room:r,one,two}=prepare(variant);
  for(const hero of [one,two]){const next=action(r,'crow-role',{hero,task:scenario.task,...(scenario.task==='hunt'&&{stat:'agility'})},false,[r.heroCards.find(c=>c.id===hero)]);assert.ok(next);r=next;}
  r=action(r,'crow-roles-all',{},true,[],()=>scenario.random);assert.ok(r);
  const a=proc(r).roles.find(x=>x.hero===one),b=proc(r).roles.find(x=>x.hero===two);
  assert.equal(a.tier,scenario.tier);assert.equal(b.tier,scenario.tier);
  const owned=crowOwnedTraits(r.heroCards[0].crow).map(t=>t.id);
  const publicA=expeditionView(r,[r.heroCards[0]]).procedureRoles,publicB=expeditionView(r,[r.heroCards[1]]).procedureRoles;
  assert.equal(publicA.length,1);assert.equal(publicB.length,1);
  const actual=a.task==='forage'?1:a.food??0,actualB=b.task==='forage'?1:b.food??0;
  assert.equal(actual,scenario.base);assert.equal(actualB,scenario.base);
  const parts=a.parts??0;assert.equal(parts,scenario.task==='hunt'&&scenario.tier===3?6:0);
  let claimResults=[];
  if(scenario.base>0){
   const quantity=Math.min(scenario.base,6),cmd={hero:one,holder:one,yield:'food',quantity,requestId:uuid()};
   assert.equal(action(r,'crow-role-claim',cmd,false,[r.heroCards[0]]),null);
   const before=rationTotal(r,one),other=rationTotal(r,two);
   const packed=action(r,'crow-role-claim',cmd);assert.ok(packed);
   assert.equal(rationTotal(packed,one),before+quantity);assert.equal(rationTotal(packed,two),other);
   assert.equal(action(packed,'crow-role-claim',cmd),null);
   assert.ok(readExpedition(packed.expedition,packed.heroCards));
   assert.deepEqual(readStoredInventory(packed.inventory,packed.heroCards),packed.inventory);
   if(scenario.base<=6){
    const extra=action(packed,'crow-role-claim',{...cmd,quantity:1,requestId:uuid()});
    const feed=action(packed,'crow-role-claim',{...cmd,yield:'feed',quantity:1,requestId:uuid()});
    const restock=action(packed,'crow-role-claim',{...cmd,yield:'food',quantity:1,requestId:uuid()});
    assert.equal(extra,null);assert.equal(feed,null);assert.equal(restock,null);
   }
   claimResults=[before,rationTotal(packed,one),rationTotal(packed,two)];
  }
  console.log(JSON.stringify({variant,owned,task:scenario.task,tier:scenario.tier,base:scenario.base,expectedExtra:scenario.base>0?(variant==='stack'?2:variant==='expert'?1:0):0,actual,control:actualB,parts,claimResults,ownerClaim:false}));
 }
}
