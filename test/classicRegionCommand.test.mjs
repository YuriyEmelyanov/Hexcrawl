import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createGenerationLogger} from '../src/generationDiagnostics.ts';
import {emptyRiverFeatures} from '../src/manualRivers.ts';
import {createClassicRegionCommand} from '../src/regionConstruction.ts';
import {createRegionTrialProgress} from '../src/regionTrials.ts';
import {createGenerationState, toponymSeedFor} from '../src/worldRandom.ts';
import {createGenerationHarness} from './helpers/generation-harness.mjs';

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

function comparableMap({physicalGrid, ...baseClassic}) {
  // The editor prepares the separate one-mile grid after the 5–6 mile command.
  return JSON.parse(JSON.stringify(baseClassic, (_key, entry) => entry instanceof Map ? [...entry] : entry));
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
  assert.deepEqual(occupied, after);
});

test('standalone Classic continuation agrees with the editor on a map with existing rivers and authored notes', async () => {
  const editor = createGenerationHarness(42);
  const text = readFileSync(new URL('./fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8');
  editor.injectFunction('readTextFile', async file => file.text);
  editor.setWindow({alert: message => assert.fail(message)});
  await editor.render().handleImportJson({target: {files: [{text}], value: 'fixture'}});
  editor.render().setGenCoastal('mainland');
  const noteHex = editor.render().regions[0].hexes.at(-1);
  editor.render().setSelectedHex(noteHex);
  editor.render().changeNotesText(editor.geometry.hexKey(noteHex), 'Keep this note');
  editor.render().finishNotesGroup();

  for (const next of [{q: -1, r: 0}, {q: 1, r: 3}]) {
    const accepted = editor.render().captureDocument().map;
    const before = comparableMap(accepted);
    const command = createClassicRegionCommand(createRegionTrialProgress(), log);
    const result = command.buildRegion({accepted, anchorHex: next, options});
    assert.equal(result.success, true);
    assert.deepEqual(comparableMap(accepted), before);
    assert.deepEqual(result.proposal.map.physicalGrid, accepted.physicalGrid);
    editor.render().generateAt(next);
    assert.deepEqual(comparableMap(result.proposal.map), comparableMap(editor.render().captureDocument().map));
  }
});

test('Classic coast construction includes the same sea registry and counters as the editor', () => {
  const editor = createGenerationHarness(7);
  editor.render().setGenCoastal('coast');
  const command = createClassicRegionCommand(createRegionTrialProgress(), log);
  const accepted = editor.render().captureDocument().map;
  const coast = command.buildRegion({accepted, anchorHex, options: {coastalPreference: 'coast'}});
  assert.equal(coast.success, true);
  assert.ok(coast.proposal.map.seas.length > 0);
  editor.render().generateAt(anchorHex);
  assert.deepEqual(comparableMap(coast.proposal.map), comparableMap(editor.render().captureDocument().map));
});
