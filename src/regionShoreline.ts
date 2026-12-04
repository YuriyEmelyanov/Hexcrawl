import { edgeKey, getHexCornerPoints, type HexTerrainData, type Region, type River, type RiverVertex } from './regionDocument.ts';
import { getRegionSizeCategory } from './regionFootprint.ts';
import { findFillableEnclosedEmptyAreas, getCandidateHexes, getHexNeighbors, hexKey, parseHexKey, type AxialHex } from './regionGrowth.ts';

const SEA_HEIGHT_LEVEL = 0;

export function seaHexTouchesRiverMouth(seaHex: AxialHex, mouth: RiverVertex): boolean {
  return getHexCornerPoints(seaHex).some((vertex) => vertex.key === mouth.key);
}

export function seaHexTouchesAnyRiverMouth(seaHex: AxialHex, rivers: River[]): boolean {
  return rivers.some((river) => {
    const mouth = river.vertexPath?.[river.vertexPath.length - 1];
    return Boolean(mouth && seaHexTouchesRiverMouth(seaHex, mouth));
  });
}

export function getConnectedSeaComponent(startKeys: Iterable<string>, seaKeys: Set<string>): Set<string> {
  const connected = new Set<string>();
  const queue: string[] = [];
  for (const startKey of startKeys) {
    if (!seaKeys.has(startKey) || connected.has(startKey)) continue;
    connected.add(startKey);
    queue.push(startKey);
  }

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const currentKey = queue[cursor];
    for (const neighbor of getHexNeighbors(parseHexKey(currentKey))) {
      const neighborKey = hexKey(neighbor);
      if (!seaKeys.has(neighborKey) || connected.has(neighborKey)) continue;
      connected.add(neighborKey);
      queue.push(neighborKey);
    }
  }
  return connected;
}

export function getConnectedSeaComponents(seaKeys: Set<string>): Set<string>[] {
  const remaining = new Set(seaKeys);
  const components: Set<string>[] = [];

  while (remaining.size > 0) {
    const startKey = Array.from(remaining)[0];
    const component = getConnectedSeaComponent([startKey], seaKeys);
    components.push(component);
    for (const key of component) remaining.delete(key);
  }

  return components;
}

function splitNewSeaKeysByMouthConnectedComponent(newSeaKeys: string[], existingSeaKeys: Iterable<string>, rivers: River[]): { connectedSeaKeys: string[]; disconnectedSeaKeys: string[] } {
  const uniqueNewSeaKeys = Array.from(new Set(newSeaKeys));
  const existingSeaSet = new Set(existingSeaKeys);
  const combinedSeaKeys = new Set(existingSeaSet);
  for (const key of uniqueNewSeaKeys) combinedSeaKeys.add(key);

  const newSeaKeySet = new Set(uniqueNewSeaKeys);
  const mouthSeaKeys = uniqueNewSeaKeys.filter((key) => seaHexTouchesAnyRiverMouth(parseHexKey(key), rivers));

  let selectedComponent: Set<string> | null = null;
  if (mouthSeaKeys.length > 0) {
    // Если в прибрежном регионе есть устье, сохраняем старое поведение:
    // оставляем только связанную область моря, достижимую от гекса устья.
    // Новая логика выбора океанского/самого большого компонента нужна только
    // для побережья без устья.
    selectedComponent = getConnectedSeaComponent(mouthSeaKeys, combinedSeaKeys);
  } else if (existingSeaSet.size > 0) {
    selectedComponent = getConnectedSeaComponent(existingSeaSet, combinedSeaKeys);
  } else {
    const components = getConnectedSeaComponents(newSeaKeySet);
    selectedComponent = components.sort((a, b) => b.size - a.size)[0] ?? null;
  }

  if (!selectedComponent) return { connectedSeaKeys: [], disconnectedSeaKeys: uniqueNewSeaKeys };
  return {
    connectedSeaKeys: uniqueNewSeaKeys.filter((key) => selectedComponent.has(key)),
    disconnectedSeaKeys: uniqueNewSeaKeys.filter((key) => !selectedComponent.has(key))
  };
}

function filterCreatedSeaKeysForRegionAdjacentExistingSea(
  createdSeaKeys: string[],
  regionHexes: AxialHex[],
  existingSeaKeys: Set<string>,
  hexTerrainByKey: Map<string, HexTerrainData>,
  rivers: River[]
): string[] {
  if (createdSeaKeys.length === 0 || existingSeaKeys.size === 0) return createdSeaKeys;

  const regionKeys = new Set(regionHexes.map(hexKey));
  const eligibleCreatedSeaKeys = new Set<string>();
  for (const key of new Set(createdSeaKeys)) {
    const hex = parseHexKey(key);
    const touchesCreatedRegion = getHexNeighbors(hex).some((neighbor) => regionKeys.has(hexKey(neighbor)));
    if (!touchesCreatedRegion) continue;
    if (hexTouchesLake(hex, hexTerrainByKey)) continue;
    const vertexKeys = new Set(getHexCornerPoints(hex).map(vertex => vertex.key));
    if (rivers.some(river => river.vertexPath.some(vertex => vertexKeys.has(vertex.key)))) continue;
    eligibleCreatedSeaKeys.add(key);
  }
  if (eligibleCreatedSeaKeys.size === 0) return [];

  const connectedToExistingSea = getConnectedSeaComponent(existingSeaKeys, new Set([...existingSeaKeys, ...eligibleCreatedSeaKeys]));
  return Array.from(eligibleCreatedSeaKeys).filter((key) => connectedToExistingSea.has(key));
}

function addCandidateHexKeys(candidateHexes: AxialHex[], keysToAdd: Iterable<string>, blockedKeys: Set<string> = new Set()): AxialHex[] {
  const nextByKey = new Map(candidateHexes.map((hex) => [hexKey(hex), hex]));
  for (const key of keysToAdd) {
    if (blockedKeys.has(key) || nextByKey.has(key)) continue;
    nextByKey.set(key, parseHexKey(key));
  }
  return Array.from(nextByKey.values());
}

export function hexTouchesLake(hex: AxialHex, hexTerrainByKey: Map<string, HexTerrainData>): boolean {
  return hexTerrainByKey.get(hexKey(hex))?.terrainOverride === 'lake'
    || getHexNeighbors(hex).some((neighbor) => hexTerrainByKey.get(hexKey(neighbor))?.terrainOverride === 'lake');
}

export function getSeaVertexKeysFromSeaKeys(seaKeys: Iterable<string>): Set<string> {
  const vertexKeys = new Set<string>();
  for (const seaKey of seaKeys) {
    for (const corner of getHexCornerPoints(parseHexKey(seaKey))) vertexKeys.add(corner.key);
  }
  return vertexKeys;
}

export function getSeaEdgeKeysFromSeaKeys(seaKeys: Iterable<string>): Set<string> {
  const edgeKeys = new Set<string>();
  for (const seaKey of seaKeys) {
    const corners = getHexCornerPoints(parseHexKey(seaKey));
    for (const [i, corner] of corners.entries()) edgeKeys.add(edgeKey(corner, corners[(i + 1) % corners.length]));
  }
  return edgeKeys;
}

type RiverSeaHeightViolationReason =
  | 'source_vertex_sea'
  | 'first_edge_sea'
  | 'source_and_mouth_sea'
  | 'non_mouth_vertex_sea'
  | 'non_mouth_edge_sea';

export function getRiverSeaHeightViolation(
  rivers: River[],
  seaKeys: Iterable<string>
): { river: River; reason: RiverSeaHeightViolationReason } | null {
  const seaKeyList = Array.from(seaKeys);
  if (seaKeyList.length === 0) return null;

  const seaVertexKeys = getSeaVertexKeysFromSeaKeys(seaKeyList);
  const seaEdgeKeys = getSeaEdgeKeysFromSeaKeys(seaKeyList);
  if (seaVertexKeys.size === 0 && seaEdgeKeys.size === 0) return null;

  for (const river of rivers) {
    const path = river.vertexPath ?? [];
    if (path.length < 2) continue;

    const mouthIndex = path.length - 1;
    const sourceHeight = seaVertexKeys.has(path[0].key) ? SEA_HEIGHT_LEVEL : null;
    const mouthHeight = seaVertexKeys.has(path[mouthIndex].key) ? SEA_HEIGHT_LEVEL : null;

    if (sourceHeight === SEA_HEIGHT_LEVEL && mouthHeight === SEA_HEIGHT_LEVEL) {
      return { river, reason: 'source_and_mouth_sea' };
    }
    if (sourceHeight === SEA_HEIGHT_LEVEL) {
      return { river, reason: 'source_vertex_sea' };
    }
    if (seaEdgeKeys.has(edgeKey(path[0], path[1]))) {
      return { river, reason: 'first_edge_sea' };
    }

    for (let index = 1; index < path.length; index += 1) {
      const currentEdgeKey = edgeKey(path[index - 1], path[index]);
      const isLastEdgeToMouth = index === mouthIndex;
      const isPenultimateVertexOnSeaMouthEdge = index === mouthIndex - 1 && seaEdgeKeys.has(edgeKey(path[index], path[mouthIndex]));

      // A river that flows into an existing sea can share the final sea edge
      // with the coastline: both endpoints of that last edge are corners of
      // the sea hex. Treat the penultimate endpoint as part of the mouth, not
      // as an inland "river touches sea away from mouth" violation.
      if (index !== mouthIndex && !isPenultimateVertexOnSeaMouthEdge && seaVertexKeys.has(path[index].key)) {
        return { river, reason: 'non_mouth_vertex_sea' };
      }

      if (!seaEdgeKeys.has(currentEdgeKey)) continue;
      if (!isLastEdgeToMouth) {
        return { river, reason: 'non_mouth_edge_sea' };
      }
    }
  }

  return null;
}

export function candidateTouchesRoadEndpoint(hex: AxialHex, roadEndpointKeys: Set<string>): boolean {
  if (roadEndpointKeys.size === 0) return false;
  if (roadEndpointKeys.has(hexKey(hex))) return true;
  return getHexNeighbors(hex).some((neighbor) => roadEndpointKeys.has(hexKey(neighbor)));
}

type RegionShorelineInput = {
  region: Region;
  previousLand: AxialHex[];
  previousSea: Set<string>;
  newSea: string[];
  terrain: Map<string, HexTerrainData>;
  rivers: River[];
  candidates: AxialHex[];
  roadEndpoints: Set<string>;
  forbiddenHexes?: ReadonlySet<string>;
};

export function resolveRegionShoreline(input: RegionShorelineInput) {
  const { region, previousLand, previousSea, newSea, terrain, rivers, roadEndpoints, forbiddenHexes } = input;
  const previousLandKeys = new Set(previousLand.map(hexKey));
  const growingSea = new Set([...previousSea, ...newSea]);
  const seaHoles = new Set<string>();
  // Close gaps surrounded by sea while preserving road exits, lakes and river mouths.
  let seaChanged = true;
  while (seaChanged) {
    seaChanged = false;
    const shore = new Set<string>();
    for (const key of growingSea) {
      for (const neighbor of getHexNeighbors(parseHexKey(key))) {
        const neighborKey = hexKey(neighbor);
        if (!growingSea.has(neighborKey)) shore.add(neighborKey);
      }
    }
    for (const key of shore) {
      if (previousLandKeys.has(key)) continue;
      const override = terrain.get(key)?.terrainOverride;
      if (override === 'lake' || override === 'sea') continue;
      const hex = parseHexKey(key);
      if (candidateTouchesRoadEndpoint(hex, roadEndpoints)) continue;
      if (getHexNeighbors(hex).filter(neighbor => growingSea.has(hexKey(neighbor))).length < 5) continue;
      if (getRiverSeaHeightViolation(rivers, [key])) continue;
      growingSea.add(key);
      seaHoles.add(key);
      seaChanged = true;
    }
  }

  const seaBeforeConnection = [...newSea, ...seaHoles];
  const tractTouchesSea = region.sizeCategory === 'tract' &&
    region.hexes.some(hex => getHexNeighbors(hex).some(neighbor => previousSea.has(hexKey(neighbor))));
  const createdSea = tractTouchesSea
    ? filterCreatedSeaKeysForRegionAdjacentExistingSea(seaBeforeConnection, region.hexes, previousSea, terrain, rivers)
    : seaBeforeConnection;
  const { connectedSeaKeys: seaKeys, disconnectedSeaKeys } =
    splitNewSeaKeysByMouthConnectedComponent(createdSea, previousSea, rivers);
  const newSeaKeys = new Set(seaKeys);
  const demotedSea = new Set(disconnectedSeaKeys);
  for (const key of seaBeforeConnection) {
    if (!newSeaKeys.has(key)) demotedSea.add(key);
  }
  for (const key of demotedSea) seaHoles.delete(key);

  // Gaps enclosed by the new region and surrounding land or sea join the region.
  const occupied = new Set([...newSeaKeys, ...previousSea, ...previousLandKeys]);
  const landPockets = new Set<string>();
  for (const area of findFillableEnclosedEmptyAreas(new Set(region.hexes.map(hexKey)), occupied)) {
    for (const hex of area) {
      const key = hexKey(hex);
      if (!forbiddenHexes?.has(key)) landPockets.add(key);
    }
  }
  const pocketHexes = [...landPockets].map(parseHexKey);
  const landHexes = [...previousLand, ...region.hexes, ...pocketHexes];
  const visibleSea = new Set([...previousSea, ...newSeaKeys]);
  let candidates = pocketHexes.length
    ? getCandidateHexes(landHexes, visibleSea)
    : seaHoles.size ? input.candidates.filter(hex => !seaHoles.has(hexKey(hex))) : input.candidates;
  if (demotedSea.size) {
    candidates = addCandidateHexKeys(candidates, demotedSea, new Set([...landHexes.map(hexKey), ...visibleSea]));
  }

  const hexes = [...region.hexes, ...pocketHexes];
  return {
    seaKeys, landHexes, candidates,
    region: pocketHexes.length ? { ...region, hexes, finalSize: hexes.length, ...getRegionSizeCategory(hexes.length) } : region
  };
}
