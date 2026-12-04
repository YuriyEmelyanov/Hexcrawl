import test from 'node:test';
import assert from 'node:assert/strict';
import { createGenerationHarness } from './helpers/generation-harness.mjs';
import { validateRiverNetwork } from '../src/riverModel/core.ts';

test('coastal islands use one 2% seed pass and one non-cascading 10% neighbour pass', () => {
  const g = createGenerationHarness(1).geometry;
  const waterHexes = [];
  for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) {
    if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= 4) waterHexes.push({ q, r });
  }
  const water = new Set(waterHexes.map(g.hexKey));
  const anchor = { q: -4, r: 0 };
  const eligible = [...water].filter(key => key !== g.hexKey(anchor));
  const roll = (seedKeys, expansionKeys = new Set()) => {
    const seeds = new Set(seedKeys);
    const expansionCandidates = eligible.filter(key => !seeds.has(key)
      && g.getHexNeighbors(key.split(',').reduce((hex, value, index) => ({...hex, [index ? 'r' : 'q']: Number(value)}), {}))
        .some(neighbor => seeds.has(g.hexKey(neighbor))));
    const values = [
      ...eligible.map(key => seeds.has(key) ? 0 : 1),
      ...expansionCandidates.map(key => expansionKeys.has(key) ? 0 : 1)
    ];
    let calls = 0;
    const shapes = g.rollCoastalIslandShapes(water, anchor, new Set(), { geography: () => values[calls++] ?? 0 });
    return { shapes, calls, expectedCalls: values.length, expansionCandidates };
  };

  assert.equal(roll(new Set()).shapes.length, 0, 'all failed seed rolls create no island');
  const separate = roll(new Set(['-2,0', '2,0']));
  assert.deepEqual(Array.from(separate.shapes, shape => Array.from(shape, g.hexKey)), [['-2,0'], ['2,0']]);
  assert.equal(separate.calls, separate.expectedCalls);

  const joined = roll(new Set(['-1,0', '1,0']), new Set(['0,0']));
  assert.deepEqual(new Set(joined.shapes[0].map(g.hexKey)), new Set(['-1,0', '0,0', '1,0']));
  assert.equal(joined.shapes.length, 1, 'one expansion cell can connect two seed groups');

  const nonCascading = roll(new Set(['-2,0']), new Set(['-1,0']));
  assert.deepEqual(new Set(nonCascading.shapes[0].map(g.hexKey)), new Set(['-2,0', '-1,0']));
  assert.ok(!nonCascading.shapes[0].map(g.hexKey).includes('0,0'), 'an expansion cell does not cause another roll');
  assert.equal(nonCascading.calls, nonCascading.expectedCalls, 'each eligible neighbour is rolled once');
});

test('auto coast retries an incompatible shape before choosing a tract', () => {
  // Rebased on mulberry32-v1: action 11 has three incompatible coastal attempts.
  const h = createGenerationHarness(2);
  for (let i = 0; i < 10; i++) {
    const app = h.render();
    app.safelyAddRegionToMap(i ? app.candidateHexes[0] : { q: 0, r: 0 }, {
      targetSize: 20, coastalPreference: i ? 'auto' : 'mainland'
    });
    assert.equal(h.render().regions.length, i + 1);
  }
  const before = h.render();
  const oldRegions = JSON.stringify(before.regions);
  const oldRivers = JSON.stringify(before.rivers);
  const anchor = before.candidateHexes[0];
  h.logs.length = 0;
  before.safelyAddRegionToMap(anchor, { targetSize: 20, coastalPreference: 'auto' });
  const after = h.render();
  assert.equal(after.regions.length, 11);
  assert.ok(!after.regions.at(-1).isTract);
  assert.equal(after.regions.at(-1).hexes.length, 20);
  const event = h.logs.filter(log => log.args[0] === '[generation]').at(-1).args[1];
  assert.equal(event.kind, 'generated');
  assert.equal(event.attempt, 4);
  assert.equal(event.rejectionCounts.coastal_river_endpoints_incompatible, 3);
  assert.equal(JSON.stringify(after.regions.slice(0, -1)), oldRegions);
  assert.equal(after.history.length, before.history.length + 1);
  const built = h.geometry.buildRegionRiverNetwork(after.rivers, [], after.regions, after.candidateHexes, after.hexTerrainByKey, true);
  assert.equal(built.issues.length, 0);
  assert.equal(validateRiverNetwork(built.network).valid, true);
  h.geometry.assertHexcrawlSaveData(JSON.parse(JSON.stringify(after.createSaveData())));
  const document = structuredClone(after.captureDocument());
  const confirmations = [];
  h.setWindow({confirm: message => { confirmations.push(message); return false; }});
  after.deleteLastRegion();
  assert.deepEqual(confirmations, [], 'river rollback is reversible without confirmation');
  const deleted = structuredClone(h.render().captureDocument());
  assert.equal(JSON.stringify(h.render().regions), oldRegions);
  assert.equal(JSON.stringify(h.render().rivers), oldRivers);
  h.render().undoMap();
  assert.deepEqual(structuredClone(h.render().captureDocument()), document);
  h.render().redoMap();
  assert.deepEqual(structuredClone(h.render().captureDocument()), deleted);
});
