import assert from 'node:assert/strict';
import test from 'node:test';
import {applyReferenceAction, emptyReferenceLibrary, exportReferenceTables, getReferenceTableCandidates,
  importReferenceTables, markReferencePublicationDelivered, projectReferenceReading, projectReferenceTableLookup, readReferenceLibrary, readReferenceTablesFile,
  referencePublicationText, REFERENCE_TABLE_FILE_SCHEMA, validateReferenceTable}
  from '../scripts/vtt-static/reference-library.mjs';

const table = (method, rows, extras = {}) => ({id:'table-1', title:'На переправе', version:0, public:false,
  method, ...(method === 'range' ? {sides:[6]} : method === 'pair' ? {sides:[6, 12]} : {}), rows, ...extras});
const card = extras => ({id:'card-1', title:'Болотная жаба', type:'creature', text:'Закрытый текст', public:false, ...extras});
const file = (tables, cards = []) => ({schema:REFERENCE_TABLE_FILE_SCHEMA, version:1, tables, cards});
const saveTable = (library, value) => applyReferenceAction(library, {kind:'reference-save-table', table:value}).library;
const saveCard = (library, value) => applyReferenceAction(library, {kind:'reference-save-card', card:value}).library;
const roll = (library, requestId, options = {}, action = {}) =>
  applyReferenceAction(library, {kind:'reference-roll', tableId:'table-1', requestId, ...action}, options);
const faces = (...values) => () => values.shift() - 1;
const errorCode = code => error => error.code === code;

test('PLACE-AC17: compendium reading is explicit, granular and limited to the fresh projection', () => {
  const section = {id:'section-1', title:'Раздел для чтения', text:'Текст раздела'};
  const closed = card({public:true, sections:[section]});
  const legacy = saveCard(emptyReferenceLibrary(), closed);
  assert.deepEqual(projectReferenceReading(legacy), []);
  const sectionOnly = saveCard(legacy, {...closed, sections:[{...section, readable:true}]});
  assert.deepEqual(projectReferenceReading(sectionOnly), [section]);
  const bodyOnly = saveCard(sectionOnly, {...closed, readable:true});
  assert.deepEqual(projectReferenceReading(bodyOnly), [{id:closed.id, title:closed.title, text:closed.text}]);
  const both = saveCard(sectionOnly, {...closed, readable:true, sections:[{...section, readable:true}]});
  assert.deepEqual(projectReferenceReading(readReferenceLibrary(structuredClone(both))),
    [{id:closed.id, title:closed.title, text:closed.text, sections:[section]}]);
  assert.deepEqual(projectReferenceReading(saveCard(both, closed)), []);

  const imported = importReferenceTables(emptyReferenceLibrary(), file([], both.cards), {makeId:()=> 'imported-card'});
  assert.equal(imported.cards[0].public,true);
  assert.equal(imported.cards[0].sections[0].text,section.text);
  assert.deepEqual(projectReferenceReading(imported), []);
});

test('REF-AC01/12: range rolls include both boundaries, keep numeric dice and record gaps', () => {
  const d17 = table('range', [{id:'first', text:'Лягушка', min:1, max:2}, {id:'last', text:'Выход', min:16, max:17}], {sides:[17]});
  const library = saveTable(emptyReferenceLibrary(), d17);
  for (const [face, expected] of [[1,'first'],[2,'first'],[16,'last'],[17,'last'],[15,null]]) {
    const {result} = roll(library, `roll-${face}`, {random:faces(face)});
    assert.equal(result.rowId, expected);
    assert.deepEqual(result.faces, [face]);
    assert.equal(result.tableVersion, 1);
    if (!expected) assert.equal(result.text, 'Нет строки');
  }
  for (const sides of [2,20,999]) {
    const one = table('range', [{id:'exact', text:'Точное значение', min:sides}], {sides:[sides]});
    const {result} = roll(saveTable(emptyReferenceLibrary(), one), 'exact', {random:faces(sides)});
    assert.equal(result.rowId, 'exact');
  }
  for (const sides of [1,1000]) {
    assert.throws(() => validateReferenceTable({...d17, sides:[sides]}), errorCode('dice'));
  }
  const overlap = {...d17, rows:[{id:'one', text:'1', min:1, max:2}, {id:'two', text:'2', min:2, max:4}]};
  assert.throws(() => saveTable(library, overlap), error => error.code === 'overlap' && error.rowIds.join(',') === 'one,two');
  assert.equal(library.tables[0].rows[1].min, 16);
});

test('REF-AC12/14: ordered pairs with the same sum select distinct rows and reject ambiguous files', () => {
  const rows = Array.from({length:72}, (_, i) => ({id:`row-${i}`, text:`Результат ${i}`,
    first:1 + Math.floor(i / 12), second:1 + i % 12}));
  const index = rows.findIndex(row => row.first === 5 && row.second === 2);
  const conflict = rows.map((row, i) => i === index ? {...row, first:2, second:5} : row);
  const ambiguous = table('pair', conflict);
  assert.throws(() => importReferenceTables(emptyReferenceLibrary(), file([ambiguous])),
    error => error.code === 'duplicate-pair' && error.rowIds.includes(rows[index].id) && error.rowIds.length === 2);
  const partial = saveTable(emptyReferenceLibrary(), table('pair', rows.filter((_,i) => i !== index)));
  const missing = roll(partial, 'missing-pair', {random:faces(5,2)}).result;
  assert.equal(missing.fallback, 'missing-row');
  assert.deepEqual(missing.faces, [5,2]);
  const all = saveTable(partial, {...partial.tables[0], rows});
  assert.equal(roll(all, 'pair-25', {random:faces(2,5)}).result.rowId, 'row-16');
  assert.equal(roll(all, 'pair-52', {random:faces(5,2)}).result.rowId, rows[index].id);
});

test('REF-AC15: weight boundaries, fractional weights, unsupported ranges and stored old version', () => {
  const rows = [{id:'A',text:'A',weight:1}, {id:'B',text:'B',weight:3}, {id:'C',text:'C',weight:2}];
  const library = saveTable(emptyReferenceLibrary(), table('weighted', rows));
  const outcomes = Array.from({length:6}, (_, i) => roll(library, `roll-${i}`, {randomUnit:() => i / 6}).result.rowId);
  assert.deepEqual(outcomes, ['A','B','B','B','C','C']);
  assert.throws(() => roll(library, 'past-end', {randomUnit:() => 1}), errorCode('random-position'));
  const accepted = roll(library, 'lost-response', {randomUnit:() => 0});
  const newVersion = saveTable(accepted.library, {...library.tables[0], rows:[rows[2],rows[0],rows[1]]});
  const repeat = roll(newVersion, 'lost-response', {randomUnit:() => { throw Error('Must not draw again'); }});
  assert.strictEqual(repeat.library, newVersion);
  assert.strictEqual(repeat.result, accepted.result);
  const fresh = roll(newVersion, 'new-roll', {randomUnit:() => 0}).result;
  assert.equal(fresh.rowId, 'C');
  assert.equal(fresh.tableVersion, 2);
  assert.throws(() => saveTable(newVersion, library.tables[0]), errorCode('table-version'));
  const decimals = saveTable(emptyReferenceLibrary(), table('weighted', [
    {id:'one', text:'one', weight:0.5}, {id:'three', text:'three', weight:1.5}]));
  assert.deepEqual([0,0.25,0.5,0.75].map((n,i) => roll(decimals, `decimal-${i}`, {randomUnit:() => n}).result.rowId),
    ['one','three','three','three']);
  for (const weight of [0,-1,'1',NaN,Infinity]) {
    assert.throws(() => saveTable(library, {...library.tables[0], rows:[{...rows[0], weight}]}), errorCode('weight'));
  }
  assert.throws(() => saveTable(library, {...library.tables[0], rows:[rows[0],{...rows[1], weight:Number.MIN_VALUE}]}),
    errorCode('weight-resolution'));
  const uniform = saveTable(emptyReferenceLibrary(), table('uniform', rows));
  assert.deepEqual([0,1,2].map(n => roll(uniform, `uniform-${n}`, {random:() => n}).result.rowId), ['A','B','C']);
});

test('REF-AC02/07: card rename and deletion preserve accepted labels, weights and correct new fallback', () => {
  const original = saveTable(saveCard(emptyReferenceLibrary(), card()), table('weighted', [
    {id:'linked', cardId:'card-1', weight:3}, {id:'labeled', text:'Собственная подпись', cardId:'card-1', weight:1}]));
  const accepted = roll(original, 'private', {randomUnit:() => 0});
  assert.equal(accepted.result.text, 'Болотная жаба');
  const renamed = saveCard(accepted.library, card({title:'Жаба у воды'}));
  assert.equal(renamed.results[0].text, 'Болотная жаба');
  assert.equal(roll(renamed, 'new', {randomUnit:() => 0}).result.text, 'Жаба у воды');
  const deleted = applyReferenceAction(renamed, {kind:'reference-delete-card', cardId:'card-1'}).library;
  assert.equal(deleted.results[0].text, 'Болотная жаба');
  assert.equal(deleted.results[0].cardId, undefined);
  const exported = exportReferenceTables(deleted, ['card-1']);
  assert.deepEqual(exported.cards, []);
  assert.equal(exported.tables[0].rows[1].text, 'Собственная подпись');
  assert.deepEqual(exported.tables[0].rows.map(row => row.weight), [3,1]);
  assert.ok(exported.tables[0].rows.every(row => row.cardId === undefined));
  assert.equal(roll(deleted, 'new-missing', {randomUnit:() => 0}).result.text, 'Карточка недоступна');
  assert.equal(roll(deleted, 'new-label', {randomUnit:() => 0.9}).result.text, 'Собственная подпись');
  assert.deepEqual(readReferenceLibrary(structuredClone(deleted)), deleted);
});

test('REF-AC03/06/09/10: publication stores one stable event, and current rights gate unshared labels', () => {
  const owner = saveTable(saveCard(emptyReferenceLibrary(), card()), table('uniform', [{id:'linked', cardId:'card-1'}]));
  const closed = roll(owner, 'closed', {random:() => 0});
  assert.equal(closed.result.visibility, 'master');
  assert.equal(closed.publication, undefined);
  const publicCard = saveCard(closed.library, card({public:true}));
  const publish = {kind:'reference-publish', resultId:'closed'};
  const published = applyReferenceAction(publicCard, publish, {makeId:() => 'event-1', now:() => 123});
  assert.deepEqual(published.publication, {eventId:'event-1', receivedAt:123, delivered:false, text:'Болотная жаба'});
  const committed = markReferencePublicationDelivered(published.library, 'closed', 'event-1');
  const afterWindow = applyReferenceAction(readReferenceLibrary(structuredClone(committed)), publish,
    {makeId:() => { throw Error('Must not create a second event'); }, now:() => 240_000});
  assert.deepEqual(afterWindow.publication, {...published.publication, delivered:true});
  const revoked = saveCard(committed, card());
  assert.equal(referencePublicationText(revoked, revoked.results[0]), 'Карточка недоступна');
  const channelText = referencePublicationText(revoked, {...revoked.results[0], rowText:'Собственный текст'});
  assert.equal(channelText, 'Собственный текст');
  const openTable = saveTable(owner, {...owner.tables[0], public:true});
  const firstPublic = roll(openTable, 'open', {random:() => 0, makeId:() => 'event-2', now:() => 456});
  assert.equal(firstPublic.publication.text, 'Карточка недоступна');
  assert.equal(roll(openTable, 'explicit-private', {random:() => 0}, {visibility:'master'}).publication, undefined);
});

test('REF-AC05/13: portability remaps only selected links and preserves same-title campaign objects', () => {
  const one = table('uniform', [{id:'one',cardId:'card-1'}, {id:'two',text:'Брод открыт',cardId:'card-2'}]);
  const owner = saveTable(saveCard(saveCard(emptyReferenceLibrary(), card()),
    card({id:'card-2', type:'rule', title:'Проводник у брода'})), one);
  assert.deepEqual(exportReferenceTables(owner).cards, []);
  const selected = exportReferenceTables(owner, new Set(['card-1']));
  const allocated = ['import-table','import-card'];
  const other = saveCard(emptyReferenceLibrary(), card({title:'Болотная жаба', text:'Текст другой кампании'}));
  const imported = importReferenceTables(other, selected, {makeId:() => allocated.shift()});
  assert.equal(imported.cards.length, 2);
  assert.equal(imported.cards[0].text, 'Текст другой кампании');
  assert.equal(imported.tables[0].rows[0].cardId, 'import-card');
  assert.equal(imported.tables[0].rows[1].cardId, undefined);
  assert.equal(imported.tables[0].rows[1].text, 'Брод открыт');
  assert.equal(imported.tables[0].rows[1].cardUnavailable, true);
  assert.deepEqual(readReferenceLibrary(imported), imported);
  assert.throws(() => readReferenceTablesFile({...selected, version:3}), errorCode('invalid-import'));
  assert.throws(() => readReferenceLibrary({...imported, version:2}), errorCode('invalid-backup'));
  const corrupt = structuredClone(imported);
  corrupt.tables[0].rows[0].cardId = 'not-in-campaign';
  assert.throws(() => readReferenceLibrary(corrupt), errorCode('invalid-link'));
  assert.deepEqual(readReferenceLibrary(undefined), emptyReferenceLibrary());
});

test('REF-AC05/11/13: typed table links resolve by remap or unique normalized name', () => {
  const target = table('uniform', [{id:'target-row',text:'Цель'}], {id:'target', title:'Café'});
  const source = table('uniform', [
    {id:'by-id',tableLink:{id:'target'}},
    {id:'by-title',tableLink:{title:'  Cafe\u0301  '}},
    {id:'missing',tableLink:{title:'Без цели'}}]);
  const actual = importReferenceTables(emptyReferenceLibrary(), file([target,source]));
  const destination = actual.tables.find(t => t.title === 'Café');
  const linked = actual.tables.find(t => t.title === source.title);
  assert.equal(linked.rows[0].tableLink.id, destination.id);
  assert.equal(linked.rows[1].tableLink.id, destination.id);
  assert.deepEqual(linked.rows[2].tableLink, {title:'Без цели'});
  const local = saveTable(emptyReferenceLibrary(), {...target, id:'existing'});
  const unique = importReferenceTables(local, file([source]));
  assert.equal(unique.tables[1].rows[1].tableLink.id, 'existing');
  const collision = importReferenceTables(local, file([target,source]));
  const collisionSource = collision.tables.find(t => t.title === source.title);
  assert.equal(getReferenceTableCandidates(collision, ' Café ').length, 2);
  assert.deepEqual(collisionSource.rows[1].tableLink, {title:'Café'});
  assert.notEqual(collisionSource.rows[0].tableLink.id, 'existing');
  const bound = applyReferenceAction(collision, {kind:'reference-bind-table',
    source:{kind:'row', id:'by-title', tableId:collisionSource.id}, targetId:'existing'}).library;
  const renamed = saveTable(bound, {...bound.tables[0], title:'Новое название'});
  assert.equal(renamed.tables.at(-1).rows[1].tableLink.id, 'existing');
  const exported = exportReferenceTables(renamed);
  assert.equal(exported.tables.at(-1).rows[1].tableLink.title, 'Новое название');
});

test('Compendium readers are independent for body and section, private by default and revocable', () => {
  const section = {id:'s',title:'Secret',text:'Clue'};
  const data = card({readerIds:['a'], sections:[{...section, readerIds:['b']}]});
  const lib = readReferenceLibrary(structuredClone(saveCard(emptyReferenceLibrary(),data)));
  assert.deepEqual(projectReferenceReading(lib,'a'), [{id:data.id,title:data.title,text:data.text}]);
  assert.deepEqual(projectReferenceReading(lib,'b'), [section]);
  for (const id of [undefined,'c']) assert.deepEqual(projectReferenceReading(lib,id), []);
  assert.deepEqual(projectReferenceReading(saveCard(lib,card({sections:[section]})),'a'), []);
  assert.throws(() => saveCard(lib,card({readerIds:'a'})),errorCode('invalid-card'));
});

test('classification is optional and portable without changing rows, privacy, or title matching', () => {
  const legacy = table('range',[{id:'one',text:'След',min:1,max:6}]);
  const first = saveTable(emptyReferenceLibrary(),legacy);
  assert.equal(exportReferenceTables(first).version,1);
  assert.equal(readReferenceTablesFile(file([legacy])).tables[0].gameId,undefined);
  assert.throws(() => validateReferenceTable({...legacy,gameId:'Crows'}),errorCode('invalid-table-game'));
  assert.throws(() => validateReferenceTable({...legacy,kindId:'encounter'}),errorCode('invalid-table-purpose'));
  const next=saveTable(first,{...first.tables[0],gameId:'common',kindId:'encounters'});
  const roundTrip=readReferenceLibrary(structuredClone(next));
  assert.deepEqual(roundTrip.tables[0].rows,first.tables[0].rows);
  assert.equal(roundTrip.tables[0].public,false);
  assert.equal(roll(first,'original',{random:faces(4)}).result.text,roll(next,'classified',{random:faces(4)}).result.text);
  const before=roll(first,'same-receipt',{random:faces(4)});
  const classifiedAfterRoll=saveTable(before.library,{...before.library.tables[0],gameId:'common',kindId:'encounters'});
  const replay=roll(classifiedAfterRoll,'same-receipt',{random:()=> {throw new Error('Replay must not change its roll');}});
  assert.deepEqual(replay.result,before.result);
  const portable=exportReferenceTables(roundTrip);
  assert.equal(portable.version,2);
  assert.throws(() => readReferenceTablesFile({...portable,version:1}),errorCode('invalid-import'));
  const imported=importReferenceTables(first,portable,{makeId:()=> 'copy'});
  assert.equal(imported.tables[1].gameId,'common');
  assert.equal(imported.tables[1].kindId,'encounters');
  assert.equal(imported.tables[0].gameId,undefined);
  assert.equal(getReferenceTableCandidates(imported,legacy.title).length,2);
});

test('lookup-only has no dice or roll events, and published projection only exposes explicit safe text and IDs', () => {
  const pure=table('lookup',[{id:'one',text:'Approved lookup text',cardId:'card-1'},
    {id:'two',text:'',cardId:'card-1'}],{public:true,gameId:'crows',kindId:'specializations'});
  assert.throws(() => validateReferenceTable({...pure,sides:[6]}),errorCode('invalid-table-usage'));
  const library=saveTable(saveCard(emptyReferenceLibrary(),card()),pure);
  assert.throws(() => roll(library,'lookup-attempt',{random:()=> {throw new Error('random called');}}),errorCode('lookup-only'));
  assert.deepEqual(library.results,[]);
  assert.deepEqual(projectReferenceTableLookup(library),[]);
  assert.deepEqual(projectReferenceTableLookup(library,'master')[0].rows,[{id:'one',text:'Approved lookup text'}]);
  const published=saveTable(library,{...library.tables[0],lookupAudience:'players'});
  assert.deepEqual(projectReferenceTableLookup(published),[{id:'table-1',title:pure.title,version:2,gameId:'crows',
    kindId:'specializations',rows:[{id:'one',text:'Approved lookup text'}]}]);
  const portable=exportReferenceTables(published,['card-1']);
  assert.equal(portable.version,2);
  assert.equal(readReferenceTablesFile(portable).tables[0].usage,'lookup');
  const ids=['copied','copy-card'];
  const imported=importReferenceTables(emptyReferenceLibrary(),portable,{makeId:()=>ids.shift()});
  assert.equal(imported.tables[0].usage,'lookup');
  assert.equal(imported.tables[0].rows[0].cardId,'copy-card');
  assert.deepEqual(projectReferenceTableLookup(imported),[],'another campaign must grant reading separately');
});

test('dual-use ordered pairs and manual lookup share exactly one row ID; roll-only is not lookup', () => {
  const data=table('pair',[{id:'same-row',first:2,second:4,text:'Same result'}],{kindId:'backgrounds'});
  const old=saveTable(emptyReferenceLibrary(),data);
  assert.deepEqual(projectReferenceTableLookup(old,'master'),[]);
  const dual=saveTable(old,{...old.tables[0],usage:'dual'});
  const lookup=projectReferenceTableLookup(dual,'master')[0].rows[0];
  const draw=roll(dual,'dual',{random:faces(2,4)}).result;
  assert.equal(draw.rowId,lookup.id);
  assert.equal(draw.text,lookup.text);
  assert.equal(exportReferenceTables(dual).version,2);
  assert.throws(() => validateReferenceTable({...data,method:'uniform',usage:'dual'}),errorCode('invalid-table-usage'));
});
test('Model3 cyclic references remain deliberate individual rolls, not recursive dice',()=>{
 const a=table('uniform',[{id:'a',text:'To B',tableLink:{id:'b'}}],{id:'table-1',title:'A'});
 const b=table('uniform',[{id:'b',text:'To A',tableLink:{id:'table-1'}}],{id:'b',title:'B'});
 let i=0;
 const lib=importReferenceTables(emptyReferenceLibrary(),file([a,b]),{makeId:()=>['a-rebased','b-rebased'][i++]});
 const A=lib.tables.find(t=>t.title==='A'),B=lib.tables.find(t=>t.title==='B');
 assert.equal(A.rows[0].tableLink.id,B.id);assert.equal(B.rows[0].tableLink.id,A.id);
 let calls=0;
 const execute=(l,t,requestId)=>applyReferenceAction(l,{kind:'reference-roll',tableId:t.id,requestId},{random:()=>{calls++;return 0}});
 const one=execute(lib,A,'first');
 assert.equal(calls,1);assert.equal(one.library.results.length,1);assert.equal(one.result.tableLink.id,B.id);
 const two=execute(one.library,B,'second');
 assert.equal(calls,2);assert.equal(two.library.results.length,2);assert.equal(two.result.tableLink.id,A.id);
 assert.deepEqual(readReferenceLibrary(structuredClone(two.library)).results,two.library.results);
});
