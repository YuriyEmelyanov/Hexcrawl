import { getNextLakeIdFromTerrain, type HexTerrainData, type Region, type River } from './regionDocument.ts';
import { getHexNeighbors, getSeaHexKeys, hexKey, parseHexKey } from './regionGrowth.ts';
import { getConnectedSeaComponents, seaHexTouchesAnyRiverMouth } from './regionShoreline.ts';

// Морские гексы без единого морского соседа — одиночные артефакты. Реки об них спотыкаются
// (non_mouth_vertex_sea), хотя по сути такого моря быть не должно. Для проверок реки-vs-море
// их игнорируем, а на коммите лечим (удаляем). Так старые артефакты не блокируют генерацию.
function getSolitarySeaHexKeys(seaKeys: Set<string>): Set<string> {
  const solitary = new Set<string>();
  for (const key of seaKeys) {
    if (!getHexNeighbors(parseHexKey(key)).some((neighbor) => seaKeys.has(hexKey(neighbor)))) solitary.add(key);
  }
  return solitary;
}

export function getNonSolitarySeaHexKeys(hexTerrainByKey: Map<string, HexTerrainData>): Set<string> {
  const seaKeys = getSeaHexKeys(hexTerrainByKey);
  const solitary = getSolitarySeaHexKeys(seaKeys);
  if (solitary.size === 0) return seaKeys;
  const result = new Set<string>();
  for (const key of seaKeys) if (!solitary.has(key)) result.add(key);
  return result;
}

function convertLandlockedSeaComponentsToLakes(
  hexTerrainByKey: Map<string, HexTerrainData>,
  regions: Region[],
  firstLakeId: number
): { terrainByKey: Map<string, HexTerrainData>; nextLakeId: number } {
  const seaKeys = getSeaHexKeys(hexTerrainByKey);
  if (seaKeys.size === 0) return { terrainByKey: hexTerrainByKey, nextLakeId: firstLakeId };

  const landKeys = new Set<string>();
  for (const region of regions) for (const hex of region.hexes) landKeys.add(hexKey(hex));

  let next: Map<string, HexTerrainData> | null = null;
  let lakeIdCursor = firstLakeId;
  for (const component of getConnectedSeaComponents(seaKeys)) {
    let isFullyEnclosedByLand = true;
    for (const key of component) {
      for (const neighbor of getHexNeighbors(parseHexKey(key))) {
        const neighborKey = hexKey(neighbor);
        if (component.has(neighborKey)) continue;
        if (!landKeys.has(neighborKey)) {
          isFullyEnclosedByLand = false;
          break;
        }
      }
      if (!isFullyEnclosedByLand) break;
    }

    if (!isFullyEnclosedByLand) continue;
    if (!next) next = new Map(hexTerrainByKey);
    const lakeId = lakeIdCursor;
    lakeIdCursor += 1;
    for (const key of component) next.set(key, { terrainOverride: 'lake', lakeId });
  }

  return { terrainByKey: next ?? hexTerrainByKey, nextLakeId: lakeIdCursor };
}

export function mergeAdjacentLakeIds(terrainMap: Map<string, HexTerrainData>): void {
  const lakeKeys = Array.from(terrainMap.entries())
    .filter(([, terrain]) => terrain.terrainOverride === 'lake' && terrain.lakeId !== undefined)
    .map(([key]) => key);
  if (lakeKeys.length < 2) return;

  const parent = new Map<number, number>();
  const find = (lakeId: number): number => {
    const currentParent = parent.get(lakeId) ?? lakeId;
    if (currentParent === lakeId) {
      parent.set(lakeId, lakeId);
      return lakeId;
    }
    const root = find(currentParent);
    parent.set(lakeId, root);
    return root;
  };
  const union = (leftLakeId: number, rightLakeId: number): void => {
    const leftRoot = find(leftLakeId);
    const rightRoot = find(rightLakeId);
    if (leftRoot === rightRoot) return;
    const mergedRoot = Math.min(leftRoot, rightRoot);
    const mergedChild = Math.max(leftRoot, rightRoot);
    parent.set(mergedChild, mergedRoot);
    parent.set(mergedRoot, mergedRoot);
  };

  for (const key of lakeKeys) {
    const terrain = terrainMap.get(key);
    if (terrain?.terrainOverride !== 'lake' || terrain.lakeId === undefined) continue;
    find(terrain.lakeId);

    for (const neighbor of getHexNeighbors(parseHexKey(key))) {
      const neighborTerrain = terrainMap.get(hexKey(neighbor));
      if (neighborTerrain?.terrainOverride !== 'lake' || neighborTerrain.lakeId === undefined) continue;
      union(terrain.lakeId, neighborTerrain.lakeId);
    }
  }

  for (const key of lakeKeys) {
    const terrain = terrainMap.get(key);
    if (terrain?.terrainOverride !== 'lake' || terrain.lakeId === undefined) continue;
    const mergedLakeId = find(terrain.lakeId);
    if (terrain.lakeId !== mergedLakeId) terrainMap.set(key, { ...terrain, lakeId: mergedLakeId });
  }
}

export function prepareRegularRegionWaterTerrain(
  terrain: Map<string, HexTerrainData>,
  region: Region,
  seaKeys: Iterable<string>,
  regions: Region[],
  firstLakeId: number
) {
  const next = new Map(terrain);
  const dryKeys = new Set(region.hexes.map(hexKey));
  for (const key of dryKeys) {
    if (next.get(key)?.terrainOverride !== 'lake') next.delete(key);
  }
  for (const key of seaKeys) {
    if (!dryKeys.has(key)) next.set(key, { terrainOverride: 'sea' });
  }
  return convertLandlockedSeaComponentsToLakes(next, regions, Math.max(firstLakeId, getNextLakeIdFromTerrain(next)));
}

export function prepareRegularRegionWater(
  terrain: Map<string, HexTerrainData>,
  region: Region,
  seaKeys: Iterable<string>,
  regions: Region[],
  firstLakeId: number,
  rivers: River[]
): Map<string, HexTerrainData> {
  const { terrainByKey: next } = prepareRegularRegionWaterTerrain(terrain, region, seaKeys, regions, firstLakeId);
  // BR-004 also applies beside existing sea, including when this region creates none.
  const sea = getSeaHexKeys(next);
  for (const [key, cell] of next) {
    if (cell.terrainOverride === 'lake' && getHexNeighbors(parseHexKey(key)).some(neighbor => sea.has(hexKey(neighbor)))) {
      next.delete(key);
    }
  }
  // A lone sea hex is kept at a valid one-hex river outlet.
  for (const key of getSolitarySeaHexKeys(getSeaHexKeys(next))) {
    if (!seaHexTouchesAnyRiverMouth(parseHexKey(key), rivers)) next.delete(key);
  }
  mergeAdjacentLakeIds(next);
  return next;
}

export function prepareTractRegionWater(
  terrain: Map<string, HexTerrainData>,
  regionKeys: ReadonlySet<string>,
  seaKeys: ReadonlySet<string>,
  regions: Region[]
): { terrainByKey: Map<string, HexTerrainData>; nextLakeId: number } {
  // The tract counter is calculated on the proposed shoreline before retained
  // freshwater inside the tract participates in the final terrain.
  const counterTerrain = new Map(terrain);
  const next = new Map(terrain);
  for (const key of regionKeys) {
    counterTerrain.delete(key);
    if (next.get(key)?.terrainOverride !== 'lake') next.delete(key);
  }
  for (const key of seaKeys) {
    counterTerrain.set(key, { terrainOverride: 'sea' });
    next.set(key, { terrainOverride: 'sea' });
  }
  const { nextLakeId } = convertLandlockedSeaComponentsToLakes(counterTerrain, regions, getNextLakeIdFromTerrain(counterTerrain));
  const { terrainByKey } = convertLandlockedSeaComponentsToLakes(next, regions, getNextLakeIdFromTerrain(next));
  return { terrainByKey, nextLakeId };
}
