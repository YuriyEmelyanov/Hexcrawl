// Reviewer diagnostic only. Run with Node 24 and dependencies installed in both exact checkouts.
// Arguments: checkout 65407b759a1c2c970c43a1cbaae6b55b227561b8 and checkout 1007b2c3dcff40160b3f7d537fb368db49d5aac5.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';

const [beforePath, afterPath] = process.argv.slice(2);
const before = await import(pathToFileURL(beforePath + '/test/helpers/generation-harness.mjs'));
const after = await import(pathToFileURL(afterPath + '/test/helpers/generation-harness.mjs'));
const routes = await import(pathToFileURL(afterPath + '/src/regionRoadGeneration.ts'));
const rngModule = await import(pathToFileURL(afterPath + '/src/worldRandom.ts'));
const diagnosticModule = await import(pathToFileURL(afterPath + '/src/generationDiagnostics.ts'));

const fixtures = [
  {seed:103, landType:'settled', preference:'mainland', size:35},
  {seed:103, landType:'wild', preference:'mainland', size:35},
  {seed:42, landType:'settled', preference:'coast', size:15},
  {seed:103, landType:'wild', preference:'coast', size:35},
];

function sample({createGenerationHarness}, options) {
  const {seed, landType, preference, size} = options;
  const demo = createGenerationHarness(seed);
  const snapshots = [];
  for (let step = 0; step < 6; step++) {
    const a = demo.render();
    const candidates = a.candidateHexes.length ? a.candidateHexes : [{q:0,r:0}];
    const anchors = seed === 42 ? [...candidates].reverse() : candidates;
    const config = {landType, coastalPreference:step ? preference : 'mainland', targetSize:size};
    let generated;
    for (const anchor of anchors) {
      const result = demo.render().safelyAddRegionToMap(anchor, config);
      if (result.success) {generated = anchor; break;}
      assert.equal(result.diagnostic.kind, 'constraint-rejection');
    }
    assert.ok(generated, 'fixture generates six regions');
    const snapshot = demo.render().createSaveData();
    delete snapshot.savedAt;
    snapshots.push(JSON.stringify(snapshot));
  }
  const tractCandidate = demo.render().candidateHexes[0];
  demo.render().addFallbackTractToMap(tractCandidate);
  assert.equal(demo.render().regions.length, 7);
  assert.equal(demo.render().regions.at(-1).isTract, true);
  const snapshot = demo.render().createSaveData();
  delete snapshot.savedAt;
  snapshots.push(JSON.stringify(snapshot));
  return snapshots;
}

const sha = content => createHash('sha256').update(content).digest('hex');
const save = h => {
  const snapshot = h.render().createSaveData();
  delete snapshot.savedAt;
  return sha(JSON.stringify(snapshot));
};

async function userClicks({createGenerationHarness}) {
  const h = createGenerationHarness(42, '', 'ru');
  h.injectFunction('readTextFile', async file => file.text);
  h.setWindow({alert: message => assert.fail(message)});
  const text = readFileSync(afterPath+'/test/fixtures/classic-six-regions-seed42.json','utf8');
  await h.render().handleImportJson({target:{files:[{text}],value:'file'}});
  h.render().setGenCoastal('mainland');
  h.guardRandom();
  const initial=save(h);
  h.render().generateAt({q:-1,r:0});
  assert.equal(h.render().regions.length,7);
  const first=save(h);
  h.render().generateAt({q:1,r:3});
  assert.equal(h.render().regions.length,8);
  const second=save(h);
  h.render().undoMap();
  assert.equal(save(h),first);
  h.render().redoMap();
  assert.equal(save(h),second);
  return {initial,first,second};
}
const userResult = await userClicks(after);
assert.deepEqual(userResult,await userClicks(before));
console.log('Imported seed 42, stock Classic clicks -1,0 and 1,3: 6→7→8, exact Undo/Redo and exact baseline hashes.', JSON.stringify(userResult));

let roads = 0, trails = 0;
for (const options of fixtures) {
  const previous = sample(before, options);
  const current = sample(after, options);
  for (const [index, snapshot] of current.entries()) assert.equal(sha(snapshot), sha(previous[index]), 'save/RNG exact at step ' + index);
  const snapshot = JSON.parse(current.at(-1));
  roads += snapshot.map.roads.flatMap(road=>road.segments).filter(segment=>segment.kind==='road').length;
  trails += snapshot.map.roads.flatMap(road=>road.segments).filter(segment=>segment.kind==='trail').length;
  console.log(options.seed, options.landType, options.preference, '7 exact maps including tract', createHash('sha256').update(current.at(-1)).digest('hex'));
}
assert.ok(roads && trails);
const inputs = JSON.parse(sample(after, fixtures[0]).at(-2));
const routeGenerator=routes.createRegionRoadGenerator(diagnosticModule.createGenerationLogger());
const roadRegion = inputs.map.regions.at(-1);
const roadInput = {
  region: roadRegion, regions:inputs.map.regions.slice(0,-1),
  roads:inputs.map.roads.filter(road=>road.regionId!==roadRegion.id),
  rivers:inputs.map.rivers, hexTerrainByKey:new Map(Object.entries(inputs.map.terrainByHexKey)),
  nextRoadId:inputs.counters.nextRoadId, candidateHexes:[],
};
const runRoads=()=>routeGenerator.generateRoadsForRegion(roadInput, rngModule.streamsFor(rngModule.createGenerationState(263)));
const beforeRoadInput=JSON.stringify(roadInput.roads);
const first=runRoads();
assert.ok(first.roads.some(road=>road.regionId===roadRegion.id));
assert.deepEqual(runRoads(),first);
assert.equal(JSON.stringify(roadInput.roads),beforeRoadInput);
console.log('Standalone Node 24 route generator: repeated explicit seed is exact and prior roads stay unchanged.', roads, 'road segments;', trails, 'trail segments');
