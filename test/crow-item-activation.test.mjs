import {crowItemActivationText} from '../scripts/vtt-preview/crow-item-activation-text.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {crowItemActivationPlan as plan,resolveCrowItemActivation as resolve} from '../scripts/vtt-preview/crow-item-activation.mjs';
const actor={id:'hero',crow:{edition:'PT3',handEntry1:'a',strength:2,agility:1,mind:2}};
const key=(catalogue,extra)=>({id:'a',quantity:1,holder:'hero',gear:{catalogue,stack:1},...extra});
const choice={entryId:'a',mode:'melee',stat:'strength'};
function dice(...fixture){
 return formula=> {
  const [expected,faces,total]=fixture.shift();
  assert.equal(formula,expected);
  return {formula,groups:[{faces}],total};
 };
}
test('wielded Knife authoritative type, strength, tier-2 damage',()=>{
 const p=plan(actor,key('Knife'),choice);
 const r=resolve(p,dice(['2d10+2',[6,5],13]));
 assert.deepEqual([r.effect,r.tier,r.amount],['damage',2,4]);
 assert.equal(plan(actor,key('Knife',{holder:'stash'}),choice),null);
 assert.equal(plan(actor,key('Light armor'),choice),null);
 assert.equal(plan(actor,{...key('custom'),name:'Knife'},choice),null);
 assert.equal(plan(actor,key('Knife'),{...choice,stat:'mind'}),null);
});
test('crit casts without UD, exhausted book rejected',()=>{
 const p=plan(actor,key('Spellbook · minor healing'),{entryId:'a'});
 const r=resolve(p,dice(['2d10+2',[10,9],21]));
 assert.deepEqual([r.tier,r.effect,r.amount,r.remainingUsageDice,r.rolls.length],[3,'healing',6,1,1]);
 assert.equal(plan(actor,key('Spellbook · minor healing',{gear:{catalogue:'Spellbook · minor healing',stack:1,usageDice:0}}),choice),null);
});
test('ordinary tier 1 minor heal triggers chaos, then loses UD without reroll',()=>{
 const p=plan(actor,key('Spellbook · minor healing'),{entryId:'a'});
 const r=resolve(p,dice(['2d10+2',[5,3],10],['1d10',[7],7],['1d6',[1],1]));
 assert.deepEqual([r.tier,r.effect,r.amount,r.remainingUsageDice,r.rolls.length],[1,'healing',3,0,3]);
});
test('doom leads to backlash, cancels heal; no chaos test',()=>{
 const p=plan(actor,key('Spellbook · minor healing'),{entryId:'a'});
 const r=resolve(p,dice(['2d10+2',[1,2],5],['1d100',[33],33],['1d6',[3],3]));
 assert.deepEqual([r.effect,r.doom,r.amount,r.remainingUsageDice],['backlash',true,undefined,1]);
});

import {createHash} from 'node:crypto';
import {activateCrowItem,rechargeCrowCarriedSpellbooks} from '../scripts/vtt-preview/crow-item-activation-room.mjs';
import {readStoredInventory} from '../scripts/vtt-preview/inventory.mjs';
import {readRollHistory,rollHistoryPage} from '../scripts/vtt-preview/roll-history.mjs';
import {createChatRelay} from '../scripts/vtt-static/chat-relay.mjs';
import {parseChatDice,rollChatDice} from '../src/vttDice.ts';

const digestMap=async data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const heroId='20000000-0000-0000-0000-000000000001', bookId='20000000-0000-0000-0000-000000000002',
  knifeId='20000000-0000-0000-0000-000000000003', requestId='20000000-0000-0000-0000-000000000004';
function roomFixture() {
 const hero={id:heroId,revision:0,name:'Мира',description:'',crow:{version:1,edition:'PT3',mind:-1,agility:1,
  stamina:4,maxStamina:5,handEntry1:bookId,handEntry2:knifeId,trait:'Benefaction: Enhanced Healing',
  rules:{trait:['crow-pt3-starter-trait-12']}}};
 return {state:{mapMode:'crows',revision:2,position:{q:0,r:0}},heroCards:[hero],inventory:{version:1,entries:[
   {id:bookId,holder:heroId,name:'Spellbook · minor healing',gear:{width:1,stack:1,catalogue:'Spellbook · minor healing'},quantity:1},
   {id:knifeId,holder:heroId,name:'Knife',gear:{width:1,stack:1,catalogue:'Knife'},quantity:1}
 ],receipts:[]}};
}
const action={kind:'crow-activate-item',id:heroId,entryId:bookId,requestId,revision:2};
const options=(...faces)=>({digestMap,now:()=>4000,roll:formula=>rollChatDice(parseChatDice(formula),()=>faces.shift()-1)});

test('one committed cast caps real self-healing with min-1 trait and exhausts the item; replay never rolls',async()=>{
 const room=roomFixture();
 assert.equal(await activateCrowItem(room,action,false,options()),null);
 assert.equal(await activateCrowItem(room,{...action,revision:1},true,options()),null);
 const next=await activateCrowItem(room,action,true,options(6,7,1));
 assert.equal(next.heroCards[0].crow.stamina,5);
 assert.equal(room.heroCards[0].crow.stamina,4);
 assert.equal(next.inventory.entries[0].gear.usageDice,0);
 assert.equal(readStoredInventory(next.inventory,next.heroCards).entries[0].gear.usageDice,0);
 const stored=readRollHistory(JSON.parse(JSON.stringify(next.rollHistory)));
 assert.ok(stored);
 assert.deepEqual(stored[0].activation,{hero:'Мира',item:'Spellbook · minor healing',role:'master',
   effect:'healing',tier:2,critical:false,doom:false,amount:2,applied:1,remainingUsageDice:0});
 assert.equal((await activateCrowItem(next,action,true,options())).rollHistory[0].id,stored[0].id);
 assert.equal(await activateCrowItem(next,{...action,entryId:knifeId},true,options()),null);
 assert.equal(await activateCrowItem(next,{...action,requestId:crypto.randomUUID(),revision:3},true,options()),null);
 assert.equal(rollHistoryPage(stored,null,false,undefined).rows[0].activation.hero,'Мира');
 assert.equal(rollHistoryPage(stored,null,false,undefined).rows[0].activationRequest,undefined);
 const chat=createChatRelay({now:()=>4001,periodic:false});
 chat.itemActivation('room',stored[0]);chat.itemActivation('room',stored[0]);
 assert.equal(chat.view('room').events.length,1);
 assert.equal(chat.view('room').events[0].activation.effect,'healing');
 const restoredChat=createChatRelay({now:()=>4001,periodic:false});
 restoredChat.itemActivation('room',stored[0]);
 assert.equal(restoredChat.view('room').events[0].eventId,chat.view('room').events[0].eventId);
 const recharged=rechargeCrowCarriedSpellbooks(next.inventory,next.heroCards[0]);
 assert.equal(recharged.entries[0].gear.usageDice,undefined);
 const stashed={...next.inventory,entries:[{...next.inventory.entries[0],holder:'stash'}]};
 assert.equal(rechargeCrowCarriedSpellbooks(stashed,next.heroCards[0]),stashed);
});

test('Doom produces a backlash and no Stamina change; attack has no pretend victim mutation',async()=>{
 const room=roomFixture();
 const failed=await activateCrowItem(room,action,true,options(1,2,33,3));
 assert.equal(failed.rollHistory[0].activation.effect,'backlash');
 assert.equal(failed.heroCards,room.heroCards);
 assert.deepEqual(failed.rollHistory[0].rolls.map(x=>x.formula),['2d10-1','1d100','1d6']);
 const attack=await activateCrowItem(room,{...action,entryId:knifeId,stat:'agility',mode:'ranged'},true,options(9,9));
 assert.notEqual(attack.heroCards,room.heroCards);
 assert.equal(attack.heroCards[0].crow.handEntry2,undefined);
 assert.equal(attack.inventory.entries.find(entry=>entry.id===knifeId).holder,attack.expedition.stores[0].id);
 assert.equal(attack.rollHistory[0].activation.amount,5);
 assert.equal(attack.rollHistory[0].activation.mode,'ranged');
 const packed=roomFixture();delete packed.heroCards[0].crow.handEntry1;packed.heroCards[0].crow.slotEntry1=bookId;
 assert.equal(await activateCrowItem(packed,action,true,options()),null);
});

import {crowItemStarterKey} from '../scripts/vtt-preview/crow-item-catalogue.mjs';
import {crowPT3BaseItems} from '../scripts/vtt-preview/crow-pt3-base-items.mjs';
import {crowWeaponRecipe} from '../scripts/vtt-preview/crow-weapon-recipes.mjs';
import {crowPlacement} from '../scripts/vtt-preview/crow-packing.mjs';
test('all 19 public hit formulas and weapon ranges have source-bound recipes',()=>{
 const source=crowPT3BaseItems.filter(item=>item.attack);
 assert.equal(source.length,19);
 for(const item of source) {
   const recipe=crowWeaponRecipe({itemId:item.id});
   assert.ok(recipe,item.id);
   assert.deepEqual([recipe.melee,recipe.ranged],[item.melee,item.ranged]);
   assert.ok(recipe.tier2>0&&recipe.tier3>=recipe.tier2);
 }
 assert.equal(crowWeaponRecipe({iconId:'bowie-knife',name:'Knife'}),undefined);
});

function shotFixture(kind,ammo='quiver-of-arrows'){
 const room=roomFixture(), id='90000000-0000-0000-0000-000000000001';
 const row=room.inventory.entries[1], catalogueItem=crowPT3BaseItems.find(m=>m.id==='crow-pt3-item-'+kind);
 room.heroCards[0].crow.handEntry1=knifeId;delete room.heroCards[0].crow.handEntry2;
 room.heroCards[0].crow.beltEntry1=id;
 row.gear={width:catalogueItem.slots,stack:1,itemId:catalogueItem.id,...(kind==='shortbow'&&{catalogue:'Shortbow'})};
 row.name=catalogueItem.en;
 room.inventory.entries.push({id,holder:heroId,name:'Ammo',quantity:1,gear:{width:1,stack:1,
   ...(ammo==='quiver-of-arrows'?{catalogue:'Quiver of arrows'}:{itemId:'crow-pt3-item-'+ammo})}});
 return {room,shot:{...action,entryId:knifeId,stat:'agility',mode:'ranged'}};
}
test('shortbow occupies both hands, requires belt arrows, spends once and durably replays',async()=>{
 const {room,shot}=shotFixture('shortbow');
 assert.equal(crowPlacement(room.heroCards[0].crow,room.inventory.entries).occupied.get('hand:2').row.id,knifeId);
 const next=await activateCrowItem(room,shot,true,options(6,7));
 assert.equal(next.inventory.entries[2].gear.ammoRemaining,19);
 assert.equal(next.rollHistory[0].activation.amount,3);
 assert.equal(next.rollHistory[0].activation.ammoRemaining,19);
 assert.ok(readRollHistory(next.rollHistory));
 assert.equal(await activateCrowItem(next,shot,true,options()),next);
 assert.equal(readStoredInventory(next.inventory,next.heroCards).entries[2].gear.ammoRemaining,19);
 room.heroCards[0].crow.slotEntry1=room.heroCards[0].crow.beltEntry1;delete room.heroCards[0].crow.beltEntry1;
 assert.equal(await activateCrowItem(room,shot,true,options()),null);
});
test('crossbow needs the reload confirmation and specifically belt bolts',async()=>{
 const {room,shot}=shotFixture('crossbow','case-of-20-crossbow-bolts');
 assert.equal(await activateCrowItem(room,shot,true,options()),null);
 const next=await activateCrowItem(room,{...shot,reloaded:true},true,options(8,9));
 assert.equal(next.rollHistory[0].activation.amount,9);
 assert.equal(next.inventory.entries[2].gear.ammoRemaining,19);
 assert.ok(readStoredInventory(next.inventory,next.heroCards));
 delete room.inventory.entries[2].gear.itemId;room.inventory.entries[2].gear.catalogue='Quiver of arrows';
 assert.equal(await activateCrowItem(room,{...shot,reloaded:true},true,options()),null);
});
test('Brutal doubles actual crit damage; Dismember rolls and records the authoritative table row',async()=>{
 const {room,shot}=shotFixture('stiletto');
 const brutal=await activateCrowItem(room,shot,true,options(10,9));
 assert.equal(brutal.rollHistory[0].activation.amount,12);
 const axe=shotFixture('handaxe');
 const crit=await activateCrowItem(axe.room,axe.shot,true,options(9,10,5));
 assert.equal(crit.rollHistory[0].activation.amount,6);
 assert.equal(crit.rollHistory[0].activation.dismember,5);
 assert.equal(crit.rollHistory[0].rolls[1].total,5);
 assert.ok(readRollHistory(crit.rollHistory));
});

test('all 81 base spellbooks make an authoritative Mind casting test with no imaginary target mutations',async()=>{
 const source=crowPT3BaseItems.filter(item=>item.kind==='spellbook');
 assert.equal(source.length,81);
 for(const item of source) {
   const room=roomFixture();
   room.inventory.entries[0].gear={width:item.slots,stack:item.stack,itemId:item.id,
     ...(crowItemStarterKey(item.id)&&{catalogue:crowItemStarterKey(item.id)})};
   const next=await activateCrowItem(room,action,true,options(8,9,1));
   assert.ok(next, item.id);
   assert.equal(next.inventory.entries[0].gear.usageDice,0);
   if(item.id!=='crow-pt3-item-spellbook-minor-healing'){
     assert.equal(next.rollHistory[0].activation.effect,'cast');
     assert.equal(next.heroCards,room.heroCards);
   }
   assert.ok(readRollHistory(next.rollHistory),item.id);
   assert.equal(readStoredInventory(next.inventory,next.heroCards).entries[0].gear.usageDice,0,item.id);
 }
});
test('rank modifies both chaos and backlash; spent standard book regains one UD only on completed rest hook',async()=>{
 const room=roomFixture(), base='crow-pt3-item-spellbook-devour-soul';
 room.inventory.entries[0].gear={width:1,stack:1,itemId:base};
 const backlash=await activateCrowItem(room,action,true,options(5,5,3,33,1));
 assert.equal(backlash.rollHistory[0].activation.effect,'backlash');
 assert.deepEqual(backlash.rollHistory[0].rolls.map(x=>x.formula),['2d10-1','1d10+5','1d100+5','1d6']);
 assert.equal(readStoredInventory(backlash.inventory,backlash.heroCards).entries[0].gear.usageDice,0);
 assert.equal(rechargeCrowCarriedSpellbooks(backlash.inventory,backlash.heroCards[0]).entries[0].gear.usageDice,undefined);
 const miss=await activateCrowItem(room,action,true,options(5,5,2,2));
 assert.equal(miss.rollHistory[0].activation.effect,'spell-miss');
 assert.ok(readRollHistory(miss.rollHistory));
});

test('automatically uses highest eligible stat, deterministic ties, and Mind for a spell',()=>{
 const hero={...actor,crow:{...actor.crow,strength:1,agility:4,mind:9}};
 const roll={entryId:'a',mode:'melee'};
 assert.equal(plan(hero,key('Knife'),roll).stat,'agility');
 assert.equal(plan(hero,key('Knife'),{...roll,stat:'strength'}).formula,'2d10+4');
 assert.equal(plan(hero,key('Sword'),roll).formula,'2d10+1');
 assert.equal(plan(hero,key('Sword'),{...roll,stat:'agility'}),null);
 assert.equal(plan({...hero,crow:{...hero.crow,strength:4}},key('Knife'),roll).stat,'agility');
 assert.equal(plan(hero,key('Shortbow'),{...roll,mode:'ranged'}).formula,'2d10+4');
 assert.equal(plan(hero,key('Spellbook · minor healing'),{entryId:'a'}).stat,'mind');
});

test('host chooses the modifier, repeats canonical requests once, and accepts an exact legacy receipt',async()=>{
 const room=roomFixture();room.heroCards[0].crow.strength=4;
 const weapon={...action,entryId:knifeId,mode:'ranged'};
 const next=await activateCrowItem(room,{...weapon,stat:'agility'},true,options(6,7));
 assert.equal(next.rollHistory[0].rolls[0].formula,'2d10+4');
 assert.equal(next.rollHistory[0].activationHeroId,heroId);
 assert.equal(readRollHistory(next.rollHistory)[0].activationHeroId,heroId);
 assert.equal(next.rollHistory[0].activation.heroId,undefined);
 assert.equal(await activateCrowItem(next,weapon,true,options()),next);
 assert.equal(await activateCrowItem(next,{...weapon,stat:'strength'},true,options()),next);
 assert.equal(await activateCrowItem(next,{...weapon,mode:'melee'},true,options()),null);
 const legacy={...next,rollHistory:next.rollHistory.map(row=>({...row,activationRequest:undefined}))};
 legacy.rollHistory[0].activationRequest=await digestMap([heroId,knifeId,'agility','ranged']);
 assert.equal(await activateCrowItem(legacy,{...weapon,stat:'agility'},true,options()),legacy);
 assert.equal(await activateCrowItem(legacy,{...weapon,stat:'strength'},true,options()),null);
});

test('private battlefield activation is restricted to GM, durable, and absent from guest chat/history/sheet',async()=>{
 const room=roomFixture(), sceneId=crypto.randomUUID();
 room.battleScene={id:sceneId,status:'paused',participants:[{kind:'hero',heroId,position:{col:1,row:1}}]};
 const act={...action,entryId:knifeId,mode:'melee',battleSceneId:sceneId,battleSceneStatus:'paused'};
 assert.equal(await activateCrowItem(room,{...act,battleSceneStatus:'active'},true,options()),null);
 assert.equal(await activateCrowItem(room,{...act,battleSceneId:crypto.randomUUID()},true,options()),null);
 const {battleHeroActionVisibility}=await import('../scripts/vtt-preview/battle-scene.mjs');
 assert.equal(battleHeroActionVisibility(room,act,false,heroId),null);
 assert.equal(battleHeroActionVisibility(room,act,true,crypto.randomUUID()),null);
 const next=await activateCrowItem(room,act,true,options(6,7));
 const stored=readRollHistory(JSON.parse(JSON.stringify(next.rollHistory)));
 assert.equal(stored[0].visibility,'gm');
 assert.equal(rollHistoryPage(stored,null,false,undefined).rows.length,0);
 assert.equal(rollHistoryPage(stored,null,true,undefined).rows.length,1);
 const {lastCrowItemActivations}=await import('../scripts/vtt-preview/roll-history.mjs');
 assert.equal(lastCrowItemActivations(stored,room.heroCards).length,0);
 assert.equal(lastCrowItemActivations(stored,room.heroCards,true).length,1);
 const guest=crypto.randomUUID();
 for(let i=0;i<2;i++){
   const chat=createChatRelay({now:()=>4001,periodic:false});
   chat.profile('room','player',guest);chat.itemActivation('room',stored[0]);chat.itemActivation('room',stored[0]);
   assert.equal(chat.view('room').events.length,1);
   assert.equal(chat.view('room').events[0].visibility,'gm');
   assert.equal(chat.view('room',null,'player',guest).events.length,0);
 }
 // Committed replay remains idempotent even if the board has since been shared.
 const shared={...next,battleScene:{...next.battleScene,status:'active'}};
 assert.equal(await activateCrowItem(shared,act,true,options()),shared);
 assert.equal(await activateCrowItem(shared,{...act,revision:shared.state.revision,requestId:crypto.randomUUID()},true,options()),null);
 const publicNext=await activateCrowItem(shared,{...act,battleSceneStatus:'active',revision:shared.state.revision,requestId:crypto.randomUUID()},true,options(6,7));
 assert.equal(publicNext.rollHistory[1].visibility,'public');
});

test('chat reports the exact selected Crows weapon mode range in Russian and English',()=>{
  const attack={hero:'Fox',item:'Knife',role:'master',effect:'damage',amount:4,tier:2,critical:false,doom:false};
  for(const [mode,range] of [['melee',1],['ranged',5]]){
    assert.ok(crowItemActivationText({...attack,mode},[],'ru').includes('Дальность: '+range+' кл.'));
    assert.ok(crowItemActivationText({...attack,mode},[],'en').includes('Range: '+range+' sq.'));
  }
  assert.ok(crowItemActivationText({...attack,item:'crow-pt3-item-shortbow',mode:'ranged'},[],'en').includes('Range: 10 sq.'));
  assert.ok(!crowItemActivationText({...attack,item:'Spellbook · minor healing',mode:undefined,effect:'healing',applied:2},[],'ru').includes('Дальность:'));
});

test('thrown objects are stored recoverably at the actual battle hex, hit or miss, one copy only with durable replay',async()=>{
 const room=roomFixture(), sceneId=crypto.randomUUID();
 room.battleScene={id:sceneId,status:'active',hex:{q:3,r:2},participants:[{kind:'hero',heroId,position:{col:1,row:1}}]};
 // PT3 permits one object per hand even when knives are stackable in the
 // pack; an independent knife in the other hand must not be lost.
 room.inventory.entries[0]={id:bookId,holder:heroId,name:'Knife',gear:{width:1,stack:2,catalogue:'Knife'},quantity:1};
 const shot={...action,entryId:knifeId,mode:'ranged',battleSceneId:sceneId,battleSceneStatus:'active'};
 const miss=await activateCrowItem(room,shot,true,options(2,2));
 assert.equal(miss.rollHistory[0].activation.effect,'miss');
 assert.equal(miss.rollHistory[0].activation.thrown,true);
 assert.equal(miss.heroCards[0].crow.handEntry2,undefined);
 assert.equal(miss.heroCards[0].crow.handEntry1,bookId,'second independent knife remains held');
 const stash=miss.expedition.stores.find(s=>s.thrownWeapons);
 assert.deepEqual(stash.location,{q:3,r:2});assert.equal(stash.owner,'');
 assert.equal(miss.inventory.entries.find(s=>s.id===knifeId).holder,stash.id);
 assert.deepEqual(miss.inventory.entries.find(s=>s.id===knifeId).gear,room.inventory.entries[1].gear);
 assert.equal(await activateCrowItem(miss,shot,true,options()),miss);
 const lastShot={...shot,entryId:bookId,revision:miss.state.revision,requestId:crypto.randomUUID()};
 const hit=await activateCrowItem(miss,lastShot,true,options(10,9));
 assert.equal(hit.rollHistory[1].activation.effect,'damage');
 assert.equal(hit.heroCards[0].crow.handEntry1,undefined);
 assert.equal(hit.expedition.stores.filter(s=>s.thrownWeapons).length,1);
 assert.equal(hit.inventory.entries.find(s=>s.id===bookId).holder,stash.id);
 assert.equal(hit.inventory.entries.filter(s=>s.holder===stash.id).reduce((n,s)=>n+s.quantity,0),2);
 assert.equal(await activateCrowItem(hit,lastShot,true,options()),hit);
 assert.equal(await activateCrowItem(hit,{...lastShot,requestId:crypto.randomUUID(),revision:hit.state.revision},true,options()),null);
 assert.ok(readRollHistory(JSON.parse(JSON.stringify(hit.rollHistory))));
 assert.ok(readStoredInventory(hit.inventory,[...hit.heroCards,...hit.expedition.stores]));
 const {readExpedition}=await import('../scripts/vtt-preview/expedition.mjs');
 assert.ok(readExpedition(hit.expedition,hit.heroCards));
 const {accessibleStashes}=await import('../scripts/vtt-preview/stash-access.mjs');
 assert.deepEqual(accessibleStashes(hit),[]);
 const atBattle={...hit,state:{...hit.state,position:stash.location}};
 assert.equal(accessibleStashes(atBattle)[0].id,stash.id);
 const {applyCrowStock}=await import('../scripts/vtt-preview/inventory.mjs');
 const picked=applyCrowStock(hit.inventory,hit.heroCards,[stash],{kind:'inventory-transfer',entryId:knifeId,holder:heroId,quantity:1,place:'hand:2',
  requestId:crypto.randomUUID(),revision:hit.state.revision},'master',()=>true,hit.state.revision,undefined,undefined);
 assert.equal(picked.heroCards[0].crow.handEntry2,knifeId);
 assert.equal(picked.inventory.entries.find(row=>row.id===knifeId).holder,heroId);
 const unknown=roomFixture();delete unknown.state.position;
 assert.equal(await activateCrowItem(unknown,{...action,entryId:knifeId,mode:'ranged'},true,options()),null);
 assert.equal(await activateCrowItem(room,{...shot,battleSceneStatus:'paused'},true,options()),null);
});

test('melee attacks never move the held object, and ammunition weapons remain held',async()=>{
 const room=roomFixture();
 const melee=await activateCrowItem(room,{...action,entryId:knifeId,mode:'melee'},true,options(2,2));
 assert.equal(melee.inventory,room.inventory);assert.equal(melee.heroCards,room.heroCards);
 assert.equal(melee.rollHistory[0].activation.thrown,undefined);
});
