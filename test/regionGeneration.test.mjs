import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRiverNetwork } from '../src/riverModel/core.ts';
import { createInitialRiverSectors, getHexCornerPoints, getRiverSectorFullnessByEdge } from '../src/riverModel/generation.ts';
import { createGenerationHarness } from './helpers/generation-harness.mjs';

test('fallback commits a tract with the clicked anchor and no independent river', () => {
  const h = createGenerationHarness(1);
  h.render().addFallbackTractToMap({ q: 0, r: 0 }, true);
  const result = h.render();
  assert.equal(result.regions.length, 1);
  assert.equal(result.regions[0].isTract, true);
  assert.ok(result.regions[0].hexes.some(hex => hex.q === 0 && hex.r === 0));
  assert.equal(result.rivers.length, 0);
  assert.equal(result.history.length, 1);
});

test('coast click without touching river endpoints creates a region', () => {
  const h = createGenerationHarness(2);
  h.render().addFallbackTractToMap({ q: 0, r: 0 });
  const before = h.render();
  const anchor = before.candidateHexes[0];
  before.safelyAddRegionToMap(anchor, { coastalPreference: 'coast', targetSize: 8 });
  const after = h.render();
  assert.equal(after.regions.length, 2);
  assert.ok(after.regions[1].hexes.some(hex => h.geometry.hexKey(hex) === h.geometry.hexKey(anchor)));
  assert.equal(after.rivers.length, 0);
  assert.equal(after.history.length, 2);
});

function fixture(h, directions, sea = false) {
  h.render().addFallbackTractToMap({ q: -5, r: 0 });
  const template = h.render().regions[0];
  const anchor = { q: 0, r: 0 };
  const anchorCorners = new Set(h.geometry.getHexCornerPoints(anchor).map(v => v.key));
  const neighbors = [{ q: -1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: 1 }];
  const regions = neighbors.slice(0, Math.max(1, directions.length)).map((hex, i) => ({
    ...template, id: i + 1, hexes: [hex], anchorHex: hex, centerHex: hex,
    finalSize: 1, pointsOfInterest: [], pointOfInterestKinds: {}, heightLevel: 1,
    biomeId: 'open_plains'
  }));
  const rivers = directions.map((direction, i) => {
    const corners = h.geometry.getHexCornerPoints(neighbors[i]);
    const start = corners.findIndex((v, j) => anchorCorners.has(v.key) && !anchorCorners.has(corners[(j + 1) % 6].key));
    assert.ok(start >= 0);
    const path = [corners[start], corners[(start + 1) % 6], corners[(start + 2) % 6]];
    if (direction === 'incoming') path.reverse();
    return { id: i + 1, regionId: i + 1, vertexPath: path, sectors: [] };
  });
  const terrain = new Map(sea ? [['0,-2', { terrainOverride: 'sea' }]] : []);
  const candidates = h.geometry.getCandidateHexes(regions.flatMap(r => r.hexes), new Set(terrain.keys()));
  h.render().restoreSnapshot({ regions, rivers, candidateHexes: candidates, roads: [], crossings: [],
    hexTerrainByKey: terrain, waterPoiByKey: new Map(), biomeOverrideByHexKey: new Map(), nextLakeId: 1, nextRoadId: 1 });
  const graph = h.geometry.buildRiverGraphForRegion([anchor], [anchor], candidates);
  const endpoints = h.geometry.findRiverEndpointsTouchingRegion({ ...template, hexes: [anchor] }, rivers, graph);
  assert.equal(endpoints.filter(e => e.endpointType === 'end').length, directions.filter(d => d === 'incoming').length);
  assert.equal(endpoints.filter(e => e.endpointType === 'start').length, directions.filter(d => d === 'outgoing').length);
  return anchor;
}

const combinations = [[], ['incoming'], ['outgoing'], ['incoming', 'incoming'], ['outgoing', 'outgoing'], ['incoming', 'outgoing']];
for (const directions of combinations) {
  for (const sea of [false, true]) {
   for (const mode of [undefined, "coast", "mainland"]) {
    test(`candidate click: ${directions.join('+') || 'no rivers'}, sea=${sea}, mode=${mode ?? 'auto'}`, () => {
      for (let seed = 1; seed <= 5; seed++) {
        const h = createGenerationHarness(seed);
        const anchor = fixture(h, directions, sea);
        const before = h.render();
        const old = JSON.stringify(before.regions);
        before.safelyAddRegionToMap(anchor, { coastalPreference: mode, targetSize: 8 });
        const after = h.render();
        assert.equal(after.regions.length, before.regions.length + 1, `seed=${seed}`);
        assert.equal(after.history.length, before.history.length + 1);
        assert.equal(JSON.stringify(after.regions.slice(0, -1)), old);
        const added = after.regions.at(-1);
        assert.ok(added.hexes.some(hex => h.geometry.hexKey(hex) === h.geometry.hexKey(anchor)));
        const allKeys = after.regions.flatMap(r => r.hexes.map(h.geometry.hexKey));
        assert.equal(new Set(allKeys).size, allKeys.length, 'regions cannot overlap');
        for (const hex of added.hexes) assert.notEqual(after.hexTerrainByKey.get(h.geometry.hexKey(hex))?.terrainOverride, 'sea');
        assert.ok(!after.candidateHexes.some(hex => h.geometry.hexKey(hex) === h.geometry.hexKey(anchor)));
        assert.ok(!after.generationError, 'normal coastal rejection must not throw');
        if (added.isTract) {
          assert.deepEqual(after.rivers.map(r => r.id), before.rivers.map(r => r.id), 'tract cannot add a river');
          for (const river of before.rivers) {
            const updated = after.rivers.find(r => r.id === river.id);
            assert.equal(JSON.stringify(updated.vertexPath.slice(updated.vertexPath.findIndex(v => v.key === river.vertexPath[0].key), updated.vertexPath.findIndex(v => v.key === river.vertexPath[0].key) + river.vertexPath.length)), JSON.stringify(river.vertexPath), 'existing river path must be retained');
          }
        }
        h.geometry.assertHexcrawlSaveData(JSON.parse(JSON.stringify(after.createSaveData())));
        after.deleteLastRegion();
        assert.equal(JSON.stringify(h.render().regions), old, 'undo restores the old regions');
      }
    });
  }
}

}


function savedState(app) {
  const { savedAt, ...saved } = app.createSaveData();
  return JSON.stringify({ saved, history: app.history }, (_, value) => value instanceof Map ? [...value] : value);
}

for (const point of ['exports.generateConnectedRegionFromAnchor', 'getCoastalRiverEndpointHexes', 'assignWaterPoiLayer', 'reconcileRiverCrossings']) {
  test(`programming error at ${point} preserves map/history and permits recovery`, () => {
    const h = createGenerationHarness(91);
    h.render().addFallbackTractToMap({ q: 0, r: 0 });
    const before = h.render();
    const snapshot = savedState(before);
    const anchor = before.candidateHexes[0];
    const restore = h.injectFunction(point, () => { throw new Error(`injected: ${point}`); });
    const outcome = before.safelyAddRegionToMap(anchor, { targetSize: 8, coastalPreference: 'mainland' });
    restore();
    assert.equal(outcome.success, false);
    assert.match(outcome.diagnostic.message, /injected/);
    assert.ok(outcome.diagnostic.stack);
    assert.ok(outcome.diagnostic.attempt >= 1);
    assert.equal(h.render().generationError.kind, 'programming-error');
    assert.equal(savedState(h.render()), snapshot);
    assert.ok(h.logs.some(log => log.level === 'error'), 'programming error must be reported');
    h.render().safelyAddRegionToMap(anchor, { targetSize: 8, coastalPreference: 'mainland' });
    assert.equal(h.render().regions.length, before.regions.length + 1);
    h.render().deleteLastRegion();
    assert.equal(JSON.stringify(h.render().regions), JSON.stringify(before.regions));
  });
}

test('expected small-region rejection retries then creates one tract', () => {
  const h = createGenerationHarness(91);
  let attempts = 0;
  const restore = h.injectFunction('exports.generateConnectedRegionFromAnchor', anchor => { attempts++; return [anchor]; });
  h.render().safelyAddRegionToMap({ q: 0, r: 0 }, { targetSize: 8 });
  restore();
  assert.equal(attempts, 30);
  assert.equal(h.render().regions.length, 1);
  assert.equal(h.render().regions[0].isTract, true);
  assert.equal(h.render().history.length, 1);
  assert.ok(!h.logs.some(log => log.level === 'error'));
});

for (const targetSize of [1, 8]) {
  test(`late failure at targetSize=${targetSize} preserves state; successful retry clears error`, () => {
    const h = createGenerationHarness(14);
    h.render().safelyAddRegionToMap({ q: 0, r: 0 }, { targetSize: 8 });
    const before = savedState(h.render());
    const anchor = h.render().candidateHexes[0];
    const restore = h.injectFunction('prepareGeneratedRegionDocument', () => { throw new Error('injected late failure'); });
    const outcome = h.render().safelyAddRegionToMap(anchor, { targetSize });
    restore();
    assert.equal(outcome.success, false);
    assert.equal(outcome.diagnostic.stage, 'prepare_commit');
    assert.equal(savedState(h.render()), before);
    assert.equal(h.render().safelyAddRegionToMap(anchor, { targetSize }).success, true);
    assert.equal(h.render().generationError, null);
  });
}

test('failed regeneration restores replaced region, selection and full undo history', () => {
  const h = createGenerationHarness(52);
  h.render().safelyAddRegionToMap({ q: 0, r: 0 }, { targetSize: 8 });
  h.render().safelyAddRegionToMap(h.render().candidateHexes[0], { targetSize: 8 });
  const before = savedState(h.render());
  h.render().regenerateLastRegion();
  assert.ok(h.render().pendingRegen);
  const restore = h.injectFunction('prepareGeneratedRegionDocument', () => { throw new Error('injected regeneration failure'); });
  h.render().finishPendingRegeneration();
  restore();
  assert.equal(savedState(h.render()), before);
  assert.equal(h.render().pendingRegen, null);
  assert.equal(h.render().generationError.kind, 'programming-error');
  h.render().regenerateLastRegion();
  h.render().finishPendingRegeneration();
  assert.equal(h.render().regions.length, 2);
  assert.equal(h.render().history.length, 2);
  assert.equal(h.render().generationError, null);
  h.render().deleteLastRegion();
  assert.equal(h.render().regions.length, 1);
  h.render().deleteLastRegion();
  assert.equal(h.render().regions.length, 0);
});

test('Classic Great Lake owns six water cells at the starting hex and preserves one enclosed island on redo', () => {
  const h = createGenerationHarness(272);
  h.render().setSeedInput('272');
  h.render().setGenCoastal('coast');
  h.render().setGenSizeCategory('locality');
  h.render().setGenBiome('great_lake');
  const snapshot = () => {
    const { savedAt, ...document } = h.render().createSaveData();
    return JSON.parse(JSON.stringify(document));
  };

  const before = snapshot();
  h.render().generateAt({ q: 0, r: 0 });
  const accepted = snapshot();
  const { map } = accepted;
  const lake = map.terrainByHexKey['0,0'];
  assert.equal(lake.terrainOverride, 'lake');
  assert.equal(Object.values(map.terrainByHexKey).filter(cell => cell.lakeId === lake.lakeId).length, 6);
  const landHexes = map.regions.flatMap(region => region.hexes).filter(hex => !map.terrainByHexKey[h.geometry.hexKey(hex)]);
  assert.equal(map.regions.flatMap(region => region.hexes).length, 7);
  assert.equal(landHexes.length, 1);
  const [land] = landHexes;
  assert.ok(!map.terrainByHexKey[h.geometry.hexKey(land)]);
  for (const neighbor of h.geometry.getHexNeighbors(land)) {
    assert.equal(map.terrainByHexKey[h.geometry.hexKey(neighbor)].lakeId, lake.lakeId);
  }
  h.geometry.assertHexcrawlSaveData(accepted);
  const model = h.geometry.buildRegionRiverNetwork(
    map.rivers, [], map.regions, map.candidateHexes, new Map(Object.entries(map.terrainByHexKey)), true
  );
  assert.deepEqual(Array.from(model.issues), []);
  assert.equal(validateRiverNetwork(model.network).valid, true);
  h.render().undoMap();
  assert.deepEqual(snapshot(), before);
  h.render().redoMap();
  assert.deepEqual(snapshot(), accepted);
  h.render().setGenSizeCategory('auto');
  h.render().setGenBiome('auto');
  assert.equal(h.render().buildGenerationOptions().coastalPreference, 'coast');
});


test('Classic Great Lake can leave dry land at the edge without adding a water ring', () => {
  const h = createGenerationHarness(4);
  h.render().setGenSizeCategory('locality');
  h.render().setGenBiome('great_lake');
  h.render().generateAt({q:0,r:0});
  const save = JSON.parse(JSON.stringify(h.render().createSaveData()));
  const lake = save.map.terrainByHexKey['0,0'];
  const island = {q:-2,r:0};
  assert.ok(save.map.regions.some(region => region.hexes.some(hex => h.geometry.hexKey(hex) === '-2,0')));
  assert.equal(save.map.terrainByHexKey['-2,0'], undefined);
  assert.equal(Object.values(save.map.terrainByHexKey).filter(hex => hex.lakeId === lake.lakeId).length, 10);
  const neighbors = h.geometry.getHexNeighbors(island).map(h.geometry.hexKey);
  assert.ok(neighbors.some(key => save.map.terrainByHexKey[key]?.lakeId === lake.lakeId));
  assert.ok(neighbors.some(key => !save.map.terrainByHexKey[key]));
  h.geometry.assertHexcrawlSaveData(save);
  h.render().setGenSizeCategory('small_region');
  h.render().generateAt({q:-2,r:-1});
  const expanded = JSON.parse(JSON.stringify(h.render().createSaveData()));
  assert.equal(expanded.map.terrainByHexKey['-2,0'], undefined);
  assert.ok(expanded.map.regions.some(region => region.hexes.some(hex => h.geometry.hexKey(hex) === '-2,0')));
  assert.equal(expanded.map.regions.at(-1).hexes.length, 19);
  assert.ok(Object.values(expanded.map.terrainByHexKey).filter(hex => hex.lakeId === lake.lakeId).length > 10);
  h.geometry.assertHexcrawlSaveData(expanded);
  h.render().undoMap();
  const {savedAt:beforeTimestamp, ...before} = save;
  const {savedAt:afterTimestamp, ...undone} = JSON.parse(JSON.stringify(h.render().createSaveData()));
  assert.deepEqual(undone,before);
});

test('Classic Great Lake can start with six water hexes and no land', () => {
  const h = createGenerationHarness(8);
  h.render().setSeedInput('8');
  h.render().setGenSizeCategory('locality');
  h.render().setGenBiome('great_lake');
  h.render().generateAt({ q: 0, r: 0 });
  const save = h.render().createSaveData();
  assert.equal(save.map.terrainByHexKey['0,0'].terrainOverride, 'lake');
  const footprint = save.map.regions.flatMap(region => region.hexes.map(h.geometry.hexKey));
  assert.equal(footprint.length, 6);
  for (const key of footprint) assert.equal(save.map.terrainByHexKey[key].lakeId, 1);
  h.geometry.assertHexcrawlSaveData(JSON.parse(JSON.stringify(save)));
});

function basinVertices(h, map, terrainKind, lakeId) {
  return new Set(Object.entries(map.terrainByHexKey)
    .filter(([, terrain]) => terrain.terrainOverride === terrainKind && (lakeId === undefined || terrain.lakeId === lakeId))
    .flatMap(([key]) => {
      const [q, r] = key.split(',').map(Number);
      return h.geometry.getHexCornerPoints({q,r}).map(vertex => vertex.key);
    }));
}

test('a new dry shore can feed the Great Lake without an outlet into unexplored land', () => {
  const h = createGenerationHarness(1);
  h.render().setSeedInput('1');
  h.render().setGenSizeCategory('locality');
  h.render().setGenBiome('great_lake');
  h.render().generateAt({q:0,r:0});
  h.render().setGenBiome('auto');
  h.render().setGenCoastal('mainland');
  h.render().setGenSizeCategory('small_region');
  h.render().generateAt({q:1,r:1});
  const save = JSON.parse(JSON.stringify(h.render().createSaveData()));
  assert.equal(save.map.regions.length, 2);
  const lake = basinVertices(h, save.map, 'lake', save.map.terrainByHexKey['0,0'].lakeId);
  const touchesLake = save.map.rivers.filter(river => river.vertexPath.some(vertex => lake.has(vertex.key)));
  assert.ok(touchesLake.length > 0, 'the developed shore drains into the lake');
  for (const river of touchesLake) {
    assert.ok(lake.has(river.vertexPath.at(-1).key));
    assert.ok(river.vertexPath.slice(0, -1).every(vertex => !lake.has(vertex.key)));
  }
  h.geometry.assertHexcrawlSaveData(save);
});

test('a Great Lake does not cut new channels through a pre-existing coastal bank', () => {
  const h = createGenerationHarness(36);
  h.render().addFallbackTractToMap({q:2,r:0});
  const initial = h.render().captureDocument().map;
  const shore = [1,2,3].flatMap(q => [-1,0,1].map(r => ({q,r})));
  const coast = new Map([-2,-1,0,1].map(r => [`4,${r}`, {terrainOverride:'sea'}]));
  const bank = {...initial.regions[0], hexes:shore, targetSize:shore.length, finalSize:shore.length,
    generationMode:'classic', pointsOfInterest:[], pointOfInterestKinds:{}, riverSlope:undefined};
  h.render().restoreSnapshot({...initial, regions:[bank], seas:[{id:1,hexKeys:[...coast.keys()]}],
    nextSeaId:2, hexTerrainByKey:coast, candidateHexes:h.geometry.getCandidateHexes(shore,new Set(coast.keys()))});
  h.render().setGenSizeCategory('locality');
  h.render().setGenBiome('great_lake');
  const snapshot = () => {
    const {savedAt, ...save} = h.render().createSaveData();
    return JSON.parse(JSON.stringify(save));
  };
  const before = snapshot();
  h.render().generateAt({q:0,r:0});
  const accepted = snapshot();
  const {map} = accepted;
  assert.equal(map.terrainByHexKey['0,0'].terrainOverride, 'lake');
  assert.deepEqual(map.rivers, before.map.rivers);
  const network = h.geometry.buildRegionRiverNetwork(map.rivers, [], map.regions, map.candidateHexes,
    new Map(Object.entries(map.terrainByHexKey)), true);
  assert.deepEqual(Array.from(network.issues), []);
  assert.equal(validateRiverNetwork(network.network).valid, true);
  h.geometry.assertHexcrawlSaveData(accepted);
  h.render().undoMap();
  assert.deepEqual(snapshot(), before);
  h.render().redoMap();
  assert.deepEqual(snapshot(), accepted);
});

test('Great Lake leaves an existing inland bank intact even with a lower receiver', () => {
  const h = createGenerationHarness(36);
  h.render().addFallbackTractToMap({q:2,r:0});
  const before = h.render().captureDocument().map;
  const bankHexes = [1,2,3].flatMap(q => [-1,0,1].map(r => ({q,r})));
  const receiverHexes = [-2,-1,0,1].map(r => ({q:4,r}));
  const bank = {...before.regions[0], hexes:bankHexes, targetSize:9, finalSize:9,
    heightLevel:2, generationMode:'classic', pointsOfInterest:[], pointOfInterestKinds:{}, riverSlope:undefined};
  const receiver = {...bank, id:2, hexes:receiverHexes, targetSize:4, finalSize:4,
    heightLevel:1, anchorHex:receiverHexes[1], centerHex:receiverHexes[1], suppressCentralPoi:true};
  const terrain = new Map(receiverHexes.map(hex => [h.geometry.hexKey(hex), {terrainOverride:'lake', lakeId:1}]));
  h.render().restoreSnapshot({...before, regions:[bank,receiver], nextLakeId:2, hexTerrainByKey:terrain,
    candidateHexes:h.geometry.getCandidateHexes([...bankHexes,...receiverHexes])});
  h.geometry.assertHexcrawlSaveData(JSON.parse(JSON.stringify(h.render().createSaveData())));
  h.render().setGenSizeCategory('locality');
  h.render().setGenBiome('great_lake');
  h.render().generateAt({q:0,r:0});

  const save = JSON.parse(JSON.stringify(h.render().createSaveData()));
  assert.equal(save.map.terrainByHexKey['0,0'].lakeId, 2);
  assert.deepEqual(save.map.rivers, []);
  h.geometry.assertHexcrawlSaveData(save);
});

test('Great Lake joins the sea when the next ordinary coast click builds a suitable tract', () => {
  const h = createGenerationHarness(65);
  const save = () => {
    const {savedAt, ...data} = h.render().createSaveData();
    return JSON.parse(JSON.stringify(data));
  };
  h.render().setSeedInput('65');
  h.render().setGenSizeCategory('locality');
  h.render().setGenBiome('great_lake');
  h.render().generateAt({q:0,r:0});
  h.render().setGenBiome('auto');
  h.render().setGenCoastal('coast');
  h.render().setGenSizeCategory('small_region');
  const before = save();
  h.render().generateAt({q:0,r:1});
  const accepted = save();
  assert.equal(accepted.map.regions.length, 2);
  assert.equal(accepted.map.regions[1].isTract, true);
  const lake = basinVertices(h, accepted.map, 'lake', 1);
  const sea = basinVertices(h, accepted.map, 'sea');
  const outlets = accepted.map.rivers.filter(river => lake.has(river.vertexPath[0].key));
  assert.equal(outlets.length, 1);
  assert.ok(sea.has(outlets[0].vertexPath.at(-1).key));
  assert.ok(accepted.map.rivers.some(river => !lake.has(river.vertexPath[0].key) && lake.has(river.vertexPath.at(-1).key)));
  h.geometry.assertHexcrawlSaveData(accepted);
  h.render().undoMap();
  assert.deepEqual(save(), before);
  h.render().redoMap();
  assert.deepEqual(save(), accepted);
});

test('Classic Great Lake can generate two separate dry groups within an upper-size water budget', () => {
  const h = createGenerationHarness(183);
  h.render().setSeedInput('183');
  h.render().setGenSizeCategory('vast_land');
  h.render().setGenBiome('great_lake');
  h.render().generateAt({ q: 0, r: 0 });
  const accepted = JSON.parse(JSON.stringify(h.render().createSaveData()));
  const { map } = accepted;
  const lake = map.terrainByHexKey['0,0'];
  assert.equal(lake?.terrainOverride, 'lake');
  const water = Object.values(map.terrainByHexKey).filter(cell => cell.lakeId === lake.lakeId);
  assert.equal(water.length, 51);
  const groups = map.regions.filter(region => region.hexes.some(hex => !map.terrainByHexKey[h.geometry.hexKey(hex)]));
  assert.deepEqual(groups.map(region => region.hexes.length), [2, 1]);
  const firstIsland = new Set(groups[0].hexes.map(h.geometry.hexKey));
  assert.ok(groups[1].hexes.every(hex => h.geometry.getHexNeighbors(hex).every(neighbor => !firstIsland.has(h.geometry.hexKey(neighbor)))));
  const land = new Set(map.regions.flatMap(region => region.hexes).map(h.geometry.hexKey)
    .filter(key => !map.terrainByHexKey[key]));
  assert.equal(land.size, 3);
  for (const key of land) {
    const [q, r] = key.split(',').map(Number);
    for (const neighbor of h.geometry.getHexNeighbors({ q, r })) {
      const other = h.geometry.hexKey(neighbor);
      if (!land.has(other) && map.terrainByHexKey[other]) assert.equal(map.terrainByHexKey[other].lakeId, lake.lakeId);
    }
  }
  h.geometry.assertHexcrawlSaveData(accepted);
  const network = h.geometry.buildRegionRiverNetwork(
    map.rivers, [], map.regions, map.candidateHexes, new Map(Object.entries(map.terrainByHexKey)), true
  );
  assert.deepEqual(Array.from(network.issues), []);
  assert.equal(validateRiverNetwork(network.network).valid, true);
});

test('Classic Great Lake expands one existing lake and refuses a coastal join atomically', async () => {
  const h = createGenerationHarness(42);
  h.render();
  h.setWindow({ alert: message => { throw Error(message); }, matchMedia: () => ({ matches: false }) });
  h.injectFunction('readTextFile', async file => file.text);
  const open = async fixture => {
    const data = JSON.parse(await readFile(new URL(`fixtures/${fixture}`, import.meta.url), 'utf8'));
    await h.render().handleImportJson({ target: { files: [{ text: JSON.stringify(data) }], value: 'fixture' } });
  };
  const read = () => {
    const { savedAt, ...save } = h.render().createSaveData();
    return JSON.parse(JSON.stringify(save));
  };
  await open('classic-six-regions-seed42.json');
  h.render().setGenSizeCategory('locality');
  h.render().setGenBiome('great_lake');
  const before = read();
  h.render().generateAt({ q: 3, r: -6 });
  const next = read();
  assert.equal(next.map.terrainByHexKey['3,-6'].lakeId, 2);
  assert.equal(next.map.terrainByHexKey['3,-7'].lakeId, 2);
  assert.equal(Object.values(next.map.terrainByHexKey).filter(t => t.lakeId === 2).length -
    Object.values(before.map.terrainByHexKey).filter(t => t.lakeId === 2).length, 7);
  assert.deepEqual(next.map.toponyms.names['lake:2'], before.map.toponyms.names['lake:2']);
  assert.deepEqual(next.map.regions.slice(0, before.map.regions.length), before.map.regions);
  const preexisting = new Set(before.map.rivers.map(river => river.id));
  const previousLand = new Set(before.map.regions.flatMap(region => region.hexes.map(h.geometry.hexKey)));
  const nextLand = new Set(next.map.regions.flatMap(region => region.hexes.map(h.geometry.hexKey)));
  const added = new Set([...nextLand].filter(key => !previousLand.has(key)));
  assert.equal(nextLand.has('3,-5'), true, 'the newly enclosed shoreline hex must be filled');
  assert.deepEqual(h.geometry.findFillableEnclosedEmptyAreas(added, previousLand), []);
  for (const river of before.map.rivers) {
    const path = next.map.rivers.find(item => item.id === river.id).vertexPath;
    const start = path.findIndex(vertex => vertex.key === river.vertexPath[0].key);
    assert.deepEqual(path.slice(start, start + river.vertexPath.length), river.vertexPath);
  }
  const basin = basinVertices(h, next.map, 'lake', 2);
  for (const river of next.map.rivers.filter(river => !preexisting.has(river.id))) {
    assert.ok(basin.has(river.vertexPath.at(-1).key));
  }
  assert.equal(next.counters.nextLakeId, before.counters.nextLakeId);
  h.render().undoMap();
  assert.deepEqual(read(), before);
  h.render().redoMap();
  assert.deepEqual(read(), next);
  await h.render().handleImportJson({ target: { files: [{ text: JSON.stringify(next) }], value: 'export' } });
  assert.deepEqual(read(), next);

  await open('classic-coastal-seed42.json');
  h.render().setGenBiome('great_lake');
  const coast = read();
  const history = [h.render().undoHistory.length, h.render().redoHistory.length];
  h.render().generateAt({ q: 2, r: 3 });
  assert.match(h.render().editError, /не может соединяться с морем/);
  assert.deepEqual(read(), coast);
  assert.deepEqual([h.render().undoHistory.length, h.render().redoHistory.length], history);
});

test('Classic Great Lake fills a newly enclosed shore as a dry peninsula', async () => {
  const h = createGenerationHarness(42);
  h.render();
  h.setWindow({ alert: message => { throw Error(message); } });
  h.injectFunction('readTextFile', async file => file.text);
  const load = text => h.render().handleImportJson({ target: { files: [{ text }], value: 'fixture' } });
  await load(await readFile(new URL('fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
  h.render().setGenSizeCategory('locality');
  h.render().setGenBiome('great_lake');

  const read = () => {
    const { savedAt, ...save } = h.render().createSaveData();
    return JSON.parse(JSON.stringify(save));
  };
  const before = read();
  const footprint = map => new Set([
    ...map.regions.flatMap(region => region.hexes.map(h.geometry.hexKey)),
    ...Object.keys(map.terrainByHexKey)
  ]);
  const oldFootprint = footprint(before.map);
  const oldRiverIds = new Set(before.map.rivers.map(river => river.id));
  function assertPeninsula(save, pocket) {
    const key = h.geometry.hexKey(pocket);
    const neighbors = h.geometry.getHexNeighbors(pocket).map(h.geometry.hexKey);
    const current = footprint(save.map);
    assert.equal(oldFootprint.has(key), false);
    assert.ok(neighbors.some(neighbor => !oldFootprint.has(neighbor)));
    assert.ok(neighbors.some(neighbor => oldFootprint.has(neighbor) && !before.map.terrainByHexKey[neighbor]));
    assert.ok(save.map.regions.length > before.map.regions.length);
    assert.ok(current.has(key), 'the enclosed cell must join the map');
    assert.equal(save.map.terrainByHexKey[key]?.terrainOverride, undefined, 'the peninsula must remain dry');
    assert.ok(neighbors.every(neighbor => current.has(neighbor)), 'the cell is enclosed by the new footprint');
    assert.deepEqual(save.map.regions.slice(0, before.map.regions.length), before.map.regions);
    assert.deepEqual(save.map.rivers.filter(river => oldRiverIds.has(river.id)), before.map.rivers);
    assert.ok(save.map.candidateHexes.some(hex => !current.has(h.geometry.hexKey(hex))), 'the open frontier remains available');
  }

  h.render().generateAt({ q: -2, r: -1 });
  const first = read();
  assertPeninsula(first, { q: -1, r: 0 });
  h.render().undoMap();
  assert.deepEqual(read(), before);
  h.render().redoMap();
  assert.deepEqual(read(), first);
  h.render().undoMap();
  h.render().generateAt({ q: -1, r: 0 });
  const beforeReroll = read();
  assert.equal(beforeReroll.map.terrainByHexKey['-2,-1']?.terrainOverride, 'lake');
  h.render().regenerateLastRegion();
  const rerolled = read();
  assertPeninsula(rerolled, { q: -2, r: -1 });
  h.render().undoMap();
  assert.deepEqual(read(), beforeReroll);
  h.render().redoMap();
  assert.deepEqual(read(), rerolled);
  await load(JSON.stringify(rerolled));
  assert.deepEqual(read(), rerolled);
});

test('Classic Great Lake builds dry land at the click when water would cause a river cycle', async () => {
  const h = createGenerationHarness(42);
  h.render();
  h.setWindow({ alert: message => { throw Error(message); }, matchMedia: () => ({ matches: false }) });
  h.injectFunction('readTextFile', async file => file.text);
  const fixture = await readFile(new URL('fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8');
  await h.render().handleImportJson({ target: { files: [{ text: fixture }], value: 'fixture' } });
  h.render().setGenSizeCategory('locality');
  h.render().setGenBiome('great_lake');
  const initial = savedState(h.render());
  h.render().generateAt({ q: 3, r: -6 });
  const accepted = savedState(h.render());
  assert.notEqual(accepted, initial);

  h.render().undoMap();
  const click = { q: 3, r: -5 };
  h.render().generateAt(click);
  const built = h.render();
  assert.equal(built.editError, null);
  const result = savedState(built);
  const oldMap = JSON.parse(initial).saved.map;
  const newMap = JSON.parse(result).saved.map;
  assert.ok(newMap.regions.some(region => region.hexes.length === 1 &&
    region.hexes[0].q === click.q && region.hexes[0].r === click.r));
  assert.equal(newMap.terrainByHexKey['3,-5']?.terrainOverride, undefined);
  const waterRegion = newMap.regions.at(-1);
  assert.ok([[4,-5],[4,-6],[3,-6],[2,-5],[2,-4],[3,-4]].some(([q,r]) =>
    waterRegion.hexes.some(hex => hex.q === q && hex.r === r)));
  for (const river of oldMap.rivers) {
    assert.deepEqual(newMap.rivers.find(next => next.id === river.id)?.vertexPath, river.vertexPath);
  }
  built.undoMap();
  assert.equal(savedState(h.render()), initial);
  h.render().redoMap();
  assert.equal(savedState(h.render()), result);
});

function lakeAcrossBankFixture(seed) {
  const h = createGenerationHarness(seed);
  h.render().setSeedInput(String(seed));
  h.render().addFallbackTractToMap({ q: 0, r: 0 }, true);
  const template = h.render().regions[0];
  const asHex = ([q, r]) => ({ q, r });
  const oldLake = [[-1,-1], [-1,-2], [0,-2], [0,-3]];
  const regions = [
    [[1,-2], [1,-1], [1,0], [2,0], [2,-1], [2,-2], [3,0], [3,-1]],
    [[0,1], [-1,1], [-1,2], [-1,3], [0,3], [1,2], [1,1], [-2,1], [-3,1]],
    [[-2,-2], [-1,-3], [-2,-3], [-3,-2], [-3,-3], ...oldLake]
  ].map((cells, index) => {
    const hexes = cells.map(asHex);
    return { ...template, id: index + 1, hexes, anchorHex: hexes[0], centerHex: hexes[0],
      targetSize: hexes.length, finalSize: hexes.length, biomeId: 'open_plains', heightLevel: 1,
      pointsOfInterest: [], pointOfInterestKinds: {} };
  });
  const terrain = new Map(oldLake.map(cell => [cell.join(','), { terrainOverride:'lake', lakeId:1 }]));
  const candidateHexes = h.geometry.getCandidateHexes(regions.flatMap(region => region.hexes), new Set(terrain.keys()));
  const vertex = ([first, ...others]) => {
    const common = getHexCornerPoints(asHex(first)).find(point =>
      others.every(cell => getHexCornerPoints(asHex(cell)).some(other => other.key === point.key)));
    assert.ok(common);
    return common;
  };
  const makeRiver = (id, fullness, cellsByVertex, startReason = 'region_boundary') => {
    const vertexPath = cellsByVertex.map(vertex);
    const sectors = createInitialRiverSectors(id, vertexPath, fullness,
      { startReason, endReason: 'region_boundary' }, id);
    return { id, regionId: id, vertexPath, sectors };
  };
  const rivers = [
    // Closing (0,-1) as water would give the old lake another outlet.
    makeRiver(1, 2, [
      [[0,-1], [1,-2], [1,-1]], [[2,-2], [1,-2], [1,-1]],
      [[2,-2], [1,-1], [2,-1]], [[2,-2], [2,-1], [3,-2]]
    ]),
    makeRiver(2, 3, [
      [[-2,2], [-1,1], [-1,2]], [[-1,1], [-1,2], [0,1]], [[0,1], [-1,2], [0,2]]
    ]),
    makeRiver(3, 2, [
      [[-2,-2], [-1,-2], [-1,-3]], [[-2,-2], [-2,-3], [-1,-3]],
      [[-2,-2], [-2,-3], [-3,-2]], [[-2,-3], [-3,-2], [-3,-3]], [[-3,-3], [-3,-2], [-4,-2]]
    ], 'lake')
  ];
  h.render().restoreSnapshot({ regions, rivers, candidateHexes, roads: [], crossings: [],
    hexTerrainByKey: terrain, waterPoiByKey: new Map(), biomeOverrideByHexKey: new Map(),
    nextLakeId: 2, nextRoadId: 1, nextRiverId: 4 });
  return { h, regions, terrain };
}

test('GL-F3-AC10: Great Lake can use an open river end across a dry bank', async () => {
  const { h, regions, terrain } = lakeAcrossBankFixture(108);
  h.render().setGenBiome('great_lake');
  h.render().setGenSizeCategory('locality');
  const before = savedState(h.render());
  h.render().generateAt({ q: 0, r: 0 });
  const built = h.render();
  assert.equal(built.editError, null);
  assert.equal(built.hexTerrainByKey.has('0,0'), false);
  assert.ok(built.regions.slice(regions.length).some(region =>
    region.hexes.some(hex => h.geometry.hexKey(hex) === '0,0')));
  const basin = built.regions.at(-1);
  assert.deepEqual({ ...basin.anchorHex }, { q: -2, r: 2 });
  assert.equal(basin.hexes.length, basin.targetSize);
  for (const hex of basin.hexes) assert.equal(built.hexTerrainByKey.get(h.geometry.hexKey(hex)).lakeId, 2);
  for (const key of terrain.keys()) assert.equal(built.hexTerrainByKey.get(key).lakeId, 1);
  const result = savedState(built);
  const { saved } = JSON.parse(result);
  for (const original of JSON.parse(before).saved.map.rivers) {
    const retained = saved.map.rivers.find(river => river.id === original.id);
    assert.deepEqual(retained.vertexPath, original.vertexPath);
    assert.equal(retained.regionId, original.regionId);
    assert.deepEqual(getRiverSectorFullnessByEdge(retained), getRiverSectorFullnessByEdge(original));
  }
  const network = h.geometry.buildRegionRiverNetwork(
    built.rivers, [], built.regions, built.candidateHexes, built.hexTerrainByKey, true
  );
  assert.deepEqual(Array.from(network.issues), []);
  assert.equal(validateRiverNetwork(network.network).valid, true);
  built.undoMap();
  assert.equal(savedState(h.render()), before);
  h.render().redoMap();
  assert.equal(savedState(h.render()), result);
  h.injectFunction('readTextFile', async file => file.text);
  await h.render().handleImportJson({ target: { files: [{ text: JSON.stringify(saved) }], value: 'fixture' } });
  assert.deepEqual(JSON.parse(savedState(h.render())).saved, saved);
});

test('GL-F3-AC12: Great Lake extends a basin after completing the river through its bank', async () => {
  const { h, regions, terrain } = lakeAcrossBankFixture(42);
  h.render().setGenBiome('great_lake');
  h.render().setGenSizeCategory('auto');
  const before = savedState(h.render());
  h.render().generateAt({ q: 0, r: 0 });
  const built = h.render();
  assert.equal(built.editError, null);
  const newRegions = built.regions.slice(regions.length);
  assert.ok(newRegions.some(region => region.hexes.some(hex => h.geometry.hexKey(hex) === '0,0')));
  assert.equal(built.hexTerrainByKey.has('0,0'), false);
  const basin = newRegions.at(-1);
  assert.equal(basin.hexes.length, basin.targetSize);
  assert.ok(basin.hexes.length >= 6);
  for (const hex of basin.hexes) assert.equal(built.hexTerrainByKey.get(h.geometry.hexKey(hex)).lakeId, 1);
  for (const key of terrain.keys()) assert.equal(built.hexTerrainByKey.get(key).lakeId, 1);
  const network = h.geometry.buildRegionRiverNetwork(
    built.rivers, [], built.regions, built.candidateHexes, built.hexTerrainByKey, true
  );
  assert.deepEqual(Array.from(network.issues), []);
  assert.equal(validateRiverNetwork(network.network).valid, true);
  const river = built.rivers.find(river => river.id === 1);
  const edges = getRiverSectorFullnessByEdge(river);
  assert.ok(network.network.edges.some(edge => edge.to === 'lake:1' && edges.has(edge.id)));
  assert.ok(network.network.edges.some(edge => edge.from === 'lake:1' && edges.has(edge.id)));
  const after = savedState(built);
  for (const original of JSON.parse(before).saved.map.rivers) {
    const retained = built.rivers.find(river => river.id === original.id);
    const offset = retained.vertexPath.findIndex(vertex => vertex.key === original.vertexPath[0].key);
    assert.ok(offset >= 0);
    assert.equal(JSON.stringify(retained.vertexPath.slice(offset, offset + original.vertexPath.length)),
      JSON.stringify(original.vertexPath));
    const fullness = getRiverSectorFullnessByEdge(retained);
    for (const [edge, value] of getRiverSectorFullnessByEdge(original)) assert.equal(fullness.get(edge), value);
  }
  built.undoMap();
  assert.equal(savedState(h.render()), before);
  h.render().redoMap();
  assert.equal(savedState(h.render()), after);
  h.injectFunction('readTextFile', async file => file.text);
  const { saved } = JSON.parse(after);
  await h.render().handleImportJson({ target: { files: [{ text: JSON.stringify(saved) }], value: 'fixture' } });
  assert.deepEqual(JSON.parse(savedState(h.render())).saved, saved);
});

test('Great Lake merges all touching lakes under the lowest number and preserves the reroll rollback', () => {
  const anchor = { q: 0, r: 0 };
  const template = createGenerationHarness(8);
  template.render().setGenBiome('great_lake');
  template.render().setGenSizeCategory('locality');
  template.render().generateAt(anchor);
  const waterRegion = template.render().captureDocument().map.regions[0];

  const h = createGenerationHarness(8);
  const read = () => {
    const { savedAt, ...saved } = h.render().createSaveData();
    return JSON.parse(JSON.stringify(saved));
  };
  h.setWindow({ confirm: message => assert.fail(message), alert: message => assert.fail(message) });
  const shores = [{ q: -1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: 1 }];
  const lakeIds = [10, 2, 5];
  const regions = shores.map((hex, i) => ({
    ...waterRegion, id: i + 1, hexes: [hex], centerHex: hex, anchorHex: hex, targetSize: 1, finalSize: 1,
  }));
  const terrain = new Map(shores.map((hex, i) => [h.geometry.hexKey(hex), { terrainOverride: 'lake', lakeId: lakeIds[i] }]));
  const candidates = new Map();
  for (const hex of shores.flatMap(h.geometry.getHexNeighbors)) {
    const key = h.geometry.hexKey(hex);
    if (!terrain.has(key)) candidates.set(key, hex);
  }
  const empty = h.render().captureDocument().map;
  h.render().restoreSnapshot({
    ...empty, regions, candidateHexes: [...candidates.values()], hexTerrainByKey: terrain,
    gmNotesByHexKey: { '-1,0': 'Original shore note' }, nextLakeId: 11,
    toponyms: Object.fromEntries(lakeIds.map(id => [`lake:${id}`, {
      en: `Lake ${id}`, ru: `Озеро ${id}`, kind: 'lake', model: 'germanic', revision: 0,
    }])),
  });
  h.render().setGenBiome('great_lake');
  h.render().setGenSizeCategory('locality');
  const initial = read();
  h.render().generateAt(anchor);
  assert.equal(h.render().waterDraft, null);
  const merged = read();
  for (const shore of shores) assert.equal(merged.map.terrainByHexKey[h.geometry.hexKey(shore)].lakeId, 2);
  assert.deepEqual(merged.map.toponyms.names['lake:2'], initial.map.toponyms.names['lake:2']);
  assert.equal(merged.map.toponyms.names['lake:10'], undefined);
  assert.equal(merged.map.toponyms.names['lake:5'], undefined);
  h.geometry.assertHexcrawlSaveData(merged);
  h.render().undoMap();
  assert.deepEqual(read(), initial);
  h.render().redoMap();
  assert.deepEqual(read(), merged);
  h.render().changeNotesText('0,0', 'Basin note');
  h.render().finishNotesGroup();
  h.render().setGenBiome('auto');
  const beforeReroll = read();
  h.render().regenerateLastRegion();
  assert.equal(h.render().waterDraft, null);
  const rerolled = read();
  assert.equal(rerolled.map.terrainByHexKey['0,0'].lakeId, 2);
  assert.equal(rerolled.map.gmNotesByHexKey['0,0'], 'Basin note');
  assert.notDeepEqual(rerolled.generation, beforeReroll.generation);

  h.setWindow({ confirm: () => true, alert: message => assert.fail(message) });
  h.render().deleteLastRegion();
  const deleted = read();
  h.geometry.assertHexcrawlSaveData(deleted);
  assert.deepEqual(deleted.map, initial.map);
  assert.deepEqual(deleted.generation, initial.generation);
  h.render().undoMap();
  assert.deepEqual(read(), rerolled);
  h.render().redoMap();
  assert.deepEqual(read(), deleted);
});

test('after import, deleting the last region exposes the previous one for regeneration and deletion', async () => {
  const source = createGenerationHarness(8);
  source.render().setGenBiome('great_lake');
  source.render().setGenSizeCategory('locality');
  source.render().generateAt({q:0,r:0});
  const first = source.render().regions[0];
  const nextAnchor = source.render().candidateHexes[0];
  source.render().generateAt(nextAnchor);
  const save = source.render().createSaveData();
  const ids = Array.from(save.map.regions,region=>region.id);
  assert.ok(ids.length > 1);

  const h = createGenerationHarness(1);
  h.render();
  h.setWindow({alert:message=>assert.fail(message),confirm:message=>assert.fail(message),matchMedia:()=>({matches:false})});
  h.injectFunction('readTextFile', async file=>file.text);
  await h.render().handleImportJson({target:{files:[{text:JSON.stringify(save)}],value:'fixture'}});
  assert.equal(h.render().history.length, 0);
  const loaded = savedState(h.render());

  for (let remaining = ids.length-1; remaining > 0; remaining--) {
    h.render().deleteLastRegion();
    assert.equal(h.render().editError, null);
    assert.deepEqual(Array.from(h.render().regions, region=>region.id), ids.slice(0,remaining));
  }

  const beforeRegeneration = savedState(h.render());
  h.render().regenerateLastRegion();
  assert.equal(h.render().editError, null);
  const regenerated = h.render().regions.find(region=>region.id===first.id);
  assert.equal(h.geometry.hexKey(regenerated.anchorHex), h.geometry.hexKey(first.anchorHex));
  assert.notEqual(savedState(h.render()), beforeRegeneration);
  h.render().undoMap();
  assert.equal(savedState(h.render()), beforeRegeneration);

  h.render().deleteLastRegion();
  assert.equal(h.render().editError, null);
  assert.equal(h.render().regions.length, 0);
  for (const id of ids) h.render().undoMap();
  assert.equal(savedState(h.render()), loaded);
});

test('imported Great Lake reroll preserves a surviving authored water name and refuses to lose one', async () => {
  for (const {seed, key, disappears} of [
    {seed: 4, key: '-1,-1', disappears: false},
    {seed: 8, key: '0,-1', disappears: true}
  ]) {
    const source = createGenerationHarness(seed);
    source.render().setSeedInput(String(seed));
    source.render().setGenBiome('great_lake');
    source.render().setGenSizeCategory('locality');
    source.render().generateAt({q:0,r:0});
    const save = JSON.parse(JSON.stringify(source.render().createSaveData()));
    assert.ok(save.map.waterPoiByHexKey[key]);
    const nameKey = 'waterPoi:' + key;
    const authoredName = {ru:'Тихая заводь',en:'Quiet Cove'};
    save.map.editorNames[nameKey] = authoredName;

    const h = createGenerationHarness(1);
    h.render();
    h.setWindow({alert:message=>assert.fail(message),confirm:()=>assert.fail('no extra confirmation')});
    h.injectFunction('readTextFile', async file=>file.text);
    await h.render().handleImportJson({target:{files:[{text:JSON.stringify(save)}],value:'fixture'}});
    const before = savedState(h.render());
    const history = h.render().undoHistory.length;
    h.render().regenerateLastRegion();
    if (disappears) {
      assert.match(h.render().editError, /Тихая заводь/);
      assert.equal(savedState(h.render()), before);
      assert.equal(h.render().undoHistory.length, history);
    } else {
      assert.equal(h.render().editError, null);
      assert.notEqual(savedState(h.render()), before);
      const accepted = h.render().createSaveData();
      assert.deepEqual(accepted.map.editorNames[nameKey], authoredName);
    }
  }
});
