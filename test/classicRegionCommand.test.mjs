import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createGenerationLogger} from '../src/generationDiagnostics.ts';
import {emptyRiverFeatures} from '../src/manualRivers.ts';
import {createClassicRegionRules} from '../src/classicRegionRules.ts';
import {edgeKey} from '../src/regionDocument.ts';
import {getSeaEdgeKeysFromSeaKeys, getSeaVertexKeysFromSeaKeys} from '../src/regionShoreline.ts';
import {createClassicRegionCommand} from '../src/classicRegionCommand.ts';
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

test('the direct Classic command uses the editor size category from the original RNG', () => {
  const editor = createGenerationHarness(42);
  editor.render().setGenCoastal('mainland');
  editor.render().setGenSizeCategory('locality');
  const accepted = editor.render().captureDocument().map;
  const before = structuredClone(accepted);
  const command = createClassicRegionCommand(createRegionTrialProgress(), log);
  const result = command.buildRegion({
    accepted, anchorHex, options: {...options, sizeCategory: 'locality'}
  });
  assert.equal(result.success, true);
  assert.deepEqual(structuredClone(accepted), before);

  editor.render().generateAt(anchorHex);
  assert.deepEqual(comparableMap(result.proposal.map), comparableMap(editor.render().captureDocument().map));
  assert.equal(result.proposal.builtRegion.targetSize, 9);
  assert.equal(result.proposal.map.generation.streams.geography, 2200060437);
});

test('an exhausted road ID counter rejects the same candidate in both Classic entries', async () => {
  const data = JSON.parse(readFileSync(new URL('./fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
  data.counters.nextRoadId = Number.MAX_SAFE_INTEGER;
  const editor = createGenerationHarness(42);
  editor.injectFunction('readTextFile', async file => file.text);
  editor.setWindow({alert: message => assert.fail(message)});
  await editor.render().handleImportJson({target: {files: [{text: JSON.stringify(data)}], value: 'fixture'}});
  editor.render().setGenCoastal('mainland');
  const current = editor.render();
  const accepted = current.captureDocument().map;
  assert.equal(accepted.nextRoadId, Number.MAX_SAFE_INTEGER);
  const before = structuredClone(accepted);
  const history = structuredClone([current.undoHistory, current.redoHistory]);
  const next = {q: -1, r: 0};
  const command = createClassicRegionCommand(createRegionTrialProgress(), log);
  const result = command.buildRegion({accepted, anchorHex: next, options});
  assert.equal(result.success, false);
  assert.match(result.reason, /^invalid_generated_ids:map\.roads\[/);
  current.generateAt(next);

  const after = editor.render();
  assert.equal(after.generationError.reason, result.reason);
  assert.deepEqual(structuredClone(accepted), before);
  assert.deepEqual(structuredClone(after.captureDocument().map), before);
  assert.deepEqual(structuredClone([after.undoHistory, after.redoHistory]), history);
});

test('Classic click and direct command preserve a manually named point through two turns and reload', async () => {
  const editor = createGenerationHarness(42);
  const text = readFileSync(new URL('./fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8');
  editor.injectFunction('readTextFile', async file => file.text);
  editor.setWindow({alert: message => assert.fail(message)});
  await editor.render().handleImportJson({target: {files: [{text}], value: 'fixture'}});
  editor.render().setGenCoastal('mainland');

  const original = editor.render().captureDocument().map;
  const region = original.regions[0];
  const hexKey = editor.geometry.hexKey;
  const used = new Set([region.centerHex, ...region.pointsOfInterest].map(hexKey));
  const site = region.hexes.find(hex => !used.has(hexKey(hex)) && !original.hexTerrainByKey.has(hexKey(hex)));
  assert.ok(site, 'fixture has an unused dry hex');
  const siteKey = hexKey(site);
  const owner = `poi:${region.id}:${siteKey}`;
  const name = {ru: 'Каменный дозор', en: 'Stone Watch'};
  editor.render().setSelectedHex(site);
  editor.render().setEditMode(true);
  editor.render().setSelectedPoiKind('ruins');
  editor.render().showNameTarget(owner);
  editor.render().changeNameDraft(name.ru, editor.render().nameDraft);
  editor.render().changeOtherNameDraft(name.en, editor.render().nameDraft);
  assert.equal(editor.render().saveNameDraft(), true);
  editor.render().changeNotesText(siteKey, 'Keep this note');
  editor.render().finishNotesGroup();

  const states = [];
  let direct = editor.render().captureDocument().map;
  for (const next of [{q: -1, r: 0}, {q: 1, r: 3}]) {
    const accepted = editor.render().captureDocument().map;
    assert.deepEqual(comparableMap(direct), comparableMap(accepted));
    const before = structuredClone(direct);
    const command = createClassicRegionCommand(createRegionTrialProgress(), log);
    const result = command.buildRegion({accepted: direct, anchorHex: next, options});
    assert.equal(result.success, true);
    assert.deepEqual(structuredClone(direct), before);
    assert.deepEqual(result.proposal.map.physicalGrid, direct.physicalGrid);
    direct = result.proposal.map;

    editor.render().generateAt(next);
    const after = editor.render().captureDocument().map;
    assert.deepEqual(comparableMap(direct), comparableMap(after));
    assert.deepEqual(structuredClone(after.editorNames[owner]), name);
    assert.equal(after.regions.find(area => area.id === region.id).pointOfInterestKinds[siteKey], 'ruins');
    assert.equal(after.gmNotesByHexKey[siteKey], 'Keep this note');
    states.push(structuredClone(after));
  }

  editor.render().undoMap();
  assert.deepEqual(structuredClone(editor.render().captureDocument().map), states[0]);
  const history = structuredClone([editor.render().undoHistory, editor.render().redoHistory]);
  assert.equal(editor.render().generateAt({q: -1, r: 0}).reason, 'occupied_anchor');
  assert.deepEqual(structuredClone(editor.render().captureDocument().map), states[0]);
  assert.deepEqual(structuredClone([editor.render().undoHistory, editor.render().redoHistory]), history);
  editor.render().redoMap();
  assert.deepEqual(structuredClone(editor.render().captureDocument().map), states[1]);

  const reloaded = createGenerationHarness(42);
  reloaded.injectFunction('readTextFile', async file => file.text);
  reloaded.setWindow({alert: message => assert.fail(message)});
  await reloaded.render().handleImportJson({
    target: {files: [{text: JSON.stringify(editor.render().createSaveData())}], value: 'export'}
  });
  reloaded.render().setGenCoastal('mainland');
  assert.deepEqual(comparableMap(reloaded.render().captureDocument().map), comparableMap(states[1]));
  const next = states[1].candidateHexes[0];
  editor.render().generateAt(next);
  reloaded.render().generateAt(next);
  assert.equal(editor.render().regions.length, states[1].regions.length + 1);
  assert.deepEqual(comparableMap(reloaded.render().captureDocument().map), comparableMap(editor.render().captureDocument().map));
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

test('ordinary Classic coast clicks keep separate delta mouths through save, undo and redo', async () => {
  for (const [seed, expectedEdges] of [[1, 1], [2, 2], [109, 3]]) {
    const editor = createGenerationHarness(seed);
    editor.render().setGenCoastal('coast');
    editor.render().setGenSizeCategory('large_region');
    const accepted = comparableMap(editor.render().captureDocument().map);
    const command = createClassicRegionCommand(createRegionTrialProgress(), log);
    const direct = command.buildRegion({
      accepted: editor.render().captureDocument().map, anchorHex,
      options: {coastalPreference: 'coast', sizeCategory: 'large_region'},
    });

    editor.render().generateAt(anchorHex);
    assert.ok(direct.success);
    const generated = editor.render().captureDocument().map;
    const canonical = comparableMap(generated);
    assert.deepEqual(canonical, comparableMap(direct.proposal.map));
    const arms = canonical.rivers.filter(river => river.deltaParentRiverId !== undefined);
    assert.equal(arms.length, 1, `seed ${seed} has an F4 parent`);
    const [arm] = arms;
    const parent = canonical.rivers.find(river => river.id === arm.deltaParentRiverId);
    const fork = arm.vertexPath[0];
    const mouth = arm.vertexPath.at(-1);
    const mainMouth = parent.vertexPath.at(-1);
    const sea = canonical.hexTerrainByKey.filter(([, data]) => data.terrainOverride === 'sea').map(([key]) => key);
    const seaVertices = getSeaVertexKeysFromSeaKeys(sea);
    const seaEdges = getSeaEdgeKeysFromSeaKeys(sea);
    const keys = arm.vertexPath.slice(1).map((vertex, index) => edgeKey(arm.vertexPath[index], vertex));
    assert.equal(keys.length, expectedEdges);
    assert.ok(parent.vertexPath.slice(-3, -1).some(vertex => vertex.key === fork.key));
    assert.ok(seaVertices.has(mouth.key) && seaVertices.has(mainMouth.key) && mouth.key !== mainMouth.key);
    assert.ok(arm.vertexPath.slice(0, -1).every(vertex => !seaVertices.has(vertex.key)));
    assert.ok(keys.every(key => !seaEdges.has(key)));
    assert.deepEqual(arm.sectors.flatMap(sector => sector.edgeKeys), keys);
    assert.equal(arm.sectors[0].sectorIndex, 1);

    const reload = createGenerationHarness(seed);
    reload.injectFunction('readTextFile', async file => file.text);
    reload.setWindow({alert: message => assert.fail(message)});
    const save = JSON.stringify(editor.render().createSaveData());
    await reload.render().handleImportJson({target: {files: [{text: save}], value: 'delta-map'}});
    assert.deepEqual(comparableMap(reload.render().captureDocument().map), canonical);
    if (expectedEdges === 1) {
      const legacy = JSON.parse(save);
      legacy.map.rivers.find(river => river.id === arm.id).sectors[0].sectorIndex = 0;
      await reload.render().handleImportJson({
        target: {files: [{text: JSON.stringify(legacy)}], value: 'legacy-delta-map'},
      });
      const restored = reload.render().captureDocument().map.rivers.find(river => river.id === arm.id);
      assert.equal(restored.sectors[0].sectorIndex, 0);
      assert.equal(restored.deltaParentRiverId, arm.deltaParentRiverId);
    }

    editor.render().undoMap();
    assert.deepEqual(comparableMap(editor.render().captureDocument().map), accepted);
    editor.render().redoMap();
    assert.deepEqual(comparableMap(editor.render().captureDocument().map), canonical);
  }
});

test('automatic delta search stops at three edges and avoids blocked contacts', () => {
  const {buildDeltaArmsForRivers} = createClassicRegionRules(log);
  // A small route graph isolates the search limit and continuity. Actual
  // Classic tiles, mouths and persistence are exercised through the editor above.
  const nodes = new Map('sfxabcdm'.split('').map((key, x) => [key, {key, x, y: 0, incidentEdgeKeys: []}]));
  const edges = new Map();
  for (const pair of ['fa', 'ab', 'bc', 'cd', 'fx', 'xb']) {
    const [a, b] = [...pair].map(key => nodes.get(key));
    const key = edgeKey(a, b);
    edges.set(key, {a, b, touchesRegion: true});
    a.incidentEdgeKeys.push(key);
    b.incidentEdgeKeys.push(key);
  }
  const parent = {id: 1, regionId: 1, vertexPath: ['s', 'f', 'm'].map(key => nodes.get(key)),
    sectors: [{fullness: 4, endVertexKey: 'm'}]};
  const occupied = {id: 2, regionId: 2, vertexPath: [nodes.get('x')], sectors: []};
  const blocked = {id: 3, regionId: 2, vertexPath: [nodes.get('b')], sectors: []};
  const arms = ({mouth, rivers = [parent, occupied], lakeVertices = [], seaEdges = [], addedMouth = mouth}) =>
    buildDeltaArmsForRivers(rivers, 1, {nodes, edges}, new Set(['m', mouth]), new Set(seaEdges), 4,
      {geography: () => 0}, {mouths: new Set(['m', addedMouth]), lakeVertices: new Set(lakeVertices)});
  const three = arms({mouth: 'c'});
  assert.deepEqual(three.map(arm => arm.vertexPath.map(vertex => vertex.key)), [['f', 'a', 'b', 'c']]);
  assert.deepEqual(arms({mouth: 'd'}), [], 'an otherwise free four-edge route is too long');
  assert.deepEqual(arms({mouth: 'c', rivers: [parent, occupied, blocked]}), [], 'no crossing an older river');
  assert.deepEqual(arms({mouth: 'c', lakeVertices: ['a']}), [], 'no routing through a lake');
  assert.deepEqual(arms({mouth: 'c', seaEdges: [edgeKey(nodes.get('b'), nodes.get('c'))]}), [], 'no route over a marine edge');
  assert.deepEqual(arms({mouth: 'c', addedMouth: 'd'}), [], 'fallback ends on the new shore');
  const tied = arms({mouth: 'c', rivers: [parent]});
  assert.deepEqual(tied.map(arm => arm.vertexPath.map(vertex => vertex.key)), [['f', 'a', 'b', 'c']]);
});

test('sea recovery preserves a note-bearing hex or rejects the same turn in both Classic entries', async () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/sea-pocket-map.json', import.meta.url), 'utf8'));
  fixture.generation = createGenerationState(1);
  const editor = createGenerationHarness(1);
  editor.injectFunction('readTextFile', async file => file.text);
  editor.setWindow({alert: message => assert.fail(message)});
  await editor.render().handleImportJson({target: {files: [{text: JSON.stringify(fixture)}], value: 'fixture'}});
  editor.render().setGenCoastal('mainland');

  const noteHex = {q: 3, r: -5};
  const noteKey = '3,-5';
  const next = {q: 3, r: -3};
  const note = 'A GM note on a sea hex';
  editor.render().setSelectedHex(noteHex);
  editor.render().changeNotesText(noteKey, note);
  editor.render().finishNotesGroup();
  editor.render().changeNotesText(noteKey, '');
  editor.render().finishNotesGroup();
  editor.render().undoMap();

  const accepted = editor.render().captureDocument().map;
  assert.equal(accepted.hexTerrainByKey.get(noteKey).terrainOverride, 'sea');
  assert.equal(accepted.gmNotesByHexKey[noteKey], note);
  const before = structuredClone(accepted);
  const history = structuredClone([editor.render().undoHistory, editor.render().redoHistory]);
  assert.ok(history[1].length > 0);
  const command = createClassicRegionCommand(createRegionTrialProgress(), log);
  assert.deepEqual(command.buildRegion({accepted, anchorHex: next, options}), {
    success: false, reason: 'notes_loss_conflict'
  });
  assert.deepEqual(structuredClone(accepted), before);

  editor.render().generateAt(next);
  assert.equal(editor.render().generationError.reason, 'notes_loss_conflict');
  assert.deepEqual(structuredClone(editor.render().captureDocument().map), before);
  assert.deepEqual(structuredClone([editor.render().undoHistory, editor.render().redoHistory]), history);

  editor.render().redoMap();
  const withoutNote = editor.render().captureDocument().map;
  assert.equal(withoutNote.gmNotesByHexKey[noteKey], undefined);
  const direct = command.buildRegion({accepted: withoutNote, anchorHex: next, options});
  assert.equal(direct.success, true);
  assert.equal(direct.proposal.map.hexTerrainByKey.has(noteKey), false);
  editor.render().generateAt(next);
  assert.equal(editor.render().generationError, null);
  assert.deepEqual(comparableMap(direct.proposal.map), comparableMap(editor.render().captureDocument().map));
});
