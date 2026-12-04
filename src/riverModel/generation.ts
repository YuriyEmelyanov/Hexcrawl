import { type Hex as AxialHex, key as hexKey, neighbors as getHexNeighbors } from '../modes/kingdoms.ts';
import type { EditableRiver as River, EditableRiverSector as RiverSector, RiverVertexValue as RiverVertex } from '../manualRivers.ts';
import type { RegionHeightLevel } from '../biomeHeight.ts';
import type { RiverFullness } from '../riverFullness.ts';
import { HEX_SIZE, toPixel } from '../rendering/baseHexArtwork.ts';
import {
  solveRiverNetwork, validateRiverNetwork, minimumLakeHexes,
  type RiverNetwork as ModelNetwork, type RiverEdge as ModelEdge, type SolveResult as ModelSolveResult
} from './core.ts';

type RiverRegion = { id: number; hexes: AxialHex[]; heightLevel: RegionHeightLevel };

type HexTerrainOverride = 'lake' | 'sea';

export type HexTerrainData = {
  terrainOverride?: HexTerrainOverride;
  lakeId?: number;
};

export type Lake = {
  lakeId: number;
  hexes: AxialHex[];
  vertices: RiverVertex[];
};

export function parseHexKey(key: string): AxialHex {
  const [q, r] = key.split(',').map(Number);
  return { q, r };
}

function round3(value: number): number {
  return Number(value.toFixed(3));
}

export function vertexKey(x: number, y: number): string {
  return `${round3(x)},${round3(y)}`;
}

// Кэш углов гекса: getHexCornerPoints — чистая функция от (q,r), но раньше
// пересчитывалась тысячи раз для одних и тех же гексов (6× тригонометрии +
// 12× round3/toFixed + строковые ключи), в т.ч. в сканерах vertexTouchesAnyHex /
// getRegionHexesTouchingVertex на каждую проверку вершины. Кэшируем результат по
// ключу гекса и возвращаем СВЕЖУЮ копию — семантика идентична исходной (каждый
// вызов даёт новые объекты с уникальной идентичностью, мутации остаются
// локальными), меняется только то, что углы/ключи считаются один раз на гекс.
// Проверено на 200k случайных гексов: массивы (x,y,key) побайтно идентичны.
const hexCornerPointsCache = new Map<string, RiverVertex[]>();
export function getHexCornerPoints(hex: AxialHex): RiverVertex[] {
  const cacheKey = hexKey(hex);
  let cached = hexCornerPointsCache.get(cacheKey);
  if (cached === undefined) {
    const { x, y } = toPixel(hex.q, hex.r);
    cached = Array.from({ length: 6 }, (_, i) => {
      const angle = (Math.PI / 180) * (60 * i - 30);
      const vx = x + HEX_SIZE * Math.cos(angle);
      const vy = y + HEX_SIZE * Math.sin(angle);
      return { x: vx, y: vy, key: vertexKey(vx, vy) };
    });
    hexCornerPointsCache.set(cacheKey, cached);
  }
  return cached.map((v) => ({ x: v.x, y: v.y, key: v.key }));
}

export function edgeKey(a: RiverVertex, b: RiverVertex): string {
  return [a.key, b.key].sort().join('|');
}

// Все ключи гексов-моря из карты terrain-данных.
export function getSeaHexKeys(hexTerrainByKey: Map<string, HexTerrainData>): Set<string> {
  const keys = new Set<string>();
  for (const [key, terrain] of hexTerrainByKey) {
    if (terrain.terrainOverride === 'sea') keys.add(key);
  }
  return keys;
}

export function getSeaVertexKeysFromSeaKeys(seaKeys: Iterable<string>): Set<string> {
  const vertexKeys = new Set<string>();
  for (const seaKey of seaKeys) {
    for (const corner of getHexCornerPoints(parseHexKey(seaKey))) vertexKeys.add(corner.key);
  }
  return vertexKeys;
}

export function getLakesForRegion(
  region: Pick<RiverRegion, 'hexes'>,
  hexTerrainByKey: Map<string, HexTerrainData>
): Lake[] {
  const lakeHexesById = new Map<number, AxialHex[]>();
  for (const hex of region.hexes) {
    const terrain = hexTerrainByKey.get(hexKey(hex));
    if (terrain?.terrainOverride !== 'lake' || terrain.lakeId === undefined) continue;
    const hexes = lakeHexesById.get(terrain.lakeId) ?? [];
    hexes.push(hex);
    lakeHexesById.set(terrain.lakeId, hexes);
  }

  return Array.from(lakeHexesById.entries()).map(([lakeId, hexes]) => {
    const verticesByKey = new Map<string, RiverVertex>();
    for (const hex of hexes) {
      for (const vertex of getHexCornerPoints(hex)) verticesByKey.set(vertex.key, vertex);
    }
    return { lakeId, hexes, vertices: Array.from(verticesByKey.values()) };
  });
}

export function getLakesForRegions(regions: readonly Pick<RiverRegion, 'hexes'>[], hexTerrainByKey: Map<string, HexTerrainData>): Lake[] {
  return regions.flatMap((region) => getLakesForRegion(region, hexTerrainByKey));
}

export function getRiverEdgeKey(a: RiverVertex, b: RiverVertex): string {
  return edgeKey(a, b);
}

function getRiverSimpleEdgeKeys(vertexPath: RiverVertex[]): string[] {
  const edgeKeys: string[] = [];
  for (let i = 1; i < vertexPath.length; i += 1) {
    edgeKeys.push(getRiverEdgeKey(vertexPath[i - 1], vertexPath[i]));
  }
  return edgeKeys;
}

export function createInitialRiverSectors(
  riverId: number | string,
  vertexPath: RiverVertex[],
  fullness: RiverFullness = 1,
  reasons: Partial<Pick<RiverSector, 'startReason' | 'endReason'>> = {},
  assignedRegionId?: number
): RiverSector[] {
  if (vertexPath.length < 2) return [];

  return [{
    id: `${riverId}:sector:1`,
    riverId,
    sectorIndex: 1,
    vertexPath,
    edgeKeys: getRiverSimpleEdgeKeys(vertexPath),
    startVertexKey: vertexPath[0].key,
    endVertexKey: vertexPath[vertexPath.length - 1].key,
    startReason: reasons.startReason ?? 'river_start',
    endReason: reasons.endReason ?? 'river_end',
    fullness,
    assignedRegionId
  }];
}



export function getRiverSectorFullnessByEdge(river: River): Map<string, RiverFullness> {
  const fullnessByEdge = new Map<string, RiverFullness>();
  for (const sector of river.sectors ?? []) {
    for (const edgeKey of sector.edgeKeys ?? []) {
      fullnessByEdge.set(edgeKey, sector.fullness ?? 1);
    }
  }
  return fullnessByEdge;
}

export function getRiverSectorAssignedRegionByEdge(river: River): Map<string, number> {
  const assignedRegionByEdge = new Map<string, number>();
  for (const sector of river.sectors ?? []) {
    if (sector.assignedRegionId === undefined) continue;
    for (const edgeKey of sector.edgeKeys ?? []) {
      if (!assignedRegionByEdge.has(edgeKey)) {
        assignedRegionByEdge.set(edgeKey, sector.assignedRegionId);
      }
    }
  }
  return assignedRegionByEdge;
}

export function getNextLakeIdFromTerrain(terrainMap: Map<string, HexTerrainData>): number {
  return Math.max(0, ...Array.from(terrainMap.values()).map((terrain) => terrain.lakeId ?? 0)) + 1;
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

// Geometry adapter for RIV-001…018. Old edges are immutable boundary conditions;
// legacy junctions outside the extension are not silently migrated.
export function buildRegionRiverNetwork(
  rivers: River[], previous: River[], regions: RiverRegion[], candidates: AxialHex[],
  terrain: Map<string, HexTerrainData>, complete = false, affectedVertices: Set<string> = new Set()
) {
  const previousEdges = new Map<string, { from: string; to: string; fullness: RiverFullness; regionId: number }>();
  for (const river of previous.filter(r => r.deltaParentRiverId === undefined)) {
    const values = getRiverSectorFullnessByEdge(river);
    const owners = getRiverSectorAssignedRegionByEdge(river);
    for (let i = 1; i < river.vertexPath.length; i++) {
      const a = river.vertexPath[i - 1], b = river.vertexPath[i], key = edgeKey(a, b);
      previousEdges.set(key, { from: a.key, to: b.key, fullness: values.get(key) ?? 1, regionId: owners.get(key) ?? river.regionId });
    }
  }
  const heights = new Map(regions.map(r => [r.id, r.heightLevel]));
  const lakeByVertex = new Map<string, string>();
  const lakeHexes = new Map<string, Set<string>>();
  for (const lake of getLakesForRegions(regions, terrain)) {
    const id = `lake:${lake.lakeId}`, hexes = lakeHexes.get(id) ?? new Set<string>();
    for (const hex of lake.hexes) hexes.add(hexKey(hex));
    lakeHexes.set(id, hexes);
    for (const v of lake.vertices) lakeByVertex.set(v.key, id);
  }
  const sea = getSeaVertexKeysFromSeaKeys(getSeaHexKeys(terrain));
  const frontier = new Set(candidates.flatMap(h => getHexCornerPoints(h).map(v => v.key)));
  const vertices = new Map<string, RiverVertex>();
  const physical = new Map<string, { edge: ModelEdge; old: boolean; riverId: number }>();
  const issues: string[] = [];
  const internalLakeEdges = new Map<string, string>();
  for (const river of rivers.filter(r => r.deltaParentRiverId === undefined)) {
    const values = getRiverSectorFullnessByEdge(river), owners = getRiverSectorAssignedRegionByEdge(river);
    for (let i = 1; i < river.vertexPath.length; i++) {
      const a = river.vertexPath[i - 1], b = river.vertexPath[i], key = edgeKey(a, b), old = previousEdges.get(key);
      vertices.set(a.key, a); vertices.set(b.key, b);
      if (physical.has(key) || internalLakeEdges.has(key)) issues.push(`Duplicate river edge ${key}`);
      if (old && (old.from !== a.key || old.to !== b.key)) issues.push(`Reversed old edge ${key}`);
      const regionId = old?.regionId ?? owners.get(key) ?? river.regionId;
      if (!heights.has(regionId)) issues.push(`Missing owner region ${regionId}`);
      const from = lakeByVertex.get(a.key) ?? a.key, to = lakeByVertex.get(b.key) ?? b.key;
      // The drawn path through a lake is not an extra inlet/outlet of that lake.
      if (from === to) { internalLakeEdges.set(key, from); continue; }
      physical.set(key, { old: !!old, riverId: river.id, edge: {
        id: key, from, to, regionId, height: heights.get(regionId) ?? 1,
        ...(old ? { fullness: old.fullness } : complete ? { fullness: values.get(key) } : {})
      } });
    }
  }
  for (const key of previousEdges.keys()) if (!physical.has(key) && !internalLakeEdges.has(key)) issues.push(`Missing old river edge ${key}`);
  const active = new Set<string>();
  for (const { edge, old } of physical.values()) if (!old || complete) { active.add(edge.from); active.add(edge.to); }
  // Existing geometry can acquire a new source/mouth when its frontier closes.
  // Activate affected old ends (and lake ports), not unrelated legacy defects.
  const degree = new Map<string, number>();
  for (const { edge } of physical.values()) for (const id of [edge.from, edge.to]) degree.set(id, (degree.get(id) ?? 0) + 1);
  for (const key of affectedVertices) {
    const id = lakeByVertex.get(key) ?? key;
    if (degree.get(id) === 1 || lakeHexes.has(id)) active.add(id);
  }
  // A changed lake must account for all its ports, including fixed old rivers.
  for (const [key, lake] of internalLakeEdges) if (!previousEdges.has(key)) active.add(lake);
  const network: ModelNetwork = { nodes: [], edges: [] };
  const incoming = new Map<string, number>(), outgoing = new Map<string, number>();
  for (const { edge } of physical.values()) {
    if (!active.has(edge.from) && !active.has(edge.to)) continue;
    const from = active.has(edge.from) ? edge.from : `fixed:start:${edge.id}`;
    const to = active.has(edge.to) ? edge.to : `fixed:end:${edge.id}`;
    network.edges.push({ ...edge, from, to });
    outgoing.set(from, (outgoing.get(from) ?? 0) + 1);
    incoming.set(to, (incoming.get(to) ?? 0) + 1);
    if (from !== edge.from) network.nodes.push({ id: from, kind: 'open' });
    if (to !== edge.to) network.nodes.push({ id: to, kind: 'open' });
  }
  for (const id of active) {
    const ins = incoming.get(id) ?? 0, outs = outgoing.get(id) ?? 0;
    if (!ins && !outs) continue;
    if (lakeHexes.has(id)) network.nodes.push({ id, kind: 'lake', lakeHexCount: lakeHexes.get(id)!.size });
    else if (sea.has(id)) {
      if (outs) issues.push(`River flows out of sea at ${id}`);
      network.nodes.push({ id, kind: 'sea' });
    } else if (ins + outs === 1 && frontier.has(id)) network.nodes.push({ id, kind: 'open' });
    else if (ins === 0 && outs === 1) network.nodes.push({ id, kind: 'source' });
    else if (ins === 1 && outs === 0) {
      // A closed inland mouth needs a real sink lake, never an invented open border.
      network.nodes.push({ id, kind: 'lake', lakeHexCount: 0 });
    } else network.nodes.push({ id, kind: ins === 2 && outs === 1 ? 'confluence' : 'continuation' });
  }
  return { network, issues, vertices, previousEdges, internalLakeEdges };
}

function solveRiverComponents(network: ModelNetwork): ModelSolveResult {
  const remaining = new Set(network.nodes.map(n => n.id));
  const fullness: Record<string, RiverFullness> = {};
  let states = 0;
  while (remaining.size) {
    const ids = new Set<string>([remaining.values().next().value!]);
    const queue = [...ids];
    for (const id of queue) for (const e of network.edges) if (e.from === id || e.to === id) {
      const other = e.from === id ? e.to : e.from;
      if (!ids.has(other)) { ids.add(other); queue.push(other); }
    }
    for (const id of ids) remaining.delete(id);
    const component = { nodes: network.nodes.filter(n => ids.has(n.id)), edges: network.edges.filter(e => ids.has(e.from)) };
    const result = solveRiverNetwork(component, { maxStates: 5000 });
    if (result.status !== 'solved') return result;
    Object.assign(fullness, result.fullness); states += result.states;
  }
  return { status: 'solved', fullness, states, score: [] };
}

export function reconcileRegionRiverModel(
  rivers: River[], previous: River[], region: RiverRegion, regions: RiverRegion[],
  candidates: AxialHex[], terrain: Map<string, HexTerrainData>, allowLakes = true,
  affectedVertices = new Set(region.hexes.flatMap(h => getHexCornerPoints(h).map(v => v.key)))
): { success: true; rivers: River[]; terrain: Map<string, HexTerrainData> } | { success: false; reason: string } {
  let nextTerrain = new Map(terrain);
  const sea = getSeaHexKeys(terrain);
  // Build lakes only on new land, connected to the actual event, away from sea.
  const available = region.hexes.filter(h => !getHexNeighbors(h).some(n => sea.has(hexKey(n))) && !sea.has(hexKey(h)));
  for (let repair = 0; repair <= 8; repair++) {
    const built = buildRegionRiverNetwork(rivers, previous, regions, candidates, nextTerrain, false, affectedVertices);
    if (built.issues.length) return { success: false, reason: built.issues.join('; ') };
    const result = solveRiverComponents(built.network);
    if (result.status === 'solved') {
      const checked = validateRiverNetwork({ ...built.network, edges: built.network.edges.map(e => ({ ...e, fullness: result.fullness[e.id] })) });
      if (!checked.valid) return { success: false, reason: JSON.stringify(checked.issues) };
      const values = new Map(Object.entries(result.fullness));
      // Render lake-interior strokes consistently without counting them twice in lake balance.
      for (const [key, lake] of built.internalLakeEdges) {
        const outlet = built.network.edges.find(e => e.from === lake) ?? built.network.edges.find(e => e.to === lake);
        values.set(key, built.previousEdges.get(key)?.fullness ?? (outlet ? result.fullness[outlet.id] : 1));
      }
      const changed = rivers.map(river => {
        const oldValues = getRiverSectorFullnessByEdge(river), owners = getRiverSectorAssignedRegionByEdge(river);
        if (river.deltaParentRiverId !== undefined) return river;
        const lakeVertices = new Set(getLakesForRegions(regions, nextTerrain).flatMap(l => l.vertices.map(v => v.key)));
        const eventReason = (key: string, start: boolean, endpoint: boolean): RiverSector['startReason'] | RiverSector['endReason'] => {
          if (lakeVertices.has(key)) return 'lake';
          const event = built.network.nodes.find(n => n.id === key);
          if (event?.kind === 'confluence') return 'river_confluence';
          if (endpoint) return start ? 'river_start' : 'river_end';
          return 'region_boundary';
        };
        const sectors: RiverSector[] = [];
        for (let i = 1; i < river.vertexPath.length; i++) {
          const a = river.vertexPath[i - 1], b = river.vertexPath[i], key = edgeKey(a, b);
          const f = built.previousEdges.get(key)?.fullness ?? values.get(key) ?? oldValues.get(key) ?? 1;
          const owner = built.previousEdges.get(key)?.regionId ?? owners.get(key) ?? river.regionId;
          const last = sectors[sectors.length - 1];
          const event = built.network.nodes.find(n => n.id === a.key);
          if (last && last.fullness === f && last.assignedRegionId === owner && (!event || event.kind === 'continuation') && !lakeVertices.has(a.key)) {
            last.vertexPath.push(b); last.edgeKeys.push(key); last.endVertexKey = b.key; last.endReason = eventReason(b.key, false, i === river.vertexPath.length - 1) as RiverSector['endReason'];
          } else sectors.push(...createInitialRiverSectors(river.id, [a, b], f, {
            startReason: eventReason(a.key, true, i === 1) as RiverSector['startReason'],
            endReason: eventReason(b.key, false, i === river.vertexPath.length - 1) as RiverSector['endReason']
          }, owner));
        }
        for (let i = 0; i < sectors.length; i++) { sectors[i].id = `${river.id}:sector:${i + 1}`; sectors[i].sectorIndex = i + 1; }
        const old = previous.find(r => r.id === river.id);
        return old && JSON.stringify(old.vertexPath) === JSON.stringify(river.vertexPath) && river.sectors.every(s => s.edgeKeys.every(k => built.previousEdges.has(k))) && !river.vertexPath.slice(1, -1).some(v => built.network.nodes.some(n => n.id === v.key && n.kind === 'confluence'))
          ? old : { ...river, sectors };
      });
      return { success: true, rivers: changed, terrain: nextTerrain };
    }
    if (!allowLakes || repair === 8 || result.status === 'limit') return { success: false, reason: JSON.stringify(result) };
    // Ask the same solver how much lake area is required at the conflicting event.
    const at = result.issues.find(i => i.nodeId)?.nodeId;
    const node = built.network.nodes.find(n => n.id === at);
    if (!node || node.kind === 'sea' || node.kind === 'open' || node.kind === 'confluence') return { success: false, reason: JSON.stringify(result) };
    const virtual = { ...built.network, nodes: built.network.nodes.map(n => n.id === at ? { ...n, kind: 'lake' as const, lakeHexCount: 25 } : n) };
    const relaxed = solveRiverComponents(virtual);
    if (relaxed.status !== 'solved') return { success: false, reason: JSON.stringify(result) };
    const minimum = minimumLakeHexes(virtual.edges.filter(e => e.to === at).map(e => relaxed.fullness[e.id]), virtual.edges.filter(e => e.from === at).map(e => relaxed.fullness[e.id]));
    if (minimum === null) return { success: false, reason: 'Unsupported source lake outlets' };
    const existingLakeId = at!.startsWith('lake:') ? Number(at!.slice(5)) : undefined;
    const selected = new Set<string>();
    if (existingLakeId !== undefined) for (const [key, t] of nextTerrain) if (t.lakeId === existingLakeId && t.terrainOverride === 'lake') selected.add(key);
    const seed = available.find(h => getHexCornerPoints(h).some(v => v.key === at) && !nextTerrain.has(hexKey(h)));
    if (!selected.size && seed) selected.add(hexKey(seed));
    if (!selected.size) return { success: false, reason: 'No land for required lake' };
    while (selected.size < minimum) {
      const next = available.find(h => !selected.has(hexKey(h)) && !nextTerrain.has(hexKey(h)) && getHexNeighbors(h).some(n => selected.has(hexKey(n))));
      if (!next) return { success: false, reason: 'Insufficient actual lake area' };
      selected.add(hexKey(next));
    }
    const lakeId = existingLakeId ?? getNextLakeIdFromTerrain(nextTerrain);
    for (const key of selected) nextTerrain.set(key, { terrainOverride: 'lake', lakeId });
    mergeAdjacentLakeIds(nextTerrain);
  }
  return { success: false, reason: 'Lake repair budget exhausted' };
}

export function isLakeHex(hex: AxialHex, hexTerrainByKey: Map<string, HexTerrainData>): boolean {
  return hexTerrainByKey.get(hexKey(hex))?.terrainOverride === 'lake';
}
