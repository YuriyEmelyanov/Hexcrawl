import type { RegionHeightLevel } from '../biomeHeight.ts';
import type { EditableRiver as River, RiverVertexValue as RiverVertex } from '../manualRivers.ts';
import { type Hex as AxialHex, key as hexKey, neighbors as getHexNeighbors } from '../modes/kingdoms.ts';
import { toPixel } from '../rendering/baseHexArtwork.ts';
import { getOutgoingConnectorFullnessFromEndpoint, type RiverFullness } from '../riverFullness.ts';
import { fallbackRandomStreams, randomFrom, shuffleArray, type RandomStreams } from '../worldRandom.ts';
import {
  createInitialRiverSectors, edgeKey, getHexCornerPoints, getLakesForRegion, getNextLakeIdFromTerrain,
  getSeaHexKeys, getSeaVertexKeysFromSeaKeys, isLakeHex, parseHexKey, type HexTerrainData
} from './generation.ts';
import {
  appendRiverPathSector, buildUsedRiverEdges, prependRiverPathSector
} from './regionCompletion.ts';
import {
  buildConnectorSplitForFullnessDrop, canConnectIncomingToOutgoingByRegionHeight, connectIncomingTributariesToMainPath,
  connectRemainingIncomingRiversForRegion as connectRemainingIncomingRiversForRegionCore,
  connectRemainingOutgoingRiversForRegion as connectRemainingOutgoingRiversForRegionCore,
  findBestPathFromLakeToOutgoingEndpoint, findBestPathFromSourceToOutgoingEndpoint as findBestPathFromSourceToOutgoingEndpointCore,
  findRiverEndpointsTouchingRegion as findRiverEndpointsTouchingRegionCore,
  getOutgoingInteriorConnectorFullness, getRiverDownstreamFullness, lakeHasRiverConnection,
  mergeRiversWithConnector as mergeRiversWithConnectorCore, selectThroughRiverConnector,
  validateNoDuplicateRiverEdges as validateNoDuplicateRiverEdgesCore, validateRiverContinuity as validateRiverContinuityCore,
  validateRiverDirection as validateRiverDirectionCore, wouldCreateRiverDrainageCycle as wouldCreateRiverDrainageCycleCore,
  type ConnectionDiagnostics, type RiverConnectorSplit, type RiverEndpointTouch
} from './regionConnections.ts';
import {
  buildRiverGraphForRegion as buildRiverGraphForRegionCore, buildRiverPathViaControlPoints as buildRiverPathViaControlPointsCore,
  findBestConnectorPathBetweenRiverEndpoints as findBestConnectorPathBetweenRiverEndpointsCore,
  findBestFreeRiverPathFromEndpoints as findBestFreeRiverPathFromEndpointsCore,
  findBestFreeRiverPathToAnyTarget as findBestFreeRiverPathToAnyTargetCore, findRiverPath as findRiverPathCore,
  getCandidateBoundaryVerticesForRegion, getNeighborRiverVertices, getRegionExteriorVertices,
  getRiverPathEdgeKeys as getRiverPathEdgeKeysCore, getRiverSlopeProjection, getRiverSlopeVector, getRiversForHex,
  hasDuplicateEdgeKeys, riverPathAvoidsOccupiedVertices, riverPathTouchesCenterHex, uniqueHexes,
  validateRiverPathViaControlPoints as validateRiverPathViaControlPointsCore, vertexTouchesAnyHex, type RiverGraph, type RiverGraphNode
} from './regionGeometry.ts';
import {
  chooseRiverFullnessFromAdjacentSectors, getMountainInteriorSourceVertices, getNewRiverFullnessForHeight,
  getRegionSharedVertices, getRiverEndpointSectorFullness, getRiversForRegion, getRiverVertexDistance,
  prepareNewRegionRiver, riverPathTouchesCenterHexVertex
} from './regionSource.ts';

type RiverSlopeInfo = NonNullable<Parameters<typeof getRiverSlopeVector>[0]>;
type RiverStartMode = NonNullable<River['controlPoints']>['startMode'];
type Region = {
  id: number;
  hexes: AxialHex[];
  centerHex: AxialHex;
  heightLevel: RegionHeightLevel;
  sizeCategory: 'tract' | 'locality' | 'small_region' | 'region' | 'large_region' | 'land' | 'vast_land';
  biomeLandType: 'settled' | 'wild';
  generationMode?: 'classic' | 'mythic';
  riverSlope?: RiverSlopeInfo;
  isCoastal?: boolean;
};
type RiverGenerationResult = { success: true; rivers: River[] } | { success: false; rivers: River[]; reason: string };
type Profile = <T extends (...args: any[]) => any>(label: string, operation: T) => T;

function hexDistance(a: AxialHex, b: AxialHex): number {
  const x1 = a.q;
  const z1 = a.r;
  const y1 = -x1 - z1;
  const x2 = b.q;
  const z2 = b.r;
  const y2 = -x2 - z2;
  return Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2), Math.abs(z1 - z2));
}

type RiverConnectionType = 'start' | 'end';

type RiverConnection = {
  riverId: number;
  type: RiverConnectionType;
  vertex: RiverVertex;
};

type RiverControlPoints = {
  startVertex: RiverVertex;
  middlePurpleVertex?: RiverVertex;
  endVertex: RiverVertex;
  startMode: RiverStartMode;
  endMode?: 'existing river endpoint' | 'red vertex';
};

type MinorRiverGenerationReason =
  | 'wrong_region_size'
  | 'wrong_height'
  | 'no_start_candidates'
  | 'no_valid_first_edge'
  | 'no_valid_path'
  | 'reached_lake'
  | 'max_length_reached'
  | 'ok';

type MinorRiverBuildResult = {
  path: RiverVertex[];
  reason: Extract<MinorRiverGenerationReason, 'reached_lake' | 'max_length_reached' | 'ok'>;
  reachedLake: boolean;
};

type EdgeTributaryGenerationReason =
  | 'not_edge_size'
  | 'height_not_supported'
  | 'no_candidate_start_vertices'
  | 'no_outgoing_rivers'
  | 'no_valid_path'
  | 'invalid_result'
  | 'ok';

function getTributaryRiverFullnessForHeight(heightLevel: RegionHeightLevel): RiverFullness {
  if (heightLevel === 1) return 2;
  if (heightLevel === 2) return 1;
  return 1;
}

function getRegionHexesTouchingVertex(vertex: RiverVertex, region: Region): AxialHex[] {
  return region.hexes.filter((hex) => getHexCornerPoints(hex).some((corner) => corner.key === vertex.key));
}

function orderRiverSlopeVertices(
  vertices: RiverVertex[],
  riverSlope: RiverSlopeInfo | undefined,
  flowPosition: 'downstream' | 'upstream'
): RiverVertex[] {
  const vector = getRiverSlopeVector(riverSlope);
  if (!vector) return [...vertices];

  return [...vertices].sort((a, b) => {
    const scoreA = a.x * vector.x + a.y * vector.y;
    const scoreB = b.x * vector.x + b.y * vector.y;
    return flowPosition === 'downstream'
      ? scoreB - scoreA
      : scoreA - scoreB;
  });
}

function reverseRiverPath(vertexPath: RiverVertex[]): RiverVertex[] {
  return [...vertexPath].reverse().map((vertex) => ({ ...vertex }));
}

function findRiverConnectionByStartVertex(rivers: River[], startVertex: RiverVertex): RiverConnection | null {
  for (const river of rivers) {
    if (!river.vertexPath || river.vertexPath.length < 1) continue;
    const firstVertex = river.vertexPath[0];
    const lastVertex = river.vertexPath[river.vertexPath.length - 1];
    if (lastVertex?.key === startVertex.key) return { riverId: river.id, type: 'end', vertex: lastVertex };
    if (firstVertex?.key === startVertex.key) return { riverId: river.id, type: 'start', vertex: firstVertex };
  }
  return null;
}

function getHexCenterDistanceToVertex(hex: AxialHex, vertex: RiverVertex): number {
  const center = toPixel(hex.q, hex.r);
  const dx = center.x - vertex.x;
  const dy = center.y - vertex.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function riverTouchesCenterHexArea(river: River, centerHex: AxialHex, riverGraph: RiverGraph): boolean {
  return riverPathTouchesCenterHex(river.vertexPath, centerHex, riverGraph)
    || riverPathTouchesCenterHexVertex(river.vertexPath, centerHex);
}

function getCandidateHexesNearestToSea(
  candidateHexes: AxialHex[],
  hexTerrainByKey: Map<string, HexTerrainData>
): AxialHex[] {
  if (candidateHexes.length === 0) return [];
  const seaHexes = Array.from(getSeaHexKeys(hexTerrainByKey)).map(parseHexKey);
  if (seaHexes.length === 0) return candidateHexes;
  const distanceToNearestSea = (candidate: AxialHex): number => Math.min(
    ...seaHexes.map((seaHex) => hexDistance(candidate, seaHex))
  );
  const minDistance = Math.min(...candidateHexes.map(distanceToNearestSea));
  return candidateHexes.filter((candidate) => distanceToNearestSea(candidate) === minDistance);
}

function getCoastalRiverEndpointHexes(
  region: Region,
  candidateHexes: AxialHex[],
  hexTerrainByKey: Map<string, HexTerrainData>
): AxialHex[] {
  if (!region.isCoastal) return [];
  // Для прибрежного региона устье ищем только среди сухопутных/пустых
  // кандидатных гексов: река не должна сразу завершаться в уже существующем
  // морском гексе. При этом сохраняем приоритет кандидатов, ближайших к морю.
  return getCandidateHexesNearestToSea(candidateHexes, hexTerrainByKey);
}

function getCandidateEndpointVerticesForRegion(
  candidateVertices: RiverVertex[],
  riverGraph: RiverGraph
): RiverVertex[] {
  // A river may enter/leave an ungenerated candidate only through a "gate"
  // vertex: one incident edge continues inside the current region, while the
  // other two incident region edges are the shared boundary with candidate
  // hexes. This keeps river endpoints at candidate corners that can naturally
  // continue after the candidate becomes a generated region.
  const endpointVertices = candidateVertices.filter((vertex) => {
    const node = riverGraph.nodes.get(vertex.key);
    if (!node?.isCandidateBoundaryVertex) return false;
    const insideRegionEdgeCount = node.regionIncidentEdgeKeys.filter((edgeKey) => (
      riverGraph.edges.get(edgeKey)?.isInsideRegionEdge
    )).length;
    return insideRegionEdgeCount === 1 && node.candidateBoundaryIncidentEdgeKeys.length === 2;
  });

  return endpointVertices;
}

export function getExistingRiverEndpointVerticesInRegion(rivers: River[], riverGraph: RiverGraph): RiverVertex[] {
  const endpointKeys = new Set<string>();
  for (const river of rivers) {
    if (!river.vertexPath || river.vertexPath.length < 1) continue;
    const firstVertex = river.vertexPath[0];
    const lastVertex = river.vertexPath[river.vertexPath.length - 1];
    if (firstVertex) endpointKeys.add(firstVertex.key);
    if (lastVertex) endpointKeys.add(lastVertex.key);
  }
  const vertices: RiverVertex[] = [];
  for (const node of riverGraph.nodes.values()) {
    if (!endpointKeys.has(node.key)) continue;
    if (!node.isRegionBoundaryVertex) continue;
    vertices.push({ key: node.key, x: node.x, y: node.y });
  }
  return vertices;
}

function getMinimumMountainRiverCountForRegion(region: Region): number {
  if (region.heightLevel !== 3) return 0;
  if (region.sizeCategory === 'locality' || region.sizeCategory === 'small_region') return 1;
  if (region.sizeCategory === 'region' || region.sizeCategory === 'large_region') return 2;
  return 3;
}

export function addLakeAroundRiverSplitVertex(
  region: Region,
  splitVertex: RiverVertex,
  lakeHexCount: number,
  terrainMap: Map<string, HexTerrainData>, rng: RandomStreams = fallbackRandomStreams,
  generationLog?: ConnectionDiagnostics
): { lakeId: number; hexes: AxialHex[] } | null {
  const targetHexCount = Math.max(1, lakeHexCount);
  const availableRegionHexes = region.hexes.filter((hex) => !isLakeHex(hex, terrainMap));
  if (availableRegionHexes.length === 0) return null;

  const lakeId = getNextLakeIdFromTerrain(terrainMap);
  const splitVertexTouchingHexes = availableRegionHexes.filter((hex) => getHexCornerPoints(hex).some((corner) => corner.key === splitVertex.key));
  if (!splitVertexTouchingHexes.length || availableRegionHexes.length < targetHexCount) return null;
  const seedHexes = splitVertexTouchingHexes;
  const seedHex = randomFrom(seedHexes, rng);
  const regionHexByKey = new Map(availableRegionHexes.map((hex) => [hexKey(hex), hex]));
  const seedKey = hexKey(seedHex);
  const selectedKeys = new Set<string>([seedKey]);

  // Расстояние гекс→вершина статично: считаем один раз, а не в компараторе каждого шага.
  const distByKey = new Map<string, number>();
  for (const hex of availableRegionHexes) distByKey.set(hexKey(hex), getHexCenterDistanceToVertex(hex, splitVertex));

  // Фронтир ведём инкрементально в порядке ПЕРВОГО ОБНАРУЖЕНИЯ. Раньше фронтир каждый шаг
  // пересобирался flatMap-ом по всем выбранным и полностью пересортировывался (O(target²·log)).
  // Порядок обнаружения совпадает с порядком первого вхождения в прежнем flatMap (выбранные
  // раскрываются в порядке добавления, соседи — в фиксированном порядке), поэтому выбор
  // «ближайший к вершине, при равенстве — раньше обнаруженный» идентичен прежнему
  // frontier.sort(byDist)[0] со стабильной сортировкой.
  const frontierOrder: string[] = [];
  const frontierSet = new Set<string>();
  const expandFrontier = (hex: AxialHex) => {
    for (const neighbor of getHexNeighbors(hex)) {
      const neighborKey = hexKey(neighbor);
      if (!regionHexByKey.has(neighborKey)) continue;
      if (selectedKeys.has(neighborKey) || frontierSet.has(neighborKey)) continue;
      frontierSet.add(neighborKey);
      frontierOrder.push(neighborKey);
    }
  };
  expandFrontier(seedHex);

  while (selectedKeys.size < targetHexCount && selectedKeys.size < availableRegionHexes.length) {
    // Первый (в порядке обнаружения) невыбранный фронтир-гекс с минимальным расстоянием.
    let nextKey: string | undefined;
    let bestDist = Infinity;
    for (const key of frontierOrder) {
      if (selectedKeys.has(key)) continue;
      const dist = distByKey.get(key)!;
      if (dist < bestDist) {
        bestDist = dist;
        nextKey = key;
      }
    }

    if (nextKey === undefined) break;
    selectedKeys.add(nextKey);
    const nextHex = regionHexByKey.get(nextKey);
    if (nextHex) expandFrontier(nextHex);
  }

  const lakeHexes = Array.from(selectedKeys)
    .map((key) => regionHexByKey.get(key))
    .filter((hex): hex is AxialHex => Boolean(hex));
  if (lakeHexes.length < targetHexCount) return null;
  for (const hex of lakeHexes) {
    terrainMap.set(hexKey(hex), { terrainOverride: 'lake', lakeId });
  }

  generationLog?.detail('Created river fullness drop lake', {
    regionId: region.id,
    lakeId,
    requestedLakeHexCount: targetHexCount,
    actualLakeHexCount: lakeHexes.length,
    splitVertexKey: splitVertex.key,
  });

  return { lakeId, hexes: lakeHexes };
}

export function createRegionRiverGenerator(generationLog?: ConnectionDiagnostics, profile: Profile = (_label, operation) => operation) {
  const findBestPathFromSourceToOutgoingEndpoint = profile("  ↳ findBestPathFromSourceToOutgoingEndpoint", findBestPathFromSourceToOutgoingEndpointCore);
  const findBestConnectorPathBetweenRiverEndpoints = profile("  ↳ findBestConnectorPathBetweenRiverEndpoints", findBestConnectorPathBetweenRiverEndpointsCore);
  const findBestFreeRiverPathFromEndpoints = profile("  ↳ findBestFreeRiverPathFromEndpoints", findBestFreeRiverPathFromEndpointsCore);
  const validateRiverPathViaControlPoints = profile("  ↳ validateRiverPathViaControlPoints", validateRiverPathViaControlPointsCore);
  const findBestFreeRiverPathToAnyTarget = profile("  ↳ findBestFreeRiverPathToAnyTarget", findBestFreeRiverPathToAnyTargetCore);
  const buildRiverGraphForRegion = profile("  ↳ buildRiverGraphForRegion", buildRiverGraphForRegionCore);
  const buildRiverPathViaControlPoints = profile("  ↳ buildRiverPathViaControlPoints", buildRiverPathViaControlPointsCore);
  const findRiverPath = profile("findRiverPath", findRiverPathCore);
  const findRiverEndpointsTouchingRegion = profile("findRiverEndpointsTouchingRegion", findRiverEndpointsTouchingRegionCore);
  const connectRemainingIncomingRiversForRegion = profile("    ↳↳ connectRemainingIncomingRiversForRegion", connectRemainingIncomingRiversForRegionCore);
  const connectRemainingOutgoingRiversForRegion = profile("    ↳↳ connectRemainingOutgoingRiversForRegion", connectRemainingOutgoingRiversForRegionCore);
  const ensureCentralAdjacentLakeWhenNoRiverTouchesCenter = profile("    ↳↳ ensureCentralAdjacentLakeWhenNoRiverTouchesCenter", ensureCentralAdjacentLakeWhenNoRiverTouchesCenterImpl);
  const ensureMinimumMountainRiversForRegion = profile("    ↳↳ ensureMinimumMountainRiversForRegion", ensureMinimumMountainRiversForRegionImpl);
  const finalizeRiverGenerationForRegion = profile("  ↳ finalizeRiverGenerationForRegion", finalizeRiverGenerationForRegionImpl);
  const tryAddEdgeMinorTributaryRiver = profile("  ↳ tryAddEdgeMinorTributaryRiver", tryAddEdgeMinorTributaryRiverImpl);
  const tryAddSmallTributaryRiver = profile("    ↳↳ tryAddSmallTributaryRiver", tryAddSmallTributaryRiverImpl);
  const getRiverPathEdgeKeys = profile("  ↳ getRiverPathEdgeKeys", getRiverPathEdgeKeysCore);
  const mergeRiversWithConnector = profile("  ↳ mergeRiversWithConnector", mergeRiversWithConnectorCore);
  const wouldCreateRiverDrainageCycle = profile("  ↳ wouldCreateRiverDrainageCycle", wouldCreateRiverDrainageCycleCore);
  const validateNoDuplicateRiverEdges = profile("  ↳ validateNoDuplicateRiverEdges", (value: River[]) => validateNoDuplicateRiverEdgesCore(value, generationLog));
  const validateRiverDirection = profile("  ↳ validateRiverDirection", (value: River) => validateRiverDirectionCore(value, generationLog));
  const validateRiverContinuity = profile("  ↳ validateRiverContinuity", (value: River) => validateRiverContinuityCore(value, generationLog));

  function buildMinimumMountainRiverPath(
    sourceVertices: RiverVertex[],
    endVertices: RiverVertex[],
    riverGraph: RiverGraph,
    usedRiverEdges: Set<string>,
    occupiedVertexKeys: Set<string> = new Set()
  ): RiverVertex[] | null {
    for (const sourceVertex of sourceVertices) {
      for (const endVertex of endVertices) {
        if (sourceVertex.key === endVertex.key) continue;
        const sourceNode = riverGraph.nodes.get(sourceVertex.key);
        const endNode = riverGraph.nodes.get(endVertex.key);
        if (!sourceNode || !endNode) continue;

        const path = findRiverPath(sourceNode, endNode, riverGraph, usedRiverEdges)
          .map((node) => ({ key: node.key, x: node.x, y: node.y }));
        if (path.length < 2) continue;
        if (path[0].key !== sourceVertex.key || path[path.length - 1].key !== endVertex.key) continue;
        if (new Set(path.map((vertex) => vertex.key)).size !== path.length) continue;
        const pathEdgeKeys = getRiverPathEdgeKeys(path, riverGraph);
        if (!pathEdgeKeys) continue;
        if (hasDuplicateEdgeKeys(pathEdgeKeys)) continue;
        if (pathEdgeKeys.some((edgeKey) => usedRiverEdges.has(edgeKey))) continue;
        if (!riverPathAvoidsOccupiedVertices(path, occupiedVertexKeys)) continue;

        return path;
      }
    }

    return null;
  }

  function hasMountainOutgoingRiverWithFullness(
    region: Region,
    rivers: River[],
    riverGraph: RiverGraph,
    allowedFullnesses: Set<RiverFullness>
  ): boolean {
    if (region.heightLevel !== 3) return false;

    return findRiverEndpointsTouchingRegion(rivers, riverGraph).some((endpoint) => {
      if (endpoint.endpointType !== 'start') return false;
      const river = rivers.find((item) => item.id === endpoint.riverId);
      return river ? allowedFullnesses.has(getRiverEndpointSectorFullness(river, endpoint.vertex.key)) : false;
    });
  }

  function hasFullnessTwoOrThreeMountainOutgoingRiver(
    region: Region,
    rivers: River[],
    riverGraph: RiverGraph
  ): boolean {
    return hasMountainOutgoingRiverWithFullness(region, rivers, riverGraph, new Set<RiverFullness>([2, 3]));
  }

  function tryAddEdgeMinorTributaryRiverImpl(
    region: Region,
    terrainMap: Map<string, HexTerrainData>,
    riverGraph: RiverGraph,
    rivers: River[],
    candidateHexes: AxialHex[],
    riverSlope?: RiverSlopeInfo, rng: RandomStreams = fallbackRandomStreams
  ): River[] {
    let candidateStartCount = 0;
    let outgoingRiverCount = 0;
    let selectedTargetRiverId: number | null = null;

    const logGeneration = ({
      built,
      reason,
      pathLength,
    }: {
      built: boolean;
      reason: EdgeTributaryGenerationReason;
      pathLength: number;
    }) => {
      generationLog?.detail('Edge tributary generation', {
        regionId: region.id,
        sizeCategory: region.sizeCategory,
        heightLevel: region.heightLevel,
        candidateStartCount,
        outgoingRiverCount,
        selectedTargetRiverId,
        built,
        reason,
        pathLength,
      });
    };

    try {
      const hasMountainFullnessTwoOrThreeOutgoingRiver = hasFullnessTwoOrThreeMountainOutgoingRiver(region, rivers, riverGraph);
      const supportsEdgeTributary = region.sizeCategory === 'large_region'
        || region.sizeCategory === 'land'
        || region.sizeCategory === 'vast_land'
        || hasMountainFullnessTwoOrThreeOutgoingRiver;
      if (!supportsEdgeTributary) {
        logGeneration({ built: false, reason: 'not_edge_size', pathLength: 0 });
        return rivers;
      }
      if (!(region.heightLevel === 1 || region.heightLevel === 2 || hasMountainFullnessTwoOrThreeOutgoingRiver)) {
        logGeneration({ built: false, reason: 'height_not_supported', pathLength: 0 });
        return rivers;
      }

      const candidateBoundaryVertices = getCandidateBoundaryVerticesForRegion(region.hexes, candidateHexes);
      const candidateBoundaryVertexKeys = new Set(candidateBoundaryVertices.map((vertex) => vertex.key));
      const usedRiverEdges = buildUsedRiverEdges(rivers);
      const regionRivers = getRiversForRegion(region, rivers);
      const existingRiverVertexKeys = new Set(rivers.flatMap((river) => river.vertexPath.map((vertex) => vertex.key)));
      // Предпосчёт: ключи вершин, касающихся любого кандидатного гекса.
      // vertexTouchesAnyHex(v, candidateHexes) == candidateTouchingVertexKeys.has(v.key),
      // но за O(1) вместо скана всех candidateHexes на каждого соседа в BFS.
      // RNG и порядок путей не затрагиваются — результат побайтно тот же.
      const candidateTouchingVertexKeys = new Set<string>();
      for (const hex of candidateHexes) {
        for (const corner of getHexCornerPoints(hex)) candidateTouchingVertexKeys.add(corner.key);
      }
      const hasFreeInteriorStep = (vertex: RiverVertex): boolean => {
        const node = riverGraph.nodes.get(vertex.key);
        if (!node) return false;
        return node.incidentEdgeKeys.some((incidentEdgeKey) => {
          const graphEdge = riverGraph.edges.get(incidentEdgeKey);
          if (!graphEdge?.isInsideRegionEdge) return false;
          if (usedRiverEdges.has(graphEdge.key)) return false;
          const nextNode = graphEdge.a.key === vertex.key ? graphEdge.b : graphEdge.a;
          if (existingRiverVertexKeys.has(nextNode.key)) return false;
          return true;
        });
      };

      const startCandidatesByKey = new Map<string, RiverVertex>();
      for (const vertex of candidateBoundaryVertices) {
        if (startCandidatesByKey.has(vertex.key)) continue;
        if (!riverGraph.nodes.has(vertex.key)) continue;
        if (!candidateBoundaryVertexKeys.has(vertex.key)) continue;
        if (existingRiverVertexKeys.has(vertex.key)) continue;
        if (!hasFreeInteriorStep(vertex)) continue;
        startCandidatesByKey.set(vertex.key, vertex);
      }
      const startCandidates = Array.from(startCandidatesByKey.values());
      candidateStartCount = startCandidates.length;

      if (startCandidates.length === 0) {
        logGeneration({ built: false, reason: 'no_candidate_start_vertices', pathLength: 0 });
        return rivers;
      }

      const riverTouchesCandidateExit = (river: River): boolean => {
        if (river.vertexPath.some((vertex) => candidateBoundaryVertexKeys.has(vertex.key))) return true;
        const riverEdgeKeys = getRiverPathEdgeKeys(river.vertexPath, riverGraph);
        if (!riverEdgeKeys) return false;
        return riverEdgeKeys.some((riverEdgeKey) => riverGraph.edges.get(riverEdgeKey)?.isCandidateBoundaryEdge);
      };

      const outgoingEndpointByRiverId = new Map<number, RiverEndpointTouch>();
      for (const endpoint of findRiverEndpointsTouchingRegion(rivers, riverGraph)) {
        if (endpoint.endpointType !== 'start') continue;
        if (!outgoingEndpointByRiverId.has(endpoint.riverId)) outgoingEndpointByRiverId.set(endpoint.riverId, endpoint);
      }
      const getMountainOutgoingEndpointFullness = (river: River): RiverFullness | null => {
        const endpoint = outgoingEndpointByRiverId.get(river.id);
        return endpoint ? getRiverEndpointSectorFullness(river, endpoint.vertex.key) : null;
      };
      const riverIsRequiredMountainOutgoing = (river: River): boolean => {
        if (!hasMountainFullnessTwoOrThreeOutgoingRiver) return true;
        const fullness = getMountainOutgoingEndpointFullness(river);
        return fullness === 2 || fullness === 3;
      };

      const outgoingRivers = regionRivers
        .filter(riverTouchesCandidateExit)
        .filter(riverIsRequiredMountainOutgoing)
        .sort((a, b) => (getMountainOutgoingEndpointFullness(b) ?? 0) - (getMountainOutgoingEndpointFullness(a) ?? 0) || a.id - b.id);
      outgoingRiverCount = outgoingRivers.length;

      // Prefer a real downstream/outgoing river, but do not treat its absence as a
      // hard veto for minor tributaries. The slope pass is only a preference: when
      // there is no stream-flow continuation in the region, a tributary may still
      // be drawn down the inferred slope into any existing regional river.
      const fallbackTargetRivers = regionRivers
        .filter(riverIsRequiredMountainOutgoing)
        .sort((a, b) => (getMountainOutgoingEndpointFullness(b) ?? 0) - (getMountainOutgoingEndpointFullness(a) ?? 0) || a.id - b.id);
      const targetRivers = outgoingRivers.length > 0 ? outgoingRivers : fallbackTargetRivers;
      const selectedTargetRiver = targetRivers[0] ?? null;
      selectedTargetRiverId = selectedTargetRiver?.id ?? null;

      if (!selectedTargetRiver) {
        logGeneration({ built: false, reason: 'no_outgoing_rivers', pathLength: 0 });
        return rivers;
      }

      const selectedTargetVertices = selectedTargetRiver.vertexPath.filter((vertex) => riverGraph.nodes.has(vertex.key));
      const trimPathAtFirstExistingRiverVertex = (path: RiverVertex[]): RiverVertex[] => {
        for (let i = 1; i < path.length; i += 1) {
          if (existingRiverVertexKeys.has(path[i].key)) return path.slice(0, i + 1);
        }
        return path;
      };

      const validateEdgeTributaryPath = (path: RiverVertex[]): boolean => {
        if (path.length < 2) return false;
        if (!candidateBoundaryVertexKeys.has(path[0].key)) return false;
        if (existingRiverVertexKeys.has(path[0].key)) return false;
        const terminalVertex = path[path.length - 1];
        if (candidateTouchingVertexKeys.has(terminalVertex.key)) return false;
        if (!existingRiverVertexKeys.has(terminalVertex.key)) return false;
        if (path.length === 2) return false;
        if (path[0].key === terminalVertex.key) return false;
        if (new Set(path.map((vertex) => vertex.key)).size !== path.length) return false;
        if (path.slice(0, -1).some((vertex) => existingRiverVertexKeys.has(vertex.key))) return false;
        const pathEdgeKeys = getRiverPathEdgeKeys(path, riverGraph);
        if (!pathEdgeKeys) return false;
        if (hasDuplicateEdgeKeys(pathEdgeKeys)) return false;
        if (pathEdgeKeys.some((pathEdgeKey) => usedRiverEdges.has(pathEdgeKey))) return false;
        if (pathEdgeKeys.length === 1) return false;
        return true;
      };

      const findEdgeTributaryPathToTargetRiver = (startVertex: RiverVertex): RiverVertex[] | null => {
        const targetVertexKeys = new Set(selectedTargetVertices.map((vertex) => vertex.key));
        const maxEdgeCount = Math.max(8, Math.min(24, region.hexes.length));
        let bestPath: RiverVertex[] | null = null;
        const queue: RiverVertex[][] = [[startVertex]];

        for (let queueIndex = 0; queueIndex < queue.length; queueIndex += 1) {
          const path = queue[queueIndex];
          if (!path) break;
          const current = path[path.length - 1];
          const segmentCount = path.length - 1;

          if (segmentCount >= 2 && targetVertexKeys.has(current.key)) {
            const trimmedPath = trimPathAtFirstExistingRiverVertex(path);
            if (validateEdgeTributaryPath(trimmedPath)) {
              if (!bestPath) {
                bestPath = trimmedPath;
              } else {
                const currentProjection = getRiverSlopeProjection(trimmedPath[trimmedPath.length - 1], riverSlope);
                const bestProjection = getRiverSlopeProjection(bestPath[bestPath.length - 1], riverSlope);
                if (currentProjection !== null && bestProjection !== null) {
                  if (currentProjection > bestProjection + 0.001 || (Math.abs(currentProjection - bestProjection) < 0.001 && trimmedPath.length < bestPath.length)) bestPath = trimmedPath;
                } else if (trimmedPath.length < bestPath.length) bestPath = trimmedPath;
              }
              continue;
            }
          }

          if (segmentCount >= maxEdgeCount) continue;

          const pathVertexKeys = new Set(path.map((vertex) => vertex.key));
          const pathEdgeKeys = new Set<string>();
          for (let index = 1; index < path.length; index += 1) pathEdgeKeys.add(edgeKey(path[index - 1], path[index]));

          const nextVertices = orderRiverSlopeVertices(
            shuffleArray(getNeighborRiverVertices(current, riverGraph), rng),
            riverSlope,
            'downstream'
          );
          for (const nextVertex of nextVertices) {
            if (pathVertexKeys.has(nextVertex.key)) continue;
            const nextEdgeKey = edgeKey(current, nextVertex);
            const graphEdge = riverGraph.edges.get(nextEdgeKey);
            if (!graphEdge?.isInsideRegionEdge) continue;
            if (usedRiverEdges.has(nextEdgeKey) || pathEdgeKeys.has(nextEdgeKey)) continue;
            if (existingRiverVertexKeys.has(nextVertex.key) && !targetVertexKeys.has(nextVertex.key)) continue;
            if (candidateTouchingVertexKeys.has(nextVertex.key) && !targetVertexKeys.has(nextVertex.key)) continue;
            queue.push([...path, nextVertex]);
          }
        }

        return bestPath;
      };

      for (const startVertex of orderRiverSlopeVertices(shuffleArray(startCandidates, rng), riverSlope, 'upstream')) {
        const path = findEdgeTributaryPathToTargetRiver(startVertex);
        if (!path) continue;

        const nextRiverId = Math.max(0, ...rivers.map((river) => river.id)) + 1;
        const newRiver: River = {
          id: nextRiverId,
          regionId: region.id,
          vertexPath: path,
          sectors: createInitialRiverSectors(nextRiverId, path, getTributaryRiverFullnessForHeight(region.heightLevel), {}, region.id),
        };
        const nextRivers = [...rivers, newRiver];
        validateRiverDirection(newRiver);
        if (!validateRiverContinuity(newRiver)) {
          logGeneration({ built: false, reason: 'invalid_result', pathLength: newRiver.vertexPath.length });
          return rivers;
        }
        const newRiverEdgeKeys = getRiverPathEdgeKeys(newRiver.vertexPath, riverGraph);
        if (!newRiverEdgeKeys || newRiverEdgeKeys.some((pathEdgeKey) => usedRiverEdges.has(pathEdgeKey)) || hasDuplicateEdgeKeys(newRiverEdgeKeys)) {
          logGeneration({ built: false, reason: 'invalid_result', pathLength: newRiver.vertexPath.length });
          return rivers;
        }
        validateNoDuplicateRiverEdges(nextRivers);
        logGeneration({ built: true, reason: 'ok', pathLength: newRiver.vertexPath.length });
        return nextRivers;
      }

      logGeneration({ built: false, reason: 'no_valid_path', pathLength: 0 });
      return rivers;
    } catch (error) {
      // Constraint rejections return normally; an exception is a programming error.
      throw error;
    }
  }

  function tryAddSmallTributaryRiverImpl(
    region: Region,
    terrainMap: Map<string, HexTerrainData>,
    riverGraph: RiverGraph,
    rivers: River[],
    candidateHexes: AxialHex[],
    riverSlope?: RiverSlopeInfo, rng: RandomStreams = fallbackRandomStreams
  ): River[] {
    const maxSegmentCount = 6;
    const logGeneration = ({
      startCandidates,
      built,
      reason,
      segmentCount,
      reachedLake,
      targetLakeWasFree,
    }: {
      startCandidates: number;
      built: boolean;
      reason: MinorRiverGenerationReason;
      segmentCount: number;
      reachedLake: boolean;
      targetLakeWasFree: boolean;
    }) => {
      generationLog?.detail('Minor river generation', {
        regionId: region.id,
        sizeCategory: region.sizeCategory,
        heightLevel: region.heightLevel,
        startCandidates,
        built,
        reason,
        segmentCount,
        reachedLake,
        reversedForFlowDirection: true,
        targetLakeWasFree,
      });
    };

    try {
      const hasMountainFullnessTwoOrThreeOutgoingRiver = hasFullnessTwoOrThreeMountainOutgoingRiver(region, rivers, riverGraph);
      if (region.sizeCategory === 'large_region' || region.sizeCategory === 'land' || region.sizeCategory === 'vast_land') {
        return tryAddEdgeMinorTributaryRiver(region, terrainMap, riverGraph, rivers, candidateHexes, riverSlope, rng);
      }
      const supportsInteriorTributary = region.sizeCategory === 'locality'
        || region.sizeCategory === 'small_region'
        || region.sizeCategory === 'region'
        || hasMountainFullnessTwoOrThreeOutgoingRiver;
      if (!supportsInteriorTributary) {
        logGeneration({ startCandidates: 0, built: false, reason: 'wrong_region_size', segmentCount: 0, reachedLake: false, targetLakeWasFree: false });
        return rivers;
      }
      const regionRivers = getRiversForRegion(region, rivers);
      if (!(region.heightLevel === 1 || region.heightLevel === 2 || hasMountainFullnessTwoOrThreeOutgoingRiver)) {
        logGeneration({ startCandidates: 0, built: false, reason: 'wrong_height', segmentCount: 0, reachedLake: false, targetLakeWasFree: false });
        return rivers;
      }
      const tryMountainEdgeFallback = (): River[] => {
        if (!hasMountainFullnessTwoOrThreeOutgoingRiver) return rivers;
        return tryAddEdgeMinorTributaryRiver(region, terrainMap, riverGraph, rivers, candidateHexes, riverSlope, rng);
      };

      const existingRiverVertexKeys = new Set(regionRivers.flatMap((river) => river.vertexPath.map((v) => v.key)));
      const existingRiverEdgeKeys = buildUsedRiverEdges(rivers);
      const freeLakeVertexKeys = new Set<string>();
      const connectedLakeVertexKeys = new Set<string>();
      for (const lake of getLakesForRegion(region, terrainMap)) {
        const exteriorVertices = getRegionExteriorVertices(lake.hexes);
        const targetVertexKeys = lakeHasRiverConnection(lake.hexes, rivers) ? connectedLakeVertexKeys : freeLakeVertexKeys;
        for (const vertex of exteriorVertices) targetVertexKeys.add(vertex.key);
      }

      const graphNodeFor = (vertex: RiverVertex): RiverGraphNode | undefined => riverGraph.nodes.get(vertex.key);
      const isCandidateAdjacentVertex = (vertex: RiverVertex): boolean => (
        vertexTouchesAnyHex(vertex, candidateHexes)
        || Boolean(graphNodeFor(vertex)?.isCandidateBoundaryVertex)
      );
      const isRegionPerimeterVertex = (vertex: RiverVertex): boolean => (
        !graphNodeFor(vertex)
        || Boolean(graphNodeFor(vertex)?.isRegionBoundaryVertex)
        || getRegionHexesTouchingVertex(vertex, region).length < 3
      );
      // Мемоизация: предикат зависит только от vertex.key при фиксированных
      // region/candidateHexes/graph (в пределах вызова они не меняются). Раньше он
      // пересчитывался тысячи раз для одних и тех же вершин, каждый раз сканируя все
      // гексы региона. Кэш возвращает те же значения — путь/реки/карта идентичны.
      const forbiddenInteriorVertexCache = new Map<string, boolean>();
      const isForbiddenInteriorVertex = (vertex: RiverVertex): boolean => {
        const cached = forbiddenInteriorVertexCache.get(vertex.key);
        if (cached !== undefined) return cached;
        const result = (
          !graphNodeFor(vertex)
          || isRegionPerimeterVertex(vertex)
          || isCandidateAdjacentVertex(vertex)
        );
        forbiddenInteriorVertexCache.set(vertex.key, result);
        return result;
      };
      const isFreeLakeVertex = (vertex: RiverVertex): boolean => freeLakeVertexKeys.has(vertex.key);
      const isConnectedLakeVertex = (vertex: RiverVertex): boolean => connectedLakeVertexKeys.has(vertex.key);
      const isValidNextVertex = (vertex: RiverVertex, pathVertexKeys: Set<string>): boolean => {
        if (isForbiddenInteriorVertex(vertex)) return false;
        if (existingRiverVertexKeys.has(vertex.key)) return false;
        if (isConnectedLakeVertex(vertex)) return false;
        if (pathVertexKeys.has(vertex.key)) return false;
        return true;
      };
      const isValidEdge = (from: RiverVertex, to: RiverVertex, pathEdgeKeys: Set<string>): boolean => {
        const key = edgeKey(from, to);
        const graphEdge = riverGraph.edges.get(key);
        if (!graphEdge?.isInsideRegionEdge) return false;
        if (existingRiverEdgeKeys.has(key)) return false;
        if (pathEdgeKeys.has(key)) return false;
        return true;
      };
      const distanceToNearestLake = (vertex: RiverVertex): number => {
        if (freeLakeVertexKeys.size === 0) return Number.POSITIVE_INFINITY;
        let min = Number.POSITIVE_INFINITY;
        for (const lakeKey of freeLakeVertexKeys) {
          const lakeVertex = riverGraph.nodes.get(lakeKey);
          if (!lakeVertex) continue;
          min = Math.min(min, Math.hypot(vertex.x - lakeVertex.x, vertex.y - lakeVertex.y));
        }
        return min;
      };
      const sortMinorTributaryCandidates = (vertices: RiverVertex[]): RiverVertex[] => {
        const randomized = shuffleArray(vertices, rng);
        return randomized.sort((a, b) => {
          const projectionA = getRiverSlopeProjection(a, riverSlope);
          const projectionB = getRiverSlopeProjection(b, riverSlope);
          if (projectionA !== null && projectionB !== null) {
            const slopeCompare = projectionA - projectionB;
            if (Math.abs(slopeCompare) > 0.001) return slopeCompare;
          }
          if (freeLakeVertexKeys.size > 0) return distanceToNearestLake(a) - distanceToNearestLake(b);
          return 0;
        });
      };

      const startCandidatesByKey = new Map<string, RiverVertex>();
      for (const river of regionRivers) {
        for (let i = 1; i < river.vertexPath.length - 1; i += 1) {
          const vertex = river.vertexPath[i];
          if (!vertex || startCandidatesByKey.has(vertex.key)) continue;
          if (isForbiddenInteriorVertex(vertex)) continue;
          startCandidatesByKey.set(vertex.key, vertex);
        }
      }
      const startCandidates = Array.from(startCandidatesByKey.values());

      if (startCandidates.length === 0) {
        logGeneration({ startCandidates: 0, built: false, reason: 'no_start_candidates', segmentCount: 0, reachedLake: false, targetLakeWasFree: false });
        return tryMountainEdgeFallback();
      }

      const buildFromStart = (startVertex: RiverVertex): MinorRiverBuildResult | null => {
        const firstPathVertexKeys = new Set<string>([startVertex.key]);
        const firstPathEdgeKeys = new Set<string>();
        const firstStepCandidates = getNeighborRiverVertices(startVertex, riverGraph).filter((next) => (
          isValidEdge(startVertex, next, firstPathEdgeKeys)
          && isValidNextVertex(next, firstPathVertexKeys)
        ));
        if (firstStepCandidates.length === 0) return null;

        for (const firstStep of sortMinorTributaryCandidates(firstStepCandidates)) {
          const path = [startVertex, firstStep];
          const pathVertexKeys = new Set<string>(path.map((vertex) => vertex.key));
          const pathEdgeKeys = new Set<string>([edgeKey(startVertex, firstStep)]);
          let previous = startVertex;
          let current = firstStep;
          let reachedLake = isFreeLakeVertex(current);

          while (!reachedLake && path.length - 1 < maxSegmentCount) {
            const nextCandidates = getNeighborRiverVertices(current, riverGraph).filter((next) => (
              next.key !== previous.key
              && isValidEdge(current, next, pathEdgeKeys)
              && isValidNextVertex(next, pathVertexKeys)
            ));
            if (nextCandidates.length === 0) break;

            const nextVertex = sortMinorTributaryCandidates(nextCandidates)[0];
            path.push(nextVertex);
            pathVertexKeys.add(nextVertex.key);
            pathEdgeKeys.add(edgeKey(current, nextVertex));
            previous = current;
            current = nextVertex;
            reachedLake = isFreeLakeVertex(current);
          }

          if (path.length >= 2) {
            return {
              path,
              reason: reachedLake ? 'reached_lake' : path.length - 1 >= maxSegmentCount ? 'max_length_reached' : 'ok',
              reachedLake,
            };
          }
        }

        return null;
      };

      let builtResult: MinorRiverBuildResult | null = null;
      let sawFirstEdgeCandidate = false;
      for (const startVertex of orderRiverSlopeVertices(shuffleArray(startCandidates, rng), riverSlope, 'downstream')) {
        const possibleFirstEdges = getNeighborRiverVertices(startVertex, riverGraph).filter((next) => (
          isValidEdge(startVertex, next, new Set<string>())
          && !isForbiddenInteriorVertex(next)
          && !existingRiverVertexKeys.has(next.key)
          && !isConnectedLakeVertex(next)
        ));
        if (possibleFirstEdges.length > 0) sawFirstEdgeCandidate = true;

        const result = buildFromStart(startVertex);
        if (result) {
          builtResult = result;
          break;
        }
      }

      if (!builtResult) {
        logGeneration({
          startCandidates: startCandidates.length,
          built: false,
          reason: sawFirstEdgeCandidate ? 'no_valid_path' : 'no_valid_first_edge',
          segmentCount: 0,
          reachedLake: false,
          targetLakeWasFree: false,
        });
        return tryMountainEdgeFallback();
      }

      const nextRiverId = Math.max(0, ...rivers.map((river) => river.id)) + 1;
      const newRiverPath = reverseRiverPath(builtResult.path);
      const newRiver: River = {
        id: nextRiverId,
        regionId: region.id,
        vertexPath: newRiverPath,
        sectors: createInitialRiverSectors(nextRiverId, newRiverPath, 1, {}, region.id),
      };
      const nextRivers = [...rivers, newRiver];
      for (const river of nextRivers) {
        validateRiverDirection(river);
        validateRiverContinuity(river);
      }
      validateNoDuplicateRiverEdges(nextRivers);
      logGeneration({
        startCandidates: startCandidates.length,
        built: true,
        reason: builtResult.reason,
        segmentCount: newRiver.vertexPath.length - 1,
        reachedLake: builtResult.reachedLake,
        targetLakeWasFree: builtResult.reachedLake,
      });
      return nextRivers;
    } catch (error) {
      // Constraint rejections return normally; an exception is a programming error.
      throw error;
    }
  }

  function addConnectorSplitLakeIfNeeded(
    region: Region,
    terrainMap: Map<string, HexTerrainData>,
    connectorSplit?: RiverConnectorSplit, rng: RandomStreams = fallbackRandomStreams
  ): void {
    if (!connectorSplit) return;
    addLakeAroundRiverSplitVertex(
      region,
      connectorSplit.vertex,
      connectorSplit.upstreamFullness - connectorSplit.downstreamFullness,
      terrainMap, rng, generationLog
    );
  }

  function ensureCentralAdjacentLakeWhenNoRiverTouchesCenterImpl(
    region: Region,
    terrainMap: Map<string, HexTerrainData>,
    riverGraph: RiverGraph,
    rivers: River[]
  ): void {
    if (!region.centerHex) return;
    const regionHexKeys = new Set(region.hexes.map(hexKey));
    const hasRiverNearCenter = rivers
      .filter((river) => getRiversForRegion(region, [river]).length > 0)
      .some((river) => riverTouchesCenterHexArea(river, region.centerHex, riverGraph));
    if (hasRiverNearCenter) return;

    const lakeHex = getHexNeighbors(region.centerHex)
      .filter((hex) => regionHexKeys.has(hexKey(hex)))
      .find((hex) => !isLakeHex(hex, terrainMap));
    if (!lakeHex) return;

    const lakeId = getNextLakeIdFromTerrain(terrainMap);
    terrainMap.set(hexKey(lakeHex), { terrainOverride: 'lake', lakeId });
    generationLog?.detail('Created central fallback lake because no river touches central hex', {
      regionId: region.id,
      lakeId,
      centerHexKey: hexKey(region.centerHex),
      lakeHexKey: hexKey(lakeHex),
    });
  }

  function ensureMinimumMountainRiversForRegionImpl(
    region: Region,
    regions: Region[],
    rivers: River[],
    riverGraph: RiverGraph,
    candidateHexes: AxialHex[],
    candidateVertices: RiverVertex[],
    neighborRegionVertices: RiverVertex[],
    candidateEndpointVertices: RiverVertex[] = candidateVertices
  ): River[] {
    const minimumRiverCount = getMinimumMountainRiverCountForRegion(region);
    if (minimumRiverCount <= 0) return rivers;

    let nextRivers = rivers;
    const blockedEndVertexKeys = new Set(neighborRegionVertices.map((vertex) => vertex.key));

    while (getRiversForRegion(region, nextRivers).length < minimumRiverCount) {
      const usedRiverEdges = buildUsedRiverEdges(nextRivers);
      const existingRiverVertexKeys = new Set(nextRivers.flatMap((river) => river.vertexPath.map((vertex) => vertex.key)));
      const centerHexRiverCount = region.centerHex ? getRiversForHex(region.centerHex, nextRivers).length : 0;
      const requireCenterHexSource = Boolean(region.centerHex && centerHexRiverCount === 0);
      const centerHexVertexKeys = new Set((region.centerHex ? getHexCornerPoints(region.centerHex) : []).map((vertex) => vertex.key));
      const sourceVertices = getMountainInteriorSourceVertices(
        region,
        regions,
        candidateHexes,
        riverGraph,
        candidateVertices,
        neighborRegionVertices
      ).filter((vertex) => (
        !existingRiverVertexKeys.has(vertex.key)
        && (!requireCenterHexSource || centerHexVertexKeys.has(vertex.key))
      ));
      const endVertices = candidateEndpointVertices.filter((vertex) => !blockedEndVertexKeys.has(vertex.key));

      const path = buildMinimumMountainRiverPath(sourceVertices, endVertices, riverGraph, usedRiverEdges, existingRiverVertexKeys);
      if (!path) {
        generationLog?.warning('Could not add minimum mountain river', {
          regionId: region.id,
          currentRiverCount: getRiversForRegion(region, nextRivers).length,
          minimumRiverCount,
          sourceVertexCount: sourceVertices.length,
          endVertexCount: endVertices.length,
          centerHexRiverCount,
          requireCenterHexSource,
        });
        break;
      }

      const newRiverId = Math.max(0, ...nextRivers.map((river) => river.id)) + 1;
      const river: River = {
        id: newRiverId,
        regionId: region.id,
        vertexPath: path,
        sectors: createInitialRiverSectors(newRiverId, path, 1, {}, region.id),
        controlPoints: {
          startVertex: path[0],
          endVertex: path[path.length - 1],
          startMode: 'mountain source'
        }
      };

      nextRivers = [...nextRivers, river];
      for (const nextRiver of nextRivers) {
        validateRiverDirection(nextRiver);
        validateRiverContinuity(nextRiver);
      }
      validateNoDuplicateRiverEdges(nextRivers);
    }

    return nextRivers;
  }

  function finalizeRiverGenerationForRegionImpl(
    region: Region,
    regions: Region[],
    terrainMap: Map<string, HexTerrainData>,
    riverGraph: RiverGraph,
    rivers: River[],
    candidateHexes: AxialHex[],
    candidateVertices: RiverVertex[],
    neighborRegionVertices: RiverVertex[],
    candidateEndpointVertices: RiverVertex[] = candidateVertices, rng: RandomStreams = fallbackRandomStreams
  ): RiverGenerationResult {
    const riversAfterExistingLogic = tryAddSmallTributaryRiver(
      region,
      terrainMap,
      riverGraph,
      rivers,
      candidateHexes,
      region.heightLevel === 3 ? undefined : region.riverSlope, rng
    );
    const riversWithMinimumMountainRivers = ensureMinimumMountainRiversForRegion(
      region,
      regions,
      riversAfterExistingLogic,
      riverGraph,
      candidateHexes,
      candidateVertices,
      neighborRegionVertices,
      candidateEndpointVertices
    );
    const riversWithRemainingIncomingConnected = connectRemainingIncomingRiversForRegion(
      region,
      terrainMap,
      riverGraph,
      riversWithMinimumMountainRivers,
      candidateEndpointVertices,
      generationLog
    );
    const riversWithRemainingOutgoingConnected = connectRemainingOutgoingRiversForRegion(
      region,
      regions,
      terrainMap,
      riverGraph,
      riversWithRemainingIncomingConnected,
      candidateHexes,
      candidateVertices,
      neighborRegionVertices,
      generationLog
    );

    ensureCentralAdjacentLakeWhenNoRiverTouchesCenter(
      region,
      terrainMap,
      riverGraph,
      riversWithRemainingOutgoingConnected
    );

    return { success: true, rivers: riversWithRemainingOutgoingConnected };
  }

  function generateRiverForRegionImpl(
    region: Region,
    regions: Region[],
    existingRivers: River[],
    candidateHexes?: AxialHex[],
    hexTerrainByKey?: Map<string, HexTerrainData>, rng: RandomStreams = fallbackRandomStreams
  ): RiverGenerationResult {
    try {
      const terrainMap = hexTerrainByKey ?? new Map<string, HexTerrainData>();
      const coastalEndpointHexes = getCoastalRiverEndpointHexes(region, candidateHexes ?? [], terrainMap);
      const riverBoundaryHexes = uniqueHexes([...(candidateHexes ?? []), ...coastalEndpointHexes]);
      const riverGraph = buildRiverGraphForRegion(region.hexes, region.hexes, riverBoundaryHexes);
      const { candidateVertices, neighborRegionVertices } = getRegionSharedVertices(region, regions, riverBoundaryHexes);
      const coastalEndpointVertices = coastalEndpointHexes.length > 0
        ? getCandidateBoundaryVerticesForRegion(region.hexes, coastalEndpointHexes)
        : [];
      const candidateEndpointVertices = getCandidateEndpointVerticesForRegion(candidateVertices, riverGraph);
      const orangeKeys = new Set(neighborRegionVertices.map((vertex) => vertex.key));
      const redVertices = candidateEndpointVertices.filter((vertex) => !orangeKeys.has(vertex.key));
      const purpleVertices = region.centerHex ? getHexCornerPoints(region.centerHex) : [];
      const existingRiverEndpointVerticesInRegion = getExistingRiverEndpointVerticesInRegion(existingRivers, riverGraph);
      const usedRiverEdges = buildUsedRiverEdges(existingRivers);
      const existingRiverVertexKeys = new Set(existingRivers.flatMap((river) => river.vertexPath.map((vertex) => vertex.key)));
      const touchingEndpoints = findRiverEndpointsTouchingRegion(existingRivers, riverGraph);
      const incomingEndpoints = touchingEndpoints.filter((endpoint) => endpoint.endpointType === 'end');
      const outgoingEndpoints = touchingEndpoints.filter((endpoint) => endpoint.endpointType === 'start');
      const requireRiverThroughOriginalCenter = !(region.isCoastal && region.biomeLandType === 'settled');

      // Mythic tracts defer closed ends to the shared search on the final
      // frontier, before inventing an inland source or creating a new lake.
      if (region.sizeCategory === 'tract' && region.generationMode === 'mythic') {
        return { success: true, rivers: existingRivers };
      }

      const connectSingleTractOutgoingRiver = (): RiverGenerationResult | null => {
        if (region.sizeCategory !== 'tract') return null;
        if (outgoingEndpoints.length === 0) return { success: true, rivers: existingRivers };

        const mainOutgoingEndpoint = [...outgoingEndpoints].sort((a, b) => a.riverId - b.riverId)[0];
        const blockedEdgeKeys = new Set(usedRiverEdges);
        // Sea is excluded from candidates, so candidate/region boundary checks
        // alone can mistake a coastal vertex for an interior source.
        const seaSourceVertexKeys = getSeaVertexKeysFromSeaKeys(getSeaHexKeys(terrainMap));
        const interiorSourceVertices = getMountainInteriorSourceVertices(
          region,
          regions,
          candidateHexes ?? [],
          riverGraph,
          candidateVertices,
          neighborRegionVertices
        ).filter((vertex) => !seaSourceVertexKeys.has(vertex.key));
        const mainPath = findBestPathFromSourceToOutgoingEndpoint(interiorSourceVertices, mainOutgoingEndpoint, riverGraph, blockedEdgeKeys, {
          occupiedVertexKeys: existingRiverVertexKeys,
          allowedOccupiedVertexKeys: new Set([mainOutgoingEndpoint.vertex.key])
        });
        if (!mainPath) {
          generationLog?.warning('Could not connect tract source to outgoing river', {
            regionId: region.id,
            outgoingRiverId: mainOutgoingEndpoint.riverId,
          });
          return { success: false, rivers: existingRivers, reason: 'tract_outgoing_source_path_not_found' };
        }

        const nextRivers = existingRivers.map((river) => river.id !== mainOutgoingEndpoint.riverId
          ? river
          : {
            ...river,
            vertexPath: [...mainPath.slice(0, -1), ...river.vertexPath],
            sectors: prependRiverPathSector(river, mainPath, 1, region.id)
          });

        for (const river of nextRivers) {
          validateRiverDirection(river);
          validateRiverContinuity(river);
        }
        validateNoDuplicateRiverEdges(nextRivers);
        return { success: true, rivers: nextRivers };
      };

      const tractOutgoingResult = connectSingleTractOutgoingRiver();
      if (tractOutgoingResult) return tractOutgoingResult;

      const buildMountainIncomingBoundaryFallback = (
        incomingEndpoint: RiverEndpointTouch,
        fallbackReason: string
      ): RiverGenerationResult | null => {
        const endpointPath = findBestFreeRiverPathFromEndpoints(
          [incomingEndpoint.vertex],
          redVertices,
          purpleVertices,
          riverGraph,
          new Set(usedRiverEdges),
          requireRiverThroughOriginalCenter ? region.centerHex : undefined,
          existingRiverVertexKeys,
          coastalEndpointVertices
        );

        if (!endpointPath) {
          generationLog?.warning('Mountain incoming fallback failed: no boundary path', {
            regionId: region.id,
            incomingRiverId: incomingEndpoint.riverId,
            fallbackReason,
          });
          return null;
        }

        const { controlPoints, path } = endpointPath;
        if (!validateRiverPathViaControlPoints(
          path,
          controlPoints,
          riverGraph,
          redVertices,
          [incomingEndpoint.vertex],
          usedRiverEdges,
          existingRiverVertexKeys,
          new Set([incomingEndpoint.vertex.key])
        )) {
          generationLog?.warning('Mountain incoming fallback failed: boundary path validation failed', {
            regionId: region.id,
            incomingRiverId: incomingEndpoint.riverId,
            fallbackReason,
          });
          return null;
        }
        const nextRivers = existingRivers.map((river) => {
          if (river.id !== incomingEndpoint.riverId) return river;
          return {
            ...river,
            vertexPath: [...river.vertexPath, ...path.slice(1)],
            sectors: appendRiverPathSector(river, path, getRiverDownstreamFullness(river), region.id)
          };
        });

        for (const river of nextRivers) {
          validateRiverDirection(river);
          validateRiverContinuity(river);
        }
        validateNoDuplicateRiverEdges(nextRivers);

        generationLog?.detail('Mountain incoming fallback: incoming river extended to boundary; outgoing rivers will be connected separately', {
          regionId: region.id,
          incomingRiverId: incomingEndpoint.riverId,
          fallbackReason,
        });
        return finalizeRiverGenerationForRegion(region, regions, terrainMap, riverGraph, nextRivers, candidateHexes ?? [], candidateVertices, neighborRegionVertices, candidateEndpointVertices, rng);
      };

      if (region.isCoastal && outgoingEndpoints.length > 0 && incomingEndpoints.length === 0) {
        const sortedOutgoingEndpoints = [...outgoingEndpoints].sort((a, b) => a.riverId - b.riverId);
        const mainOutgoingEndpoint = sortedOutgoingEndpoints[0];
        const orderedStartVertices = orderRiverSlopeVertices(
          redVertices.filter((vertex) => vertex.key !== mainOutgoingEndpoint.vertex.key),
          region.heightLevel === 3 ? undefined : region.riverSlope,
          'upstream'
        );
        const middlePool = purpleVertices.length > 0 ? purpleVertices : [undefined];
        let bestPath: RiverVertex[] | null = null;
        let bestControlPoints: RiverControlPoints | null = null;

        for (const startVertex of orderedStartVertices) {
          for (const middlePurpleVertex of middlePool) {
            const controlPoints: RiverControlPoints = {
              startVertex,
              ...(middlePurpleVertex ? { middlePurpleVertex } : {}),
              endVertex: mainOutgoingEndpoint.vertex,
              startMode: 'red vertex',
              endMode: 'existing river endpoint'
            };
            const path = buildRiverPathViaControlPoints(controlPoints, riverGraph, usedRiverEdges);
            if (!validateRiverPathViaControlPoints(
              path,
              controlPoints,
              riverGraph,
              redVertices,
              [mainOutgoingEndpoint.vertex],
              usedRiverEdges,
              existingRiverVertexKeys,
              new Set([mainOutgoingEndpoint.vertex.key])
            )) continue;
            if (!bestPath || path.length < bestPath.length) {
              bestPath = path;
              bestControlPoints = controlPoints;
            }
          }
          if (bestPath && bestControlPoints) break;
        }

        if (!bestPath || !bestControlPoints) {
          generationLog?.warning('Could not connect coastal candidate source to outgoing river', {
            regionId: region.id,
            outgoingRiverId: mainOutgoingEndpoint.riverId,
            redVertexCount: redVertices.length,
          });
          return { success: false, rivers: existingRivers, reason: 'coastal_outgoing_path_not_found' };
        }

        const nextRivers = existingRivers.map((river) => river.id !== mainOutgoingEndpoint.riverId
          ? river
          : {
            ...river,
            vertexPath: [...bestPath.slice(0, -1), ...river.vertexPath],
            sectors: prependRiverPathSector(river, bestPath, getOutgoingInteriorConnectorFullness(river, mainOutgoingEndpoint.vertex.key), region.id),
            controlPoints: bestControlPoints
          });

        for (const river of nextRivers) {
          validateRiverDirection(river);
          validateRiverContinuity(river);
        }
        validateNoDuplicateRiverEdges(nextRivers);
        return finalizeRiverGenerationForRegion(region, regions, terrainMap, riverGraph, nextRivers, candidateHexes ?? [], candidateVertices, neighborRegionVertices, candidateEndpointVertices, rng);
      }

      if (region.heightLevel === 3 && region.sizeCategory !== 'tract') {
        const fullnessTwoOrThreeOutgoingEndpoints = outgoingEndpoints
          .map((endpoint) => {
            const river = existingRivers.find((item) => item.id === endpoint.riverId);
            const fullness = river ? getRiverEndpointSectorFullness(river, endpoint.vertex.key) : null;
            return fullness === 2 || fullness === 3 ? { endpoint, fullness } : null;
          })
          .filter((item): item is { endpoint: RiverEndpointTouch; fullness: 2 | 3 } => item !== null)
          .sort((a, b) => b.fullness - a.fullness || a.endpoint.riverId - b.endpoint.riverId);
        const mainOutgoingEndpoint = fullnessTwoOrThreeOutgoingEndpoints[0]?.endpoint;

        if (mainOutgoingEndpoint) {
          let bestPath: RiverVertex[] | null = null;
          let bestControlPoints: RiverControlPoints | null = null;
          const redVerticesByDistance = [...redVertices].sort((a, b) => (
            getRiverVertexDistance(b, mainOutgoingEndpoint.vertex) - getRiverVertexDistance(a, mainOutgoingEndpoint.vertex)
          ));
          const middlePool = purpleVertices.length > 0 ? purpleVertices : [undefined];

          for (const startVertex of redVerticesByDistance) {
            if (startVertex.key === mainOutgoingEndpoint.vertex.key) continue;
            for (const middlePurpleVertex of middlePool) {
              const controlPoints: RiverControlPoints = {
                startVertex,
                ...(middlePurpleVertex ? { middlePurpleVertex } : {}),
                endVertex: mainOutgoingEndpoint.vertex,
                startMode: 'red vertex',
                endMode: 'existing river endpoint'
              };
              const path = buildRiverPathViaControlPoints(controlPoints, riverGraph, usedRiverEdges);
              if (path.length < 2) continue;
              if (path[0].key !== startVertex.key || path[path.length - 1].key !== mainOutgoingEndpoint.vertex.key) continue;
              if (middlePurpleVertex && !path.some((vertex) => vertex.key === middlePurpleVertex.key)) continue;
              if (new Set(path.map((vertex) => vertex.key)).size !== path.length) continue;
              const pathEdgeKeys = getRiverPathEdgeKeys(path, riverGraph);
              if (!pathEdgeKeys) continue;
              if (hasDuplicateEdgeKeys(pathEdgeKeys)) continue;
              if (pathEdgeKeys.some((pathEdgeKey) => usedRiverEdges.has(pathEdgeKey))) continue;
              if (!riverPathAvoidsOccupiedVertices(path, existingRiverVertexKeys, new Set([mainOutgoingEndpoint.vertex.key]))) continue;
              const firstEdge = riverGraph.edges.get(edgeKey(path[0], path[1]));
              if (!firstEdge?.isRegionBoundaryEdge) continue;

              if (!bestPath || path.length < bestPath.length) {
                bestPath = path;
                bestControlPoints = controlPoints;
              }
            }
          }

          if (!bestPath || !bestControlPoints) {
            generationLog?.warning('Could not extend fullness-2/3 outgoing mountain river from candidate boundary through center', {
              regionId: region.id,
              outgoingRiverId: mainOutgoingEndpoint.riverId,
              redVertexCount: redVertices.length,
            });
            return { success: false, rivers: existingRivers, reason: 'mountain_fullness_two_or_three_outgoing_path_not_found' };
          }

          const outgoingRiver = existingRivers.find((river) => river.id === mainOutgoingEndpoint.riverId);
          const outgoingFullness = outgoingRiver
            ? getRiverEndpointSectorFullness(outgoingRiver, mainOutgoingEndpoint.vertex.key)
            : 2;
          const nextRivers = existingRivers.map((river) => {
            if (river.id !== mainOutgoingEndpoint.riverId) return river;
            return {
              ...river,
              vertexPath: [...bestPath.slice(0, -1), ...river.vertexPath],
              sectors: prependRiverPathSector(river, bestPath, getOutgoingConnectorFullnessFromEndpoint(outgoingFullness), region.id),
              controlPoints: bestControlPoints
            };
          });

          for (const river of nextRivers) {
            validateRiverDirection(river);
            validateRiverContinuity(river);
          }
          validateNoDuplicateRiverEdges(nextRivers);
          return finalizeRiverGenerationForRegion(region, regions, terrainMap, riverGraph, nextRivers, candidateHexes ?? [], candidateVertices, neighborRegionVertices, candidateEndpointVertices, rng);
        }
      }

      if (region.heightLevel === 3 && outgoingEndpoints.length > 0) {
        const sortedOutgoingEndpoints = [...outgoingEndpoints].sort((a, b) => a.riverId - b.riverId);
        const sortedIncomingEndpointsForMain = [...incomingEndpoints].sort((a, b) => a.riverId - b.riverId);
        const mainIncomingEndpoint = sortedIncomingEndpointsForMain[0];
        const mainOutgoingEndpoint = mainIncomingEndpoint
          ? sortedOutgoingEndpoints.find((endpoint) => !wouldCreateRiverDrainageCycle(existingRivers, mainIncomingEndpoint.riverId, endpoint.riverId))
          : sortedOutgoingEndpoints[0];
        if (!mainOutgoingEndpoint) {
          const fallbackResult = mainIncomingEndpoint
            ? buildMountainIncomingBoundaryFallback(mainIncomingEndpoint, 'mountain_main_outgoing_would_create_cycle')
            : null;
          return fallbackResult ?? { success: false, rivers: existingRivers, reason: 'mountain_main_outgoing_would_create_cycle' };
        }
        const secondaryOutgoingEndpoints = sortedOutgoingEndpoints.filter((endpoint) => endpoint.riverId !== mainOutgoingEndpoint.riverId);
        let nextRivers = existingRivers;
        const blockedEdgeKeys = new Set(usedRiverEdges);
        const usedLakeIds = new Set<number>();
        const interiorSourceVertices = getMountainInteriorSourceVertices(region, regions, candidateHexes ?? [], riverGraph, candidateVertices, neighborRegionVertices);

        generationLog?.detail('Mountain region with outgoing rivers', {
          regionId: region.id,
          incomingRiverIds: incomingEndpoints.map((endpoint) => endpoint.riverId),
          outgoingRiverIds: sortedOutgoingEndpoints.map((endpoint) => endpoint.riverId),
          mainOutgoingRiverId: mainOutgoingEndpoint.riverId,
        });
        generationLog?.detail('Connecting main mountain outgoing river', {
          regionId: region.id,
          mainOutgoingRiverId: mainOutgoingEndpoint.riverId,
          mode: incomingEndpoints.length > 0 ? 'incoming_to_outgoing' : 'interior_source_to_outgoing_through_center',
        });

        if (incomingEndpoints.length > 0) {
          if (!mainIncomingEndpoint) return { success: false, rivers: existingRivers, reason: 'mountain_main_incoming_not_found' };
          if (!canConnectIncomingToOutgoingByRegionHeight(region, regions, mainIncomingEndpoint, mainOutgoingEndpoint)) {
            const fallbackResult = buildMountainIncomingBoundaryFallback(mainIncomingEndpoint, 'mountain_main_outgoing_height_incompatible');
            return fallbackResult ?? { success: false, rivers: existingRivers, reason: 'mountain_main_outgoing_height_incompatible' };
          }
          const connectorPath = findBestConnectorPathBetweenRiverEndpoints(
            mainIncomingEndpoint.vertex,
            mainOutgoingEndpoint.vertex,
            purpleVertices,
            riverGraph,
            blockedEdgeKeys,
            existingRiverVertexKeys
          );
          const connectorEdgeKeys = connectorPath ? getRiverPathEdgeKeys(connectorPath, riverGraph) : null;
          if (!connectorPath || !connectorEdgeKeys) {
            const fallbackResult = buildMountainIncomingBoundaryFallback(mainIncomingEndpoint, 'mountain_main_outgoing_connector_not_found');
            return fallbackResult ?? { success: false, rivers: existingRivers, reason: 'mountain_main_outgoing_connector_not_found' };
          }
          const connectorSplit = buildConnectorSplitForFullnessDrop(
            existingRivers,
            mainIncomingEndpoint.riverId,
            mainIncomingEndpoint.vertex,
            mainOutgoingEndpoint.riverId,
            mainOutgoingEndpoint.vertex,
            connectorPath, rng
          );
          if (connectorSplit === null) {
            const fallbackResult = buildMountainIncomingBoundaryFallback(mainIncomingEndpoint, 'mountain_main_outgoing_fullness_drop_split_not_found');
            return fallbackResult ?? { success: false, rivers: existingRivers, reason: 'mountain_main_outgoing_fullness_drop_split_not_found' };
          }
          const merged = mergeRiversWithConnector(nextRivers, mainIncomingEndpoint.riverId, mainOutgoingEndpoint.riverId, connectorPath, undefined, region.id, connectorSplit, generationLog);
          if (!merged) {
            const fallbackResult = buildMountainIncomingBoundaryFallback(mainIncomingEndpoint, 'mountain_main_outgoing_merge_failed');
            return fallbackResult ?? { success: false, rivers: existingRivers, reason: 'mountain_main_outgoing_merge_failed' };
          }
          const tributaryIncomingEndpoints = incomingEndpoints
            .filter((endpoint) => endpoint.riverId !== mainIncomingEndpoint.riverId);
          const mergedWithTributaries = connectIncomingTributariesToMainPath(
            region,
            merged,
            tributaryIncomingEndpoints,
            connectorPath,
            riverGraph,
            new Set([...blockedEdgeKeys, ...connectorEdgeKeys]),
            existingRiverVertexKeys,
            region.heightLevel === 3 ? undefined : region.riverSlope, generationLog
          );
          if (!mergedWithTributaries) {
            const fallbackResult = buildMountainIncomingBoundaryFallback(mainIncomingEndpoint, 'mountain_incoming_tributary_to_through_river_not_found');
            return fallbackResult ?? { success: false, rivers: existingRivers, reason: 'mountain_incoming_tributary_to_through_river_not_found' };
          }
          addConnectorSplitLakeIfNeeded(region, terrainMap, connectorSplit, rng);
          nextRivers = mergedWithTributaries;
          for (const edgeKey of connectorEdgeKeys) blockedEdgeKeys.add(edgeKey);
        } else {
          const mainPath = findBestPathFromSourceToOutgoingEndpoint(interiorSourceVertices, mainOutgoingEndpoint, riverGraph, blockedEdgeKeys, {
            occupiedVertexKeys: existingRiverVertexKeys,
            allowedOccupiedVertexKeys: new Set([mainOutgoingEndpoint.vertex.key])
          });
          if (!mainPath) return { success: false, rivers: existingRivers, reason: 'mountain_main_outgoing_source_path_not_found' };
          nextRivers = nextRivers.map((river) => river.id !== mainOutgoingEndpoint.riverId
            ? river
            : {
              ...river,
              vertexPath: [...mainPath.slice(0, -1), ...river.vertexPath],
              sectors: prependRiverPathSector(river, mainPath, region.sizeCategory === 'tract' ? 1 : getOutgoingInteriorConnectorFullness(river, mainOutgoingEndpoint.vertex.key), region.id)
            });
          const mainPathEdgeKeys = getRiverPathEdgeKeys(mainPath, riverGraph);
          if (!mainPathEdgeKeys) return { success: false, rivers: existingRivers, reason: 'mountain_main_outgoing_edge_keys_not_found' };
          for (const edgeKey of mainPathEdgeKeys) blockedEdgeKeys.add(edgeKey);
        }

        for (const outgoingEndpoint of secondaryOutgoingEndpoints) {
          const lakes = getLakesForRegion(region, terrainMap);
          const availableLakes = lakes.filter((lake) => !usedLakeIds.has(lake.lakeId));
          let selectedLake: { lakeId: number; hexes: AxialHex[]; vertices: RiverVertex[] } | null = null;
          let selectedPath: RiverVertex[] | null = null;
          for (const lake of availableLakes) {
            const lakePath = findBestPathFromLakeToOutgoingEndpoint(lake.vertices, outgoingEndpoint, riverGraph, blockedEdgeKeys, existingRiverVertexKeys);
            if (lakePath && (!selectedPath || lakePath.length < selectedPath.length)) {
              selectedLake = lake;
              selectedPath = lakePath;
            }
          }
          if (!selectedPath) {
            selectedPath = findBestPathFromSourceToOutgoingEndpoint(interiorSourceVertices, outgoingEndpoint, riverGraph, blockedEdgeKeys, {
              occupiedVertexKeys: existingRiverVertexKeys,
              allowedOccupiedVertexKeys: new Set([outgoingEndpoint.vertex.key])
            });
          } else if (selectedLake) {
            usedLakeIds.add(selectedLake.lakeId);
          }
          if (!selectedPath) {
            generationLog?.warning('Could not eagerly connect secondary mountain outgoing river; deferring to final outgoing connector pass', {
              regionId: region.id,
              outgoingRiverId: outgoingEndpoint.riverId,
            });
            continue;
          }
          const pathEdgeKeys = getRiverPathEdgeKeys(selectedPath, riverGraph);
          if (!pathEdgeKeys) {
            generationLog?.warning('Secondary mountain outgoing river has invalid edge keys; deferring to final outgoing connector pass', {
              regionId: region.id,
              outgoingRiverId: outgoingEndpoint.riverId,
            });
            continue;
          }
          nextRivers = nextRivers.map((river) => river.id !== outgoingEndpoint.riverId
            ? river
            : {
              ...river,
              vertexPath: [...selectedPath.slice(0, -1), ...river.vertexPath],
              sectors: prependRiverPathSector(river, selectedPath, region.sizeCategory === 'tract' ? 1 : getOutgoingInteriorConnectorFullness(river, outgoingEndpoint.vertex.key), region.id)
            });
          for (const edgeKey of pathEdgeKeys) blockedEdgeKeys.add(edgeKey);
          generationLog?.detail('Connecting secondary mountain outgoing river', {
            regionId: region.id,
            outgoingRiverId: outgoingEndpoint.riverId,
            mode: selectedLake ? 'lake_to_outgoing' : 'interior_source_to_outgoing',
            lakeId: selectedLake?.lakeId ?? null,
          });
        }

        for (const river of nextRivers) {
          validateRiverDirection(river);
          validateRiverContinuity(river);
        }
        validateNoDuplicateRiverEdges(nextRivers);
        return finalizeRiverGenerationForRegion(region, regions, terrainMap, riverGraph, nextRivers, candidateHexes ?? [], candidateVertices, neighborRegionVertices, candidateEndpointVertices, rng);
      }

      if (incomingEndpoints.length >= 2 && outgoingEndpoints.length === 0) {
        const getIncomingEndpointFullness = (endpoint: RiverEndpointTouch): RiverFullness => {
          const river = existingRivers.find((item) => item.id === endpoint.riverId);
          return river ? getRiverEndpointSectorFullness(river, endpoint.vertex.key) : 1;
        };
        const sortedIncomingEndpoints = [...incomingEndpoints].sort((a, b) => (
          getIncomingEndpointFullness(b) - getIncomingEndpointFullness(a)
          || a.riverId - b.riverId
        ));
        const mainIncomingEndpoint = sortedIncomingEndpoints[0];
        const tributaryIncomingEndpoints = sortedIncomingEndpoints.slice(1);
        const blockedEdgeKeys = new Set(usedRiverEdges);

        generationLog?.detail('Multiple incoming rivers: building main river and tributaries', {
          regionId: region.id,
          incomingRiverIds: sortedIncomingEndpoints.map((endpoint) => endpoint.riverId),
          incomingRiverFullnesses: sortedIncomingEndpoints.map((endpoint) => ({
            riverId: endpoint.riverId,
            fullness: getIncomingEndpointFullness(endpoint),
          })),
          mainRiverId: mainIncomingEndpoint.riverId,
          mainRiverFullness: getIncomingEndpointFullness(mainIncomingEndpoint),
          tributaryRiverIds: tributaryIncomingEndpoints.map((endpoint) => endpoint.riverId),
        });

        const mainEndpointPath = findBestFreeRiverPathFromEndpoints(
          [mainIncomingEndpoint.vertex],
          redVertices,
          purpleVertices,
          riverGraph,
          blockedEdgeKeys,
          requireRiverThroughOriginalCenter ? region.centerHex : undefined,
          existingRiverVertexKeys,
          coastalEndpointVertices
        );
        if (!mainEndpointPath) return { success: false, rivers: existingRivers, reason: 'main_incoming_river_path_not_found' };
        const { controlPoints: mainControlPoints, path: mainPath } = mainEndpointPath;
        if (!validateRiverPathViaControlPoints(
          mainPath,
          mainControlPoints,
          riverGraph,
          redVertices,
          [mainIncomingEndpoint.vertex],
          blockedEdgeKeys,
          existingRiverVertexKeys,
          new Set([mainIncomingEndpoint.vertex.key])
        )) {
          return { success: false, rivers: existingRivers, reason: 'main_incoming_river_validation_failed' };
        }
        const mainRiver = existingRivers.find((river) => river.id === mainIncomingEndpoint.riverId);
        if (!mainRiver) return { success: false, rivers: existingRivers, reason: 'main_incoming_river_not_found' };

        const mainPathEdgeKeys = getRiverPathEdgeKeys(mainPath, riverGraph);
        if (!mainPathEdgeKeys) return { success: false, rivers: existingRivers, reason: 'main_incoming_river_edge_keys_not_found' };
        for (const edgeKey of mainPathEdgeKeys) blockedEdgeKeys.add(edgeKey);

        const mainBuiltPath = mainEndpointPath.path;
        const tributaryTargetVertices = mainBuiltPath.slice(1, -1);

        generationLog?.detail('Tributary target vertices for main river', {
          regionId: region.id,
          mainRiverId: mainIncomingEndpoint.riverId,
          mainBuiltPathLength: mainBuiltPath.length,
          tributaryTargetVerticesCount: tributaryTargetVertices.length,
          excludedStartVertex: mainBuiltPath[0]?.key,
          excludedEndVertex: mainBuiltPath[mainBuiltPath.length - 1]?.key,
        });

        if (tributaryTargetVertices.length === 0) {
          generationLog?.warning('Main river has no internal vertices for tributary connection', {
            regionId: region.id,
            mainRiverId: mainIncomingEndpoint.riverId,
            mainBuiltPathLength: mainBuiltPath.length,
          });
          return {
            success: false,
            rivers: existingRivers,
            reason: 'main_river_has_no_internal_vertices_for_tributaries',
          };
        }

        const excludedTributaryTargetVertexKeys = new Set<string>([
          mainBuiltPath[0]?.key,
          mainBuiltPath[mainBuiltPath.length - 1]?.key,
        ].filter((key): key is string => Boolean(key)));

        const tributaryPathByRiverId = new Map<number, RiverVertex[]>();
        for (const endpoint of tributaryIncomingEndpoints) {
          const tributaryPath = findBestFreeRiverPathToAnyTarget(
            endpoint.vertex,
            tributaryTargetVertices,
            riverGraph,
            blockedEdgeKeys,
            excludedTributaryTargetVertexKeys,
            existingRiverVertexKeys,
            new Set([endpoint.vertex.key, ...tributaryTargetVertices.map((vertex) => vertex.key)]),
            region.heightLevel === 3 ? undefined : region.riverSlope
          );
          if (!tributaryPath) {
            generationLog?.warning('Could not connect tributary to main river', {
              regionId: region.id,
              tributaryRiverId: endpoint.riverId,
              mainRiverId: mainIncomingEndpoint.riverId,
            });
            return { success: false, rivers: existingRivers, reason: 'tributary_path_not_found' };
          }
          const tributaryPathEdgeKeys = getRiverPathEdgeKeys(tributaryPath, riverGraph);
          if (!tributaryPathEdgeKeys) return { success: false, rivers: existingRivers, reason: 'tributary_edge_keys_not_found' };
          for (const edgeKey of tributaryPathEdgeKeys) blockedEdgeKeys.add(edgeKey);
          tributaryPathByRiverId.set(endpoint.riverId, tributaryPath);
        }

        const nextRivers = existingRivers.map((river) => {
          if (river.id === mainIncomingEndpoint.riverId) {
            return { ...river, vertexPath: [...river.vertexPath, ...mainPath.slice(1)], sectors: appendRiverPathSector(river, mainPath, getRiverDownstreamFullness(river), region.id) };
          }
          const tributaryPath = tributaryPathByRiverId.get(river.id);
          if (tributaryPath) {
            return { ...river, vertexPath: [...river.vertexPath, ...tributaryPath.slice(1)], sectors: appendRiverPathSector(river, tributaryPath, getRiverDownstreamFullness(river), region.id) };
          }
          return river;
        });

        for (const river of nextRivers) {
          validateRiverDirection(river);
          validateRiverContinuity(river);
        }
        validateNoDuplicateRiverEdges(nextRivers);
        return finalizeRiverGenerationForRegion(region, regions, terrainMap, riverGraph, nextRivers, candidateHexes ?? [], candidateVertices, neighborRegionVertices, candidateEndpointVertices, rng);
      }

      if (touchingEndpoints.length >= 2) {
        const { candidatePairs, bestConnector } = selectThroughRiverConnector({
          region, regions, rivers: existingRivers, touchingEndpoints, middleVertices: purpleVertices,
          riverGraph, usedRiverEdges, occupiedRiverVertices: existingRiverVertexKeys
        }, rng);
        if (candidatePairs.length > 0) {
          if (bestConnector) {
            const merged = mergeRiversWithConnector(
              existingRivers,
              bestConnector.pair.left.riverId,
              bestConnector.pair.right.riverId,
              bestConnector.connectorPath,
              undefined,
              region.id,
              bestConnector.connectorSplit,
              generationLog
            );
            if (merged) {
              const connectorEdgeKeys = getRiverPathEdgeKeys(bestConnector.connectorPath, riverGraph);
              const blockedEdgeKeysWithConnector = new Set(usedRiverEdges);
              for (const edgeKey of connectorEdgeKeys ?? []) blockedEdgeKeysWithConnector.add(edgeKey);
              const tributaryIncomingEndpoints = incomingEndpoints
                .filter((endpoint) => endpoint.riverId !== bestConnector.pair.left.riverId);
              const mergedWithTributaries = connectIncomingTributariesToMainPath(
                region,
                merged,
                tributaryIncomingEndpoints,
                bestConnector.connectorPath,
                riverGraph,
                blockedEdgeKeysWithConnector,
                existingRiverVertexKeys,
                undefined,
                generationLog
              );
              if (!mergedWithTributaries) {
                return { success: false, rivers: existingRivers, reason: 'incoming_tributary_to_through_river_not_found' };
              }
              addConnectorSplitLakeIfNeeded(region, terrainMap, bestConnector.connectorSplit, rng);
              for (const river of mergedWithTributaries) {
                validateRiverDirection(river);
                validateRiverContinuity(river);
              }
              validateNoDuplicateRiverEdges(mergedWithTributaries);
              return finalizeRiverGenerationForRegion(region, regions, terrainMap, riverGraph, mergedWithTributaries, candidateHexes ?? [], candidateVertices, neighborRegionVertices, candidateEndpointVertices, rng);
            }
          } else {
            generationLog?.warning('Could not connect river pair: no free connector path', {
              regionId: region.id,
              candidatePairs,
            });
          }
        } else {
          generationLog?.warning('Cannot merge rivers automatically: no valid end->start pair', { regionId: region.id, touchingEndpoints });
        }
      }

      void outgoingEndpoints;

      if (existingRiverEndpointVerticesInRegion.length > 0 && redVertices.length < 1) return { success: false, rivers: existingRivers, reason: 'no_red_vertices_for_extension' };
      if (existingRiverEndpointVerticesInRegion.length === 0 && redVertices.length < 2) {
        return finalizeRiverGenerationForRegion(region, regions, terrainMap, riverGraph, existingRivers, candidateHexes ?? [], candidateVertices, neighborRegionVertices, candidateEndpointVertices, rng);
      }
      if (existingRiverEndpointVerticesInRegion.length > 0) {
        const bestEndpointPath = findBestFreeRiverPathFromEndpoints(
          existingRiverEndpointVerticesInRegion,
          redVertices,
          purpleVertices,
          riverGraph,
          usedRiverEdges,
          requireRiverThroughOriginalCenter ? region.centerHex : undefined,
          existingRiverVertexKeys,
          coastalEndpointVertices
        );

        if (!bestEndpointPath) {
          generationLog?.warning('Could not extend river in region: no valid free path', {
            regionId: region.id,
            endpointCount: existingRiverEndpointVerticesInRegion.length,
            redVertexCount: redVertices.length,
            usedRiverEdgeCount: usedRiverEdges.size
          });
          return { success: false, rivers: existingRivers, reason: 'river_does_not_touch_center_hex' };
        }

        const { controlPoints, path } = bestEndpointPath;
        if (!validateRiverPathViaControlPoints(
          path,
          controlPoints,
          riverGraph,
          redVertices,
          existingRiverEndpointVerticesInRegion,
          usedRiverEdges,
          existingRiverVertexKeys,
          new Set([controlPoints.startVertex.key])
        )) {
          generationLog?.warning('Could not extend river in region: no valid free path', {
            regionId: region.id,
            endpointCount: existingRiverEndpointVerticesInRegion.length,
            redVertexCount: redVertices.length,
            usedRiverEdgeCount: usedRiverEdges.size
          });
          return { success: false, rivers: existingRivers, reason: 'endpoint_path_validation_failed' };
        }
        const connection = findRiverConnectionByStartVertex(existingRivers, controlPoints.startVertex);
        if (!connection) return { success: false, rivers: existingRivers, reason: 'endpoint_connection_not_found' };

        const nextRivers = existingRivers.map((river) => {
          if (river.id !== connection.riverId) return river;
          if (connection.type === 'end') {
            return { ...river, vertexPath: [...river.vertexPath, ...path.slice(1)], sectors: appendRiverPathSector(river, path, getRiverDownstreamFullness(river), region.id) };
          }
          return { ...river, vertexPath: [...reverseRiverPath(path).slice(0, -1), ...river.vertexPath], sectors: prependRiverPathSector(river, reverseRiverPath(path), chooseRiverFullnessFromAdjacentSectors(reverseRiverPath(path), existingRivers, getNewRiverFullnessForHeight(region.heightLevel)), region.id) };
        });

        for (const river of nextRivers) validateRiverDirection(river);
        validateNoDuplicateRiverEdges(nextRivers);
        return finalizeRiverGenerationForRegion(region, regions, terrainMap, riverGraph, nextRivers, candidateHexes ?? [], candidateVertices, neighborRegionVertices, candidateEndpointVertices, rng);
      }

      const prepared = prepareNewRegionRiver({
        region, regions, existingRivers, candidates: candidateHexes ?? [], riverGraph,
        boundaryVertices: redVertices, centerVertices: purpleVertices, candidateVertices, neighborRegionVertices,
        coastalEndpointVertices, usedRiverEdges, existingRiverVertexKeys, requireRiverThroughOriginalCenter
      }, rng, generationLog?.detail);
      if (!prepared.success) return prepared;
      for (const river of prepared.rivers) {
        validateRiverDirection(river);
        if (region.heightLevel === 3) validateRiverContinuity(river);
      }
      validateNoDuplicateRiverEdges(prepared.rivers);
      return finalizeRiverGenerationForRegion(region, regions, terrainMap, riverGraph, prepared.rivers, candidateHexes ?? [], candidateVertices, neighborRegionVertices, candidateEndpointVertices, rng);
    } catch (error) {
      // Constraint rejections return normally; an exception is a programming error.
      throw error;
    }
  }

  return profile("generateRiverForRegion", generateRiverForRegionImpl);
}
