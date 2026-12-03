import type { RegionHeightLevel } from '../biomeHeight.ts';
import type { Hex as AxialHex } from '../modes/kingdoms.ts';
import type { EditableRiver as River, RiverVertexValue as RiverVertex } from '../manualRivers.ts';
import { getOutgoingConnectorFullnessFromEndpoint, type RiverFullness } from '../riverFullness.ts';
import { fallbackRandomStreams, type RandomStreams } from '../worldRandom.ts';
import type { createGenerationLogger } from '../generationDiagnostics.ts';
import { createInitialRiverSectors, edgeKey, getHexCornerPoints, getLakesForRegion, type HexTerrainData, type Lake } from './generation.ts';
import {
  buildRiverPathViaControlPoints, findBestConnectorPathBetweenRiverEndpoints, findBestFreeRiverPathToAnyTarget, getRegionExteriorVertices,
  getRiverPathEdgeKeys, getRiverSlopeProjection, getRiverSlopeVector, riverPathAvoidsOccupiedVertices, type RiverGraph
} from './regionGeometry.ts';
import {
  chooseRiverFullnessFromAdjacentSectors, getMountainInteriorSourceVertices, getRiverEndpointSectorFullness, getRiverFallbackFullness, riverPathTouchesCenterHexVertex
} from './regionSource.ts';
import {
  appendRiverPathSector, buildRiverDownstreamAdjacency, buildUsedRiverEdges, getMaxRiverSectorIndex, getRiverConfluences, prependRiverPathSector, withRiverSectorOrder
} from './regionCompletion.ts';

type RiverSlopeInfo = NonNullable<Parameters<typeof getRiverSlopeVector>[0]>;
type Region = { id: number; hexes: AxialHex[]; heightLevel: RegionHeightLevel; riverSlope?: RiverSlopeInfo };
export type ConnectionDiagnostics = Pick<ReturnType<typeof createGenerationLogger>, 'warning' | 'detail'>;

export type RiverEndpointTouch = {
  riverId: number;
  endpointType: 'start' | 'end';
  vertex: RiverVertex;
};

export function getRiverDownstreamFullness(river: River): RiverFullness {
  const downstreamVertexKey = river.vertexPath?.[river.vertexPath.length - 1]?.key;
  const downstreamSector = downstreamVertexKey
    ? [...(river.sectors ?? [])].reverse().find((sector) => sector.endVertexKey === downstreamVertexKey)
    : undefined;
  return downstreamSector?.fullness ?? river.sectors?.[river.sectors.length - 1]?.fullness ?? getRiverFallbackFullness(river);
}

function riverDrainsInto(
  downstreamByRiverId: Map<number, Set<number>>,
  sourceRiverId: number,
  targetRiverId: number
): boolean {
  // Intentionally walks the full downstream chain, so A -> B -> C means A drains into C.
  if (sourceRiverId === targetRiverId) return true;
  const queue = [sourceRiverId];
  const visited = new Set<number>();

  for (let queueIndex = 0; queueIndex < queue.length; queueIndex += 1) {
    const currentRiverId = queue[queueIndex]!;
    if (visited.has(currentRiverId)) continue;
    visited.add(currentRiverId);

    for (const downstreamRiverId of downstreamByRiverId.get(currentRiverId) ?? []) {
      if (downstreamRiverId === targetRiverId) return true;
      if (!visited.has(downstreamRiverId)) queue.push(downstreamRiverId);
    }
  }

  return false;
}

export function wouldCreateRiverDrainageCycle(
  rivers: River[],
  upstreamRiverId: number,
  downstreamRiverId: number
): boolean {
  if (upstreamRiverId === downstreamRiverId) return true;
  return riverDrainsInto(buildRiverDownstreamAdjacency(rivers), downstreamRiverId, upstreamRiverId);
}

function getRiverConfluenceVertexKeys(rivers: River[]): Set<string> {
  return new Set(getRiverConfluences(rivers).map((confluence) => confluence.vertexKey));
}

export function lakeHasRiverConnection(
  lakeHexes: AxialHex[],
  rivers: River[]
): boolean {
  const lakeVertexKeys = new Set(getRegionExteriorVertices(lakeHexes).map((vertex) => vertex.key));
  if (lakeVertexKeys.size === 0) return false;

  return rivers.some((river) =>
    river.vertexPath.some((vertex) => lakeVertexKeys.has(vertex.key))
  );
}

export function findBestPathFromSourceToOutgoingEndpoint(
  sourceVertices: RiverVertex[],
  outgoingEndpoint: RiverEndpointTouch,
  riverGraph: RiverGraph,
  usedRiverEdges: Set<string>,
  options?: { requireCenterHexVertex?: AxialHex; occupiedVertexKeys?: Set<string>; allowedOccupiedVertexKeys?: Set<string>; riverSlope?: RiverSlopeInfo }
): RiverVertex[] | null {
  let bestPath: RiverVertex[] | null = null;
  for (const sourceVertex of sourceVertices) {
    const controlPoints = { startVertex: sourceVertex, endVertex: outgoingEndpoint.vertex };
    const path = buildRiverPathViaControlPoints(controlPoints, riverGraph, usedRiverEdges);
    if (path.length < 2) continue;
    if (path[0].key !== sourceVertex.key || path[path.length - 1].key !== outgoingEndpoint.vertex.key) continue;
    if (new Set(path.map((vertex) => vertex.key)).size !== path.length) continue;
    const pathEdgeKeys = getRiverPathEdgeKeys(path, riverGraph);
    if (!pathEdgeKeys || pathEdgeKeys.some((pathEdgeKey) => usedRiverEdges.has(pathEdgeKey))) continue;
    if (options?.occupiedVertexKeys && !riverPathAvoidsOccupiedVertices(path, options.occupiedVertexKeys, options.allowedOccupiedVertexKeys)) continue;
    if (options?.requireCenterHexVertex && !riverPathTouchesCenterHexVertex(path, options.requireCenterHexVertex)) continue;
    if (!bestPath) {
      bestPath = path;
      continue;
    }
    const currentProjection = getRiverSlopeProjection(path[0], options?.riverSlope);
    const bestProjection = getRiverSlopeProjection(bestPath[0], options?.riverSlope);
    if (currentProjection !== null && bestProjection !== null) {
      if (currentProjection < bestProjection - 0.001 || (Math.abs(currentProjection - bestProjection) < 0.001 && path.length < bestPath.length)) bestPath = path;
    } else if (path.length < bestPath.length) bestPath = path;
  }
  return bestPath;
}

export function findBestPathFromLakeToOutgoingEndpoint(
  lakeVertices: RiverVertex[],
  outgoingEndpoint: RiverEndpointTouch,
  riverGraph: RiverGraph,
  usedRiverEdges: Set<string>,
  occupiedVertexKeys: Set<string> = new Set(),
  riverSlope?: RiverSlopeInfo
): RiverVertex[] | null {
  return findBestPathFromSourceToOutgoingEndpoint(lakeVertices, outgoingEndpoint, riverGraph, usedRiverEdges, {
    occupiedVertexKeys,
    allowedOccupiedVertexKeys: new Set([outgoingEndpoint.vertex.key]),
    riverSlope
  });
}

export function validateNoDuplicateRiverEdges(rivers: River[], diagnostics?: ConnectionDiagnostics): void {
  const seen = new Map<string, { regionId: number; riverId: number }>();

  for (const river of rivers) {
    if (!river.vertexPath || river.vertexPath.length < 2) continue;
    for (let i = 1; i < river.vertexPath.length; i += 1) {
      const key = edgeKey(river.vertexPath[i - 1], river.vertexPath[i]);

      if (seen.has(key)) {
        diagnostics?.warning('Duplicate river edge detected', {
          edgeKey: key,
          first: seen.get(key),
          duplicate: { regionId: river.regionId, riverId: river.id }
        });
      } else {
        seen.set(key, { regionId: river.regionId, riverId: river.id });
      }
    }
  }
}

export function validateRiverDirection(river: River, diagnostics?: ConnectionDiagnostics): void {
  if (!river.vertexPath || river.vertexPath.length < 2) return;
  for (let i = 0; i < river.vertexPath.length - 1; i += 1) {
    if (river.vertexPath[i].key === river.vertexPath[i + 1].key) {
      diagnostics?.warning('Broken river direction/order', {
        riverId: river.id,
        index: i,
        currentEnd: river.vertexPath[i],
        nextStart: river.vertexPath[i + 1]
      });
    }
  }


  const outgoingByVertex = new Map<string, number>();
  for (let i = 1; i < river.vertexPath.length; i += 1) {
    const startKey = river.vertexPath[i - 1].key;
    outgoingByVertex.set(startKey, (outgoingByVertex.get(startKey) ?? 0) + 1);
  }
  for (const [vertexKey, outgoing] of outgoingByVertex.entries()) {
    if (outgoing > 1) {
      diagnostics?.warning('Multiple outgoing river segments from one startPoint', { riverId: river.id, vertexKey, outgoing });
    }
  }
}

export function validateRiverContinuity(river: River, diagnostics?: ConnectionDiagnostics): boolean {
  if (!river?.vertexPath || river.vertexPath.length < 2) return true;
  for (let i = 0; i < river.vertexPath.length - 1; i += 1) {
    const current = river.vertexPath[i];
    const next = river.vertexPath[i + 1];
    if (!current || !next || current.key === next.key) {
      diagnostics?.warning('Broken river continuity', { riverId: river.id, index: i });
      return false;
    }
  }
  return true;
}

export function findRiverEndpointsTouchingRegion(rivers: River[], riverGraph: RiverGraph): RiverEndpointTouch[] {
  const endpoints: RiverEndpointTouch[] = [];
  const confluenceVertexKeys = getRiverConfluenceVertexKeys(rivers);
  for (const river of rivers) {
    if (!river.vertexPath || river.vertexPath.length < 1) continue;
    const startVertex = river.vertexPath[0];
    const endVertex = river.vertexPath[river.vertexPath.length - 1];
    const startNode = startVertex ? riverGraph.nodes.get(startVertex.key) : undefined;
    const endNode = endVertex ? riverGraph.nodes.get(endVertex.key) : undefined;
    if (startVertex && startNode?.isRegionBoundaryVertex) {
      endpoints.push({ riverId: river.id, endpointType: 'start', vertex: startVertex });
    }
    if (
      endVertex
      && endNode?.isRegionBoundaryVertex
      && !confluenceVertexKeys.has(endVertex.key)
    ) {
      endpoints.push({ riverId: river.id, endpointType: 'end', vertex: endVertex });
    }
  }
  return endpoints;
}

export function findRegionTouchingVertex<T extends { hexes: AxialHex[] }>(
  vertex: RiverVertex,
  regions: T[]
): T | undefined {
  for (const region of regions) {
    for (const hex of region.hexes) {
      if (getHexCornerPoints(hex).some((corner) => corner.key === vertex.key)) {
        return region;
      }
    }
  }

  return undefined;
}

type RemainingOutgoingConnection = {
  endpoint: RiverEndpointTouch;
  river: River;
  downstreamRegion: Region;
};

function getRemainingOutgoingConnectionsForRegion(
  region: Region,
  regions: Region[],
  rivers: River[],
  riverGraph: RiverGraph
): RemainingOutgoingConnection[] {
  const otherRegions = regions.filter((item) => item.id !== region.id);
  return findRiverEndpointsTouchingRegion(rivers, riverGraph)
    .filter((endpoint) => endpoint.endpointType === 'start')
    .map((endpoint) => {
      const river = rivers.find((item) => item.id === endpoint.riverId);
      const downstreamRegion = findRegionTouchingVertex(endpoint.vertex, otherRegions);
      if (!river || !downstreamRegion) return null;
      if (downstreamRegion.heightLevel > region.heightLevel) return null;
      return { endpoint, river, downstreamRegion };
    })
    .filter((connection): connection is RemainingOutgoingConnection => connection !== null)
    .sort((a, b) => a.river.id - b.river.id);
}

export function getOutgoingInteriorConnectorFullness(river: River, outgoingVertexKey: string): RiverFullness {
  const outgoingFullness = getRiverEndpointSectorFullness(river, outgoingVertexKey);
  return getOutgoingConnectorFullnessFromEndpoint(outgoingFullness);
}

function getAvailableUnconnectedLakesForRegion(
  region: Region,
  terrainMap: Map<string, HexTerrainData>,
  rivers: River[],
  usedLakeIds: Set<number>
): Lake[] {
  return getLakesForRegion(region, terrainMap)
    .filter((lake) => !usedLakeIds.has(lake.lakeId))
    .filter((lake) => !lakeHasRiverConnection(lake.hexes, rivers));
}

function prependOutgoingRiverConnection(
  rivers: River[],
  connection: RemainingOutgoingConnection,
  path: RiverVertex[],
  fullness: RiverFullness,
  assignedRegionId: number
): River[] {
  return rivers.map((river) => river.id !== connection.river.id
    ? river
    : {
      ...river,
      vertexPath: [...path.slice(0, -1), ...river.vertexPath],
      sectors: prependRiverPathSector(river, path, fullness, assignedRegionId)
    });
}

function getUnhandledIncomingConnectionsForRegion(
  region: Region,
  rivers: River[],
  riverGraph: RiverGraph
): Array<{ endpoint: RiverEndpointTouch; river: River; fullness: RiverFullness }> {
  return findRiverEndpointsTouchingRegion(rivers, riverGraph)
    .filter((endpoint) => endpoint.endpointType === 'end')
    .map((endpoint) => {
      const river = rivers.find((item) => item.id === endpoint.riverId);
      if (!river) return null;
      const currentEndVertex = river.vertexPath[river.vertexPath.length - 1];
      if (currentEndVertex?.key !== endpoint.vertex.key) return null;
      const endpointAlreadyExtendedInRegion = (river.sectors ?? []).some((sector) => (
        sector.assignedRegionId === region.id
        && sector.endVertexKey === endpoint.vertex.key
      ));
      if (endpointAlreadyExtendedInRegion) return null;
      return {
        endpoint,
        river,
        fullness: getRiverEndpointSectorFullness(river, endpoint.vertex.key)
      };
    })
    .filter((connection): connection is { endpoint: RiverEndpointTouch; river: River; fullness: RiverFullness } => connection !== null)
    .sort((a, b) => b.fullness - a.fullness || a.river.id - b.river.id);
}

function appendIncomingRiverConnection(
  rivers: River[],
  endpoint: RiverEndpointTouch,
  path: RiverVertex[],
  assignedRegionId: number
): River[] {
  return rivers.map((river) => river.id !== endpoint.riverId
    ? river
    : {
      ...river,
      vertexPath: [...river.vertexPath, ...path.slice(1)],
      sectors: appendRiverPathSector(river, path, getRiverDownstreamFullness(river), assignedRegionId)
    });
}

function getBestIncomingPathToCandidate(
  endpoint: RiverEndpointTouch,
  candidateVertices: RiverVertex[],
  riverGraph: RiverGraph,
  usedRiverEdges: Set<string>,
  occupiedVertexKeys: Set<string>,
  riverSlope?: RiverSlopeInfo
): RiverVertex[] | null {
  const targetVertices = candidateVertices.filter((vertex) => (
    vertex.key !== endpoint.vertex.key
    && !occupiedVertexKeys.has(vertex.key)
    && riverGraph.nodes.has(vertex.key)
  ));
  return findBestFreeRiverPathToAnyTarget(
    endpoint.vertex,
    targetVertices,
    riverGraph,
    usedRiverEdges,
    new Set(),
    occupiedVertexKeys,
    new Set([endpoint.vertex.key]),
    riverSlope
  );
}

function getBestIncomingPathToRiverTributary(
  endpoint: RiverEndpointTouch,
  rivers: River[],
  riverGraph: RiverGraph,
  usedRiverEdges: Set<string>,
  occupiedVertexKeys: Set<string>,
  riverSlope?: RiverSlopeInfo
): RiverVertex[] | null {
  const targetVerticesByKey = new Map<string, RiverVertex>();

  for (const targetRiver of rivers) {
    if (targetRiver.id === endpoint.riverId) continue;
    if (wouldCreateRiverDrainageCycle(rivers, endpoint.riverId, targetRiver.id)) continue;

    for (const vertex of targetRiver.vertexPath.slice(1, -1)) {
      if (!riverGraph.nodes.has(vertex.key)) continue;
      if (vertex.key === endpoint.vertex.key) continue;
      targetVerticesByKey.set(vertex.key, vertex);
    }
  }

  const targetVertices = Array.from(targetVerticesByKey.values());
  return findBestFreeRiverPathToAnyTarget(
    endpoint.vertex,
    targetVertices,
    riverGraph,
    usedRiverEdges,
    new Set(),
    occupiedVertexKeys,
    new Set([endpoint.vertex.key, ...targetVertices.map((vertex) => vertex.key)]),
    riverSlope
  );
}

function getBestIncomingPathToLake(
  endpoint: RiverEndpointTouch,
  region: Region,
  terrainMap: Map<string, HexTerrainData>,
  rivers: River[],
  riverGraph: RiverGraph,
  usedRiverEdges: Set<string>,
  occupiedVertexKeys: Set<string>,
  riverSlope?: RiverSlopeInfo
): RiverVertex[] | null {
  const lakes = getLakesForRegion(region, terrainMap)
    .map((lake) => ({ lake, hasRiverConnection: lakeHasRiverConnection(lake.hexes, rivers) }))
    .sort((a, b) => Number(a.hasRiverConnection) - Number(b.hasRiverConnection) || a.lake.lakeId - b.lake.lakeId);

  let bestPath: RiverVertex[] | null = null;
  for (const { lake } of lakes) {
    const lakeVertices = getRegionExteriorVertices(lake.hexes)
      .filter((vertex) => vertex.key !== endpoint.vertex.key && riverGraph.nodes.has(vertex.key));
    const path = findBestFreeRiverPathToAnyTarget(
      endpoint.vertex,
      lakeVertices,
      riverGraph,
      usedRiverEdges,
      new Set(),
      occupiedVertexKeys,
      new Set([endpoint.vertex.key, ...lakeVertices.map((vertex) => vertex.key)]),
      riverSlope
    );
    if (path) {
      if (!bestPath) {
        bestPath = path;
      } else {
        const currentProjection = getRiverSlopeProjection(path[path.length - 1], riverSlope);
        const bestProjection = getRiverSlopeProjection(bestPath[bestPath.length - 1], riverSlope);
        if (currentProjection !== null && bestProjection !== null) {
          if (currentProjection > bestProjection + 0.001 || (Math.abs(currentProjection - bestProjection) < 0.001 && path.length < bestPath.length)) bestPath = path;
        } else if (path.length < bestPath.length) bestPath = path;
      }
    }
  }

  return bestPath;
}

export function connectRemainingIncomingRiversForRegion(
  region: Region,
  terrainMap: Map<string, HexTerrainData>,
  riverGraph: RiverGraph,
  rivers: River[],
  candidateVertices: RiverVertex[],
  diagnostics?: ConnectionDiagnostics
): River[] {
  let nextRivers = rivers;

  for (const initialConnection of getUnhandledIncomingConnectionsForRegion(region, nextRivers, riverGraph)) {
    const currentConnection = getUnhandledIncomingConnectionsForRegion(region, nextRivers, riverGraph)
      .find((connection) => connection.river.id === initialConnection.river.id);
    if (!currentConnection) continue;

    const usedRiverEdges = buildUsedRiverEdges(nextRivers);
    const occupiedVertexKeys = new Set(nextRivers.flatMap((river) => river.vertexPath.map((vertex) => vertex.key)));
    const candidatePath = getBestIncomingPathToCandidate(
      currentConnection.endpoint,
      candidateVertices,
      riverGraph,
      usedRiverEdges,
      occupiedVertexKeys,
      region.heightLevel === 3 ? undefined : region.riverSlope
    );
    const tributaryPath = candidatePath ? null : getBestIncomingPathToRiverTributary(
      currentConnection.endpoint,
      nextRivers,
      riverGraph,
      usedRiverEdges,
      occupiedVertexKeys,
      region.heightLevel === 3 ? undefined : region.riverSlope
    );
    const lakePath = candidatePath || tributaryPath ? null : getBestIncomingPathToLake(
      currentConnection.endpoint,
      region,
      terrainMap,
      nextRivers,
      riverGraph,
      usedRiverEdges,
      occupiedVertexKeys,
      region.heightLevel === 3 ? undefined : region.riverSlope
    );
    const selectedPath = candidatePath ?? tributaryPath ?? lakePath;
    const selectedMode = candidatePath ? 'candidate' : tributaryPath ? 'tributary' : lakePath ? 'lake' : null;

    if (!selectedPath) {
      diagnostics?.warning('Could not connect remaining incoming river', {
        regionId: region.id,
        incomingRiverId: currentConnection.river.id,
        fullness: currentConnection.fullness,
        candidateTargetCount: candidateVertices.length,
        lakeCount: getLakesForRegion(region, terrainMap).length,
      });
      continue;
    }

    nextRivers = appendIncomingRiverConnection(
      nextRivers,
      currentConnection.endpoint,
      selectedPath,
      region.id
    );

    for (const river of nextRivers) {
      validateRiverDirection(river, diagnostics);
      validateRiverContinuity(river, diagnostics);
    }
    validateNoDuplicateRiverEdges(nextRivers, diagnostics);

    diagnostics?.detail('Connected remaining incoming river', {
      regionId: region.id,
      incomingRiverId: currentConnection.river.id,
      fullness: currentConnection.fullness,
      mode: selectedMode,
      pathLength: selectedPath.length,
    });
  }

  return nextRivers;
}

export function connectRemainingOutgoingRiversForRegion(
  region: Region,
  regions: Region[],
  terrainMap: Map<string, HexTerrainData>,
  riverGraph: RiverGraph,
  rivers: River[],
  candidateHexes: AxialHex[],
  candidateVertices: RiverVertex[],
  neighborRegionVertices: RiverVertex[],
  diagnostics?: ConnectionDiagnostics
): River[] {
  let nextRivers = rivers;
  const usedLakeIds = new Set<number>();
  const skippedRiverIds = new Set<number>();

  while (true) {
    const remainingOutgoingConnections = getRemainingOutgoingConnectionsForRegion(region, regions, nextRivers, riverGraph)
      .filter((connection) => !skippedRiverIds.has(connection.river.id));
    if (remainingOutgoingConnections.length === 0) break;

    const connection = remainingOutgoingConnections[0];
    const usedRiverEdges = buildUsedRiverEdges(nextRivers);
    const existingRiverVertexKeys = new Set(nextRivers.flatMap((river) => river.vertexPath.map((vertex) => vertex.key)));
    const availableLakes = getAvailableUnconnectedLakesForRegion(region, terrainMap, nextRivers, usedLakeIds);
    let selectedPath: RiverVertex[] | null = null;
    let selectedLake: Lake | null = null;

    for (const lake of availableLakes) {
      const lakePath = findBestPathFromLakeToOutgoingEndpoint(
        lake.vertices,
        connection.endpoint,
        riverGraph,
        usedRiverEdges,
        existingRiverVertexKeys,
        region.heightLevel === 3 ? undefined : region.riverSlope
      );
      if (lakePath && (!selectedPath || lakePath.length < selectedPath.length)) {
        selectedPath = lakePath;
        selectedLake = lake;
      }
    }

    if (!selectedPath) {
      const interiorSourceVertices = getMountainInteriorSourceVertices(
        region,
        regions,
        candidateHexes,
        riverGraph,
        candidateVertices,
        neighborRegionVertices
      ).filter((vertex) => !existingRiverVertexKeys.has(vertex.key));
      selectedPath = findBestPathFromSourceToOutgoingEndpoint(
        interiorSourceVertices,
        connection.endpoint,
        riverGraph,
        usedRiverEdges,
        {
          occupiedVertexKeys: existingRiverVertexKeys,
          allowedOccupiedVertexKeys: new Set([connection.endpoint.vertex.key]),
          riverSlope: region.heightLevel === 3 ? undefined : region.riverSlope
        }
      );
    }

    if (!selectedPath) {
      diagnostics?.warning('Could not connect remaining outgoing river', {
        regionId: region.id,
        outgoingRiverId: connection.river.id,
        downstreamRegionId: connection.downstreamRegion.id,
        availableLakeCount: availableLakes.length,
      });
      skippedRiverIds.add(connection.river.id);
      continue;
    }

    const pathEdgeKeys = getRiverPathEdgeKeys(selectedPath, riverGraph);
    if (!pathEdgeKeys || pathEdgeKeys.some((pathEdgeKey) => usedRiverEdges.has(pathEdgeKey))) {
      diagnostics?.warning('Remaining outgoing river connector failed edge validation', {
        regionId: region.id,
        outgoingRiverId: connection.river.id,
      });
      skippedRiverIds.add(connection.river.id);
      continue;
    }

    if (selectedLake) usedLakeIds.add(selectedLake.lakeId);
    const connectorFullness = getOutgoingInteriorConnectorFullness(connection.river, connection.endpoint.vertex.key);
    nextRivers = prependOutgoingRiverConnection(
      nextRivers,
      connection,
      selectedPath,
      connectorFullness,
      region.id
    );

    for (const river of nextRivers) {
      validateRiverDirection(river, diagnostics);
      validateRiverContinuity(river, diagnostics);
    }
    validateNoDuplicateRiverEdges(nextRivers, diagnostics);

    diagnostics?.detail('Connected remaining outgoing river', {
      regionId: region.id,
      outgoingRiverId: connection.river.id,
      downstreamRegionId: connection.downstreamRegion.id,
      mode: selectedLake ? 'lake_to_outgoing' : 'interior_source_to_outgoing',
      lakeId: selectedLake?.lakeId ?? null,
      connectorFullness,
    });
  }

  return nextRivers;
}

export type RiverConnectorSplit = {
  vertex: RiverVertex;
  upstreamFullness: RiverFullness;
  downstreamFullness: RiverFullness;
};

function findRegionTouchingVertexExcept(
  vertex: RiverVertex,
  regions: Region[],
  excludedRegionId: number
): Region | undefined {
  return findRegionTouchingVertex(
    vertex,
    regions.filter((region) => region.id !== excludedRegionId)
  );
}

export function canConnectIncomingToOutgoingByRegionHeight(
  region: Region,
  regions: Region[],
  incomingEndpoint: RiverEndpointTouch,
  outgoingEndpoint: RiverEndpointTouch
): boolean {
  const incomingRegion = findRegionTouchingVertexExcept(incomingEndpoint.vertex, regions, region.id);
  const outgoingRegion = findRegionTouchingVertexExcept(outgoingEndpoint.vertex, regions, region.id);
  const incomingRegionHeight = incomingRegion?.heightLevel;
  const outgoingRegionHeight = outgoingRegion?.heightLevel;

  if (outgoingRegionHeight !== undefined && outgoingRegionHeight > region.heightLevel) return false;
  if (incomingRegionHeight !== undefined && region.heightLevel > incomingRegionHeight) return false;

  return true;
}

export function mergeRiversWithConnector(
  existingRivers: River[],
  upstreamRiverId: number,
  downstreamRiverId: number,
  connectorPath: RiverVertex[],
  connectorFullness?: RiverFullness,
  assignedRegionId?: number,
  connectorSplit?: RiverConnectorSplit,
  diagnostics?: ConnectionDiagnostics
): River[] | null {
  const upstreamRiver = existingRivers.find((river) => river.id === upstreamRiverId);
  const downstreamRiver = existingRivers.find((river) => river.id === downstreamRiverId);
  if (!upstreamRiver || !downstreamRiver) {
    diagnostics?.warning('Cannot merge rivers: missing river', { upstreamRiverId, downstreamRiverId });
    return null;
  }
  if (wouldCreateRiverDrainageCycle(existingRivers, upstreamRiverId, downstreamRiverId)) {
    diagnostics?.warning('Cannot merge rivers: connection would create a drainage cycle', { upstreamRiverId, downstreamRiverId });
    return null;
  }
  if (!upstreamRiver.vertexPath?.length || !downstreamRiver.vertexPath?.length || connectorPath.length < 2) {
    diagnostics?.warning('Cannot merge rivers: invalid path data', { upstreamRiverId, downstreamRiverId });
    return null;
  }
  const connectorMiddle = connectorPath.slice(1, -1);
  const mergedPath = [...upstreamRiver.vertexPath, ...connectorMiddle, ...downstreamRiver.vertexPath];
  const effectiveConnectorFullness = connectorFullness ?? chooseRiverFullnessFromAdjacentSectors(
    connectorPath,
    existingRivers,
    getRiverDownstreamFullness(upstreamRiver),
    getRiverDownstreamFullness(upstreamRiver),
    upstreamRiver.id
  );
  const splitIndex = connectorSplit
    ? connectorPath.findIndex((vertex) => vertex.key === connectorSplit.vertex.key)
    : -1;
  const rawConnectorSectors = connectorSplit && splitIndex >= 0
    ? [
      ...(splitIndex > 0
        ? createInitialRiverSectors(
          upstreamRiver.id,
          connectorPath.slice(0, splitIndex + 1),
          connectorSplit.upstreamFullness,
          { startReason: 'region_boundary', endReason: 'split' },
          assignedRegionId
        )
        : []),
      ...(splitIndex < connectorPath.length - 1
        ? createInitialRiverSectors(
          upstreamRiver.id,
          connectorPath.slice(splitIndex),
          connectorSplit.downstreamFullness,
          { startReason: 'split', endReason: 'region_boundary' },
          assignedRegionId
        )
        : [])
    ]
    : createInitialRiverSectors(
      upstreamRiver.id,
      connectorPath,
      effectiveConnectorFullness,
      { startReason: 'region_boundary', endReason: 'region_boundary' },
      assignedRegionId
    );
  const connectorSectors = withRiverSectorOrder(
    upstreamRiver.id,
    rawConnectorSectors,
    getMaxRiverSectorIndex(upstreamRiver) + 1
  ).map((sector) => ({ ...sector, id: `${upstreamRiver.id}:connector:sector:${sector.sectorIndex}` }));
  const mergedRiver: River = {
    ...upstreamRiver,
    vertexPath: mergedPath,
    sectors: [
      ...(upstreamRiver.sectors ?? []),
      ...connectorSectors,
      ...(downstreamRiver.sectors ?? [])
    ]
  };

  return existingRivers
    .filter((river) => river.id !== downstreamRiverId)
    .map((river) => (river.id === upstreamRiverId ? mergedRiver : river));
}

function getRiverById(rivers: River[], riverId: number): River | undefined {
  return rivers.find((river) => river.id === riverId);
}

function getEndpointFullnessForRiver(rivers: River[], riverId: number, vertexKey: string): RiverFullness | null {
  const river = getRiverById(rivers, riverId);
  return river ? getRiverEndpointSectorFullness(river, vertexKey) : null;
}

export function buildConnectorSplitForFullnessDrop(
  existingRivers: River[],
  upstreamRiverId: number,
  upstreamVertex: RiverVertex,
  downstreamRiverId: number,
  downstreamVertex: RiverVertex,
  connectorPath: RiverVertex[], rng: RandomStreams = fallbackRandomStreams
): RiverConnectorSplit | null | undefined {
  const upstreamFullness = getEndpointFullnessForRiver(existingRivers, upstreamRiverId, upstreamVertex.key);
  const downstreamFullness = getEndpointFullnessForRiver(existingRivers, downstreamRiverId, downstreamVertex.key);
  if (upstreamFullness === null || downstreamFullness === null) return undefined;
  if (upstreamFullness <= downstreamFullness) return undefined;

  if (connectorPath.length === 0) return null;

  return {
    vertex: connectorPath[Math.floor(rng.geography() * connectorPath.length)],
    upstreamFullness,
    downstreamFullness
  };
}

export function connectIncomingTributariesToMainPath(
  region: Region,
  rivers: River[],
  tributaryEndpoints: RiverEndpointTouch[],
  mainPath: RiverVertex[],
  riverGraph: RiverGraph,
  initialBlockedEdgeKeys: Set<string>,
  initialOccupiedVertexKeys: Set<string>,
  riverSlope?: RiverSlopeInfo,
  diagnostics?: ConnectionDiagnostics
): River[] | null {
  if (tributaryEndpoints.length === 0) return rivers;

  const tributaryTargetVertices = mainPath.slice(1, -1);
  if (tributaryTargetVertices.length === 0) return null;

  let nextRivers = rivers;
  const blockedEdgeKeys = new Set(initialBlockedEdgeKeys);
  const occupiedVertexKeys = new Set(initialOccupiedVertexKeys);
  const allowedTargetKeys = new Set(tributaryTargetVertices.map((vertex) => vertex.key));

  for (const endpoint of tributaryEndpoints) {
    const tributaryPath = findBestFreeRiverPathToAnyTarget(
      endpoint.vertex,
      tributaryTargetVertices,
      riverGraph,
      blockedEdgeKeys,
      new Set([mainPath[0]?.key, mainPath[mainPath.length - 1]?.key].filter((key): key is string => Boolean(key))),
      occupiedVertexKeys,
      new Set([endpoint.vertex.key, ...allowedTargetKeys]),
      riverSlope
    );
    if (!tributaryPath) {
      diagnostics?.warning('Could not connect incoming tributary to through river', {
        regionId: region.id,
        tributaryRiverId: endpoint.riverId,
      });
      return null;
    }

    const tributaryPathEdgeKeys = getRiverPathEdgeKeys(tributaryPath, riverGraph);
    if (!tributaryPathEdgeKeys) return null;
    for (const edgeKey of tributaryPathEdgeKeys) blockedEdgeKeys.add(edgeKey);
    for (const vertex of tributaryPath.slice(1, -1)) occupiedVertexKeys.add(vertex.key);

    nextRivers = nextRivers.map((river) => river.id !== endpoint.riverId
      ? river
      : {
        ...river,
        vertexPath: [...river.vertexPath, ...tributaryPath.slice(1)],
        sectors: appendRiverPathSector(river, tributaryPath, getRiverDownstreamFullness(river), region.id)
      });
  }

  return nextRivers;
}

type ThroughRiverConnectorInput = {
  region: Region;
  regions: Region[];
  rivers: River[];
  touchingEndpoints: RiverEndpointTouch[];
  middleVertices: RiverVertex[];
  riverGraph: RiverGraph;
  usedRiverEdges: Set<string>;
  occupiedRiverVertices: Set<string>;
};

export function selectThroughRiverConnector(input: ThroughRiverConnectorInput, rng: RandomStreams) {
  const { region, regions, rivers, touchingEndpoints, middleVertices, riverGraph, usedRiverEdges, occupiedRiverVertices } = input;
  const outgoing = touchingEndpoints.filter(endpoint => endpoint.endpointType === 'start');
  const candidatePairs = touchingEndpoints.filter(endpoint => endpoint.endpointType === 'end').flatMap(left =>
    outgoing.filter(right => right.riverId !== left.riverId).map(right => ({ left, right }))
  );
  // Resolve the splits in the original pair order before ranking paths. Even
  // an unselected valid connector can consume a geography draw.
  const validConnectors = candidatePairs
    .filter(({ left, right }) => !wouldCreateRiverDrainageCycle(rivers, left.riverId, right.riverId)
      && canConnectIncomingToOutgoingByRegionHeight(region, regions, left, right))
    .map(pair => {
      const { left, right } = pair;
      const connectorPath = findBestConnectorPathBetweenRiverEndpoints(
        left.vertex, right.vertex, middleVertices, riverGraph, usedRiverEdges, occupiedRiverVertices
      );
      if (!connectorPath || !getRiverPathEdgeKeys(connectorPath, riverGraph)) return null;
      const connectorSplit = buildConnectorSplitForFullnessDrop(
        rivers, left.riverId, left.vertex, right.riverId, right.vertex, connectorPath, rng
      );
      return connectorSplit === null ? null : { pair, connectorPath, connectorSplit };
    })
    .filter(candidate => candidate !== null)
    .sort((a, b) => a.connectorPath.length - b.connectorPath.length);
  return { candidatePairs, bestConnector: validConnectors[0] };
}
