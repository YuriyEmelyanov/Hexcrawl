import test from 'node:test';import assert from 'node:assert/strict';
import {changeCrowDay,validDayProcedure,prepareCrowTravelDay,thisWayEligible} from '../scripts/vtt-preview/crow-day-procedure.mjs';
import {expeditionView,readExpedition,emptyExpedition} from '../scripts/vtt-preview/expedition.mjs';
import {emptyProcedure,procedureEffects} from '../src/crowsProcedure.ts';import {dawn} from '../src/crowsDay.ts';import {pace} from '../src/expedition.ts';
const uuid=()=>crypto.randomUUID();
function fixture({lost=false,dual=false,trait=true,gear='own'}={}){
 const hero=uuid(),other=uuid(),instrument=uuid(),stash=uuid(),traits=trait?['trait-travel-1','trait-travel-4','trait-travel-7','trait-travel-11',...(dual?['trait-travel-2']:[])]:dual?['trait-travel-2']:[];
 const base={version:1,edition:'PT3',stamina:7,maxStamina:7,effort:2,maxEffort:2,speed:5,mind:2,agility:2,strength:1};
 const cards=[{id:hero,name:'Ada',revision:0,description:'',crow:{...base,purchasedTraits:traits,spentXP:trait?(dual?5500:5000):dual?500:0,xp:6000,restedXP:6000,...(gear==='own'&&{slotEntry2:instrument})}},{id:other,name:'Bram',revision:0,description:'',crow:{...base,...(gear==='other'&&{slotEntry2:instrument})}}];
 const entries=gear==='none'?[]:[{id:instrument,holder:gear==='own'?hero:gear==='other'?other:stash,name:'Compass',quantity:1,gear:{width:1,stack:3,itemId:'crow-pt3-item-compass',catalogue:'Compass'}}];
 const room={state:{mapMode:'crows',position:{q:0,r:0},revision:0},heroCards:cards,inventory:{version:1,entries,receipts:[]},expedition:{...emptyExpedition(),day:{...dawn},profiles:cards.map(c=>({id:c.id,away:false,pace:5,load:0,limit:10,color:'#ff947b'})),stores:gear==='remote'?[{id:stash,owner:'',name:'Remote',location:{q:1,r:0}}]:[],procedure:emptyProcedure(2),...(lost&&{navigation:{lost:true,sinceSerial:1}})},roster:{version:1,pets:[],cargo:[],members:[],vehicles:[],receipts:[]},cells:new Map([['0,0',{q:0,r:0,biome:'open_plains',height:1}]]),pois:new Map(),routes:[],marks:[],history:['0,0']};return {room,hero,other};
}
const row=r=>r.expedition.procedure.roles[0],own=r=>[r.heroCards[0]],other=r=>[r.heroCards[1]];
const op=(r,op,extra={},master=true,controlled=[],random=()=>.99)=>changeCrowDay(r,{op,revision:r.state.revision,serial:r.expedition.procedure.serial,...extra},master,controlled,{random});
const assign=(r,hero,task)=>op(r,'crow-role',{hero,task,...(task==='normalRoute'?{}:{stat:'mind'})},false,own(r));
const toggle=(r,hero,enabled=true)=>op(r,'crow-role-this-way',{hero,roleRequestId:row(r).roleRequestId,enabled},false,own(r));
const roll=(r,hero,random)=>op(r,'crow-role-roll',{hero,roleRequestId:row(r).roleRequestId},false,own(r),random);
const bonus=r=>expeditionView(r).thisWayBonus??0;
const publicPlan=r=>[own,other].map(f=>expeditionView(r,f(r)));
for(const task of ['shortcut','secretPath','normalRoute'])for(const [tier,face] of [[1,.2],[2,.5],[3,.9]])test('This Way '+task+' actual tier '+tier,()=>{
 let {room:r,hero}=fixture();r=assign(r,hero,task);assert.ok(r);assert.equal(thisWayEligible(r,hero),true);r=toggle(r,hero);assert.ok(r);let dice=0;r=roll(r,hero,()=>{dice++;return face});assert.ok(r);assert.equal(dice,task==='normalRoute'?0:2);assert.equal(bonus(r),task==='normalRoute'||tier===1?0:1);assert.equal(!!row(r).thisWayAward,task!=='normalRoute'&&tier!==1);assert.ok(validDayProcedure(r.expedition.procedure));assert.equal(expeditionView(r,own(r)).procedureRoles[0].thisWayAward,undefined);assert.equal(expeditionView(r,other(r)).thisWayBonus,undefined);assert.equal(roll(r,hero,()=>{throw Error('repeated roll')}),null);
 const restored=readExpedition(JSON.parse(JSON.stringify(r.expedition)),r.heroCards);assert.deepEqual(restored.procedure.roles,JSON.parse(JSON.stringify(r.expedition.procedure.roles)));
});
for(const [name,opts] of [['no trait',{trait:false}],['no compass',{gear:'none'}],['other holder',{gear:'other'}],['remote stash',{gear:'remote'}]])test(name+' cannot opt in or earn bonus',()=>{
 let {room:r,hero}=fixture(opts);r=assign(r,hero,'shortcut');assert.ok(r);assert.equal(toggle(r,hero),null);r=roll(r,hero,()=>.99);assert.ok(r);assert.equal(bonus(r),0);
});
test('no opt-in, explicit off, stale intent replacement, and foreign actor cannot award',()=>{
 let {room:r,hero}=fixture();r=assign(r,hero,'shortcut');assert.ok(r);assert.equal(op(r,'crow-role-this-way',{hero,roleRequestId:row(r).roleRequestId,enabled:true},false,other(r)),null);
 const originalId=row(r).roleRequestId;const without=roll(r,hero,()=>.99);assert.ok(without);assert.equal(bonus(without),0);
 r=toggle(r,hero);assert.ok(r);assert.equal(op(r,'crow-role-roll',{hero,roleRequestId:originalId},false,own(r),()=>{throw Error('stale')}),null);
 r=toggle(r,hero,false);assert.ok(r);r=roll(r,hero,()=>.99);assert.ok(r);assert.equal(bonus(r),0);
});
for(const task of ['shortcut','normalRoute'])for(const [tier,face] of [[1,.2],[2,.5],[3,.9]])test('prior Lost '+task+' actual recovery tier '+tier+' confidential',()=>{
 let {room:r,hero}=fixture({lost:true});r=assign(r,hero,task);r=toggle(r,hero);assert.ok(r);const intent=publicPlan(r);r=roll(r,hero,()=>face);assert.ok(r);assert.equal(r.expedition.navigation.recovery.tier,tier);assert.equal(bonus(r),tier===3?1:0);assert.equal(r.expedition.navigation.lost,tier!==3);assert.equal(expeditionView(r,own(r)).procedureRoles[0].thisWayAward,undefined);assert.equal(expeditionView(r,own(r)).thisWayBonus,undefined);assert.equal(expeditionView(r,other(r)).thisWayBonus,undefined);assert.equal(publicPlan(r)[0].roleGuide,intent[0].roleGuide);
});
for(const lost of [false,true])for(const index of [0,1])test('dual frozen choice '+index+' prior lost '+lost+' survives equipment transfer',()=>{
 let {room:r,hero}=fixture({lost,dual:true});r=assign(r,hero,'shortcut');r=toggle(r,hero);let dice=0;r=roll(r,hero,()=>[.3,.3,.8,.8][dice++]);assert.ok(r);assert.equal(dice,4);assert.equal(bonus(r),0);assert.equal(row(r).thisWayAtTest,true);const choiceId=row(r).roleChoice.id;
 r={...r,inventory:{...r.inventory,entries:[]}};assert.equal(thisWayEligible(r,hero),false);r=op(r,'crow-role-choose',{hero,choiceId,index},true,[],()=>{throw Error('rerolled')});assert.ok(r);assert.equal(bonus(r),index?1:0);assert.equal(op(r,'crow-role-choose',{hero,choiceId,index}),null);assert.ok(validDayProcedure(r.expedition.procedure));
});
test('actual GM daily range +1, guest projection same between success/failure, no public attribution',()=>{
 let {room:r,hero}=fixture();r=assign(r,hero,'secretPath');r=toggle(r,hero);const failed=roll(r,hero,()=>.2),success=roll(r,hero,()=>.9);assert.ok(failed&&success);assert.deepEqual(publicPlan(failed),publicPlan(success));assert.equal(bonus(success),1);assert.equal(expeditionView(success).roleGuide,1);assert.equal(pace(expeditionView(success)).day.total,pace(expeditionView(failed)).day.total+1);
});
test('GM correction of frozen single role re-evaluates award, actual next day clears',async()=>{
 let {room:r,hero}=fixture();r=assign(r,hero,'secretPath');r=toggle(r,hero);r=roll(r,hero,()=>.9);assert.equal(bonus(r),1);
 r=op(r,'crow-role-override',{hero,tier:1});assert.ok(r);assert.equal(bonus(r),0);r=op(r,'crow-role-override',{hero,tier:3});assert.ok(r);assert.equal(bonus(r),1);
 const {changeExpedition}=await import('../scripts/vtt-preview/expedition.mjs');const e=changeExpedition(r,{op:'rest',revision:r.state.revision},undefined,()=>true);assert.ok(e);assert.equal(bonus({...r,expedition:e}),0);
});

test('actual travel beyond public cap gives a neutral continuation cue then blocks at real exhaustion',async()=>{
 const {candidateRoom,nextRoom,roomView}=await import('../scripts/vtt-preview/room-model.mjs'),{regionFixture}=await import('./helpers/region-fixture.mjs');
 const {room:parts,hero}=fixture(),map=regionFixture();map.ui.crowsEnabled=true;map.map.roads=[];map.map.rivers=[];map.map.crossings=[];map.map.biomeOverrideByHexKey={};
 let r={...candidateRoom({save:map,position:{q:2,r:0},routes:[],marks:[],connectedOverview:true,pois:[]},new Set()),heroCards:parts.heroCards,inventory:parts.inventory,expedition:{...parts.expedition,clock:true},roster:parts.roster};
 r=assign(r,hero,'secretPath');r=toggle(r,hero);r=roll(r,hero,()=>.9);assert.ok(r);assert.equal(bonus(r),1);
 for(const actor of [own,other])assert.equal(expeditionView(r,actor(r)).movementAvailable,undefined);
 const move=async(r,dir)=>{const proposed=await nextRoom(r,{kind:'propose-route',revision:r.state.revision,route:[dir]},false);assert.ok(proposed);const arrived=await nextRoom(proposed,{kind:'confirm',revision:proposed.state.revision},true,{sharedHeroControl:true,random:()=>.99});assert.ok(arrived);return arrived;};
 r=await move(r,3);assert.equal(r.expedition.day.spent,1);assert.equal(expeditionView(r,own(r)).movementAvailable,undefined);
 r=await move(r,3);assert.equal(r.expedition.day.spent,2);for(const actor of [own,other]){const v=expeditionView(r,actor(r));assert.equal(pace(v).day.left,0);assert.equal(v.movementAvailable,true);assert.equal(v.movementExhausted,undefined);assert.equal(v.thisWayBonus,undefined);assert.equal(v.roleGuide,0);}
 assert.notEqual(roomView(r,false).crowRange.exhausted,true);
 r=await move(r,0);assert.equal(r.expedition.day.spent,3);for(const actor of [own,other]){const v=expeditionView(r,actor(r));assert.equal(v.movementAvailable,undefined);assert.equal(v.movementExhausted,true);}
 assert.equal(roomView(r,false).crowRange.exhausted,true);assert.equal(await nextRoom(r,{kind:'propose-route',revision:r.state.revision,route:[0]},false),null);assert.equal(bonus(r),1);
});

test('lost recovery uses actual Mind test, not the public risky intent tier; Ref correction is authoritative',()=>{
 let {room:r,hero}=fixture({lost:true});r.heroCards[0].crow={...r.heroCards[0].crow,agility:0,mind:3};r=op(r,'crow-role',{hero,task:'shortcut',stat:'agility'},false,own(r));r=toggle(r,hero);r=roll(r,hero,()=>.6);assert.ok(r);assert.equal(row(r).tier,2);assert.equal(r.expedition.navigation.recovery.tier,3);assert.equal(bonus(r),1);
 r=op(r,'crow-navigation-override',{tier:2});assert.ok(r);assert.equal(bonus(r),0);assert.equal(r.expedition.navigation.lost,true);r=op(r,'crow-navigation-override',{tier:3});assert.ok(r);assert.equal(bonus(r),1);
});
test('committed award persists after equipment transfer and attendance toggles, not replayed',async()=>{
 const {changeExpedition}=await import('../scripts/vtt-preview/expedition.mjs');let {room:r,hero}=fixture();r=assign(r,hero,'secretPath');r=toggle(r,hero);r=roll(r,hero,()=>.9);assert.ok(r);assert.equal(bonus(r),1);r={...r,inventory:{...r.inventory,entries:[]}};
 for(const away of [true,false]){const e=changeExpedition(r,{op:'hero',hero,fields:{away},revision:r.state.revision},undefined,()=>true);assert.ok(e);r={...r,expedition:e};assert.equal(bonus(r),1);}
 assert.equal(roll(r,hero,()=>{throw Error('repeated roll')}),null);assert.equal(toggle(r,hero),null);
 const forged={...r.expedition.procedure,roles:[{...row(r),thisWayAtTest:undefined}]};assert.equal(validDayProcedure(forged),false);
});

test('malformed stored day cannot import two This Way awards from distinct guides',()=>{
 let {room:r,hero,other:second}=fixture();r=assign(r,hero,'secretPath');r=toggle(r,hero);r=roll(r,hero,()=>.9);assert.ok(r);assert.equal(bonus(r),1);
 const p=r.expedition.procedure,forged={...p,roles:[row(r),{...row(r),hero:second,roleRequestId:uuid()}]};
 assert.equal(validDayProcedure(forged),false);assert.throws(()=>readExpedition({...r.expedition,procedure:forged},r.heroCards),/Invalid expedition/);
 assert.equal(procedureEffects(forged,1,undefined,true).guide,1);
});
