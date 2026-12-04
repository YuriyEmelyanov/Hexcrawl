// Node.js 24 diagnostic. Pass a checkout of PR #532 head 215c66cf0 as the first argument.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const {createGenerationHarness} = await import(pathToFileURL(process.argv[2]+'/test/helpers/generation-harness.mjs'));
const {createGenerationState} = await import(pathToFileURL(process.argv[2]+'/src/worldRandom.ts'));
const hash = value => createHash('sha256').update(value).digest('hex');
const read = h => {
  const save=h.render().createSaveData();
  delete save.savedAt;
  return JSON.stringify(save);
};
const snap = h => JSON.parse(read(h));
const template = createGenerationHarness(8);
template.render().setSeedInput('8');
template.render().setGenBiome('great_lake');
template.render().setGenSizeCategory('locality');
template.render().generateAt({q:0,r:0});
const ordinary = template.render().captureDocument().map.regions[0];
assert.ok(ordinary.suppressCentralPoi);

function buildFixture(hexes, candidate, seed=8) {
  const h=createGenerationHarness(seed);
  h.render();
  h.guardRandom();
  h.injectFunction('readTextFile',async file=>file.text);
  h.setWindow({alert:message=>assert.fail(message)});
  const old = h.render().captureDocument().map;
  const heights = hexes.map((hex,i)=>({...ordinary,id:i+1,hexes:[hex],centerHex:hex,anchorHex:hex,targetSize:1,finalSize:1}));
  const prevNames = {'lake:1':{en:'Fog Lake',ru:'Туманное',kind:'lake',model:'germanic',revision:1},'lake:2':{en:'Mirror Lake',ru:'Зеркальное',kind:'lake',model:'germanic',revision:2}};
  const key=h.geometry.hexKey;
  const allCandidates = new Map(hexes.flatMap(h.geometry.getHexNeighbors).filter(g=>!hexes.some(k=>key(k)===key(g))).map(h=>[key(h),h]));
  assert.ok(allCandidates.has(key(candidate)));
  const terrain=new Map(hexes.map((hex,i)=>[key(hex),{terrainOverride:'lake',lakeId:i+1}]));
  h.render().restoreSnapshot({ ...old, regions:heights, candidateHexes:[...allCandidates.values()],
    hexTerrainByKey:terrain, waterPoiByKey:new Map([[key(hexes[0]),'rocks']]), toponyms:prevNames,
    gmNotesByHexKey:{[key(hexes[0])]:'note survives'}, nextLakeId:3,generation:createGenerationState(seed) });
  h.render().setGenBiome('great_lake');
  h.render().setGenSizeCategory('locality');
  return h;
}

const anchor={q:0,r:0}, left={q:-1,r:0}, right={q:1,r:0};
const app = buildFixture([left,right],anchor);
const prompts = [];
app.setWindow({confirm:x=>{prompts.push(x);return true;},alert:x=>assert.fail(x)});
function finishMerge(app) {
  let a=app.render(), draft=a.waterDraft;
  assert.ok(draft?.greatLake, a.editError ?? 'Expected merge preview');
  a.changeWaterDraft(draft,{edit:{...draft.edit,mergeKeep:{[draft.greatLake.choice.key]:2}}});
  a=app.render();draft=a.waterDraft;
  const losses=[...a.waterPreview.plan.losses.map(loss=>loss.id)];
  a.changeWaterDraft(draft,{options:{...draft.options,acceptedLosses:losses}});
  a=app.render();draft=a.waterDraft;
  assert.equal(a.finishWaterDraft(draft,true),true, String(a.editError));
}
const before = snap(app);
app.render().generateAt(anchor);
finishMerge(app);
app.render().changeNotesText('0,0','Basin note');
app.render().finishNotesGroup();
const edited = snap(app);
app.geometry.assertHexcrawlSaveData(edited);
app.render().setGenBiome('auto');
app.render().regenerateLastRegion();
finishMerge(app);
const rerolled = snap(app);
app.geometry.assertHexcrawlSaveData(rerolled);
assert.equal(rerolled.map.gmNotesByHexKey['0,0'],'Basin note');
app.render().deleteLastRegion();
const deleted = snap(app);
assert.equal(deleted.map.terrainByHexKey['0,0'],undefined);
assert.deepEqual(deleted.map.regions,before.map.regions);
assert.throws(()=>app.geometry.assertHexcrawlSaveData(deleted),/note requires an existing hex/);
console.log(JSON.stringify({prompts,noteOnExistingHexBefore:edited.map.gmNotesByHexKey['0,0'],noteRetainedAfterReroll:rerolled.map.gmNotesByHexKey['0,0'],anchorAfterDelete:deleted.map.terrainByHexKey['0,0']??null,orphanNoteAfterDelete:deleted.map.gmNotesByHexKey['0,0'],validation:'note requires an existing hex'}));
