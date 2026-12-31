import test from 'node:test';
import assert from 'node:assert/strict';
import {changeCrowDay,campPreview,validDayProcedure,clearLocalMiasma,procedureFor} from '../scripts/vtt-preview/crow-day-procedure.mjs';
import {expeditionView,emptyExpedition,readExpedition} from '../scripts/vtt-preview/expedition.mjs';
import {readStoredHeroAccess,changeHeroAccess,assignedHeroView} from '../scripts/vtt-preview/hero-access.mjs';
import {readCrow} from '../src/crowsHero.ts';
import {changeCrowSheet,applyHeroCardAction,readStoredHeroCards} from '../src/vttHeroCards.ts';
import {miasmaBit,hasMiasma,miasmaEdgeCount,miasmaPair,miasmaDetail,miasmaSheetStatus,normalizeMiasma,useMiasmaEdges} from '../src/crowsMiasma.ts';
import {dawn} from '../src/crowsDay.ts';
import {roomView} from '../scripts/vtt-preview/room-model.mjs';
const uuid=()=>crypto.randomUUID();
const setup=(extra={},otherExtra={})=>{
 const one=uuid(),two=uuid(),player=uuid(),ration=uuid(),ration2=uuid(),knife=uuid();
 const base={version:1,edition:'PT3',stamina:3,maxStamina:7,effort:1,maxEffort:2,speed:5,mind:0,agility:1,strength:1,xp:0,level:1,restedXP:0};
 const heroCards=[{id:one,name:'Dora',description:'',revision:0,crow:{...base,slotEntry1:ration,slotEntry2:knife,...extra}},
 {id:two,name:'Mara',description:'',revision:0,crow:{...base,slotEntry1:ration2,...otherExtra}}];
 const row=(id,holder,itemId,name,quantity,stack)=>({id,holder,name,quantity,gear:{width:1,stack,itemId,catalogue:name}});
 const entries=[row(ration,one,'crow-pt3-item-ration','Ration',4,6),row(ration2,two,'crow-pt3-item-ration','Ration',4,6),row(knife,one,'crow-pt3-item-knife','Knife',1,2)];
 const expedition={...emptyExpedition(),day:{...dawn},profiles:heroCards.map(({id})=>({id,away:false,pace:5,load:0,limit:10,color:'#ff947b'})),assets:[],stores:[]};
 const room={state:{mapMode:'crows',position:{q:0,r:0},revision:0},heroCards,heroAccess:{revision:1,players:[{id:player,name:'player',digest:'a'.repeat(64)}],assignments:{[one]:player,[two]:player}},inventory:{version:1,entries,receipts:[]},expedition,roster:{version:1,pets:[],cargo:[],members:[],vehicles:[],receipts:[]},cells:new Map([['0,0',{q:0,r:0,biome:'open_plains',height:1}]]),pois:new Map(),routes:[],marks:[],history:['0,0']};
 return {room,one,two,player,ration,ration2,knife};
};
const proc=r=>expeditionView(r).procedure;
const action=(r,op,extra={},random=()=>0)=>changeCrowDay(r,{kind:'expedition',op,revision:r.state.revision,serial:proc(r).serial,...extra},true,[],{random});
const qty=(r,id)=>r.inventory.entries.find(x=>x.id===id).quantity;
const rolls=(...vals)=>()=>vals.shift()??0;
const start=(r)=>{r=action(r,'crow-camp-request');r=action(r,'crow-camp-plan',{key:'camp:0',enabled:false});return r;};
const confirm=(r,random=()=>.5)=>action(r,'crow-confirm-camp',{requestId:uuid()},random);
const crow=(r,id)=>r.heroCards.find(c=>c.id===id).crow;
test('13+ requires explicit permanent transfer, then atomically clears effects, cruelty, restores Effort and revokes guest assignments; permanent state survives restore and blocks reassignment',async()=>{
 let {room:r,one,two,player}=setup({cruelty:11,miasmaMask:miasmaBit(1)|miasmaBit(2)|miasmaBit(6)});
 r=start(r);r=confirm(r,rolls(0,0,.5,.5,.99));
 assert.ok(proc(r).camp.resist[one].effect>=13);assert.equal(proc(r).rest.phase,'miasma');
 assert.equal(action(r,'crow-resist-ack',{hero:one}),null);
 assert.equal(confirm(r),null);
 assert.equal(crow(r,one).miasmaPermanent,undefined);assert.equal(r.heroAccess.assignments[one],player);
 const done=action(r,'crow-resist-ack',{hero:one,choice:'npc'});assert.ok(done);
 const c=crow(done,one);assert.equal(c.miasmaPermanent,1);assert.equal(c.cruelty,0);assert.equal(c.miasmaMask,undefined);assert.equal(c.effort,2);
 assert.equal(done.heroAccess.assignments[one],undefined);assert.equal(done.heroAccess.assignments[two],player);assert.equal(done.heroAccess.revision,2);
 const cards=readStoredHeroCards(JSON.parse(JSON.stringify(done.heroCards)));assert.ok(cards);
 const restoredAccess=readStoredHeroAccess(JSON.parse(JSON.stringify(done.heroAccess)),cards);assert.ok(restoredAccess);
 assert.equal(changeHeroAccess(restoredAccess,cards,{kind:'assign-hero',id:one,playerId:player}),null);
 const guest=await assignedHeroView(done,'f'.repeat(64),async()=> 'a'.repeat(64),true);assert.equal(guest.cards.some(c=>c.id===one),false);
 assert.equal(guest.expedition.procedure,undefined);
 assert.ok(readExpedition(JSON.parse(JSON.stringify(done.expedition)),cards));
 // A later camp in Miasma cannot roll for the immune NPC; once depleted they recover effort again.
 let later={...done,heroCards:done.heroCards.map(c=>c.id===one?{...c,crow:{...c.crow,effort:0}}:c)};
 later=start(later);assert.equal(action(later,'crow-resist',{hero:one}),null);assert.equal(confirm(later,()=>.5),null,'No clock: a later camp must explicitly attest elapsed time');const after=action(later,'crow-confirm-camp',{requestId:uuid(),afterThreeDT:true},()=>.5);
 assert.equal(crow(after,one).effort,2);assert.equal(crow(after,one).miasmaPermanent,1);
 assert.equal(changeCrowSheet(done.heroCards,{id:one,cardRevision:0,requestId:uuid(),crowChange:{positions:{},values:{'crow.miasmaPermanent':null}}},'master',()=>true),null);
 const cleaned={...c};delete cleaned.miasmaPermanent;
 assert.equal(applyHeroCardAction(done.heroCards,{kind:'edit-hero',id:one,cardRevision:done.heroCards[0].revision,card:{name:'Dora',description:'',crow:cleaned}}),null);
});
test('public camp projection conveys travel blocking only, not the private decision phase',async()=>{
 let {room:r,one,player}=setup({cruelty:11,miasmaMask:miasmaBit(1)|miasmaBit(2)|miasmaBit(6)});
 const visible=(room,phase)=>{
  for(const id of [undefined,player]){
   const projection=roomView(room,false,undefined,id);
   assert.equal(projection.crowCampPhase,phase, 'public travel-control flag is a boolean, never a phase name');
   assert.equal(projection.expedition,undefined);
   assert.equal(projection.procedure,undefined);
  }
 };
 const own=room=>assignedHeroView(room,'f'.repeat(64),async()=> 'a'.repeat(64),true);
 visible(r,undefined);
 r=start(r);
 visible(r,true);assert.equal((await own(r)).expedition.procedureRest.phase,'draft');
 r=confirm(r,rolls(0,0,.5,.5,.99));
 assert.equal(proc(r).rest.phase,'miasma');
 visible(r,true);
 const assigned=await own(r);
 assert.equal(assigned.expedition.procedureRest.phase,'miasma','authorized player retains existing own rest projection');
 assert.equal(assigned.expedition.procedure,undefined,'private decisions remain GM-only');
 assert.ok(assigned.expedition.procedureRest.own.some(hero=>hero.id===one));
 r=action(r,'crow-resist-ack',{hero:one,choice:'npc'});
 assert.ok(r);assert.equal(proc(r).rest,undefined);
 visible(r,undefined);
});
test('pairs 1–12 are automatic except genuine wound/item and jealousy decisions',()=>{
 for(let pair=1;pair<=6;pair++){
  let {room:r,one,two}=setup();
  const effect=pair*2;
  if(pair===6)r.heroCards[0].crow.cruelty=1;
  r=start(r);const mod=r.heroCards[0].crow.cruelty??0;
  let d=confirm(r,rolls(0,0,.5,.5,(effect-2-mod+.1)/10));assert.ok(d);
  if(pair===3||pair===4){
   assert.equal(proc(d).rest.phase,'miasma');assert.equal(miasmaPair(proc(d).camp.resist[one].effect),pair);
   assert.equal(action(d,'crow-resist-ack',{hero:one}),null);
   d=action(d,'crow-resist-ack',{hero:one,...(pair===3&&{choice:'wound'}),...(pair===4&&{target:two})});assert.ok(d);
  }
  assert.equal(proc(d).rest,undefined);assert.equal(proc(d).last.miasma.find(x=>x.id===one).pair,pair);
  const c=crow(d,one);assert.ok(hasMiasma(c,pair));assert.ok(readCrow(c));assert.equal(c.effort,1);
  assert.equal(hasMiasma(crow(d,two),pair),false);
  const own=procedureFor(d,false,[d.heroCards[0]]),other=procedureFor(d,false,[d.heroCards[1]]);
  assert.equal(own.procedureRestLast.own[0].miasmaPair,pair);
  assert.equal(other.procedureRestLast.own[0].id,two);
  assert.equal(other.procedureRestLast.own[0].miasmaPair,undefined);
  assert.equal(other.procedureStats.some(x=>x.id===one),false);
  if(pair===4)assert.equal(own.procedureStats[0].miasmaJealousOf,two);
  if(pair===3){assert.equal(c.wound1,1);assert.equal(miasmaEdgeCount(c),1);assert.equal(hasMiasma(useMiasmaEdges(c),3),false);}
  if(pair===4)assert.equal(c.miasmaJealousOf,two);
  assert.ok(miasmaDetail(pair,true).length>40);
 }
});
test('hunger requires two rations; lethargy heals two chosen wounds; outside Miasma removes region effects immediately and rest clears cruelty-linked ones',()=>{
 let {room:r,one,two,ration}=setup({cruelty:4,miasmaMask:miasmaBit(1)|miasmaBit(2)|miasmaBit(5)|miasmaBit(6),wound1:1,wound2:1,wound3:1});
 r=start(r);
 const pre=campPreview(r,proc(r)).heroRows.find(x=>x.id===one);assert.equal(pre.need,2);assert.equal(pre.wound,1);assert.equal(pre.wound2,2);
 r=action(r,'crow-camp-set',{field:'miasmaWound2',hero:one,value:3});
 r=confirm(r,rolls(0,0,.5,.5,0));
 const pair=miasmaPair(proc(r).camp.resist[one].effect);assert.ok(![1,2,5,6].includes(pair));
 const d=action(r,'crow-resist-ack',{hero:one,...(pair===3&&{choice:'wound'}),...(pair===4&&{target:two}),...(pair===7&&{choice:'npc'})});assert.ok(d);
 assert.equal(qty(d,ration),2);assert.equal(crow(d,one).wound3,0);
 const c={...crow(d,one),cruelty:4,miasmaMask:miasmaBit(1)|miasmaBit(2)|miasmaBit(5)|miasmaBit(6)};
 const beacon={...d,heroCards:d.heroCards.map(x=>x.id===one?{...x,crow:c}:x),authorSave:{map:{crowsSettlements:{standaloneByPoi:{'poi:1:0,0':{type:'beacon',level:1}}}}}};
 const outside=clearLocalMiasma(beacon,[{q:0,r:0}]);assert.equal(hasMiasma(crow(outside,one),2),false);assert.equal(hasMiasma(crow(outside,one),5),false);assert.equal(hasMiasma(crow(outside,one),6),true);
 assert.equal(normalizeMiasma({...crow(outside,one),cruelty:0},true).miasmaMask,undefined);
});
test('destruction: choose a random available ordinary item or explicit wound; only actual choice finishes rest and changes chosen item',()=>{
 let {room:r,one,two,knife}=setup();
 r=start(r);r=confirm(r,rolls(0,0,.5,.5,.39));assert.equal(miasmaPair(proc(r).camp.resist[one].effect),3);
 assert.equal(action(r,'crow-resist-ack',{hero:one,choice:'destroy'}),null);
 r=action(r,'crow-resist-item',{hero:one},()=>.999);assert.equal(proc(r).camp.resist[one].item,knife);assert.equal(qty(r,knife),1);
 const d=action(r,'crow-resist-ack',{hero:one,choice:'destroy'});assert.ok(d);assert.equal(qty(d,knife),0);assert.equal(crow(d,one).slotEntry2,undefined);
 assert.ok(validDayProcedure(proc(d)));
});
test('tier 3 ally-aid choice prevents target failed effect and preserves donor cruelty; pending edge consumes on a managed role test',()=>{
 let {room:r,one,two}=setup({cruelty:2},{cruelty:3});
 r=start(r);let count=0;const rs=rolls(0,0,.99,.99);
 r=confirm(r,()=>{count++;return rs()});
 assert.equal(proc(r).camp.resist[one].tier,1);assert.equal(proc(r).camp.resist[two].tier,3);assert.equal(proc(r).camp.resist[one].effect,undefined);assert.equal(count,4);
 const d=action(r,'crow-resist-aid',{hero:two,target:one},()=>{throw Error('aid must not generate a canceled conditional roll')});assert.equal(crow(d,one).cruelty,2);assert.equal(crow(d,two).cruelty,3);
 let w=setup({cruelty:1,miasmaMask:miasmaBit(3),miasmaEdges:1});
 let n=action(w.room,'crow-role',{hero:w.one,task:'shortcut',stat:'agility'});
 n=action(n,'crow-roles-all',{},rolls(.4,.4));assert.equal(proc(n).roles[0].total,13);assert.equal(miasmaEdgeCount(crow(n,w.one)),0);
});
test('GM explicit stress and jealousy damage, piercing ignores armor, choose wounds, target damage grants edge',()=>{
 let {room:r,one,two}=setup({cruelty:2,miasmaMask:miasmaBit(1),stamina:0,ad:5,maxAd:5},{cruelty:2,miasmaMask:miasmaBit(4)});
 r.heroCards[1].crow.miasmaJealousOf=one;
 r=action(r,'crow-miasma-draft',{hero:one,trigger:'stress'});
 assert.equal(crow(r,one).wound1,undefined);
 assert.equal(action(r,'crow-miasma-apply',{wounds:[]}),null);
 r=action(r,'crow-miasma-apply',{wounds:[4]});assert.equal(crow(r,one).wound4,1);assert.equal(crow(r,one).ad,5);
 assert.equal(miasmaEdgeCount(crow(r,two)),1);
 r=action(r,'crow-miasma-draft',{hero:two,trigger:'jealousHelp'},()=>.999);assert.equal(proc(r).miasmaEvent.amount,6);
 r=action(r,'crow-miasma-apply',{wounds:[1,2,3]});assert.equal(crow(r,two).stamina,0);assert.equal(crow(r,two).wound3,1);
 assert.ok(validDayProcedure(proc(r)));assert.equal(proc(r).miasmaLog.length,2);
});


test('sheet always reports effect status without implying physical location',()=>{
 assert.deepEqual(miasmaSheetStatus({},true),{status:'Миазма · нет эффектов',pairs:[],pending:false,expandable:false});
 assert.equal(miasmaSheetStatus(undefined,false).status,'Miasma · no effects');
 assert.equal(miasmaSheetStatus({cruelty:2},true).status,'Миазма · Жестокость: 2 · нет эффектов');
 assert.equal(miasmaSheetStatus({cruelty:2},true).expandable,false);
 const active=miasmaSheetStatus({cruelty:2,miasmaMask:miasmaBit(1)|miasmaBit(5)},true);
 assert.equal(active.status,'Миазма · Жестокость: 2 · эффекты: 2');assert.deepEqual(active.pairs,[1,5]);assert.ok(active.expandable);
 assert.equal(miasmaSheetStatus({miasmaEdges:1},true).pending,true);
 assert.deepEqual(miasmaSheetStatus({miasmaPermanent:1,cruelty:3,miasmaMask:1},true).pairs,[7]);
});
