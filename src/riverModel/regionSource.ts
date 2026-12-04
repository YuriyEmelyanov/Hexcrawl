import { key as hexKey, type Hex as AxialHex } from '../modes/kingdoms.ts';
import type { EditableRiver as River, RiverVertexValue as RiverVertex } from '../manualRivers.ts';
import type { RegionHeightLevel } from '../biomeHeight.ts';
import type { RiverFullness } from '../riverFullness.ts';
import type { RandomStreams } from '../worldRandom.ts';
import { createInitialRiverSectors, getHexCornerPoints } from './generation.ts';
import { buildRiverPathViaControlPoints, getRiverSlopeVector, validateRiverPathViaControlPoints, type RiverGraph } from './regionGeometry.ts';

type Region = { id: number; hexes: AxialHex[] };
type RiverSlopeInfo = NonNullable<Parameters<typeof getRiverSlopeVector>[0]>;
type RiverControlPoints = NonNullable<River['controlPoints']>;
type DetailLog = (...args: unknown[]) => void;

export type VertexUsage = {
  vertex: RiverVertex;
  currentRegionCount: number;
  otherRegionCount: number;
  candidateCount: number;
};

export function getNewRiverFullnessForHeight(heightLevel: RegionHeightLevel): RiverFullness {
  if (heightLevel === 1) return 3;
  if (heightLevel === 2) return 2;
  return 1;
}

export function getRiverVertexDistance(a: RiverVertex, b: RiverVertex): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function riverPathTouchesCenterHexVertex(
  path: RiverVertex[],
  centerHex: AxialHex | undefined
): boolean {
  if (!centerHex || path.length === 0) return false;
  const centerVertexKeys = new Set(getHexCornerPoints(centerHex).map((vertex) => vertex.key));
  return path.some((vertex) => centerVertexKeys.has(vertex.key));
}

export function getVertexUsageByKeyForRegion(
  region: Region,
  regions: Region[] = [],
  candidateHexes: AxialHex[] = []
): Map<string, VertexUsage> {
  const map = new Map<string, VertexUsage>();
  if (!region?.hexes?.length) return map;
  const currentRegionHexKeys = new Set(region.hexes.map(hexKey));
  const addHexUsage = (hex: AxialHex, kind: 'current' | 'other' | 'candidate') => {
    for (const vertex of getHexCornerPoints(hex)) {
      const usage = map.get(vertex.key) ?? {
        vertex,
        currentRegionCount: 0,
        otherRegionCount: 0,
        candidateCount: 0
      };
      if (kind === 'current') usage.currentRegionCount += 1;
      if (kind === 'other') usage.otherRegionCount += 1;
      if (kind === 'candidate') usage.candidateCount += 1;
      map.set(vertex.key, usage);
    }
  };
  for (const hex of region.hexes) addHexUsage(hex, 'current');
  for (const otherRegion of regions) {
    if (otherRegion.id === region.id) continue;
    for (const hex of otherRegion.hexes) addHexUsage(hex, 'other');
  }
  for (const candidateHex of candidateHexes) {
    if (currentRegionHexKeys.has(hexKey(candidateHex))) continue;
    addHexUsage(candidateHex, 'candidate');
  }
  return map;
}

export function getRiverFallbackFullness(river: River): RiverFullness {
  return river.sectors?.[0]?.fullness ?? 1;
}

export function getRiverEndpointSectorFullness(river: River, vertexKey: string): RiverFullness {
  const firstVertex = river.vertexPath[0];
  const lastVertex = river.vertexPath[river.vertexPath.length - 1];
  const endpointSectors = (river.sectors ?? []).filter((sector) => (
    (firstVertex?.key === vertexKey && sector.startVertexKey === vertexKey)
    || (lastVertex?.key === vertexKey && sector.endVertexKey === vertexKey)
  ));

  if (endpointSectors.length > 0) {
    return Math.max(...endpointSectors.map((sector) => sector.fullness)) as RiverFullness;
  }

  const touchingBoundarySectors = (river.sectors ?? []).filter((sector) => (
    sector.startVertexKey === vertexKey || sector.endVertexKey === vertexKey
  ));
  if (touchingBoundarySectors.length > 0) {
    return Math.max(...touchingBoundarySectors.map((sector) => sector.fullness)) as RiverFullness;
  }

  return getRiverFullnessAtVertex(river, vertexKey);
}

function getRiverFullnessAtEndpointVertex(rivers: River[], vertexKey: string, excludedRiverId?: number): RiverFullness | null {
  let fullness: RiverFullness | null = null;

  for (const river of rivers) {
    if (excludedRiverId !== undefined && river.id === excludedRiverId) continue;
    const firstVertex = river.vertexPath[0];
    const lastVertex = river.vertexPath[river.vertexPath.length - 1];
    if (firstVertex?.key !== vertexKey && lastVertex?.key !== vertexKey) continue;

    const endpointFullness = getRiverEndpointSectorFullness(river, vertexKey);
    if (fullness === null || endpointFullness > fullness) fullness = endpointFullness;
  }

  return fullness;
}

export function chooseRiverFullnessFromAdjacentSectors(
  vertexPath: RiverVertex[],
  existingRivers: River[],
  fallbackFullness: RiverFullness,
  preferredFullness?: RiverFullness,
  excludedRiverId?: number
): RiverFullness {
  const startVertexKey = vertexPath[0]?.key;
  const endVertexKey = vertexPath[vertexPath.length - 1]?.key;
  const startFullness = startVertexKey ? getRiverFullnessAtEndpointVertex(existingRivers, startVertexKey, excludedRiverId) : null;
  const endFullness = endVertexKey ? getRiverFullnessAtEndpointVertex(existingRivers, endVertexKey, excludedRiverId) : null;

  if (startFullness !== null && endFullness !== null && startFullness !== endFullness) {
    return preferredFullness ?? startFullness;
  }
  return startFullness ?? endFullness ?? preferredFullness ?? fallbackFullness;
}

export function getRiverFullnessAtVertex(river: River, vertexKey: string): RiverFullness {
  let fullness: RiverFullness | null = null;

  for (const sector of river.sectors ?? []) {
    const touchesVertex = sector.startVertexKey === vertexKey
      || sector.endVertexKey === vertexKey
      || sector.vertexPath.some((vertex) => vertex.key === vertexKey);
    if (touchesVertex && (fullness === null || sector.fullness > fullness)) fullness = sector.fullness;
  }

  return fullness ?? getRiverFallbackFullness(river);
}

function chooseRiverSlopeExtremeVertex(
  vertices: RiverVertex[],
  riverSlope: RiverSlopeInfo | undefined,
  flowPosition: 'downstream' | 'upstream',
  fallback: (vertices: RiverVertex[]) => RiverVertex
): RiverVertex {
  if (vertices.length === 0) return fallback(vertices);
  const vector = getRiverSlopeVector(riverSlope);
  if (!vector) return fallback(vertices);

  const scored = vertices.map((vertex) => ({
    vertex,
    score: vertex.x * vector.x + vertex.y * vector.y
  }));
  const targetScore = flowPosition === 'downstream'
    ? Math.max(...scored.map((item) => item.score))
    : Math.min(...scored.map((item) => item.score));
  const epsilon = 0.001;
  const extremeVertices = scored
    .filter((item) => Math.abs(item.score - targetScore) < epsilon)
    .map((item) => item.vertex);
  return fallback(extremeVertices);
}

export function getMountainInteriorSourceVertices(
  region: Region,
  regions: Region[],
  candidateHexes: AxialHex[],
  riverGraph: RiverGraph,
  candidateVertices: RiverVertex[],
  neighborRegionVertices: RiverVertex[]
): RiverVertex[] {
  const vertexUsageByKey = getVertexUsageByKeyForRegion(region, regions, candidateHexes);
  const candidateVertexKeys = new Set(candidateVertices.map((vertex) => vertex.key));
  const neighborRegionVertexKeys = new Set(neighborRegionVertices.map((vertex) => vertex.key));
  const regionVerticesByKey = new Map<string, RiverVertex>();
  for (const hex of region.hexes) {
    for (const vertex of getHexCornerPoints(hex)) regionVerticesByKey.set(vertex.key, vertex);
  }

  return Array.from(regionVerticesByKey.values()).filter((vertex) => {
    if (candidateVertexKeys.has(vertex.key)) return false;
    if (neighborRegionVertexKeys.has(vertex.key)) return false;
    if (!riverGraph.nodes.has(vertex.key)) return false;
    const usage = vertexUsageByKey.get(vertex.key);
    if (!usage || usage.currentRegionCount < 1) return false;
    if (usage.candidateCount > 0) return false;
    if (usage.otherRegionCount > 0) return false;
    return true;
  });
}

type NewRegionRiverInput = {
  region: Region & { centerHex: AxialHex; heightLevel: RegionHeightLevel; riverSlope?: RiverSlopeInfo };
  regions: Region[];
  existingRivers: River[];
  candidates: AxialHex[];
  riverGraph: RiverGraph;
  boundaryVertices: RiverVertex[];
  centerVertices: RiverVertex[];
  candidateVertices: RiverVertex[];
  neighborRegionVertices: RiverVertex[];
  coastalEndpointVertices: RiverVertex[];
  usedRiverEdges: Set<string>;
  existingRiverVertexKeys: Set<string>;
  requireRiverThroughOriginalCenter: boolean;
};

type NewRegionRiverResult =
  | { success: true; rivers: River[] }
  | { success: false; rivers: River[]; reason: 'mountain_source_river_path_not_found' | 'no_valid_random_path' };

function buildNewRiver(
  region: NewRegionRiverInput['region'],
  existingRivers: River[],
  path: RiverVertex[],
  controlPoints: RiverControlPoints
): NewRegionRiverResult {
  const id = Math.max(0, ...existingRivers.map(river => river.id)) + 1;
  const fullness = chooseRiverFullnessFromAdjacentSectors(path, existingRivers, getNewRiverFullnessForHeight(region.heightLevel));
  const river: River = {
    id, regionId: region.id, vertexPath: path,
    sectors: createInitialRiverSectors(id, path, fullness, {}, region.id),
    controlPoints
  };
  return { success: true, rivers: [...existingRivers, river] };
}

function prepareMountainRiver(input: NewRegionRiverInput, detail?: DetailLog): NewRegionRiverResult {
  const {
    region, regions, candidates, existingRivers, riverGraph,
    boundaryVertices, coastalEndpointVertices, candidateVertices, neighborRegionVertices,
    usedRiverEdges, existingRiverVertexKeys, requireRiverThroughOriginalCenter
  } = input;
  const interior = getMountainInteriorSourceVertices(region, regions, candidates, riverGraph, candidateVertices, neighborRegionVertices)
    .filter(vertex => !existingRiverVertexKeys.has(vertex.key));
  const centerKeys = new Set(getHexCornerPoints(region.centerHex).map(vertex => vertex.key));
  const preferred = interior.filter(vertex => !centerKeys.has(vertex.key));
  const coastalKeys = new Set(coastalEndpointVertices.map(vertex => vertex.key));
  const ends = coastalKeys.size ? boundaryVertices.filter(vertex => coastalKeys.has(vertex.key)) : boundaryVertices;

  const shortest = (starts: RiverVertex[]) => {
    let best: { path: RiverVertex[]; controlPoints: RiverControlPoints } | undefined;
    for (const startVertex of starts) {
      for (const endVertex of ends) {
        if (startVertex.key === endVertex.key) continue;
        const controlPoints = { startVertex, endVertex, startMode: 'mountain source', endMode: 'red vertex' } as const;
        const path = buildRiverPathViaControlPoints(controlPoints, riverGraph, usedRiverEdges);
        if (!validateRiverPathViaControlPoints(path, controlPoints, riverGraph, boundaryVertices, [], usedRiverEdges, existingRiverVertexKeys)) continue;
        if (requireRiverThroughOriginalCenter && !riverPathTouchesCenterHexVertex(path, region.centerHex)) continue;
        if (!best || path.length < best.path.length) best = { path, controlPoints };
      }
    }
    return best;
  };

  const preferredPath = shortest(preferred);
  const best = preferredPath ?? shortest(interior);
  detail?.('mountain-source-branch:', {
    regionId: region.id,
    interiorStartVerticesLength: interior.length,
    preferredStartVerticesLength: preferred.length,
    usedFallback: !preferredPath,
    selectedStartVertexKey: best?.controlPoints.startVertex.key ?? null,
    selectedStartIsCenterHexVertex: best ? centerKeys.has(best.controlPoints.startVertex.key) : null
  });

  return best
    ? buildNewRiver(region, existingRivers, best.path, best.controlPoints)
    : { success: false, rivers: existingRivers, reason: 'mountain_source_river_path_not_found' };
}

const RANDOM_PAIR_ATTEMPTS = 50;

export function prepareNewRegionRiver(input: NewRegionRiverInput, rng: RandomStreams, detail?: DetailLog): NewRegionRiverResult {
  const { region, existingRivers, boundaryVertices, centerVertices, riverGraph, usedRiverEdges } = input;
  if (region.heightLevel === 3) return prepareMountainRiver(input, detail);
  if (boundaryVertices.length < 2) return { success: false, rivers: existingRivers, reason: 'no_valid_random_path' };

  const choose = (vertices: RiverVertex[]) => vertices[Math.floor(rng.geography() * vertices.length)];
  for (let attempt = 0; attempt < RANDOM_PAIR_ATTEMPTS; attempt++) {
    const startVertex = chooseRiverSlopeExtremeVertex(boundaryVertices, region.riverSlope, 'upstream', choose);
    const endPool = boundaryVertices.filter(vertex => vertex.key !== startVertex.key);
    if (!endPool.length) continue;
    const endVertex = chooseRiverSlopeExtremeVertex(endPool, region.riverSlope, 'downstream', choose);
    detail?.('River red endpoint selection', {
      mode: 'river_slope', startVertexKey: startVertex.key, endVertexKey: endVertex.key,
      distance: getRiverVertexDistance(startVertex, endVertex), redVertexCount: boundaryVertices.length
    });
    const preferredMiddle = centerVertices.filter(vertex => vertex.key !== startVertex.key && vertex.key !== endVertex.key);
    const middlePool = preferredMiddle.length ? preferredMiddle : centerVertices;
    const controlPoints: RiverControlPoints = middlePool.length
      ? { startVertex, middlePurpleVertex: choose(middlePool), endVertex, startMode: 'red vertex' }
      : { startVertex, endVertex, startMode: 'red vertex' };
    const path = buildRiverPathViaControlPoints(controlPoints, riverGraph, usedRiverEdges);
    if (!validateRiverPathViaControlPoints(path, controlPoints, riverGraph, boundaryVertices, [], usedRiverEdges)) continue;
    return buildNewRiver(region, existingRivers, path, controlPoints);
  }
  return { success: false, rivers: existingRivers, reason: 'no_valid_random_path' };
}

export function getRegionSharedVertices(
  region: Region,
  regions: Region[] = [],
  candidateHexes: AxialHex[] = []
): { candidateVertices: RiverVertex[]; neighborRegionVertices: RiverVertex[] } {
  if (!region?.hexes?.length) return { candidateVertices: [], neighborRegionVertices: [] };
  const vertexUsage = getVertexUsageByKeyForRegion(region, regions, candidateHexes);
  const candidates = new Map<string, RiverVertex>();
  const neighbors = new Map<string, RiverVertex>();
  for (const hex of region.hexes) {
    for (const vertex of getHexCornerPoints(hex)) {
      const usage = vertexUsage.get(vertex.key);
      if (usage?.candidateCount) candidates.set(vertex.key, vertex);
      if (usage?.otherRegionCount) neighbors.set(vertex.key, vertex);
    }
  }
  return { candidateVertices: [...candidates.values()], neighborRegionVertices: [...neighbors.values()] };
}

export function getRiversForRegion(region: Region, rivers: River[]): River[] {
  const regionVertexKeys = new Set<string>();
  for (const hex of region.hexes) {
    for (const vertex of getHexCornerPoints(hex)) regionVertexKeys.add(vertex.key);
  }

  return rivers
    .filter((river) => river.vertexPath.some((vertex) => regionVertexKeys.has(vertex.key)))
    .sort((a, b) => a.id - b.id);
}
