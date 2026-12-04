import { manualBiome, type ManualBiomeId } from './rendering/manualBiomes.ts';
import { fallbackRandomStreams, type RandomStreams } from './worldRandom.ts';
import type { RegionHeightLevel, RiverHeightConstraint } from './biomeHeight.ts';

export type BiomeLandType = 'settled' | 'wild';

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

export type ChooseBiomeResult = {
  biomeId: BiomeId | null;
  reason?: 'river_height_constraint_failed';
};

export type Biome = {
  id: BiomeId;
  label: string;
  color: string;
  primaryEmoji: string;
  secondaryEmojis: string[];
  wildWeight: number;
  settledWeight: number;
  heightLevel: RegionHeightLevel;
};

export const AUTOMATIC_BIOMES: Record<AutomaticBiomeId, Biome> = {
  plain_deciduous_forest: { id: 'plain_deciduous_forest', label: 'Равнинный лиственный лес', color: '#7AAD43', primaryEmoji: '🌳', secondaryEmojis: [], wildWeight: 20, settledWeight: 11, heightLevel: 1 },
  plain_mixed_forest: { id: 'plain_mixed_forest', label: 'Равнинный смешанный лес', color: '#4F8A3B', primaryEmoji: '🌳', secondaryEmojis: ['🌲'], wildWeight: 12, settledWeight: 5, heightLevel: 1 },
  plain_coniferous_forest: { id: 'plain_coniferous_forest', label: 'Равнинный хвойный лес', color: '#2F7621', primaryEmoji: '🌲', secondaryEmojis: [], wildWeight: 6, settledWeight: 1, heightLevel: 1 },
  deciduous_forested_hills: { id: 'deciduous_forested_hills', label: 'Лиственные лесистые холмы', color: '#8EBD52', primaryEmoji: '〰️', secondaryEmojis: ['🌳'], wildWeight: 7, settledWeight: 10, heightLevel: 2 },
  mixed_forested_hills: { id: 'mixed_forested_hills', label: 'Смешанные лесистые холмы', color: '#74A33A', primaryEmoji: '〰️', secondaryEmojis: ['🌳', '🌲'], wildWeight: 5, settledWeight: 2, heightLevel: 2 },
  coniferous_forested_hills: { id: 'coniferous_forested_hills', label: 'Хвойные лесистые холмы', color: '#488A21', primaryEmoji: '〰️', secondaryEmojis: ['🌲'], wildWeight: 4, settledWeight: 1, heightLevel: 2 },
  open_hills: { id: 'open_hills', label: 'Открытые холмы', color: '#C3D263', primaryEmoji: '〰️', secondaryEmojis: [], wildWeight: 6, settledWeight: 9, heightLevel: 2 },
  coniferous_mountain_forest: { id: 'coniferous_mountain_forest', label: 'Хвойный горный лес', color: '#667621', primaryEmoji: '⛰', secondaryEmojis: ['🌲'], wildWeight: 4, settledWeight: 0, heightLevel: 3 },
  mixed_mountain_forest: { id: 'mixed_mountain_forest', label: 'Смешанный горный лес', color: '#74852B', primaryEmoji: '⛰', secondaryEmojis: ['🌳', '🌲'], wildWeight: 3, settledWeight: 0, heightLevel: 3 },
  deciduous_mountain_forest: { id: 'deciduous_mountain_forest', label: 'Лиственный горный лес', color: '#879233', primaryEmoji: '⛰', secondaryEmojis: ['🌳'], wildWeight: 1, settledWeight: 0, heightLevel: 3 },
  mountains: { id: 'mountains', label: 'Горы', color: '#B28000', primaryEmoji: '⛰', secondaryEmojis: [], wildWeight: 2, settledWeight: 0, heightLevel: 3 },
  open_plains: { id: 'open_plains', label: 'Открытые равнины', color: '#C8EE8C', primaryEmoji: '🌱', secondaryEmojis: [], wildWeight: 14, settledWeight: 32, heightLevel: 1 },
  swamp_forest: { id: 'swamp_forest', label: 'Заболоченный лес', color: '#ADDEA5', primaryEmoji: '💧', secondaryEmojis: ['🌳'], wildWeight: 3, settledWeight: 0, heightLevel: 1 },
  swamp: { id: 'swamp', label: 'Болото', color: '#84CE94', primaryEmoji: '💧', secondaryEmojis: ['🌱'], wildWeight: 4, settledWeight: 0, heightLevel: 1 },
  hilly_woodland: { id: 'hilly_woodland', label: 'Холмистое редколесье', color: '#D7F796', primaryEmoji: '〰️', secondaryEmojis: ['🌱', '🌳'], wildWeight: 2, settledWeight: 2, heightLevel: 2 },
  mountain_woodland: { id: 'mountain_woodland', label: 'Горное редколесье', color: '#577621', primaryEmoji: '⛰', secondaryEmojis: ['🌱', '🌲'], wildWeight: 1, settledWeight: 0, heightLevel: 3 },
  deciduous_woodland: { id: 'deciduous_woodland', label: 'Лиственное редколесье', color: '#879253', primaryEmoji: '🌱', secondaryEmojis: ['🌳'], wildWeight: 3, settledWeight: 19, heightLevel: 1 },
  mixed_woodland: { id: 'mixed_woodland', label: 'Смешанное редколесье', color: '#4F9E45', primaryEmoji: '🌱', secondaryEmojis: ['🌳', '🌲'], wildWeight: 1, settledWeight: 7, heightLevel: 1 },
  coniferous_woodland: { id: 'coniferous_woodland', label: 'Хвойное редколесье', color: '#488A40', primaryEmoji: '🌱', secondaryEmojis: ['🌲'], wildWeight: 1, settledWeight: 1, heightLevel: 1 },
  semi_desert: { id: 'semi_desert', label: 'Полупустыня', color: '#E7F79C', primaryEmoji: '🪨', secondaryEmojis: ['🌱'], wildWeight: 1, settledWeight: 0, heightLevel: 1 },
  dead_forest: { id: 'dead_forest', label: 'Мёртвый лес', color: '#8D8D8D', primaryEmoji: '🪾', secondaryEmojis: [], wildWeight: 1, settledWeight: 0, heightLevel: 1 },
  dead_woodland: { id: 'dead_woodland', label: 'Мёртвое редколесье', color: '#999999', primaryEmoji: '🌾', secondaryEmojis: ['🪾'], wildWeight: 1, settledWeight: 0, heightLevel: 1 },
  dead_forested_hills: { id: 'dead_forested_hills', label: 'Мёртвый лес на холмах', color: '#919191', primaryEmoji: '〰️', secondaryEmojis: ['🪾'], wildWeight: 1, settledWeight: 0, heightLevel: 2 },
  dead_mountain_forest: { id: 'dead_mountain_forest', label: 'Мёртвый горный лес', color: '#828282', primaryEmoji: '⛰', secondaryEmojis: ['🪾'], wildWeight: 1, settledWeight: 0, heightLevel: 3 }
};

export const FALLBACK_BIOME_ID: BiomeId = 'plain_deciduous_forest';
const FALLBACK_SETTLED_BIOME_ID: BiomeId = 'open_plains';
const FALLBACK_WILD_BIOME_ID: BiomeId = 'plain_deciduous_forest';

type BiomeCompatibilityMatrix = Partial<Record<BiomeId, Partial<Record<BiomeId, boolean>>>>;

export const BIOME_COMPATIBILITY_MATRIX: BiomeCompatibilityMatrix = {
  plain_deciduous_forest: { plain_deciduous_forest: true, plain_mixed_forest: true, deciduous_forested_hills: true, swamp_forest: true, hilly_woodland: true, deciduous_woodland: true, mixed_woodland: true },
  plain_mixed_forest: { plain_deciduous_forest: true, plain_mixed_forest: true, plain_coniferous_forest: true, deciduous_forested_hills: true, mixed_forested_hills: true, coniferous_forested_hills: true, swamp_forest: true, hilly_woodland: true, deciduous_woodland: true, mixed_woodland: true, coniferous_woodland: true },
  plain_coniferous_forest: { plain_mixed_forest: true, plain_coniferous_forest: true, mixed_forested_hills: true, coniferous_forested_hills: true, mixed_woodland: true, coniferous_woodland: true },
  deciduous_forested_hills: { plain_deciduous_forest: true, plain_mixed_forest: true, deciduous_forested_hills: true, mixed_forested_hills: true, mixed_mountain_forest: true, deciduous_mountain_forest: true, hilly_woodland: true, deciduous_woodland: true, mixed_woodland: true },
  mixed_forested_hills: { plain_deciduous_forest: true, plain_mixed_forest: true, plain_coniferous_forest: true, deciduous_forested_hills: true, mixed_forested_hills: true, coniferous_forested_hills: true, coniferous_mountain_forest: true, mixed_mountain_forest: true, deciduous_mountain_forest: true, hilly_woodland: true, deciduous_woodland: true, mixed_woodland: true, coniferous_woodland: true },
  coniferous_forested_hills: { plain_mixed_forest: true, plain_coniferous_forest: true, mixed_forested_hills: true, coniferous_forested_hills: true, coniferous_mountain_forest: true, mixed_mountain_forest: true, mountain_woodland: true, mixed_woodland: true, coniferous_woodland: true },
  open_hills: { open_hills: true, mountains: true, open_plains: true, hilly_woodland: true, mountain_woodland: true, deciduous_woodland: true, mixed_woodland: true, coniferous_woodland: true, semi_desert: true },
  coniferous_mountain_forest: { mixed_forested_hills: true, coniferous_forested_hills: true, coniferous_mountain_forest: true, mixed_mountain_forest: true, mountain_woodland: true },
  mixed_mountain_forest: { deciduous_forested_hills: true, mixed_forested_hills: true, coniferous_forested_hills: true, coniferous_mountain_forest: true, mixed_mountain_forest: true, deciduous_mountain_forest: true, hilly_woodland: true, mountain_woodland: true },
  deciduous_mountain_forest: { deciduous_forested_hills: true, mixed_forested_hills: true, mixed_mountain_forest: true, deciduous_mountain_forest: true, hilly_woodland: true, mountain_woodland: true },
  mountains: { open_hills: true, mountains: true, hilly_woodland: true, mountain_woodland: true },
  open_plains: { open_hills: true, open_plains: true, swamp: true, hilly_woodland: true, deciduous_woodland: true, mixed_woodland: true, coniferous_woodland: true, semi_desert: true },
  swamp_forest: { plain_deciduous_forest: true, plain_mixed_forest: true, swamp_forest: true, swamp: true, deciduous_woodland: true, mixed_woodland: true },
  swamp: { open_plains: true, swamp_forest: true, swamp: true, deciduous_woodland: true, mixed_woodland: true, coniferous_woodland: true },
  hilly_woodland: { plain_deciduous_forest: true, plain_mixed_forest: true, deciduous_forested_hills: true, mixed_forested_hills: true, open_hills: true, mixed_mountain_forest: true, deciduous_mountain_forest: true, mountains: true, open_plains: true, hilly_woodland: true, deciduous_woodland: true, mixed_woodland: true, semi_desert: true },
  mountain_woodland: { coniferous_forested_hills: true, open_hills: true, coniferous_mountain_forest: true, mixed_mountain_forest: true, deciduous_mountain_forest: true, mountains: true, mountain_woodland: true },
  deciduous_woodland: { plain_deciduous_forest: true, plain_mixed_forest: true, deciduous_forested_hills: true, mixed_forested_hills: true, open_hills: true, open_plains: true, swamp_forest: true, swamp: true, hilly_woodland: true, deciduous_woodland: true, mixed_woodland: true, semi_desert: true },
  mixed_woodland: { plain_deciduous_forest: true, plain_mixed_forest: true, plain_coniferous_forest: true, deciduous_forested_hills: true, mixed_forested_hills: true, coniferous_forested_hills: true, open_hills: true, open_plains: true, swamp_forest: true, swamp: true, hilly_woodland: true, deciduous_woodland: true, mixed_woodland: true, coniferous_woodland: true, semi_desert: true },
  coniferous_woodland: { plain_mixed_forest: true, plain_coniferous_forest: true, mixed_forested_hills: true, coniferous_forested_hills: true, open_hills: true, open_plains: true, swamp: true, mixed_woodland: true, coniferous_woodland: true, semi_desert: true },
  semi_desert: { open_hills: true, open_plains: true, hilly_woodland: true, deciduous_woodland: true, mixed_woodland: true, coniferous_woodland: true, semi_desert: true }
};

// Every pair involving a dead-forest biome is valid except the pairs selected
// below. The numbered lists correspond to the biome list agreed with the owner.
const DEAD_FOREST_INCOMPATIBLE_NEIGHBORS: Partial<Record<BiomeId, ReadonlySet<BiomeId>>> = {
  dead_forest: new Set<BiomeId>(['open_plains', 'swamp', 'semi_desert', 'open_hills', 'coniferous_mountain_forest', 'mixed_mountain_forest', 'deciduous_mountain_forest', 'mountains', 'mountain_woodland', 'dead_mountain_forest']),
  dead_woodland: new Set<BiomeId>(['coniferous_mountain_forest', 'mixed_mountain_forest', 'deciduous_mountain_forest', 'mountains', 'mountain_woodland', 'dead_mountain_forest']),
  dead_forested_hills: new Set<BiomeId>(['open_plains', 'swamp', 'semi_desert']),
  dead_mountain_forest: new Set<BiomeId>(['plain_deciduous_forest', 'plain_mixed_forest', 'plain_coniferous_forest', 'open_plains', 'swamp_forest', 'swamp', 'deciduous_woodland', 'mixed_woodland', 'coniferous_woodland', 'semi_desert', 'dead_forest', 'dead_woodland'])
};

export function isBiomesCompatible(biomeA: BiomeId, biomeB: BiomeId, compatibilityMatrix: BiomeCompatibilityMatrix): boolean {
  biomeA = manualBiome(biomeA)?.neighborProfile ?? biomeA;
  biomeB = manualBiome(biomeB)?.neighborProfile ?? biomeB;
  if (DEAD_FOREST_INCOMPATIBLE_NEIGHBORS[biomeA]?.has(biomeB)
    || DEAD_FOREST_INCOMPATIBLE_NEIGHBORS[biomeB]?.has(biomeA)) return false;
  if (biomeA in DEAD_FOREST_INCOMPATIBLE_NEIGHBORS
    || biomeB in DEAD_FOREST_INCOMPATIBLE_NEIGHBORS) return true;
  const direct = compatibilityMatrix[biomeA]?.[biomeB];
  if (typeof direct === 'boolean') return direct;
  const reverse = compatibilityMatrix[biomeB]?.[biomeA];
  if (typeof reverse === 'boolean') return reverse;
  return false;
}


function chooseWeightedRandom(weights: Record<BiomeId, number>, rng: RandomStreams = fallbackRandomStreams): BiomeId {
  const total = Object.values(weights).reduce((acc, value) => acc + value, 0);
  if (total <= 0) return FALLBACK_BIOME_ID;
  let roll = rng.geography() * total;
  for (const biomeId of Object.keys(weights) as BiomeId[]) {
    roll -= weights[biomeId];
    if (roll <= 0) return biomeId;
  }
  const biomeIds = Object.keys(weights) as BiomeId[];
  return biomeIds[biomeIds.length - 1] ?? FALLBACK_BIOME_ID;
}

export function isBiomeAllowedByRiverHeightConstraint(
  biomeId: BiomeId,
  constraint: RiverHeightConstraint
): boolean {
  const height = (AUTOMATIC_BIOMES as Partial<Record<BiomeId, Biome>>)[biomeId]?.heightLevel
    ?? manualBiome(biomeId)?.height ?? 1;

  if (constraint.minHeight !== undefined && height < constraint.minHeight) return false;
  if (constraint.maxHeight !== undefined && height > constraint.maxHeight) return false;

  return true;
}

export function chooseBiomeId(
  landType: BiomeLandType,
  adjacentBiomeIds: BiomeId[],
  regionId?: number,
  riverHeightConstraint?: RiverHeightConstraint, rng: RandomStreams = fallbackRandomStreams,
  detail?: (message: string, details: object) => void
): ChooseBiomeResult {
  const baseWeights = {} as Record<BiomeId, number>;
  for (const biome of Object.values(AUTOMATIC_BIOMES)) {
    baseWeights[biome.id] = landType === 'settled' ? biome.settledWeight : biome.wildWeight;
  }

  const uniqueAdjacentBiomeIds = new Set(adjacentBiomeIds);
  const strictWeights = { ...baseWeights };

  for (const candidateBiomeId of Object.keys(strictWeights) as BiomeId[]) {
    if (
      riverHeightConstraint &&
      !isBiomeAllowedByRiverHeightConstraint(candidateBiomeId, riverHeightConstraint)
    ) {
      strictWeights[candidateBiomeId] = 0;
      continue;
    }

    if (uniqueAdjacentBiomeIds.has(candidateBiomeId)) {
      strictWeights[candidateBiomeId] = 0;
      continue;
    }

    const isIncompatibleWithAdjacent = adjacentBiomeIds.some(
      (adjacentBiomeId) => !isBiomesCompatible(candidateBiomeId, adjacentBiomeId, BIOME_COMPATIBILITY_MATRIX)
    );

    if (isIncompatibleWithAdjacent) strictWeights[candidateBiomeId] = 0;
  }

  const strictWeightSum = Object.values(strictWeights).reduce((acc, value) => acc + value, 0);
  if (strictWeightSum > 0) return { biomeId: chooseWeightedRandom(strictWeights, rng) };

  if (adjacentBiomeIds.length > 0) {
    const relaxedWeights = { ...baseWeights };
    for (const adjacentBiomeId of uniqueAdjacentBiomeIds) {
      if (!manualBiome(adjacentBiomeId)) relaxedWeights[adjacentBiomeId] = 0;
    }
    for (const candidateBiomeId of Object.keys(relaxedWeights) as BiomeId[]) {
      if (
        riverHeightConstraint &&
        !isBiomeAllowedByRiverHeightConstraint(candidateBiomeId, riverHeightConstraint)
      ) {
        relaxedWeights[candidateBiomeId] = 0;
      }
    }
    const relaxedWeightSum = Object.values(relaxedWeights).reduce((acc, value) => acc + value, 0);

    detail?.('Biome strict filter had no available weights; restored incompatible biome weights', {
      regionId,
      biomeLandType: landType,
      adjacentBiomeIds
    });

    if (relaxedWeightSum > 0) return { biomeId: chooseWeightedRandom(relaxedWeights, rng) };
  }

  const fallbackBiomeId = landType === 'settled'
    ? FALLBACK_SETTLED_BIOME_ID
    : FALLBACK_WILD_BIOME_ID;

  if (
    riverHeightConstraint &&
    !isBiomeAllowedByRiverHeightConstraint(fallbackBiomeId, riverHeightConstraint)
  ) {
    return { biomeId: null, reason: 'river_height_constraint_failed' };
  }

  return { biomeId: fallbackBiomeId };
}

export function chooseBiomeIdAtHeightLevel(
  landType: BiomeLandType,
  adjacentBiomeIds: BiomeId[],
  regionId: number | undefined,
  requiredHeightLevel: RegionHeightLevel,
  riverHeightConstraint?: RiverHeightConstraint, rng: RandomStreams = fallbackRandomStreams,
  detail?: (message: string, details: object) => void
): ChooseBiomeResult {
  const constrainedWeights = {} as Record<BiomeId, number>;
  const uniqueAdjacentBiomeIds = new Set(adjacentBiomeIds);

  for (const biome of Object.values(AUTOMATIC_BIOMES)) {
    const baseWeight = landType === 'settled' ? biome.settledWeight : biome.wildWeight;
    const incompatibleWithHeight = biome.heightLevel !== requiredHeightLevel;
    const incompatibleWithRiver = riverHeightConstraint
      ? !isBiomeAllowedByRiverHeightConstraint(biome.id, riverHeightConstraint)
      : false;
    const duplicateAdjacentBiome = uniqueAdjacentBiomeIds.has(biome.id);
    const incompatibleWithAdjacent = adjacentBiomeIds.some(
      (adjacentBiomeId) => !isBiomesCompatible(biome.id, adjacentBiomeId, BIOME_COMPATIBILITY_MATRIX)
    );

    constrainedWeights[biome.id] = incompatibleWithHeight || incompatibleWithRiver || duplicateAdjacentBiome || incompatibleWithAdjacent
      ? 0
      : baseWeight;
  }

  if (Object.values(constrainedWeights).some((weight) => weight > 0)) {
    return { biomeId: chooseWeightedRandom(constrainedWeights, rng) };
  }

  const relaxedWeights = {} as Record<BiomeId, number>;
  for (const biome of Object.values(AUTOMATIC_BIOMES)) {
    const baseWeight = landType === 'settled' ? biome.settledWeight : biome.wildWeight;
    const incompatibleWithRiver = riverHeightConstraint
      ? !isBiomeAllowedByRiverHeightConstraint(biome.id, riverHeightConstraint)
      : false;
    relaxedWeights[biome.id] = biome.heightLevel !== requiredHeightLevel || incompatibleWithRiver ? 0 : baseWeight;
  }

  if (Object.values(relaxedWeights).some((weight) => weight > 0)) {
    detail?.('Biome height filter restored adjacent/incompatible biome weights', {
      regionId,
      biomeLandType: landType,
      adjacentBiomeIds,
      requiredHeightLevel
    });
    return { biomeId: chooseWeightedRandom(relaxedWeights, rng) };
  }

  // A zero weight stays zero even when a river requires an exact height.
  // The caller can retry without the preferred height or create a tract.
  return { biomeId: null, reason: 'river_height_constraint_failed' };
}

type RegionBiomeRequest = {
  isFirstRegion: boolean;
  forcedBiome?: BiomeId;
  landType: BiomeLandType;
  adjacentBiomeIds: BiomeId[];
  regionId: number;
  constraint: RiverHeightConstraint;
};

export function chooseBiomeForRegion(
  request: RegionBiomeRequest,
  rng: RandomStreams,
  detail?: (message: string, details: object) => void
): ChooseBiomeResult {
  const { isFirstRegion, forcedBiome, landType, adjacentBiomeIds, regionId, constraint } = request;
  if (isFirstRegion && !forcedBiome) {
    return chooseBiomeIdAtHeightLevel(landType, adjacentBiomeIds, regionId, 1, constraint, rng, detail);
  }
  if (forcedBiome) {
    return isBiomeAllowedByRiverHeightConstraint(forcedBiome, constraint)
      ? { biomeId: forcedBiome }
      : { biomeId: null, reason: 'river_height_constraint_failed' };
  }
  if (constraint.preferredHeight !== undefined) {
    const preferred = chooseBiomeIdAtHeightLevel(
      landType, adjacentBiomeIds, regionId, constraint.preferredHeight, constraint, rng, detail
    );
    if (preferred.biomeId) return preferred;
  }
  return chooseBiomeId(landType, adjacentBiomeIds, regionId, constraint, rng, detail);
}
