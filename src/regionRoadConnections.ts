import {
  cloneRoads, normalizeRoadSegmentKey, type HexTerrainData, type Region, type Road, type RoadSegment
} from './regionDocument.ts';
import { getHexNeighbors, hexKey, parseHexKey, type AxialHex } from './regionGrowth.ts';

export function areHexesAdjacent(a: AxialHex, b: AxialHex): boolean {
  return getHexNeighbors(a).some((n) => n.q === b.q && n.r === b.r);
}

export function getRoadSegmentKeys(roads: Road[]): Set<string> {
  const keys = new Set<string>();
  for (const road of roads) for (const s of road.segments) keys.add(normalizeRoadSegmentKey(s.from, s.to));
  return keys;
}

export function getRoadHexKeys(roads: Road[]): Set<string> {
  const keys = new Set<string>();
  for (const road of roads) for (const s of road.segments) { keys.add(hexKey(s.from)); keys.add(hexKey(s.to)); }
  return keys;
}

export function isLakeHex(hex: AxialHex, hexTerrainByKey: Map<string, HexTerrainData>): boolean {
  return hexTerrainByKey.get(hexKey(hex))?.terrainOverride === 'lake';
}

export function isSeaHex(hex: AxialHex, hexTerrainByKey: Map<string, HexTerrainData>): boolean {
  return hexTerrainByKey.get(hexKey(hex))?.terrainOverride === 'sea';
}

export function findRoadPathWithinRegion(options: {
  region: Region; from: AxialHex; targets: AxialHex[]; roads: Road[]; hexTerrainByKey: Map<string, HexTerrainData>;
  allowRoadHexes?: AxialHex[];
}): AxialHex[] | null {
  const { region, from, targets, roads, hexTerrainByKey, allowRoadHexes = [] } = options;
  const regionKeys = new Set(region.hexes.map(hexKey));
  const targetKeys = new Set(targets.filter((t) => !isLakeHex(t, hexTerrainByKey) && !isSeaHex(t, hexTerrainByKey)).map(hexKey));
  const roadSegKeys = getRoadSegmentKeys(roads);
  const roadHexKeys = getRoadHexKeys(roads);
  const startKey = hexKey(from);
  if (isLakeHex(from, hexTerrainByKey) || isSeaHex(from, hexTerrainByKey) || targetKeys.size === 0) return null;
  const allowedRoadHexKeys = new Set([startKey, ...allowRoadHexes.map(hexKey), ...Array.from(targetKeys)]);
  // Parent-pointer BFS: очередь хранит только гексы, а не целые пути. Путь восстанавливается
  // из cameFrom в конце. Порядок обхода и находимый путь идентичны прежней версии на целых
  // путях (visited-once BFS даёт то же дерево), но per-run стоимость падает с O(V^2) до O(V).
  const queue: AxialHex[] = [from];
  const cameFrom = new Map<string, string>();
  const hexByKey = new Map<string, AxialHex>([[startKey, from]]);
  const visited = new Set<string>([startKey]);
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head]!;
    const curKey = hexKey(cur);
    if (curKey !== startKey && targetKeys.has(curKey)) {
      const path: AxialHex[] = [];
      let traceKey: string | undefined = curKey;
      while (traceKey) {
        const traceHex = hexByKey.get(traceKey);
        if (!traceHex) break;
        path.push(traceHex);
        if (traceKey === startKey) break;
        traceKey = cameFrom.get(traceKey);
      }
      return path.reverse();
    }
    for (const n of getHexNeighbors(cur)) {
      const nk = hexKey(n);
      if (visited.has(nk) || !regionKeys.has(nk)) continue;
      if (isLakeHex(n, hexTerrainByKey) || isSeaHex(n, hexTerrainByKey)) continue;
      if (roadSegKeys.has(normalizeRoadSegmentKey(cur, n))) continue;
      const hasRoadHex = roadHexKeys.has(nk);
      const allowedRoadHex = allowedRoadHexKeys.has(nk);
      if (hasRoadHex && !allowedRoadHex) continue;
      visited.add(nk);
      cameFrom.set(nk, curKey);
      hexByKey.set(nk, n);
      queue.push(n);
    }
  }
  return null;
}

export function getSettledMainRoadLimit(region: Region): number {
  const largeRegionLabels = new Set<Region['sizeLabel']>(['Большой регион', 'Край', 'Обширный край']);
  return largeRegionLabels.has(region.sizeLabel) ? 3 : 2;
}

export function canAddRoadPath(options: {
  path: AxialHex[];
  roads: Road[];
  region: Region;
  hexTerrainByKey: Map<string, HexTerrainData>;
  allowedRoadHexes?: AxialHex[];
  allowedDuplicateHexKeys?: Set<string>;
  allowExistingRoadOverlap?: boolean;
}): boolean {
  const { path, roads, region, hexTerrainByKey, allowedRoadHexes = [], allowedDuplicateHexKeys = new Set<string>(), allowExistingRoadOverlap = false } = options;
  if (path.length < 2) return false;
  const regionKeys = new Set(region.hexes.map(hexKey));
  const roadSegKeys = getRoadSegmentKeys(roads);
  const roadHexKeys = getRoadHexKeys(roads);
  const allowedRoadHexKeys = new Set(allowedRoadHexes.map(hexKey));
  const seen = new Set<string>();
  for (let i = 0; i < path.length; i += 1) {
    const cur = path[i];
    const ck = hexKey(cur);
    if (isLakeHex(cur, hexTerrainByKey) || isSeaHex(cur, hexTerrainByKey)) return false;
    if (i > 0 && i < path.length - 1 && !regionKeys.has(ck)) return false;
    if (seen.has(ck) && !allowedDuplicateHexKeys.has(ck)) return false;
    seen.add(ck);
    if (!allowExistingRoadOverlap && roadHexKeys.has(ck) && !allowedRoadHexKeys.has(ck)) return false;
    if (i === 0) continue;
    const prev = path[i - 1];
    const pk = hexKey(prev);
    if (!areHexesAdjacent(prev, cur)) return false;
    if (!allowExistingRoadOverlap && roadSegKeys.has(normalizeRoadSegmentKey(prev, cur))) return false;
    if (i > 1 && !regionKeys.has(pk)) return false;
  }
  return true;
}

export function getRoadBuildCountForSettledRegion(region: Region, roads: Road[]): number {
  return roads.filter((road) => road.regionId === region.id && road.segments.some((segment) => segment.kind === 'road')).length;
}

export function getRoadEndpointHexKeysImpl(roads: Road[], centerHexKeys = new Set<string>()): Set<string> {
  const neighbors = new Map<string, Set<string>>();
  for (const road of roads) for (const segment of road.segments) {
    if (segment.kind !== 'road') continue;
    for (const [from, to] of [[segment.from, segment.to], [segment.to, segment.from]]) {
      const key = hexKey(from);
      if (!neighbors.has(key)) neighbors.set(key, new Set());
      neighbors.get(key)!.add(hexKey(to));
    }
  }
  // Only actual segments connect roads. Adjacent hexes do not close an exit.
  return new Set(Array.from(neighbors).filter(([key, next]) => next.size === 1 && !centerHexKeys.has(key)).map(([key]) => key));
}

// Complete physical connections after route selection. Keep old region interiors fixed.
export function completeRegionRoadConnections(options: {
  region: Region; regions: Region[]; roads: Road[]; hexTerrainByKey: Map<string, HexTerrainData>; nextRoadId: number;
}): { roads: Road[]; nextRoadId: number } {
  const { region, regions, hexTerrainByKey } = options;
  const built = cloneRoads(options.roads);
  let nextRoadId = options.nextRoadId;
  const regionKeys = new Set(region.hexes.map(hexKey));
  const allRegions = [...regions.filter(r => r.id !== region.id), region];
  const occupied = new Set(allRegions.flatMap(r => r.hexes.map(hexKey)));
  const destinations = new Set(allRegions.flatMap(r => [...(r.isTract || r.suppressCentralPoi ? [] : [r.centerHex]), ...r.pointsOfInterest].map(hexKey)));
  const isDry = (hex: AxialHex) => !isLakeHex(hex, hexTerrainByKey) && !isSeaHex(hex, hexTerrainByKey);
  const hasExit = (hex: AxialHex) => getHexNeighbors(hex).some(n => !occupied.has(hexKey(n)) && isDry(n));
  const degree = (key: string) => new Set(built.flatMap(r => r.segments.flatMap(s =>
    hexKey(s.from) === key ? [hexKey(s.to)] : hexKey(s.to) === key ? [hexKey(s.from)] : []))).size;
  const endpoints = [...getRoadEndpointHexKeysImpl(built)].map(parseHexKey);
  for (const endpoint of endpoints) {
    const endpointKey = hexKey(endpoint);
    if (destinations.has(endpointKey) || degree(endpointKey) !== 1) continue;
    const inside = regionKeys.has(endpointKey);
    if (inside && hasExit(endpoint)) continue;
    if (!inside && !getHexNeighbors(endpoint).some(n => regionKeys.has(hexKey(n)))) continue;
    const roadKeys = getRoadHexKeys(built);
    // Prefer connection to an existing route/destination; otherwise keep an exit
    // on the current frontier. No future direction is stored.
    const targetGroups = [
      region.hexes.filter(h => roadKeys.has(hexKey(h)) || destinations.has(hexKey(h))),
      region.hexes.filter(hasExit)
    ];
    for (const targets of targetGroups) {
      const usableTargets = targets.filter(h => hexKey(h) !== endpointKey && isDry(h));
      const path = findRoadPathWithinRegion({ region, from: endpoint, targets: usableTargets, roads: built, hexTerrainByKey });
      if (!path || !canAddRoadPath({ path, roads: built, region, hexTerrainByKey, allowedRoadHexes: [endpoint, path[path.length - 1]] })) continue;
      const segments = path.slice(1).map((to, i): RoadSegment => ({ from: path[i], to, kind: 'road' }));
      built.push({ id: nextRoadId++, regionId: region.id, segments });
      break;
    }
  }
  // Fill a shortfall with real routes between meaningful endpoints. Do not
  // create isolated interior starts or split IDs merely to satisfy the count.
  if (!region.isTract && region.biomeLandType === 'settled') {
    while (getRoadBuildCountForSettledRegion(region, built) < getSettledMainRoadLimit(region)) {
      const roadKeys = getRoadHexKeys(built);
      const targets = region.hexes.filter(h => isDry(h) &&
        (destinations.has(hexKey(h)) || hasExit(h)) && !roadKeys.has(hexKey(h)));
      const starts = region.hexes.filter(h => isDry(h) &&
        (roadKeys.has(hexKey(h)) || destinations.has(hexKey(h))));
      let added = false;
      for (const start of starts) {
        const path = findRoadPathWithinRegion({ region, from: start, targets, roads: built, hexTerrainByKey });
        if (!path || !canAddRoadPath({ path, roads: built, region, hexTerrainByKey, allowedRoadHexes: [start, path[path.length - 1]] })) continue;
        built.push({ id: nextRoadId++, regionId: region.id,
          segments: path.slice(1).map((to, i): RoadSegment => ({ from: path[i], to, kind: 'road' })) });
        added = true;
        break;
      }
      if (!added) break;
    }
  }
  return { roads: built, nextRoadId };
}
