import { getCandidateHexes, getHexNeighbors, getSeaHexKeys, growConnectedRegion, hexKey, parseHexKey, type AxialHex } from './regionGrowth.ts';
import { randomFrom, type HexTerrainData, type Region } from './regionDocument.ts';
import { fallbackRandomStreams, type RandomStreams } from './worldRandom.ts';

type RegionGrowthOptions = {
  coastalPreference?: 'coast' | 'mainland';
  forbiddenHexes?: ReadonlySet<string>;
  kingdomArea?: ReadonlySet<string>;
  fixedCenter?: AxialHex;
};

export function getSeaHexKeysWithout(
  hexTerrainByKey: Map<string, HexTerrainData>,
  landHexes: AxialHex[] = []
): Set<string> {
  const seaKeys = getSeaHexKeys(hexTerrainByKey);
  for (const hex of landHexes) seaKeys.delete(hexKey(hex));
  return seaKeys;
}

function getSeaAdjacentHexKeys(seaKeys: Set<string>): Set<string> {
  const result = new Set<string>();
  for (const seaKey of seaKeys) {
    for (const neighbor of getHexNeighbors(parseHexKey(seaKey))) result.add(hexKey(neighbor));
  }
  return result;
}

export function getRegionSizeCategory(size: number): Pick<Region, 'sizeCategory' | 'sizeLabel'> {
  if (size >= 1 && size <= 5) return { sizeCategory: 'tract', sizeLabel: 'Урочище' };
  if (size >= 6 && size <= 10) return { sizeCategory: 'locality', sizeLabel: 'Местность' };
  if (size >= 11 && size <= 20) return { sizeCategory: 'small_region', sizeLabel: 'Малый регион' };
  if (size >= 21 && size <= 30) return { sizeCategory: 'region', sizeLabel: 'Регион' };
  if (size >= 31 && size <= 40) return { sizeCategory: 'large_region', sizeLabel: 'Большой регион' };
  if (size >= 41 && size <= 50) return { sizeCategory: 'land', sizeLabel: 'Край' };
  return { sizeCategory: 'vast_land', sizeLabel: 'Обширный край' };
}

export function regionCenterCandidates(regionHexes: AxialHex[]): AxialHex[] {
  const regionKeys = new Set(regionHexes.map(hexKey));
  const byNeighborCount = regionHexes.map((hex) => ({
    hex,
    sameRegionNeighborCount: getHexNeighbors(hex).filter((neighbor) => regionKeys.has(hexKey(neighbor))).length
  }));

  const maxNeighborCount = Math.max(...byNeighborCount.map(({ sameRegionNeighborCount }) => sameRegionNeighborCount));
  const bestCenterCandidates = byNeighborCount
    .filter(({ sameRegionNeighborCount }) => sameRegionNeighborCount === maxNeighborCount)
    .map(({ hex }) => hex);

  return bestCenterCandidates;
}

export function chooseRegionCenter(regionHexes: AxialHex[], rng: RandomStreams = fallbackRandomStreams): AxialHex {
  if (regionHexes.length === 1) return regionHexes[0];
  return randomFrom(regionCenterCandidates(regionHexes), rng);
}

export function beginRegularRegionGrowth(
  anchorHex: AxialHex,
  landHexes: AxialHex[],
  terrain: Map<string, HexTerrainData>,
  options: RegionGrowthOptions,
  rng: RandomStreams
) {
  const autoCoastRoll = rng.geography();
  const seaKeys = getSeaHexKeysWithout(terrain, [anchorHex]);
  const occupied = new Set(landHexes.map(hexKey));
  for (const key of seaKeys) occupied.add(key);
  for (const key of options.forbiddenHexes ?? []) occupied.add(key);
  occupied.delete(hexKey(anchorHex));

  // A sea-marked anchor is treated as land for the entire growth attempt.
  const mainlandZeroWeightHexes = options.coastalPreference === 'mainland' ? getSeaAdjacentHexKeys(seaKeys) : new Set<string>();
  const coastalNeutralNeighborWeightHexes = options.coastalPreference === 'coast' ? seaKeys : new Set<string>();
  return { anchorHex, landHexes, terrain, options, autoCoastRoll, occupied, mainlandZeroWeightHexes, coastalNeutralNeighborWeightHexes };
}

export function prepareRegularRegionGeometry(
  growth: ReturnType<typeof beginRegularRegionGrowth>,
  targetSize: number,
  rng: RandomStreams,
  grow: typeof growConnectedRegion = growConnectedRegion
) {
  const { anchorHex, landHexes, terrain, options, occupied, mainlandZeroWeightHexes, coastalNeutralNeighborWeightHexes } = growth;
  const regionHexes = grow(anchorHex, targetSize, occupied, mainlandZeroWeightHexes, coastalNeutralNeighborWeightHexes, rng);
  const finalSize = regionHexes.length;
  if (finalSize < 6) return { kind: 'too_small' as const, regionHexes, finalSize };

  const { sizeCategory, sizeLabel } = getRegionSizeCategory(finalSize);
  const centerCandidates = options.kingdomArea
    ? regionHexes.filter(hex => options.kingdomArea!.has(hexKey(hex)))
    : regionHexes;
  const centerHex = options.fixedCenter ?? chooseRegionCenter(centerCandidates.length ? centerCandidates : regionHexes, rng);
  const regionKeySet = new Set(regionHexes.map(hexKey));
  const existingSeaForRivers = getSeaHexKeysWithout(terrain, regionHexes);
  const nextCandidateHexesPreview = getCandidateHexes([...landHexes, ...regionHexes], existingSeaForRivers);
  return { kind: 'ready' as const, regionHexes, finalSize, centerHex, sizeCategory, sizeLabel, regionKeySet, existingSeaForRivers, nextCandidateHexesPreview };
}
