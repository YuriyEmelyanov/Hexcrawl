import assert from 'node:assert/strict';
import test from 'node:test';
import {applyReferenceAction, emptyReferenceLibrary, exportReferenceTables, getReferenceTableCandidates,
  importReferenceTables, markReferencePublicationDelivered, projectReferenceReading, readReferenceLibrary, readReferenceTablesFile,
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
const left=table('uniform',[{id:'a',tableLink:{id:'right'}},{id:'free',text:'free'}]);
const right=table('uniform',[{id:'b',tableLink:{id:'table-1'}}],{id:'right',title:'B'});
const lib=importReferenceTables(emptyReferenceLibrary(),file([left,right]));
const [l,r]=lib.tables;
assert.equal(l.rows[0].tableLink.id,r.id);
assert.equal(r.rows[0].tableLink.id,l.id);
for(const n of [0,1])assert.equal(roll(lib,'case-'+n,{random:()=>n},{tableId:l.id}).result.rowId,l.rows[n].id);
console.log('cycle ok');
