import test from 'node:test';
import assert from 'node:assert/strict';
import {crowTraitTrees,crowTrait,crowOwnedTraits,crowStarterTrait,crowTraitSpend,crowTraitEligibility,crowPurchaseTrait} from '../scripts/vtt-preview/crow-traits.mjs';
import {crowEarnedLevel} from '../scripts/vtt-preview/crow-advancement.mjs';
import {readCrow,rollCrow} from '../src/crowsHero.ts';
import {nextRoom,roomHeroView} from '../scripts/vtt-preview/room-model.mjs';
import {readStoredHeroCards} from '../src/vttHeroCards.ts';
const base={version:1,edition:'PT3',xp:30000,restedXP:30000,level:10,maxStamina:7,stamina:7,maxEffort:5,strength:2,agility:1,mind:0,
  trait:'Alchemy: Midnight Oil',rules:{trait:['crow-pt3-starter-trait-16']}};
const apply=(crow,id)=>{
 const change=crowPurchaseTrait(crow,id);assert.ok(change,id);
 return readCrow({...crow,...Object.fromEntries(Object.entries(change.values).map(([k,v])=>[k.slice(5),v]))});
};
test('23 source trees: 276 unique traits, correct prices, symmetric topology and all 36 generated backgrounds mapped',()=>{
 assert.equal(crowTraitTrees.length,23);assert.equal(new Set(crowTraitTrees.flatMap(t=>t.traits.map(x=>x.id))).size,276);
 for(const tree of crowTraitTrees){
  assert.equal(tree.traits.length,12);assert.equal(tree.traits.reduce((sum,t)=>sum+t.cost,0),15000);
  for(const trait of tree.traits){
   assert.equal(trait.cost,500*Math.ceil(trait.position/3));assert.ok(trait.description.ru&&trait.description.en);
   for(const link of trait.connected)assert.ok(crowTrait(link).connected.includes(trait.id),link);
  }
  let hero={...base,trait:undefined,rules:undefined};hero=readCrow(Object.fromEntries(Object.entries(hero).filter(([,v])=>v!==undefined)));
  while(crowOwnedTraits(hero).length<12){
   const next=tree.traits.find(t=>crowTraitEligibility(hero,t.id)==='available');assert.ok(next,tree.id);
   hero=apply(hero,next.id);assert.ok(hero);
  }
  assert.equal(hero.spentXP,15000);
 }
 for(let a=1;a<=6;a++)for(let b=1;b<=6;b++){
  const values=[(a-.5)/6,(b-.5)/6,.2,.3,.4];const hero=rollCrow(false,()=>values.shift()??.1).card.crow;
  assert.ok(crowStarterTrait(hero),hero.trait);
  assert.equal(crowTraitEligibility(hero,crowStarterTrait(hero).id),'owned');
 }
});
test('rest, connection, price, level and free starting trait are authoritative',()=>{
 let crow={...base,xp:500,restedXP:0,level:1};
 assert.equal(crowTraitEligibility(crow,'trait-alchemy-1'),'owned');
 assert.equal(crowTraitEligibility(crow,'trait-alchemy-4'),'xp');
 assert.equal(crowTraitEligibility(crow,'trait-alchemy-2'),'rest');
 assert.equal(crowPurchaseTrait(crow,'trait-alchemy-2'),null);
 crow={...base,xp:30000,restedXP:30000};
 assert.equal(crowTraitEligibility(crow,'trait-alchemy-7'),'connection');
 assert.equal(crowPurchaseTrait(crow,'trait-alchemy-1'),null);
 for(const key of ['alchemy','alteration']){
  const tree=crowTraitTrees.find(t=>t.id===key);
  while(tree.traits.some(t=>crowTraitEligibility(crow,t.id)!=='owned')){
   const next=tree.traits.find(t=>crowTraitEligibility(crow,t.id)==='available');assert.ok(next,key);
   crow=apply(crow,next.id);assert.ok(crow);
  }
 }
 assert.equal(crowOwnedTraits(crow).length,24);assert.equal(crow.spentXP,29500);assert.equal(crowTraitSpend(crow).available,500);
 assert.equal(crow.xp,30000);assert.equal(crow.level,10);assert.equal(crowEarnedLevel(crow.xp),10);
 assert.equal(readCrow({...crow,spentXP:0}),null);assert.equal(readCrow({...crow,xp:2000}),null);
 assert.equal(readCrow({...crow,purchasedTraits:[...crow.purchasedTraits,crow.purchasedTraits[0]]}),null);
});
test('room purchase atomic, authenticated, replay-safe, protected fields, and restores from stored hero projection',async()=>{
 const actor={id:crypto.randomUUID(),name:'Дозорный',digest:'a'.repeat(64)},other={id:crypto.randomUUID(),name:'Другой',digest:'b'.repeat(64)},hero=crypto.randomUUID(), token='c'.repeat(64);
 const room={state:{position:{q:0,r:0},mapMode:'crows',revision:0},heroCards:[{id:hero,revision:0,name:'Мира',description:'',crow:{...base,xp:1000,restedXP:1000,level:2}}],
  heroAccess:{revision:1,players:[actor,other],assignments:{[hero]:actor.id}},cells:new Map([['0,0',{q:0,r:0,height:1}]]),pois:new Map(),marks:[],routes:[],history:['0,0']};
 const cmd={kind:'crow-progression',op:'buy-trait',traitId:'trait-alchemy-4',id:hero,cardRevision:0,requestId:crypto.randomUUID()};
 const send=(r,a,who=actor)=>nextRoom(r,a,false,{sharedHeroControl:true,heroAccessToken:token,digestMap:async()=>who.digest});
 assert.equal(await send(room,cmd,other),null);
 assert.equal(await send(room,{...cmd,traitId:'trait-alchemy-7'}),null);
 const result=await send(room,cmd);assert.ok(result);
 assert.deepEqual(result.heroCards[0].crow.purchasedTraits,['trait-alchemy-4']);
 assert.equal(result.heroCards[0].crow.spentXP,1000);assert.equal(result.heroCards[0].crow.xp,1000);assert.equal(result.heroCards[0].crow.level,2);
 assert.equal(await send(result,cmd),result);assert.equal(await send(result,{...cmd,requestId:crypto.randomUUID()}),null);
 const safe=readStoredHeroCards(structuredClone(result.heroCards));assert.ok(safe);
 const view=await roomHeroView({...result,heroCards:safe},token,async()=>actor.digest,true);
 assert.equal(view.cards[0].crow.spentXP,1000);assert.deepEqual(view.cards[0].crow.purchasedTraits,['trait-alchemy-4']);
 const forged={kind:'edit-assigned-hero',id:hero,cardRevision:1,requestId:crypto.randomUUID(),crowChange:{values:{'crow.spentXP':0,'crow.purchasedTraits':[]},positions:{}}};
 assert.equal(await send(result,forged),null);
});
test('range and action labels come from the purchased traits rather than paid XP',async()=>{
 const {crowBowRangeTraits}=await import('../scripts/vtt-preview/crow-traits.mjs');
 const {crowItemActivationText}=await import('../scripts/vtt-preview/crow-item-activation-text.mjs');
 const crow={...base,purchasedTraits:['trait-archery-2','trait-archery-5'],spentXP:1500};
 const weapon={id:'crow-pt3-item-shortbow'};
 const traits=crowBowRangeTraits(crow,weapon,'ranged');
 assert.deepEqual(traits.map(t=>t.id),['trait-archery-2','trait-archery-5']);
 const row={hero:'Мира',item:weapon.id,role:'player',effect:'damage',tier:2,critical:false,doom:false,mode:'ranged',amount:3,rangeTraits:traits.map(t=>t.id)};
 assert.match(crowItemActivationText(row,[],'en'),/Range: 14 sq. \(Range Finder, Greater Range\)/);
 assert.match(crowItemActivationText(row,[],'ru'),/Дальность: 14 кл./);
});
