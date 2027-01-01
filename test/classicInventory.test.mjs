import test from 'node:test';
import assert from 'node:assert/strict';
import {applyClassicInventory,classicHolders,classicSlotView} from '../scripts/vtt-preview/classic-inventory.mjs';
import {classicSlotCapacity,classicSelectionEntry} from '../scripts/vtt-preview/classic-inventory-ui.mjs';
import {readStoredInventory} from '../scripts/vtt-preview/inventory.mjs';

const uid=n=>'49e0dd19-1ed6-4d10-9082-'+String(n).padStart(12,'0');
const hero=uid(1), other=uid(2), stash=uid(3), pet=uid(4);
const cards=[{id:hero,name:'Лис'},{id:other,name:'Сова'}];
const expedition={stores:[{id:stash,owner:hero,name:'Дом'}],
  assets:[{id:pet,holder:stash,name:'Осёл',kind:'pet'}]};
const only=classicHolders(cards,expedition,id=>id===hero);
function create(operations={}){
  return {kind:'classic-inventory-add',holder:hero,slot:0,definitionId:'crow-pt3-item-heavy-armor',requestId:uid(10),revision:0,...operations};
}
const apply=(stock,act,holders=only,rev=0)=>applyClassicInventory(stock,act,'master',holders,rev);

test('one slot for heavy armor; custody changes preserve same instance and clear worn outside pack',()=>{
  let model=apply(undefined,create());
  const id=uid(10);
  assert.deepEqual(model.entries,[{id,holder:hero,slot:0,quantity:1,name:'Heavy Armor',definitionId:'crow-pt3-item-heavy-armor'}]);
  assert.equal(apply(model,create()),model);
  const wear={kind:'classic-inventory-wear',entryId:id,worn:true,requestId:uid(11),revision:0};
  model=apply(model,wear); assert.equal(model.entries[0].worn,true);
  const move={kind:'classic-inventory-move',entryId:id,requestId:uid(12),holder:stash,slot:1,revision:0};
  assert.equal(apply(model,{...move,holder:other}),null);
  model=apply(model,move); assert.equal(model.entries[0].id,id);
  assert.equal(model.entries[0].holder,stash);assert.equal(model.entries[0].worn,undefined);
  assert.equal(apply(model,move),model);
  model=apply(model,{...move,holder:pet,requestId:uid(13)});
  assert.equal(model.entries[0].holder,pet);
  assert.deepEqual(readStoredInventory(model,[...cards,{id:stash},{id:pet}],true),model);
  assert.throws(()=>readStoredInventory(model,[...cards,{id:stash},{id:pet}]),/Classic/);
});
test('existing stack and reference remain one row; remove only empty slots and shift stable items',()=>{
  const existing={id:uid(6),holder:hero,quantity:41,name:'Мел',cardId:'reading-1'};
  const old={version:1,entries:[existing],receipts:[]};
  const resize={kind:'classic-inventory-resize',holder:hero,requestId:uid(20),revision:0};
  assert.equal(apply(old,{...resize,slot:0}),null);
  let model=apply(old,resize);
  assert.deepEqual(model.entries,[{...existing,slot:0}]);
  model=apply(model,create({slot:2}));
  model=apply(model,{...resize,slot:1,requestId:uid(21)});
  assert.equal(model.entries[1].slot,1);
  assert.equal(model.entries[0].quantity,41);
  assert.equal(classicSlotView(model,hero).count,3);
  assert.deepEqual(readStoredInventory(model,cards,true),model);
});
test('foreign hero, stash, and pet do not become authorized holders',()=>{
  const foreign=classicHolders(cards,expedition,id=>id===other);
  assert.deepEqual(foreign.map(h=>h.id),[other]);
  assert.equal(apply(undefined,create({holder:pet}),foreign),null);
  const model=apply(undefined,create());
  assert.equal(apply(model,{kind:'classic-inventory-move',entryId:uid(10),requestId:uid(9),holder:'shared',slot:0,revision:0},foreign),null);
});

test('authorized occupied slots swap atomically across holders, retaining item IDs',()=>{
  let model=apply(undefined,create());
  model=apply(model,{kind:'classic-inventory-wear',entryId:uid(10),worn:true,requestId:uid(110),revision:0});
  model=apply(model,create({holder:stash,requestId:uid(111),definitionId:'crow-pt3-item-sword'}));
  const move={kind:'classic-inventory-move',entryId:uid(10),holder:stash,slot:0,requestId:uid(112),revision:0};
  assert.equal(apply(model,move,only.filter(h=>h.id!==stash)),null);
  const moved=apply(model,move);
  assert.deepEqual(moved.entries.map(({id,holder,slot,worn})=>({id,holder,slot,worn})),[
    {id:uid(10),holder:stash,slot:0,worn:undefined},{id:uid(111),holder:hero,slot:0,worn:undefined}
  ]);
  assert.deepEqual(readStoredInventory(moved,[...cards,{id:stash},{id:pet}],true),moved);
});

 test('Classic capacity counts physical slots, not quantity; stale source identity and address invalidate selection',()=>{
 const entry={id:uid(6),holder:stash,name:'Rope',quantity:50},selection={id:entry.id,holder:stash,slot:0};
 const holder={id:stash,kind:'stash',slotCount:2,slots:[{slot:0,entry}]};
 assert.deepEqual(classicSlotCapacity(holder),{used:1,free:1,total:2});
 assert.equal(classicSelectionEntry([holder],selection),entry);
 assert.equal(classicSelectionEntry([],selection),undefined,'remote holder missing in projection');
 assert.equal(classicSelectionEntry([{...holder,slots:[{slot:1,entry}]}],selection),undefined,'reordered slot cannot be retargeted');
 assert.equal(classicSelectionEntry([{...holder,slots:[{slot:0,entry:{...entry,id:uid(7)}}]}],selection),undefined,'different item cannot inherit armed selection');
 assert.deepEqual(classicSlotCapacity({...holder,slotCount:1}),{used:1,free:0,total:1});
});
