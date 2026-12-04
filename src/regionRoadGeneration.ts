import {
  cloneRoads, getRiverCrossingFullnessByEdge, getSharedHexEdgeVertexKeys, normalizeRoadSegmentKey,
  randomFrom, shuffleArray, type HexTerrainData, type Region, type River, type Road, type RoadKind, type RoadSegment
} from './regionDocument.ts';
import { getHexNeighbors, hexDistance, hexKey, isSameHex, type AxialHex } from './regionGrowth.ts';
import type { createGenerationLogger } from './generationDiagnostics.ts';
import type { RiverFullness } from './riverFullness.ts';
import {
  areHexesAdjacent, canAddRoadPath, completeRegionRoadConnections, findRoadPathWithinRegion,
  getRoadBuildCountForSettledRegion, getRoadHexKeys, getRoadSegmentKeys, getSettledMainRoadLimit,
  isLakeHex, isSeaHex
} from './regionRoadConnections.ts';
import { fallbackRandomStreams, type RandomStreams } from './worldRandom.ts';

type RoadCandidatePath = {
  basePath: AxialHex[];
  extendedPath: AxialHex[];
  targetHex: AxialHex;
  targetIsPoi: boolean;
  crossedRiverCount: number;
  touchedPoiCount: number;
  touchedPoiKeys: Set<string>;
};

type WildRoadCandidate = {
  startRoadId: number;
  targetRoadId?: number;
  path: AxialHex[];
  crossedRiverCount: number;
  targetKind: 'candidate' | 'road';
  targetDistanceFromStartRoadCenter: number;
  startEndpointKey: string;
  targetEndpointKey: string;
};

type WildIncomingRoadPairCandidate = {
  startRoadId: number;
  targetRoadId: number;
  path: AxialHex[];
  crossedRiverCount: number;
};

type WildCandidateRoadCandidate = {
  path: AxialHex[];
  crossedRiverCount: number;
};

export function getRegionCenterHexKeys(regions: Region[]): Set<string> {
  return new Set(regions.filter(region=>!region.suppressCentralPoi).map((region) => hexKey(region.centerHex)));
}

type RoadGenerationLog = Pick<ReturnType<typeof createGenerationLogger>, 'detail' | 'warning'>;
type RoadProfiler = <Args extends unknown[], Result>(name: string, run: (...args: Args) => Result) => (...args: Args) => Result;

// Each caller supplies its own generation diagnostics. Route selection has no editor or browser state.
export function createRegionRoadGenerator(
  generationLog: RoadGenerationLog,
  profile: RoadProfiler = (_name, run) => run
) {
  function getRoadEndpoints(road: Road, segmentKind?: RoadKind): AxialHex[] {
    const deg = new Map<string, { hex: AxialHex; d: number }>();
    for (const s of road.segments) {
      if (segmentKind && s.kind !== segmentKind) continue;
      for (const h of [s.from, s.to]) {
        const k = hexKey(h);
        const prev = deg.get(k) ?? { hex: h, d: 0 };
        prev.d += 1;
        deg.set(k, prev);
      }
    }
    return Array.from(deg.values()).filter((x) => x.d === 1).map((x) => x.hex);
  }
  function countRoadSegmentsTouchingHex(hex: AxialHex, roads: Road[]): number {
    const k = hexKey(hex);
    let count = 0;
    for (const road of roads) for (const s of road.segments) if (hexKey(s.from) === k || hexKey(s.to) === k) count += 1;
    return count;
  }

  function isPointOfInterestHex(hex: AxialHex, region: Region): boolean {
    const key = hexKey(hex);
    return region.pointsOfInterest.some((poi) => hexKey(poi) === key);
  }

  function getUnusedPoiTargets(
    region: Region,
    usedRoadPoiKeys: Set<string>,
    hexTerrainByKey: Map<string, HexTerrainData>
  ): AxialHex[] {
    return region.pointsOfInterest.filter((poi) => {
      const key = hexKey(poi);
      if (usedRoadPoiKeys.has(key)) return false;
      if (isLakeHex(poi, hexTerrainByKey) || isSeaHex(poi, hexTerrainByKey)) return false;
      return true;
    });
  }

  function markPoiOnPathAsUsed(
    path: AxialHex[],
    region: Region,
    usedRoadPoiKeys: Set<string>
  ): void {
    const pathKeys = new Set(path.map(hexKey));
    for (const poi of region.pointsOfInterest) {
      const key = hexKey(poi);
      if (pathKeys.has(key)) usedRoadPoiKeys.add(key);
    }
  }

  function countRoadPathRiverCrossings(path: AxialHex[], rivers: River[], minFullness: RiverFullness = 1): number {
    if (path.length < 2) return 0;
    const riverFullnessByEdge = getRiverCrossingFullnessByEdge(rivers);
    let crossings = 0;
    for (let i = 1; i < path.length; i += 1) {
      const sharedEdge = getSharedHexEdgeVertexKeys(path[i - 1], path[i]);
      if (!sharedEdge) continue;
      const [v1, v2] = sharedEdge;
      const roadEdgeKey = v1 < v2 ? `${v1}|${v2}` : `${v2}|${v1}`;
      const fullness = riverFullnessByEdge.get(roadEdgeKey);
      if (fullness && fullness >= minFullness) crossings += 1;
    }
    return crossings;
  }

  function roadPathCrossesRiver(path: AxialHex[], rivers: River[], minFullness: RiverFullness = 1): boolean {
    return countRoadPathRiverCrossings(path, rivers, minFullness) > 0;
  }


  function getPoiKeysOnRoadPath(path: AxialHex[], region: Region): Set<string> {
    const pathKeys = new Set(path.map(hexKey));
    const centerKey = hexKey(region.centerHex);
    const touchedPoiKeys = new Set<string>();
    for (const poi of region.pointsOfInterest) {
      const key = hexKey(poi);
      if (key === centerKey) continue;
      if (pathKeys.has(key)) touchedPoiKeys.add(key);
    }
    return touchedPoiKeys;
  }

  function chooseBestRoadCandidate(candidates: RoadCandidatePath[], rng: RandomStreams = fallbackRandomStreams): RoadCandidatePath | null {
    if (candidates.length === 0) return null;
    const minCrossings = Math.min(...candidates.map((candidate) => candidate.crossedRiverCount));
    let bestCandidates = candidates.filter((candidate) => candidate.crossedRiverCount === minCrossings);
    const minLength = Math.min(...bestCandidates.map((candidate) => candidate.extendedPath.length));
    bestCandidates = bestCandidates.filter((candidate) => candidate.extendedPath.length === minLength);
    const maxPoiCount = Math.max(...bestCandidates.map((candidate) => candidate.touchedPoiCount));
    bestCandidates = bestCandidates.filter((candidate) => candidate.touchedPoiCount === maxPoiCount);
    return randomFrom(bestCandidates, rng);
  }

  function hexHasRoad(hex: AxialHex, roads: Road[]): boolean {
    const key = hexKey(hex);
    return roads.some((road) => road.segments.some((segment) => hexKey(segment.from) === key || hexKey(segment.to) === key));
  }

  function hexHasRoadOrTrail(hex: AxialHex, roads: Road[]): boolean {
    return hexHasRoad(hex, roads);
  }

  function findTrailPathWithinRegion(options: {
    region: Region;
    fromHex: AxialHex;
    targetHex: AxialHex;
    roads: Road[];
    rivers: River[];
    hexTerrainByKey: Map<string, HexTerrainData>;
  }): AxialHex[] | null {
    const { region, fromHex, targetHex, roads, rivers, hexTerrainByKey } = options;
    const path = findRoadPathWithinRegion({
      region,
      from: fromHex,
      targets: [targetHex],
      roads,
      hexTerrainByKey,
      allowRoadHexes: [fromHex, targetHex]
    });
    if (!path) return null;
    if (roadPathCrossesRiver(path, rivers, 2)) return null;
    return path;
  }

  function addTrailPathWithoutDuplicateSegments(options: {
    path: AxialHex[];
    roads: Road[];
    regionId: number;
    nextRoadId: number;
  }): { roads: Road[]; nextRoadId: number; added: boolean } {
    const { path, roads, regionId, nextRoadId } = options;
    if (path.length < 2) return { roads, nextRoadId, added: false };
    const existingSegmentKeys = getRoadSegmentKeys(roads);
    const segmentsToAdd: RoadSegment[] = [];
    for (let i = 1; i < path.length; i += 1) {
      const from = path[i - 1];
      const to = path[i];
      const segmentKey = normalizeRoadSegmentKey(from, to);
      if (existingSegmentKeys.has(segmentKey)) continue;
      segmentsToAdd.push({ from, to, kind: 'trail' });
      existingSegmentKeys.add(segmentKey);
    }
    if (segmentsToAdd.length === 0) return { roads, nextRoadId, added: false };
    return {
      roads: [...roads, { id: nextRoadId, regionId, segments: segmentsToAdd }],
      nextRoadId: nextRoadId + 1,
      added: true
    };
  }

  function connectRemainingPoiWithTrails(options: {
    region: Region;
    roads: Road[];
    rivers: River[];
    hexTerrainByKey: Map<string, HexTerrainData>;
    nextRoadId: number;
  }): { roads: Road[]; nextRoadId: number } {
    const { region, roads, rivers, hexTerrainByKey, nextRoadId } = options;
    let builtRoads = [...roads];
    let nextRoadIdLocal = nextRoadId;
    const skippedPoiKeys = new Set<string>();
    let loopLimit = region.pointsOfInterest.length + 5;
    const regionRoadHexes = (currentRoads: Road[]) => getRoadHexesInRegion(region, currentRoads);
    while (loopLimit > 0) {
      loopLimit -= 1;
      const disconnectedPoi = region.pointsOfInterest
        .filter((poi) => !hexHasRoadOrTrail(poi, builtRoads))
        .filter((poi) => !isLakeHex(poi, hexTerrainByKey))
        .filter((poi) => !skippedPoiKeys.has(hexKey(poi)));
      if (disconnectedPoi.length === 0) break;
      const roadHexCandidates = regionRoadHexes(builtRoads)
        .filter((hex) => !isLakeHex(hex, hexTerrainByKey));
      const selectedPoi = [...disconnectedPoi].sort((a, b) => {
        const da = roadHexCandidates.length > 0 ? Math.min(...roadHexCandidates.map((roadHex) => hexDistance(a, roadHex))) : Number.MAX_SAFE_INTEGER;
        const db = roadHexCandidates.length > 0 ? Math.min(...roadHexCandidates.map((roadHex) => hexDistance(b, roadHex))) : Number.MAX_SAFE_INTEGER;
        return da - db;
      })[0];
      let connected = false;
      const roadTargets = regionRoadHexes(builtRoads)
        .filter((hex) => !isLakeHex(hex, hexTerrainByKey))
        .filter((hex) => !isSameHex(hex, selectedPoi))
        .sort((a, b) => hexDistance(selectedPoi, a) - hexDistance(selectedPoi, b));
      for (const roadHex of roadTargets) {
        const path = findTrailPathWithinRegion({ region, fromHex: selectedPoi, targetHex: roadHex, roads: builtRoads, rivers, hexTerrainByKey });
        if (!path) continue;
        const addResult = addTrailPathWithoutDuplicateSegments({ path, roads: builtRoads, regionId: region.id, nextRoadId: nextRoadIdLocal });
        if (!addResult.added) continue;
        builtRoads = addResult.roads;
        nextRoadIdLocal = addResult.nextRoadId;
        connected = true;
        break;
      }
      if (!connected) {
        const poiTargets = region.pointsOfInterest
          .filter((poi) => !isSameHex(poi, selectedPoi))
          .filter((poi) => !isLakeHex(poi, hexTerrainByKey))
          .sort((a, b) => hexDistance(selectedPoi, a) - hexDistance(selectedPoi, b));
        for (const targetPoi of poiTargets) {
          const path = findTrailPathWithinRegion({ region, fromHex: selectedPoi, targetHex: targetPoi, roads: builtRoads, rivers, hexTerrainByKey });
          if (!path) continue;
          const addResult = addTrailPathWithoutDuplicateSegments({ path, roads: builtRoads, regionId: region.id, nextRoadId: nextRoadIdLocal });
          if (!addResult.added) continue;
          builtRoads = addResult.roads;
          nextRoadIdLocal = addResult.nextRoadId;
          connected = true;
          break;
        }
      }
      if (!connected) skippedPoiKeys.add(hexKey(selectedPoi));
    }
    generationLog.detail('Settled POI trails result', {
      regionId: region.id,
      totalPoi: region.pointsOfInterest.length,
      connectedPoi: region.pointsOfInterest.filter((poi) => hexHasRoadOrTrail(poi, builtRoads)).length,
      skippedPoi: skippedPoiKeys.size
    });
    return { roads: builtRoads, nextRoadId: nextRoadIdLocal };
  }

  function getRoadedPoiTargets(region: Region, roads: Road[]): AxialHex[] {
    return region.pointsOfInterest.filter((poi) => hexHasRoad(poi, roads));
  }

  function getRegionBorderHexes(region: Region): AxialHex[] {
    const regionKeys = new Set(region.hexes.map(hexKey));
    return region.hexes.filter((hex) => getHexNeighbors(hex).some((neighbor) => !regionKeys.has(hexKey(neighbor))));
  }

  function getCandidateFacingRegionBorderHexes(region: Region, candidateHexes: AxialHex[]): AxialHex[] {
    const candidateKeys = new Set(candidateHexes.map(hexKey));
    if (candidateKeys.size === 0) return [];
    return getRegionBorderHexes(region).filter((hex) => getHexNeighbors(hex).some((neighbor) => candidateKeys.has(hexKey(neighbor))));
  }

  function isAdjacentToRoadHex(hex: AxialHex, roads: Road[]): boolean {
    const roadHexKeys = getRoadHexKeys(roads);
    return getHexNeighbors(hex).some((neighbor) => roadHexKeys.has(hexKey(neighbor)));
  }

  function getRoadHexesInRegion(region: Region, roads: Road[]): AxialHex[] {
    return region.hexes.filter((hex) => hexHasRoad(hex, roads));
  }

  function getNonLakeRoadHexesInRegion(region: Region, roads: Road[], hexTerrainByKey: Map<string, HexTerrainData>): AxialHex[] {
    return getRoadHexesInRegion(region, roads).filter((hex) => !isLakeHex(hex, hexTerrainByKey));
  }

  function getRoadHexKeySet(road: Road, segmentKind?: RoadKind): Set<string> {
    const keys = new Set<string>();
    for (const segment of road.segments) {
      if (segmentKind && segment.kind !== segmentKind) continue;
      keys.add(hexKey(segment.from));
      keys.add(hexKey(segment.to));
    }
    return keys;
  }

  function getUniqueIncomingRoadCount(incoming: IncomingRoadEndpoint[]): number {
    return new Set(incoming.map((endpoint) => endpoint.roadId)).size;
  }

  function pathPassesNearSameRoad(options: {
    path: AxialHex[];
    road: Road;
    allowedTouchHexes: AxialHex[];
    allowedNearHexes?: AxialHex[];
  }): boolean {
    const { path, road, allowedTouchHexes, allowedNearHexes = [] } = options;
    const roadHexKeys = getRoadHexKeySet(road);
    const allowedTouchHexKeys = new Set(allowedTouchHexes.map(hexKey));
    const allowedNearHexKeys = new Set([...allowedTouchHexes, ...allowedNearHexes].map(hexKey));

    for (const pathHex of path) {
      const pathHexKey = hexKey(pathHex);
      if (roadHexKeys.has(pathHexKey) && !allowedTouchHexKeys.has(pathHexKey)) return true;
      if (allowedNearHexKeys.has(pathHexKey)) continue;
      if (getHexNeighbors(pathHex).some((neighbor) => {
        const neighborKey = hexKey(neighbor);
        return roadHexKeys.has(neighborKey) && !allowedTouchHexKeys.has(neighborKey);
      })) return true;
    }

    return false;
  }

  function pathPassesNearItself(path: AxialHex[]): boolean {
    for (let i = 0; i < path.length; i += 1) {
      const currentKey = hexKey(path[i]);
      for (let j = i + 1; j < path.length; j += 1) {
        if (j === i + 1) continue;
        if (hexKey(path[j]) === currentKey) return true;
        if (areHexesAdjacent(path[i], path[j])) return true;
      }
    }

    return false;
  }

  type SupplementalSettledRoadCandidate = RoadCandidatePath & { startHex: AxialHex; anchorDistance: number };

  type SettledCandidateRoadCandidate = RoadCandidatePath & {
    candidateHex: AxialHex;
    entryHex: AxialHex;
    candidateDistanceFromAnchor: number;
  };

  function chooseBestSettledCandidateRoadCandidate(candidates: SettledCandidateRoadCandidate[], rng: RandomStreams = fallbackRandomStreams): SettledCandidateRoadCandidate | null {
    if (candidates.length === 0) return null;
    const maxDistance = Math.max(...candidates.map((candidate) => candidate.candidateDistanceFromAnchor));
    let bestCandidates = candidates.filter((candidate) => candidate.candidateDistanceFromAnchor === maxDistance);

    const minCrossings = Math.min(...bestCandidates.map((candidate) => candidate.crossedRiverCount));
    bestCandidates = bestCandidates.filter((candidate) => candidate.crossedRiverCount === minCrossings);

    const minLength = Math.min(...bestCandidates.map((candidate) => candidate.extendedPath.length));
    bestCandidates = bestCandidates.filter((candidate) => candidate.extendedPath.length === minLength);

    const maxPoiCount = Math.max(...bestCandidates.map((candidate) => candidate.touchedPoiCount));
    bestCandidates = bestCandidates.filter((candidate) => candidate.touchedPoiCount === maxPoiCount);

    return randomFrom(bestCandidates, rng);
  }

  function chooseBestSupplementalSettledRoadCandidate(candidates: SupplementalSettledRoadCandidate[], rng: RandomStreams = fallbackRandomStreams): SupplementalSettledRoadCandidate | null {
    if (candidates.length === 0) return null;
    const maxPoiCount = Math.max(...candidates.map((c) => c.touchedPoiCount));
    let best = candidates.filter((c) => c.touchedPoiCount === maxPoiCount);

    const minRiverCrossings = Math.min(...best.map((c) => c.crossedRiverCount));
    best = best.filter((c) => c.crossedRiverCount === minRiverCrossings);

    const maxAnchorDistance = Math.max(...best.map((c) => c.anchorDistance));
    best = best.filter((c) => c.anchorDistance === maxAnchorDistance);

    const minLength = Math.min(...best.map((c) => c.extendedPath.length));
    best = best.filter((c) => c.extendedPath.length === minLength);

    return randomFrom(best, rng);
  }

  function chooseBestThirdRoadCandidate(candidates: RoadCandidatePath[], rng: RandomStreams = fallbackRandomStreams): RoadCandidatePath | null {
    if (candidates.length === 0) return null;
    const maxPoiCount = Math.max(...candidates.map((c) => c.touchedPoiCount));
    let best = candidates.filter((c) => c.touchedPoiCount === maxPoiCount);

    const minRiverCrossings = Math.min(...best.map((c) => c.crossedRiverCount));
    best = best.filter((c) => c.crossedRiverCount === minRiverCrossings);

    const minLength = Math.min(...best.map((c) => c.extendedPath.length));
    best = best.filter((c) => c.extendedPath.length === minLength);

    return randomFrom(best, rng);
  }

  function findAlternativeRoadPathsWithinRegionImpl(options: {
    region: Region; from: AxialHex; target: AxialHex; roads: Road[]; hexTerrainByKey: Map<string, HexTerrainData>; maxAlternatives: number;
  }, rng: RandomStreams = fallbackRandomStreams): AxialHex[][] {
    const { region, from, target, roads, hexTerrainByKey, maxAlternatives } = options;
    const regionKeys = new Set(region.hexes.map(hexKey));
    const startKey = hexKey(from);
    const targetKey = hexKey(target);
    if (isLakeHex(from, hexTerrainByKey) || isLakeHex(target, hexTerrainByKey) || isSeaHex(from, hexTerrainByKey) || isSeaHex(target, hexTerrainByKey)) return [];
    if ((!regionKeys.has(startKey) && !getHexNeighbors(from).some(h => regionKeys.has(hexKey(h)))) || !regionKeys.has(targetKey) || startKey === targetKey) return [];
    const roadSegKeys = getRoadSegmentKeys(roads);
    const roadHexKeys = getRoadHexKeys(roads);
    const paths: AxialHex[][] = [];
    const pathKeys = new Set<string>();
    const maxAttempts = 12;
    for (let attempt = 0; attempt < maxAttempts && paths.length < maxAlternatives; attempt += 1) {
      // Parent-pointer BFS вместо очереди целых путей. Порядок раскрытия соседей (включая
      // per-attempt reverse/shuffle/sort для разнообразия) сохранён, поэтому найденный путь
      // на каждой попытке идентичен прежней версии; убрано лишь копирование путей O(V) на шаг.
      const queue: AxialHex[] = [from];
      const cameFrom = new Map<string, string>();
      const hexByKey = new Map<string, AxialHex>([[startKey, from]]);
      const visited = new Set<string>([startKey]);
      let found: AxialHex[] | null = null;
      for (let head = 0; head < queue.length && !found; head += 1) {
        const cur = queue[head]!;
        const curKey = hexKey(cur);
        if (curKey !== startKey && curKey === targetKey) {
          const path: AxialHex[] = [];
          let traceKey: string | undefined = curKey;
          while (traceKey) {
            const traceHex = hexByKey.get(traceKey);
            if (!traceHex) break;
            path.push(traceHex);
            if (traceKey === startKey) break;
            traceKey = cameFrom.get(traceKey);
          }
          found = path.reverse();
          break;
        }
        let neighbors = getHexNeighbors(cur).filter((n) => {
          const nk = hexKey(n);
          if (visited.has(nk) || !regionKeys.has(nk)) return false;
          if (isLakeHex(n, hexTerrainByKey)) return false;
          if (roadSegKeys.has(normalizeRoadSegmentKey(cur, n))) return false;
          if (roadHexKeys.has(nk) && nk !== targetKey) return false;
          return true;
        });
        if (attempt % 5 === 1) neighbors = neighbors.reverse();
        else if (attempt % 5 === 2) neighbors = shuffleArray(neighbors, rng);
        else if (attempt % 5 === 3) neighbors = [...neighbors].sort((a, b) => hexDistance(a, target) - hexDistance(b, target));
        else if (attempt % 5 === 4) neighbors = [...neighbors].sort((a, b) => hexDistance(b, target) - hexDistance(a, target));
        for (const n of neighbors) {
          const nk = hexKey(n);
          visited.add(nk);
          cameFrom.set(nk, curKey);
          hexByKey.set(nk, n);
          queue.push(n);
        }
      }
      if (!found) continue;
      const foundKey = found.map(hexKey).join('>');
      if (pathKeys.has(foundKey)) continue;
      pathKeys.add(foundKey);
      paths.push(found);
    }
    return paths;
  }
  const findAlternativeRoadPathsWithinRegion = profile('findAlternativeRoadPathsWithinRegion', findAlternativeRoadPathsWithinRegionImpl);

  function collectAlternativeRoadPathsToTarget(options: {
    region: Region; fromHex: AxialHex; targetHex: AxialHex; targetIsPoi: boolean; roads: Road[]; rivers: River[];
    hexTerrainByKey: Map<string, HexTerrainData>; usedRoadPoiKeys: Set<string>; maxAlternatives: number;
  }, rng: RandomStreams = fallbackRandomStreams): RoadCandidatePath[] {
    const { region, fromHex, targetHex, targetIsPoi, roads, rivers, hexTerrainByKey, usedRoadPoiKeys, maxAlternatives } = options;
    const candidates: RoadCandidatePath[] = [];
    const basePaths = findAlternativeRoadPathsWithinRegion({ region, from: fromHex, target: targetHex, roads, hexTerrainByKey, maxAlternatives }, rng);
    for (const basePath of basePaths) {
      const extendedPath = extendRoadPathInSameDirectionWithinRegion({ path: basePath, region, roads, hexTerrainByKey });
      if (!canAddRoadPath({ path: extendedPath, roads, region, hexTerrainByKey, allowedRoadHexes: [fromHex, targetHex, extendedPath[extendedPath.length - 1]], allowedDuplicateHexKeys: new Set([hexKey(targetHex)]) })) continue;
      const touchedPoiKeys = getPoiKeysOnRoadPath(extendedPath, region);
      const touchedPoiCount = Array.from(touchedPoiKeys).filter((key) => !usedRoadPoiKeys.has(key)).length;
      candidates.push({ basePath, extendedPath, targetHex, targetIsPoi, crossedRiverCount: countRoadPathRiverCrossings(extendedPath, rivers), touchedPoiCount, touchedPoiKeys });
    }
    return candidates;
  }

  function extendRoadPathInSameDirectionWithinRegion(options: {
    path: AxialHex[];
    region: Region;
    roads: Road[];
    hexTerrainByKey: Map<string, HexTerrainData>;
  }): AxialHex[] {
    const { path, region, roads, hexTerrainByKey } = options;
    if (path.length < 2) return path;
    const extended = [...path];
    const regionKeys = new Set(region.hexes.map(hexKey));
    const roadSegKeys = getRoadSegmentKeys(roads);
    const roadHexKeys = getRoadHexKeys(roads);
    let prev = extended[extended.length - 2];
    let current = extended[extended.length - 1];
    const direction = { q: current.q - prev.q, r: current.r - prev.r };
    while (true) {
      const next = { q: current.q + direction.q, r: current.r + direction.r };
      const nextKey = hexKey(next);
      if (!regionKeys.has(nextKey)) break;
      if (isLakeHex(next, hexTerrainByKey)) break;
      if (roadSegKeys.has(normalizeRoadSegmentKey(current, next))) break;
      if (roadHexKeys.has(nextKey)) break;
      extended.push(next);
      prev = current;
      current = next;
    }
    return extended;
  }

  function getAvailableRoadFallbackHexes(options: {
    region: Region;
    fromHex: AxialHex;
    roads: Road[];
    hexTerrainByKey: Map<string, HexTerrainData>;
    usedRoadPoiKeys: Set<string>;
    excludeHexKeys?: Set<string>;
  }): AxialHex[] {
    const { region, fromHex, roads, hexTerrainByKey, usedRoadPoiKeys, excludeHexKeys = new Set<string>() } = options;
    void usedRoadPoiKeys;
    const roadHexKeys = getRoadHexKeys(roads);
    return region.hexes
      .filter((hex) => {
        const key = hexKey(hex);
        if (excludeHexKeys.has(key)) return false;
        if (isLakeHex(hex, hexTerrainByKey)) return false;
        if (roadHexKeys.has(key)) return false;
        return true;
      })
      .sort((a, b) => hexDistance(b, fromHex) - hexDistance(a, fromHex));
  }

  type IncomingRoadEndpoint = { roadId: number; endpointHex: AxialHex; touchKind: 'endpoint' | 'body' };
  type SettledIncomingRoadCandidate = RoadCandidatePath & { incoming: IncomingRoadEndpoint };

  function buildPathFromIncomingRoadEndpoint(endpointHex: AxialHex, innerPath: AxialHex[]): AxialHex[] {
    if (innerPath.length > 0 && isSameHex(endpointHex, innerPath[0])) return innerPath;
    return [endpointHex, ...innerPath];
  }

  function appendIncomingRoadEndpointToPath(path: AxialHex[], endpointHex: AxialHex): AxialHex[] {
    if (path.length > 0 && isSameHex(path[path.length - 1], endpointHex)) return path;
    return [...path, endpointHex];
  }

  function findIncomingRoadEndpointsForRegion(
    region: Region,
    roads: Road[],
    hexTerrainByKey?: Map<string, HexTerrainData>,
    includeRoadBodyEntries = false,
    blockedRoadTouchHexKeys = new Set<string>()
  ): IncomingRoadEndpoint[] {
    const regionKeys = new Set(region.hexes.map(hexKey));
    const result = new Map<string, IncomingRoadEndpoint>();
    const addIncoming = (roadId: number, endpointHex: AxialHex, touchKind: IncomingRoadEndpoint['touchKind']) => {
      const key = hexKey(endpointHex);
      if (blockedRoadTouchHexKeys.has(key)) return;
      if (hexTerrainByKey && (isLakeHex(endpointHex, hexTerrainByKey) || isSeaHex(endpointHex, hexTerrainByKey))) return;
      if (!regionKeys.has(key) && !getHexNeighbors(endpointHex).some(h => regionKeys.has(hexKey(h)))) return;
      const id = `${roadId}:${key}`;
      if (!result.has(id)) result.set(id, { roadId, endpointHex, touchKind });
    };
    for (const road of roads) {
      for (const endpoint of getRoadEndpoints(road, 'road')) addIncoming(road.id, endpoint, 'endpoint');
      if (includeRoadBodyEntries) for (const segment of road.segments) {
        if (segment.kind !== 'road') continue;
        addIncoming(road.id, segment.from, 'body');
        addIncoming(road.id, segment.to, 'body');
      }
    }
    return [...result.values()];
  }


  function chooseBestSettledIncomingRoadCandidate(candidates: SettledIncomingRoadCandidate[], rng: RandomStreams = fallbackRandomStreams): SettledIncomingRoadCandidate | null {
    if (candidates.length === 0) return null;
    const endpointCandidates = candidates.filter((candidate) => candidate.incoming.touchKind === 'endpoint');
    const priorityCandidates = endpointCandidates.length > 0 ? endpointCandidates : candidates;
    const maxPoiCount = Math.max(...priorityCandidates.map((candidate) => candidate.touchedPoiCount));
    let bestCandidates = priorityCandidates.filter((candidate) => candidate.touchedPoiCount === maxPoiCount);
    const minCrossings = Math.min(...bestCandidates.map((candidate) => candidate.crossedRiverCount));
    bestCandidates = bestCandidates.filter((candidate) => candidate.crossedRiverCount === minCrossings);
    const minLength = Math.min(...bestCandidates.map((candidate) => candidate.extendedPath.length));
    bestCandidates = bestCandidates.filter((candidate) => candidate.extendedPath.length === minLength);
    return randomFrom(bestCandidates, rng);
  }

  function collectSettledIncomingRoadPathsToTarget(options: {
    region: Region;
    incoming: IncomingRoadEndpoint;
    targetHexes: AxialHex[];
    roads: Road[];
    rivers: River[];
    hexTerrainByKey: Map<string, HexTerrainData>;
    usedRoadPoiKeys: Set<string>;
    maxAlternatives: number;
  }, rng: RandomStreams = fallbackRandomStreams): SettledIncomingRoadCandidate[] {
    const { region, incoming, targetHexes, roads, rivers, hexTerrainByKey, usedRoadPoiKeys, maxAlternatives } = options;
    const candidates: SettledIncomingRoadCandidate[] = [];
    const targetKeys = new Set(targetHexes.map(hexKey));
    const uniqueTargets = targetHexes.filter((targetHex, index, allTargets) => allTargets.findIndex((other) => hexKey(other) === hexKey(targetHex)) === index);

    for (const targetHex of uniqueTargets) {
      const basePaths = isSameHex(incoming.endpointHex, targetHex) ? [[targetHex]] : findAlternativeRoadPathsWithinRegion({
        region,
        from: incoming.endpointHex,
        target: targetHex,
        roads,
        hexTerrainByKey,
        maxAlternatives
      }, rng);

      for (const basePath of basePaths) {
        const extendedPath = buildPathFromIncomingRoadEndpoint(incoming.endpointHex, basePath);
        const allowedRoadHexes = [incoming.endpointHex, targetHex];
        if (!canAddRoadPath({ path: extendedPath, roads, region, hexTerrainByKey, allowedRoadHexes })) continue;
        const touchedPoiKeys = getPoiKeysOnRoadPath(extendedPath, region);
        const touchedPoiCount = Array.from(touchedPoiKeys).filter((key) => !usedRoadPoiKeys.has(key)).length;
        candidates.push({
          incoming,
          basePath,
          extendedPath,
          targetHex,
          targetIsPoi: targetKeys.has(hexKey(targetHex)) && isPointOfInterestHex(targetHex, region),
          crossedRiverCount: countRoadPathRiverCrossings(extendedPath, rivers),
          touchedPoiCount,
          touchedPoiKeys
        });
      }
    }

    return candidates;
  }

  function findWildIncomingRoadEndpointsForRegion(region: Region, roads: Road[]): IncomingRoadEndpoint[] {
    const regionKeys = new Set(region.hexes.map(hexKey));
    const result: IncomingRoadEndpoint[] = [];
    for (const road of roads) {
      for (const endpoint of getRoadEndpoints(road, 'road')) {
        const endpointKey = hexKey(endpoint);
        const touchesRegion = regionKeys.has(endpointKey) || getHexNeighbors(endpoint).some((neighbor) => regionKeys.has(hexKey(neighbor)));
        if (!touchesRegion) continue;
        result.push({ roadId: road.id, endpointHex: endpoint, touchKind: 'endpoint' });
      }
    }
    return result;
  }

  // Бинарная мин-куча (приоритетная очередь). Заменяет паттерн "sort() на каждой
  // итерации while": извлечение минимума за O(log n) вместо O(n log n).
  // less(a, b) === true означает "a имеет более высокий приоритет (идёт раньше)".
  class MinHeap<T> {
    private items: T[] = [];
    private readonly less: (a: T, b: T) => boolean;

    constructor(less: (a: T, b: T) => boolean) {
      this.less = less;
    }
    get size(): number { return this.items.length; }
    push(item: T): void {
      const items = this.items;
      items.push(item);
      let i = items.length - 1;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (!this.less(items[i], items[parent])) break;
        const tmp = items[i]; items[i] = items[parent]; items[parent] = tmp;
        i = parent;
      }
    }
    pop(): T | undefined {
      const items = this.items;
      if (items.length === 0) return undefined;
      const top = items[0];
      const last = items.pop()!;
      if (items.length > 0) {
        items[0] = last;
        let i = 0;
        const n = items.length;
        for (;;) {
          const left = 2 * i + 1;
          const right = 2 * i + 2;
          let smallest = i;
          if (left < n && this.less(items[left], items[smallest])) smallest = left;
          if (right < n && this.less(items[right], items[smallest])) smallest = right;
          if (smallest === i) break;
          const tmp = items[i]; items[i] = items[smallest]; items[smallest] = tmp;
          i = smallest;
        }
      }
      return top;
    }
  }

  function findLowestRiverCrossingPathWithinWildRegionImpl(options: {
    region: Region;
    from: AxialHex;
    target: AxialHex;
    rivers: River[];
    hexTerrainByKey: Map<string, HexTerrainData>;
    freeFirstRiverCrossing?: boolean;
  }): AxialHex[] | null {
    const { region, from, target, rivers, hexTerrainByKey, freeFirstRiverCrossing = false } = options;
    const regionKeys = new Set(region.hexes.map(hexKey));
    const centerKey = hexKey(region.centerHex);
    const startKey = hexKey(from);
    const targetKey = hexKey(target);
    if (startKey === targetKey) return null;
    if (startKey === centerKey || targetKey === centerKey) return null;
    if (isLakeHex(from, hexTerrainByKey) || isLakeHex(target, hexTerrainByKey) || isSeaHex(from, hexTerrainByKey) || isSeaHex(target, hexTerrainByKey)) return null;

    const canTouchRegion = (hex: AxialHex) => regionKeys.has(hexKey(hex)) || getHexNeighbors(hex).some((neighbor) => regionKeys.has(hexKey(neighbor)));
    if (!canTouchRegion(from) || !canTouchRegion(target)) return null;

    const riverFullnessByEdge = getRiverCrossingFullnessByEdge(rivers);
    // seq — порядковый номер вставки. Как финальный ключ сравнения он воспроизводит
    // FIFO-порядок стабильной сортировки при полном равенстве (cost, riverCrossings,
    // path.length), поэтому куча извлекает элементы в том же порядке, что старый
    // sort()+shift() → возвращается тот же путь → карта не меняется.
    let seq = 0;
    const queue = new MinHeap<{ path: AxialHex[]; cost: number; riverCrossings: number; seq: number }>(
      (a, b) =>
        a.cost !== b.cost
          ? a.cost < b.cost
          : a.riverCrossings !== b.riverCrossings
            ? a.riverCrossings < b.riverCrossings
            : a.path.length !== b.path.length
              ? a.path.length < b.path.length
              : a.seq < b.seq
    );
    queue.push({ path: [from], cost: 0, riverCrossings: 0, seq: seq++ });
    const bestCostByState = new Map<string, number>([[`${startKey}|0`, 0]]);

    while (queue.size > 0) {
      const current = queue.pop()!;
      const cur = current.path[current.path.length - 1];
      const curKey = hexKey(cur);
      if (curKey === targetKey) return current.path;
      const currentStateKey = `${curKey}|${freeFirstRiverCrossing && current.riverCrossings === 0 ? 0 : 1}`;
      if ((bestCostByState.get(currentStateKey) ?? Number.POSITIVE_INFINITY) < current.cost) continue;

      for (const neighbor of getHexNeighbors(cur)) {
        const neighborKey = hexKey(neighbor);
        const neighborIsTarget = neighborKey === targetKey;
        const neighborIsInsideRegion = regionKeys.has(neighborKey);
        if (!neighborIsTarget && !neighborIsInsideRegion) continue;
        if (!regionKeys.has(curKey) && !neighborIsInsideRegion) continue;
        if (neighborIsInsideRegion && neighborKey === centerKey) continue;
        if (current.path.some((hex) => hexKey(hex) === neighborKey)) continue;
        if (isLakeHex(neighbor, hexTerrainByKey) || isSeaHex(neighbor, hexTerrainByKey)) continue;

        const sharedEdge = getSharedHexEdgeVertexKeys(cur, neighbor);
        const riverEdgeKey = sharedEdge ? (sharedEdge[0] < sharedEdge[1] ? `${sharedEdge[0]}|${sharedEdge[1]}` : `${sharedEdge[1]}|${sharedEdge[0]}`) : undefined;
        const riverFullness = riverEdgeKey ? riverFullnessByEdge.get(riverEdgeKey) : undefined;
        const nextRiverCrossings = current.riverCrossings + (riverFullness ? 1 : 0);
        const riverPenalty = riverFullness && !(freeFirstRiverCrossing && current.riverCrossings === 0) ? 100 + riverFullness * 10 : 0;
        const nextCost = current.cost + 1 + riverPenalty;
        const nextStateKey = `${neighborKey}|${freeFirstRiverCrossing && nextRiverCrossings === 0 ? 0 : 1}`;
        const previousBestCost = bestCostByState.get(nextStateKey);
        if (previousBestCost !== undefined && previousBestCost <= nextCost) continue;
        bestCostByState.set(nextStateKey, nextCost);
        queue.push({ path: [...current.path, neighbor], cost: nextCost, riverCrossings: nextRiverCrossings, seq: seq++ });
      }
    }

    return null;
  }
  const findLowestRiverCrossingPathWithinWildRegion = profile('findLowestRiverCrossingPathWithinWildRegion', findLowestRiverCrossingPathWithinWildRegionImpl);


  function getRoadRegionCenterHexes(road: Road, regions: Region[]): AxialHex[] {
    const roadHexKeys = getRoadHexKeySet(road);
    const roadCenterHexes = regions
      .filter((region) => roadHexKeys.has(hexKey(region.centerHex)))
      .map((region) => region.centerHex);
    if (roadCenterHexes.length > 0) return roadCenterHexes;

    const sourceRegion = regions.find((region) => region.id === road.regionId);
    return sourceRegion ? [sourceRegion.centerHex] : [];
  }

  function getRoadRegionCenterKeys(road: Road, regions: Region[]): Set<string> {
    const centerHexes = getRoadRegionCenterHexes(road, regions);
    if (centerHexes.length > 0) return new Set(centerHexes.map(hexKey));
    return new Set([`road-${road.id}`]);
  }

  function roadTouchesKnownRegionCenter(road: Road, regions: Region[]): boolean {
    const roadHexKeys = getRoadHexKeySet(road);
    return regions.some((region) => roadHexKeys.has(hexKey(region.centerHex)));
  }

  function roadsShareRegionCenter(a: Road, b: Road, regions: Region[]): boolean {
    const aCenterKeys = getRoadRegionCenterKeys(a, regions);
    const bCenterKeys = getRoadRegionCenterKeys(b, regions);
    for (const key of aCenterKeys) if (bCenterKeys.has(key)) return true;
    return false;
  }

  function shouldSkipWildIncomingRoadPairForSharedCenter(a: Road, b: Road, regions: Region[]): boolean {
    if (!roadsShareRegionCenter(a, b, regions)) return false;
    return roadTouchesKnownRegionCenter(a, regions) && roadTouchesKnownRegionCenter(b, regions);
  }

  function findAlternativeWildRoadPairPathsImpl(options: {
    region: Region;
    from: AxialHex;
    target: AxialHex;
    roads: Road[];
    hexTerrainByKey: Map<string, HexTerrainData>;
    maxAlternatives: number;
  }, rng: RandomStreams = fallbackRandomStreams): AxialHex[][] {
    const { region, from, target, roads, hexTerrainByKey, maxAlternatives } = options;
    const regionKeys = new Set(region.hexes.map(hexKey));
    const centerKey = hexKey(region.centerHex);
    const startKey = hexKey(from);
    const targetKey = hexKey(target);
    if (![from, target].every(h => regionKeys.has(hexKey(h)) || getHexNeighbors(h).some(n => regionKeys.has(hexKey(n))))) return [];
    if (startKey === centerKey || targetKey === centerKey) return [];
    if (startKey === targetKey) return [];
    if (isLakeHex(from, hexTerrainByKey) || isLakeHex(target, hexTerrainByKey) || isSeaHex(from, hexTerrainByKey) || isSeaHex(target, hexTerrainByKey)) return [];

    const roadSegKeys = getRoadSegmentKeys(roads);
    const paths: AxialHex[][] = [];
    const pathKeys = new Set<string>();
    const maxAttempts = 25;

    for (let attempt = 0; attempt < maxAttempts && paths.length < maxAlternatives; attempt += 1) {
      const queue: AxialHex[][] = [[from]];
      const bestDepthByHex = new Map<string, number>([[startKey, 1]]);
      let found: AxialHex[] | null = null;

      for (let queueIndex = 0; queueIndex < queue.length && !found; queueIndex += 1) {
        const path = queue[queueIndex]!;
        const current = path[path.length - 1];
        const currentKey = hexKey(current);
        if (path.length > 1 && currentKey === targetKey) {
          found = path;
          break;
        }

        let neighbors = getHexNeighbors(current).filter((neighbor) => {
          const neighborKey = hexKey(neighbor);
          if (!regionKeys.has(neighborKey) && neighborKey !== targetKey) return false;
          if (path.length === 1 && !regionKeys.has(currentKey) && !regionKeys.has(neighborKey)) return false;
          if (neighborKey === centerKey) return false;
          if (path.some((hex) => hexKey(hex) === neighborKey)) return false;
          if (isLakeHex(neighbor, hexTerrainByKey) || isSeaHex(neighbor, hexTerrainByKey)) return false;
          if (roadSegKeys.has(normalizeRoadSegmentKey(current, neighbor))) return false;
          return true;
        });

        if (attempt % 5 === 1) neighbors = neighbors.reverse();
        else if (attempt % 5 === 2) neighbors = shuffleArray(neighbors, rng);
        else if (attempt % 5 === 3) neighbors = [...neighbors].sort((a, b) => hexDistance(a, target) - hexDistance(b, target));
        else if (attempt % 5 === 4) neighbors = [...neighbors].sort((a, b) => hexDistance(b, target) - hexDistance(a, target));

        for (const neighbor of neighbors) {
          const neighborKey = hexKey(neighbor);
          const nextDepth = path.length + 1;
          const bestDepth = bestDepthByHex.get(neighborKey);
          if (bestDepth !== undefined && bestDepth < nextDepth - 2) continue;
          bestDepthByHex.set(neighborKey, Math.min(bestDepth ?? nextDepth, nextDepth));
          queue.push([...path, neighbor]);
        }
      }

      if (!found) continue;
      const foundKey = found.map(hexKey).join('>');
      if (pathKeys.has(foundKey)) continue;
      pathKeys.add(foundKey);
      paths.push(found);
    }

    return paths;
  }
  const findAlternativeWildRoadPairPaths = profile('findAlternativeWildRoadPairPaths', findAlternativeWildRoadPairPathsImpl);

  function canAddWildIncomingRoadPairPath(options: {
    path: AxialHex[];
    roads: Road[];
    region: Region;
    hexTerrainByKey: Map<string, HexTerrainData>;
  }): boolean {
    const { path, roads, region, hexTerrainByKey } = options;
    if (path.length < 2) return false;
    const regionKeys = new Set(region.hexes.map(hexKey));
    const centerKey = hexKey(region.centerHex);
    const roadSegKeys = getRoadSegmentKeys(roads);
    const seen = new Set<string>();

    for (let i = 0; i < path.length; i += 1) {
      const current = path[i];
      const currentKey = hexKey(current);
      if (isLakeHex(current, hexTerrainByKey) || isSeaHex(current, hexTerrainByKey)) return false;
      if (currentKey === centerKey) return false;
      if (seen.has(currentKey)) return false;
      seen.add(currentKey);
      if (i > 0 && i < path.length - 1 && !regionKeys.has(currentKey)) return false;
      if (i === 0) continue;
      const previous = path[i - 1];
      if (!areHexesAdjacent(previous, current)) return false;
      if (roadSegKeys.has(normalizeRoadSegmentKey(previous, current))) return false;
      if (i > 1 && !regionKeys.has(hexKey(previous))) return false;
    }

    return true;
  }

  function getWildIncomingRoadPairCandidates(options: {
    region: Region;
    regions: Region[];
    roads: Road[];
    rivers: River[];
    hexTerrainByKey: Map<string, HexTerrainData>;
  }, rng: RandomStreams = fallbackRandomStreams): WildIncomingRoadPairCandidate[] {
    const { region, regions, roads, rivers, hexTerrainByKey } = options;
    const incoming = findIncomingRoadEndpointsForRegion(region, roads, hexTerrainByKey, false, getRegionCenterHexKeys(regions))
      .filter((incomingEndpoint) => !isSameHex(incomingEndpoint.endpointHex, region.centerHex) && !isLakeHex(incomingEndpoint.endpointHex, hexTerrainByKey));
    if (incoming.length < 2) return [];

    const candidates: WildIncomingRoadPairCandidate[] = [];
    for (let i = 0; i < incoming.length - 1; i += 1) {
      for (let j = i + 1; j < incoming.length; j += 1) {
        const start = incoming[i];
        const target = incoming[j];
        if (start.roadId === target.roadId) continue;
        const startRoad = roads.find((road) => road.id === start.roadId);
        const targetRoad = roads.find((road) => road.id === target.roadId);
        if (!startRoad || !targetRoad) continue;
        if (shouldSkipWildIncomingRoadPairForSharedCenter(startRoad, targetRoad, regions)) continue;

        const innerPaths = findAlternativeWildRoadPairPaths({
          region,
          from: start.endpointHex,
          target: target.endpointHex,
          roads,
          hexTerrainByKey,
          maxAlternatives: 5
        }, rng);

        for (const innerPath of innerPaths) {
          const fullPath = appendIncomingRoadEndpointToPath(buildPathFromIncomingRoadEndpoint(start.endpointHex, innerPath), target.endpointHex);
          if (!canAddWildIncomingRoadPairPath({ path: fullPath, roads, region, hexTerrainByKey })) continue;
          candidates.push({
            startRoadId: start.roadId,
            targetRoadId: target.roadId,
            path: fullPath,
            crossedRiverCount: countRoadPathRiverCrossings(innerPath, rivers)
          });
        }
      }
    }

    return candidates;
  }

  function chooseBestWildIncomingRoadPairCandidate(candidates: WildIncomingRoadPairCandidate[], rng: RandomStreams = fallbackRandomStreams): WildIncomingRoadPairCandidate | null {
    if (candidates.length === 0) return null;
    const minRiverCrossings = Math.min(...candidates.map((candidate) => candidate.crossedRiverCount));
    let best = candidates.filter((candidate) => candidate.crossedRiverCount === minRiverCrossings);
    const minLength = Math.min(...best.map((candidate) => candidate.path.length));
    best = best.filter((candidate) => candidate.path.length === minLength);
    return randomFrom(best, rng);
  }

  function addWildIncomingRoadPairCandidate(options: {
    candidate: WildIncomingRoadPairCandidate;
    roads: Road[];
    region: Region;
    hexTerrainByKey: Map<string, HexTerrainData>;
  }): boolean {
    const { candidate, roads, region, hexTerrainByKey } = options;
    if (!canAddWildIncomingRoadPairPath({ path: candidate.path, roads, region, hexTerrainByKey })) return false;
    const startRoad = roads.find((road) => road.id === candidate.startRoadId);
    if (!startRoad) return false;

    for (let i = 1; i < candidate.path.length; i += 1) {
      startRoad.segments.push({ from: candidate.path[i - 1], to: candidate.path[i], kind: 'road' });
    }

    const targetRoadIndex = roads.findIndex((road) => road.id === candidate.targetRoadId);
    if (targetRoadIndex >= 0 && roads[targetRoadIndex].id !== startRoad.id) {
      startRoad.segments.push(...roads[targetRoadIndex].segments);
      roads.splice(targetRoadIndex, 1);
    }

    return true;
  }

  function getSameCenterWildRoadTargets(options: {
    region: Region;
    regions: Region[];
    roads: Road[];
    startRoad: Road;
    startEndpointHex: AxialHex;
    hexTerrainByKey: Map<string, HexTerrainData>;
  }): Array<{ kind: 'road'; entryHex: AxialHex; outsideHex: AxialHex; roadId: number }> {
    const { region, regions, roads, startRoad, startEndpointHex, hexTerrainByKey } = options;
    const regionKeys = new Set(region.hexes.map(hexKey));
    const startCenterKeys = getRoadRegionCenterKeys(startRoad, regions);
    const targets = new Map<string, { kind: 'road'; entryHex: AxialHex; outsideHex: AxialHex; roadId: number }>();

    for (const road of roads) {
      if (road.id === startRoad.id) continue;

      const roadCenterKeys = getRoadRegionCenterKeys(road, regions);
      const sharesCenter = Array.from(startCenterKeys).some((centerKey) => roadCenterKeys.has(centerKey));
      if (!sharesCenter) continue;

      for (const segment of road.segments) {
        for (const hex of [segment.from, segment.to]) {
          const key = hexKey(hex);
          if (!regionKeys.has(key)) continue;
          if (isSameHex(hex, startEndpointHex)) continue;
          if (isSameHex(hex, region.centerHex)) continue;
          if (isLakeHex(hex, hexTerrainByKey) || isSeaHex(hex, hexTerrainByKey)) continue;
          targets.set(`${road.id}:${key}`, { kind: 'road', entryHex: hex, outsideHex: hex, roadId: road.id });
        }
      }
    }

    return Array.from(targets.values()).sort((a, b) => hexDistance(a.entryHex, startEndpointHex) - hexDistance(b.entryHex, startEndpointHex));
  }

  function getWildRoadCandidates(options: {
    region: Region;
    regions: Region[];
    roads: Road[];
    rivers: River[];
    hexTerrainByKey: Map<string, HexTerrainData>;
    candidateHexes: AxialHex[];
    usedEndpointKeys?: Set<string>;
  }): WildRoadCandidate[] {
    const { region, regions, roads, rivers, hexTerrainByKey, candidateHexes, usedEndpointKeys = new Set<string>() } = options;
    const incoming = findIncomingRoadEndpointsForRegion(region, roads, hexTerrainByKey, false, getRegionCenterHexKeys(regions))
      .filter((incomingEndpoint) => !usedEndpointKeys.has(hexKey(incomingEndpoint.endpointHex)))
      .filter((incomingEndpoint) => !isSameHex(incomingEndpoint.endpointHex, region.centerHex) && !isLakeHex(incomingEndpoint.endpointHex, hexTerrainByKey));
    if (incoming.length === 0) return [];

    const candidateKeys = new Set(candidateHexes.map(hexKey));
    const candidateTargets = getRegionBorderHexes(region)
      .flatMap((borderHex) => getHexNeighbors(borderHex)
        .filter((neighbor) => candidateKeys.has(hexKey(neighbor)))
        .map((candidateHex) => ({ entryHex: borderHex, outsideHex: candidateHex })))
      .filter((target, index, allTargets) => allTargets.findIndex((other) => hexKey(other.entryHex) === hexKey(target.entryHex) && hexKey(other.outsideHex) === hexKey(target.outsideHex)) === index)
      .filter((target) => !isLakeHex(target.entryHex, hexTerrainByKey));

    const result: WildRoadCandidate[] = [];
    for (const start of incoming) {
      const startRoad = roads.find((road) => road.id === start.roadId);
      if (!startRoad) continue;
      const sameCenterRoadTargets = getSameCenterWildRoadTargets({
        region,
        regions,
        roads,
        startRoad,
        startEndpointHex: start.endpointHex,
        hexTerrainByKey
      });
      const startRoadCenterHexes = getRoadRegionCenterHexes(startRoad, regions);
      const targets: Array<{ kind: 'candidate' | 'road'; entryHex: AxialHex; outsideHex: AxialHex; roadId?: number }> = [];
      const differentCenterIncomingTargets = incoming.filter((target) => {
        if (target.roadId === start.roadId) return false;
        if (isSameHex(target.endpointHex, start.endpointHex)) return false;
        const targetRoad = roads.find((road) => road.id === target.roadId);
        return !!targetRoad && !roadsShareRegionCenter(startRoad, targetRoad, regions);
      });

      if (sameCenterRoadTargets.length > 0) {
        targets.push(...sameCenterRoadTargets);
      } else if (differentCenterIncomingTargets.length > 0) {
        for (const target of differentCenterIncomingTargets) {
          targets.push({ kind: 'road', entryHex: target.endpointHex, outsideHex: target.endpointHex, roadId: target.roadId });
        }
      } else {
        for (const target of candidateTargets) {
          if (isSameHex(target.entryHex, start.endpointHex)) continue;
          targets.push({ kind: 'candidate', entryHex: target.entryHex, outsideHex: target.outsideHex });
        }
      }

      for (const target of targets) {
        if (target.roadId === start.roadId) continue;
        const fullPath = findLowestRiverCrossingPathWithinWildRegion({
          region,
          from: start.endpointHex,
          target: target.kind === 'candidate' ? target.entryHex : target.outsideHex,
          rivers,
          hexTerrainByKey,
          freeFirstRiverCrossing: target.kind === 'candidate'
        });
        if (!fullPath || fullPath.length < 2) continue;
        const targetEndpointHex = target.kind === 'candidate' ? target.entryHex : target.outsideHex;
        if (usedEndpointKeys.has(hexKey(targetEndpointHex))) continue;
        const crossedRiverCount = countRoadPathRiverCrossings(fullPath, rivers);
        const targetDistanceFromStartRoadCenter = target.kind === 'candidate' && startRoadCenterHexes.length > 0
          ? Math.max(...startRoadCenterHexes.map((centerHex) => hexDistance(centerHex, target.outsideHex))) - hexDistance(start.endpointHex, target.entryHex)
          : 0;
        const candidate: WildRoadCandidate = {
          startRoadId: start.roadId,
          targetRoadId: target.roadId,
          path: fullPath,
          crossedRiverCount: target.kind === 'candidate' ? Math.max(0, crossedRiverCount - 1) : crossedRiverCount,
          targetKind: target.kind,
          targetDistanceFromStartRoadCenter,
          startEndpointKey: hexKey(start.endpointHex),
          targetEndpointKey: hexKey(targetEndpointHex)
        };
        if (!canAttachWildRoadCandidateToExistingRoad({ candidate, roads, region, hexTerrainByKey })) continue;
        result.push(candidate);
      }
    }
    return result;
  }

  function chooseBestWildRoadCandidate(candidates: WildRoadCandidate[], rng: RandomStreams = fallbackRandomStreams): WildRoadCandidate | null {
    if (candidates.length === 0) return null;
    const minRiverCrossings = Math.min(...candidates.map((candidate) => candidate.crossedRiverCount));
    let best = candidates.filter((candidate) => candidate.crossedRiverCount === minRiverCrossings);
    const maxTargetDistanceFromStartRoadCenter = Math.max(...best.map((candidate) => candidate.targetDistanceFromStartRoadCenter));
    best = best.filter((candidate) => candidate.targetDistanceFromStartRoadCenter === maxTargetDistanceFromStartRoadCenter);
    const minLength = Math.min(...best.map((candidate) => candidate.path.length));
    best = best.filter((candidate) => candidate.path.length === minLength);
    return randomFrom(best, rng);
  }

  function canAttachWildRoadCandidateToExistingRoad(options: {
    candidate: WildRoadCandidate;
    roads: Road[];
    region: Region;
    hexTerrainByKey: Map<string, HexTerrainData>;
  }): boolean {
    const { candidate, roads, region, hexTerrainByKey } = options;
    const startTouchHex = candidate.path[0];
    const targetTouchHex = candidate.path[candidate.path.length - 1];
    const allowedRoadHexes = [startTouchHex, targetTouchHex];
    if (!canAddRoadPath({ path: candidate.path, roads, region, hexTerrainByKey, allowedRoadHexes, allowExistingRoadOverlap: true })) return false;
    if (candidate.targetRoadId === candidate.startRoadId) return false;
    const startRoad = roads.find((road) => road.id === candidate.startRoadId);
    if (!startRoad) return false;
    const startNearHex = candidate.path.length > 1 ? candidate.path[1] : startTouchHex;
    const targetNearHex = candidate.path.length > 1 ? candidate.path[candidate.path.length - 2] : targetTouchHex;
    if (pathPassesNearSameRoad({
      path: candidate.path,
      road: startRoad,
      allowedTouchHexes: [startTouchHex],
      allowedNearHexes: [startNearHex]
    })) return false;
    if (candidate.targetRoadId !== undefined) {
      const targetRoad = roads.find((road) => road.id === candidate.targetRoadId);
      if (!targetRoad || pathPassesNearSameRoad({
        path: candidate.path,
        road: targetRoad,
        allowedTouchHexes: [targetTouchHex],
        allowedNearHexes: [targetNearHex]
      })) return false;
    }
    return true;
  }

  function addWildRoadCandidateToExistingRoad(options: {
    candidate: WildRoadCandidate;
    roads: Road[];
    region: Region;
    hexTerrainByKey: Map<string, HexTerrainData>;
  }): boolean {
    const { candidate, roads, region, hexTerrainByKey } = options;
    if (!canAttachWildRoadCandidateToExistingRoad({ candidate, roads, region, hexTerrainByKey })) return false;
    const startRoad = roads.find((road) => road.id === candidate.startRoadId);
    if (!startRoad) return false;
    const segmentsToAdd: RoadSegment[] = [];
    for (let i = 1; i < candidate.path.length; i += 1) {
      segmentsToAdd.push({ from: candidate.path[i - 1], to: candidate.path[i], kind: 'road' });
    }
    startRoad.segments.push(...segmentsToAdd);

    if (candidate.targetRoadId !== undefined && candidate.targetRoadId !== candidate.startRoadId) {
      const targetRoadIndex = roads.findIndex((road) => road.id === candidate.targetRoadId);
      if (targetRoadIndex >= 0) {
        startRoad.segments.push(...roads[targetRoadIndex].segments);
        roads.splice(targetRoadIndex, 1);
      }
    }
    return true;
  }


  function getWildRoadCandidateBoundaryHexes(options: {
    region: Region;
    candidateHexes: AxialHex[];
    hexTerrainByKey: Map<string, HexTerrainData>;
  }): AxialHex[] {
    const { region, candidateHexes, hexTerrainByKey } = options;
    const regionKeys = new Set(region.hexes.map(hexKey));
    const candidatesByKey = new Map(candidateHexes.map((candidateHex) => [hexKey(candidateHex), candidateHex]));
    const boundaryCandidates = new Map<string, AxialHex>();

    for (const candidateHex of candidatesByKey.values()) {
      const candidateKey = hexKey(candidateHex);
      if (regionKeys.has(candidateKey)) continue;
      if (isLakeHex(candidateHex, hexTerrainByKey)) continue;
      if (!getHexNeighbors(candidateHex).some((neighbor) => regionKeys.has(hexKey(neighbor)))) continue;
      boundaryCandidates.set(candidateKey, candidateHex);
    }

    return Array.from(boundaryCandidates.values());
  }

  function trimPathToRegionHexes(path: AxialHex[], region: Region): AxialHex[] {
    const regionKeys = new Set(region.hexes.map(hexKey));
    const firstRegionIndex = path.findIndex((hex) => regionKeys.has(hexKey(hex)));
    if (firstRegionIndex < 0) return [];
    let lastRegionIndex = -1;
    for (let i = path.length - 1; i >= 0; i -= 1) {
      if (regionKeys.has(hexKey(path[i]))) {
        lastRegionIndex = i;
        break;
      }
    }
    if (lastRegionIndex < firstRegionIndex) return [];
    return path.slice(firstRegionIndex, lastRegionIndex + 1);
  }

  function getWildCandidateRoadCandidates(options: {
    region: Region;
    roads: Road[];
    rivers: River[];
    hexTerrainByKey: Map<string, HexTerrainData>;
    candidateHexes: AxialHex[];
  }): WildCandidateRoadCandidate[] {
    const { region, roads, rivers, hexTerrainByKey, candidateHexes } = options;
    const boundaryCandidates = getWildRoadCandidateBoundaryHexes({ region, candidateHexes, hexTerrainByKey });
    if (boundaryCandidates.length < 2) return [];

    const candidates: WildCandidateRoadCandidate[] = [];
    for (let i = 0; i < boundaryCandidates.length - 1; i += 1) {
      for (let j = i + 1; j < boundaryCandidates.length; j += 1) {
        const from = boundaryCandidates[i];
        const target = boundaryCandidates[j];
        const path = findLowestRiverCrossingPathWithinWildRegion({
          region,
          from,
          target,
          rivers,
          hexTerrainByKey,
          freeFirstRiverCrossing: true
        });
        if (!path || path.length < 3) continue;
        const trimmedPath = trimPathToRegionHexes(path, region);
        if (trimmedPath.length < 2) continue;
        if (pathPassesNearItself(trimmedPath)) continue;
        if (!canAddRoadPath({ path: trimmedPath, roads, region, hexTerrainByKey })) continue;
        candidates.push({
          path: trimmedPath,
          crossedRiverCount: countRoadPathRiverCrossings(trimmedPath, rivers)
        });
      }
    }
    return candidates;
  }

  function chooseBestWildCandidateRoadCandidate(candidates: WildCandidateRoadCandidate[], rng: RandomStreams = fallbackRandomStreams): WildCandidateRoadCandidate | null {
    if (candidates.length === 0) return null;
    const minRiverCrossings = Math.min(...candidates.map((candidate) => candidate.crossedRiverCount));
    const best = candidates.filter((candidate) => candidate.crossedRiverCount === minRiverCrossings);
    return randomFrom(best, rng);
  }

  function addWildCandidateRoadCandidate(options: {
    candidate: WildCandidateRoadCandidate;
    roads: Road[];
    region: Region;
    hexTerrainByKey: Map<string, HexTerrainData>;
    nextRoadId: number;
  }): { roads: Road[]; nextRoadId: number; added: boolean } {
    const { candidate, roads, region, hexTerrainByKey, nextRoadId } = options;
    const allowedRoadHexes = [candidate.path[0], candidate.path[candidate.path.length - 1]];
    if (pathPassesNearItself(candidate.path)) return { roads, nextRoadId, added: false };
    if (!canAddRoadPath({ path: candidate.path, roads, region, hexTerrainByKey, allowedRoadHexes })) return { roads, nextRoadId, added: false };
    const segments: RoadSegment[] = [];
    for (let i = 1; i < candidate.path.length; i += 1) {
      segments.push({ from: candidate.path[i - 1], to: candidate.path[i], kind: 'road' });
    }
    return {
      roads: [...roads, { id: nextRoadId, regionId: region.id, segments }],
      nextRoadId: nextRoadId + 1,
      added: true
    };
  }


  type WildTrailPoint = {
    hex: AxialHex;
    isInsideRegion: boolean;
  };

  function getRoadHexKeysByKind(roads: Road[], kind: RoadKind): Set<string> {
    const keys = new Set<string>();
    for (const road of roads) {
      for (const segment of road.segments) {
        if (segment.kind !== kind) continue;
        keys.add(hexKey(segment.from));
        keys.add(hexKey(segment.to));
      }
    }
    return keys;
  }

  function getPoiLikeHexesForRegion(region: Region): AxialHex[] {
    const points = new Map<string, AxialHex>();
    if (!region.suppressCentralPoi && !(region.generationMode==='mythic' && region.isTract)) points.set(hexKey(region.centerHex), region.centerHex);
    for (const poi of region.pointsOfInterest) points.set(hexKey(poi), poi);
    return Array.from(points.values());
  }

  function getWildTrailPoints(options: {
    region: Region;
    regions: Region[];
    roads: Road[];
    hexTerrainByKey: Map<string, HexTerrainData>;
  }): WildTrailPoint[] {
    const { region, regions, roads, hexTerrainByKey } = options;
    const regionKeys = new Set(region.hexes.map(hexKey));
    const neighboringHexKeys = new Set<string>();
    for (const hex of region.hexes) {
      for (const neighbor of getHexNeighbors(hex)) {
        const neighborKey = hexKey(neighbor);
        if (!regionKeys.has(neighborKey)) neighboringHexKeys.add(neighborKey);
      }
    }

    const roadHexKeys = getRoadHexKeysByKind(roads, 'road');
    const pointsByKey = new Map<string, WildTrailPoint>();
    const allRegions = [region, ...regions.filter((otherRegion) => otherRegion.id !== region.id)];

    for (const sourceRegion of allRegions) {
      for (const point of getPoiLikeHexesForRegion(sourceRegion)) {
        const pointKey = hexKey(point);
        const isInsideRegion = regionKeys.has(pointKey);
        if (!isInsideRegion && !neighboringHexKeys.has(pointKey)) continue;
        if (roadHexKeys.has(pointKey)) continue;
        if (isLakeHex(point, hexTerrainByKey)) continue;
        pointsByKey.set(pointKey, { hex: point, isInsideRegion });
      }
    }

    return Array.from(pointsByKey.values());
  }

  function pathStepCrossesRiver(from: AxialHex, to: AxialHex, riverFullnessByEdge: Map<string, RiverFullness>): boolean {
    const sharedEdge = getSharedHexEdgeVertexKeys(from, to);
    if (!sharedEdge) return false;
    const edge = sharedEdge[0] < sharedEdge[1] ? `${sharedEdge[0]}|${sharedEdge[1]}` : `${sharedEdge[1]}|${sharedEdge[0]}`;
    return riverFullnessByEdge.has(edge);
  }

  function findWildTrailPath(options: {
    region: Region;
    from: AxialHex;
    target: AxialHex;
    rivers: River[];
    hexTerrainByKey: Map<string, HexTerrainData>;
  }, rng: RandomStreams = fallbackRandomStreams): AxialHex[] | null {
    const { region, from, target, rivers, hexTerrainByKey } = options;
    const regionKeys = new Set(region.hexes.map(hexKey));
    const startKey = hexKey(from);
    const targetKey = hexKey(target);
    if (startKey === targetKey) return null;
    if (isLakeHex(from, hexTerrainByKey) || isLakeHex(target, hexTerrainByKey) || isSeaHex(from, hexTerrainByKey) || isSeaHex(target, hexTerrainByKey)) return null;

    const startInside = regionKeys.has(startKey);
    const targetInside = regionKeys.has(targetKey);
    if (!startInside && !targetInside) return null;

    const riverFullnessByEdge = getRiverCrossingFullnessByEdge(rivers);
    // Parent-pointer BFS: очередь хранит гексы, путь восстанавливается из cameFrom. Порядок
    // раскрытия соседей (shuffleArray на каждом узле) и visited-once логика сохранены, поэтому
    // находимый путь идентичен прежней версии на целых путях; убрано копирование пути O(V)/шаг.
    const queue: AxialHex[] = [from];
    const cameFrom = new Map<string, string>();
    const hexByKey = new Map<string, AxialHex>([[startKey, from]]);
    const visited = new Set<string>([startKey]);

    for (let queueIndex = 0; queueIndex < queue.length; queueIndex += 1) {
      const current = queue[queueIndex]!;
      const currentKey = hexKey(current);
      if (currentKey !== startKey && currentKey === targetKey) {
        const path: AxialHex[] = [];
        let traceKey: string | undefined = currentKey;
        while (traceKey) {
          const traceHex = hexByKey.get(traceKey);
          if (!traceHex) break;
          path.push(traceHex);
          if (traceKey === startKey) break;
          traceKey = cameFrom.get(traceKey);
        }
        return path.reverse();
      }

      for (const neighbor of shuffleArray(getHexNeighbors(current), rng)) {
        const neighborKey = hexKey(neighbor);
        if (visited.has(neighborKey)) continue;
        const neighborIsTarget = neighborKey === targetKey;
        const neighborInsideRegion = regionKeys.has(neighborKey);
        if (!neighborIsTarget && !neighborInsideRegion) continue;
        if (isLakeHex(neighbor, hexTerrainByKey) || isSeaHex(neighbor, hexTerrainByKey)) continue;
        if (pathStepCrossesRiver(current, neighbor, riverFullnessByEdge)) continue;
        visited.add(neighborKey);
        cameFrom.set(neighborKey, currentKey);
        hexByKey.set(neighborKey, neighbor);
        queue.push(neighbor);
      }
    }

    return null;
  }

  function canBuildStandaloneWildRegionRoad(region: Region): boolean {
    return region.sizeCategory === 'large_region' || region.sizeCategory === 'land' || region.sizeCategory === 'vast_land';
  }

  function getWildRegionTrailBuildCount(region: Region): number {
    return canBuildStandaloneWildRegionRoad(region) ? 2 : 1;
  }

  function findRoadOrTrailHexesTouchingRegion(region: Region, roads: Road[]): AxialHex[] {
    const regionKeys = new Set(region.hexes.map(hexKey));
    const touchingHexes = new Map<string, AxialHex>();

    for (const road of roads) {
      for (const segment of road.segments) {
        for (const hex of [segment.from, segment.to]) {
          const key = hexKey(hex);
          if (regionKeys.has(key) || getHexNeighbors(hex).some((neighbor) => regionKeys.has(hexKey(neighbor)))) {
            touchingHexes.set(key, hex);
          }
        }
      }
    }

    return Array.from(touchingHexes.values());
  }

  function ensureRoadAdjacentTractPoiAndTrail(options: {
    region: Region;
    roads: Road[];
    rivers: River[];
    hexTerrainByKey: Map<string, HexTerrainData>;
    nextRoadId: number;
  }, rng: RandomStreams = fallbackRandomStreams): { region: Region; roads: Road[]; nextRoadId: number } {
    const { region, roads, rivers, hexTerrainByKey } = options;
    if (region.sizeCategory !== 'tract') return { region, roads, nextRoadId: options.nextRoadId };

    const touchingRoadHexes = findRoadOrTrailHexesTouchingRegion(region, roads)
      .filter((hex) => !isLakeHex(hex, hexTerrainByKey) && !isSeaHex(hex, hexTerrainByKey));
    if (touchingRoadHexes.length === 0) return { region, roads, nextRoadId: options.nextRoadId };

    const regionKeys = new Set(region.hexes.map(hexKey));
    const eligiblePoiHexes = region.hexes.filter((hex) => !isLakeHex(hex, hexTerrainByKey) && !isSeaHex(hex, hexTerrainByKey));
    if (eligiblePoiHexes.length === 0) return { region, roads, nextRoadId: options.nextRoadId };

    const existingPoiKeys = new Set(region.pointsOfInterest.map(hexKey));
    const roadHexKeys = getRoadHexKeys(roads);
    const poiOnTouchingRoad = region.pointsOfInterest.find((poi) => roadHexKeys.has(hexKey(poi)));
    const nearestDistanceToTouchingRoad = (hex: AxialHex) => Math.min(...touchingRoadHexes.map((roadHex) => hexDistance(hex, roadHex)));
    const fallbackPoi = [...eligiblePoiHexes].sort((a, b) => nearestDistanceToTouchingRoad(a) - nearestDistanceToTouchingRoad(b))[0];
    const targetPoi = poiOnTouchingRoad ?? region.pointsOfInterest[0] ?? fallbackPoi;
    const targetPoiKey = hexKey(targetPoi);
    const updatedRegion = existingPoiKeys.has(targetPoiKey)
      ? region
      : { ...region, pointsOfInterest: [targetPoi, ...region.pointsOfInterest] };

    if (hexHasRoadOrTrail(targetPoi, roads)) {
      return { region: updatedRegion, roads, nextRoadId: options.nextRoadId };
    }

    const candidateStarts = touchingRoadHexes
      .filter((hex) => regionKeys.has(hexKey(hex)) || getHexNeighbors(hex).some((neighbor) => regionKeys.has(hexKey(neighbor))))
      .sort((a, b) => hexDistance(a, targetPoi) - hexDistance(b, targetPoi));

    for (const start of candidateStarts) {
      const path = findWildTrailPath({ region: updatedRegion, from: start, target: targetPoi, rivers, hexTerrainByKey }, rng);
      if (!path || roadPathCrossesRiver(path, rivers)) continue;
      const addResult = addTrailPathWithoutDuplicateSegments({ path, roads, regionId: region.id, nextRoadId: options.nextRoadId });
      if (addResult.added) return { region: updatedRegion, roads: addResult.roads, nextRoadId: addResult.nextRoadId };
    }

    return { region: updatedRegion, roads, nextRoadId: options.nextRoadId };
  }

  function buildWildRegionTrail(options: {
    region: Region;
    regions: Region[];
    roads: Road[];
    rivers: River[];
    hexTerrainByKey: Map<string, HexTerrainData>;
    nextRoadId: number;
  }, rng: RandomStreams = fallbackRandomStreams): { roads: Road[]; nextRoadId: number } {
    const { region, regions, roads, rivers, hexTerrainByKey, nextRoadId } = options;
    const trailPoints = getWildTrailPoints({ region, regions, roads, hexTerrainByKey });
    if (trailPoints.length < 2) {
      generationLog.detail('Wild trail result', { regionId: region.id, built: false, reason: 'fewer than two eligible points', eligiblePointCount: trailPoints.length });
      return { roads, nextRoadId };
    }

    const pairCandidates: Array<{ start: WildTrailPoint; target: WildTrailPoint }> = [];
    for (let i = 0; i < trailPoints.length - 1; i += 1) {
      for (let j = i + 1; j < trailPoints.length; j += 1) {
        const start = trailPoints[i];
        const target = trailPoints[j];
        if (!start.isInsideRegion && !target.isInsideRegion) continue;
        pairCandidates.push({ start, target });
      }
    }

    for (const pair of shuffleArray(pairCandidates, rng)) {
      const path = findWildTrailPath({ region, from: pair.start.hex, target: pair.target.hex, rivers, hexTerrainByKey }, rng);
      if (!path || roadPathCrossesRiver(path, rivers)) continue;
      const addResult = addTrailPathWithoutDuplicateSegments({ path, roads, regionId: region.id, nextRoadId });
      generationLog.detail('Wild trail result', {
        regionId: region.id,
        built: addResult.added,
        from: hexKey(pair.start.hex),
        target: hexKey(pair.target.hex),
        fromInsideRegion: pair.start.isInsideRegion,
        targetInsideRegion: pair.target.isInsideRegion,
        pathLength: path.length
      });
      if (addResult.added) return { roads: addResult.roads, nextRoadId: addResult.nextRoadId };
    }

    generationLog.detail('Wild trail result', { regionId: region.id, built: false, reason: 'no valid path', eligiblePointCount: trailPoints.length });
    return { roads, nextRoadId };
  }

  const buildWildRegionTrails = profile('buildWildRegionTrails', buildWildRegionTrailsImpl);
  function buildWildRegionTrailsImpl(options: {
    region: Region;
    regions: Region[];
    roads: Road[];
    rivers: River[];
    hexTerrainByKey: Map<string, HexTerrainData>;
    nextRoadId: number;
  }, rng: RandomStreams = fallbackRandomStreams): { roads: Road[]; nextRoadId: number } {
    const { region, regions, rivers, hexTerrainByKey } = options;
    const trailBuildCount = getWildRegionTrailBuildCount(region);
    let builtRoads = options.roads;
    let nextRoadId = options.nextRoadId;

    for (let trailIndex = 0; trailIndex < trailBuildCount; trailIndex += 1) {
      const result = buildWildRegionTrail({
        region,
        regions,
        roads: builtRoads,
        rivers,
        hexTerrainByKey,
        nextRoadId
      }, rng);
      builtRoads = result.roads;
      nextRoadId = result.nextRoadId;
    }

    return { roads: builtRoads, nextRoadId };
  }

  function generateRoadsForRegionImpl(options: {
    region: Region; regions: Region[]; roads: Road[]; rivers: River[]; hexTerrainByKey: Map<string, HexTerrainData>; nextRoadId: number; candidateHexes: AxialHex[];
  }, rng: RandomStreams = fallbackRandomStreams): { roads: Road[]; nextRoadId: number } {
    const { region, regions, roads, hexTerrainByKey, rivers, candidateHexes } = options;
    const usedRoadPoiKeys = new Set<string>();
    let nextRoadId = options.nextRoadId;
    let built = cloneRoads(roads);
    const settled = region.biomeLandType === 'settled';
    if (!settled) {
      let builtAnyWildRoad = false;
      const incomingWildRoadEndpoints = findIncomingRoadEndpointsForRegion(region, built, hexTerrainByKey, false, getRegionCenterHexKeys(regions))
        .filter((incomingEndpoint) => !isSameHex(incomingEndpoint.endpointHex, region.centerHex) && !isLakeHex(incomingEndpoint.endpointHex, hexTerrainByKey));
      const incomingWildRoadCount = getUniqueIncomingRoadCount(incomingWildRoadEndpoints);
      const usedWildRoadEndpointKeys = new Set<string>();
      while (true) {
        const wildCandidate = chooseBestWildRoadCandidate(getWildRoadCandidates({ region, regions, roads: built, rivers, hexTerrainByKey, candidateHexes, usedEndpointKeys: usedWildRoadEndpointKeys }), rng);
        if (!wildCandidate) break;
        const added = addWildRoadCandidateToExistingRoad({ candidate: wildCandidate, roads: built, region, hexTerrainByKey });
        generationLog.detail('Wild road result', {
          regionId: region.id,
          built: added,
          startRoadId: wildCandidate.startRoadId,
          targetRoadId: wildCandidate.targetRoadId ?? null,
          targetKind: wildCandidate.targetKind,
          crossedRiverCount: wildCandidate.crossedRiverCount,
          pathLength: wildCandidate.path.length
        });
        if (!added) break;
        usedWildRoadEndpointKeys.add(wildCandidate.startEndpointKey);
        usedWildRoadEndpointKeys.add(wildCandidate.targetEndpointKey);
        builtAnyWildRoad = true;
      }

      if (!builtAnyWildRoad && incomingWildRoadCount === 0 && canBuildStandaloneWildRegionRoad(region)) {
        const candidateRoad = chooseBestWildCandidateRoadCandidate(getWildCandidateRoadCandidates({ region, roads: built, rivers, hexTerrainByKey, candidateHexes }), rng);
        if (candidateRoad) {
          const addResult = addWildCandidateRoadCandidate({ candidate: candidateRoad, roads: built, region, hexTerrainByKey, nextRoadId });
          built = addResult.roads;
          nextRoadId = addResult.nextRoadId;
          builtAnyWildRoad = addResult.added;
          generationLog.detail('Wild candidate road result', {
            regionId: region.id,
            built: addResult.added,
            crossedRiverCount: candidateRoad.crossedRiverCount,
            pathLength: candidateRoad.path.length
          });
        }
      }

      if (!builtAnyWildRoad) {
        generationLog.detail('Wild road result', {
          regionId: region.id,
          built: false,
          reason: incomingWildRoadCount === 0
            ? (canBuildStandaloneWildRegionRoad(region) ? 'fewer than two candidate road endpoints' : 'standalone wild roads are only built for large regions and lands')
            : 'fewer than two incoming road endpoints or no valid cross-region road target'
        });
      }
      return buildWildRegionTrails({
        region,
        regions,
        roads: built,
        rivers,
        hexTerrainByKey,
        nextRoadId
      }, rng);
    }

    const boundaryHexes = getRegionBorderHexes(region);
    const incoming = findIncomingRoadEndpointsForRegion(region, roads, hexTerrainByKey, true, getRegionCenterHexKeys(regions));
    const addRoadFromPath = (path: AxialHex[], kind: RoadKind, allowedRoadHexes: AxialHex[] = [], allowedDuplicateHexKeys = new Set<string>()) => {
      if (kind === 'trail' && roadPathCrossesRiver(path, rivers)) return false;
      if (!canAddRoadPath({ path, roads: built, region, hexTerrainByKey, allowedRoadHexes, allowedDuplicateHexKeys })) return false;
      const segs: RoadSegment[] = [];
      for (let i = 1; i < path.length; i += 1) segs.push({ from: path[i - 1], to: path[i], kind });
      built.push({ id: nextRoadId, regionId: region.id, segments: segs });
      nextRoadId += 1;
      return true;
    };
    const usedIncomingRoadIds = new Set<number>();
    let firstIncomingEndpointHex: AxialHex | null = null;
    const buildBestIncomingRoadToTargets = (targetHexes: AxialHex[], logLabel: string): SettledIncomingRoadCandidate | null => {
      const candidates = incoming
        .filter((inc) => !usedIncomingRoadIds.has(inc.roadId))
        .flatMap((inc) => collectSettledIncomingRoadPathsToTarget({
          region,
          incoming: inc,
          targetHexes,
          roads: built,
          rivers,
          hexTerrainByKey,
          usedRoadPoiKeys,
          maxAlternatives: 6
        }, rng));
      const best = chooseBestSettledIncomingRoadCandidate(candidates, rng);
      if (!best) {
        generationLog.detail(logLabel, { regionId: region.id, built: false, reason: 'no valid incoming road path' });
        return null;
      }

      const added = addRoadFromPath(best.extendedPath, 'road', [best.incoming.endpointHex, best.targetHex]);
      generationLog.detail(logLabel, {
        regionId: region.id,
        built: added,
        incomingRoadId: best.incoming.roadId,
        incomingRoadHex: hexKey(best.incoming.endpointHex),
        entryHex: best.extendedPath[1] ? hexKey(best.extendedPath[1]) : null,
        targetHex: hexKey(best.targetHex),
        touchedPoiCount: best.touchedPoiCount,
        crossedRiverCount: best.crossedRiverCount,
        pathLength: best.extendedPath.length
      });
      if (!added) return null;

      usedIncomingRoadIds.add(best.incoming.roadId);
      if (!firstIncomingEndpointHex) firstIncomingEndpointHex = best.incoming.endpointHex;
      markPoiOnPathAsUsed(best.extendedPath, region, usedRoadPoiKeys);
      return best;
    };

    const getSupplementalRoadStartHexes = (anchorHex: AxialHex, excludeHexKeys = new Set<string>()) => {
      const roadHexKeys = getRoadHexKeys(built);
      const uniqueStarts = new Map<string, AxialHex>();
      for (const hex of [...getUnusedPoiTargets(region, usedRoadPoiKeys, hexTerrainByKey), ...region.hexes]) {
        const key = hexKey(hex);
        if (uniqueStarts.has(key)) continue;
        if (excludeHexKeys.has(key)) continue;
        if (isSameHex(hex, region.centerHex)) continue;
        if (isLakeHex(hex, hexTerrainByKey) || isSeaHex(hex, hexTerrainByKey)) continue;
        if (roadHexKeys.has(key)) continue;
        uniqueStarts.set(key, hex);
      }
      return Array.from(uniqueStarts.values()).sort((a, b) => hexDistance(b, anchorHex) - hexDistance(a, anchorHex));
    };

    const collectDirectSupplementalCandidates = (options: {
      startHexes: AxialHex[];
      targetHexes: AxialHex[];
      anchorHex: AxialHex;
      maxAlternatives: number;
    }): SupplementalSettledRoadCandidate[] => {
      const candidates: SupplementalSettledRoadCandidate[] = [];
      const uniqueTargets = options.targetHexes.filter((targetHex, index, allTargets) => allTargets.findIndex((other) => hexKey(other) === hexKey(targetHex)) === index);
      for (const startHex of options.startHexes) {
        for (const targetHex of uniqueTargets) {
          if (isSameHex(startHex, targetHex)) continue;
          const basePaths = findAlternativeRoadPathsWithinRegion({
            region,
            from: startHex,
            target: targetHex,
            roads: built,
            hexTerrainByKey,
            maxAlternatives: options.maxAlternatives
          }, rng);
          for (const basePath of basePaths) {
            if (!canAddRoadPath({ path: basePath, roads: built, region, hexTerrainByKey, allowedRoadHexes: [startHex, targetHex] })) continue;
            const touchedPoiKeys = getPoiKeysOnRoadPath(basePath, region);
            const touchedPoiCount = Array.from(touchedPoiKeys).filter((key) => !usedRoadPoiKeys.has(key)).length;
            candidates.push({
              startHex,
              anchorDistance: hexDistance(startHex, options.anchorHex),
              basePath,
              extendedPath: basePath,
              targetHex,
              targetIsPoi: isPointOfInterestHex(targetHex, region),
              crossedRiverCount: countRoadPathRiverCrossings(basePath, rivers),
              touchedPoiCount,
              touchedPoiKeys
            });
          }
        }
      }
      return candidates;
    };

    const buildSupplementalRoadToCenter = (anchorHex: AxialHex, logLabel: string): boolean => {
      const candidates = collectDirectSupplementalCandidates({
        startHexes: getSupplementalRoadStartHexes(anchorHex, new Set([hexKey(region.centerHex)])),
        targetHexes: [region.centerHex],
        anchorHex,
        maxAlternatives: 6
      });
      const best = chooseBestSupplementalSettledRoadCandidate(candidates, rng);
      if (!best) {
        generationLog.detail(logLabel, { regionId: region.id, built: false, reason: 'no valid supplemental center road path' });
        return false;
      }
      const added = addRoadFromPath(best.extendedPath, 'road', [best.startHex, region.centerHex]);
      generationLog.detail(logLabel, {
        regionId: region.id,
        built: added,
        startHex: hexKey(best.startHex),
        targetHex: hexKey(region.centerHex),
        anchorDistance: best.anchorDistance,
        touchedPoiCount: best.touchedPoiCount,
        crossedRiverCount: best.crossedRiverCount,
        pathLength: best.extendedPath.length
      });
      if (!added) return false;
      markPoiOnPathAsUsed(best.extendedPath, region, usedRoadPoiKeys);
      return true;
    };

    const getCandidateFacingSupplementalEndpoints = (anchorHex: AxialHex): AxialHex[] => {
      const availableStartHexes = getSupplementalRoadStartHexes(anchorHex);
      return getCandidateFacingRegionBorderHexes(region, candidateHexes)
        .filter((hex) => availableStartHexes.some((startHex) => isSameHex(startHex, hex)))
        .filter((hex) => !isAdjacentToRoadHex(hex, built));
    };

    const buildSupplementalRoadFromCenterToCandidateFacingEndpoint = (anchorHex: AxialHex, logLabel: string): boolean => {
      const targetHexes = getCandidateFacingSupplementalEndpoints(anchorHex);
      const candidates: SupplementalSettledRoadCandidate[] = [];
      for (const targetHex of targetHexes) {
        const basePaths = findAlternativeRoadPathsWithinRegion({
          region,
          from: region.centerHex,
          target: targetHex,
          roads: built,
          hexTerrainByKey,
          maxAlternatives: 6
        }, rng);
        for (const basePath of basePaths) {
          if (!canAddRoadPath({ path: basePath, roads: built, region, hexTerrainByKey, allowedRoadHexes: [region.centerHex, targetHex] })) continue;
          const touchedPoiKeys = getPoiKeysOnRoadPath(basePath, region);
          const touchedPoiCount = Array.from(touchedPoiKeys).filter((key) => !usedRoadPoiKeys.has(key)).length;
          candidates.push({
            startHex: region.centerHex,
            anchorDistance: hexDistance(targetHex, anchorHex),
            basePath,
            extendedPath: basePath,
            targetHex,
            targetIsPoi: isPointOfInterestHex(targetHex, region),
            crossedRiverCount: countRoadPathRiverCrossings(basePath, rivers),
            touchedPoiCount,
            touchedPoiKeys
          });
        }
      }
      const best = chooseBestSupplementalSettledRoadCandidate(candidates, rng);
      if (!best) {
        generationLog.detail(logLabel, { regionId: region.id, built: false, reason: 'no valid supplemental center-to-candidate-facing path' });
        return false;
      }
      const added = addRoadFromPath(best.extendedPath, 'road', [region.centerHex, best.targetHex]);
      generationLog.detail(logLabel, {
        regionId: region.id,
        built: added,
        startHex: hexKey(region.centerHex),
        targetHex: hexKey(best.targetHex),
        anchorDistance: best.anchorDistance,
        touchedPoiCount: best.touchedPoiCount,
        crossedRiverCount: best.crossedRiverCount,
        pathLength: best.extendedPath.length
      });
      if (!added) return false;
      markPoiOnPathAsUsed(best.extendedPath, region, usedRoadPoiKeys);
      return true;
    };

    const buildSupplementalRoadToExistingRoad = (anchorHex: AxialHex, logLabel: string): boolean => {
      const roadTargets = getNonLakeRoadHexesInRegion(region, built, hexTerrainByKey);
      const startHexes = getCandidateFacingSupplementalEndpoints(anchorHex);
      const candidates = collectDirectSupplementalCandidates({ startHexes, targetHexes: roadTargets, anchorHex, maxAlternatives: 6 });
      const best = chooseBestSupplementalSettledRoadCandidate(candidates, rng);
      if (!best) {
        generationLog.detail(logLabel, { regionId: region.id, built: false, reason: 'no valid supplemental road-to-road path' });
        return false;
      }
      const added = addRoadFromPath(best.extendedPath, 'road', [best.startHex, best.targetHex]);
      generationLog.detail(logLabel, {
        regionId: region.id,
        built: added,
        startHex: hexKey(best.startHex),
        targetHex: hexKey(best.targetHex),
        anchorDistance: best.anchorDistance,
        touchedPoiCount: best.touchedPoiCount,
        crossedRiverCount: best.crossedRiverCount,
        pathLength: best.extendedPath.length
      });
      if (!added) return false;
      markPoiOnPathAsUsed(best.extendedPath, region, usedRoadPoiKeys);
      return true;
    };

    const enforceSettledRoadMinimum = (anchorHex: AxialHex, requireCandidateFacingSecondRoad = false) => {
      const centerRoadMinimum = Math.min(2, getSettledMainRoadLimit(region));
      while (getRoadBuildCountForSettledRegion(region, built) < centerRoadMinimum) {
        const builtSupplementalRoad = requireCandidateFacingSecondRoad
          ? buildSupplementalRoadFromCenterToCandidateFacingEndpoint(anchorHex, 'Supplemental settled candidate-facing road result')
          : buildSupplementalRoadToCenter(anchorHex, 'Supplemental settled center road result');
        if (!builtSupplementalRoad) break;
      }
      while (getRoadBuildCountForSettledRegion(region, built) < getSettledMainRoadLimit(region)) {
        if (!buildSupplementalRoadToExistingRoad(anchorHex, 'Supplemental settled road-to-road result')) break;
      }
    };

    if (incoming.length > 0) {
      buildBestIncomingRoadToTargets([region.centerHex], 'First settled incoming road result');
      buildBestIncomingRoadToTargets([region.centerHex], 'Second settled incoming road result');

      while (true) {
        const roadTargets = getNonLakeRoadHexesInRegion(region, built, hexTerrainByKey)
          .filter((hex) => !isSameHex(hex, region.centerHex));
        if (roadTargets.length === 0) break;
        if (!buildBestIncomingRoadToTargets(roadTargets, 'Additional settled incoming road result')) break;
      }

      enforceSettledRoadMinimum(firstIncomingEndpointHex ?? region.centerHex, getUniqueIncomingRoadCount(incoming) === 1);
      return connectRemainingPoiWithTrails({ region, roads: built, rivers, hexTerrainByKey, nextRoadId });
    }
    if (incoming.length === 0) {
      const maxCandidates = 3;
      const firstPoiTargets = getUnusedPoiTargets(region, usedRoadPoiKeys, hexTerrainByKey).sort((a, b) => hexDistance(b, region.centerHex) - hexDistance(a, region.centerHex));
      const firstFallbackTargets = getAvailableRoadFallbackHexes({ region, fromHex: region.centerHex, roads: built, hexTerrainByKey, usedRoadPoiKeys, excludeHexKeys: new Set([hexKey(region.centerHex)]) });
      let firstBest: RoadCandidatePath | null = null;
      for (const targetPoi of firstPoiTargets) {
        const candidates = collectAlternativeRoadPathsToTarget({ region, fromHex: region.centerHex, targetHex: targetPoi, targetIsPoi: true, roads: built, rivers, hexTerrainByKey, usedRoadPoiKeys, maxAlternatives: maxCandidates }, rng);
        firstBest = chooseBestRoadCandidate(candidates, rng);
        if (firstBest) break;
      }
      if (!firstBest) {
        for (const fallbackHex of firstFallbackTargets) {
          const candidates = collectAlternativeRoadPathsToTarget({ region, fromHex: region.centerHex, targetHex: fallbackHex, targetIsPoi: false, roads: built, rivers, hexTerrainByKey, usedRoadPoiKeys, maxAlternatives: maxCandidates }, rng);
          firstBest = chooseBestRoadCandidate(candidates, rng);
          if (firstBest) break;
        }
      }
      if (!firstBest) {
        enforceSettledRoadMinimum(region.centerHex);
        return connectRemainingPoiWithTrails({ region, roads: built, rivers, hexTerrainByKey, nextRoadId });
      }
      if (addRoadFromPath(firstBest.extendedPath, 'road', [region.centerHex, firstBest.targetHex, firstBest.extendedPath[firstBest.extendedPath.length - 1]], new Set([hexKey(firstBest.targetHex)]))) {
        markPoiOnPathAsUsed(firstBest.extendedPath, region, usedRoadPoiKeys);
      } else {
        enforceSettledRoadMinimum(region.centerHex);
        return connectRemainingPoiWithTrails({ region, roads: built, rivers, hexTerrainByKey, nextRoadId });
      }
      const firstAnchorHex = firstBest.extendedPath[firstBest.extendedPath.length - 1];
      const firstPathKeys = new Set(firstBest.extendedPath.map(hexKey).filter((key) => key !== hexKey(region.centerHex)));
      const candidateKeys = new Set(candidateHexes.map(hexKey));
      const candidateTargets = getRegionBorderHexes(region)
        .flatMap((entryHex) => getHexNeighbors(entryHex)
          .filter((candidateHex) => candidateKeys.has(hexKey(candidateHex)))
          .map((candidateHex) => ({ entryHex, candidateHex })))
        .filter((target, index, allTargets) => allTargets.findIndex((other) => hexKey(other.entryHex) === hexKey(target.entryHex) && hexKey(other.candidateHex) === hexKey(target.candidateHex)) === index)
        .filter((target) => !isSameHex(target.entryHex, region.centerHex))
        .filter((target) => !firstPathKeys.has(hexKey(target.entryHex)))
        .filter((target) => !isLakeHex(target.entryHex, hexTerrainByKey) && !isLakeHex(target.candidateHex, hexTerrainByKey));
      const secondCandidateRoads: SettledCandidateRoadCandidate[] = [];
      for (const target of candidateTargets) {
        const basePaths = findAlternativeRoadPathsWithinRegion({
          region,
          from: region.centerHex,
          target: target.entryHex,
          roads: built,
          hexTerrainByKey,
          maxAlternatives: maxCandidates
        }, rng);
        for (const basePath of basePaths) {
          const extendedPath = [...basePath, target.candidateHex];
          if (!canAddRoadPath({ path: extendedPath, roads: built, region, hexTerrainByKey, allowedRoadHexes: [region.centerHex], allowedDuplicateHexKeys: new Set([hexKey(target.entryHex)]) })) continue;
          const touchedPoiKeys = getPoiKeysOnRoadPath(extendedPath, region);
          const touchedPoiCount = Array.from(touchedPoiKeys).filter((key) => !usedRoadPoiKeys.has(key)).length;
          secondCandidateRoads.push({
            candidateHex: target.candidateHex,
            entryHex: target.entryHex,
            candidateDistanceFromAnchor: hexDistance(firstAnchorHex, target.candidateHex),
            basePath,
            extendedPath,
            targetHex: target.candidateHex,
            targetIsPoi: false,
            crossedRiverCount: countRoadPathRiverCrossings(extendedPath, rivers),
            touchedPoiCount,
            touchedPoiKeys
          });
        }
      }
      const secondBest = chooseBestSettledCandidateRoadCandidate(secondCandidateRoads, rng);
      const secondRoadPath = secondBest ? trimPathToRegionHexes(secondBest.extendedPath, region) : [];
      if (secondBest && addRoadFromPath(secondRoadPath, 'road', [region.centerHex, secondBest.entryHex], new Set([hexKey(secondBest.entryHex)]))) {
        generationLog.detail('Second settled candidate road result', {
          regionId: region.id,
          built: true,
          candidateHex: hexKey(secondBest.candidateHex),
          entryHex: hexKey(secondBest.entryHex),
          distanceFromFirstRoadEnd: secondBest.candidateDistanceFromAnchor,
          touchedPoiCount: secondBest.touchedPoiCount,
          crossedRiverCount: secondBest.crossedRiverCount,
          pathLength: secondRoadPath.length,
          trimmedCandidateExitSegment: secondRoadPath.length < secondBest.extendedPath.length
        });
        markPoiOnPathAsUsed(secondRoadPath, region, usedRoadPoiKeys);
      } else {
        generationLog.detail('Second settled candidate road result', {
          regionId: region.id,
          built: false,
          reason: 'no valid candidate road path'
        });
      }
      const largeRegionLabels = new Set<Region['sizeLabel']>(['Большой регион', 'Край', 'Обширный край']);
      if (largeRegionLabels.has(region.sizeLabel)) {
        const existingRoadHexKeys = getRoadHexKeys(built);
        const thirdCandidateTargets = getRegionBorderHexes(region)
          .flatMap((entryHex) => getHexNeighbors(entryHex)
            .filter((candidateHex) => candidateKeys.has(hexKey(candidateHex)))
            .map((candidateHex) => ({ entryHex, candidateHex })))
          .filter((target, index, allTargets) => allTargets.findIndex((other) => hexKey(other.entryHex) === hexKey(target.entryHex) && hexKey(other.candidateHex) === hexKey(target.candidateHex)) === index)
          .filter((target) => {
            const entryKey = hexKey(target.entryHex);
            if (isSameHex(target.entryHex, region.centerHex)) return false;
            if (isLakeHex(target.entryHex, hexTerrainByKey) || isLakeHex(target.candidateHex, hexTerrainByKey) || isSeaHex(target.entryHex, hexTerrainByKey)) return false;
            if (existingRoadHexKeys.has(entryKey)) return false;
            if (isAdjacentToRoadHex(target.entryHex, built)) return false;
            return true;
          })
          .sort((a, b) => hexDistance(b.entryHex, region.centerHex) - hexDistance(a.entryHex, region.centerHex));
        const roadHexCandidates = getRoadHexesInRegion(region, built)
          .filter((hex) => !isLakeHex(hex, hexTerrainByKey));

        const thirdCandidates: RoadCandidatePath[] = [];
        for (const target of thirdCandidateTargets) {
          const sortedRoadHexCandidates = [...roadHexCandidates].sort((a, b) => hexDistance(a, target.entryHex) - hexDistance(b, target.entryHex));
          for (const roadHex of sortedRoadHexCandidates) {
            if (thirdCandidates.length >= 10) break;
            const basePath = findRoadPathWithinRegion({
              region,
              from: roadHex,
              targets: [target.entryHex],
              roads: built,
              hexTerrainByKey,
              allowRoadHexes: [roadHex]
            });
            if (!basePath) continue;
            const extendedPath = [...basePath, target.candidateHex];
            if (!canAddRoadPath({ path: extendedPath, roads: built, region, hexTerrainByKey, allowedRoadHexes: [roadHex, target.entryHex] })) continue;
            const touchedPoiKeys = getPoiKeysOnRoadPath(extendedPath, region);
            const touchedPoiCount = Array.from(touchedPoiKeys).filter((key) => !usedRoadPoiKeys.has(key)).length;
            thirdCandidates.push({
              basePath,
              extendedPath,
              targetHex: target.candidateHex,
              targetIsPoi: false,
              crossedRiverCount: countRoadPathRiverCrossings(extendedPath, rivers),
              touchedPoiCount,
              touchedPoiKeys
            });
          }
          if (thirdCandidates.length >= 10) break;
        }
        const thirdBest = chooseBestThirdRoadCandidate(thirdCandidates, rng);
        const thirdRoadPath = thirdBest ? trimPathToRegionHexes(thirdBest.extendedPath, region) : [];
        if (thirdBest && thirdRoadPath.length >= 2) {
          const roadHex = thirdRoadPath[0];
          const entryHex = thirdRoadPath[thirdRoadPath.length - 1];
          const candidateHex = thirdBest.targetHex;
          const entryEndIsRegionBorder = getRegionBorderHexes(region).some((hex) => isSameHex(hex, entryHex));
          const candidateEndIsCandidate = candidateKeys.has(hexKey(candidateHex));
          const roadStartHasExistingRoad = hexHasRoad(roadHex, built);
          const preBuildEntryAdjacentToRoad = isAdjacentToRoadHex(entryHex, built);
          const pathHasLakeOrSea = thirdBest.extendedPath.some((hex) => isLakeHex(hex, hexTerrainByKey) || isSeaHex(hex, hexTerrainByKey));
          const trimmedCandidateExitSegment = thirdRoadPath.length < thirdBest.extendedPath.length;
          const isValid = entryEndIsRegionBorder
            && candidateEndIsCandidate
            && areHexesAdjacent(entryHex, candidateHex)
            && !isLakeHex(entryHex, hexTerrainByKey)
            && !isLakeHex(candidateHex, hexTerrainByKey)
            && !isSeaHex(entryHex, hexTerrainByKey)
            && !preBuildEntryAdjacentToRoad
            && roadStartHasExistingRoad
            && !pathHasLakeOrSea
            && trimmedCandidateExitSegment;
          if (isValid) {
            const added = addRoadFromPath(thirdRoadPath, 'road', [roadHex, entryHex]);
            generationLog.detail('Third settled road result', {
              regionId: region.id,
              built: added,
              entryHex: hexKey(entryHex),
              candidateHex: hexKey(candidateHex),
              roadStart: hexKey(roadHex),
              touchedPoiCount: thirdBest.touchedPoiCount,
              crossedRiverCount: thirdBest.crossedRiverCount,
              pathLength: thirdRoadPath.length,
              entryEndIsRegionBorder,
              candidateEndIsCandidate,
              roadStartHasExistingRoad,
              trimmedCandidateExitSegment
            });
            if (added) markPoiOnPathAsUsed(thirdRoadPath, region, usedRoadPoiKeys);
          } else {
            generationLog.warning('Third settled road validation failed', {
              regionId: region.id,
              entryHex: hexKey(entryHex),
              candidateHex: hexKey(candidateHex),
              roadStart: hexKey(roadHex),
              entryEndIsRegionBorder,
              candidateEndIsCandidate,
              roadStartHasExistingRoad,
              preBuildEntryAdjacentToRoad,
              pathHasLakeOrSea,
              trimmedCandidateExitSegment
            });
            generationLog.detail('Third settled road result', {
              regionId: region.id,
              built: false,
              entryHex: hexKey(entryHex),
              candidateHex: hexKey(candidateHex),
              roadStart: hexKey(roadHex),
              touchedPoiCount: thirdBest.touchedPoiCount,
              crossedRiverCount: thirdBest.crossedRiverCount,
              pathLength: thirdRoadPath.length,
              entryEndIsRegionBorder,
              candidateEndIsCandidate,
              roadStartHasExistingRoad,
              trimmedCandidateExitSegment
            });
          }
        } else {
          generationLog.detail('Third settled road result', {
            regionId: region.id,
            built: false,
            entryHex: null,
            candidateHex: thirdBest ? hexKey(thirdBest.targetHex) : null,
            roadStart: null,
            touchedPoiCount: thirdBest?.touchedPoiCount ?? 0,
            crossedRiverCount: thirdBest?.crossedRiverCount ?? 0,
            pathLength: thirdRoadPath.length,
            entryEndIsRegionBorder: false,
            candidateEndIsCandidate: thirdBest ? candidateKeys.has(hexKey(thirdBest.targetHex)) : false,
            roadStartHasExistingRoad: false,
            trimmedCandidateExitSegment: false
          });
        }
      }
      enforceSettledRoadMinimum(firstAnchorHex ?? region.centerHex);
      return connectRemainingPoiWithTrails({ region, roads: built, rivers, hexTerrainByKey, nextRoadId });
    }
    let attempts = 0;
    while (countRoadSegmentsTouchingHex(region.centerHex, built) < 2 && attempts < 10) {
      attempts += 1;
      const roadHexes = getRoadHexKeys(built);
      const poiKeys = new Set(region.pointsOfInterest.map((poi) => hexKey(poi)));
      const freePoiTargets = getUnusedPoiTargets(region, usedRoadPoiKeys, hexTerrainByKey)
        .filter((h) => !isSameHex(h, region.centerHex));
      const freeHexTargets = region.hexes
        .filter((h) => !roadHexes.has(hexKey(h)) && !isSameHex(h, region.centerHex) && !poiKeys.has(hexKey(h)) && !isLakeHex(h, hexTerrainByKey));
      const candidateTargets = [...freePoiTargets, ...freeHexTargets]
        .filter((h, i, arr) => arr.findIndex((x) => hexKey(x) === hexKey(h)) === i)
        .sort((a, b) => hexDistance(a, region.centerHex) - hexDistance(b, region.centerHex));
      let added = false;
      for (const mid of candidateTargets) {
        const p1 = findRoadPathWithinRegion({ region, from: region.centerHex, targets: [mid], roads: built, hexTerrainByKey, allowRoadHexes: [region.centerHex, mid] });
        if (!p1) continue;
        const temporaryRoads = [...built, { id: -1, regionId: region.id, segments: p1.slice(1).map((h, i) => ({ from: p1[i], to: h, kind: 'road' as RoadKind })) }];
        const p2 = findRoadPathWithinRegion({ region, from: mid, targets: boundaryHexes, roads: temporaryRoads, hexTerrainByKey, allowRoadHexes: [region.centerHex, mid] });
        if (!p2) continue;
        const combined = [...p1, ...p2.slice(1)];
        if (addRoadFromPath(combined, 'road', [region.centerHex, mid, p2[p2.length - 1]], new Set([hexKey(mid)]))) {
          if (isPointOfInterestHex(mid, region)) usedRoadPoiKeys.add(hexKey(mid));
          added = true;
          break;
        }
      }
      if (!added) break;
    }
    return connectRemainingPoiWithTrails({ region, roads: built, rivers, hexTerrainByKey, nextRoadId });
  }
  const generateRoadsForRegion = profile('generateRoadsForRegion', (options: Parameters<typeof generateRoadsForRegionImpl>[0], rng: RandomStreams = fallbackRandomStreams) =>
    completeRegionRoadConnections({ ...options, ...generateRoadsForRegionImpl(options, rng) }));

  return {
    generateRoadsForRegion,
    ensureRoadAdjacentTractPoiAndTrail,
    countRoadPathRiverCrossings,
    findLowestRiverCrossingPathWithinWildRegion,
    getWildRoadCandidates,
    chooseBestWildRoadCandidate,
    collectSettledIncomingRoadPathsToTarget,
    generateRoadsForRegionImpl,
    findIncomingRoadEndpointsForRegion,
    getWildRegionTrailBuildCount,
    canBuildStandaloneWildRegionRoad
  };
}
