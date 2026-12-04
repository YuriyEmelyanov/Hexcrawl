import type { HexTerrainData } from './regionDocument.ts';
import { fallbackRandomStreams, type RandomStreams } from './worldRandom.ts';

export type AxialHex = {
  q: number;
  r: number;
};

export const START_HEX: AxialHex = { q: 0, r: 0 };

export const NEIGHBOR_DIRECTIONS: readonly AxialHex[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 }
];

export function hexDistance(a: AxialHex, b: AxialHex): number {
  const x1 = a.q;
  const z1 = a.r;
  const y1 = -x1 - z1;
  const x2 = b.q;
  const z2 = b.r;
  const y2 = -x2 - z2;
  return Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2), Math.abs(z1 - z2));
}

export function isSameHex(a: AxialHex, b: AxialHex): boolean {
  return a.q === b.q && a.r === b.r;
}

export function hexKey(hex: AxialHex): string {
  return `${hex.q},${hex.r}`;
}

export function parseHexKey(key: string): AxialHex {
  const [q, r] = key.split(',').map(Number);
  return { q, r };
}

export function getHexNeighbors(hex: AxialHex): AxialHex[] {
  return NEIGHBOR_DIRECTIONS.map((direction) => ({ q: hex.q + direction.q, r: hex.r + direction.r }));
}

export type ClassicRegionAnchorRejection = 'invalid_anchor' | 'occupied_anchor' | 'unavailable_candidate';

export function classicRegionAnchorRejection(
  anchor: AxialHex,
  regions: readonly { hexes: readonly AxialHex[] }[],
  candidates: readonly AxialHex[]
): ClassicRegionAnchorRejection | null {
  if (!Number.isSafeInteger(anchor.q) || !Number.isSafeInteger(anchor.r)) return 'invalid_anchor';
  const matches = (hex: AxialHex) => hex.q === anchor.q && hex.r === anchor.r;
  if (regions.some(region => region.hexes.some(matches))) return 'occupied_anchor';
  if (regions.length === 0) return matches(START_HEX) ? null : 'unavailable_candidate';
  return candidates.some(matches) ? null : 'unavailable_candidate';
}

const TRACT_GROWTH_WEIGHT_EXPONENT = 1.5;

function buildBoundingBox(occupiedHexes: Set<string>, padding = 2): { minQ: number; maxQ: number; minR: number; maxR: number } {
  // Один проход вместо четырёх Math.min/max(...spread) с промежуточными .map().
  // Идентичный результат, без риска переполнения стека на очень больших множествах.
  let minQ = Infinity;
  let maxQ = -Infinity;
  let minR = Infinity;
  let maxR = -Infinity;
  for (const key of occupiedHexes) {
    const { q, r } = parseHexKey(key);
    if (q < minQ) minQ = q;
    if (q > maxQ) maxQ = q;
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
  }
  if (minQ === Infinity) {
    return { minQ: -padding, maxQ: padding, minR: -padding, maxR: padding };
  }
  return {
    minQ: minQ - padding,
    maxQ: maxQ + padding,
    minR: minR - padding,
    maxR: maxR + padding
  };
}

type EmptyAreaScanResult = {
  areaKeys: Set<string>;
  isOpen: boolean;
};

function scanEmptyArea(
  startHex: AxialHex,
  blockedHexes: Set<string>,
  bbox: { minQ: number; maxQ: number; minR: number; maxR: number },
  globalVisited?: Set<string>
): EmptyAreaScanResult {
  const startKey = hexKey(startHex);
  const queue: AxialHex[] = [startHex];
  const areaKeys = new Set<string>([startKey]);
  let isOpen = false;
  if (globalVisited) globalVisited.add(startKey);

  for (let queueIndex = 0; queueIndex < queue.length; queueIndex += 1) {
    const current = queue[queueIndex]!;
    if (current.q < bbox.minQ || current.q > bbox.maxQ || current.r < bbox.minR || current.r > bbox.maxR) {
      isOpen = true;
      continue;
    }
    for (const neighbor of getHexNeighbors(current)) {
      const neighborKey = hexKey(neighbor);
      if (blockedHexes.has(neighborKey)) {
        continue;
      }
      if (areaKeys.has(neighborKey)) continue;
      areaKeys.add(neighborKey);
      if (globalVisited) globalVisited.add(neighborKey);
      queue.push(neighbor);
    }
  }

  return { areaKeys, isOpen };
}

type GrowthCandidate = {
  hex: AxialHex;
  currentRegionNeighborCount: number;
  existingRegionNeighborCount: number;
  totalGrowthWeight: number;
};

export function getGrowthCandidate(
  candidate: AxialHex,
  currentRegionHexes: Set<string>,
  occupiedHexes: Set<string>,
  zeroWeightHexes: Set<string> = new Set(),
  neutralOccupiedNeighborWeightHexes: Set<string> = new Set(),
  growthWeightExponent = 1
): GrowthCandidate | null {
  let currentRegionNeighborCount = 0;
  let existingRegionNeighborCount = 0;

  for (const neighbor of getHexNeighbors(candidate)) {
    const neighborKey = hexKey(neighbor);
    if (currentRegionHexes.has(neighborKey)) {
      currentRegionNeighborCount += 1;
    } else if (occupiedHexes.has(neighborKey) && !neutralOccupiedNeighborWeightHexes.has(neighborKey)) {
      existingRegionNeighborCount += 1;
    }
  }

  if (currentRegionNeighborCount < 1) {
    return null;
  }

  return {
    hex: candidate,
    currentRegionNeighborCount,
    existingRegionNeighborCount,
    totalGrowthWeight: zeroWeightHexes.has(hexKey(candidate))
      ? 0
      : Math.pow(currentRegionNeighborCount + existingRegionNeighborCount, growthWeightExponent)
  };
}

export function weightedPickCandidate(candidates: GrowthCandidate[], rng: RandomStreams = fallbackRandomStreams): GrowthCandidate | null {
  if (candidates.length === 0) {
    return null;
  }

  const totalWeight = candidates.reduce((acc, candidate) => acc + candidate.totalGrowthWeight, 0);
  if (totalWeight <= 0) {
    return null;
  }

  let roll = rng.geography() * totalWeight;
  for (const candidate of candidates) {
    roll -= candidate.totalGrowthWeight;
    if (roll <= 0) {
      return candidate;
    }
  }

  return candidates[candidates.length - 1];
}

export function findFillableEnclosedEmptyAreas(
  currentRegionHexes: Set<string>,
  occupiedHexes: Set<string>,
  precomputedFrontier?: AxialHex[]
): AxialHex[][] {
  const blockedHexes = new Set([...occupiedHexes, ...currentRegionHexes]);
  const bbox = buildBoundingBox(blockedHexes, 2);
  const visitedEmpty = new Set<string>();
  const enclosedAreas: AxialHex[][] = [];
  const frontierCandidates = precomputedFrontier ?? getFrontierCandidateHexes(currentRegionHexes, occupiedHexes);

  for (const start of frontierCandidates) {
    const startKey = hexKey(start);
    if (visitedEmpty.has(startKey) || blockedHexes.has(startKey)) continue;
    const area = scanEmptyArea(start, blockedHexes, bbox, visitedEmpty);
    if (!area.isOpen) enclosedAreas.push(Array.from(area.areaKeys).map(parseHexKey));
  }

  return enclosedAreas;
}


export function getFrontierCandidateHexes(currentRegionHexes: Set<string>, occupiedHexes: Set<string>): AxialHex[] {
  const frontierMap = new Map<string, AxialHex>();
  for (const regionHex of Array.from(currentRegionHexes).map(parseHexKey)) {
    for (const neighbor of getHexNeighbors(regionHex)) {
      const key = hexKey(neighbor);
      if (!currentRegionHexes.has(key) && !occupiedHexes.has(key)) frontierMap.set(key, neighbor);
    }
  }
  return Array.from(frontierMap.values());
}


// Инкрементальное обновление фронтира при добавлении гекса в регион. Множество фронтира =
// «пустые не-занятые гексы, соседние с регионом» — то же, что возвращает getFrontierCandidateHexes.
// Порядок вставки (Map) совпадает с порядком перечисления getFrontierCandidateHexes (гексы региона
// в порядке добавления × соседи в фиксированном порядке, по первому обнаружению), поэтому список
// Array.from(frontier.values()) идентичен по составу И порядку. Это важно: и findFillable, и
// weightedPickCandidate зависят от порядка кандидатов.
function addHexToRegionWithFrontier(
  hex: AxialHex,
  regionKeys: Set<string>,
  occupiedHexes: Set<string>,
  frontier: Map<string, AxialHex>
): void {
  frontier.delete(hexKey(hex));
  regionKeys.add(hexKey(hex));
  for (const neighbor of getHexNeighbors(hex)) {
    const neighborKey = hexKey(neighbor);
    if (!regionKeys.has(neighborKey) && !occupiedHexes.has(neighborKey) && !frontier.has(neighborKey)) {
      frontier.set(neighborKey, neighbor);
    }
  }
}


export function growConnectedRegion(
  anchorHex: AxialHex,
  size: number,
  occupiedHexes: Set<string>,
  zeroWeightHexes: Set<string>,
  neutralOccupiedNeighborWeightHexes: Set<string>, rng: RandomStreams,
  scanEnclosures = findFillableEnclosedEmptyAreas
): AxialHex[] {
  const targetSize = Math.max(1, size);
  const regionKeys = new Set<string>([hexKey(anchorHex)]);
  // Инкрементальный фронтир вместо пересборки getFrontierCandidateHexes(regionKeys) каждый шаг.
  // Считается один раз за итерацию и переиспользуется findFillable-ом и шагом роста.
  const frontier = new Map<string, AxialHex>();
  addHexToRegionWithFrontier(anchorHex, regionKeys, occupiedHexes, frontier);
  while (true) {
    const frontierCandidates = Array.from(frontier.values());
    const enclosedAreas = scanEnclosures(regionKeys, occupiedHexes, frontierCandidates);
    if (enclosedAreas.length > 0) {
      let addedEnclosedHex = false;
      for (const area of enclosedAreas) {
        for (const hex of area) {
          if (zeroWeightHexes.has(hexKey(hex))) continue;
          addHexToRegionWithFrontier(hex, regionKeys, occupiedHexes, frontier);
          addedEnclosedHex = true;
        }
      }
      if (addedEnclosedHex) continue;
    }

    if (regionKeys.size >= targetSize) break;

    const growthCandidates = frontierCandidates
      .map((candidate) => getGrowthCandidate(candidate, regionKeys, occupiedHexes, zeroWeightHexes, neutralOccupiedNeighborWeightHexes))
      .filter((candidate): candidate is GrowthCandidate => candidate !== null);
    const picked = weightedPickCandidate(growthCandidates, rng);
    if (!picked) break;
    addHexToRegionWithFrontier(picked.hex, regionKeys, occupiedHexes, frontier);
  }

  return Array.from(regionKeys).map(parseHexKey);
}

export function growFallbackTract(
  anchorHex: AxialHex, occupiedHexes: Set<string>, targetSize: number,
  rng: RandomStreams, scanEnclosures = findFillableEnclosedEmptyAreas
): AxialHex[] {
  const regionKeys = new Set<string>([hexKey(anchorHex)]);
  const frontier = new Map<string, AxialHex>();
  addHexToRegionWithFrontier(anchorHex, regionKeys, occupiedHexes, frontier);

  while (true) {
    const frontierCandidates = Array.from(frontier.values());
    const enclosedAreas = scanEnclosures(regionKeys, occupiedHexes, frontierCandidates);
    if (enclosedAreas.length > 0) {
      let addedEnclosedHex = false;
      for (const area of enclosedAreas) {
        for (const hex of area) {
          const key = hexKey(hex);
          if (occupiedHexes.has(key) || regionKeys.has(key)) continue;
          addHexToRegionWithFrontier(hex, regionKeys, occupiedHexes, frontier);
          addedEnclosedHex = true;
        }
      }
      if (addedEnclosedHex) continue;
    }

    if (regionKeys.size >= targetSize) break;

    const growthCandidates = frontierCandidates
      .map((candidate) => getGrowthCandidate(
        candidate,
        regionKeys,
        occupiedHexes,
        undefined,
        undefined,
        TRACT_GROWTH_WEIGHT_EXPONENT
      ))
      .filter((candidate): candidate is GrowthCandidate => candidate !== null);
    const picked = weightedPickCandidate(growthCandidates, rng);
    if (!picked) break;
    addHexToRegionWithFrontier(picked.hex, regionKeys, occupiedHexes, frontier);
  }

  return Array.from(regionKeys).map(parseHexKey);
}

// Все ключи гексов-моря из карты terrain-данных.
export function getSeaHexKeys(hexTerrainByKey: Map<string, HexTerrainData>): Set<string> {
  const keys = new Set<string>();
  for (const [key, terrain] of hexTerrainByKey) {
    if (terrain.terrainOverride === 'sea') keys.add(key);
  }
  return keys;
}

export function getCandidateHexes(allRegionHexes: AxialHex[], excludeKeys?: Set<string>): AxialHex[] {
  const occupied = new Set(allRegionHexes.map(hexKey));
  const candidates = new Map<string, AxialHex>();

  for (const hex of allRegionHexes) {
    for (const neighbor of getHexNeighbors(hex)) {
      const key = hexKey(neighbor);
      if (occupied.has(key)) continue;
      // Гексы-море нельзя занять сушей — они не предлагаются как точки роста.
      if (excludeKeys?.has(key)) continue;
      candidates.set(key, neighbor);
    }
  }

  return Array.from(candidates.values());
}
