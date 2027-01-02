import assert from 'node:assert/strict';
import {changeCrowDay,validDayProcedure} from '../scripts/vtt-preview/crow-day-procedure.mjs';
import {expeditionView,readExpedition,emptyExpedition} from '../scripts/vtt-preview/expedition.mjs';
import {readStoredInventory} from '../scripts/vtt-preview/inventory.mjs';
import {crowOwnedTraits,readCrowTraitPurchases,crowTrait} from '../scripts/vtt-preview/crow-traits.mjs';
import {procedureEffects} from '../src/crowsProcedure.ts';
import {dawn} from '../src/crowsDay.ts';
const uuid=()=>crypto.randomUUID();
const cases=[{task:'shortcut',safe:'normalRoute',trait:'Travel: Orienteering',traitId:'trait-travel-2',gear:'compass',name:'Compass',stack:3},{task:'scoutShelter',safe:'scoutDanger',traitId:'trait-travel-1',gear:'spyglass',name:'Spyglass',stack:2}];
const cmd=(r,op,extra,master,controlled,random)=>changeCrowDay(r,{kind:'expedition',op,revision:r.state.revision,serial:expeditionView(r).procedure.serial,...extra},master,controlled,{random});
for(const spec of cases){
 assert.match(crowTrait(spec.traitId).description.en,/roll twice.*choose the result/);
 for(const variant of ['neither','traitOnly','gearOnly','both','otherHolder','safeBoth']){
  const a=uuid(),b=uuid(),instrument=uuid(),ration=uuid(),rationB=uuid();const trait=['traitOnly','both','otherHolder','safeBoth'].includes(variant);const gear=['gearOnly','both','otherHolder','safeBoth'].includes(variant);
  const holder=variant==='otherHolder'?b:a;
  const base={version:1,edition:'PT3',stamina:7,maxStamina:7,effort:2,maxEffort:2,speed:5,mind:2,agility:2,strength:1};
  const heroCards=[{id:a,name:'Ada',description:'',revision:0,crow:{...base,slotEntry1:ration,...(gear&&holder===a&&{slotEntry2:instrument}),...(trait&&spec.trait?{trait:spec.trait}:trait?{purchasedTraits:[spec.traitId],spentXP:500,xp:500,restedXP:500}:{})}},{id:b,name:'Bram',description:'',revision:0,crow:{...base,slotEntry1:rationB,...(gear&&holder===b&&{slotEntry2:instrument})}}];
  assert.equal(readCrowTraitPurchases(heroCards[0].crow),true);assert.deepEqual(crowOwnedTraits(heroCards[0].crow).map(t=>t.id),trait?[spec.traitId]:[]);
  const row=(id,holder,itemId,name,quantity,stack)=>({id,holder,name,quantity,gear:{width:1,stack,itemId,catalogue:name}});
  const entries=[row(ration,a,'crow-pt3-item-ration','Ration',2,6),row(rationB,b,'crow-pt3-item-ration','Ration',2,6),...(gear?[row(instrument,holder,'crow-pt3-item-'+spec.gear,spec.name,1,spec.stack)]:[])];
  const expedition={...emptyExpedition(),day:{...dawn},profiles:heroCards.map(({id})=>({id,away:false,pace:5,load:0,limit:10,color:'#ff947b'})),assets:[],stores:[]};
  let r={state:{mapMode:'crows',position:{q:0,r:0},revision:0},heroCards,inventory:{version:1,entries,receipts:[]},expedition,roster:{version:1,pets:[],cargo:[],members:[],vehicles:[],receipts:[]},cells:new Map([['0,0',{q:0,r:0,biome:'open_plains',height:1}]]),pois:new Map(),routes:[],marks:[],history:['0,0']};
  assert.ok(readStoredInventory(r.inventory,r.heroCards));
  const task=variant==='safeBoth'?spec.safe:spec.task;let calls=0;const sequence=[.3,.3,.8,.8];const random=()=>{assert.ok(calls<sequence.length);return sequence[calls++]};
  r=cmd(r,'crow-role',{hero:a,task,...(variant==='safeBoth'?{}:{stat:'mind'})},false,[heroCards[0]],random);assert.ok(r);assert.equal(calls,0);
  assert.equal(cmd(r,'crow-role-roll',{hero:a},false,[heroCards[1]],random),null);assert.equal(calls,0);
  const before=expeditionView(r).procedure;const done=cmd(r,'crow-role-roll',{hero:a},false,[heroCards[0]],random);assert.ok(done);
  const p=expeditionView(done).procedure,role=p.roles.find(x=>x.hero===a),guestA=expeditionView(done,[heroCards[0]]),guestB=expeditionView(done,[heroCards[1]]);
  assert.equal(role.tier,variant==='safeBoth'?3:1);assert.equal(calls,variant==='safeBoth'?0:2);if(variant!=='safeBoth'){assert.deepEqual(role.faces,[4,4]);assert.equal(role.total,10);}
  assert.equal(cmd(done,'crow-role-roll',{hero:a},false,[heroCards[0]],random),null);assert.equal(cmd(done,'crow-role-reset',{hero:a},true,[],random),null);
  assert.equal(calls,variant==='safeBoth'?0:2);assert.ok(validDayProcedure(p));const restored=readExpedition(JSON.parse(JSON.stringify(done.expedition)),done.heroCards);assert.deepEqual(restored.procedure.roles,JSON.parse(JSON.stringify(p.roles)));
  assert.equal(guestB.procedureRoles.length,0);assert.equal(guestB.procedure,undefined);assert.equal(guestA.procedureRoles.length,1);
  const effect=procedureEffects(p,2);if(variant!=='safeBoth')assert.equal(spec.task==='shortcut'?effect.lost:effect.campChecks,spec.task==='shortcut'?true:2);
  console.log(JSON.stringify({trait:spec.traitId,task,variant,eligible:trait&&gear&&holder===a&&variant!=='safeBoth',expectedRoleRolls:variant==='safeBoth'?0:trait&&gear&&holder===a?2:1,actualRoleRolls:calls/2,faces:role.faces??null,tier:role.tier,alternativeFaces:variant==='safeBoth'?null:[9,9],alternativeTier:variant==='safeBoth'?null:3,appliedEffect:spec.task==='shortcut'?{lost:effect.lost,guide:effect.guide}:{campChecks:effect.campChecks,shelter:effect.shelter},guestOwnFaces:guestA.procedureRoles[0].faces??null,guestOtherRoles:guestB.procedureRoles.length,repeatRejected:true,restored:true}));
 }
}
