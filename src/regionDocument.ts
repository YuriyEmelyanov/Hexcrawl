import type {GmEntityNotes} from './gmEntityNotes.ts';
import { getHexNeighbors, hexKey, parseHexKey, type AxialHex } from './regionGrowth.ts';
import type { CrowsEnvironmentByHex } from './crowsEnvironment.ts';
import type { CrowsSettlements } from './crowsSettlements.ts';
import type { MapWorld } from './crowsWorld.ts';
import type { DiscoveryMap } from './poiDiscovery.ts';
import { type Detail1State } from './detailModel.ts';
import type { KnaveLayer } from './knaveClassic.ts';
import { hasCentralPoi, type EditorNames } from './manualPois.ts';
import type { SeaRecord } from './seaIdentity.ts';
import type { SplitRegionNumber } from './regionSplit.ts';
import type { RiverFeatures } from './manualRivers.ts';
import type { TagState } from './tags/engine.ts';
import { cloneGenerationState, draw, fallbackRandomStreams, poiRandomStreams, type GenerationState, type RandomStreams } from './worldRandom.ts';
import type { WoodlandStyle } from './modes/woodlandStyle.ts';
import { HEX_SIZE, toPixel } from './rendering/baseHexArtwork.ts';
import { manualBiome, type ManualBiomeId } from './rendering/manualBiomes.ts';
import type { Kingdom, GenerationMode } from './modes/kingdoms.ts';
import type { MythicPoi } from './modes/pointsOfInterest.ts';
import type { EditableObstacle } from './manualObstacles.ts';
import type { RiverFullness } from './riverFullness.ts';
import { chooseRiverCrossingKind, type RiverCrossingKind } from './riverCrossings.ts';
import { synchronizeToponyms, type ToponymEntity, type ToponymKind, type ToponymRegistry } from './toponyms.ts';

export type RiverSlopeDirection = 'E' | 'NE' | 'NW' | 'W' | 'SW' | 'SE';

export type RiverSlopeInfo = {
  radius: number;
  edgeCount: number;
  totalContribution: number;
  vector: { x: number; y: number };
  strength: number;
  confidence: number;
  direction: RiverSlopeDirection | 'none';
  directionScores: Record<RiverSlopeDirection, number>;
};

export type BiomeLandType = 'settled' | 'wild';

export type CentralPoiKind = 'natural_place'|'structure'|'dungeon'|MythicPoi | 'capital' | 'city' | 'town' | 'village' | 'lair' | 'ruins' | 'cursed_place' | 'holy_place';

export type SettlementPoiKind = Extract<CentralPoiKind, 'capital' | 'city' | 'town' | 'village'>;

export type SecondaryPoiKind =
  | 'natural_place'
  | 'structure'
  | 'dungeon'
  | 'camp'
  | 'castle'
  | 'pasture'
  | 'cave'
  | 'graveyard'
  | 'fort'
  | 'hut'
  | 'mine'
  | 'obelisk'
  | 'ruins'
  | 'holy_place'
  | 'cursed_place'
  | 'lair'
  | 'tavern'
  | 'tower'
  | 'portal'
  | 'mill'
  | 'monastery'
  | 'farm'
  | 'statue'
  | 'stronghold'
  | 'brewery'
  | 'distillery'
  | 'sawmill'
  | 'stone_quarry'
  | 'apiary'
  | 'quarry';

export type PoiKind = MythicPoi | SettlementPoiKind | SecondaryPoiKind;

export type WaterPoiKind = 'whirlpool' | 'underwater_ruins' | 'lair' | 'rocks' | 'underwater_cave' | 'shipwreck';

export type RegionHeightLevel = 1 | 2 | 3;

export type AutomaticBiomeId =
  | 'plain_deciduous_forest'
  | 'plain_mixed_forest'
  | 'plain_coniferous_forest'
  | 'deciduous_forested_hills'
  | 'mixed_forested_hills'
  | 'coniferous_forested_hills'
  | 'open_hills'
  | 'coniferous_mountain_forest'
  | 'mixed_mountain_forest'
  | 'deciduous_mountain_forest'
  | 'mountains'
  | 'open_plains'
  | 'swamp_forest'
  | 'swamp'
  | 'hilly_woodland'
  | 'mountain_woodland'
  | 'deciduous_woodland'
  | 'mixed_woodland'
  | 'coniferous_woodland'
  | 'semi_desert'
  | 'dead_forest'
  | 'dead_woodland'
  | 'dead_forested_hills'
  | 'dead_mountain_forest';

export type BiomeId = AutomaticBiomeId | ManualBiomeId;

export type Region = {
  generationMode?: GenerationMode;
  kingdomId?: number;
  woodlandStyle?: WoodlandStyle;
  suppressCentralPoi?: boolean;
  id: number;
  splitNumber?: SplitRegionNumber;
  hexes: AxialHex[];
  centerHex: AxialHex;
  anchorHex: AxialHex;
  targetSize: number;
  finalSize: number;
  sizeCategory: 'tract' | 'locality' | 'small_region' | 'region' | 'large_region' | 'land' | 'vast_land';
  sizeLabel: 'Урочище' | 'Местность' | 'Малый регион' | 'Регион' | 'Большой регион' | 'Край' | 'Обширный край';
  biomeLandType: BiomeLandType;
  heightLevel: RegionHeightLevel;
  biomeId: BiomeId;
  biomeLabel: string;
  biomePrimaryEmoji: string;
  biomeSecondaryEmojis: string[];
  biomeEmojiLabel: string;
  pointsOfInterest: AxialHex[];
  pointOfInterestKinds?: Record<string, PoiKind>;
  centralPoiKind?: CentralPoiKind;
  riverSlope?: RiverSlopeInfo;
  // Прибрежный ли регион. Необязательное поле — старые сохранения без него
  // корректно читаются как "не прибрежный".
  isCoastal?: boolean;
  isTract?: boolean;
};

type RiverSectorReason = 'river_start' | 'river_confluence' | 'lake' | 'region_boundary' | 'split' | 'unknown';

export type RiverStartMode = 'existing river endpoint' | 'red vertex' | 'mountain source';

export type RiverSector = {
  id: string;
  riverId: number | string;
  sectorIndex: number;
  vertexPath: RiverVertex[];
  edgeKeys: string[];
  startVertexKey: string;
  endVertexKey: string;
  startReason: RiverSectorReason;
  endReason: Exclude<RiverSectorReason, 'river_start'> | 'river_end';
  fullness: RiverFullness;
  assignedRegionId?: number;
};

export type River = {
  deltaParentRiverId?: number;
  id: number;
  regionId: number;
  vertexPath: RiverVertex[];
  sectors: RiverSector[];
  controlPoints?: {
    startVertex: RiverVertex;
    middlePurpleVertex?: RiverVertex;
    endVertex: RiverVertex;
    startMode: RiverStartMode;
  };
};

export type RoadKind = 'road' | 'trail';

export type RoadSegment = { from: AxialHex; to: AxialHex; kind: RoadKind };

export type Road = { id: number; regionId: number; segments: RoadSegment[] };

export type RiverCrossing = {
  key: string;
  roadId: number;
  roadSegmentKey: string;
  riverId: number;
  riverEdgeKey: string;
  kind: RiverCrossingKind;
};

export type RiverVertex = {
  x: number;
  y: number;
  key: string;
};

type HexTerrainOverride = 'lake' | 'sea';

export type HexTerrainData = {
  terrainOverride?: HexTerrainOverride;
  lakeId?: number;
};

// Полный снимок состояния карты до добавления очередного региона.
// Используется для удаления/перегенерации последнего региона: вместо того
// чтобы пытаться "откатить" все побочные эффекты генерации рек и дорог
// (которые могут менять соседние регионы), мы просто восстанавливаем снимок.
export type MapSnapshot = {
  poiDiscovery?: DiscoveryMap;
  physicalGrid?:Detail1State;
  world?: MapWorld;
  crowsSettlements?: CrowsSettlements;
  crowsEnvironmentByHex?: CrowsEnvironmentByHex;
  knave?: KnaveLayer;
  seas:SeaRecord[];
  nextSeaId:number;
  riverFeatures:RiverFeatures;
  nextRiverId:number;
  tags?: TagState;
  editorNames: EditorNames;
  gmNotesByHexKey: Record<string, string>;
  gmEntityNotes?: GmEntityNotes;
  gmEntityNotePoiIds?: Record<string, string>;
  vttPoiSourceIds?: Record<string, string>;
  vttPoiDescriptionsById?: Record<string, string>;
  generation: GenerationState;
  kingdoms?: Kingdom[];
  obstacles?: EditableObstacle[];
  regions: Region[];
  candidateHexes: AxialHex[];
  rivers: River[];
  roads: Road[];
  crossings: RiverCrossing[];
  hexTerrainByKey: Map<string, HexTerrainData>;
  nextLakeId: number;
  nextRoadId: number;
  nextObstacleId: number;
  waterPoiByKey: Map<string, WaterPoiKind>;
  biomeOverrideByHexKey: Map<string, BiomeId>;
  toponyms: ToponymRegistry;
  toponymSeed: number;
};

export function actualHexKeys(map: Pick<MapSnapshot, 'regions' | 'hexTerrainByKey'>) {
  return new Set([...map.regions.flatMap(region => region.hexes.map(hexKey)), ...map.hexTerrainByKey.keys()]);
}

export function missingNoteHexKeys(
  map: Pick<MapSnapshot, 'regions' | 'hexTerrainByKey'>,
  notes: Readonly<Record<string, string>>
): string[] {
  const noteKeys = Object.keys(notes);
  if (!noteKeys.length) return [];
  const keys = actualHexKeys(map);
  return noteKeys.filter(key => !keys.has(key));
}

const WATER_POI_KIND_ORDER: WaterPoiKind[] = ['whirlpool', 'underwater_ruins', 'lair', 'rocks', 'underwater_cave', 'shipwreck'];

const WILD_LAKE_WATER_POI_KIND_ORDER: WaterPoiKind[] = ['whirlpool', 'underwater_ruins', 'lair', 'rocks', 'underwater_cave'];

const SETTLED_WATER_POI_KIND_ORDER: WaterPoiKind[] = ['underwater_ruins', 'rocks', 'underwater_cave'];

export function cloneRoads(roads: Road[]): Road[] {
  return roads.map((road) => ({
    ...road,
    segments: road.segments.map((segment) => ({
      from: { ...segment.from },
      to: { ...segment.to },
      kind: segment.kind
    }))
  }));
}

export function normalizeRoadSegmentKey(a: AxialHex, b: AxialHex): string {
  const keyA = hexKey(a);
  const keyB = hexKey(b);
  return keyA < keyB ? `${keyA}|${keyB}` : `${keyB}|${keyA}`;
}

export function randomInt(min: number, max: number, rng: RandomStreams = fallbackRandomStreams): number {
  const lower = Math.ceil(min);
  const upper = Math.floor(max);
  return Math.floor(rng.geography() * (upper - lower + 1)) + lower;
}

function round3(value: number): number {
  return Number(value.toFixed(3));
}

function vertexKey(x: number, y: number): string {
  return `${round3(x)},${round3(y)}`;
}

export function randomFrom<T>(values: T[], rng: RandomStreams = fallbackRandomStreams): T {
  return values[Math.floor(rng.geography() * values.length)];
}

export function getToponymEntities(regions: Region[], rivers: River[], terrain: Map<string, HexTerrainData>): ToponymEntity[] {
  const entities: ToponymEntity[] = [];
  for (const region of regions) {
    const kind: ToponymKind = region.biomeId === 'swamp' || region.biomeId === 'swamp_forest'
      ? 'swamp'
      : region.biomeId === 'mountains' || region.biomeId.includes('mountain') ? 'mountain'
        : biomeHasForest(region.biomeId) ? 'forest' : 'region';
    entities.push({ key: `region:${region.id}`, kind });
    if (region.centralPoiKind && ['capital', 'city', 'town', 'village', 'throne', 'holding_city', 'holding_castle', 'holding_tower', 'holding_stronghold', 'dwelling'].includes(region.centralPoiKind)) {
      entities.push({ key: `settlement:${region.id}:${hexKey(region.centerHex)}`, kind: 'settlement' });
    }
    for (const hex of region.pointsOfInterest) {
      const key = hexKey(hex);
      if (['capital', 'city', 'town', 'village'].includes(region.pointOfInterestKinds?.[key] ?? '')) {
        entities.push({ key: `settlement:${region.id}:${key}`, kind: 'settlement' });
      }
    }
  }
  for (const river of rivers) entities.push({ key: `river:${river.id}`, kind: 'river' });
  for (const lakeId of new Set(Array.from(terrain.values())
    .filter((item) => item.terrainOverride === 'lake' && item.lakeId !== undefined)
    .map((item) => item.lakeId!))) entities.push({ key: `lake:${lakeId}`, kind: 'lake' });
  return entities;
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

export function getRiverEdgeKey(a: RiverVertex, b: RiverVertex): string {
  return edgeKey(a, b);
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

export function getRiverFallbackFullness(river: River): RiverFullness {
  return river.sectors?.[0]?.fullness ?? 1;
}

export function getNextLakeIdFromTerrain(terrainMap: Map<string, HexTerrainData>): number {
  return Math.max(0, ...Array.from(terrainMap.values()).map((terrain) => terrain.lakeId ?? 0)) + 1;
}

export function edgeKey(a: RiverVertex, b: RiverVertex): string {
  return [a.key, b.key].sort().join('|');
}

export function getWaterPoiKindPool(context: 'sea' | BiomeLandType): WaterPoiKind[] {
  if (context === 'settled') return SETTLED_WATER_POI_KIND_ORDER;
  if (context === 'wild') return WILD_LAKE_WATER_POI_KIND_ORDER;
  return WATER_POI_KIND_ORDER;
}

export function getRegionByHexKey(regions: Region[]): Map<string, Region> {
  const result = new Map<string, Region>();
  for (const region of regions) {
    for (const hex of region.hexes) result.set(hexKey(hex), region);
  }
  return result;
}

export function assignWaterPoiLayer(
  existingWaterPoiByKey: Map<string, WaterPoiKind>,
  regions: Region[],
  hexTerrainByKey: Map<string, HexTerrainData>,
  newlyCheckedWaterHexKeys: Iterable<string>,
  mode: GenerationMode | undefined,
  rng: RandomStreams
): Map<string, WaterPoiKind> {
  const regionByHexKey = getRegionByHexKey(regions);
  const waterHexKeySet = new Set(
    Array.from(hexTerrainByKey.entries())
      .filter(([, terrain]) => terrain.terrainOverride === 'lake' || terrain.terrainOverride === 'sea')
      .map(([key]) => key)
  );
  const next = new Map<string, WaterPoiKind>();
  const blockedKeys = new Set<string>();

  const existingWaterPoiKeys = Array.from(existingWaterPoiByKey.keys()).sort();
  for (const key of existingWaterPoiKeys) {
    const wet = waterHexKeySet.has(key);
    if (!wet && !regionByHexKey.has(key)) continue;
    // Saved points are data, including authored exceptions to type or spacing.
    next.set(key, existingWaterPoiByKey.get(key)!);
    if (!wet) continue;
    blockedKeys.add(key);
    for (const neighbor of getHexNeighbors(parseHexKey(key))) blockedKeys.add(hexKey(neighbor));
  }

  const keysToCheckForNewPoi = Array.from(new Set(newlyCheckedWaterHexKeys)).filter(key => waterHexKeySet.has(key)).sort();

  const landPoiKeys = new Set(regions.flatMap(region => (
    hasCentralPoi(region) ? [region.centerHex, ...region.pointsOfInterest] : region.pointsOfInterest
  ).map(hexKey)));
  for (const key of keysToCheckForNewPoi) {
    if (next.has(key) || blockedKeys.has(key)) continue;
    const terrain = hexTerrainByKey.get(key);
    if (!terrain || !waterHexKeySet.has(key)) continue;
    const region = terrain.terrainOverride === 'lake' ? regionByHexKey.get(key) : undefined;
    const context: 'sea' | BiomeLandType = terrain.terrainOverride === 'sea' ? 'sea' : region?.biomeLandType ?? 'wild';
    const chance = context === 'wild' ? 4 : 6;
    if (randomInt(1, chance, poiRandomStreams(rng)) !== 1) continue;
    const kind = randomFrom(getWaterPoiKindPool(context), poiRandomStreams(rng));
    // Keep the draw order for Mythic and for hexes with an authored land POI.
    if (mode !== 'mythic' && !landPoiKeys.has(key)) next.set(key, kind);
    blockedKeys.add(key);
    for (const neighbor of getHexNeighbors(parseHexKey(key))) blockedKeys.add(hexKey(neighbor));
  }

  return next;
}

export function biomeHasForest(biomeId: BiomeId): boolean {
  const manual = manualBiome(biomeId);
  return manual ? manual.terrain === 'forest' : biomeId.includes('forest') || biomeId.includes('woodland');
}

export function getSharedHexEdgeVertexKeys(a: AxialHex, b: AxialHex): [string, string] | null {
  const aPoints = getHexCornerPoints(a);
  const bPointKeys = new Set(getHexCornerPoints(b).map((point) => point.key));
  const shared = aPoints.filter((point) => bPointKeys.has(point.key)).map((point) => point.key);
  if (shared.length !== 2) return null;
  return [shared[0], shared[1]];
}

export function getRiverCrossingFullnessByEdge(rivers: River[]): Map<string, RiverFullness> {
  const fullnessByEdge = new Map<string, RiverFullness>();
  for (const river of rivers) {
    const sectorFullnessByEdge = getRiverSectorFullnessByEdge(river);
    const fallbackFullness = getRiverFallbackFullness(river);
    for (let i = 1; i < river.vertexPath.length; i += 1) {
      const riverEdgeKey = edgeKey(river.vertexPath[i - 1], river.vertexPath[i]);
      const fullness = sectorFullnessByEdge.get(riverEdgeKey) ?? fallbackFullness;
      const existingFullness = fullnessByEdge.get(riverEdgeKey);
      if (!existingFullness || fullness > existingFullness) fullnessByEdge.set(riverEdgeKey, fullness);
    }
  }
  return fullnessByEdge;
}

export function getRiverCrossingKey(roadId: number, roadSegmentKey: string, riverId: number): string {
  return `${roadId}:${roadSegmentKey}:${riverId}`;
}

// Пересечения создаются после построения геометрии рек и дорог. Уже существующий
// тип сохраняется, поэтому добавление следующего региона не меняет старые мосты.
export function reconcileRiverCrossings(roads: Road[], rivers: River[], regions: Region[], existing: RiverCrossing[], rng: RandomStreams = fallbackRandomStreams, options: {uniqueKeys?: boolean} = {}): RiverCrossing[] {
  const existingByKey = new Map(existing.map((crossing) => [crossing.key, crossing]));
  const regionById = new Map(regions.map((region) => [region.id, region]));
  const riverFullnessByEdge = getRiverCrossingFullnessByEdge(rivers);
  const riverByEdge = new Map<string, River[]>();
  for (const river of rivers) {
    for (let index = 1; index < river.vertexPath.length; index += 1) {
      const riverEdgeKey = getRiverEdgeKey(river.vertexPath[index - 1], river.vertexPath[index]);
      const edgeRivers = riverByEdge.get(riverEdgeKey) ?? [];
      edgeRivers.push(river);
      riverByEdge.set(riverEdgeKey, edgeRivers);
    }
  }

  const crossings: RiverCrossing[] = [];
  // Accepted saves can repeat a road segment. For manual delta edits, roll
  // only once per new crossing, before any random draws for that key.
  const seen = options.uniqueKeys ? new Set<string>() : undefined;
  for (const road of roads) {
    const region = regionById.get(road.regionId);
    for (const segment of road.segments) {
      const sharedEdge = getSharedHexEdgeVertexKeys(segment.from, segment.to);
      if (!sharedEdge) continue;
      const riverEdgeKey = sharedEdge[0] < sharedEdge[1]
        ? `${sharedEdge[0]}|${sharedEdge[1]}`
        : `${sharedEdge[1]}|${sharedEdge[0]}`;
      const crossedRivers = riverByEdge.get(riverEdgeKey) ?? [];
      const roadSegmentKey = normalizeRoadSegmentKey(segment.from, segment.to);
      for (const river of crossedRivers) {
        const key = getRiverCrossingKey(road.id, roadSegmentKey, river.id);
        if (seen?.has(key)) continue;
        seen?.add(key);
        crossings.push(existingByKey.get(key) ?? {
          key,
          roadId: road.id,
          roadSegmentKey,
          riverId: river.id,
          riverEdgeKey,
          kind: chooseRiverCrossingKind({
            fullness: riverFullnessByEdge.get(riverEdgeKey) ?? getRiverFallbackFullness(river),
            heightLevel: region?.heightLevel ?? 1,
            biomeLandType: region?.biomeLandType ?? 'settled',
            roadKind: segment.kind
          }, rng.geography)
        });
      }
    }
  }
  return crossings;
}

/**
 * Resolve the shared document layers after the generator has accepted the
 * geometry. The two RNG streams are detached from the caller before drawing.
 */
export function prepareGeneratedRegionDocument(
  map: MapSnapshot,
  checkedWaterHexes: Iterable<string>,
  mode: GenerationMode | undefined,
  nextLakeId: number,
  previousToponyms?: ToponymRegistry
): MapSnapshot {
  const generation = cloneGenerationState(map.generation);
  const rng: RandomStreams = {
    geography: () => draw(generation, 'geography'),
    poi: () => draw(generation, 'poi')
  };
  const { regions, rivers, roads, hexTerrainByKey } = map;
  const toponyms = synchronizeToponyms(
    { ...map.toponyms, ...previousToponyms }, getToponymEntities(regions, rivers, hexTerrainByKey), map.toponymSeed
  );
  const waterPoiByKey = assignWaterPoiLayer(map.waterPoiByKey, regions, hexTerrainByKey, checkedWaterHexes, mode, rng);
  const crossings = reconcileRiverCrossings(roads, rivers, regions, map.crossings, rng);
  return {
    ...map, generation, toponyms, waterPoiByKey, crossings,
    nextLakeId: Math.max(nextLakeId, getNextLakeIdFromTerrain(hexTerrainByKey))
  };
}

export function shuffleArray<T>(values: T[], rng: RandomStreams = fallbackRandomStreams): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i, rng);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
