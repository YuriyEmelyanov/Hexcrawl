import {
  type RiverSlopeDirection, type RiverSlopeInfo, type BiomeLandType, type CentralPoiKind,
  type RegionHeightLevel, type BiomeId, type Region, type RiverSector, type River, type Road, type RiverVertex,
  type HexTerrainData, randomInt, randomFrom, getHexCornerPoints, getRiverEdgeKey,
  getRiverSectorFullnessByEdge, getRiverFallbackFullness, edgeKey, getRiverCrossingFullnessByEdge,
} from './regionDocument.ts';
import { MANUAL_BIOMES, manualBiome, type ManualBiomeId } from './rendering/manualBiomes.ts';
import catalog from './rendering/engravingCatalog.json' with { type: 'json' };
import { type RandomStreams, fallbackRandomStreams, poiRandomStreams } from './worldRandom.ts';
import {
  getCandidateHexes as getCandidateHexesImpl, findFillableEnclosedEmptyAreas as scanRegionEnclosures,
  getHexNeighbors, growConnectedRegion, growFallbackTract, hexDistance, hexKey, parseHexKey, type AxialHex,
} from './regionGrowth.ts';
import type { RiverFullness } from './riverFullness.ts';
import { getOnlyOutgoingRiversPreferredHeight } from './biomeHeight.ts';
import { toPixel } from './rendering/baseHexArtwork.ts';
import {
  candidateTouchesRoadEndpoint, getConnectedSeaComponent, getSeaEdgeKeysFromSeaKeys,
  getSeaVertexKeysFromSeaKeys, hexTouchesLake, seaHexTouchesRiverMouth,
} from './regionShoreline.ts';
import { createRegionRoadGenerator, getRegionCenterHexKeys } from './regionRoadGeneration.ts';
import { getRoadEndpointHexKeysImpl } from './regionRoadConnections.ts';
import { assignPointsOfInterestForRegion as assignPointsOfInterestForRegionImpl } from './regionPoi.ts';
import type { createGenerationLogger } from './generationDiagnostics.ts';
import { rollRegionSizeInCategory } from './modes/regionSize.ts';
import {
  AUTOMATIC_BIOMES, FALLBACK_BIOME_ID, type Biome, chooseBiomeId as pickBiome,
  chooseBiomeIdAtHeightLevel as pickBiomeAtHeight, isBiomeAllowedByRiverHeightConstraint,
} from './regionBiome.ts';
import { buildRegionRiverNetwork, getLakesForRegions, getRiverSectorAssignedRegionByEdge, type Lake } from './riverModel/generation.ts';
import { completeRegionRiverEnds, getNewRiverLakeReentryViolation, validateRiverCycleSafety } from './riverModel/regionCompletion.ts';
import { findRiverEndpointsTouchingRegion as findEndpointTouches, findRegionTouchingVertex, getRiverDownstreamFullness } from './riverModel/regionConnections.ts';
import {
  buildRiverGraphForRegion, getRiversForHex, uniqueHexes, getHexEdgesAsVertexPairs,
  getAdjacentHexesForVertex, isRegionExteriorVertex, getRegionExteriorVertices,
  getHexEdgeNeighbor, type HexEdge, type RiverGraph, type RiverGraphNode
} from './riverModel/regionGeometry.ts';
import { getRiverEndpointSectorFullness, getRiverFullnessAtVertex } from './riverModel/regionSource.ts';
import { createRegionRiverGenerator } from './riverModel/regionRouting.ts';

type Diagnostics = Pick<ReturnType<typeof createGenerationLogger>, 'detail' | 'warning'>;
type DeltaArmExtension = { mouths: ReadonlySet<string>; lakeVertices: ReadonlySet<string> };
type Profile = <T extends (...args: never[]) => unknown>(label: string, operation: T) => T;

export function createClassicRegionRules(
  generationLog: Diagnostics,
  __profiled: Profile = (_label, operation) => operation,
  __profileHit: (label: string) => void = () => {}
) {
  const generateRiverForRegion = createRegionRiverGenerator(generationLog, __profiled);
  const findRiverEndpointsTouchingRegion = (_region: Region, rivers: River[], graph: RiverGraph) =>
    findEndpointTouches(rivers, graph);
  const chooseBiomeId = (
    landType: BiomeLandType, adjacent: BiomeId[], regionId?: number,
    constraint?: RiverHeightConstraint, rng?: RandomStreams
  ) => pickBiome(landType, adjacent, regionId, constraint, rng, generationLog.detail);
  const chooseBiomeIdAtHeightLevel = (
    landType: BiomeLandType, adjacent: BiomeId[], regionId: number | undefined,
    requiredHeight: RegionHeightLevel, constraint?: RiverHeightConstraint, rng?: RandomStreams
  ) => pickBiomeAtHeight(landType, adjacent, regionId, requiredHeight, constraint, rng, generationLog.detail);

  const regionRoadGenerator = createRegionRoadGenerator(generationLog, __profiled);

  const { generateRoadsForRegion, ensureRoadAdjacentTractPoiAndTrail } = regionRoadGenerator;

  type RiverConnectionType = 'start' | 'end';

  type RiverEndpointTouch = {
    riverId: number;
    endpointType: RiverConnectionType;
    vertex: RiverVertex;
  };

  type RiverHeightConstraint = {
    minHeight?: RegionHeightLevel;
    maxHeight?: RegionHeightLevel;
    preferredHeight?: RegionHeightLevel;
    reasons: string[];
  };

  const WILD_CENTRAL_POI_KINDS: CentralPoiKind[] = ['lair', 'ruins', 'cursed_place', 'holy_place'];

  const BIOMES: Record<BiomeId, Biome> = {
    ...AUTOMATIC_BIOMES,
    ...Object.fromEntries(Object.entries(MANUAL_BIOMES).map(([key, biome]) => {
      const id = key as ManualBiomeId;
      return [id, {
        id, label: biome.ru, color: catalog[id].color, heightLevel: biome.height,
        primaryEmoji: biome.emoji, secondaryEmojis: [...biome.secondaryEmojis],
        wildWeight: 0, settledWeight: 0,
      } satisfies Biome];
    })) as Record<ManualBiomeId, Biome>,
  };

  const HEX_EDGE_DIRECTIONS: AxialHex[] = [
    { q: 1, r: 0 },
    { q: 0, r: 1 },
    { q: -1, r: 1 },
    { q: -1, r: 0 },
    { q: 0, r: -1 },
    { q: 1, r: -1 }
  ];

  const RIVER_SLOPE_RADIUS = 10;

  const RIVER_SLOPE_DIRECTIONS = ([
    { label: 'E', vector: toPixel(1, 0) },
    { label: 'NE', vector: toPixel(1, -1) },
    { label: 'NW', vector: toPixel(0, -1) },
    { label: 'W', vector: toPixel(-1, 0) },
    { label: 'SW', vector: toPixel(-1, 1) },
    { label: 'SE', vector: toPixel(0, 1) }
  ] satisfies { label: RiverSlopeDirection; vector: { x: number; y: number } }[]).map((direction) => {
    const length = Math.hypot(direction.vector.x, direction.vector.y) || 1;
    return {
      label: direction.label,
      vector: { x: direction.vector.x / length, y: direction.vector.y / length }
    };
  });

  function hexDistanceFromCenter(hex: AxialHex): number {
    return (Math.abs(hex.q) + Math.abs(hex.q + hex.r) + Math.abs(hex.r)) / 2;
  }

  function assignCentralPoiKindForRegion(biomeLandType: BiomeLandType, sizeCategory: Region['sizeCategory'], rng: RandomStreams = fallbackRandomStreams): CentralPoiKind {
    if (biomeLandType === 'wild') return randomFrom(WILD_CENTRAL_POI_KINDS, poiRandomStreams(rng));
    if (sizeCategory === 'vast_land') return 'capital';
    if (sizeCategory === 'land' || sizeCategory === 'large_region') return 'city';
    if (sizeCategory === 'region' || sizeCategory === 'small_region') return 'town';
    return 'village';
  }

  function rollTractTargetSize(rng: RandomStreams = fallbackRandomStreams): number {
    return rollRegionSizeInCategory('tract', rng);
  }

  const getAdjacentRegionBiomes = __profiled('getAdjacentRegionBiomes', getAdjacentRegionBiomesImpl);

  function getAdjacentRegionBiomesImpl(regionHexes: AxialHex[], regionByHexKey: Map<string, Region>): BiomeId[] {
    const biomeIds = new Set<BiomeId>();

    for (const hex of regionHexes) {
      for (const neighbor of getHexNeighbors(hex)) {
        const neighborRegion = regionByHexKey.get(hexKey(neighbor));

        if (neighborRegion?.biomeId) {
          biomeIds.add(neighborRegion.biomeId);
        }
      }
    }

    return Array.from(biomeIds);
  }

  function getRiverEndpointReason(
    index: number,
    lastIndex: number,
    vertexKey: string,
    lakeVertexKeys: Set<string>,
    confluenceVertexKeys: Set<string>,
    regionBoundaryVertexKeys: Set<string>,
    endpoint: 'start' | 'end'
  ): RiverSector['startReason'] | RiverSector['endReason'] {
    if (lakeVertexKeys.has(vertexKey)) return 'lake';
    if (confluenceVertexKeys.has(vertexKey)) return 'river_confluence';
    if (endpoint === 'start' && index === 0) return 'river_start';
    if (endpoint === 'end' && index === lastIndex) return 'river_end';
    if (regionBoundaryVertexKeys.has(vertexKey)) return 'region_boundary';
    return 'split';
  }

  function getRiverSectorAssignedRegion(
    edgeKeys: string[],
    assignedRegionByEdge: Map<string, number>,
    fallbackRegionId: number
  ): number {
    for (const edgeKey of edgeKeys) {
      const assignedRegionId = assignedRegionByEdge.get(edgeKey);
      if (assignedRegionId !== undefined) return assignedRegionId;
    }
    return fallbackRegionId;
  }

  function getRegionBoundaryVertexKeys(regions: Region[]): Set<string> {
    const regionIdsByVertexKey = new Map<string, Set<number>>();

    for (const region of regions) {
      for (const hex of region.hexes) {
        for (const vertex of getHexCornerPoints(hex)) {
          const regionIds = regionIdsByVertexKey.get(vertex.key) ?? new Set<number>();
          regionIds.add(region.id);
          regionIdsByVertexKey.set(vertex.key, regionIds);
        }
      }
    }

    const boundaryVertexKeys = new Set<string>();
    for (const [vertexKey, regionIds] of regionIdsByVertexKey.entries()) {
      if (regionIds.size > 1) boundaryVertexKeys.add(vertexKey);
    }
    return boundaryVertexKeys;
  }

  function getExistingRiverSectorBreakIndices(river: River, vertexPath: RiverVertex[]): Set<number> {
    const sectorBoundaryVertexKeys = new Set<string>();
    for (const sector of river.sectors ?? []) {
      sectorBoundaryVertexKeys.add(sector.startVertexKey);
      sectorBoundaryVertexKeys.add(sector.endVertexKey);
    }

    const breakIndices = new Set<number>();
    vertexPath.forEach((vertex, index) => {
      if (sectorBoundaryVertexKeys.has(vertex.key)) breakIndices.add(index);
    });
    return breakIndices;
  }

  type AssignRiverSectorsOptions = { recalculatedRegionId?: number };

  function validateExistingRiverEdgeFullnessPreserved(previousRivers: River[], nextRivers: River[]): boolean {
    const previousFullnessByEdge = getRiverCrossingFullnessByEdge(previousRivers);
    const nextFullnessByEdge = getRiverCrossingFullnessByEdge(nextRivers);
    const changedEdges: Array<{ edgeKey: string; previousFullness: RiverFullness; nextFullness: RiverFullness }> = [];

    for (const [edgeKey, previousFullness] of previousFullnessByEdge.entries()) {
      const nextFullness = nextFullnessByEdge.get(edgeKey);
      if (nextFullness !== undefined && nextFullness < previousFullness) {
        changedEdges.push({ edgeKey, previousFullness, nextFullness });
      }
    }

    if (changedEdges.length > 0) {
      generationLog.warning('Rejecting river update because existing river edge fullness decreased', { changedEdges });
      return false;
    }
    return true;
  }

  function buildSeaMouthBoundary(seaHexKeys: Iterable<string>): { edgeKeys: Set<string>; vertexKeys: Set<string> } {
    const edgeKeys = new Set<string>();
    const vertexKeys = new Set<string>();
    for (const key of seaHexKeys) {
      const hex = parseHexKey(key);
      const corners = getHexCornerPoints(hex);
      for (const corner of corners) vertexKeys.add(corner.key);
      for (let i = 0; i < corners.length; i += 1) {
        edgeKeys.add(getRiverEdgeKey(corners[i], corners[(i + 1) % corners.length]));
      }
    }
    return { edgeKeys, vertexKeys };
  }

  function assignRiverSectorsImpl(
    rivers: River[],
    lakes: Lake[],
    regions: Region[] = [],
    candidateHexes: AxialHex[] = [],
    seaHexKeys: Iterable<string> = [],
    options: AssignRiverSectorsOptions = {}
  ): River[] {
    const riversById = new Map<number | string, River>();
    for (const river of rivers) riversById.set(river.id, river);

    const riverIdsByVertexKey = new Map<string, Set<number | string>>();
    for (const river of rivers) {
      for (const vertex of river.vertexPath ?? []) {
        const riverIds = riverIdsByVertexKey.get(vertex.key) ?? new Set<number | string>();
        riverIds.add(river.id);
        riverIdsByVertexKey.set(vertex.key, riverIds);
      }
    }

    const lakeExteriorVertexKeysByLakeId = new Map<number, Set<string>>();
    const lakeVertexKeys = new Set<string>();
    const regionBoundaryVertexKeys = getRegionBoundaryVertexKeys(regions);
    for (const lake of lakes) {
      const exteriorKeys = new Set(getRegionExteriorVertices(lake.hexes).map((vertex) => vertex.key));
      lakeExteriorVertexKeysByLakeId.set(lake.lakeId, exteriorKeys);
      for (const key of exteriorKeys) lakeVertexKeys.add(key);
    }

    const nextRivers = rivers.map((river) => {
      try {
        const vertexPath = river.vertexPath ?? [];
        if (vertexPath.length < 2) {
          generationLog.warning('Could not assign river sectors: river path is too short', { riverId: river.id, vertexCount: vertexPath.length });
          return { ...river, sectors: [] };
        }

        const lastIndex = vertexPath.length - 1;
        const existingFullnessByEdge = getRiverSectorFullnessByEdge(river);
        const existingAssignedRegionByEdge = getRiverSectorAssignedRegionByEdge(river);
        const fallbackFullness = getRiverFallbackFullness(river);
        const breakIndices = getExistingRiverSectorBreakIndices(river, vertexPath);
        breakIndices.add(0);
        breakIndices.add(lastIndex);
        const confluenceVertexKeys = new Set<string>();
        vertexPath.forEach((vertex, index) => {
          const riverIds = riverIdsByVertexKey.get(vertex.key);
          if (riverIds && Array.from(riverIds).some((riverId) => riverId !== river.id)) {
            confluenceVertexKeys.add(vertex.key);
            breakIndices.add(index);
          }
          // Joining a new region can turn an old river vertex into a region-boundary vertex.
          // That must not create a new sector by itself: existing sector borders are restored
          // from river.sectors above, while true topology changes (confluences and lakes)
          // still add their own break points here.
        });

        for (const lakeVertexKeysForLake of lakeExteriorVertexKeysByLakeId.values()) {
          const firstLakeContactIndex = vertexPath.findIndex((vertex) => lakeVertexKeysForLake.has(vertex.key));
          if (firstLakeContactIndex > 0 && firstLakeContactIndex < lastIndex) {
            breakIndices.add(firstLakeContactIndex);
          }
        }

        const sortedBreakIndices = Array.from(breakIndices).sort((a, b) => a - b);
        const sectors: RiverSector[] = [];

        for (let i = 1; i < sortedBreakIndices.length; i += 1) {
          const fromIndex = sortedBreakIndices[i - 1];
          const toIndex = sortedBreakIndices[i];
          if (toIndex <= fromIndex) continue;

          const sectorPath = vertexPath.slice(fromIndex, toIndex + 1);
          if (sectorPath.length < 2) continue;

          const edgeKeys: string[] = [];
          for (let pathIndex = 1; pathIndex < sectorPath.length; pathIndex += 1) {
            edgeKeys.push(getRiverEdgeKey(sectorPath[pathIndex - 1], sectorPath[pathIndex]));
          }

          const sectorIndex = sectors.length + 1;
          const knownSectorFullness = edgeKeys
            .map((edgeKey) => existingFullnessByEdge.get(edgeKey))
            .find((fullness): fullness is RiverFullness => Boolean(fullness));
          const baseFullness = knownSectorFullness ?? fallbackFullness;
          const startReason = getRiverEndpointReason(
            fromIndex,
            lastIndex,
            sectorPath[0].key,
            lakeVertexKeys,
            confluenceVertexKeys,
            regionBoundaryVertexKeys,
            'start'
          ) as RiverSector['startReason'];
          const endReason = getRiverEndpointReason(
            toIndex,
            lastIndex,
            sectorPath[sectorPath.length - 1].key,
            lakeVertexKeys,
            confluenceVertexKeys,
            regionBoundaryVertexKeys,
            'end'
          ) as RiverSector['endReason'];
          const assignedRegionId = getRiverSectorAssignedRegion(edgeKeys, existingAssignedRegionByEdge, river.regionId);
          const fullness = baseFullness;
          sectors.push({
            id: `${river.id}:sector:${sectorIndex}`,
            riverId: river.id,
            sectorIndex,
            vertexPath: sectorPath,
            edgeKeys,
            startVertexKey: sectorPath[0].key,
            endVertexKey: sectorPath[sectorPath.length - 1].key,
            startReason,
            endReason,
            fullness,
            assignedRegionId
          });
        }

        return { ...river, sectors };
      } catch (error) {
        // Constraint rejections return normally; an exception is a programming error.
        throw error;
      }
    });

    for (const river of nextRivers) {
      if (!river.sectors || river.sectors.length === 0) {
        generationLog.warning('River has no sectors after assignRiverSectors', river);
      }
    }
    return nextRivers;
  }

  const assignRiverSectors = __profiled('assignRiverSectors', assignRiverSectorsImpl);

  function getRiverPathEdgeKeysImpl(vertexPath: RiverVertex[], riverGraph: RiverGraph): string[] | undefined {
    if (!vertexPath || vertexPath.length < 2) return [];
    const edgeKeys: string[] = [];
    for (let i = 1; i < vertexPath.length; i += 1) {
      const segmentEdge = riverGraph.edges.get(edgeKey(vertexPath[i - 1], vertexPath[i]));
      if (!segmentEdge) return undefined;
      edgeKeys.push(segmentEdge.key);
    }
    return edgeKeys;
  }

  const getRiverPathEdgeKeys = __profiled('  ↳ getRiverPathEdgeKeys', getRiverPathEdgeKeysImpl);

  const getRiverHeightConstraintForCandidateRegion = __profiled('getRiverHeightConstraintForCandidateRegion', getRiverHeightConstraintForCandidateRegionImpl);

  function getRiverHeightConstraintForCandidateRegionImpl(
    candidateRegion: Region,
    existingRegions: Region[],
    existingRivers: River[],
    candidateHexes: AxialHex[]
  ): RiverHeightConstraint {
    const riverGraph = buildRiverGraphForRegion(
      candidateRegion.hexes,
      candidateRegion.hexes,
      candidateHexes
    );
    const touchingEndpoints = findRiverEndpointsTouchingRegion(
      candidateRegion,
      existingRivers,
      riverGraph
    );

    let minHeight: RegionHeightLevel | undefined;
    let maxHeight: RegionHeightLevel | undefined;
    const reasons: string[] = [];

    for (const endpoint of touchingEndpoints) {
      const existingRegion = findRegionTouchingVertex(endpoint.vertex, existingRegions);
      const touchingHeight = existingRegion?.heightLevel;
      if (!touchingHeight) continue;

      if (endpoint.endpointType === 'end') {
        maxHeight = Math.min(maxHeight ?? touchingHeight, touchingHeight) as RegionHeightLevel;
        reasons.push(`incoming river ${endpoint.riverId}: new height <= ${touchingHeight}`);
      }

      if (endpoint.endpointType === 'start') {
        minHeight = Math.max(minHeight ?? touchingHeight, touchingHeight) as RegionHeightLevel;
        reasons.push(`outgoing river ${endpoint.riverId}: new height >= ${touchingHeight}`);
      }
    }

    const preferredHeight = getOnlyOutgoingRiversPreferredHeight(
      touchingEndpoints.map((endpoint) => {
        const river = existingRivers.find((item) => item.id === endpoint.riverId);
        return {
          endpointType: endpoint.endpointType,
          touchingHeight: findRegionTouchingVertex(endpoint.vertex, existingRegions)?.heightLevel,
          fullness: river ? getRiverEndpointSectorFullness(river, endpoint.vertex.key) : undefined
        };
      })
    );
    if (preferredHeight !== undefined) {
      reasons.push(`only outgoing rivers: prefer height ${preferredHeight}`);
    }

    return { minHeight, maxHeight, preferredHeight, reasons };
  }

  function getRegionVertexKeys(regionHexes: AxialHex[]): Set<string> {
    const keys = new Set<string>();
    for (const hex of regionHexes) {
      for (const corner of getHexCornerPoints(hex)) keys.add(corner.key);
    }
    return keys;
  }

  function trimOutgoingRiverStartAwayFromRegion(river: River, regionHexes: AxialHex[]): River | null {
    const regionVertexKeys = getRegionVertexKeys(regionHexes);
    const trimmedPath = [...river.vertexPath];

    while (trimmedPath.length > 0 && regionVertexKeys.has(trimmedPath[0].key)) {
      trimmedPath.shift();
    }

    if (trimmedPath.length < 2) return null;
    return { ...river, vertexPath: trimmedPath };
  }

  function getConflictingOutgoingRiverIds(
    touchingEndpoints: RiverEndpointTouch[],
    existingRegions: Region[],
    riverHeightConstraint: RiverHeightConstraint
  ): number[] {
    if (
      riverHeightConstraint.minHeight === undefined ||
      riverHeightConstraint.maxHeight === undefined ||
      riverHeightConstraint.minHeight <= riverHeightConstraint.maxHeight
    ) return [];

    const maxHeight = riverHeightConstraint.maxHeight;
    return touchingEndpoints
      .filter((endpoint) => endpoint.endpointType === 'start')
      .filter((endpoint) => {
        const touchingRegion = findRegionTouchingVertex(endpoint.vertex, existingRegions);
        return (touchingRegion?.heightLevel ?? 1) > maxHeight;
      })
      .map((endpoint) => endpoint.riverId);
  }

  function trimConflictingOutgoingRiversAwayFromRegion(
    rivers: River[],
    conflictingOutgoingRiverIds: number[],
    regionHexes: AxialHex[],
    regionId: number
  ): River[] {
    const conflictingSet = new Set(conflictingOutgoingRiverIds);
    return rivers.flatMap((river) => {
      if (!conflictingSet.has(river.id)) return [river];
      const originalStartVertex = river.vertexPath[0]?.key;
      const originalLength = river.vertexPath.length;
      const trimmedRiver = trimOutgoingRiverStartAwayFromRegion(river, regionHexes);
      generationLog.warning('Trimming outgoing river start away from new region', {
        regionId,
        riverId: river.id,
        originalStartVertex,
        originalLength,
        newStartVertex: trimmedRiver?.vertexPath[0]?.key,
        newLength: trimmedRiver?.vertexPath.length ?? 0,
        removed: trimmedRiver === null,
      });
      return trimmedRiver ? [trimmedRiver] : [];
    });
  }

  function rollRegionTargetSize(rng: RandomStreams = fallbackRandomStreams): number {
    const roll = randomInt(1, 100, rng);
    if (roll <= 5) return randomInt(6, 10, rng);
    if (roll <= 40) return randomInt(11, 20, rng);
    if (roll <= 65) return randomInt(21, 30, rng);
    if (roll <= 83) return randomInt(31, 40, rng);
    if (roll <= 95) return randomInt(41, 50, rng);
    return randomInt(51, 60, rng);
  }

  function createEmptyRiverSlopeDirectionScores(): Record<RiverSlopeDirection, number> {
    return {
      E: 0,
      NE: 0,
      NW: 0,
      W: 0,
      SW: 0,
      SE: 0
    };
  }

  function getNearestRiverSlopeDirection(from: RiverVertex, to: RiverVertex): RiverSlopeDirection {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (length === 0) return 'E';

    const nx = dx / length;
    const ny = dy / length;
    let best = RIVER_SLOPE_DIRECTIONS[0];
    let bestDot = -Infinity;
    for (const direction of RIVER_SLOPE_DIRECTIONS) {
      const dot = nx * direction.vector.x + ny * direction.vector.y;
      if (dot > bestDot) {
        bestDot = dot;
        best = direction;
      }
    }
    return best.label;
  }

  function buildRiverEdgeHexesByKey(hexes: AxialHex[]): Map<string, AxialHex[]> {
    const edgeHexesByKey = new Map<string, AxialHex[]>();
    for (const hex of hexes) {
      for (const edge of getHexEdgesAsVertexPairs(hex)) {
        const edgeHexes = edgeHexesByKey.get(edge.edgeKey) ?? [];
        edgeHexes.push(hex);
        edgeHexesByKey.set(edge.edgeKey, edgeHexes);
      }
    }
    return edgeHexesByKey;
  }

  function getRiverSlopeEdgeDistance(centerHex: AxialHex, edgeKeyValue: string, edgeHexesByKey: Map<string, AxialHex[]>): number | null {
    const edgeHexes = edgeHexesByKey.get(edgeKeyValue);
    if (!edgeHexes || edgeHexes.length === 0) return null;
    return Math.min(...edgeHexes.map((hex) => hexDistance(centerHex, hex)));
  }

  function createRandomRiverSlopeInfo(radius: number, rng: RandomStreams = fallbackRandomStreams): RiverSlopeInfo {
    const direction = randomFrom(RIVER_SLOPE_DIRECTIONS, rng);
    const directionScores = createEmptyRiverSlopeDirectionScores();
    directionScores[direction.label] = 1;

    return {
      radius,
      edgeCount: 0,
      totalContribution: 1,
      vector: direction.vector,
      strength: 1,
      confidence: 1,
      direction: direction.label,
      directionScores
    };
  }

  const calculateRiverSlopeInfo = __profiled('calculateRiverSlopeInfo', calculateRiverSlopeInfoImpl);

  function calculateRiverSlopeInfoImpl(
    centerHex: AxialHex,
    existingHexes: AxialHex[],
    rivers: River[],
    radius = RIVER_SLOPE_RADIUS, rng: RandomStreams = fallbackRandomStreams
  ): RiverSlopeInfo {
    const directionScores = createEmptyRiverSlopeDirectionScores();
    const edgeHexesByKey = buildRiverEdgeHexesByKey(existingHexes);
    let edgeCount = 0;

    for (const river of rivers) {
      for (const sector of river.sectors) {
        for (let i = 1; i < sector.vertexPath.length; i += 1) {
          const from = sector.vertexPath[i - 1];
          const to = sector.vertexPath[i];
          const currentEdgeKey = getRiverEdgeKey(from, to);
          const rawDistance = getRiverSlopeEdgeDistance(centerHex, currentEdgeKey, edgeHexesByKey);
          if (rawDistance === null || rawDistance > radius) continue;

          const distance = Math.max(1, rawDistance);
          const contribution = sector.fullness / distance;
          const direction = getNearestRiverSlopeDirection(from, to);
          directionScores[direction] += contribution;
          edgeCount += 1;
        }
      }
    }

    let vector = { x: 0, y: 0 };
    for (const direction of RIVER_SLOPE_DIRECTIONS) {
      const score = directionScores[direction.label];
      vector = {
        x: vector.x + direction.vector.x * score,
        y: vector.y + direction.vector.y * score
      };
    }

    const totalContribution = Object.values(directionScores).reduce((sum, score) => sum + score, 0);
    if (totalContribution <= 0) {
      return createRandomRiverSlopeInfo(radius, rng);
    }

    const strength = Math.hypot(vector.x, vector.y);
    const confidence = totalContribution > 0 ? strength / totalContribution : 0;
    const direction = strength > 0
      ? RIVER_SLOPE_DIRECTIONS.reduce((best, current) => (
        vector.x * current.vector.x + vector.y * current.vector.y > vector.x * best.vector.x + vector.y * best.vector.y
          ? current
          : best
      ), RIVER_SLOPE_DIRECTIONS[0]).label
      : 'none';

    return {
      radius,
      edgeCount,
      totalContribution,
      vector,
      strength,
      confidence,
      direction,
      directionScores
    };
  }

  type RiverEndpointIssue =
    | 'start_not_region_boundary'
    | 'end_not_region_boundary'
    | 'start_not_candidate_boundary_when_candidates_exist'
    | 'end_not_candidate_boundary_when_candidates_exist'
    | 'first_edge_not_boundary'
    | 'last_edge_not_boundary'
    | 'first_edge_not_candidate_boundary_when_candidates_exist'
    | 'last_edge_not_candidate_boundary_when_candidates_exist'
    | 'path_too_short'
    | 'segment_not_in_graph';

  const findFillableEnclosedEmptyAreas = __profiled(
    'findFillableEnclosedEmptyAreas (замыкания, каждый шаг роста)', scanRegionEnclosures);

  function generateConnectedRegionFromAnchorImpl(
    anchor: AxialHex, size: number, occupied: Set<string>, zeroWeight = new Set<string>(),
    neutralWeight = new Set<string>(), rng: RandomStreams = fallbackRandomStreams
  ): AxialHex[] {
    return growConnectedRegion(anchor, size, occupied, zeroWeight, neutralWeight, rng, findFillableEnclosedEmptyAreas);
  }

  const generateConnectedRegionFromAnchor = __profiled('generateConnectedRegionFromAnchor', generateConnectedRegionFromAnchorImpl);

  function generateFallbackTractFromAnchor(
    anchor: AxialHex, occupied: Set<string>, size?: number, rng: RandomStreams = fallbackRandomStreams
  ): AxialHex[] {
    return growFallbackTract(anchor, occupied, size ?? rollTractTargetSize(rng), rng, findFillableEnclosedEmptyAreas);
  }

  function getSeaComponentIds(seaKeys: Set<string>): Map<string, number> {
    const componentIds = new Map<string, number>();
    let nextComponentId = 0;

    for (const seaKey of seaKeys) {
      if (componentIds.has(seaKey)) continue;

      const componentId = nextComponentId;
      nextComponentId += 1;
      const queue = [seaKey];
      componentIds.set(seaKey, componentId);

      for (let index = 0; index < queue.length; index += 1) {
        const currentKey = queue[index];
        for (const neighbor of getHexNeighbors(parseHexKey(currentKey))) {
          const neighborKey = hexKey(neighbor);
          if (!seaKeys.has(neighborKey) || componentIds.has(neighborKey)) continue;
          componentIds.set(neighborKey, componentId);
          queue.push(neighborKey);
        }
      }
    }

    return componentIds;
  }

  function getSeaKeysToFillForTractSeaTouch(
    tractHexes: AxialHex[],
    existingSeaKeys: Set<string>,
    candidateHexes: AxialHex[],
    hexTerrainByKey: Map<string, HexTerrainData>,
    rivers: River[]
  ): string[] {
    const seaComponentIds = getSeaComponentIds(existingSeaKeys);
    const touchedSeaComponentIds = new Set<number>();
    const tractKeys = new Set(tractHexes.map(hexKey));
    for (const tractHex of tractHexes) {
      for (const neighbor of getHexNeighbors(tractHex)) {
        const componentId = seaComponentIds.get(hexKey(neighbor));
        if (componentId !== undefined) touchedSeaComponentIds.add(componentId);
      }
    }

    if (touchedSeaComponentIds.size === 0) return [];

    const touchedSeaKeys = new Set<string>();
    for (const [seaKey, componentId] of seaComponentIds) {
      if (touchedSeaComponentIds.has(componentId)) touchedSeaKeys.add(seaKey);
    }

    const eligibleKeys = new Set<string>();
    for (const candidate of candidateHexes) {
      const key = hexKey(candidate);
      if (!getHexNeighbors(candidate).some((neighbor) => tractKeys.has(hexKey(neighbor)))) continue;
      if (hexTerrainByKey.get(key)?.terrainOverride === 'lake') continue;
      if (hexTouchesLake(candidate, hexTerrainByKey)) continue;
      if (getRiversForHex(candidate, rivers).length > 0) continue;
      eligibleKeys.add(key);
    }

    if (eligibleKeys.size === 0) return [];

    const seaAndEligibleKeys = new Set<string>(touchedSeaKeys);
    for (const key of eligibleKeys) seaAndEligibleKeys.add(key);
    const connectedToTouchedSea = getConnectedSeaComponent(touchedSeaKeys, seaAndEligibleKeys);

    return Array.from(eligibleKeys).filter((key) => connectedToTouchedSea.has(key));
  }

  const getCandidateHexes = __profiled('getCandidateHexes', getCandidateHexesImpl);

  const COAST_SPAN_CAP = 400;

  const SEA_CANDIDATE_RADIUS = 3;

  const START_REGION_AUTO_COAST_PROBABILITY = 0.3;

  function computeMapMaxSpanTiles(allRegionHexes: AxialHex[]): number {
    if (allRegionHexes.length === 0) return 0;
    let minQ = Infinity, maxQ = -Infinity, minR = Infinity, maxR = -Infinity, minS = Infinity, maxS = -Infinity;
    for (const hex of allRegionHexes) {
      const s = -hex.q - hex.r;
      if (hex.q < minQ) minQ = hex.q;
      if (hex.q > maxQ) maxQ = hex.q;
      if (hex.r < minR) minR = hex.r;
      if (hex.r > maxR) maxR = hex.r;
      if (s < minS) minS = s;
      if (s > maxS) maxS = s;
    }
    return Math.max(maxQ - minQ, maxR - minR, maxS - minS);
  }

  function coastProbabilityFromSpan(span: number): number {
    return Math.min(span, COAST_SPAN_CAP) / COAST_SPAN_CAP;
  }

  function regionForcesCoastContinuation(regionHexes: AxialHex[], seaKeys: Set<string>): boolean {
    if (seaKeys.size === 0) return false;
    const regionSet = new Set(regionHexes.map(hexKey));
    for (const hex of regionHexes) {
      for (const neighbor of getHexNeighbors(hex)) {
        if (regionSet.has(hexKey(neighbor))) continue;
        for (const second of getHexNeighbors(neighbor)) {
          if (seaKeys.has(hexKey(second))) return true;
        }
      }
    }
    return false;
  }

  function regionHasOutgoingRiverToExistingRegion(touchingEndpoints: RiverEndpointTouch[]): boolean {
    return touchingEndpoints.some((endpoint) => endpoint.endpointType === 'start');
  }

  function getHexSameRegionNeighborCount(hex: AxialHex, regionKeys: Set<string>): number {
    return getHexNeighbors(hex).filter((neighbor) => regionKeys.has(hexKey(neighbor))).length;
  }

  function chooseCoastalCenterHex(regionHexes: AxialHex[], seaKeys: Set<string>, rivers: River[], rng: RandomStreams = fallbackRandomStreams): AxialHex | null {
    const regionKeys = new Set(regionHexes.map(hexKey));
    const candidates = regionHexes.filter((hex) => {
      const seaNeighbors = getHexNeighbors(hex).filter((neighbor) => seaKeys.has(hexKey(neighbor)));
      if (seaNeighbors.length === 0) return false;
      return rivers.some((river) => {
        const mouth = river.vertexPath?.[river.vertexPath.length - 1];
        if (!mouth) return false;
        if (getRiversForHex(hex, [river]).length === 0) return false;
        return seaNeighbors.some((seaHex) => seaHexTouchesRiverMouth(seaHex, mouth));
      });
    });
    if (candidates.length === 0) return null;

    const maxNeighborCount = Math.max(...candidates.map((hex) => getHexSameRegionNeighborCount(hex, regionKeys)));
    return randomFrom(candidates.filter((hex) => getHexSameRegionNeighborCount(hex, regionKeys) === maxNeighborCount), rng);
  }

  function chooseRiverMouthCenterHex(regionHexes: AxialHex[], rivers: River[], rng: RandomStreams = fallbackRandomStreams): AxialHex | null {
    const regionKeys = new Set(regionHexes.map(hexKey));
    const boundaryMouths = rivers
      .map((river) => {
        const mouth = river.vertexPath?.[river.vertexPath.length - 1];
        if (!mouth || !isRegionExteriorVertex(mouth, regionHexes)) return null;
        return {
          river,
          mouth,
          fullness: getRiverEndpointSectorFullness(river, mouth.key)
        };
      })
      .filter((mouth): mouth is { river: River; mouth: RiverVertex; fullness: RiverFullness } => mouth !== null);
    if (boundaryMouths.length === 0) return null;

    const maxFullness = Math.max(...boundaryMouths.map(({ fullness }) => fullness));
    const fullestBoundaryMouths = boundaryMouths.filter(({ fullness }) => fullness === maxFullness);
    const candidateByKey = new Map<string, AxialHex>();
    for (const hex of regionHexes) {
      const touchesFullestBoundaryMouth = fullestBoundaryMouths.some(({ river, mouth }) => {
        if (getRiversForHex(hex, [river]).length === 0) return false;
        return getHexCornerPoints(hex).some((corner) => corner.key === mouth.key);
      });
      if (touchesFullestBoundaryMouth) candidateByKey.set(hexKey(hex), hex);
    }

    const candidates = Array.from(candidateByKey.values());
    if (candidates.length === 0) return null;

    const maxNeighborCount = Math.max(...candidates.map((hex) => getHexSameRegionNeighborCount(hex, regionKeys)));
    return randomFrom(candidates.filter((hex) => getHexSameRegionNeighborCount(hex, regionKeys) === maxNeighborCount), rng);
  }

  function getClaimableSeaNeighborKey(
    hex: AxialHex,
    regionKeys: Set<string>,
    occupiedRegionKeys: Set<string>,
    existingTerrain: Map<string, HexTerrainData>,
    allowedSeaKeys?: Set<string>
  ): string | null {
    const neighbors = getHexNeighbors(hex)
      .filter((neighbor) => {
        const key = hexKey(neighbor);
        if (allowedSeaKeys && !allowedSeaKeys.has(key)) return false;
        return !regionKeys.has(key) && !occupiedRegionKeys.has(key) && !existingTerrain.get(key)?.terrainOverride;
      })
      .sort((left, right) => hexDistanceFromCenter(right) - hexDistanceFromCenter(left));

    return neighbors[0] ? hexKey(neighbors[0]) : null;
  }

  function getSeaCandidateHexesForRegion(
    regionHexes: AxialHex[],
    existingTerrain: Map<string, HexTerrainData>,
    occupiedRegionKeys: Set<string>
  ): Map<string, AxialHex> {
    const regionKeys = new Set(regionHexes.map(hexKey));
    const candidates = new Map<string, AxialHex>();
    const visited = new Set<string>(regionKeys);
    const queue = regionHexes.map((hex) => ({ hex, distance: 0 }));

    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      const { hex, distance } = queue[cursor];
      if (distance >= SEA_CANDIDATE_RADIUS) continue;

      for (const neighbor of getHexNeighbors(hex)) {
        const key = hexKey(neighbor);
        if (visited.has(key)) continue;
        visited.add(key);

        if (regionKeys.has(key) || occupiedRegionKeys.has(key) || existingTerrain.get(key)?.terrainOverride) continue;
        candidates.set(key, neighbor);
        queue.push({ hex: neighbor, distance: distance + 1 });
      }
    }

    return candidates;
  }

  function chooseSeaCandidateKeyForRiverMouth(
    candidates: Map<string, AxialHex>,
    mouth: RiverVertex,
    previousVertex?: RiverVertex
  ): string | null {
    const direction = previousVertex
      ? { x: mouth.x - previousVertex.x, y: mouth.y - previousVertex.y }
      : null;
    const directionLength = direction ? Math.hypot(direction.x, direction.y) : 0;
    const touching = Array.from(candidates.entries())
      .filter(([, hex]) => seaHexTouchesRiverMouth(hex, mouth))
      .sort(([, left], [, right]) => {
        const leftCenter = toPixel(left.q, left.r);
        const rightCenter = toPixel(right.q, right.r);
        if (direction && directionLength > 0) {
          const leftVector = { x: leftCenter.x - mouth.x, y: leftCenter.y - mouth.y };
          const rightVector = { x: rightCenter.x - mouth.x, y: rightCenter.y - mouth.y };
          const leftProjection = (leftVector.x * direction.x + leftVector.y * direction.y) / directionLength;
          const rightProjection = (rightVector.x * direction.x + rightVector.y * direction.y) / directionLength;
          if (Math.abs(leftProjection - rightProjection) > 1e-6) return rightProjection - leftProjection;
        }
        return Math.hypot(leftCenter.x - mouth.x, leftCenter.y - mouth.y) - Math.hypot(rightCenter.x - mouth.x, rightCenter.y - mouth.y);
      });
    return touching[0]?.[0] ?? null;
  }

  function extendSeaToCoastalCenterCandidate(
    regionHexes: AxialHex[],
    centerHex: AxialHex,
    existingRegions: Region[],
    seaHexKeys: string[],
    existingTerrain: Map<string, HexTerrainData>,
    occupiedRegionKeys: Set<string>,
    rivers: River[],
    allowedMouthVertexKeys: Set<string>,
    roads: Road[] = [], rng: RandomStreams = fallbackRandomStreams
  ): string[] {
    const seaKeys = new Set(seaHexKeys);
    if (chooseCoastalCenterHex(regionHexes, seaKeys, rivers, rng)) return Array.from(seaKeys);

    const regionKeys = new Set(regionHexes.map(hexKey));
    const rawCandidates = getSeaCandidateHexesForRegion(regionHexes, existingTerrain, occupiedRegionKeys);
    const centerHexKeys = new Set([hexKey(centerHex), ...getRegionCenterHexKeys(existingRegions)]);
    const nonSeaKeys = getNonSeaCandidateKeys(rawCandidates, rivers, roads, existingTerrain, allowedMouthVertexKeys, regionHexes, centerHexKeys);
    const candidateKeySet = new Set(removeNonSeaCandidates(rawCandidates, nonSeaKeys).keys());
    const riverHexes = regionHexes
      .filter((hex) => rivers.some((river) => {
        const mouth = river.vertexPath?.[river.vertexPath.length - 1];
        return Boolean(mouth && getHexCornerPoints(hex).some((corner) => corner.key === mouth.key));
      }))
      .sort((left, right) => hexDistanceFromCenter(right) - hexDistanceFromCenter(left));

    for (const hex of riverHexes) {
      const seaKey = getClaimableSeaNeighborKey(hex, regionKeys, occupiedRegionKeys, existingTerrain, candidateKeySet);
      if (!seaKey) continue;
      // Один слой: добавляем только примыкающий к региону морской гекс, без многошаговых путей.
      seaKeys.add(seaKey);
      if (chooseCoastalCenterHex(regionHexes, seaKeys, rivers, rng)) break;
    }

    return Array.from(seaKeys);
  }

  function computeSeaHexKeysForCoastalRegionImpl(
    regionHexes: AxialHex[],
    centerHex: AxialHex,
    existingTerrain: Map<string, HexTerrainData>,
    occupiedRegionKeys: Set<string>,
    existingRegions: Region[],
    rivers: River[],
    regionId: number,
    roads: Road[] = []
  ): string[] {
    const allowedMouthVertexKeys = getRiverMouthVertexKeys(rivers);
    const rawCandidates = getSeaCandidateHexesForRegion(regionHexes, existingTerrain, occupiedRegionKeys);
    const mouthSeaKeyByVertex = new Map<string, string>();
    for (const river of rivers) {
      const path = river.vertexPath ?? [];
      if (path.length < 2) continue;
      const mouth = path[path.length - 1];
      if (!allowedMouthVertexKeys.has(mouth.key) || mouthSeaKeyByVertex.has(mouth.key)) continue;
      const mouthSeaKey = chooseSeaCandidateKeyForRiverMouth(rawCandidates, mouth, path[path.length - 2]);
      if (mouthSeaKey) mouthSeaKeyByVertex.set(mouth.key, mouthSeaKey);
    }
    const mouthSeaKeys = new Set<string>(mouthSeaKeyByVertex.values());

    // (1) Единый сет «не-морских» гексов (реки/дороги/озёра) и выкидываем их из кандидатов.
    // Только гекс, лежащий по направлению последнего сегмента реки (продолжение
    // previous→mouth наружу), становится морем без дополнительных проверок. Это
    // не даёт боковому соседу устья случайно получить mouth-исключение из-за
    // порядка обхода rawCandidates; остальные гексы вокруг того же устья проходят
    // стандартные критерии ниже, включая запрет моря рядом с концом дороги.
    const centerHexKeys = new Set([hexKey(centerHex), ...getRegionCenterHexKeys(existingRegions)]);
    const nonSeaKeys = getNonSeaCandidateKeys(rawCandidates, rivers, roads, existingTerrain, allowedMouthVertexKeys, regionHexes, centerHexKeys);
    const candidates = removeNonSeaCandidates(rawCandidates, nonSeaKeys);
    if (candidates.size === 0 && mouthSeaKeys.size === 0) return [];

    // (2) Море строим В ОДИН СЛОЙ: только кандидаты, НЕПОСРЕДСТВЕННО примыкающие к региону.
    // Глубже одного гекса не идём — иначе можно «закрыть» морем гекс, стоящий ЗА не-морским
    // (рекой/дорогой/озером), обойдя его с другой стороны. Связь этого берегового слоя с
    // открытым океаном обеспечивают проходимые (не-морские) пустые тайлы снаружи — их учитывает
    // проверка связности validateSeaConnectivityThroughOpenTiles.
    const regionKeys = new Set(regionHexes.map(hexKey));
    const seaKeys: string[] = [];
    for (const [key, hex] of rawCandidates) {
      if (mouthSeaKeys.has(key)) {
        seaKeys.push(key);
        continue;
      }
      if (!candidates.has(key)) continue;
      if (getHexNeighbors(hex).some((neighbor) => regionKeys.has(hexKey(neighbor)))) seaKeys.push(key);
    }
    return seaKeys;
  }

  const computeSeaHexKeysForCoastalRegion = __profiled('computeSeaHexKeysForCoastalRegion', computeSeaHexKeysForCoastalRegionImpl);

  function chooseCoastalAwareLandType(isCoastal: boolean, rng: RandomStreams = fallbackRandomStreams): BiomeLandType {
    const settledChance = isCoastal ? 0.4 : 0.2;
    return rng.geography() < settledChance ? 'settled' : 'wild';
  }

  function getRiverPathInRegionGraph(river: River, riverGraph: RiverGraph): RiverVertex[] {
    const fullPath = river.vertexPath ?? [];
    if (fullPath.length < 2) return fullPath;

    let bestStart = 0;
    let bestEnd = fullPath.length - 1;
    let bestEdgeCount = getRiverPathEdgeKeys(fullPath, riverGraph)?.length ?? 0;
    let currentStart: number | null = null;

    for (let index = 1; index < fullPath.length; index += 1) {
      const segmentIsInGraph = riverGraph.edges.has(edgeKey(fullPath[index - 1], fullPath[index]));
      if (segmentIsInGraph) {
        if (currentStart === null) currentStart = index - 1;
        const currentEdgeCount = index - currentStart;
        if (currentEdgeCount > bestEdgeCount) {
          bestStart = currentStart;
          bestEnd = index;
          bestEdgeCount = currentEdgeCount;
        }
      } else {
        currentStart = null;
      }
    }

    if (bestEdgeCount === 0) return fullPath;
    return fullPath.slice(bestStart, bestEnd + 1);
  }

  function riverRegionalPathStartsAtGlobalSource(river: River, regionalPath: RiverVertex[]): boolean {
    return Boolean(regionalPath[0] && river.vertexPath?.[0]?.key === regionalPath[0].key);
  }

  function validateRiverEndpoints(region: Region, river: River, riverGraph: RiverGraph): RiverEndpointIssue[] {
    const issues: RiverEndpointIssue[] = [];
    if (!river.vertexPath || river.vertexPath.length < 2) return ['path_too_short'];

    const regionalPath = getRiverPathInRegionGraph(river, riverGraph);
    if (!regionalPath || regionalPath.length < 2) return ['path_too_short'];

    const start = riverGraph.nodes.get(regionalPath[0].key);
    const end = riverGraph.nodes.get(regionalPath[regionalPath.length - 1].key);
    const hasCandidateBoundary = Array.from(riverGraph.nodes.values()).some((node) => node.isCandidateBoundaryVertex);
    const startsAtGlobalSource = riverRegionalPathStartsAtGlobalSource(river, regionalPath);
    const startsInsideRegion = startsAtGlobalSource && river.controlPoints?.startMode === 'mountain source';
    const startsFromNewRegionCandidate = startsAtGlobalSource && river.controlPoints?.startMode === 'red vertex';
    if (!startsInsideRegion && !start?.isRegionBoundaryVertex) issues.push('start_not_region_boundary');
    if (!end?.isRegionBoundaryVertex) issues.push('end_not_region_boundary');
    if (hasCandidateBoundary && startsFromNewRegionCandidate && !start?.isCandidateBoundaryVertex) issues.push('start_not_candidate_boundary_when_candidates_exist');
    if (hasCandidateBoundary && !end?.isCandidateBoundaryVertex) issues.push('end_not_candidate_boundary_when_candidates_exist');
    const firstEdge = riverGraph.edges.get(edgeKey(regionalPath[0], regionalPath[1]));
    const lastEdge = riverGraph.edges.get(edgeKey(regionalPath[regionalPath.length - 2], regionalPath[regionalPath.length - 1]));
    if (startsFromNewRegionCandidate && !firstEdge?.isRegionBoundaryEdge) issues.push('first_edge_not_boundary');
    if (!lastEdge?.isRegionBoundaryEdge) issues.push('last_edge_not_boundary');
    if (hasCandidateBoundary && startsFromNewRegionCandidate && !firstEdge?.isCandidateBoundaryEdge) issues.push('first_edge_not_candidate_boundary_when_candidates_exist');
    if (hasCandidateBoundary && !lastEdge?.isCandidateBoundaryEdge) issues.push('last_edge_not_candidate_boundary_when_candidates_exist');
    if (!firstEdge || !lastEdge) issues.push('segment_not_in_graph');
    for (let i = 1; i < regionalPath.length; i += 1) {
      if (!riverGraph.edges.has(edgeKey(regionalPath[i - 1], regionalPath[i]))) {
        issues.push('segment_not_in_graph');
        break;
      }
    }
    if (region.hexes.length > 6 && regionalPath.length < 4) issues.push('path_too_short');
    return Array.from(new Set(issues));
  }

  function riverEndpointIssuesAreCritical(issues: RiverEndpointIssue[]): boolean {
    return false;
  }

  function riverTouchesRegionGraph(river: River, riverGraph: RiverGraph): boolean {
    if (river.vertexPath.some((vertex) => riverGraph.nodes.has(vertex.key))) return true;
    for (let index = 1; index < river.vertexPath.length; index += 1) {
      if (riverGraph.edges.has(edgeKey(river.vertexPath[index - 1], river.vertexPath[index]))) return true;
    }
    return false;
  }

  function riverHasSectorAssignedToRegion(river: River, regionId: number): boolean {
    return river.sectors?.some((sector) => sector.assignedRegionId === regionId) ?? false;
  }

  function restoreInvalidGeneratedRiversForRegion(
    region: Region,
    previousRivers: River[],
    nextRivers: River[],
    candidateHexes: AxialHex[]
  ): River[] {
    const riverGraph = buildRiverGraphForRegion(region.hexes, region.hexes, candidateHexes);
    const previousById = new Map(previousRivers.map((river) => [river.id, river]));
    const restored: River[] = [];
    const usedRiverIds = new Set<number>();

    for (const river of nextRivers) {
      const shouldCheckRiver = river.regionId === region.id
        || riverHasSectorAssignedToRegion(river, region.id)
        || riverTouchesRegionGraph(river, riverGraph);
      let nextRiver: River | null = river;

      if (shouldCheckRiver) {
        const issues = validateRiverEndpoints(region, river, riverGraph);
        if (riverEndpointIssuesAreCritical(issues)) {
          const previousRiver = previousById.get(river.id);
          generationLog.warning(previousRiver ? 'Restoring previous river because generated segment is invalid for region' : 'Removing invalid generated river for region', {
            regionId: region.id,
            riverId: river.id,
            issues,
            startVertexKey: river.vertexPath[0]?.key,
            endVertexKey: river.vertexPath[river.vertexPath.length - 1]?.key
          });
          nextRiver = previousRiver ?? null;
        }
      }

      if (!nextRiver || usedRiverIds.has(nextRiver.id)) continue;
      restored.push(nextRiver);
      usedRiverIds.add(nextRiver.id);
    }

    return restored;
  }

  function biomeHasSand(biomeId: BiomeId): boolean {
    return biomeId === 'semi_desert' || manualBiome(biomeId)?.terrain === 'sand';
  }

  function getLakeChanceForBiome(biomeId: BiomeId): number {
    if (biomeHasSand(biomeId)) return 0;
    if (biomeId === 'swamp' || biomeId === 'swamp_forest') return 0.04;
    return 0.02;
  }

  const LAKE_EXPANSION_CHANCE = 0.10;

  const assignLakesForRegion = __profiled('assignLakesForRegion', assignLakesForRegionImpl);

  function assignLakesForRegionImpl(
    regionHexes: AxialHex[],
    centerHex: AxialHex,
    startingLakeId: number,
    biomeId: BiomeId, rng: RandomStreams = fallbackRandomStreams
  ): { lakesByHex: Map<string, HexTerrainData>; nextLakeId: number } {
    const centerKey = hexKey(centerHex);
    const regionHexMap = new Map(regionHexes.map((hex) => [hexKey(hex), hex]));
    const selectedLakeKeys = new Set<string>();
    const lakeChance = getLakeChanceForBiome(biomeId);

    for (const hex of regionHexes) {
      const key = hexKey(hex);
      if (key === centerKey) continue;
      if (rng.geography() < lakeChance) selectedLakeKeys.add(key);
    }

    const firstPassLakeKeys = new Set(selectedLakeKeys);
    for (const hex of regionHexes) {
      const key = hexKey(hex);
      if (key === centerKey) continue;
      if (selectedLakeKeys.has(key)) continue;

      const touchesFirstPassLake = getHexNeighbors(hex).some((neighbor) => firstPassLakeKeys.has(hexKey(neighbor)));
      if (!touchesFirstPassLake) continue;

      if (rng.geography() < LAKE_EXPANSION_CHANCE) selectedLakeKeys.add(key);
    }

    const lakesByHex = new Map<string, HexTerrainData>();
    const visited = new Set<string>();
    let nextLakeId = startingLakeId;

    for (const lakeKey of selectedLakeKeys) {
      if (visited.has(lakeKey)) continue;
      const queue = [lakeKey];
      visited.add(lakeKey);

      for (let queueIndex = 0; queueIndex < queue.length; queueIndex += 1) {
        const current = queue[queueIndex];
        if (!current) continue;
        lakesByHex.set(current, { terrainOverride: 'lake', lakeId: nextLakeId });
        const currentHex = regionHexMap.get(current);
        if (!currentHex) continue;

        for (const neighbor of getHexNeighbors(currentHex)) {
          const neighborKey = hexKey(neighbor);
          if (!selectedLakeKeys.has(neighborKey) || visited.has(neighborKey) || !regionHexMap.has(neighborKey)) continue;
          visited.add(neighborKey);
          queue.push(neighborKey);
        }
      }

      nextLakeId += 1;
    }

    generationLog.detail('Lakes generated for region', {
      biomeId,
      lakeChance,
      lakeExpansionChance: LAKE_EXPANSION_CHANCE,
      lakeHexCount: lakesByHex.size,
      lakeIds: Array.from(new Set(Array.from(lakesByHex.values()).map((terrain) => terrain.lakeId))).filter(Boolean)
    });

    return { lakesByHex, nextLakeId };
  }

  const assignPointsOfInterestForRegion = __profiled('assignPointsOfInterestForRegion', assignPointsOfInterestForRegionImpl);

  function getLandVertexKeys(allRegionHexes: AxialHex[]): Set<string> {
    const keys = new Set<string>();
    for (const hex of allRegionHexes) {
      for (const corner of getHexCornerPoints(hex)) keys.add(corner.key);
    }
    return keys;
  }

  function findDeltaArmPath(
    branch: RiverVertex,
    riverGraph: RiverGraph,
    seaVertexKeys: ReadonlySet<string>,
    seaEdgeKeys: ReadonlySet<string>,
    occupiedVertices: ReadonlySet<string>,
    extension?: DeltaArmExtension,
  ): RiverVertex[] | undefined {
    if (extension && (seaVertexKeys.has(branch.key) || extension.lakeVertices.has(branch.key))) return;
    const maxEdges = extension ? 3 : 1;
    const queue = [[branch]];
    const visited = new Set([branch.key]);
    for (let index = 0; index < queue.length; index += 1) {
      const path = queue[index];
      const vertex = path[path.length - 1];
      const node = riverGraph.nodes.get(vertex.key);
      if (!node) continue;
      // Graph insertion order preserves the previous direct-edge priority.
      for (const key of node.incidentEdgeKeys) {
        const edge = riverGraph.edges.get(key);
        if (!edge?.touchesRegion || seaEdgeKeys.has(key)) continue;
        const next = edge.a.key === vertex.key ? edge.b : edge.a;
        if (visited.has(next.key) || occupiedVertices.has(next.key) || extension?.lakeVertices.has(next.key)) continue;
        const nextPath = [...path, { key: next.key, x: next.x, y: next.y }];
        visited.add(next.key);
        if (seaVertexKeys.has(next.key)) {
          if (path.length === 1 || extension?.mouths.has(next.key)) return nextPath;
          continue;
        }
        if (path.length < maxEdges) queue.push(nextPath);
      }
    }
  }

  function buildDeltaArmsForRivers(
    rivers: River[],
    regionId: number,
    riverGraph: RiverGraph,
    seaVertexKeys: Set<string>,
    seaEdgeKeys: Set<string>,
    startRiverId: number, rng: RandomStreams = fallbackRandomStreams,
    extension?: DeltaArmExtension,
  ): River[] {
    const arms: River[] = [];
    const usedVertexKeys = new Set(rivers.flatMap((r) => r.vertexPath.map((v) => v.key)));
    let nextId = startRiverId;
    for (const river of rivers) {
      if (river.regionId !== regionId || river.deltaParentRiverId !== undefined) continue;
      const path = river.vertexPath;
      if (path.length < 3) continue;
      const mouth = path[path.length - 1];
      if (!seaVertexKeys.has(mouth.key)) continue; // только реки, впадающие в море
      const fullness = getRiverDownstreamFullness(river);
      const armCount = fullness === 5 ? 2 : fullness === 4 ? 1 : 0;
      const fullnessRange = fullness === 5 ? 4 : 3;
      for (let a = 0; a < armCount; a += 1) {
        const branchIndex = path.length - 2 - a;
        if (branchIndex < 1) break;
        const branch = path[branchIndex];
        const expansion = extension?.mouths.has(mouth.key) ? extension : undefined;
        const armPath = findDeltaArmPath(branch, riverGraph, seaVertexKeys, seaEdgeKeys, usedVertexKeys, expansion);
        if (!armPath) continue;
        const target = armPath[armPath.length - 1];
        const armFullness = (1 + Math.floor(rng.geography() * fullnessRange)) as RiverFullness;
        const id = nextId++;
        arms.push({
          deltaParentRiverId: river.id,
          id,
          regionId,
          vertexPath: armPath,
          sectors: [{
            id: `delta-${id}-0`,
            riverId: id,
            sectorIndex: 1,
            vertexPath: armPath,
            edgeKeys: armPath.slice(1).map((vertex, index) => edgeKey(armPath[index], vertex)),
            startVertexKey: branch.key,
            endVertexKey: target.key,
            startReason: 'split',
            endReason: 'river_end',
            fullness: armFullness
          }]
        });
        for (const vertex of armPath.slice(1)) usedVertexKeys.add(vertex.key);
      }
    }
    return arms;
  }

  function trimRiverSourcesOffExistingSea(
    rivers: River[],
    previousRivers: River[],
    seaVertexKeys: Set<string>
  ): River[] {
    if (seaVertexKeys.size === 0) return rivers;
    const previousById = new Map(previousRivers.map((river) => [river.id, river]));
    return rivers.map((river) => {
      const path = river.vertexPath ?? [];
      if (path.length < 2) return river;
      if (!seaVertexKeys.has(path[0].key)) return river; // исток уже не на море
      if (!riverChangedFromPrevious(previousById.get(river.id), river)) return river; // старую неизменную реку не трогаем
      let start = 0;
      while (start < path.length - 1 && seaVertexKeys.has(path[start].key)) start += 1;
      // Нечего обрезать, либо обрезка оставила бы слишком короткую реку — оставляем как есть;
      // финальная проверка моря разберёт итоговую геометрию после всех правок рек.
      if (start === 0 || path.length - start < 2) return river;
      return { ...river, vertexPath: path.slice(start) };
    });
  }

  function getRiverMouthVertexKeys(rivers: River[]): Set<string> {
    const mouthKeys = new Set<string>();
    for (const river of rivers) {
      const mouth = river.vertexPath?.[river.vertexPath.length - 1];
      if (mouth) mouthKeys.add(mouth.key);
    }
    return mouthKeys;
  }

  type RiverSeaBlockIndex = { sourceVertexKeys: Set<string>; blockingEdgeKeys: Set<string> };

  function buildRiverSeaBlockIndex(rivers: River[], allowedMouthVertexKeys: Set<string>): RiverSeaBlockIndex {
    const sourceVertexKeys = new Set<string>();
    const blockingEdgeKeys = new Set<string>();
    for (const river of rivers) {
      const path = river.vertexPath ?? [];
      if (path.length < 2) continue;
      sourceVertexKeys.add(path[0].key);
      const mouthIndex = path.length - 1;
      for (let index = 1; index < path.length; index += 1) {
        const isLastEdgeToAllowedMouth = index === mouthIndex && allowedMouthVertexKeys.has(path[index].key);
        if (isLastEdgeToAllowedMouth) continue;
        blockingEdgeKeys.add(edgeKey(path[index - 1], path[index]));
      }
    }
    return { sourceVertexKeys, blockingEdgeKeys };
  }

  function hexBlockedByRiverEdgeIndex(hex: AxialHex, index: RiverSeaBlockIndex): boolean {
    if (index.blockingEdgeKeys.size === 0) return false;
    return getHexEdgesAsVertexPairs(hex).some((edge) => index.blockingEdgeKeys.has(edge.edgeKey));
  }

  const getRoadEndpointHexKeys = __profiled('getRoadEndpointHexKeys (концы дорог, O(дороги²))', getRoadEndpointHexKeysImpl);

  function candidateTouchesHexNearLake(
    hex: AxialHex,
    existingTerrain: Map<string, HexTerrainData>
  ): boolean {
    return getHexNeighbors(hex).some((neighbor) => (
      getHexNeighbors(neighbor).some((lakeNeighbor) => existingTerrain.get(hexKey(lakeNeighbor))?.terrainOverride === 'lake')
    ));
  }

  function buildRiverStartVertexKeys(rivers: River[]): Set<string> {
    return new Set(
      rivers
        .map((river) => river.vertexPath?.[0]?.key)
        .filter((key): key is string => typeof key === 'string')
    );
  }

  function candidateTouchesRiverStartVertexKeys(hex: AxialHex, riverStartVertexKeys: Set<string>): boolean {
    if (riverStartVertexKeys.size === 0) return false;

    return getHexNeighbors(hex).some((neighbor) => (
      getHexCornerPoints(neighbor).some((vertex) => riverStartVertexKeys.has(vertex.key))
    ));
  }

  function getNonSeaCandidateKeys(
    candidates: Map<string, AxialHex>,
    rivers: River[],
    roads: Road[],
    existingTerrain: Map<string, HexTerrainData>,
    allowedMouthVertexKeys: Set<string>,
    regionHexes: AxialHex[],
    centerHexKeys = new Set<string>()
  ): Set<string> {
    const nonSea = new Set<string>();
    const roadEndpointKeys = getRoadEndpointHexKeys(roads, centerHexKeys);
    const riverStartVertexKeys = buildRiverStartVertexKeys(rivers);
    const riverSeaBlockIndex = buildRiverSeaBlockIndex(rivers, allowedMouthVertexKeys);
    for (const [key, hex] of candidates) {
      if (hexBlockedByRiverEdgeIndex(hex, riverSeaBlockIndex)) { nonSea.add(key); continue; }
      if (candidateTouchesRiverStartVertexKeys(hex, riverStartVertexKeys)) { nonSea.add(key); continue; }
      if (candidateTouchesRoadEndpoint(hex, roadEndpointKeys)) { nonSea.add(key); continue; }
      if (candidateTouchesHexNearLake(hex, existingTerrain)) { nonSea.add(key); continue; }
    }
    return nonSea;
  }

  function removeNonSeaCandidates(candidates: Map<string, AxialHex>, nonSeaKeys: Set<string>): Map<string, AxialHex> {
    if (nonSeaKeys.size === 0) return candidates;
    const filtered = new Map<string, AxialHex>();
    for (const [key, hex] of candidates) {
      if (!nonSeaKeys.has(key)) filtered.set(key, hex);
    }
    return filtered;
  }

  function trimRiverCoastalBoundaryTail(
    river: River,
    openHexKeys: Set<string>,
    candidateHexKeys: Set<string>,
    hexesByCornerKey: Map<string, Set<string>>
  ): River {
    const path = river.vertexPath;
    if (path.length < 2) return river;
    let lastIndex = path.length - 1;
    while (lastIndex >= 1) {
      const fromOwners = hexesByCornerKey.get(path[lastIndex - 1].key);
      const toOwners = hexesByCornerKey.get(path[lastIndex].key);
      if (!fromOwners || !toOwners) break;
      let touchesOpen = false;
      let touchesCandidate = false;
      for (const edgeHexKey of fromOwners) {
        if (!toOwners.has(edgeHexKey)) continue; // только гексы, делящие ЭТО ребро
        if (openHexKeys.has(edgeHexKey)) touchesOpen = true;
        else if (candidateHexKeys.has(edgeHexKey)) touchesCandidate = true;
      }
      if (!(touchesOpen && touchesCandidate)) break;
      lastIndex -= 1;
    }
    if (lastIndex === path.length - 1) return river; // ничего не обрезали
    if (lastIndex < 1) return river; // обрезка съела бы всю реку — оставляем как есть
    return { ...river, vertexPath: path.slice(0, lastIndex + 1) };
  }

  function riverPathSignature(river: River): string {
    return river.vertexPath.map((vertex) => vertex.key).join('>');
  }

  function riverSectorsSignature(river: River): string {
    return (river.sectors ?? []).map((sector) => `${sector.startVertexKey}>${sector.endVertexKey}:${sector.fullness}:${sector.assignedRegionId ?? ''}`).join('|');
  }

  function riverChangedFromPrevious(previousRiver: River | undefined, river: River): boolean {
    if (!previousRiver) return true;
    return riverPathSignature(previousRiver) !== riverPathSignature(river)
      || riverSectorsSignature(previousRiver) !== riverSectorsSignature(river);
  }

  function sanitizeRiversForSea(
    previousRivers: River[],
    nextRivers: River[],
    landVertexKeys: Set<string>,
    seaVertexKeys: Set<string>,
    seaKeysToCheck: Iterable<string>,
    regionHexes: AxialHex[]
  ): River[] {
    void previousRivers;
    void landVertexKeys;
    void seaVertexKeys;
    void seaKeysToCheck;
    void regionHexes;
    return nextRivers;
  }

  function riverTouchesRegion(river: River, regionVertexKeys: Set<string>): boolean {
    return (river.vertexPath ?? []).some((vertex) => regionVertexKeys.has(vertex.key));
  }

  function trimTractRiverSourcesAwayFromSea(
    rivers: River[],
    regionHexes: AxialHex[],
    seaKeys: Iterable<string>
  ): River[] {
    const seaKeyList = Array.from(seaKeys);
    if (seaKeyList.length === 0) return rivers;

    const seaVertexKeys = getSeaVertexKeysFromSeaKeys(seaKeyList);
    const seaEdgeKeys = getSeaEdgeKeysFromSeaKeys(seaKeyList);
    if (seaVertexKeys.size === 0 && seaEdgeKeys.size === 0) return rivers;

    const regionVertexKeys = new Set<string>();
    for (const hex of regionHexes) {
      for (const vertex of getHexCornerPoints(hex)) regionVertexKeys.add(vertex.key);
    }

    const sourceStillTouchesSea = (path: RiverVertex[], startIndex: number): boolean => {
      if (path.length - startIndex < 2) return false;
      if (seaVertexKeys.has(path[startIndex].key)) return true;
      return seaEdgeKeys.has(edgeKey(path[startIndex], path[startIndex + 1]));
    };

    let changed = false;
    const trimmedRivers: River[] = [];
    for (const river of rivers) {
      const path = river.vertexPath ?? [];
      if (path.length < 2 || !riverTouchesRegion(river, regionVertexKeys)) {
        trimmedRivers.push(river);
        continue;
      }

      let startIndex = 0;
      while (sourceStillTouchesSea(path, startIndex)) startIndex += 1;

      if (startIndex === 0) {
        trimmedRivers.push(river);
        continue;
      }

      changed = true;
      const trimmedPath = path.slice(startIndex);
      if (trimmedPath.length >= 2) trimmedRivers.push({ ...river, vertexPath: trimmedPath });
    }

    return changed ? trimmedRivers : rivers;
  }

  return {
    BIOMES, FALLBACK_BIOME_ID, START_REGION_AUTO_COAST_PROBABILITY, __profileHit, assignCentralPoiKindForRegion,
    rollTractTargetSize, isBiomeAllowedByRiverHeightConstraint, chooseBiomeId, chooseBiomeIdAtHeightLevel,
    getAdjacentRegionBiomes, getLakesForRegions, validateExistingRiverEdgeFullnessPreserved,
    buildSeaMouthBoundary, assignRiverSectors, buildRegionRiverNetwork, completeRegionRiverEnds,
    validateRiverCycleSafety, getRiversForHex, findRiverEndpointsTouchingRegion,
    getRiverHeightConstraintForCandidateRegion, getConflictingOutgoingRiverIds,
    trimConflictingOutgoingRiversAwayFromRegion, uniqueHexes, rollRegionTargetSize, calculateRiverSlopeInfo,
    buildRiverGraphForRegion, generateConnectedRegionFromAnchor, generateFallbackTractFromAnchor,
    getSeaKeysToFillForTractSeaTouch, getCandidateHexes, computeMapMaxSpanTiles, coastProbabilityFromSpan,
    regionForcesCoastContinuation, regionHasOutgoingRiverToExistingRegion, chooseRiverMouthCenterHex,
    extendSeaToCoastalCenterCandidate, getNewRiverLakeReentryViolation, computeSeaHexKeysForCoastalRegion,
    chooseCoastalAwareLandType, generateRiverForRegion, restoreInvalidGeneratedRiversForRegion,
    assignLakesForRegion, assignPointsOfInterestForRegion, getLandVertexKeys, buildDeltaArmsForRivers,
    trimRiverSourcesOffExistingSea, getRiverMouthVertexKeys, getRoadEndpointHexKeys,
    trimRiverCoastalBoundaryTail, riverChangedFromPrevious, sanitizeRiversForSea,
    trimTractRiverSourcesAwayFromSea, generateRoadsForRegion, ensureRoadAdjacentTractPoiAndTrail
  };
}
