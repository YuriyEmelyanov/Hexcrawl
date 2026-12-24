import {test} from 'node:test';
import assert from 'node:assert/strict';
import {battleHeroCommand,battleHeroControls,battleHeroQuick} from '../src/battleHeroActions.mjs';
import {changeCrowSheet} from '../src/vttHeroCards.ts';

const id=()=>crypto.randomUUID();
const card={id:id(),name:'Fox',description:'Hunter',revision:4};
const gear=(itemId,width=1,details={})=>({...details,itemId:'crow-pt3-item-'+itemId,width,stack:1});
const stock=(name,itemId,width,details)=>({id:id(),holder:card.id,name,quantity:1,gear:gear(itemId,width,details)});
const knife=stock('Knife','knife'),shield=stock('Shield','shield',1,{defenseRemaining:0}),armor=stock('Light armor','light-armor',2,{defenseRemaining:2});
const profile={version:1,edition:'PT3',strength:2,agility:1,mind:0,stamina:5,maxStamina:10,handEntry1:knife.id,handEntry2:shield.id,slotEntry1:armor.id,armorEntry:armor.id,ad:42};
const hero={...card,crow:profile};
const actor={master:false,revision:21,requestId:id()};

test('Crows selects held item, offers legal modes and current canonical per-item armor',()=>{
  const misleading=stock('Mace','mace');
  misleading.holder=id();
  const result=battleHeroControls(hero,[knife,shield,armor,misleading],'en');
  assert.equal(result.stamina.current,5);
  assert.deepEqual(result.wounds,{current:0,max:10});
  const injured=battleHeroControls({...hero,crow:{...profile,wound1:1,wound2:2,wound3:3,wound4:0,wound10:1}},[knife,shield,armor],'en');
  assert.deepEqual(injured.wounds,{current:4,max:10});
  assert.match(result.actions[0].label,/melee · 1 sq\./);
  assert.match(result.actions[1].label,/ranged · 5 sq\./);
  assert.match(battleHeroControls(hero,[knife,shield,armor],'ru').actions[0].label,/вблизи · 1 кл\./);
  assert.deepEqual(result.defense.map(p=>[p.current,p.max]),[[0,5],[2,5]]);
  assert.deepEqual(result.actions.filter(a=>a.kind==='crow-item').map(a=>[a.entryId,a.mode,a.block]),[[knife.id,'melee',undefined],[knife.id,'ranged',undefined]]);
  assert.equal(battleHeroControls({...hero,archived:true},[],'en'),undefined);
  assert.equal(battleHeroControls(hero,[{...knife,holder:misleading.holder}],'ru').actions.some(a=>a.kind==='crow-item'||a.entryId),false);
  assert.equal(battleHeroControls(hero,[{...knife,containedIn:id()}],'ru').actions.some(a=>a.kind==='crow-item'||a.entryId),false);
  assert.ok(battleHeroControls(hero,[],'ru').actions.some(a=>a.actionId==='unarmed'));
  assert.ok(result.actions.some(a=>a.actionId==='counter'&&a.entryId===knife.id));
});
test('existing room action request contracts and core character-sheet validation',()=>{
  const controls=battleHeroControls(hero,[knife,shield,armor],'en');
  const use=battleHeroCommand(controls.actions[1],undefined,actor);
  assert.deepEqual(use,{kind:'crow-activate-item',revision:21,requestId:actor.requestId,id:hero.id,entryId:knife.id,mode:'ranged'});
  const edit=battleHeroCommand(controls.stamina,3,actor);
  assert.equal(edit.kind,'edit-assigned-hero');
  assert.equal(edit.cardRevision,4);
  assert.deepEqual(edit.crowChange,{values:{'crow.stamina':3},positions:{}});
  assert.equal(changeCrowSheet([hero],edit,'player',()=>true)[0].crow.stamina,3);
  assert.equal(battleHeroCommand(controls.stamina,11,actor),undefined);
  assert.equal(battleHeroCommand(controls.stamina,5,actor),undefined);
  assert.deepEqual(battleHeroCommand(controls.defense[0],4,actor),
    {kind:'inventory-set-defense',revision:21,requestId:actor.requestId,entryId:shield.id,remaining:4});
  assert.equal(battleHeroCommand(controls.defense[0],6,actor),undefined);
});
test('depleted spell and absent compatible ammo are blocked',()=>{
  const book=stock('Book','spellbook-minor-healing',1,{usageDice:0});
  const shortbow=stock('Shortbow','shortbow',2);
  const swordless={...hero,crow:{...profile,handEntry1:shortbow.id,handEntry2:book.id}};
  const blocked=battleHeroControls(swordless,[shortbow,book],'en').actions;
  assert.equal(blocked[0].block,'ammo');
  assert.equal(battleHeroCommand(blocked[0],undefined,actor),undefined);
  const mage={...hero,crow:{...profile,handEntry1:book.id,handEntry2:undefined}};
  assert.equal(battleHeroControls(mage,[book],'en').actions[0].block,'depleted');
  const quiver=stock('Arrows','quiver-of-arrows',1,{ammoRemaining:1});
  swordless.crow.beltEntry1=quiver.id;
  assert.equal(battleHeroControls(swordless,[shortbow,quiver],'en').actions[0].block,undefined);
});
test('Classic exposes authored fields, item actions and neutral basic actions, without Crows rules',async()=>{
  const field={id:id(),kind:'maximum',name:'Resolve',current:2,maximum:6};
  const classic={...card,classicFields:[field,{id:id(),kind:'number',name:'Brawn',value:1}]};
  const held={id:id(),holder:classic.id,name:'Sword',quantity:1,definitionId:'crow-pt3-item-sword'};
  const pack={id:card.id,kind:'pack',slots:[{slot:0,entry:held}]};
  const sent=[];
  const controls=battleHeroQuick(classic,[],'en',[pack],{master:true,revision:21,send:async action=>{sent.push(action);return true;}});
  assert.equal(controls.stamina,undefined);
  assert.equal(controls.wounds,undefined,'Classic does not inherit Crows wounds');
  assert.equal(controls.vitals[0].label,'Resolve');
  assert.equal(await controls.vitals[0].save(3.5),true);
  assert.equal(sent[0].kind,'edit-hero');
  assert.equal(sent[0].card.classicFields[0].current,3.5);
  assert.equal(sent[0].card.classicFields[0].maximum,6);
  assert.equal(await controls.actions[0].run(),true);
  assert.equal(sent[1].kind,'classic-use-item');
  assert.equal(sent[1].entryId,held.id);
  assert.equal(sent[1].formula,undefined);
  const empty=battleHeroQuick(classic,[],'en',[],{master:true,revision:21,send:async action=>{sent.push(action);return true;}});
  assert.deepEqual(empty.actions.map(a=>a.label),['Unarmed strike','Grab','Escape grab','Knockback','Stand up','Flee','Ready','Taunt']);
  assert.equal(await empty.actions[0].run(),true);assert.equal(sent[2].basicActionId,'unarmed');assert.equal(sent[2].entryId,undefined);assert.equal(sent[2].formula,undefined);
});

test('activation can refresh a rejected revision only with exactly the same active actor and carried stock',async()=>{
 const {sameCrowActivationInputs}=await import('../scripts/vtt-preview/crow-activation-retry.mjs');
 const card={id:'a',crow:{edition:'PT3',strength:2},revision:1};
 const own={id:'s',holder:'a',quantity:1,gear:{ammoRemaining:2}};
 const other={id:'t',holder:'b',quantity:1};
 assert.equal(sameCrowActivationInputs('a',[card],[own,other],[structuredClone(card)],[structuredClone(own),{...other,quantity:2}]),true);
 assert.equal(sameCrowActivationInputs('a',[card],[own],[card],[{...own,gear:{ammoRemaining:1}}]),false);
 assert.equal(sameCrowActivationInputs('a',[card],[own],[{...card,revision:2}],[own]),false);
 assert.equal(sameCrowActivationInputs('a',[card],[own],[],[own]),false);
});

test('Classic action retry compares exact active actor and item, not unrelated stock',async()=>{
 const {sameClassicActivationInputs}=await import('../scripts/vtt-preview/crow-activation-retry.mjs');
 const card={id:'a',name:'Iris',revision:1,classicFields:[]};
 const entry={id:'s',holder:'a',quantity:1,definitionId:'crow-pt3-item-sword'};
 const pack={id:'a',kind:'pack',slots:[{slot:0,entry}]};
 const other={id:'b',kind:'pack',slots:[]};
 const same=(freshCard,freshPack)=>sameClassicActivationInputs('s',[card],[pack,other],freshCard,freshPack);
 assert.equal(same([structuredClone(card)],[structuredClone(pack),{...other,slotCount:4}]),true);
 assert.equal(same([{...card,name:'Changed'}],[pack]),false);
 assert.equal(same([{...card,archived:true}],[pack]),false);
 assert.equal(same([],[pack]),false);
 assert.equal(same([card],[{...pack,slots:[]}]),false);
 assert.equal(same([card],[{...pack,slots:[{slot:0,entry:{...entry,quantity:2}}]}]),false);
 assert.equal(same([card],[{...pack,kind:'stash'}]),false);
 assert.equal(same([card],[{...pack,slots:[{slot:0,entry:{...entry,holder:'b'}}]}]),false);
});
