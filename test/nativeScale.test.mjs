import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createGenerationHarness,createOneMileDraftHarness} from './helpers/generation-harness.mjs';

function session(factory=createGenerationHarness) {
  const h=factory(42), app=()=>h.render();
  app();
  h.setWindow({alert:message=>assert.fail(message),matchMedia:()=>({matches:false})});
  h.injectFunction('readTextFile',async file=>file.text);
  const load=data=>app().handleImportJson({target:{files:[{text:JSON.stringify(data)}],value:'map'}});
  return {app,load};
}

test('normal editor generates only the native map',()=>{
  const {app}=session();
  app().generateAt({q:0,r:0});
  assert.ok(app().regions.length);
  assert.equal(app().switchFineStep(1),false);
  assert.equal(app().previewOneMile(),null);
  const save=app().createSaveData();
  assert.equal(save.version,10);
  assert.equal(save.map.physicalGrid,undefined);
  assert.equal(save.oneMileDraft,undefined);
});

test('legacy lake cannot block a road, and survives detached through history and JSON',async()=>{
  const draft=session(createOneMileDraftHarness);
  await draft.load(JSON.parse(fs.readFileSync(new URL('./fixtures/e6-water-editor.json',import.meta.url))));
  const edit=draft.app;
  assert.ok(edit().switchFineStep(1));
  edit().pickFine({q:3,r:-12},false,edit().getDocumentRevision());
  edit().startSmallLake();edit().commitSmallLake();
  const old=edit().createSaveData();
  assert.equal(old.map.physicalGrid.smallLakes.lakes.length,1);
  old.map.physicalGrid.viewStep=1;
  old.ui.mapScale=6;
  const {app,load}=session();
  await load(old);
  assert.equal(app().fineDisplay,undefined);
  assert.equal(app().createSaveData().ui.mapScale,1);
  assert.ok(app().editRoadDocument({type:'create',kind:'road',path:[{q:0,r:-2},{q:1,r:-2}]}),app().editError);
  const after=app().createSaveData();
  assert.equal(after.map.roads.length,1);
  assert.equal(after.map.physicalGrid,undefined);
  assert.deepEqual(after.oneMileDraft,old.map.physicalGrid);
  app().undoMap();assert.equal(app().roads.length,0);
  app().redoMap();assert.equal(app().roads.length,1);
  app().resetMap();assert.equal(app().createSaveData().oneMileDraft,undefined);
  await load(after);
  assert.deepEqual(app().createSaveData().oneMileDraft,old.map.physicalGrid);
  assert.equal(app().roads.length,1);
});

test('two draft round trips retain the original archive and each later grid exactly once',async()=>{
  const base=JSON.parse(fs.readFileSync(new URL('./fixtures/e6-water-editor.json',import.meta.url)));
  const draft=session(createOneMileDraftHarness);
  const normal=session();
  let save=base;
  const grids=[];
  for (const viewStep of [6,1,6]) {
    await draft.load(save);
    const edit=draft.app;
    assert.ok(edit().switchFineStep(1));
    edit().pickFine({q:3,r:-12},false,edit().getDocumentRevision());
    edit().startSmallLake();edit().commitSmallLake();
    const mixed=edit().createSaveData();
    assert.equal(mixed.map.physicalGrid.smallLakes.lakes.length,1);
    mixed.map.physicalGrid.viewStep=viewStep;
    grids.push(structuredClone(mixed.map.physicalGrid));
    await normal.load(mixed);
    save=normal.app().createSaveData();
    assert.equal(save.map.physicalGrid,undefined);
    assert.deepEqual(save.oneMileDraft,grids[0]);
    assert.deepEqual(save.oneMileDraftHistory??[],grids.slice(1));
    await normal.load(save);
    assert.deepEqual(normal.app().createSaveData().oneMileDraftHistory,save.oneMileDraftHistory);
  }
  normal.app().resetMap();
  assert.equal(normal.app().createSaveData().oneMileDraftHistory,undefined);
  normal.app().undoMap();
  assert.deepEqual(normal.app().createSaveData().oneMileDraftHistory,grids.slice(1));
  normal.app().redoMap();
  assert.equal(normal.app().createSaveData().oneMileDraft,undefined);
});
