import test from 'node:test';
import {prepareGeneratedRegionDocument} from '../src/regionDocument.ts';
import { readFileSync } from 'node:fs';
import { classicRegionAnchorRejection, growConnectedRegion } from '../src/regionGrowth.ts';
import { createGenerationState, streamsFor } from '../src/worldRandom.ts';
import assert from 'node:assert/strict';
import { createGenerationHarness } from './helpers/generation-harness.mjs';

const events = h => h.logs.filter(l => l.args[0] === '[generation]').map(l => l.args[1]);
const save = h => {
  const { savedAt, ...data } = h.render().createSaveData();
  return JSON.stringify(data);
};

test('diagnostics default off; detailed logging does not change generation or randomness', () => {
  const normal = createGenerationHarness(41);
  const detailed = createGenerationHarness(41, '?generationDebug=1');
  const disabled = createGenerationHarness(41, '?generationDebug=0');
  // Imported helpers execute outside the VM and use the host RNG.
  const random = Math.random;
  Math.random = () => 0.5;
  try {
  for (const h of [normal, detailed, disabled]) {
    h.injectFunction('createToponymSeed', () => 123);
    h.render().safelyAddRegionToMap({ q: 0, r: 0 }, { targetSize: 8, coastalPreference: 'mainland' });
  }
  } finally { Math.random = random; }
  assert.equal(normal.logs.filter(l => l.level === 'log').length, 0);
  assert.equal(disabled.logs.filter(l => l.level === 'log').length, 0);
  assert.ok(detailed.logs.some(l => l.level === 'log'));
  assert.equal(save(normal), save(detailed));
  assert.equal(save(normal), save(disabled));
});

test('exhausted attempts produce one contextual summary and no debug stream', () => {
  const h = createGenerationHarness(91);
  h.injectFunction('exports.generateConnectedRegionFromAnchor', anchor => [anchor]);
  const anchor = { q: 0, r: 0 };
  h.render().safelyAddRegionToMap(anchor, { targetSize: 8, coastalPreference: 'mainland' });
  assert.equal(h.logs.length, 1);
  const [event] = events(h);
  assert.equal(event.kind, 'attempts-exhausted');
  assert.equal(event.result, 'tract');
  assert.equal(event.attempt, 30);
  assert.equal(event.rejectionCounts.region_too_small, 30);
  assert.equal(event.reason, 'region_too_small');
  assert.ok(event.algorithmVersion);
  assert.equal(event.options.targetSize, 8);
  assert.equal(event.options.coastalPreference, 'mainland');
  assert.equal(JSON.stringify(event.anchorHex), JSON.stringify(anchor));
  assert.equal(event.random.before.rngVersion, 'mulberry32-v1');
  assert.ok(event.random.after.streams);
  assert.notDeepEqual(event.random.before.streams, event.random.after.streams);
  assert.equal(h.render().history.length, 1);
});

test('incompatible coastal endpoints exhaust retries before creating a tract', () => {
  const h = createGenerationHarness(2);
  h.render().addFallbackTractToMap({ q: 0, r: 0 });
  h.logs.length = 0;
  h.render().safelyAddRegionToMap(h.render().candidateHexes[0], { targetSize: 8, coastalPreference: 'coast' });
  const [event] = events(h);
  assert.equal(event.kind, 'attempts-exhausted');
  assert.equal(event.reason, 'coastal_river_endpoints_incompatible');
  assert.equal(event.attempt, 30);
  assert.equal(event.result, 'tract');
  assert.equal(event.rejectionCounts.coastal_river_endpoints_incompatible, 30);
});

test('late tract failure only reports programming error; diagnostic survives later actions', () => {
  const h = createGenerationHarness(91);
  const before = save(h);
  h.injectFunction('exports.generateConnectedRegionFromAnchor', anchor => [anchor]);
  const restore = h.injectFunction('prepareGeneratedRegionDocument', () => { throw new Error('diagnostic injection'); });
  h.render().safelyAddRegionToMap({ q: 0, r: 0 }, { targetSize: 8 });
  assert.equal(save(h), before);
  assert.equal(h.render().history.length, 0);
  assert.equal(events(h).length, 1);
  const [event] = events(h);
  assert.equal(event.kind, 'programming-error');
  assert.equal(event.result, 'rolled-back');
  assert.equal(event.attempt, 30);
  assert.equal(event.stage, 'prepare_commit');
  assert.match(event.reason, /diagnostic injection/);
  assert.ok(event.stack);
  assert.equal(h.logs[0].level, 'error');
  const snapshot = JSON.stringify(event);
  restore();
  h.render().safelyAddRegionToMap({ q: 0, r: 0 }, { targetSize: 8 });
  assert.equal(events(h).at(-1).kind, 'attempts-exhausted');
  assert.equal(events(h).at(-1).rejectionCounts.region_too_small, 30);
  assert.equal(JSON.stringify(event), snapshot);
  h.render().deleteLastRegion();
  assert.equal(h.render().regions.length, 0);
});

test('last rejection records lake reentry rather than a stale earlier river failure', () => {
  const h = createGenerationHarness(14);
  h.injectFunction('getNewRiverLakeReentryViolation', () => ({ riverId: 1, lakeId: 1, vertexKey: 'injected' }));
  h.render().safelyAddRegionToMap({ q: 0, r: 0 }, { targetSize: 8, coastalPreference: 'mainland' });
  const [event] = events(h);
  assert.equal(event.kind, 'constraint-rejection');
  assert.match(event.reason, /river_lake_reentry/);
  assert.ok(event.rejectionCounts.river_lake_reentry > 0);
});


test('the first Classic click uses the same seeded region outline as a direct Node call', () => {
  const h = createGenerationHarness(42);
  const anchor = {q:0,r:0};
  const state = createGenerationState(42);
  const streams = streamsFor(state);
  // Match the starting settings: locality rolls its size and the generator
  // consumes the coast decision before proposing an outline.
  const targetSize = 6 + Math.floor(streams.geography() * 5);
  streams.geography();
  const outline = growConnectedRegion(anchor,targetSize,new Set(),new Set(),new Set(),streams);
  const expected = JSON.parse(JSON.stringify(outline));
  h.render().setSeedInput('42');
  h.render().setGenSizeCategory('locality');
  h.render().setGenCoastal('mainland');
  h.render().generateAt(anchor);
  assert.equal(h.render().regions.length,1);
  assert.deepEqual(JSON.parse(save(h)).map.regions[0].hexes,expected);
});

test('a stale occupied Classic candidate preserves the map, RNG and both history branches', async () => {
  const h = createGenerationHarness(42);
  h.injectFunction('readTextFile',async file => file.text);
  h.setWindow({alert:message => assert.fail(message)});
  const fixture = readFileSync(new URL('./fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8');
  await h.render().handleImportJson({target:{files:[{text:fixture}],value:'file'}});
  h.render().setGenSizeCategory('locality');
  const occupied = {q:4,r:-6};
  h.render().generateAt(occupied);
  h.render().generateAt({q:-1,r:0});
  assert.equal(h.render().regions.length,8);
  const afterTwo = save(h);
  h.render().undoMap();
  const before = save(h);
  const stacks = [h.render().undoHistory,h.render().redoHistory];
  const direct = classicRegionAnchorRejection(occupied,h.render().regions,h.render().candidateHexes);
  assert.equal(direct,'occupied_anchor');
  assert.equal(h.render().generateAt(occupied)?.reason,direct);
  assert.equal(save(h),before);
  assert.equal(h.render().undoHistory,stacks[0]);
  assert.equal(h.render().redoHistory,stacks[1]);
  h.render().redoMap();
  assert.equal(save(h),afterTwo);
});

test('Classic document preparation matches direct Node on two accepted continuations', async () => {
  const prepared = [];
  const h = createGenerationHarness(42, '', 'ru', {
    onPrepareRegionDocument(args, result) {
      prepared.push({args:structuredClone(args), result:structuredClone(result)});
    }
  });
  h.injectFunction('readTextFile',async file => file.text);
  h.setWindow({alert:message => assert.fail(message)});
  const fixture = readFileSync(new URL('./fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8');
  await h.render().handleImportJson({target:{files:[{text:fixture}],value:'file'}});
  h.render().setGenCoastal('mainland');
  const initial = save(h);
  const controls = [
    [{q:-1,r:0},7,46],
    [{q:1,r:3},8,58]
  ];
  const snapshots = [initial];
  for (const [anchor, regionCount, candidateCount] of controls) {
    h.render().generateAt(anchor);
    const {args,result} = prepared.shift();
    const input = structuredClone(args);
    const fromNode = prepareGeneratedRegionDocument(...args);
    assert.deepEqual(args,input,'direct preparation preserves all candidate inputs and both streams');
    assert.deepEqual(fromNode,result);
    const accepted = h.render().captureDocument().map;
    for (const field of ['regions','candidateHexes','roads','rivers','crossings','hexTerrainByKey','waterPoiByKey',
      'generation','toponyms','nextRiverId','nextLakeId','nextRoadId']) {
      assert.deepEqual(structuredClone(accepted[field]),fromNode[field],field);
    }
    assert.equal(accepted.regions.length,regionCount);
    assert.equal(accepted.candidateHexes.length,candidateCount);
    snapshots.push(save(h));
  }
  assert.equal(prepared.length,0);
  h.render().undoMap();
  assert.equal(save(h),snapshots[1]);
  h.render().redoMap();
  assert.equal(save(h),snapshots[2]);
});
