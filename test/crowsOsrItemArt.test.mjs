import assert from 'node:assert/strict';
import test from 'node:test';
import {crowPT3BaseItems} from '../scripts/vtt-preview/crow-pt3-base-items.mjs';
import {crowKnownItemKeys,crowItemView} from '../scripts/vtt-preview/crow-item-catalogue.mjs';
import {crowOsrItemArt,hasCrowOsrItemArt} from '../scripts/vtt-preview/crow-osr-item-art.mjs';
import {crowOsrSpellArt} from '../scripts/vtt-preview/crow-osr-spell-art.mjs';

test('every canonical Crows item has its own filled geometry; every spell has a different cutout',()=>{
  const geometry=new Set();
  for(const item of crowPT3BaseItems){
    const view=crowItemView({gear:{itemId:item.id}},false);
    assert.ok(hasCrowOsrItemArt(item.id),item.id+' would render the fallback');
    const d=crowOsrItemArt(view);
    assert.match(d,/^M/i,item.id);
    assert.ok(!geometry.has(d),item.id+' duplicates another catalogue item');
    geometry.add(d);
    if(item.kind==='spellbook')assert.ok(d.endsWith(crowOsrSpellArt[item.id]),item.id);
  }
  assert.equal(geometry.size,207);
  assert.equal(Object.keys(crowOsrSpellArt).length,81);
});
test('generated legacy starter keys and canonical inventory converge on the intended icons',()=>{
  for(const catalogue of crowKnownItemKeys){
    const legacy=crowItemView({catalogue},true);
    assert.ok(hasCrowOsrItemArt(legacy.id),catalogue+' would render the fallback');
    const canonical=crowPT3BaseItems.find(item=>item.id===legacy.id);
    if(canonical)assert.equal(crowOsrItemArt(legacy),crowOsrItemArt(crowItemView({gear:{itemId:canonical.id}},false)),catalogue);
  }
  const picked=crowItemView({gear:{itemId:'crow-pt3-item-knife',iconId:'wooden-crate'}},false);
  assert.notEqual(crowOsrItemArt(picked),crowOsrItemArt(crowItemView({name:'Custom'},false)));
});
