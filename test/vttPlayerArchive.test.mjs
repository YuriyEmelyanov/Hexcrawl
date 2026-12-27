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

test('connected player archives retain visible shoreline, edge hints and fog without hidden coordinates',()=>{
 const view={position:{q:0,r:0},rotated:false,proposal:null,mapMode:'classic',
  cells:[{q:0,r:0,biome:'grassland',edgeColors:['#abcdef',null,null,'#123456',null,null]}],
  rememberedKeys:['0,0','99,99'],routes:[{kind:'shore',points:[[1,2],[3,4]],width:1.6,solid:true,visibilityKey:'shore:99,99_0,0'}],marks:[],pois:[]};
 const saved=makePlayerArchive(view,[]);
 assert.deepEqual(saved.map.cells[0].edgeColors,view.cells[0].edgeColors);
 assert.equal(saved.map.routes[0].kind,'shore');assert.deepEqual(saved.map.rememberedKeys,['0,0']);
 assert.ok(!JSON.stringify(saved).includes('99,99'));assert.deepEqual(readPlayerArchive(JSON.parse(JSON.stringify(saved))),saved);
 assert.throws(()=>readPlayerArchive({...saved,map:{...saved.map,cells:[{...view.cells[0],edgeColors:['#abcdef']}]}}));
});

test('player archive retains only the public bilingual river name, not route identifiers or extra name fields',()=>{
 const view={position:{q:0,r:0},rotated:false,proposal:null,mapMode:'classic',cells:[],marks:[],pois:[],routes:[
  {kind:'river',points:[[0,0],[1,1]],width:3,riverName:{ru:'Тихая',en:'Quiet',private:'PRIVATE'},visibilityKey:'river:99:secret'},
  {kind:'road',points:[[0,0],[2,2]],width:2,riverName:{en:'NOT_RIVER'}}]};
 const saved=makePlayerArchive(view,[]);
 assert.deepEqual(saved.map.routes[0].riverName,{ru:'Тихая',en:'Quiet'});
 assert.equal(saved.map.routes[1].riverName,undefined);
 for(const field of ['PRIVATE','river:99:secret','NOT_RIVER'])assert.ok(!JSON.stringify(saved).includes(field));
 assert.deepEqual(readPlayerArchive(JSON.parse(JSON.stringify(saved))),saved);
});
