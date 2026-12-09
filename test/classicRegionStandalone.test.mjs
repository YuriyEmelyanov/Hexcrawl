import assert from 'node:assert/strict';
import test from 'node:test';
import {createGenerationLogger} from '../src/generationDiagnostics.ts';
import {emptyRiverFeatures} from '../src/manualRivers.ts';
import {createClassicRegionCommand} from '../src/classicRegionCommand.ts';
import {createRegionTrialProgress} from '../src/regionTrials.ts';
import {createGenerationState, toponymSeedFor} from '../src/worldRandom.ts';

const log = createGenerationLogger('', {log() {}, warn() {}, error() {}});
const anchorHex = {q: 0, r: 0};
const options = {coastalPreference: 'mainland'};

function emptyMap(seed) {
  return {
    seas: [], nextSeaId: 1, riverFeatures: emptyRiverFeatures(),
    generation: createGenerationState(seed), toponyms: {}, toponymSeed: toponymSeedFor(seed),
    regions: [], candidateHexes: [], rivers: [], roads: [], crossings: [],
    hexTerrainByKey: new Map(), biomeOverrideByHexKey: new Map(), waterPoiByKey: new Map(),
    editorNames: {}, gmNotesByHexKey: {}, nextLakeId: 1, nextRoadId: 1, nextRiverId: 1, nextObstacleId: 1
  };
}

test('standalone Classic command builds the first region and rejects an occupied anchor atomically', () => {
  const accepted = emptyMap(42);
  const before = structuredClone(accepted);
  const command = createClassicRegionCommand(createRegionTrialProgress(), log);
  const first = command.buildRegion({accepted, anchorHex, options});
  assert.equal(first.success, true);
  assert.equal(first.proposal.kind, 'region');
  assert.equal(first.proposal.map.regions.length, 1);
  assert.deepEqual(accepted, before);

  const occupied = first.proposal.map;
  const after = structuredClone(occupied);
  assert.deepEqual(command.buildRegion({accepted: occupied, anchorHex, options}), {
    success: false, reason: 'occupied_anchor'
  });
  // The JavaScript caller cannot opt into internal rerolls or bypass anchor validation.
  for (const internalOptions of [
    {requireClassicCandidate: false},
    {action: 'regenerate'},
    {options: {...options, mode: 'mythic', targetSize: 1}}
  ]) {
    assert.deepEqual(command.buildRegion({accepted: occupied, anchorHex, options, ...internalOptions}), {
      success: false, reason: 'occupied_anchor'
    });
  }
  assert.deepEqual(occupied, after);
});
