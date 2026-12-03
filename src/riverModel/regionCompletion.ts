import { key as hexKey, neighbors as getHexNeighbors, type Hex as AxialHex, type GenerationMode } from '../modes/kingdoms.ts';
import { directedRiverCycles, type EditableRiver as River, type EditableRiverSector as RiverSector, type RiverVertexValue as RiverVertex } from '../manualRivers.ts';
import type { RiverFullness } from '../riverFullness.ts';
import { buildRiverGraphForRegion, findRiverPath, getRegionExteriorVertices } from './regionGeometry.ts';
import { buildRegionRiverNetwork, createInitialRiverSectors, edgeKey, getHexCornerPoints, getLakesForRegions, getNextLakeIdFromTerrain, getRiverSectorFullnessByEdge, getSeaHexKeys, getSeaVertexKeysFromSeaKeys, mergeAdjacentLakeIds, reconcileRegionRiverModel, type HexTerrainData, type Lake } from './generation.ts';

type Region = Parameters<typeof reconcileRegionRiverModel>[2] & { generationMode?: GenerationMode };

export type RiverConfluence = {
  id: string;
  tributaryRiverId: number;
  mainRiverId: number;
  vertexKey: string;
};

export function getMaxRiverSectorIndex(river: River): number {
  return Math.max(0, ...(river.sectors ?? []).map((sector) => sector.sectorIndex));
}

function getMinRiverSectorIndex(river: River): number {
  return Math.min(1, ...(river.sectors ?? []).map((sector) => sector.sectorIndex));
}

export function withRiverSectorOrder(riverId: number | string, sectors: RiverSector[], firstSectorIndex: number): RiverSector[] {
  return sectors.map((sector, index) => {
    const sectorIndex = firstSectorIndex + index;
    return {
      ...sector,
      id: `${riverId}:sector:${sectorIndex}:${sector.startVertexKey}:${sector.endVertexKey}`,
      riverId,
      sectorIndex
    };
  });
}

export function prependRiverPathSector(river: River, path: RiverVertex[], fullness: RiverFullness, assignedRegionId?: number): RiverSector[] {
  const createdSectors = createInitialRiverSectors(river.id, path, fullness, { endReason: 'region_boundary' }, assignedRegionId);
  if (createdSectors.length === 0) return river.sectors ?? [];

  const firstSectorIndex = getMinRiverSectorIndex(river) - createdSectors.length;
  return [
    ...withRiverSectorOrder(river.id, createdSectors, firstSectorIndex),
    ...(river.sectors ?? [])
  ];
}

export function appendRiverPathSector(river: River, path: RiverVertex[], fullness: RiverFullness, assignedRegionId?: number): RiverSector[] {
  const createdSectors = createInitialRiverSectors(river.id, path, fullness, { startReason: 'region_boundary' }, assignedRegionId);
  if (createdSectors.length === 0) return river.sectors ?? [];

  const firstSectorIndex = getMaxRiverSectorIndex(river) + 1;
  return [
    ...(river.sectors ?? []),
    ...withRiverSectorOrder(river.id, createdSectors, firstSectorIndex)
  ];
}

// Try detached repairs to closed ends while keeping accepted edges, directions and fullness fixed.
export function completeRegionRiverEnds(
  rivers: River[], previous: River[], region: Region, regions: Region[],
  candidates: AxialHex[], terrain: Map<string, HexTerrainData>, previousCandidates: AxialHex[] = [],
  previousTerrain: Map<string, HexTerrainData> = terrain,
  forcedClosedEnds: Set<string> = new Set()
): ReturnType<typeof reconcileRegionRiverModel> {
  const affected = new Set(region.hexes.flatMap(h => getHexCornerPoints(h).map(v => v.key)));
  const graph = buildRiverGraphForRegion(region.hexes, regions.flatMap(r => r.hexes), candidates);
  const frontier = new Set(candidates.flatMap(h => getHexCornerPoints(h).map(v => v.key)));
  for (const hex of previousCandidates) for (const vertex of getHexCornerPoints(hex)) {
    if (!frontier.has(vertex.key)) affected.add(vertex.key);
  }
  for (const key of forcedClosedEnds) { frontier.delete(key); affected.add(key); }
  const previousRegions = regions.filter(r => r.id !== region.id);
  let previousCycles: Set<string> | undefined;
  let budget = 128;
  let lastReason = 'No compatible river termination';
  const search = (current: River[], currentTerrain: Map<string, HexTerrainData>, depth: number): ReturnType<typeof reconcileRegionRiverModel> => {
    if (--budget < 0 || depth > 24) return { success: false, reason: 'River endpoint search budget exhausted' };
    const sea = getSeaVertexKeysFromSeaKeys(getSeaHexKeys(currentTerrain));
    const lakes = new Set(getLakesForRegions(regions, currentTerrain).flatMap(l => l.vertices.map(v => v.key)));
    const ins = new Map<string, number>(), outs = new Map<string, number>();
    for (const river of current.filter(r => r.deltaParentRiverId === undefined)) {
      for (let i = 1; i < river.vertexPath.length; i++) {
        const a = river.vertexPath[i - 1].key, b = river.vertexPath[i].key;
        outs.set(a, (outs.get(a) ?? 0) + 1); ins.set(b, (ins.get(b) ?? 0) + 1);
      }
    }
    let end: { river: River; vertex: RiverVertex; source: boolean; fullness: RiverFullness } | undefined;
    for (const river of current.filter(r => r.deltaParentRiverId === undefined)) {
      const values = getRiverSectorFullnessByEdge(river);
      for (const source of [false, true]) {
        const path = river.vertexPath;
        if (path.length < 2) continue;
        const vertex = source ? path[0] : path[path.length - 1];
        if (!affected.has(vertex.key) || frontier.has(vertex.key) || lakes.has(vertex.key)) continue;
        const terminal = source ? !ins.has(vertex.key) && outs.get(vertex.key) === 1 : !outs.has(vertex.key) && ins.get(vertex.key) === 1;
        if (!terminal) continue;
        const fullness = values.get(source ? edgeKey(path[0], path[1]) : edgeKey(path[path.length - 2], vertex)) ?? 1;
        if ((!source && sea.has(vertex.key)) || (source && fullness === 1 && !sea.has(vertex.key))) continue;
        end = { river, vertex, source, fullness };
        break;
      }
      if (end) break;
    }
    if (!end) {
      const result = reconcileRegionRiverModel(current, previous, region, regions, candidates, currentTerrain, true, affected);
      if (result.success) {
        const violation = getNewRiverLakeReentryViolation(result.rivers, regions, result.terrain,
          previous, previousRegions, previousTerrain);
        if (violation) {
          lastReason = `river_lake_reentry: river ${violation.riverId}, lake ${violation.lakeId}, vertex ${violation.vertexKey}`;
          return { success: false, reason: lastReason };
        }
        // The local solver clips unchanged reaches. In the full graph several
        // rivers can form a cycle through lakes without a geometric loop.
        if (previous.length > 0) {
          const full = buildRegionRiverNetwork(result.rivers, [], regions, candidates, result.terrain, true);
          const cycles = directedRiverCycles(full.network);
          if (cycles.size > 0) {
            const acceptedCycles = previousCycles ??= directedRiverCycles(
              buildRegionRiverNetwork(previous, [], previousRegions, previousCandidates, previousTerrain, true).network
            );
            if ([...cycles].some(cycle => !acceptedCycles.has(cycle))) {
              lastReason = 'RIV-016: new directed river cycle';
              return { success: false, reason: lastReason };
            }
          }
        }
      } else lastReason = result.reason;
      return result;
    }
    const { river, vertex, source, fullness } = end;
    const used = buildUsedRiverEdges(current);
    const occupied = new Set(current.flatMap(r => r.vertexPath.map(v => v.key)));
    const available = region.hexes.filter(h => !currentTerrain.has(hexKey(h)) &&
      !getHexNeighbors(h).some(n => currentTerrain.get(hexKey(n))?.terrainOverride === 'sea'));
    const lakeSites = new Set(available.flatMap(h => getHexCornerPoints(h).map(v => v.key)));
    const targets = [...graph.nodes.values()].filter(v => v.key !== vertex.key && (
      source ? !sea.has(v.key) && (lakes.has(v.key) || frontier.has(v.key) || lakeSites.has(v.key) || ins.get(v.key) === 1 && !outs.has(v.key))
        : sea.has(v.key) || lakes.has(v.key) || frontier.has(v.key) || lakeSites.has(v.key) || occupied.has(v.key)
    ));
    // Keep flowing through compatible existing water or into unexplored land
    // before consuming new land for a source/sink lake.
    const preferOpenContinuation = region.generationMode === 'mythic';
    const priority = (key: string) => !source && sea.has(key) ? 0 : lakes.has(key) || occupied.has(key) ? 1
      : frontier.has(key) ? (preferOpenContinuation ? 2 : 3) : (preferOpenContinuation ? 3 : 2);
    const paths = targets.flatMap(target => {
      const blocked = new Set(used);
      // Block forbidden vertices during search, not only after finding a shortest
      // path: otherwise a valid detour could be missed.
      for (const edge of graph.edges.values()) {
        if ([edge.a.key, edge.b.key].some(k => k !== vertex.key && k !== target.key && (occupied.has(k) || sea.has(k) || lakes.has(k)))) blocked.add(edge.key);
        if (source && (sea.has(edge.a.key) || sea.has(edge.b.key))) blocked.add(edge.key);
      }
      const start = graph.nodes.get(vertex.key);
      const path = start ? findRiverPath(start, target, graph, blocked).map(v => ({ key: v.key, x: v.x, y: v.y })) : [];
      return path.length >= 2 ? [{ path, rank: priority(target.key) }] : [];
    });
    // An adequate lake directly at the old end is also a candidate.
    if (lakeSites.has(vertex.key) && !sea.has(vertex.key)) paths.push({ path: [vertex], rank: preferOpenContinuation ? 3 : 2 });
    paths.sort((a, b) => a.rank - b.rank || a.path.length - b.path.length);
    for (const { path } of paths) {
      if (budget <= 0) break;
      const terminal = path[path.length - 1];
      const terrainTrials: Map<string, HexTerrainData>[] = [];
      const needsLake = !sea.has(terminal.key) && !lakes.has(terminal.key) && !frontier.has(terminal.key) && (!occupied.has(terminal.key) || path.length === 1);
      if (needsLake) {
        const count = source ? Math.max(1, fullness - 1) : fullness;
        // Try each seed component; don't confuse one disconnected pocket with
        // absence of enough connected lake area elsewhere at this vertex.
        const selections: AxialHex[][] = [];
        for (const seed of available.filter(h => getHexCornerPoints(h).some(v => v.key === terminal.key))) {
          const trial = [seed], keys = new Set([hexKey(seed)]);
          for (let i = 0; i < trial.length && trial.length < count; i++) {
            for (const next of available) {
              if (trial.length >= count) break;
              if (!keys.has(hexKey(next)) && getHexNeighbors(trial[i]).some(n => hexKey(n) === hexKey(next))) { trial.push(next); keys.add(hexKey(next)); }
            }
          }
          if (trial.length >= count) selections.push(trial);
        }
        for (const selected of selections) {
          const nextTerrain = new Map(currentTerrain);
          const lakeId = getNextLakeIdFromTerrain(nextTerrain);
          for (const hex of selected) nextTerrain.set(hexKey(hex), { terrainOverride: 'lake', lakeId });
          mergeAdjacentLakeIds(nextTerrain);
          terrainTrials.push(nextTerrain);
        }
      } else terrainTrials.push(new Map(currentTerrain));
      const directed = source ? [...path].reverse() : path;
      const extended = path.length === 1 ? current : current.map(r => r.id !== river.id ? r : {
        ...r,
        vertexPath: source ? [...directed.slice(0, -1), ...r.vertexPath] : [...r.vertexPath, ...directed.slice(1)],
        sectors: source ? prependRiverPathSector(r, directed, fullness, region.id) : appendRiverPathSector(r, directed, fullness, region.id)
      });
      if (!validateRiverCycleSafety(extended).valid) continue;
      for (const nextTerrain of terrainTrials) {
        if (budget <= 0) break;
        const result = search(extended, nextTerrain, depth + 1);
        if (result.success) return result;
        lastReason = result.reason;
      }
    }
    if (budget <= 0) lastReason = 'River endpoint search budget exhausted';
    return { success: false, reason: `Unresolved ${source ? 'source' : 'mouth'} of river ${river.id} at ${vertex.key}: ${lastReason}` };
  };
  return search(rivers, terrain, 0);
}

export function getRiverConfluences(rivers: River[]): RiverConfluence[] {
  const riversByVertexKey = new Map<string, River[]>();
  for (const river of rivers) {
    for (const vertex of river.vertexPath ?? []) {
      const vertexRivers = riversByVertexKey.get(vertex.key) ?? [];
      if (!vertexRivers.some((item) => item.id === river.id)) vertexRivers.push(river);
      riversByVertexKey.set(vertex.key, vertexRivers);
    }
  }

  const confluencesById = new Map<string, RiverConfluence>();
  for (const [vertexKey, vertexRivers] of riversByVertexKey) {
    if (vertexRivers.length < 2) continue;

    for (const tributary of vertexRivers) {
      const tributaryIndex = tributary.vertexPath.findIndex((vertex) => vertex.key === vertexKey);
      if (tributaryIndex < 0 || tributaryIndex !== tributary.vertexPath.length - 1) continue;

      const mainRivers = vertexRivers
        .map((river) => ({
          river,
          vertexIndex: river.vertexPath.findIndex((vertex) => vertex.key === vertexKey)
        }))
        .filter(({ river, vertexIndex }) => river.id !== tributary.id && vertexIndex >= 0 && vertexIndex < river.vertexPath.length - 1);

      for (const { river: mainRiver } of mainRivers) {
        const id = `${tributary.id}->${mainRiver.id}@${vertexKey}`;
        confluencesById.set(id, {
          id,
          tributaryRiverId: tributary.id,
          mainRiverId: mainRiver.id,
          vertexKey
        });
      }
    }
  }

  return Array.from(confluencesById.values()).sort((a, b) => {
    const tributaryCompare = a.tributaryRiverId - b.tributaryRiverId;
    return tributaryCompare || a.mainRiverId - b.mainRiverId || a.vertexKey.localeCompare(b.vertexKey);
  });
}

export function buildRiverDownstreamAdjacency(rivers: River[]): Map<number, Set<number>> {
  const downstreamByRiverId = new Map<number, Set<number>>();
  for (const confluence of getRiverConfluences(rivers)) {
    const downstream = downstreamByRiverId.get(confluence.tributaryRiverId) ?? new Set<number>();
    downstream.add(confluence.mainRiverId);
    downstreamByRiverId.set(confluence.tributaryRiverId, downstream);
  }
  return downstreamByRiverId;
}

function hasDirectedCycleInAdjacency<T>(adjacency: Map<T, Set<T>>): boolean {
  const visiting = new Set<T>();
  const visited = new Set<T>();

  const visit = (node: T): boolean => {
    if (visiting.has(node)) return true;
    if (visited.has(node)) return false;

    visiting.add(node);
    for (const next of adjacency.get(node) ?? []) {
      if (visit(next)) return true;
    }
    visiting.delete(node);
    visited.add(node);
    return false;
  };

  for (const node of adjacency.keys()) {
    if (visit(node)) return true;
  }
  return false;
}

function riverPathHasDirectedCycle(river: River): boolean {
  const adjacency = new Map<string, Set<string>>();
  const edgeKeys = new Set<string>();
  const path = river.vertexPath ?? [];

  for (const vertex of path) {
    if (!adjacency.has(vertex.key)) adjacency.set(vertex.key, new Set<string>());
  }

  for (let index = 1; index < path.length; index += 1) {
    const fromKey = path[index - 1].key;
    const toKey = path[index].key;
    if (fromKey === toKey) return true;
    const currentEdgeKey = `${fromKey}>${toKey}`;
    if (edgeKeys.has(currentEdgeKey)) return true;
    edgeKeys.add(currentEdgeKey);
    const nextKeys = adjacency.get(fromKey) ?? new Set<string>();
    nextKeys.add(toKey);
    adjacency.set(fromKey, nextKeys);
    if (!adjacency.has(toKey)) adjacency.set(toKey, new Set<string>());
  }

  return hasDirectedCycleInAdjacency(adjacency);
}

function riverDrainageGraphHasCycle(rivers: River[]): boolean {
  return hasDirectedCycleInAdjacency(buildRiverDownstreamAdjacency(rivers));
}

export function validateRiverCycleSafety(rivers: River[]): { valid: true } | { valid: false; reason: string; riverId?: number } {
  for (const river of rivers) {
    if (riverPathHasDirectedCycle(river)) {
      return { valid: false, reason: 'river_flows_into_itself', riverId: river.id };
    }
  }

  if (riverDrainageGraphHasCycle(rivers)) {
    return { valid: false, reason: 'river_drainage_cycle' };
  }

  return { valid: true };
}

export function buildUsedRiverEdges(rivers: River[]): Set<string> {
  const used = new Set<string>();
  for (const river of rivers) {
    if (!river.vertexPath || river.vertexPath.length < 2) continue;
    for (let i = 1; i < river.vertexPath.length; i += 1) {
      used.add(edgeKey(river.vertexPath[i - 1], river.vertexPath[i]));
    }
  }
  return used;
}

export type RiverLakeReentryViolation = {
  riverId: number;
  lakeId: number;
  vertexKey: string;
};

// Only new or changed contacts, paths and lake shapes are validated against the accepted map.
export function getNewRiverLakeReentryViolation(
  rivers: River[], regions: Region[], terrain: Map<string, HexTerrainData>,
  previous: River[], previousRegions: Region[], previousTerrain: Map<string, HexTerrainData>
): RiverLakeReentryViolation | null {
  const collect = (items: River[], areas: Region[], water: Map<string, HexTerrainData>) => {
    const lakes = getLakesForRegions(areas, water);
    const byVertex = buildLakeIdByVertexKey(lakes);
    const shapes = new Map<number, Set<string>>();
    for (const lake of lakes) {
      const keys = shapes.get(lake.lakeId) ?? new Set<string>();
      for (const hex of lake.hexes) keys.add(hexKey(hex));
      shapes.set(lake.lakeId, keys);
    }
    const violations: { signature: string; violation: RiverLakeReentryViolation }[] = [];
    for (const river of items) {
      const contacts = new Map<number, number[]>();
      river.vertexPath.forEach((vertex, index) => {
        const id = byVertex.get(vertex.key);
        if (id !== undefined) contacts.set(id, [...(contacts.get(id) ?? []), index]);
      });
      for (const [lakeId, indices] of contacts) {
        const reentry = indices.find((index, i) => i > 0 && index > indices[i - 1] + 1);
        if (reentry === undefined) continue;
        const path = river.vertexPath.slice(indices[0], indices[indices.length - 1] + 1).map(v => v.key);
        violations.push({ signature: JSON.stringify([river.id, [...shapes.get(lakeId)!].sort(), path]),
          violation: { riverId: river.id, lakeId, vertexKey: river.vertexPath[reentry].key } });
      }
    }
    return violations;
  };
  const existing = new Set(collect(previous, previousRegions, previousTerrain).map(item => item.signature));
  return collect(rivers, regions, terrain).find(item => !existing.has(item.signature))?.violation ?? null;
}

export function buildLakeIdByVertexKey(lakes: Lake[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const lake of lakes) {
    for (const vertex of getRegionExteriorVertices(lake.hexes)) map.set(vertex.key, lake.lakeId);
  }
  return map;
}
