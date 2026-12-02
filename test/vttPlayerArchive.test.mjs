import assert from 'node:assert/strict';
import test from 'node:test';
import {makePlayerArchive, readPlayerArchive} from '../src/vttPlayerArchive.ts';

test('a portable player map contains known geometry and personal text without hidden location or room authority', () => {
  const point = {q:0,r:1,icon:'/poi/v2/land/monastery.svg',fill:'#ddeeff',noteId:'known',
    fields:{name:'Known name',description:'A'.repeat(5001),masterDescription:'PRIVATE_NOTE'},privateRecord:'MASTER_RECORD'};
  const view = {position:{q:0,r:0},rotated:false,proposal:2,cells:[{q:0,r:0,biome:'grassland'}],
    routes:[],marks:[],pois:[point],mapMode:'classic',notesRoomId:'f'.repeat(64),
    masterKey:'MASTER_KEY',playerPath:'/play/PLAYER_PATH',history:['HIDDEN_HISTORY']};
  const document = makePlayerArchive(view, [{id:'known',text:'Known note'},{id:'legacy:poi:1:99,99:unknown',text:'Detached note'}]);
  const encoded = JSON.stringify(document);
  assert.deepEqual(readPlayerArchive(JSON.parse(encoded)), document);
  assert.deepEqual(document.notes, [{point:'known',text:'Known note'},{text:'Detached note'}]);
  for (const forbidden of ['MASTER_KEY','MASTER_RECORD','PRIVATE_NOTE','PLAYER_PATH','HIDDEN_HISTORY','99,99']) {
    assert.ok(!encoded.includes(forbidden));
  }
  assert.equal(document.map.proposal, null);
  assert.equal(document.map.pois[0].fields.description, point.fields.description);
  assert.throws(() => readPlayerArchive({...document, version:2}));
  assert.throws(() => readPlayerArchive({...document, notes:[{point:'hidden',text:'A note'}]}));
  assert.throws(() => readPlayerArchive({...document, map:{...document.map, pois:[{...point, icon:'https://example.com/point.svg'}]}}));
});
