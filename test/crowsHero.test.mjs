import {crowPlacement,crowStoreLabel,localCrowStock,starterCatalogueKey} from '../scripts/vtt-preview/crow-packing.mjs';
import {crowWalking} from '../scripts/vtt-preview/crow-walking.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rollCrow,readCrow} from '../src/crowsHero.ts';
import {crowRestBlocked} from '../scripts/vtt-preview/crow-wearables.mjs';
import {startPreview} from '../scripts/vtt-preview/server.mjs';
import {backgrounds} from '../src/crowsPT3.ts';
import {nextRoom, roomHeroView, roomView,restoreLegacyCrowStock} from '../scripts/vtt-preview/room-model.mjs';
import {readStoredHeroCards,heroCardBundle} from '../src/vttHeroCards.ts';
import {canChangeCrowEquipment, normalizeCrowEquipment, readStoredInventory,applyInventoryAction,retainCrowEquipment} from '../scripts/vtt-preview/inventory.mjs';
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

test('a shared village stays linked by identity and its name follows current player visibility', async () => {
  const heroIds = [crypto.randomUUID(),crypto.randomUUID()];
  const id = crypto.randomUUID();
  const otherVillage = crypto.randomUUID();
  const player = {id:crypto.randomUUID(),name:'Mira',digest:'a'.repeat(64)};
  const player2 = {id:crypto.randomUUID(),name:'Ren',digest:'b'.repeat(64)};
  const position = {q:0,r:0};
  const locator = 'poi:1:0,0';
  const visibilityKey = 'poi:' + locator + ':village';
  const point = {...position,icon:'/village.svg',fill:'#112233',visibilityKey,noteId:id,
    authorFields:{name:'Burrows',description:'Private village notes'}};
  const map = {crowsSettlements:{byPoi:{[locator]:{home:true}}}};
  const original = {
    state:{mapMode:'crows',revision:0,position}, authorSave:{map}, pois:new Map([['0,0',[point]]]),
    cells:new Map([['0,0',{...position,height:0}]]), marks:[],routes:[],history:['0,0'],
    heroAccess:{players:[player,player2],assignments:{[heroIds[0]]:player.id,[heroIds[1]]:player2.id}},
    heroCards:heroIds.map((id,i) => ({id,revision:0,name:'Crow ' + (i + 1),description:'',
      crow:{version:1,edition:'PT3',village:'Paper village',npc:'Briar'}}))
  };
  const guest = (room, who = player) => roomHeroView(room,'c'.repeat(64),async () => who.digest,true);
  const masterEdit = (room, card, villageId) => nextRoom(room,{
    kind:'edit-hero',id:card.id,cardRevision:card.revision,revision:room.state.revision,
    card:{...card,crow:{...card.crow,villageId}}
  },true,{sharedHeroControl:true});
  assert.equal(await masterEdit(original,original.heroCards[0],otherVillage),null);
  assert.equal((await guest(original)).cards[0].crow.village,'Paper village');
  let room = await masterEdit(original,original.heroCards[0],id);
  room = await masterEdit(room,room.heroCards[1],id);
  assert.deepEqual(room.heroCards.map(card => card.crow.villageId),[id,id]);
  assert.equal(roomView(room,true).heroVillages[0].name,'Burrows');
  let projected = await guest(room);
  assert.doesNotMatch(JSON.stringify(projected),new RegExp(id + '|Burrows|Paper village|Private village notes'));
  assert.equal(projected.cards[0].crow.npc,'Briar');
  assert.equal(projected.cards[0].villageNpcContact.name,'Briar');
  assert.equal(projected.cards[0].villageNpcContact.pointId,undefined);
  assert.ok(roomView(room,false,undefined,player.id).villageNpcs.some(n=>n.name==='Briar'&&n.pointId===undefined));
  assert.equal((await guest(original)).cards[0].readOnlyFields,undefined);
  assert.deepEqual(projected.cards[0].readOnlyFields,['village']);
  assert.equal(await nextRoom(room,{kind:'edit-assigned-hero',id:heroIds[0],cardRevision:1,
    card:{...projected.cards[0],crow:{...projected.cards[0].crow,mind:1,village:'Quiet Ford'}}
  },false,{sharedHeroControl:true,heroAccessToken:'c'.repeat(64),digestMap:async () => player.digest}),null);
  assert.equal(room.heroCards[0].crow.village,'Paper village');
  const edited = await nextRoom(room,{kind:'edit-assigned-hero',id:heroIds[0],cardRevision:1,
    card:{...projected.cards[0],crow:{...projected.cards[0].crow,mind:2}}
  },false,{sharedHeroControl:true,heroAccessToken:'c'.repeat(64),digestMap:async () => player.digest});
  assert.equal(edited.heroCards[0].crow.villageId,id);
  assert.equal(edited.heroCards[0].crow.village,'Paper village');
  const disclosed = {...edited,visibilityOverrides:{[visibilityKey]:'show'},personalPointFields:{[id]:{name:[player.id]}}};
  assert.equal((await guest(disclosed)).cards[0].villageName,'Burrows');
  assert.equal((await guest(disclosed)).cards[0].villageNpcContact.pointId,id);
  assert.equal((await guest(disclosed,player2)).cards[0].villageNpcContact.pointId,undefined);
  assert.equal((await guest(disclosed,player2)).cards[0].villageName,undefined);
  // A resume in EN may carry a single legacy display name, but the
  // confirmed map's authored pair stays available in each permitted locale.
  const names={ru:'Северный фонарь',en:'Burrows'};
  const bilingual={...disclosed,authorSave:{map:{...map,editorNames:{[locator]:names}}}};
  assert.deepEqual(roomView(bilingual,true).heroVillages[0].names,names);
  assert.deepEqual((await guest(bilingual)).cards[0].villageNames,names);
  assert.equal((await guest(bilingual,player2)).cards[0].villageNames,undefined);
  assert.doesNotMatch(JSON.stringify(await guest(bilingual,player2)),/Северный фонарь|Burrows/);
  const renamed = {...disclosed,heroCards:readStoredHeroCards(structuredClone(edited.heroCards)),
    pois:new Map([['0,0',[{...point,authorFields:{name:'New Burrows'}}]]])};
  projected = await guest(renamed);
  assert.equal(projected.cards[0].villageName,'New Burrows');
  assert.equal(projected.cards[0].crow.villageId,undefined);
  const replaced = {...renamed,pois:new Map([['0,0',[{...point,noteId:otherVillage}]]])};
  assert.equal((await guest(replaced)).cards[0].villageName,undefined);
  assert.equal(replaced.heroCards[1].crow.npc,'Briar');
});

test('backpack placement uses owned live stock and is cleared atomically on depletion', async () => {
  const id=crypto.randomUUID();
  const apply=(room,action)=>nextRoom(room,action,true,{sharedHeroControl:true});
  const ready=await apply({state:{mapMode:'crows',revision:0}},{kind:'create-hero',id,generateCrow:true,ru:false});
  const ration=ready.inventory.entries.find(entry=>entry.name==='Ration');
  const hero=ready.heroCards[0];
  const field=Object.keys(hero.crow).find(key=>hero.crow[key]===ration.id);
  assert.match(field,/^(slotEntry|beltEntry)/);
  const edit={kind:'edit-hero',id,cardRevision:hero.revision,revision:1,card:{...hero,crow:{...hero.crow,[field]:crypto.randomUUID()}}};
  assert.equal(await apply(ready,edit),null);
  const spent=await apply(ready,{kind:'inventory-spend',requestId:crypto.randomUUID(),revision:1,
    entryId:ration.id,quantity:6});
  assert.equal(spent.heroCards[0].crow[field],undefined);
  assert.equal(spent.heroCards[0].revision,hero.revision+1);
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
      for (const [dependency, verify] of [
        ['./crow-wearables.mjs', rules => {
          assert.equal(rules.crowRestBlocked({wornItems:{ring:4}}),true);
          assert.equal(rules.crowRestBlocked({wornItems:{ring:3}}),false);
        }],
        ['./crow-walking.mjs', rules => {
          assert.equal(rules.crowWalking({speed:0}).speed,0);
          assert.equal(rules.crowWalking({}).speed,null);
        }]
      ]) {
        assert.ok(source.includes(dependency));
        const rules=await fetch(new URL(dependency,sheet.url));
        assert.equal(rules.status,200);
        assert.match(rules.headers.get('content-type'),/^text\/javascript\b/);
        verify(await import('data:text/javascript;base64,'+Buffer.from(await rules.text()).toString('base64')));
      }
    }
  } finally {
    await preview.close();
  }
});


test('one inventory entry cannot occupy two slots or impose two wound penalties', () => {
  const holder = '6bdd69fb-bae0-4bdb-a254-9ba9d3402540';
  const id = '871fd509-0afc-4e15-8a25-1ac52630e443';
  const inventory = {entries:[{holder,id,name:'Knife',quantity:1}]};
  const invalid = {version:1,edition:'PT3',speed:5,wound1:1,wound2:1,slotEntry2:id,slotEntry1:id};
  assert.equal(canChangeCrowEquipment(invalid,{},holder,inventory),false);
  const recovered = normalizeCrowEquipment(invalid,holder,inventory);
  assert.equal(recovered.slotEntry1,id);
  assert.equal(recovered.slotEntry2,undefined);
  assert.equal(recovered.wound2,1);
  assert.deepEqual(crowWalking(invalid),{base:5,injuredSlots:[1],speed:4});
  const moved = {...recovered,slotEntry1:undefined,slotEntry2:id,wound2:0};
  delete moved.slotEntry1;
  assert.equal(canChangeCrowEquipment(moved,recovered,holder,inventory),true);
  assert.equal(crowWalking(moved).speed,5);
});


const pt3Footprints=[9,9,9,9,9,11,10,9,8,11,10,10,10,9,8,10,10,11,9,11,9,10,10,9,11,9,11,8,11,10,10,10,9,10,10,13];
const generate=(room,id)=>nextRoom(room,{kind:'create-hero',id,generateCrow:true,ru:false},true,{sharedHeroControl:true});
const freshCrowRoom=()=>({state:{mapMode:'crows',revision:0}});
test('normal Crows creation places all 36 PT3 kits once, with an empty named home',async()=>{
  const random=Math.random;
  try {
    for(let i=0;i<36;i++){
      const expected=[Math.floor(i/6),i%6,5,5,5];
      Math.random=()=>((expected.shift()??0)+.25)/6;
      const id=crypto.randomUUID(), room=await generate(freshCrowRoom(),id);
      assert.ok(room,i);
      const card=room.heroCards[0], inventory=room.inventory.entries;
      const {anchors,occupied}=crowPlacement(card.crow,inventory);
      assert.equal(occupied.size,pt3Footprints[i],card.crow.background);
      assert.equal(anchors.size,inventory.filter(row=>!row.containedIn).length);
      assert.ok([...occupied.keys()].every(place=>!place.startsWith('hand:')));
      const purse=inventory.find(row=>row.gear?.coinPurse);
      const money=inventory.find(row=>row.name==='gc');
      assert.equal(money.containedIn,purse.id);
      assert.equal(money.quantity,18+(i===25||i===27?50:0));
      const homes=room.expedition.stores.filter(store=>store.home);
      assert.deepEqual(homes.map(({owner,name})=>[owner,name]),[[id,'Дом '+card.name]]);
      assert.ok(inventory.every(row=>row.holder===id));
      assert.equal(room.expedition.profiles.find(row=>row.id===id).away,true);
      assert.equal(await generate(room,id),room);
      if(inventory.some(row=>/\(pet\)/.test(row.name)))assert.fail('pet emitted as inventory');
      const pets=(room.expedition.assets.length+(room.roster?.pets?.length??0));
      assert.equal(pets,[18,20,24,27].includes(i)?1:0,'pet count '+i);
    }
  }finally{Math.random=random;}
});

test('one receipt moves a whole Crows item and its purse contents, without losing either ID',async()=>{
  const id=crypto.randomUUID(), room=await generate({state:{mapMode:'crows',revision:0,position:{q:0,r:0}}},id);
  const purse=room.inventory.entries.find(row=>row.gear?.coinPurse);
  const money=room.inventory.entries.find(row=>row.containedIn===purse.id);
  const home=room.expedition.stores[0].id;
  const move={kind:'inventory-transfer',requestId:crypto.randomUUID(),revision:room.state.revision,
    holder:home,entryId:purse.id,quantity:1};
  const action=(doc,command)=>nextRoom(doc,command,true,{sharedHeroControl:true});
  const moved=await action(room,move);
  assert.ok(moved);
  assert.deepEqual(moved.inventory.entries.filter(row=>row.holder===home).map(row=>row.id),[purse.id,money.id]);
  assert.equal(crowPlacement(moved.heroCards[0].crow,moved.inventory.entries.filter(row=>row.holder===id)).anchors.has(purse.id),false);
  assert.equal(await action(moved,move),moved);
  const earlier=crowPlacement(room.heroCards[0].crow,room.inventory.entries).anchors.get(purse.id);
  const back=await action(moved,{...move,holder:id,place:earlier,requestId:crypto.randomUUID(),revision:moved.state.revision});
  assert.equal(back.inventory.entries.find(row=>row.id===money.id).holder,id);
  assert.equal(crowPlacement(back.heroCards[0].crow,back.inventory.entries).anchors.get(purse.id),earlier);
});

test('partial ration transfer is atomic; a retry cannot mint more food or overwrite an occupied place',async()=>{
  const id=crypto.randomUUID(), room=await generate({state:{mapMode:'crows',revision:0,position:{q:0,r:0}}},id);
  const ration=room.inventory.entries.find(row=>row.quantity===6&&row.name==='Ration');
  assert.ok(ration);
  const home=room.expedition.stores[0].id, requestId=crypto.randomUUID();
  const act=(doc,action)=>nextRoom(doc,action,true,{sharedHeroControl:true});
  const move={kind:'inventory-transfer',requestId,revision:room.state.revision,
    holder:home,entryId:ration.id,quantity:2};
  const moved=await act(room,move);
  assert.ok(moved);
  assert.equal(moved.inventory.entries.find(row=>row.id===ration.id).quantity,4);
  assert.deepEqual(moved.inventory.entries.find(row=>row.id===requestId),
    {...ration,id:requestId,holder:home,quantity:2});
  assert.equal(await act(moved,move),moved);
  const place=crowPlacement(room.heroCards[0].crow,room.inventory.entries).anchors.get(ration.id);
  const occupied={...move,holder:id,entryId:requestId,place,revision:moved.state.revision,requestId:crypto.randomUUID()};
  assert.equal(await act(moved,occupied),null);
  assert.equal(moved.inventory.entries.find(row=>row.id===requestId).holder,home);
});


test('old generated supplies get precise PT3 widths and pets keep IDs; a lookalike is not migrated',()=>{
  const make=(rolls,ru)=>{
    const random=()=>((rolls.shift()??0)+.25)/6;
    const {card,kit}=rollCrow(ru,random);
    return {card:{...card,id:crypto.randomUUID()},kit};
  };
  const names=[make([5,5,0,0,0],false),make([3,2,0,0,0],true)];
  const heroCards=names.map(hero=>hero.card);
  let inventory;
  const issue=(id,name,quantity)=>{
    const requestId=crypto.randomUUID();
    inventory=applyInventoryAction(inventory,{kind:'inventory-add',requestId,revision:0,holder:id,name,quantity},
      'master',heroCards,()=>true,0);
    return requestId;
  };
  for(const {card,kit} of names)for(const item of kit)issue(card.id,item.name,item.quantity);
  const dogId=inventory.entries.find(row=>row.name==='Dog (pet)').id;
  const manual=issue(heroCards[0].id,'Light armor',1);
  const original=inventory.entries.find(row=>row.name==='Light armor').id;
  const home=crypto.randomUUID();
  const dog=inventory.entries.find(row=>row.id===dogId);
  dog.holder=home;
  const expedition={assets:[],stores:[{id:home,home:true,owner:heroCards[1].id,name:'Дом'}]};
  const restored=restoreLegacyCrowStock(inventory,heroCards,expedition,undefined);
  assert.equal(restored.inventory.entries.find(row=>row.id===original).gear.width,2);
  assert.equal(restored.inventory.entries.find(row=>row.id===manual).gear,undefined);
  assert.equal(restored.inventory.entries.some(row=>row.id===dogId),false);
  assert.deepEqual(restored.expedition.assets.map(row=>[row.id,row.holder,row.kind]),[[dogId,home,'pet']]);
  assert.deepEqual(restoreLegacyCrowStock(restored.inventory,heroCards,restored.expedition,restored.roster),restored);
});

test('a blank handwritten Crows hero gets an empty house; v1 imports and Classic remain plain',async()=>{
  const id=crypto.randomUUID(), card={name:'Мира',description:''};
  const action={kind:'create-hero',id,card,revision:0};
  const room=await nextRoom(freshCrowRoom(),action,true,{sharedHeroControl:true});
  assert.deepEqual(room.heroCards[0].crow,{version:1,edition:'PT3'});
  assert.equal(room.expedition.stores[0].owner,id);
  assert.equal(room.expedition.stores[0].name,'Дом Мира');
  assert.equal(room.inventory,undefined);
  const importing={kind:'import-heroes',id:crypto.randomUUID(),bundle:heroCardBundle([card]),revision:room.state.revision};
  const updated=await nextRoom(room,importing,true,{sharedHeroControl:true});
  assert.equal(updated.heroCards[1].crow,undefined);
  assert.equal(updated.expedition.stores.length,1);
  const classic=await nextRoom({state:{mapMode:'classic',revision:0}},action,true,{sharedHeroControl:true});
  assert.equal(classic.heroCards[0].crow,undefined);
  assert.equal(classic.expedition,undefined);
});

test('Only proven catalogue keys translate stock, not a manually identical title',()=>{
 assert.equal(starterCatalogueKey('Рацион'),'Ration');
 assert.equal(localCrowStock({name:'Ration'},true),'Ration');
 assert.equal(localCrowStock({name:'Ration',gear:{catalogue:'Ration'}},true),'Рацион');
 assert.equal(localCrowStock({name:'Рацион',gear:{catalogue:'Ration'}},false),'Ration');
});


test('Crows localizes the built-in shared stash by ID, never by a player’s title',()=>{
  assert.equal(crowStoreLabel({id:'shared',name:'Общий схрон'},false),'Shared stash');
  assert.equal(crowStoreLabel({id:'shared',name:'Shared stash'},true),'Общий схрон');
  assert.equal(crowStoreLabel({id:'custom',name:'Общий схрон'},false),'Общий схрон');
});

test('canonical wearable stack frees its physical cell only when fully worn and refuses doffing into full inventory',async()=>{
 const hero=crypto.randomUUID(),ring=crypto.randomUUID(),fields=Object.fromEntries(
   [...Array.from({length:10},(_,i)=>'slotEntry'+(i+1)),...Array.from({length:4},(_,i)=>'beltEntry'+(i+1)),'handEntry1','handEntry2'].map(key=>[key,crypto.randomUUID()]));
 const entries=Object.entries(fields).filter(([key])=>key!=='slotEntry1').map(([key,id])=>({id,holder:hero,name:key,quantity:1,gear:{width:1,stack:1}}));
 entries.push({id:ring,holder:hero,name:'Life Ring',quantity:4,gear:{width:1,stack:10,itemId:'crow-pt3-item-life-ring'}});
 let r={state:{mapMode:'crows',revision:0},inventory:{version:1,entries,receipts:[]},heroCards:[{id:hero,name:'Test',description:'',revision:0,crow:{version:1,edition:'PT3',...fields,slotEntry1:ring,wornItems:{[ring]:3}}}]};
 const commit=(room,values,positions)=>nextRoom(room,{kind:'edit-hero',id:hero,requestId:crypto.randomUUID(),cardRevision:room.heroCards[0].revision,crowChange:{values,positions}},true,{sharedHeroControl:true});
 const fullWorn=await commit(r,{['crow.wornItems.'+ring]:4,'crow.slotEntry1':null},{slotEntry1:ring});
 assert.ok(fullWorn);assert.equal(fullWorn.heroCards[0].crow.slotEntry1,undefined);
 assert.equal(fullWorn.inventory.entries.find(x=>x.id===ring).quantity,4);
 for(const [key,value] of Object.entries(fields).filter(([key])=>key!=='slotEntry1'))assert.equal(fullWorn.heroCards[0].crow[key],value);
 // Fill the now-free cell with another carried object; no new parallel
 // magic inventory state or quantity changes are needed.
 r=await nextRoom(fullWorn,{kind:'inventory-add',holder:hero,place:'pack:1',name:'Full slot',quantity:1,revision:fullWorn.state.revision,requestId:crypto.randomUUID()},true,{sharedHeroControl:true});
 assert.ok(r);const occupant=r.heroCards[0].crow.slotEntry1;assert.notEqual(occupant,ring);
 assert.equal(await commit(r,{['crow.wornItems.'+ring]:3},{}),null,'cannot unwear when no position exists');
 assert.equal(await commit(r,{['crow.wornItems.'+ring]:3,'crow.slotEntry1':ring},{slotEntry1:occupant}),null,'cannot evict an unrelated carried object');
 const spent=await nextRoom(r,{kind:'inventory-spend',entryId:occupant,quantity:1,revision:r.state.revision,requestId:crypto.randomUUID()},true,{sharedHeroControl:true});assert.ok(spent);
 const doff=await commit(spent,{['crow.wornItems.'+ring]:3,'crow.slotEntry1':ring},{slotEntry1:null});assert.ok(doff);
 assert.equal(doff.inventory.entries.find(x=>x.id===ring).quantity,4);assert.equal(doff.heroCards[0].crow.slotEntry1,ring);
 assert.equal(doff.heroCards[0].crow.wornItems[ring],3);
 for(const [key,value] of Object.entries(fields).filter(([key])=>key!=='slotEntry1'))assert.equal(doff.heroCards[0].crow[key],value);
});
