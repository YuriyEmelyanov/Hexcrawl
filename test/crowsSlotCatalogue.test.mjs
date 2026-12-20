import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyCrowStock, applyInventoryAction, readStoredInventory} from '../scripts/vtt-preview/inventory.mjs';
import {readCrowPortable} from '../scripts/vtt-preview/crow-portable.mjs';
import {crowItemView} from '../scripts/vtt-preview/crow-item-catalogue.mjs';
import {localCrowStock} from '../scripts/vtt-preview/crow-packing.mjs';
const uuid=()=>crypto.randomUUID();
const actor=uuid(),hero=uuid(),home=uuid(),foreign=uuid();
const heroes=[{id:hero,name:'Hero',revision:0,crow:{version:1,edition:'PT3'}}],stores=[{id:home},{id:foreign}];
const locations=h=>h===hero||h===home;
const apply=(seed, cmd)=>applyCrowStock(seed?.inventory,seed?.heroCards??heroes,stores,{requestId:uuid(),revision:0,...cmd},actor,locations,0);
const add={kind:'inventory-add',name:'Ignored custom name',holder:hero,quantity:1,place:'hand:1'};
const knifeId='crow-pt3-item-knife', spellId='crow-pt3-item-spellbook-minor-healing';

test('explicit base identity derives physical packing and legacy activation tag; id survives custody and portable',()=>{
 const picked=apply(undefined,{...add,itemId:knifeId});assert.ok(picked);
 const knife=picked.inventory.entries[0];
 assert.equal(knife.name,'Knife');
 assert.deepEqual(knife.gear,{width:1,stack:2,itemId:knifeId,catalogue:'Knife'});
 assert.equal(picked.heroCards[0].crow.handEntry1,knife.id);
 assert.equal(localCrowStock(knife,true),'Нож');
 assert.equal(crowItemView(knife,true).kind,'weapon');
 const {holder,...item}=knife;
 const portable=readCrowPortable({schema:'hexcrawl-crows-hero',version:1,edition:'PT3',
   hero:{name:'Hero',description:'',crow:picked.heroCards[0].crow},items:[item],pets:[],cargo:[]});
 assert.equal(portable.items[0].gear.itemId,knifeId);
 const moved=apply(picked,{kind:'inventory-transfer',entryId:knife.id,holder:home,quantity:1});
 assert.equal(moved.inventory.entries[0].holder,home);
 assert.equal(readStoredInventory(moved.inventory,[...heroes,...stores]).entries[0].gear.itemId,knifeId);
 assert.equal(apply(undefined,{...add,place:'hand:2',itemId:spellId}).inventory.entries[0].gear.catalogue,'Spellbook · minor healing');
});

test('manual icon is explicit/cosmetic, catalog ID, space, quantity and permissions checked',()=>{
 const named=apply(undefined,{...add,name:'Knife',iconId:'bowie-knife'}).inventory.entries[0];
 assert.equal(named.gear.catalogue,undefined);
 assert.equal(crowItemView(named,true).kind,'item');
 assert.equal(crowItemView(named,true).icon,'bowie-knife');
 assert.equal(readStoredInventory({version:1,entries:[named],receipts:[]},heroes).entries[0].gear.iconId,'bowie-knife');
 assert.equal(apply(undefined,{...add,itemId:'private/dungeon'}),null);
 assert.equal(apply(undefined,{...add,iconId:'javascript:bad'}),null);
 assert.equal(apply(undefined,{...add,itemId:knifeId,iconId:'bowie-knife'}),null);
 assert.equal(apply(undefined,{...add,itemId:knifeId,quantity:3,holder:home,place:undefined}),null);
 assert.equal(apply(undefined,{...add,itemId:knifeId,holder:foreign,place:undefined}),null);
 assert.equal(apply(undefined,{...add,itemId:'crow-pt3-item-heavy-armor',place:'pack:10'}),null);
 assert.equal(applyInventoryAction(undefined,{...add,itemId:knifeId,requestId:uuid(),revision:0,place:undefined},actor,heroes,locations,0),null);
});

test('whole-slot swap commits both positions once; a footprint cannot cross an edge or a third item',()=>{
 const make=(from,cmd)=>apply(from,{...add,...cmd});
 let seed=make(undefined,{itemId:'crow-pt3-item-tent',place:'pack:2'});
 assert.ok(seed);
 seed=make(seed,{itemId:knifeId,quantity:2,place:'pack:5'});
 seed=make(seed,{name:'Lantern',place:'pack:6'});
 const [tent,knife,lantern]=seed.inventory.entries;
 const move={kind:'inventory-place',entryId:tent.id,swapEntryId:knife.id,holder:hero,quantity:1,place:'pack:5'};
 assert.equal(apply(seed,move),null,'tent would cover the lantern');
 assert.equal(apply(seed,{...move,entryId:knife.id,swapEntryId:tent.id,quantity:1,place:'pack:2'}),null,'cannot exchange a partial stack');
 assert.equal(apply(seed,{...move,place:'pack:6'}),null,'target must still occupy the expected anchor');
 seed=apply(seed,{kind:'inventory-place',entryId:lantern.id,holder:hero,quantity:1,place:'pack:9'});
 const requestId=uuid();
 const result=apply(seed,{...move,requestId});
 assert.ok(result);
 assert.deepEqual(result.inventory.entries,seed.inventory.entries);
 assert.equal(result.heroCards[0].crow.slotEntry2,knife.id);
 assert.equal(result.heroCards[0].crow.slotEntry5,tent.id);
 assert.equal(result.heroCards[0].crow.slotEntry9,lantern.id);
 assert.strictEqual(apply(result,{...move,requestId}).inventory,result.inventory);
 assert.equal(apply(result,{...move,requestId,swapEntryId:lantern.id}),null,'cannot reuse a receipt for a different exchange');
 assert.equal(applyCrowStock(seed.inventory,seed.heroCards,stores,{...move,requestId:uuid(),revision:0},actor,()=>false,0),null);
 const edge=make(result,{name:'Edge',place:'pack:10'});
 const edgeId=edge.inventory.entries.at(-1).id;
 assert.equal(apply(edge,{...move,swapEntryId:edgeId,place:'pack:10'}),null);
});
