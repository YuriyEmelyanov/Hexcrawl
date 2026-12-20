import {test} from 'node:test';
import assert from 'node:assert/strict';
import {crowPT3BaseItems as items} from '../scripts/vtt-preview/crow-pt3-base-items.mjs';
import {crowPT3ItemSource as source,crowPT3ReferenceLibrary as library,crowPT3TableIds} from '../scripts/vtt-preview/crow-reference-catalog.mjs';
const table=lang=>library(lang).tables.find(({id})=>id===crowPT3TableIds.starterItems);

test('the 11-page public base index has 207 unique row IDs, bilingual labels, and valid card coordinates',()=>{
  assert.equal(items.length,207);
  assert.equal(new Set(items.map(item=>item.id)).size,207);
  assert.deepEqual([...new Set(items.map(item=>item.page))],Array.from({length:11},(_,i)=>i+1));
  assert.equal(items.filter(item=>item.rank!==undefined).length,81);
  assert.equal(items.filter(item=>item.slots===undefined&&item.stack===undefined&&item.kind==='placeholder').length,2);
  assert.equal(items.filter(item=>item.slots>=1&&item.stack>=1).length,205);
  for(const item of items){
    assert(item.ru&&item.en);
    const [x,y,right,bottom]=item.region;
    assert(x>=0&&y>=0&&right<=612&&bottom<=792&&x<right&&y<bottom);
    assert.deepEqual(source(item.id,'ru'),{id:item.id,book:'inventory',name:item.ru,page:item.page,regions:[item.region]});
  }
  assert.equal(table('ru').public,false);
  assert.equal(table('ru').method,'lookup');
  assert.deepEqual(table('ru').rows.map(row=>row.id),table('en').rows.map(row=>row.id));
  assert.equal(library('ru').cards.length,0);
  assert.equal(source('crow-pt3-dungeon-item'),undefined);
});
test('weapon, spell and armor point to the right base cards with exact facts',()=>{
  const item=id=>items.find(row=>row.id===id);
  const knife=item('crow-pt3-item-knife');
  assert.deepEqual([knife.page,knife.stack,knife.slots,knife.melee,knife.ranged,knife.attack],[1,2,1,1,5,'2d10 + A or S']);
  const spell=item('crow-pt3-item-spellbook-minor-healing');
  assert.deepEqual([spell.page,spell.rank,spell.school,spell.timing,spell.usageDice,spell.melee],[6,0,'Benefaction','Man',1,1]);
  const armor=item('crow-pt3-item-light-armor');
  assert.deepEqual([armor.page,armor.slots,armor.defense,armor.price],[11,2,5,200]);
});
