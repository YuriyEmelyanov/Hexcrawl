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
