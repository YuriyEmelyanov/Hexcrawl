import assert from 'node:assert/strict';
import test from 'node:test';
import {applyHeroCardAction, heroCardBundle, readHeroCardBundle, readStoredHeroCards} from '../src/vttHeroCards.ts';

const first = '33333333-3333-4333-8333-333333333333';
const batch = '22222222-2222-4222-8222-222222222222';
const mira = {name:'Мира', description:'Следопыт\nМост выше по реке'};
const ren = {name:'Рен', description:'Проводник'};

test('portable hero cards contain only the selected field values', () => {
  const file = heroCardBundle([{...mira,id:first,revision:3,assignment:'private-account'}, ren]);
  assert.deepEqual(file,{schema:'hexcrawl-hero-cards',version:1,cards:[mira,ren]});
  assert.deepEqual(readHeroCardBundle(file),file);
  assert.equal(readHeroCardBundle({...file,version:2}),null);
  assert.equal(readHeroCardBundle({...file,cards:[mira,{name:' ',description:''}]}),null);
});

test('valid imports are atomic and retryable, with distinct identities and no assignment data', () => {
  const bundle = heroCardBundle([mira,ren]);
  const original = applyHeroCardAction([], {kind:'create-hero',id:first,card:mira});
  assert.equal(applyHeroCardAction(original,{kind:'import-heroes',id:batch,bundle:{...bundle,cards:[mira,{}]}}),null);
  assert.equal(original.length,1);
  const imported = applyHeroCardAction(original,{kind:'import-heroes',id:batch,bundle});
  assert.deepEqual(imported.map(card => card.id),[first,batch + ':0',batch + ':1']);
  assert.equal(imported[1].name,mira.name);
  assert.equal(applyHeroCardAction(imported,{kind:'import-heroes',id:batch,bundle}),imported);
  assert.deepEqual(readStoredHeroCards(JSON.parse(JSON.stringify(imported))),imported);
  assert.equal(readStoredHeroCards([...imported,imported[0]]),null);
});

test('card edits require the version loaded by the editor', () => {
  const original = applyHeroCardAction([], {kind:'create-hero',id:first,card:mira});
  const action = {kind:'edit-hero',id:first,cardRevision:0,card:{...mira,description:'Разведчица'}};
  const accepted = applyHeroCardAction(original, action);
  assert.equal(accepted[0].revision,1);
  assert.equal(applyHeroCardAction(accepted,action),accepted);
  assert.equal(applyHeroCardAction(accepted,{...action,card:ren}),null);
  assert.deepEqual(original[0],{...mira,id:first,revision:0});
});
