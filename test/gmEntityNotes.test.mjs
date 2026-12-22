import test from 'node:test';
import assert from 'node:assert/strict';
import {regionFixture} from './helpers/region-fixture.mjs';
import {readGmNote,retainGmNotes,validGmNoteLayers,writeGmNote,gmEntityNoteLimit} from '../src/gmEntityNotes.ts';

function mapFixture(){
  const {map}=regionFixture();
  return {...map,hexTerrainByKey:new Map(Object.entries(map.terrainByHexKey)),waterPoiByKey:new Map(),gmNotesByHexKey:{'2,0':'Legacy public text'}};
}

test('legacy hex text is only a fallback; a private clear is a durable tombstone',()=>{
  let original=mapFixture();
  assert.equal(readGmNote(original,'hex:2,0'),'Legacy public text');
  const cleared=writeGmNote(original,'hex:2,0','');
  assert.equal(readGmNote(cleared,'hex:2,0'),'');
  assert.deepEqual(cleared.gmEntityNotes,{'hex:2,0':''});
  assert.deepEqual(cleared.gmNotesByHexKey,original.gmNotesByHexKey);
  assert.equal(readGmNote(original,{pointLocator:'poi:1:2,0'}),'');
  assert.equal(validGmNoteLayers(cleared),true);
  assert.equal(writeGmNote(original,'hex:40,1','no such hex'),original);
  assert.equal(writeGmNote(original,'world','x'.repeat(gmEntityNoteLimit+1)),original);
});

test('legacy point adopts a private UUID on first write and keeps it through a move',()=>{
  const original=mapFixture(),source={pointLocator:'poi:1:2,0'};
  const noted=writeGmNote(original,source,'Private mill note');
  const alias=noted.gmEntityNotePoiIds[source.pointLocator];
  assert.ok(alias);
  assert.equal(noted.vttPoiSourceIds,undefined);
  assert.equal(validGmNoteLayers(noted),true);
  const geography=structuredClone(noted);
  geography.regions[0].pointsOfInterest=[];
  geography.regions[0].pointOfInterestKinds={};
  geography.regions[1].pointsOfInterest=[{q:3,r:0}];
  geography.regions[1].pointOfInterestKinds={'3,0':'village'};
  const moved=retainGmNotes(noted,geography,new Map([[source.pointLocator,'poi:2:3,0']]));
  assert.deepEqual(moved.gmEntityNotePoiIds,{'poi:2:3,0':alias});
  assert.equal(readGmNote(moved,{pointLocator:'poi:2:3,0'}),'Private mill note');
  assert.equal(validGmNoteLayers(moved),true);
  const absent=structuredClone(moved);
  absent.regions[1].pointsOfInterest=[];absent.regions[1].pointOfInterestKinds={};
  const removed=retainGmNotes(moved,absent);
  assert.equal(removed.gmEntityNotes,undefined);
  const recreated=retainGmNotes(removed,geography);
  assert.equal(readGmNote(recreated,{pointLocator:'poi:2:3,0'}),'');
});

test('intentional regeneration never assigns replaced region/point notes to identical locators',()=>{
  let original=mapFixture();
  for(const [owner,text] of [['world','World'],['region:1','Old region'],['region:2','Exterior region'],['hex:2,0','Hex']])
    original=writeGmNote(original,owner,text);
  original=writeGmNote(original,{pointLocator:'poi:1:2,0'},'Old point');
  const regenerated=retainGmNotes(original,structuredClone(original),new Map(),new Set([1]));
  assert.deepEqual(regenerated.gmEntityNotes,{world:'World','region:2':'Exterior region','hex:2,0':'Hex'});
  assert.equal(regenerated.gmEntityNotePoiIds,undefined);
});

test('real existing point UUID is reused, and invalid or orphaned records are rejected',()=>{
  const original=mapFixture(),id='80a10b2c-73bd-48ff-9c6a-7cc75058c2cb';
  original.vttPoiSourceIds={'poi:1:2,0':id};
  const noted=writeGmNote(original,{pointLocator:'poi:1:2,0'},'Private');
  assert.equal(noted.gmEntityNotePoiIds,undefined);
  assert.deepEqual(noted.gmEntityNotes,{['poi:'+id]:'Private'});
  assert.equal(validGmNoteLayers(noted),true);
  for(const gmEntityNotes of [{'realm:1':'fake realm'},{'region:999':'fake region'},{'hex:3,3':'fake hex'},{['poi:'+id]:false},{world:'x'.repeat(gmEntityNoteLimit+1)},[]])
    assert.equal(validGmNoteLayers({...noted,gmEntityNotes}),false);
  assert.equal(validGmNoteLayers({...noted,gmEntityNotePoiIds:{'poi:1:2,0':id}}),false);
});


test('a regenerated realm cannot reuse a private note through a reused numeric ID',()=>{
  let original=mapFixture();
  original.kingdoms=[{id:1,origin:{q:4,r:2},anchor:{q:3,r:2}},{id:2,origin:{q:2,r:3},anchor:{q:3,r:3}}];
  original=writeGmNote(original,'realm:1','Old realm');
  original=writeGmNote(original,'realm:2','Surviving realm');
  const replacement=structuredClone(original);
  replacement.kingdoms[0].origin={q:12,r:8};
  assert.deepEqual(retainGmNotes(original,replacement,new Map(),new Set(),new Set([1])).gmEntityNotes,{'realm:2':'Surviving realm'});
});
