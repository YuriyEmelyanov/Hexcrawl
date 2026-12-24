import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyKnowledge,observeKnowledge,discloseKnowledge,isRememberedHere,contextualDisclosureHere,readKnowledge} from '../scripts/vtt-preview/connected-knowledge.mjs';
const start=()=>observeKnowledge(emptyKnowledge(),{oriented:true,observed:['hex:0,0','road:old','poi:village'],newAnchors:['visited:0,0','road:old','poi:village']});
test('rumored cave disappears away from the established fragment and anchors it when reached',()=>{
 let k=discloseKnowledge(start(),{elements:['poi:cave','hex:3,0'],anchors:['poi:cave']});
 assert.ok(isRememberedHere(k,'poi:cave'));
 k=observeKnowledge(k,{observed:['hex:1,0']});
 assert.equal(k.active,null);assert.equal(contextualDisclosureHere(k,'poi:cave'),false);
 k=observeKnowledge(k,{observed:['hex:2,0']});
 assert.equal(k.active,null);assert.equal(isRememberedHere(k,'poi:cave'),false);
 k=observeKnowledge(k,{recognized:['poi:cave'],newAnchors:['visited:3,0'],observed:['hex:3,0','poi:cave']});
 assert.ok(isRememberedHere(k,'poi:village'));assert.ok(isRememberedHere(k,'poi:cave'));
});
test('new disconnected river and road fragments do not expose the earlier world, continuity grows just the active fragment',()=>{
 let k=observeKnowledge(start(),{observed:['hex:forest']});
 k=observeKnowledge(k,{oriented:true,observed:['river:new-1','hex:new-bank'],newAnchors:['river:new-1']});
 assert.ok(isRememberedHere(k,'river:new-1'));assert.equal(isRememberedHere(k,'road:old'),false);
 k=observeKnowledge(k,{linked:true,oriented:true,recognized:['river:new-1'],observed:['river:new-2'],newAnchors:['river:new-2']});
 assert.ok(isRememberedHere(k,'river:new-1'));assert.ok(isRememberedHere(k,'river:new-2'));
 k=observeKnowledge(k,{observed:['hex:other-forest']});assert.equal(k.active,null);
 k=observeKnowledge(k,{oriented:true,observed:['road:new'],newAnchors:['road:new']});
 assert.ok(isRememberedHere(k,'road:new'));assert.equal(isRememberedHere(k,'river:new-2'),false);assert.equal(isRememberedHere(k,'road:old'),false);
 k=observeKnowledge(k,{linked:true,oriented:true,recognized:['road:old'],observed:['road:join']});
 assert.ok(isRememberedHere(k,'road:new'));assert.ok(isRememberedHere(k,'road:old'));assert.equal(isRememberedHere(k,'river:new-2'),false);
});
test('new sight in the same step never self-recognizes; persistence retains only the actual connected context',()=>{
 let k=observeKnowledge(start(),{recognized:['poi:unknown'],newAnchors:['poi:unknown'],observed:['hex:new','poi:unknown']});
 assert.equal(k.active,null);
 assert.equal(isRememberedHere(k,'poi:village'),false);
 k=readKnowledge(JSON.parse(JSON.stringify(k)));assert.equal(k.active,null);
 k=observeKnowledge(k,{recognized:['poi:unknown'],observed:['hex:new']});
 assert.ok(isRememberedHere(k,'poi:unknown'));assert.equal(isRememberedHere(k,'poi:village'),false);
 assert.equal(readKnowledge({version:1,next:1,active:99,local:99,elements:{},anchors:{}}),undefined);
});

test('hearing of the same cave in two detached places does not magically connect them; recognizing it can link both',()=>{
 let k=discloseKnowledge(start(),{elements:['poi:cave'],anchors:['poi:cave']});
 k=observeKnowledge(k,{oriented:true,observed:['road:new'],newAnchors:['road:new']});
 k=discloseKnowledge(k,{elements:['poi:cave'],anchors:['poi:cave']});
 assert.equal(isRememberedHere(k,'road:old'),false);assert.ok(isRememberedHere(k,'poi:cave'));
 k=observeKnowledge(k,{linked:true,recognized:['poi:cave']});
 assert.ok(isRememberedHere(k,'road:old'));assert.ok(isRememberedHere(k,'road:new'));
});
