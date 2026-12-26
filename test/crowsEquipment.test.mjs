import {test} from 'node:test';
import assert from 'node:assert/strict';
import {crowEquipment} from '../scripts/vtt-preview/crow-equipment.mjs';
import {canChangeCrowEquipment,normalizeCrowEquipment} from '../scripts/vtt-preview/inventory.mjs';
import {exportCrowHero,nextRoom} from '../scripts/vtt-preview/room-model.mjs';

const uuid=i=>'74919438-1e0f-4549-ae4d-'+String(i).padStart(12,'0');
const heroId=uuid(1),slot=uuid(2),reader=uuid(3),other=uuid(4);
const crow={version:1,edition:'PT3',slotEntry1:slot,armorEntry:slot};
const makeInventory=(gear,cardId)=>({version:1,entries:[{id:slot,holder:heroId,name:'Suit',quantity:1,gear,cardId}],receipts:[]});
const gear=(kind,width)=>({itemId:'crow-pt3-item-'+kind,width,stack:1});
test('public protection is derived from the exact PT3 entry, with a pack-only suit',()=>{
 for(const [kind,width,defense] of [['light-armor',2,5],['medium-armor',3,10],['heavy-armor',4,15]]) {
  const builtIn=gear(kind,width),inventory=makeInventory(builtIn);
  assert.deepEqual(crowEquipment(builtIn),{kind:'armor',defense});
  assert.equal(canChangeCrowEquipment(crow,{},heroId,inventory,undefined,reader),true);
  assert.equal(normalizeCrowEquipment(crow,heroId,inventory).armorEntry,slot);
  const uncarried={...crow,slotEntry1:undefined,handEntry1:slot};
  assert.equal(normalizeCrowEquipment(uncarried,heroId,inventory).armorEntry,undefined);
 }
 const shield=gear('shield',1);
 assert.deepEqual(crowEquipment(shield),{kind:'shield',defense:5});
 assert.equal(canChangeCrowEquipment(crow,{},heroId,makeInventory(shield),undefined,reader),false);
 assert.deepEqual(crowEquipment({catalogue:'Light armor',width:2,stack:1}),{kind:'armor',defense:5});
 assert.equal(crowEquipment({name:'Heavy Armor'}),undefined);
});

test('custom armor only equips with reference reading access, and cannot reclassify public gear',()=>{
 const cardId=uuid(7),inventory=makeInventory({width:1,stack:1},cardId);
 const library={cards:[{id:cardId,type:'item',crowsEquipment:'armor',readerIds:[reader]}]};
 assert.equal(canChangeCrowEquipment(crow,{},heroId,inventory,library,reader),true);
 assert.equal(canChangeCrowEquipment(crow,{},heroId,inventory,library,other),false);
 assert.equal(canChangeCrowEquipment(crow,{},heroId,makeInventory(gear('shield',1),cardId),library,reader),false);
});

test('built-in worn suit survives portable export and import without a custom reference',async()=>{
 const heroCards=[{id:heroId,revision:0,name:'Мира',description:'',crow}];
 const inventory=makeInventory({...gear('light-armor',2),catalogue:'Light armor'},uuid(7));
 const room={state:{mapMode:'crows',revision:0},heroCards,inventory,referenceLibrary:{
  cards:[{id:uuid(7),type:'item',title:'Suit',crowsEquipment:'armor'}]
 }};
 const digestMap=async data=>JSON.stringify(data);
 const bundle=await exportCrowHero(room,heroId,true,undefined,digestMap);
 assert.ok(bundle);
 assert.equal(bundle.items[0].equipment,undefined);
 const next=await nextRoom({state:{mapMode:'crows',revision:0}},
  {kind:'import-crow-hero',requestId:uuid(8),bundle},true,{sharedHeroControl:true,digestMap});
 assert.ok(next);
 assert.equal(next.heroCards[0].crow.armorEntry,next.inventory.entries[0].id);
});

test('first suit auto-dons in the backpack; taking it off is explicit and durable',async()=>{
 const room={state:{mapMode:'crows',revision:0,position:{q:0,r:0}},heroCards:[{id:heroId,revision:0,
   name:'Мира',description:'',crow:{edition:'PT3',version:1}}],
   heroAccess:{revision:1,players:[{id:reader,name:'Owner',digest:'a'.repeat(64)},{id:other,name:'Other',digest:'b'.repeat(64)}],
     assignments:{[heroId]:reader}}};
 const options={sharedHeroControl:true,heroAccessToken:'c'.repeat(64),digestMap:async()=> 'a'.repeat(64)};
 const invoke=(before,action,override)=>nextRoom(before,{revision:before.state.revision,requestId:crypto.randomUUID(),...action},false,{...options,...override});
 const add=(before,kind,requestId,place)=>invoke(before,{kind:'inventory-add',holder:heroId,itemId:'crow-pt3-item-'+kind,
  quantity:1,requestId,place});
 const edited=(before,value)=>invoke(before,{kind:'edit-assigned-hero',id:heroId,cardRevision:before.heroCards[0].revision,
  crowChange:{values:{'crow.armorEntry':value},positions:{}}});
 const light=await add(room,'light-armor',slot,'pack:1');
 assert.equal(light.heroCards[0].crow.armorEntry,slot);
 assert.equal(light.heroCards[0].crow.slotEntry1,slot,'wearing does not duplicate or release slots');
 assert.equal(light.heroCards[0].crow.armorAutoDecided,1);
 const off=await edited(light,null);
 assert.equal(off.heroCards[0].crow.armorEntry,undefined);
 assert.equal(off.heroCards[0].crow.slotEntry1,slot);
 const shield=await add(off,'shield',uuid(11),'hand:1');
 const second=await add(shield,'medium-armor',uuid(12),'pack:4');
 assert.equal(second.heroCards[0].crow.armorEntry,undefined,'adding any item after an explicit removal stays off');
 const don=await edited(second,slot);
 assert.equal(don.heroCards[0].crow.armorEntry,slot);
 assert.equal(await edited(don,uuid(11)),null,'shield cannot replace suit');
 assert.equal(await invoke(don,{kind:'inventory-set-defense',entryId:slot,remaining:1},{digestMap:async()=> 'b'.repeat(64)}),null);
 assert.equal(await invoke(don,{kind:'inventory-set-defense',entryId:slot,remaining:6}),null);
 const editDamage={kind:'inventory-set-defense',entryId:slot,remaining:0,revision:don.state.revision,requestId:uuid(20)};
 const damage=await invoke(don,editDamage);
 assert.equal(damage.inventory.entries.find(row=>row.id===slot).gear.defenseRemaining,0);
 assert.equal(await invoke(damage,editDamage),damage,'literal retry uses the receipt');
 assert.equal(await invoke(damage,{...editDamage,remaining:3}),null);
 const damageShield=await invoke(damage,{kind:'inventory-set-defense',entryId:uuid(11),remaining:3});
 assert.equal(damageShield.inventory.entries.find(row=>row.id===uuid(11)).gear.defenseRemaining,3);
 const remove=await edited(damageShield,null);
 const stash=uuid(22),position={q:0,r:0};
 const located={...remove,state:{...remove.state,position},expedition:{...remove.expedition,stores:[...(remove.expedition?.stores??[]),{id:stash,owner:heroId,name:'Лагерь',location:position}]}};
 const pack=await invoke(located,{kind:'inventory-transfer',entryId:slot,holder:stash,quantity:1});
 assert.equal(pack.inventory.entries.find(row=>row.id===slot).gear.defenseRemaining,0);
 const back=await invoke(pack,{kind:'inventory-transfer',entryId:slot,holder:heroId,place:'pack:1',quantity:1});
 assert.equal(back.heroCards[0].crow.armorEntry,undefined,'explicitly off stays off even after moving the only initial suit');
 const exported=await exportCrowHero(back,heroId,true,undefined,options.digestMap);
 assert.equal(exported.items.find(row=>row.gear.itemId.endsWith('light-armor')).gear.defenseRemaining,0);
 const restored=await nextRoom({state:{mapMode:'crows',revision:0}},
   {kind:'import-crow-hero',requestId:uuid(21),bundle:exported},true,options);
 assert.equal(restored.heroCards[0].crow.armorEntry,undefined,'portable preserves explicit off');
 assert.equal(restored.inventory.entries.find(row=>row.gear.itemId.endsWith('light-armor')).gear.defenseRemaining,0);
 assert.equal(restored.inventory.entries.find(row=>row.gear.itemId.endsWith('shield')).gear.defenseRemaining,3);
});

test('generating a starting kit with a suit equips it at its actual backpack anchor',async()=>{
 const originalRandom=Math.random;
 try {
   // Same official 5,5 background on every run: it includes light armor.
   Math.random=()=>0.75;
   const room=await nextRoom({state:{mapMode:'crows',revision:0}},
    {kind:'create-hero',id:heroId,generateCrow:true,ru:false},true,{sharedHeroControl:true});
   const crow=room.heroCards[0].crow;
   const armor=room.inventory.entries.find(row=>crowEquipment(row.gear)?.kind==='armor');
   assert.ok(armor);
   assert.equal(crow.armorEntry,armor.id);
   assert.ok(Object.entries(crow).some(([field,id])=>field.startsWith('slotEntry')&&id===armor.id));
 } finally {Math.random=originalRandom;}
});

test('accepting a damaged first suit preserves its physical value and equips only a pack placement',async()=>{
 const options={sharedHeroControl:true,heroAccessToken:'c'.repeat(64),digestMap:async()=> 'a'.repeat(64)};
 const room={state:{mapMode:'crows',revision:0,position:{q:0,r:0}},heroCards:[
   {id:heroId,revision:0,name:'Мира',description:'',crow:{edition:'PT3',version:1,slotEntry1:slot}},
   {id:uuid(8),revision:0,name:'Астра',description:'',crow:{edition:'PT3',version:1}}],
   heroAccess:{revision:1,players:[{id:reader,name:'Owner',digest:'a'.repeat(64)},{id:other,name:'Other',digest:'b'.repeat(64)}],
     assignments:{[heroId]:reader,[uuid(8)]:other}},
   inventory:makeInventory({...gear('light-armor',2),catalogue:'Light armor',defenseRemaining:0})};
 const transferred=await nextRoom(room,{kind:'inventory-transfer',entryId:slot,holder:uuid(8),quantity:1,
   requestId:uuid(31),revision:0,recipientPlayerId:other},false,options);
 assert.ok(transferred);
 assert.equal(transferred.heroCards[0].crow.armorEntry,undefined);
 assert.equal(transferred.heroCards[1].crow.armorEntry,slot);
 assert.equal(transferred.inventory.entries[0].gear.defenseRemaining,0);
 const belt=await nextRoom(room,{kind:'inventory-place',entryId:slot,holder:heroId,quantity:1,
   requestId:uuid(32),revision:0,place:'belt:1'},false,options);
 assert.equal(belt.heroCards[0].crow.armorEntry,undefined);
});
