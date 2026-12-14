import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rollCrow,readCrow} from '../src/crowsHero.ts';
import {crowRestBlocked} from '../scripts/vtt-preview/crow-wearables.mjs';
import {startPreview} from '../scripts/vtt-preview/server.mjs';
import {backgrounds} from '../src/crowsPT3.ts';
import {nextRoom} from '../scripts/vtt-preview/room-model.mjs';
import {readStoredHeroCards,heroCardBundle} from '../src/vttHeroCards.ts';
import {readStoredInventory,applyInventoryAction,retainCrowEquipment} from '../scripts/vtt-preview/inventory.mjs';
import {readReferenceLibrary} from '../scripts/vtt-static/reference-library.mjs';
import {assignedHeroView} from '../scripts/vtt-preview/hero-access.mjs';

test('PT3 ordered pairs, kit and fixed statistics',()=>{
  assert.equal(new Set(backgrounds.map(b=>b.name)).size,36);
  assert.equal(backgrounds[1].name,'Acolyte of the Healer');
  assert.equal(backgrounds[6].name,'Apprentice Mage');
  for(let i=0;i<36;i++) {
    const row=backgrounds[i];
    for(const n of [0,.28,.55,.99]) {
      const dice=[Math.floor(i/6)/6,i%6/6];
      const {card:{crow},kit}=rollCrow(false,()=>dice.shift()??n);
      assert.equal(crow.background,row.name);
      assert.deepEqual(readCrow(crow),crow);
      assert.ok(row.boost.some(key=>crow[key]===2));
      assert.equal(crow.agility+crow.mind+crow.strength,3);
      assert.equal(crow.maxEffort,2);
      assert.equal(crow.speed,5);
      assert.equal(kit.find(item=>item.name==='gc').quantity,crow.rolls.slice(2).reduce((a,b)=>a+b)+([25,27].includes(i)?50:0));
      assert.ok(kit.some(item=>item.name==='Ration' && item.quantity===6));
    }
  }
});

test('equipment references use current Crows card rights and the current hero assignment', async () => {
  const heroId = crypto.randomUUID();
  const reader = {id:crypto.randomUUID(), name:'Mira', digest:'a'.repeat(64)};
  const other = {id:crypto.randomUUID(), name:'Ren', digest:'b'.repeat(64)};
  const entry = {id:crypto.randomUUID(), holder:heroId, name:'Ration', quantity:0, cardId:'item-1'};
  const card = {id:'item-1', type:'item', title:'Named ration', text:'Private ingredients', readerIds:[reader.id],
    sections:[{id:'secret-section', title:'Preparation', text:'Hidden preparation'}]};
  const room = {state:{mapMode:'crows',revision:4}, heroCards:[{id:heroId,name:'Mira'}],
    heroAccess:{players:[reader,other],assignments:{[heroId]:[reader.id]}},
    inventory:{entries:[entry]},referenceLibrary:{cards:[card]}};
  const view = (current, digest = reader.digest) => assignedHeroView(current, 'c'.repeat(64), async () => digest, true);
  const permitted = await view(room);
  assert.deepEqual(permitted.inventory,[{id:entry.id,holder:heroId,name:'Ration',quantity:0,
    card:{title:'Named ration',text:'Private ingredients'}}]);
  assert.doesNotMatch(JSON.stringify(permitted), /item-1|Hidden preparation/);
  const visibleAfter = cards => view({...room,referenceLibrary:{cards}});
  const renamed = await visibleAfter([{...card,title:'Renamed ration'}]);
  assert.equal(renamed.inventory[0].card.title,'Renamed ration');
  for (const changed of [[{...card,readerIds:[],public:true}], [{...card,id:'item-2'}]]) {
    const refreshed = await visibleAfter(changed);
    assert.deepEqual(refreshed.inventory,[{id:entry.id,holder:heroId,name:'Ration',quantity:0}]);
    assert.doesNotMatch(JSON.stringify(refreshed), /item-1|Private ingredients/);
  }
  const transferred = {...room,heroAccess:{...room.heroAccess,assignments:{[heroId]:[other.id]}}};
  assert.deepEqual((await view(transferred)).inventory,[]);
  assert.deepEqual((await view(transferred,other.digest)).inventory,
    [{id:entry.id,holder:heroId,name:'Ration',quantity:0}]);
  assert.equal((await view(room,'d'.repeat(64))).authorized,false);
});

test('one committed creation, empty balance survives restoration and replay',async()=>{
  const id=crypto.randomUUID();
  const action={kind:'create-hero',id,generateCrow:true,ru:false};
  const apply=(room,cmd=action)=>nextRoom(room,cmd,true,{sharedHeroControl:true});
  assert.equal(await apply({state:{mapMode:'classic'}}),null);
  const room=await apply({state:{mapMode:'crows',revision:0}});
  assert.equal(await apply(room),room);
  const ration=room.inventory.entries.find(e=>e.name==='Ration');
  const spent=applyInventoryAction(room.inventory,{kind:'inventory-spend',requestId:crypto.randomUUID(),
    revision:1,quantity:6,entryId:ration.id},'master',room.heroCards,()=>true,1);
  const heroCards=readStoredHeroCards(structuredClone(room.heroCards));
  const restored={...room,heroCards,inventory:readStoredInventory(spent,heroCards)};
  assert.equal(await apply(restored),restored);
  assert.equal(restored.inventory.entries.find(e=>e.id===ration.id).quantity,0);
  assert.deepEqual(restored.heroCards,room.heroCards);
  assert.equal(heroCardBundle(heroCards).cards[0].crow,undefined);
});

test('backpack placement uses owned live stock and is cleared atomically on depletion', async () => {
  const id=crypto.randomUUID();
  const apply=(room,action)=>nextRoom(room,action,true,{sharedHeroControl:true});
  const ready=await apply({state:{mapMode:'crows',revision:0}},{kind:'create-hero',id,generateCrow:true,ru:false});
  const ration=ready.inventory.entries.find(entry=>entry.name==='Ration');
  const hero=ready.heroCards[0];
  const edit={kind:'edit-hero',id,cardRevision:hero.revision,revision:1,
    card:{...hero,crow:{...hero.crow,slotEntry1:ration.id}}};
  assert.equal(await apply(ready,{...edit,card:{...edit.card,crow:{...edit.card.crow,slotEntry1:crypto.randomUUID()}}}),null);
  const equipped=await apply(ready,edit);
  assert.equal(equipped.heroCards[0].crow.slotEntry1,ration.id);
  const spent=await apply(equipped,{kind:'inventory-spend',requestId:crypto.randomUUID(),revision:2,
    entryId:ration.id,quantity:6});
  assert.equal(spent.heroCards[0].crow.slotEntry1,undefined);
  assert.equal(spent.heroCards[0].revision,equipped.heroCards[0].revision+1);
  assert.equal(spent.inventory.entries.find(row=>row.id===ration.id).quantity,0);
});

test('PT3 wearable count uses worn stock and blocks rest above three, separate from armor', async () => {
  const hero = crypto.randomUUID();
  const guest = {id:crypto.randomUUID(), name:'Mira',digest:'a'.repeat(64)};
  const apply = (room,action,master=true) => nextRoom(room,action,master,{
    sharedHeroControl:true,heroAccessToken:'b'.repeat(64),digestMap:async () => guest.digest});
  const initial = await apply({state:{revision:0,mapMode:'crows'}},
    {kind:'create-hero',id:hero,revision:0,card:{name:'Mira',description:''}});
  const ref = (id,crowsEquipment) => ({id,type:'item',title:id,text:'Hidden text',crowsEquipment,readerIds:[guest.id]});
  const wearables = ref('rings','wearable');
  const armor = ref('armor','armor');
  const library = readReferenceLibrary({version:1,cards:[wearables,armor],tables:[],results:[]});
  const stock = (cardId,quantity) => ({id:crypto.randomUUID(),holder:hero,name:cardId,cardId,quantity});
  const rings = stock('rings',4);
  const suit = stock('armor',1);
  const room = {...initial,referenceLibrary:library,inventory:{version:1,entries:[rings,suit],receipts:[]},
    heroAccess:{revision:0,players:[guest],assignments:{[hero]:[guest.id]}}};
  const sheet = {version:1,edition:'PT3',slotEntry1:rings.id,slotEntry2:suit.id,armorEntry:suit.id,wornItems:{[rings.id]:3}};
  const save = (current,crow,master=true) => apply(current,{kind:master?'edit-hero':'edit-assigned-hero',
    id:hero,cardRevision:current.heroCards[0].revision,revision:current.state.revision,
    card:{name:'Mira',description:'',crow}},master);
  const packed = await save(room,sheet,false);
  assert.ok(packed);
  assert.equal(crowRestBlocked(packed.heroCards[0].crow),false);
  assert.equal(await save(packed,{...sheet,wornItems:{[rings.id]:4}},false),null,'packing reserves one item');
  assert.equal(await save(packed,{...sheet,wornItems:{[suit.id]:1}},false),null,'a suit is never wearable stock');
  const {slotEntry1: _packedRing, ...ready} = sheet;
  const overload = {...ready,wornItems:{[rings.id]:4}};
  const restricted = {...packed,referenceLibrary:{...library,cards:[{...wearables,readerIds:[]},armor]}};
  assert.equal(await save(restricted,overload,false),null,'guest cannot equip another unreadable linked item');
  const overloaded = await save(packed,overload,false);
  const confirmed = overloaded.heroCards[0].crow;
  assert.equal(crowRestBlocked(confirmed),true);
  assert.equal(confirmed.armorEntry,suit.id);
  const restored = readStoredHeroCards(structuredClone(overloaded.heroCards));
  assert.equal(crowRestBlocked(restored[0].crow),true);
  assert.deepEqual(restored[0].crow,confirmed);
  const spent = await apply(overloaded,{kind:'inventory-spend',requestId:crypto.randomUUID(),
    revision:overloaded.state.revision,entryId:rings.id,quantity:1});
  assert.equal(crowRestBlocked(spent.heroCards[0].crow),false);
  assert.equal(spent.heroCards[0].crow.wornItems[rings.id],3);
  const unlinked = retainCrowEquipment(overloaded.heroCards,overloaded.inventory,{...library,cards:[armor]});
  assert.equal(crowRestBlocked(unlinked[0].crow),false);
  assert.equal(unlinked[0].crow.armorEntry,suit.id);
  assert.equal(crowRestBlocked(readCrow({version:1,edition:'PT3',wearables:4})),false);
});

test('the split preview serves the Crows sheet and its browser-ready wearable rules on both origins', async () => {
  const preview=await startPreview({playerPort:0});
  try {
    assert.notEqual(preview.base,preview.playerBase);
    for (const origin of [preview.base,preview.playerBase]) {
      const sheet=await fetch(new URL('/crow-sheet.mjs',origin));
      assert.equal(sheet.status,200);
      const source=await sheet.text();
      const dependency=source.match(/from '([^']+)'/)?.[1];
      assert.ok(dependency,'the sheet loads shared wearable rules');
      const rules=await fetch(new URL(dependency,sheet.url));
      assert.equal(rules.status,200);
      assert.match(rules.headers.get('content-type'),/^text\/javascript\b/);
      const browserRules=await import('data:text/javascript;base64,'+Buffer.from(await rules.text()).toString('base64'));
      assert.equal(browserRules.crowRestBlocked({wornItems:{ring:4}}),true);
      assert.equal(browserRules.crowRestBlocked({wornItems:{ring:3}}),false);
    }
  } finally {
    await preview.close();
  }
});
