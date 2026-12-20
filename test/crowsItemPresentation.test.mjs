import test from 'node:test';
import assert from 'node:assert/strict';
import {backgrounds} from '../scripts/vtt-preview/crow-pt3.mjs';
import {starterCatalogueKey,starterGear} from '../scripts/vtt-preview/crow-packing.mjs';
import {crowItemView,crowKnownItemKeys} from '../scripts/vtt-preview/crow-item-catalogue.mjs';
import {crowItemIconPaths} from '../scripts/vtt-preview/crow-item-icons.mjs';
import {crowPT3ReferenceLibrary,crowPT3TableIds} from '../scripts/vtt-preview/crow-reference-catalog.mjs';
import {readReferenceLibrary,applyReferenceAction} from '../scripts/vtt-static/reference-library.mjs';
const item=key=>crowItemView({name:'untrusted name',gear:{...starterGear(key),catalogue:key}},true);
test('starter-kit catalogue keys have object silhouettes, type and label-independent metadata',()=>{
 const keys=new Set(backgrounds.flatMap(({kit})=>kit.map(([name])=>starterCatalogueKey(name)).filter(Boolean)));
 assert.ok(keys.size>70);
 for(const key of keys){
  const view=item(key);
  assert.notEqual(view.kind,'item',key);
  assert.notEqual(view.icon,'wooden-crate',key);
  assert.ok(crowItemIconPaths[view.icon]?.[1].length,key);
 }
 assert.notEqual(item('Knife').icon,item('Sword').icon);
 assert.notEqual(item('Spellbook · minor healing').icon,item('Spellbook · spark').icon);
 assert.equal(item('Spellbook · minor healing').kind,item('Spellbook · spark').kind);
 assert.equal(crowItemView({name:'Knife'},true).kind,'item','manual text never silently adopts rules');
 assert.equal(item('Light armor').effect.maximumAD,5);
 assert.equal(item('Light armor').effect.currentAD,undefined);
});
test('starter items reuse the pick-only Crows reference table',()=>{
 const library=readReferenceLibrary(crowPT3ReferenceLibrary('ru'));
 const table=library.tables.find(row=>row.id===crowPT3TableIds.starterItems);
 assert.equal(table.rows.length,207);
 assert.equal(table.kindId,'items');
 assert.equal(table.usage,'lookup');
 assert.match(table.rows.find(row=>row.id==='crow-pt3-item-knife').text,/Нож.*Оружие.*Атака.*Мест/);
 assert.throws(()=>applyReferenceAction(library,{kind:'reference-roll',tableId:table.id,requestId:'blocked'}),{code:'lookup-only'});
});

test('all PT3 inventory renders from original glyphs; spellbooks keep distinctive marks',async()=>{
 const {crowPT3BaseItems}=await import('../scripts/vtt-preview/crow-pt3-base-items.mjs');
 const {crowPT3OriginalIcon}=await import('../scripts/vtt-preview/crow-item-icons.mjs');
 const rows=crowPT3BaseItems.map(item=>[item,crowItemView({gear:{itemId:item.id}},true)]);
 const glyphs=new Set(rows.map(([,view])=>view.icon));
 assert.ok(glyphs.size>=100);
 for(const [item,view] of rows){
   const [viewBox,paths]=crowItemIconPaths[view.icon];
   assert.equal(viewBox,24);
   assert.ok(paths.every(path=>/^M[\d .A-Za-z,-]+$/.test(path)));
   if(item.kind==='spellbook')assert.ok(crowPT3OriginalIcon(item.id),item.id);
 }
 const spells=new Set(rows.flatMap(([item,view])=>item.kind==='spellbook'?[view.icon]:[]));
 assert.equal(spells.size,81);
 assert.equal(rows.find(([row])=>row.id==='crow-pt3-item-spellbook-spark')[1].kind,'spellbook');
 assert.notEqual(crowPT3OriginalIcon('crow-pt3-item-spellbook-create-water'),crowPT3OriginalIcon('crow-pt3-item-spellbook-minor-healing'));
});
