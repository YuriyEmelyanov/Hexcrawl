import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGenerationHarness } from './helpers/generation-harness.mjs';
import { DEFAULT_TOPONYM_MODEL, makeToponym, renameToponym, rerollToponym, synchronizeToponyms, TOPONYM_KINDS, TOPONYM_MODEL_IDS } from '../src/toponyms.ts';
import { GERMANIC_MODEL } from '../src/toponymModels/germanic.ts';

test('one Germanic model spans distinct formations while keeping each name internally consistent', () => {
  assert.deepEqual(TOPONYM_MODEL_IDS, ['germanic']);
  assert.equal(GERMANIC_MODEL.id, DEFAULT_TOPONYM_MODEL);
  assert.equal(GERMANIC_MODEL.registers.length, 4);
  const names = TOPONYM_KINDS.map((kind) => makeToponym(1729, 'region:7', kind));
  assert.equal(new Set(names.map((name) => name.en)).size, TOPONYM_KINDS.length);
  for (const name of names) {
    assert.match(name.en, /^[\p{Lu}][\p{L} ]+$/u);
    assert.match(name.ru, /^[\p{Lu}][\p{L} ]+$/u);
    assert.equal(name.model, 'germanic');
  }
  assert.deepEqual(makeToponym(1729, 'region:7', 'river'), names[2]);
  const identify = (name) => GERMANIC_MODEL.registers.findIndex(({ roots, founders, independent, endings }) =>
    independent[name.kind].some(([en, ru]) => name.en === en && name.ru === ru)
    || [...roots, ...(name.kind === 'settlement' ? founders : [])].some(([enRoot, ruRoot]) =>
      endings[name.kind].some(([enEnding, ruEnding]) =>
        name.en === enRoot + enEnding && name.ru === ruRoot + ruEnding)));
  const seen = new Set();
  const riverEndings = new Set();
  for (let id = 1; id <= 120; id += 1) {
    const region = makeToponym(1741, `region:${id}`, 'region');
    const village = makeToponym(1741, `settlement:${id}:0,0`, 'settlement');
    const river = makeToponym(1741, `river:${id}`, 'river');
    const register = identify(region);
    assert.notEqual(register, -1, region.en);
    assert.equal(identify(village), register, `region ${id} and its settlement`);
    assert.notEqual(identify(river), -1, river.en);
    seen.add(register);
    for (const [index, suffix] of GERMANIC_MODEL.registers[identify(river)].endings.river.entries()) {
      if (river.en.endsWith(suffix[0])) riverEndings.add(`${identify(river)}:${index}`);
    }
  }
  assert.equal(seen.size, 4);
  assert.ok(riverEndings.size >= 10, `river generic diversity: ${riverEndings.size}`);
});

test('many lakes stay unique in both languages and existing names survive growth and order changes', () => {
  const entities = Array.from({ length: 120 }, (_, index) => ({ key: `lake:${index + 1}`, kind: 'lake' }));
  const first = synchronizeToponyms({}, entities.slice(0, 40), 1741);
  const grown = synchronizeToponyms(first, entities, 1741);
  assert.equal(Object.keys(grown).length, 120);
  assert.equal(new Set(Object.values(grown).map((name) => name.en.toLowerCase())).size, 120);
  assert.equal(new Set(Object.values(grown).map((name) => name.ru.toLowerCase())).size, 120);
  assert.deepEqual(synchronizeToponyms(grown, entities.toReversed(), 1741), grown);
  for (const [key, value] of Object.entries(first)) assert.deepEqual(grown[key], value);
  const importedDuplicate = { ...grown, 'lake:2': grown['lake:1'] };
  const cleaned = synchronizeToponyms(importedDuplicate, entities, 1741);
  assert.equal(new Set(Object.values(cleaned).map((name) => name.en)).size, 120);
});

test('reroll preserves the model, renames accept paired values and reject duplicates', () => {
  const entities = [{ key: 'river:1', kind: 'river' }, { key: 'river:2', kind: 'river' }];
  const first = synchronizeToponyms({}, entities, 49);
  const changed = rerollToponym(first, 'river:1', 49);
  assert.equal(changed['river:1'].revision, 1);
  assert.equal(changed['river:1'].model, 'germanic');
  assert.notEqual(changed['river:1'].en, first['river:1'].en);
  assert.deepEqual(changed['river:2'], first['river:2']);
  assert.equal(renameToponym(changed, 'river:1', changed['river:2'].en, 'Новаярека'), null);
  assert.equal(renameToponym(changed, 'river:1', 'New River', changed['river:2'].ru), null);
  assert.equal(renameToponym(changed, 'river:1', '', 'Новаярека'), null);
  const renamed = renameToponym(changed, 'river:1', '  New River  ', '  Новаярека  ');
  assert.equal(renamed['river:1'].en, 'New River');
  assert.equal(renamed['river:1'].ru, 'Новаярека');
  const authored = makeToponym(49, 'river:1', 'river', 'germanic', 1);
  const blocked = makeToponym(49, 'river:1', 'river', 'germanic', 2);
  const rolled = rerollToponym(first, 'river:1', 49, {
    visible:{en:authored.en.toUpperCase(),ru:'Авторское имя'}, language:'en',
    forbidden:[{en:'Unrelated',ru:'  '+blocked.ru.toUpperCase()+'  '}]
  });
  assert.ok(rolled['river:1'].revision > 2);
  assert.notEqual(rolled['river:1'].en.toLowerCase(),authored.en.toLowerCase());
  assert.notEqual(rolled['river:1'].ru.toLowerCase(),blocked.ru.toLowerCase());
  assert.ok(rerollToponym({}, 'lake:1', 49, {kind:'lake'})['lake:1']);
  const exhausted={...first,'river:1':{...first['river:1'],revision:Number.MAX_SAFE_INTEGER}};
  assert.equal(rerollToponym(exhausted,'river:1',49),exhausted);

});

test('real map handlers save names, keep old names on growth, and restore them on undo', () => {
  const harness = createGenerationHarness(17);
  harness.render().addFallbackTractToMap({ q: 0, r: 0 });
  const before = harness.render();
  assert.ok(before.toponyms['region:1']);
  const oldName = before.toponyms['region:1'];
  const saved = JSON.parse(JSON.stringify(before.createSaveData()));
  assert.deepEqual(saved.map.toponyms.names['region:1'], oldName);
  harness.geometry.assertHexcrawlSaveData(saved);
  const legacy = structuredClone(saved);
  delete legacy.map.toponyms;
  harness.geometry.assertHexcrawlSaveData(legacy);
  before.safelyAddRegionToMap(before.candidateHexes[0], { targetSize: 8 });
  const grown = harness.render();
  assert.deepEqual(grown.toponyms['region:1'], oldName);
  assert.ok(grown.toponyms['region:2']);
  assert.deepEqual(grown.createSaveData().map.toponyms.names, grown.toponyms);
  grown.deleteLastRegion();
  assert.deepEqual(harness.render().toponyms, before.toponyms);
  assert.equal(harness.render().toponymSeed, before.toponymSeed);
});

test('manual edits to old and regenerated regions survive the region history rollback', () => {
  const harness = createGenerationHarness(39);
  harness.render().addFallbackTractToMap({ q: 0, r: 0 });
  const first = harness.render();
  first.safelyAddRegionToMap(first.candidateHexes[0], { targetSize: 8 });
  const before = harness.render();
  const editedFirst = renameToponym(before.toponyms, 'region:1', 'Northwatch', 'Нортвотч');
  const editedBoth = renameToponym(editedFirst, 'region:2', 'Southwatch', 'Саутвотч');
  before.setToponyms(editedBoth);
  const changed = harness.render();
  const lastAnchor = changed.regions.at(-1).anchorHex;
  changed.restoreSnapshot(changed.history.at(-1));
  const rolledBack = harness.render();
  assert.equal(rolledBack.toponyms['region:1'].en, 'Northwatch');
  assert.equal(rolledBack.toponyms['region:2'], undefined);
  rolledBack.safelyAddRegionToMap(lastAnchor, { targetSize: 8, previousToponyms: changed.toponyms });
  const regenerated = harness.render();
  assert.equal(regenerated.toponyms['region:1'].ru, 'Нортвотч');
  assert.equal(regenerated.toponyms['region:2'].en, 'Southwatch');
});


test('Classic reroll changes only the requested generated name and restores an authored overlay on undo', async () => {
  const harness = createGenerationHarness(42);
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
  fixture.map.editorNames = {'poi:1:0,0':{en:'North Lantern',ru:'Северный фонарь'}};
  const importMap = async (session,data) => {
    const alerts=[];
    session.setWindow({alert:message=>alerts.push(message)});
    session.injectFunction('readTextFile',async file=>file.text);
    await session.render().handleImportJson({target:{files:[{text:JSON.stringify(data)}],value:''}});
    assert.deepEqual(alerts,[]);
  };
  await importMap(harness,fixture);
  const snapshot = () => {
    const {savedAt,...stable}=harness.render().createSaveData();
    return JSON.parse(JSON.stringify(stable));
  };
  const objects = [
    ['poi:1:0,0','settlement:1:0,0'],
    ['region:1','region:1'],
    ['river:1','river:1'],
    ['lake:1','lake:1']
  ];
  for (const [target,key] of objects) {
    harness.render().setEditMode(true);
    const before=snapshot(), priorCount=harness.render().undoHistory.length;
    const visible=harness.render().nameTargets.find(item=>item.key===target);
    assert.ok(visible);
    assert.equal(harness.render().rerollMapName(target,'info'),true);
    const after=snapshot();
    assert.equal(harness.render().undoHistory.length,priorCount+1);
    assert.notEqual(harness.render().nameTargets.find(item=>item.key===target).ru,visible.ru);
    assert.notEqual(after.map.toponyms.names[key].revision,before.map.toponyms.names[key].revision);
    const unchanged = structuredClone(after);
    unchanged.map.toponyms.names[key]=before.map.toponyms.names[key];
    if(target.startsWith('poi:')) {
      assert.notDeepEqual(after.map.editorNames[target],before.map.editorNames[target]);
      unchanged.map.editorNames[target]=before.map.editorNames[target];
    }
    assert.deepEqual(unchanged,before);
    harness.render().undoMap();
    assert.deepEqual(snapshot(),before);
    harness.render().redoMap();
    assert.deepEqual(snapshot(),after);
  }
  harness.render().setEditMode(true);
  const before=snapshot();
  const plain=harness.render().nameTargets.find(item=>item.type==='poi'&&!item.generator);
  assert.ok(plain);
  assert.equal(harness.render().rerollMapName(plain.key,'info'),false);
  assert.deepEqual(snapshot(),before);
  const restored=createGenerationHarness(4);
  await importMap(restored,before);
  assert.deepEqual(JSON.parse(JSON.stringify(restored.render().createSaveData().map.toponyms)),before.map.toponyms);

  const coast = JSON.parse(readFileSync(new URL('./fixtures/classic-coastal-seed42.json', import.meta.url), 'utf8'));
  const detachedKey = '-3,3';
  coast.map.terrainByHexKey[detachedKey].lakeId = 55;
  coast.counters.nextLakeId = 56;
  coast.ui.selectedHex = {q:-3, r:3};
  assert.ok(coast.map.regions.every(region => !region.hexes.some(hex => `${hex.q},${hex.r}` === detachedKey)));
  await importMap(harness, coast);
  harness.render().setEditMode(true);
  const lakeBefore = snapshot();
  assert.equal(harness.render().rerollMapName('lake:55', 'info'), true);
  const lakeAfter = snapshot();
  assert.notEqual(lakeAfter.map.toponyms.names['lake:55'].en, lakeBefore.map.toponyms.names['lake:55'].en);
  assert.deepEqual(lakeAfter.map.terrainByHexKey, lakeBefore.map.terrainByHexKey);
  harness.render().undoMap();
  assert.deepEqual(snapshot(), lakeBefore);
  harness.render().redoMap();
  assert.deepEqual(snapshot(), lakeAfter);

  for (const region of coast.map.regions) region.generationMode = 'mythic';
  await importMap(harness, coast);
  harness.render().setEditMode(true);
  const mythicBefore = snapshot();
  assert.equal(harness.render().rerollMapName('lake:55', 'info'), false);
  assert.deepEqual(snapshot(), mythicBefore);
});
