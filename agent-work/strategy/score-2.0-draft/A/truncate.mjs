import {createGenerationHarness} from './test/helpers/generation-harness.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
test('A03.4/5 truncated map leaves document, RNG, undo and redo untouched',async()=>{
 const h=createGenerationHarness(42), alerts=[];
 h.render();
 h.setWindow({alert:m=>alerts.push(m),matchMedia:()=>({matches:false})});
 h.injectFunction('readTextFile', async file=>file.text);
 const load=text=>h.render().handleImportJson({target:{files:[{text}],value:'map.json'}});
 const source=fs.readFileSync('test/fixtures/classic-six-regions-seed42.json','utf8');
 await load(source);
 assert.equal(alerts.length,0);
 assert.ok(h.render().regions.length);
 const current=()=>JSON.parse(JSON.stringify([h.render().captureDocument(),h.render().undoHistory,h.render().redoHistory]));
 const before=current();
 for(const length of [1, Math.floor(source.length/2), source.trimEnd().length-1]){
  const n=alerts.length;
  await load(source.slice(0,length));
  assert.deepEqual(current(),before);
  assert.equal(alerts.length,n+1);
 }
});
