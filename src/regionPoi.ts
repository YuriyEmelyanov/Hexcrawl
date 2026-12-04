import {
  biomeHasForest, edgeKey, getHexCornerPoints, getRiverEdgeKey, randomFrom, randomInt, shuffleArray,
  type HexTerrainData, type PoiKind, type Region, type River, type Road, type SecondaryPoiKind, type SettlementPoiKind
} from './regionDocument.ts';
import { hexKey, type AxialHex } from './regionGrowth.ts';
import { hexTouchesLake } from './regionShoreline.ts';
import { fallbackRandomStreams, poiRandomStreams, type RandomStreams } from './worldRandom.ts';

export function getRiversOnHexEdges(hex: AxialHex, rivers: River[]): River[] {
  const corners = getHexCornerPoints(hex);
  const hexEdges = new Set(corners.map((corner, index) => edgeKey(corner, corners[(index + 1) % corners.length])));
  return rivers
    .filter((river) => {
      for (let i = 1; i < river.vertexPath.length; i += 1) {
        if (hexEdges.has(getRiverEdgeKey(river.vertexPath[i - 1], river.vertexPath[i]))) return true;
      }
      return false;
    })
    .sort((a, b) => a.id - b.id);
}

export function assignPointsOfInterestForRegion(
  regionHexes: AxialHex[],
  centerHex: AxialHex,
  lakesByHex: Map<string, HexTerrainData>, rng: RandomStreams = fallbackRandomStreams
): AxialHex[] {
  const centerKey = hexKey(centerHex);
  const eligibleHexes = regionHexes.filter((hex) => {
    const key = hexKey(hex);
    if (key === centerKey) return false;
    return lakesByHex.get(key)?.terrainOverride !== 'lake';
  });
  const lakeHexCount = regionHexes.length - 1 - eligibleHexes.length;
  const eligibleCount = regionHexes.length - 1 - lakeHexCount;
  if (eligibleCount <= 0) return [];

  const maxPoiCount = Math.floor(eligibleCount / 4);
  const minPoiCount = Math.floor(eligibleCount / 6);
  if (maxPoiCount < minPoiCount) return [];

  const poiCount = randomInt(minPoiCount, maxPoiCount, poiRandomStreams(rng));
  if (poiCount <= 0) return [];

  const shuffledEligibleHexes = shuffleArray(eligibleHexes, poiRandomStreams(rng));
  return shuffledEligibleHexes.slice(0, Math.min(poiCount, shuffledEligibleHexes.length));
}

export function assignPointsOfInterestForTract(regionHexes: AxialHex[], rng: RandomStreams = fallbackRandomStreams): AxialHex[] {
  const eligibleCount = regionHexes.length;
  if (eligibleCount <= 0) return [];

  const maxPoiCount = Math.floor(eligibleCount / 4);
  const minPoiCount = Math.floor(eligibleCount / 6);
  if (maxPoiCount < minPoiCount) return [];

  const poiCount = randomInt(minPoiCount, maxPoiCount, poiRandomStreams(rng));
  if (poiCount <= 0) return [];

  const shuffledEligibleHexes = shuffleArray(regionHexes, poiRandomStreams(rng));
  return shuffledEligibleHexes.slice(0, Math.min(poiCount, shuffledEligibleHexes.length));
}

export function excludeWaterFromGeneratedLandPoi(region: Region, terrain: Map<string, HexTerrainData>): Region {
  return {
    ...region,
    pointsOfInterest: region.pointsOfInterest.filter(hex => !terrain.get(hexKey(hex))?.terrainOverride)
  };
}

function hexTouchesRiverOrLake(hex: AxialHex, rivers: River[], hexTerrainByKey: Map<string, HexTerrainData>): boolean {
  return getRiversOnHexEdges(hex, rivers).length > 0 || hexTouchesLake(hex, hexTerrainByKey);
}

export function hexHasRoadSegment(hex: AxialHex, roads: Road[]): boolean {
  const key = hexKey(hex);
  return roads.some((road) => road.segments.some((segment) => segment.kind === 'road' && (hexKey(segment.from) === key || hexKey(segment.to) === key)));
}

export const SECONDARY_POI_KIND_ORDER: SecondaryPoiKind[] = [
  'dungeon',
  'camp',
  'castle',
  'pasture',
  'cave',
  'graveyard',
  'fort',
  'hut',
  'mine',
  'obelisk',
  'ruins',
  'holy_place',
  'cursed_place',
  'lair',
  'tavern',
  'tower',
  'portal',
  'mill',
  'monastery',
  'farm',
  'statue',
  'stronghold',
  'brewery',
  'distillery',
  'sawmill',
  'stone_quarry',
  'apiary',
  'quarry'
];

function secondaryPoiKindCanAppearInRegion(
  kind: SecondaryPoiKind,
  region: Region,
  poi: AxialHex,
  roads: Road[]
): boolean {
  switch (kind) {
    case 'natural_place':
    case 'structure':
      return true; // Knave markers never enter the ordinary random pool.
    case 'dungeon':
    case 'camp':
    case 'ruins':
    case 'cursed_place':
    case 'lair':
    case 'portal':
      return region.biomeLandType === 'wild';
    case 'castle':
    case 'pasture':
    case 'fort':
    case 'mill':
    case 'farm':
    case 'stronghold':
    case 'brewery':
    case 'distillery':
      return region.biomeLandType === 'settled';
    case 'cave':
    case 'mine':
      return region.heightLevel === 2 || region.heightLevel === 3;
    case 'graveyard':
    case 'hut':
    case 'obelisk':
    case 'holy_place':
    case 'tower':
    case 'monastery':
    case 'statue':
      return true;
    case 'tavern':
      return hexHasRoadSegment(poi, roads);
    case 'sawmill':
      return region.biomeLandType === 'settled' && biomeHasForest(region.biomeId);
    case 'stone_quarry':
      return region.biomeLandType === 'settled' && (region.heightLevel === 2 || region.heightLevel === 3);
    case 'apiary':
      return region.biomeLandType === 'settled' && (region.heightLevel === 1 || region.heightLevel === 2);
    case 'quarry':
      // Карьер трактуем как открытый промышленный карьер: чаще всего он
      // появляется в освоенных равнинных или холмистых регионах, где удобнее
      // вести добычу открытым способом.
      return region.biomeLandType === 'settled' && (region.heightLevel === 1 || region.heightLevel === 2);
  }
}

function assignSecondaryPoiKindsForRegion(region: Region, roads: Road[], assigned: Record<string, PoiKind>, rng: RandomStreams = fallbackRandomStreams): void {
  for (const poi of shuffleArray(region.pointsOfInterest, poiRandomStreams(rng))) {
    const poiKey = hexKey(poi);
    if (assigned[poiKey] !== undefined) continue;

    const candidates = SECONDARY_POI_KIND_ORDER.filter((kind) =>
      !Object.values(assigned).includes(kind)
      && secondaryPoiKindCanAppearInRegion(kind, region, poi, roads)
    );

    if (candidates.length === 0) continue;

    assigned[poiKey] = randomFrom(candidates, poiRandomStreams(rng));
  }
}

export function assignPoiKindsForRegion(options: {
  region: Region;
  roads: Road[];
  rivers: River[];
  hexTerrainByKey: Map<string, HexTerrainData>;
}, rng: RandomStreams = fallbackRandomStreams): Record<string, PoiKind> | undefined {
  const { region, roads, rivers, hexTerrainByKey } = options;
  const assigned: Record<string, PoiKind> = { ...(region.pointOfInterestKinds ?? {}) };

  if (region.biomeLandType === 'wild') {
    // Дикий регион: после определения центральной точки интереса ищем
    // неопределённую точку интереса на дороге рядом с рекой или озером.
    // Если такая точка есть, она становится деревней.
    const wildVillagePoi = region.pointsOfInterest.find((poi) =>
      assigned[hexKey(poi)] === undefined
      && hexHasRoadSegment(poi, roads)
      && hexTouchesRiverOrLake(poi, rivers, hexTerrainByKey)
    );
    if (wildVillagePoi) assigned[hexKey(wildVillagePoi)] = 'village';
    assignSecondaryPoiKindsForRegion(region, roads, assigned, poiRandomStreams(rng));
    return Object.keys(assigned).length > 0 ? assigned : undefined;
  }

  if (region.biomeLandType !== 'settled') return Object.keys(assigned).length > 0 ? assigned : undefined;

  const unassignedPoi = () => region.pointsOfInterest.filter((poi) => assigned[hexKey(poi)] === undefined);
  const assignFirstMatching = (kind: SettlementPoiKind, predicate: (poi: AxialHex) => boolean): boolean => {
    const candidates = unassignedPoi().filter(predicate);
    if (candidates.length === 0) return false;
    assigned[hexKey(candidates[0])] = kind;
    return true;
  };
  const hasRoadAndWater = (poi: AxialHex) => hexHasRoadSegment(poi, roads) && hexTouchesRiverOrLake(poi, rivers, hexTerrainByKey);
  const hasWater = (poi: AxialHex) => hexTouchesRiverOrLake(poi, rivers, hexTerrainByKey);

  if (region.sizeCategory === 'small_region') {
    // Освоенный малый регион: деревня появляется в неопределённой точке интереса
    // на дорожном гексе у воды; если такой нет — в любой неопределённой точке
    // интереса рядом с рекой или озером.
    if (!assignFirstMatching('village', hasRoadAndWater)) {
      assignFirstMatching('village', hasWater);
    }
  } else if (region.sizeCategory === 'region') {
    assignFirstMatching('village', hasRoadAndWater);
    assignFirstMatching('village', hasWater);
  } else if (region.sizeCategory === 'land' || region.sizeCategory === 'large_region') {
    assignFirstMatching('town', hasRoadAndWater);
    assignFirstMatching('village', hasRoadAndWater);
    assignFirstMatching('village', hasWater);

    if (region.sizeCategory === 'land') {
      const villageCount = Object.values(assigned).filter((kind) => kind === 'village').length;
      if (villageCount === 1) {
        assignFirstMatching('village', hasWater);
      }
    }
  } else if (region.sizeCategory === 'vast_land') {
    assignFirstMatching('city', hasRoadAndWater);
    assignFirstMatching('town', hasRoadAndWater);
    assignFirstMatching('village', hasWater);
    assignFirstMatching('village', hasWater);
  }

  assignSecondaryPoiKindsForRegion(region, roads, assigned, poiRandomStreams(rng));

  return Object.keys(assigned).length > 0 ? assigned : undefined;
}
