import type { createClassicRegionRules } from './classicRegionRules.ts';
import type { createGenerationLogger } from './generationDiagnostics.ts';
import { MAX_REGION_ATTEMPTS } from './generationDiagnostics.ts';
import { assignPointsOfInterestForTract, excludeWaterFromGeneratedLandPoi, assignPoiKindsForRegion } from './regionPoi.ts';
import { completeRegionRoadConnections, getRoadEndpointHexKeysImpl, getSettledMainRoadLimit, isLakeHex } from './regionRoadConnections.ts';
import { prepareTractRegionWater, mergeAdjacentLakeIds, prepareRegularRegionWater, prepareRegularRegionWaterTerrain } from './regionWater.ts';
import { getSeaVertexKeysFromSeaKeys, getRiverSeaHeightViolation, hexTouchesLake, resolveRegionShoreline } from './regionShoreline.ts';
import { beginRegularRegionGrowth, getSeaHexKeysWithout, prepareRegularRegionGeometry } from './regionFootprint.ts';
import { prepareRegionProposal, runRegionTrials, type RegionAttemptContext, type RegionProposal, type RegionTrialProgress } from './regionTrials.ts';
import { getHexCornerPoints, randomFrom, type BiomeId, type BiomeLandType, type HexTerrainData, type MapSnapshot, type Region, type River } from './regionDocument.ts';
import { classicRegionAnchorRejection, getHexNeighbors, getSeaHexKeys, hexKey, parseHexKey, type AxialHex } from './regionGrowth.ts';
import { hasCentralPoi } from './manualPois.ts';
import { nextRegionId } from './regionSplit.ts';
import { reserveGeneratedRiverIds } from './manualRivers.ts';
import { assignWoodlandStyle } from './modes/woodlandStyle.ts';
import { modeRegionSize, rollRegionSizeInCategory } from './modes/regionSize.ts';
import { assertGeneratedIds, SaveValidationError } from './saveValidation.ts';
import { initialMythicPoints } from './modes/pointsOfInterest.ts';
import { pairKey } from './modes/obstacles.ts';
import { validateRiverNetwork } from './riverModel/core.ts';
import { cloneGenerationState, streamsFor, type GenerationState, type RandomStreams } from './worldRandom.ts';
import type { GenerationMode } from './modes/kingdoms.ts';
import type { ToponymRegistry } from './toponyms.ts';

export type CoastalPreference = 'coast' | 'mainland';

// Параметры ручного управления генерацией региона. Любое поле, оставленное
// пустым (undefined), означает "как раньше" — то есть случайный выбор.
export type GenerationOptions = {
  mode?: GenerationMode;
  regionId?: number;
  kingdomId?: number;
  kingdomArea?: Set<string>;
  fixedCenter?: AxialHex;
  forbiddenHexes?: Set<string>;
  targetSize?: number;
  sizeCategory?: Exclude<Region['sizeCategory'], 'tract'>;
  landType?: BiomeLandType;
  biomeId?: BiomeId;
  coastalPreference?: CoastalPreference;
  previousToponyms?: ToponymRegistry;
};

export type RegionConstructionProposal<Prepared> = RegionProposal & { prepared?: Prepared };
type ClassicRules = ReturnType<typeof createClassicRegionRules>;
// The construction command passes full region documents. Both rule factories
// can serve these calls, including the editor's narrower legacy signatures.
export type RegionAttemptRules = Omit<ClassicRules,
  'getLakesForRegions' | 'getNewRiverLakeReentryViolation' | 'generateRiverForRegion'> & {
  getLakesForRegions(regions: Region[], terrain: Map<string, HexTerrainData>): ReturnType<ClassicRules['getLakesForRegions']>;
  getNewRiverLakeReentryViolation(
    rivers: River[], regions: Region[], terrain: Map<string, HexTerrainData>,
    previous: River[], previousRegions: Region[], previousTerrain: Map<string, HexTerrainData>
  ): ReturnType<ClassicRules['getNewRiverLakeReentryViolation']>;
  generateRiverForRegion(
    region: Region, regions: Region[], rivers: River[], candidates: AxialHex[],
    terrain: Map<string, HexTerrainData>, rng: RandomStreams
  ): ReturnType<ClassicRules['generateRiverForRegion']>;
};
type ChooseBiomeResult = ReturnType<RegionAttemptRules['chooseBiomeId']>;
type RiverHeightConstraint = ReturnType<RegionAttemptRules['getRiverHeightConstraintForCandidateRegion']>;

export type RegionConstructionLog = Pick<ReturnType<typeof createGenerationLogger>, 'detail' | 'warning'>;
type RegionCommandInput = {
  accepted: MapSnapshot;
  anchorHex: AxialHex;
  options?: GenerationOptions;
  checkpointGeneration?: GenerationState;
  startingGeneration?: GenerationState;
};

type ProposalValidation<Prepared> = (proposal: RegionProposal, region: Region) =>
  { success: true; prepared: Prepared } | { success: false; reason: string } | undefined;

type LakeShoreMap = Pick<MapSnapshot, 'regions' | 'hexTerrainByKey' | 'roads' | 'crossings' | 'obstacles' | 'rivers' | 'riverFeatures' | 'nextRiverId'>;
type LakeShoreRules = {
  stopAtLakes: (rivers: River[], previous: River[], regions: Region[], terrain: Map<string, HexTerrainData>) => River[];
  connectBank: (map: LakeShoreMap, bank: Region) => Pick<MapSnapshot, 'rivers' | 'nextRiverId'>;
};

export function createRegionCommand<Prepared = never>(
  rules: RegionAttemptRules,
  generationProgress: RegionTrialProgress,
  generationLog: RegionConstructionLog,
  validateRegularProposal?: ProposalValidation<Prepared>,
  lakeShore?: LakeShoreRules
) {
  const {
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
  } = rules;

  const rejectAttempt = (reason: string) => {
    generationProgress.lastRejection = reason;
    generationProgress.rejectionCounts[reason] = (generationProgress.rejectionCounts[reason] ?? 0) + 1;
    generationLog.detail('[generation:attempt-rejected]', { attempt: generationProgress.attempt, reason });
  };

  const recoveryClosedEnds = (anchor: AxialHex) => generationProgress.seaRecoveryAttempt
    ? new Set(getHexCornerPoints(anchor).map(v => v.key)) : new Set<string>();

  const prepareFallbackTract = (context: RegionAttemptContext, workGeneration: GenerationState, anchorHex: AxialHex, forceCoastalSea = false, options: GenerationOptions = {}, reason = 'direct_fallback', tractAttempt = 1, hexTerrainByKey = context.accepted.hexTerrainByKey, candidateHexes = context.accepted.candidateHexes): RegionProposal | undefined => {
    const { accepted, checkpointGeneration, allRegionHexes } = context;
    const { regions, roads, rivers, nextLakeId, nextRoadId, nextRiverId, biomeOverrideByHexKey } = accepted;
    const obstacles = accepted.obstacles ?? [];
    const rng = streamsFor(workGeneration);
    generationProgress.tractAttempt = tractAttempt;
    generationProgress.stage = 'tract';
    generationProgress.fallbackReason = reason;
    generationLog.detail('Generation constraint fallback', { reason, anchorHex, attempt: generationProgress.attempt });
    const regionId = options.regionId ?? nextRegionId(regions);
    const existingSeaKeys = getSeaHexKeysWithout(hexTerrainByKey, [anchorHex]);
    // Если якорь урочища всё ещё числится морем в служебных данных,
    // считаем его будущей сушей уже до расчёта занятых гексов.
    const occupiedHexes = new Set(allRegionHexes.map(hexKey));
    for (const seaKey of existingSeaKeys) occupiedHexes.add(seaKey);

    for (const blocked of options.forbiddenHexes ?? []) occupiedHexes.add(blocked);
    const targetSize = options.mode === 'mythic' ? Math.min(5, options.targetSize ?? modeRegionSize('mythic', rollTractTargetSize, undefined, rng.geography)) : rollTractTargetSize(rng);
    const regionHexes = generateFallbackTractFromAnchor(anchorHex, occupiedHexes, targetSize, rng);
    const regionKeySet = new Set(regionHexes.map(hexKey));
    for (const regionKey of regionKeySet) existingSeaKeys.delete(regionKey);
    const finalSize = regionHexes.length;
    const adjacentBiomeIds = getAdjacentRegionBiomes(regionHexes, new Map(regions.flatMap((region) => region.hexes.map((hex) => [hexKey(hex), region] as const))));
    const tractCandidateRegionForRiverCheck: Region = {
      id: regionId,
      hexes: regionHexes,
      centerHex: anchorHex,
      anchorHex,
      targetSize,
      finalSize,
      sizeCategory: 'tract',
      sizeLabel: 'Урочище',
      biomeLandType: 'wild',
      heightLevel: 1,
      biomeId: FALLBACK_BIOME_ID,
      biomeLabel: BIOMES[FALLBACK_BIOME_ID].label,
      biomePrimaryEmoji: BIOMES[FALLBACK_BIOME_ID].primaryEmoji,
      biomeSecondaryEmojis: [...BIOMES[FALLBACK_BIOME_ID].secondaryEmojis],
      biomeEmojiLabel: BIOMES[FALLBACK_BIOME_ID].primaryEmoji + BIOMES[FALLBACK_BIOME_ID].secondaryEmojis.join(''),
      pointsOfInterest: [],
      isTract: true
    };
    const tractCandidateHexesForRiverCheck = getCandidateHexes([...allRegionHexes, ...regionHexes], existingSeaKeys);
    const tractRiverHeightConstraint = getRiverHeightConstraintForCandidateRegion(
      tractCandidateRegionForRiverCheck,
      regions,
      rivers,
      tractCandidateHexesForRiverCheck
    );
    const isFirstRegionWithAutomaticBiome = regions.length === 0 && !options.biomeId;
    const biomeLandType = options.mode === 'mythic' ? 'wild' : options.landType ?? (regions.length === 0 ? 'settled' : 'wild');
    let biomeChoice: ChooseBiomeResult;
    if (isFirstRegionWithAutomaticBiome) {
      biomeChoice = chooseBiomeIdAtHeightLevel(biomeLandType, adjacentBiomeIds, regionId, 1, tractRiverHeightConstraint, rng);
    } else if (options.biomeId) {
      biomeChoice = isBiomeAllowedByRiverHeightConstraint(options.biomeId, tractRiverHeightConstraint)
        ? { biomeId: options.biomeId }
        : { biomeId: null, reason: 'river_height_constraint_failed' };
    } else {
      biomeChoice = tractRiverHeightConstraint.preferredHeight === undefined
        ? { biomeId: null, reason: 'river_height_constraint_failed' }
        : chooseBiomeIdAtHeightLevel(
          biomeLandType,
          adjacentBiomeIds,
          regionId,
          tractRiverHeightConstraint.preferredHeight,
          tractRiverHeightConstraint, rng
        );
      // The exact max-neighbour + 1 height is a preference. If biome weights or
      // compatibility make it unavailable, retain the normal river minimum.
      if (!biomeChoice.biomeId) {
        biomeChoice = chooseBiomeId(biomeLandType, adjacentBiomeIds, regionId, tractRiverHeightConstraint, rng);
      }
    }
    const biomeId = biomeChoice.biomeId ?? (tractRiverHeightConstraint.minHeight !== undefined ? 'mountains' : FALLBACK_BIOME_ID);
    const biome = BIOMES[biomeId] ?? BIOMES[FALLBACK_BIOME_ID];
    const tractRegion: Region = {
      generationMode: options.mode, kingdomId: options.kingdomId,
      id: regionId,
      hexes: regionHexes,
      // У урочища нет центрального гекса; anchorHex хранится здесь только для
      // совместимости с общей моделью сохранения и не помечается как центр.
      centerHex: anchorHex,
      anchorHex,
      targetSize,
      finalSize,
      // Даже если урочище доросло за счёт замкнутой области и стало больше
      // пяти гексов, оно остаётся урочищем по типу региона.
      sizeCategory: 'tract',
      sizeLabel: 'Урочище',
      biomeLandType,
      heightLevel: biome.heightLevel,
      biomeId,
      biomeLabel: biome.label,
      biomePrimaryEmoji: biome.primaryEmoji,
      biomeSecondaryEmojis: [...biome.secondaryEmojis],
      biomeEmojiLabel: biome.primaryEmoji + biome.secondaryEmojis.join(''),
      pointsOfInterest: options.mode === 'mythic' ? initialMythicPoints(regionHexes, null, () => true, rng.poi) : assignPointsOfInterestForTract(regionHexes, rng),
      isCoastal: false,
      isTract: true
    };
    let tractTerrain = new Map(hexTerrainByKey);
    for (const key of regionKeySet) tractTerrain.delete(key);
    const candidateHexesForTractRiverGeneration = getCandidateHexes([...allRegionHexes, ...regionHexes], existingSeaKeys);
    const tentative = generateRiverForRegion(tractRegion, [...regions, tractRegion], rivers,
      candidateHexesForTractRiverGeneration, tractTerrain, rng);
    let riversAfterTractGeneration = tentative.success ? tentative.rivers : rivers;
    let tractRoadResult = ensureRoadAdjacentTractPoiAndTrail({
      region: tractRegion,
      roads,
      rivers: riversAfterTractGeneration,
      hexTerrainByKey: tractTerrain,
      nextRoadId
    }, rng);
    const tractRegionWithPoiKinds: Region = {
      ...tractRoadResult.region,
      pointOfInterestKinds: assignPoiKindsForRegion({
        region: tractRoadResult.region,
        roads: tractRoadResult.roads,
        rivers: riversAfterTractGeneration,
        hexTerrainByKey: tractTerrain
      }, rng)
    };
    const finalRegions = [...regions, tractRegionWithPoiKinds];
    const candidateHexesBeforeSeaBridge = getCandidateHexes(finalRegions.flatMap((region) => region.hexes), existingSeaKeys);
    const tractTouchesExistingSea = regionHexes.some((hex) => getHexNeighbors(hex).some((neighbor) => existingSeaKeys.has(hexKey(neighbor))));
    const seededSeaKeys = new Set(existingSeaKeys);
    // Если прибрежная генерация была заменена урочищем, но урочище не
    // касается моря, создаём новый морской seed на случайном гексе-кандидате
    // границы урочища. Seed, как и дальнейшее заполнение моря, не должен
    // касаться озёр или рек.
    if (forceCoastalSea && !tractTouchesExistingSea) {
      const tractKeys = new Set(regionHexes.map(hexKey));
      const seedCandidates = candidateHexesBeforeSeaBridge.filter((candidate) => {
        const key = hexKey(candidate);
        if (!getHexNeighbors(candidate).some((neighbor) => tractKeys.has(hexKey(neighbor)))) return false;
        if (tractTerrain.get(key)?.terrainOverride === 'lake') return false;
        if (hexTouchesLake(candidate, tractTerrain)) return false;
        if (getRiversForHex(candidate, riversAfterTractGeneration).length > 0) return false;
        return true;
      });
      const seedSeaHex = randomFrom(seedCandidates, rng);
      if (seedSeaHex) seededSeaKeys.add(hexKey(seedSeaHex));
    }
    const seaKeysToFill = getSeaKeysToFillForTractSeaTouch(regionHexes, seededSeaKeys, candidateHexesBeforeSeaBridge, tractTerrain, riversAfterTractGeneration);
    const finalSeaKeys = new Set([...seededSeaKeys, ...seaKeysToFill]);
    for (const regionKey of regionKeySet) finalSeaKeys.delete(regionKey);
    const roadTerrain = new Map(tractTerrain);
    for (const key of finalSeaKeys) roadTerrain.set(key, { terrainOverride: 'sea' });
    tractRoadResult = { ...tractRoadResult, ...completeRegionRoadConnections({
      region: tractRegionWithPoiKinds, regions, roads: tractRoadResult.roads,
      hexTerrainByKey: roadTerrain, nextRoadId: tractRoadResult.nextRoadId
    }) };
    // The fallback sea fill must respect the same real road exits as ordinary
    // generation. Keep unexplored land available; never change existing water.
    const occupiedForRoads = new Set(finalRegions.flatMap(r => r.hexes.map(hexKey)));
    const destinationKeys = new Set(finalRegions.flatMap(r => [...(r.isTract || r.suppressCentralPoi ? [] : [r.centerHex]), ...r.pointsOfInterest].map(hexKey)));
    for (const endpointKey of getRoadEndpointHexKeysImpl(tractRoadResult.roads, destinationKeys)) {
      for (const neighbor of getHexNeighbors(parseHexKey(endpointKey))) {
        const key = hexKey(neighbor);
        if (!existingSeaKeys.has(key) && !occupiedForRoads.has(key)) finalSeaKeys.delete(key);
      }
    }
    const finalSeaKeysToWrite = new Set(
      Array.from(finalSeaKeys).filter((key) => !existingSeaKeys.has(key))
    );
    const finalCandidateHexes = getCandidateHexes(finalRegions.flatMap((region) => region.hexes), finalSeaKeys);
    const { terrainByKey: finalHexTerrainByKey, nextLakeId: nextLakeIdAfterLandlockedSea } =
      prepareTractRegionWater(tractTerrain, regionKeySet, finalSeaKeys, finalRegions);
    generationProgress.stage = 'tract_river_endpoints';
    let completed = completeRegionRiverEnds(riversAfterTractGeneration, rivers, tractRegion,
      finalRegions, finalCandidateHexes, finalHexTerrainByKey, candidateHexes, accepted.hexTerrainByKey, recoveryClosedEnds(anchorHex));
    if (!completed.success && riversAfterTractGeneration !== rivers) {
      completed = completeRegionRiverEnds(rivers, rivers, tractRegion, finalRegions, finalCandidateHexes, finalHexTerrainByKey, candidateHexes, accepted.hexTerrainByKey, recoveryClosedEnds(anchorHex));
    }
    if (!completed.success) {
      generationLog.warning('Tract river endpoints rejected', { tractAttempt, reason: completed.reason });
      if (tractAttempt < MAX_REGION_ATTEMPTS) {
        return prepareFallbackTract(context, workGeneration, anchorHex, forceCoastalSea, options, reason, tractAttempt + 1, hexTerrainByKey, candidateHexes);
      }
      generationProgress.constraintFailure = completed.reason;
      return;
    }
    if (options.mode === 'mythic') {
      const full = buildRegionRiverNetwork(completed.rivers, [], finalRegions, finalCandidateHexes, completed.terrain, true);
      if (full.issues.length || !validateRiverNetwork(full.network).valid) {
        if (tractAttempt < MAX_REGION_ATTEMPTS) {
          return prepareFallbackTract(context, workGeneration, anchorHex, forceCoastalSea, options, reason, tractAttempt + 1, hexTerrainByKey, candidateHexes);
        } else generationProgress.constraintFailure = 'mythic_full_river_network';
        return;
      }
    }
    let allocatedTractRivers = reserveGeneratedRiverIds(rivers, completed.rivers, nextRiverId);
    if (lakeShore && options.mode !== 'mythic') {
      allocatedTractRivers = lakeShore.connectBank({
        ...accepted, ...allocatedTractRivers, regions: finalRegions, hexTerrainByKey: completed.terrain
      }, tractRegion);
    }
    riversAfterTractGeneration = allocatedTractRivers.rivers;
    finalHexTerrainByKey.clear();
    for (const [key, value] of completed.terrain) finalHexTerrainByKey.set(key, value);
    // Route tract roads against the actual water and final river geometry.
    tractRoadResult = ensureRoadAdjacentTractPoiAndTrail({
      region: excludeWaterFromGeneratedLandPoi(tractRegion, finalHexTerrainByKey),
      roads, rivers: riversAfterTractGeneration,
      hexTerrainByKey: finalHexTerrainByKey, nextRoadId
    }, rng);
    tractRoadResult = { ...tractRoadResult, ...completeRegionRoadConnections({
      region: tractRoadResult.region, regions, roads: tractRoadResult.roads,
      hexTerrainByKey: finalHexTerrainByKey, nextRoadId: tractRoadResult.nextRoadId
    }) };
    finalRegions[finalRegions.length - 1] = {
      ...tractRoadResult.region,
      pointOfInterestKinds: assignPoiKindsForRegion({ region: tractRoadResult.region,
        roads: tractRoadResult.roads, rivers: riversAfterTractGeneration, hexTerrainByKey: finalHexTerrainByKey }, rng)
    };
    finalRegions[finalRegions.length - 1] = assignWoodlandStyle(finalRegions[finalRegions.length - 1], regions, biomeOverrideByHexKey);
    const newlyCheckedWaterHexKeys = new Set([...regionKeySet, ...finalSeaKeysToWrite]);
    generationProgress.stage = 'prepare_commit';
    const proposal = prepareRegionProposal(accepted, checkpointGeneration, {
      generation: workGeneration, regions: finalRegions, candidateHexes: finalCandidateHexes,
      rivers: riversAfterTractGeneration, roads: tractRoadResult.roads, hexTerrainByKey: finalHexTerrainByKey,
      nextRoadId: tractRoadResult.nextRoadId, nextRiverId: allocatedTractRivers.nextRiverId
    }, { kind: 'tract', reason, selection: anchorHex },
      newlyCheckedWaterHexKeys, options.mode, nextLakeIdAfterLandlockedSea, options.previousToponyms);
    const finalRoadPairs = new Set(tractRoadResult.roads.flatMap(r=>r.segments.map(s=>pairKey(s.from,s.to))));
    if (obstacles.some(o => finalRoadPairs.has(pairKey(o.hex,o.neighborHex)))) throw new Error('Дорога пересекает препятствие.');
    return proposal;
  };

  const prepareRegion = (context: RegionAttemptContext, workGeneration: GenerationState, anchorHex: AxialHex, options: GenerationOptions = {}, hexTerrainByKey = context.accepted.hexTerrainByKey, candidateHexes = context.accepted.candidateHexes): RegionConstructionProposal<Prepared> | undefined => {
    const { accepted, checkpointGeneration, allRegionHexes } = context;
    const { regions, roads, rivers, nextLakeId, nextRoadId, nextRiverId, biomeOverrideByHexKey } = accepted;
    const rng = streamsFor(workGeneration);
    if (options.mode === 'mythic' && (options.targetSize ?? 12) <= 5) {
      return prepareFallbackTract(context, workGeneration, anchorHex, false, options, 'mythic_d12_tract', 1, hexTerrainByKey, candidateHexes);
    }
    const maxRegionAttempts = MAX_REGION_ATTEMPTS;
    const growth = beginRegularRegionGrowth(anchorHex, allRegionHexes, hexTerrainByKey, options, rng);
    const regionByHexKey = new Map(regions.flatMap(region => region.hexes.map(hex => [hexKey(hex), region] as const)));
    for (let attempt = 0; attempt < maxRegionAttempts; attempt += 1) {
      generationProgress.attempt = attempt + 1;
      generationProgress.stage = 'region';
      __profileHit('region_attempt (попытки регенерации)');
      const isLastRegionAttempt = attempt === maxRegionAttempts - 1;
      let targetSize = options.targetSize ?? rollRegionTargetSize(rng);
      generationProgress.targetSize = targetSize;
      const regionId = options.regionId ?? nextRegionId(regions);
      const geometry = prepareRegularRegionGeometry(growth, targetSize, rng, generateConnectedRegionFromAnchor);
      const { regionHexes, finalSize } = geometry;
      if (geometry.kind === 'too_small') {
        rejectAttempt('region_too_small');
        generationLog.warning('Candidate region is smaller than locality; retrying regular generation before fallback tract', {
          attempt,
          regionId,
          finalSize,
          acceptedAsFallbackTract: isLastRegionAttempt
        });
        if (isLastRegionAttempt) {
          generationProgress.exhausted = true;
          return prepareFallbackTract(context, workGeneration, anchorHex, false, options, 'region_too_small', 1, hexTerrainByKey, candidateHexes);
        }
        continue;
      }
      const { centerHex, sizeCategory, sizeLabel, regionKeySet, existingSeaForRivers, nextCandidateHexesPreview } = geometry;
      const adjacentBiomeIds = getAdjacentRegionBiomes(regionHexes, regionByHexKey);
      const candidateRegionForTopologyCheck: Region = {
        id: regionId,
        hexes: regionHexes,
        centerHex,
        anchorHex,
        targetSize,
        finalSize,
        sizeCategory,
        sizeLabel,
        biomeLandType: 'wild',
        heightLevel: 1,
        biomeId: FALLBACK_BIOME_ID,
        biomeLabel: BIOMES[FALLBACK_BIOME_ID].label,
        biomePrimaryEmoji: BIOMES[FALLBACK_BIOME_ID].primaryEmoji,
        biomeSecondaryEmojis: [...BIOMES[FALLBACK_BIOME_ID].secondaryEmojis],
        biomeEmojiLabel: BIOMES[FALLBACK_BIOME_ID].primaryEmoji + BIOMES[FALLBACK_BIOME_ID].secondaryEmojis.join(''),
        pointsOfInterest: []
      };
      const candidateRiverGraph = buildRiverGraphForRegion(
        candidateRegionForTopologyCheck.hexes,
        candidateRegionForTopologyCheck.hexes,
        nextCandidateHexesPreview
      );
      const touchingEndpoints = findRiverEndpointsTouchingRegion(
        candidateRegionForTopologyCheck,
        rivers,
        candidateRiverGraph
      );
      const existingSeaKeys = existingSeaForRivers;
      const forcedCoastContinuation = regionForcesCoastContinuation(regionHexes, existingSeaKeys);
      const hasOutgoingRiverToExistingRegion = regionHasOutgoingRiverToExistingRegion(touchingEndpoints);
      const isCoastalRegion = options.coastalPreference === 'coast' ? true
        : options.coastalPreference === 'mainland' ? false
        : forcedCoastContinuation ? true
        : hasOutgoingRiverToExistingRegion ? false
        : regions.length === 0 ? growth.autoCoastRoll < START_REGION_AUTO_COAST_PROBABILITY
        : growth.autoCoastRoll < coastProbabilityFromSpan(computeMapMaxSpanTiles(allRegionHexes));
      const incomingRiverEndpointCount = touchingEndpoints.filter((endpoint) => endpoint.endpointType === 'end').length;
      const outgoingRiverEndpointCount = touchingEndpoints.filter((endpoint) => endpoint.endpointType === 'start').length;
      const isFirstRegion = regions.length === 0;
      if (isCoastalRegion && ((incomingRiverEndpointCount === 0 && !isFirstRegion) || outgoingRiverEndpointCount > 0)) {
        rejectAttempt('coastal_river_endpoints_incompatible');
        generationLog.warning('Coastal region attempt has invalid river endpoints; retrying before fallback tract', {
          attempt,
          regionId,
          incomingRiverEndpointCount,
          outgoingRiverEndpointCount,
          isFirstRegion
        });
        if (!isLastRegionAttempt) continue;
        generationProgress.exhausted = true;
        return prepareFallbackTract(context, workGeneration, anchorHex, true, options, 'coastal_river_endpoints_incompatible', 1, hexTerrainByKey, candidateHexes);
      }
      generationProgress.stage = 'biome';
      const biomeLandType = options.landType ?? (regions.length === 0 ? 'settled' : chooseCoastalAwareLandType(isCoastalRegion, rng));
      // Выбор биома: либо принудительно заданный пользователем, либо обычный
      // взвешенный выбор. Принудительный биом всё равно проверяется на
      // совместимость с ограничением высоты от рек.
      const pickBiome = (constraint: RiverHeightConstraint): ChooseBiomeResult => {
        if (isFirstRegion && !options.biomeId) {
          return chooseBiomeIdAtHeightLevel(biomeLandType, adjacentBiomeIds, regionId, 1, constraint, rng);
        }
        if (options.biomeId) {
          return isBiomeAllowedByRiverHeightConstraint(options.biomeId, constraint)
            ? { biomeId: options.biomeId }
            : { biomeId: null, reason: 'river_height_constraint_failed' };
        }
        if (constraint.preferredHeight !== undefined) {
          const preferredChoice = chooseBiomeIdAtHeightLevel(
            biomeLandType,
            adjacentBiomeIds,
            regionId,
            constraint.preferredHeight,
            constraint, rng
          );
          if (preferredChoice.biomeId) return preferredChoice;
        }
        return chooseBiomeId(biomeLandType, adjacentBiomeIds, regionId, constraint, rng);
      };
      const candidateRegionForRiverCheck: Region = {
        ...candidateRegionForTopologyCheck,
        biomeLandType
      };
      const riverHeightConstraint = getRiverHeightConstraintForCandidateRegion(
        candidateRegionForRiverCheck,
        regions,
        rivers,
        nextCandidateHexesPreview
      );
      generationLog.detail('River height constraint for candidate region', {
        regionId,
        minHeight: riverHeightConstraint.minHeight,
        maxHeight: riverHeightConstraint.maxHeight,
        preferredHeight: riverHeightConstraint.preferredHeight,
        reasons: riverHeightConstraint.reasons
      });
      let riversForGeneration = rivers;
      let effectiveRiverHeightConstraint = riverHeightConstraint;
      let biomeChoice = pickBiome(effectiveRiverHeightConstraint);

      if (!biomeChoice.biomeId && biomeChoice.reason === 'river_height_constraint_failed') {
        const outgoingEndpointRiverIds = new Set(
          touchingEndpoints
            .filter((endpoint) => endpoint.endpointType === 'start')
            .map((endpoint) => endpoint.riverId)
        );
        const conflictingOutgoingRiverIds = getConflictingOutgoingRiverIds(
          touchingEndpoints,
          regions,
          riverHeightConstraint
        );
        // Only trim rivers whose current start endpoint is treated as outgoing
        // from the candidate region. Incoming river ends must keep constraining
        // the candidate height instead of being shortened here.
        const outgoingRiverIdsToTrim = conflictingOutgoingRiverIds.length > 0
          ? conflictingOutgoingRiverIds.filter((riverId) => outgoingEndpointRiverIds.has(riverId))
          : Array.from(outgoingEndpointRiverIds);

        if (outgoingRiverIdsToTrim.length > 0) {
          riversForGeneration = trimConflictingOutgoingRiversAwayFromRegion(
            riversForGeneration,
            outgoingRiverIdsToTrim,
            regionHexes,
            regionId
          );
          effectiveRiverHeightConstraint = getRiverHeightConstraintForCandidateRegion(
            candidateRegionForRiverCheck,
            regions,
            riversForGeneration,
            nextCandidateHexesPreview
          );
          biomeChoice = pickBiome(effectiveRiverHeightConstraint);
        }

        if (!biomeChoice.biomeId && biomeChoice.reason === 'river_height_constraint_failed') {
          generationLog.warning('Region attempt has no biome satisfying river height constraints', {
            regionId,
            attempt,
            riverHeightConstraint,
            effectiveRiverHeightConstraint,
            trimmedOutgoingRiverIds: outgoingRiverIdsToTrim,
            adjacentBiomeIds,
            biomeLandType,
            acceptedWithStandardWeights: isLastRegionAttempt
          });
          if (!isLastRegionAttempt) { rejectAttempt('river_height_constraint_failed'); continue; }
          biomeChoice = pickBiome({ reasons: [] });
          effectiveRiverHeightConstraint = { reasons: [] };
          riversForGeneration = rivers;

        }
      }
      if (!biomeChoice.biomeId) {
        generationLog.warning('No biome available for candidate region; using standard biome weights on final attempt', {
          regionId,
          attempt,
          riverHeightConstraint,
          effectiveRiverHeightConstraint,
          adjacentBiomeIds,
          biomeLandType,
          acceptedWithStandardWeights: isLastRegionAttempt
        });
        if (!isLastRegionAttempt) { rejectAttempt('no_compatible_biome'); continue; }
        biomeChoice = pickBiome({ reasons: [] });
      }
      const biomeId = biomeChoice.biomeId;
      // A failed biome choice must take the same safe tract path as an
      // exhausted geometry attempt, never commit a region with a null biome.
      if (!biomeId) {
        rejectAttempt(biomeChoice.reason ?? 'no_compatible_biome');
        generationProgress.exhausted = true;
        return prepareFallbackTract(context, workGeneration, anchorHex, isCoastalRegion, options, biomeChoice.reason ?? 'no_compatible_biome', 1, hexTerrainByKey, candidateHexes);
      }
      const biome = BIOMES[biomeId] ?? BIOMES[FALLBACK_BIOME_ID];
      const heightLevel = BIOMES[biomeId]?.heightLevel ?? 1;
      const riverSlope = calculateRiverSlopeInfo(centerHex, allRegionHexes, riversForGeneration, undefined, rng);
      const { lakesByHex, nextLakeId: computedNextLakeId } = assignLakesForRegion(regionHexes, centerHex, nextLakeId, biomeId, rng);
      const centralPoiKind = assignCentralPoiKindForRegion(biomeLandType, sizeCategory, rng);
      const regionBase: Omit<Region, 'pointsOfInterest'> = {
        generationMode: options.mode, kingdomId: options.kingdomId,
        id: regionId,
        hexes: regionHexes,
        centerHex,
        anchorHex,
        targetSize,
        finalSize,
        sizeCategory,
        sizeLabel,
        biomeLandType,
        heightLevel,
        biomeId,
        biomeLabel: biome.label,
        biomePrimaryEmoji: biome.primaryEmoji,
        biomeSecondaryEmojis: [...biome.secondaryEmojis],
        biomeEmojiLabel: biome.primaryEmoji + biome.secondaryEmojis.join(''),
        centralPoiKind,
        riverSlope,
        isCoastal: isCoastalRegion
      };
      const regionForRiverGeneration: Region = {
        ...regionBase,
        pointsOfInterest: []
      };
      generationLog.detail('Region size generated', { regionId, targetSize, finalSize, sizeLabel });
      generationLog.detail('Biome selected', {
        regionId,
        regionCount: regions.length,
        biomeLandType,
        adjacentBiomeIds,
        selectedBiomeId: biomeId,
        selectedBiomeLabel: BIOMES[biomeId]?.label
      });
      if (finalSize > targetSize) {
        generationLog.detail('Region size exceeded target because enclosed areas were filled', {
          regionId,
          targetSize,
          finalSize,
          exceededBy: finalSize - targetSize
        });
      }
      const nextRegionsForRiverGeneration = [...regions, regionForRiverGeneration];
      const nextHexTerrainByKeyPreview = new Map(hexTerrainByKey);
      for (const regionKey of regionKeySet) nextHexTerrainByKeyPreview.delete(regionKey);
      for (const [key, terrain] of lakesByHex) nextHexTerrainByKeyPreview.set(key, terrain);
      mergeAdjacentLakeIds(nextHexTerrainByKeyPreview);
      const nextAllHexes = nextRegionsForRiverGeneration.flatMap((r) => r.hexes);
      // Речной candidate-фронт не включает существующее море: береговые/речные
      // проверки должны видеть только реальные кандидаты суши, даже если
      // визуально серый гекс ещё оставался sea в служебных данных.
      const nextCandidateHexes = uniqueHexes([
        ...getCandidateHexes(nextAllHexes, existingSeaForRivers)
      ]);
      // Урочища не создают самостоятельные новые реки: если есть примыкающая
      // исходящая река, generateRiverForRegion только добавит ей один исток.
      generationProgress.stage = 'rivers';
      const generatedRiverResult = generateRiverForRegion(
          regionForRiverGeneration,
          nextRegionsForRiverGeneration,
          riversForGeneration,
          nextCandidateHexes,
          nextHexTerrainByKeyPreview, rng
        );
      if (!generatedRiverResult.success) {
        rejectAttempt(generatedRiverResult.reason);
        generationLog.warning('Candidate river geometry rejected', { attempt, reason: generatedRiverResult.reason });
        continue;
      }
      const riverResult = generatedRiverResult;
      mergeAdjacentLakeIds(nextHexTerrainByKeyPreview);

      // Вариант 2 (спасти сушу): если подключение коннектора посадило исток реки на
      // существующее море, подтягиваем исток назад до первой сухопутной вершины (устье
      // не трогаем). Так зажатый морем карман может стать сушей без реки, текущей из моря.
      const existingSeaVertexKeysForTrim = getSeaVertexKeysFromSeaKeys(existingSeaForRivers);
      const connectedRivers = trimRiverSourcesOffExistingSea(riverResult.rivers, riversForGeneration, existingSeaVertexKeysForTrim);

      if (!validateExistingRiverEdgeFullnessPreserved(rivers, connectedRivers)) {
        generationLog.warning('Candidate region changed old river edge fullness after sea-source trim', { attempt, acceptedOnFinalAttempt: isLastRegionAttempt });
        if (!isLastRegionAttempt) { rejectAttempt('old_fullness_after_sea_trim'); continue; }
      }
      let finalizedRivers = assignRiverSectors(
        connectedRivers,
        getLakesForRegions(nextRegionsForRiverGeneration, nextHexTerrainByKeyPreview),
        nextRegionsForRiverGeneration,
        nextCandidateHexes,
        [],
        { recalculatedRegionId: regionId }
      );
      finalizedRivers = restoreInvalidGeneratedRiversForRegion(regionForRiverGeneration, riversForGeneration, finalizedRivers, nextCandidateHexes);

      // Юрий: для ПОБЕРЕЖЬЯ режем низовой хвост реки по сегментам, чьё ребро делит открытый
      // гекс (суша региона) и неоткрытый (кантидатный/серый) — ДО проверок реки-vs-море и до
      // построения моря. Река просто укорачивается. Сегмент суша|море (устье) не трогаем.
      if (isCoastalRegion) {
        const openHexKeys = new Set<string>(nextAllHexes.map(hexKey));
        const candidateHexKeys = new Set<string>(nextCandidateHexes.map(hexKey));
        const hexesByCornerKey = new Map<string, Set<string>>();
        for (const hex of [...nextAllHexes, ...nextCandidateHexes]) {
          const ownerKey = hexKey(hex);
          for (const corner of getHexCornerPoints(hex)) {
            const owners = hexesByCornerKey.get(corner.key) ?? new Set<string>();
            owners.add(ownerKey);
            hexesByCornerKey.set(corner.key, owners);
          }
        }
        const previousRiverById = new Map(riversForGeneration.map((river) => [river.id, river]));
        let trimmedAnyRiver = false;
        const trimmedRivers = finalizedRivers.map((river) => {
          if (!riverChangedFromPrevious(previousRiverById.get(river.id), river)) return river;
          const trimmed = trimRiverCoastalBoundaryTail(river, openHexKeys, candidateHexKeys, hexesByCornerKey);
          if (trimmed !== river) {
            trimmedAnyRiver = true;
            return trimmed;
          }
          return river;
        });
        if (trimmedAnyRiver) {
          finalizedRivers = assignRiverSectors(
            trimmedRivers,
            getLakesForRegions(nextRegionsForRiverGeneration, nextHexTerrainByKeyPreview),
            nextRegionsForRiverGeneration,
            nextCandidateHexes,
            [],
            { recalculatedRegionId: regionId }
          );
        }
      }
      if (!validateExistingRiverEdgeFullnessPreserved(rivers, finalizedRivers)) {
        generationLog.warning('Candidate region final river sector assignment changed old edge fullness', { attempt, acceptedOnFinalAttempt: isLastRegionAttempt });
        if (!isLastRegionAttempt) { rejectAttempt('old_fullness_after_sectors'); continue; }
      }
      const initialRiverCycleValidation = validateRiverCycleSafety(finalizedRivers);
      if (!initialRiverCycleValidation.valid) {
        generationLog.warning('Candidate region river cycle was detected before sea finalization', { attempt, regionId, acceptedOnFinalAttempt: isLastRegionAttempt, ...initialRiverCycleValidation });
        if (!isLastRegionAttempt) { rejectAttempt('river_cycle_before_sea'); continue; }
      }

      const regionTerrainByHex = new Map<string, HexTerrainData>();
      for (const hex of regionHexes) {
        const terrain = nextHexTerrainByKeyPreview.get(hexKey(hex));
        if (terrain) regionTerrainByHex.set(hexKey(hex), terrain);
      }

      // В прибрежном освоенном регионе переносим центральный гекс к устью
      // сразу после построения рек, чтобы POI и дороги уже строились от
      // прибрежного центра. Дикий прибрежный регион сохраняет обычный центр.
      const coastalRiverMouthCenterHex = isCoastalRegion && biomeLandType === 'settled' && !hasOutgoingRiverToExistingRegion
        ? chooseRiverMouthCenterHex(regionHexes, finalizedRivers, rng)
        : null;
      if (isCoastalRegion && biomeLandType === 'settled' && !hasOutgoingRiverToExistingRegion && !coastalRiverMouthCenterHex) {
        generationLog.warning('Settled coastal candidate region has no center hex touching a boundary river mouth', { attempt, regionId, acceptedOnFinalAttempt: isLastRegionAttempt });
        if (!isLastRegionAttempt) { rejectAttempt('coastal_center_without_mouth'); continue; }
      }
      const preliminaryCenterHex = coastalRiverMouthCenterHex ?? centerHex;

      const preliminaryPointsOfInterest = options.mode === 'mythic' ? initialMythicPoints(regionHexes, preliminaryCenterHex, h => !isLakeHex(h, regionTerrainByHex), rng.poi) : assignPointsOfInterestForRegion(regionHexes, preliminaryCenterHex, regionTerrainByHex, rng);
      const preliminaryRegion: Region = {
        ...regionForRiverGeneration,
        centerHex: preliminaryCenterHex,
        pointsOfInterest: preliminaryPointsOfInterest,
        isCoastal: false
      };

      // Море прибрежного региона строится до дорог. Ограничения моря при этом
      // остаются прежними и учитывают уже существующие концы дорог; новые дороги
      // позже будут строиться с учётом получившейся береговой линии.
      const roadEndpointKeysBeforeRoads = getRoadEndpointHexKeys(roads);
      const occupiedRegionKeysForSea = new Set(allRegionHexes.map(hexKey));
      const allowedSeaMouthVertexKeys = getRiverMouthVertexKeys(finalizedRivers);
      let seaHexKeys = isCoastalRegion
        ? extendSeaToCoastalCenterCandidate(
          regionHexes,
          preliminaryCenterHex,
          regions,
          computeSeaHexKeysForCoastalRegion(regionHexes, preliminaryCenterHex, nextHexTerrainByKeyPreview, occupiedRegionKeysForSea, regions, finalizedRivers, regionId, roads),
          nextHexTerrainByKeyPreview,
          occupiedRegionKeysForSea,
          finalizedRivers,
          allowedSeaMouthVertexKeys,
          roads, rng
        )
        : [];
      // Прибрежный режим больше не отбраковывает попытку из-за того,
      // удалось или не удалось сгенерировать валидное море: регион может
      // сохраниться даже без морских гексов или с морем, которое последующие
      // шаги демотируют/исправят.
      let effectiveIsCoastalRegion = isCoastalRegion;
      const finalCenterHex = preliminaryCenterHex;
      const finalRegion: Region = {
        ...preliminaryRegion,
        centerHex: finalCenterHex,
        // Регион считается прибрежным, только если у него реально появилось море.
        isCoastal: effectiveIsCoastalRegion && seaHexKeys.length > 0
      };
      const nextRegions = [...regions, finalRegion];

      const existingSeaKeysBeforeRegion = getSeaHexKeysWithout(hexTerrainByKey, regionHexes);
      const allSeaKeys = new Set(existingSeaKeysBeforeRegion);
      for (const key of seaHexKeys) allSeaKeys.add(key);
      const allNewSeaKeys = [...seaHexKeys];
      const nextCandidateHexesExclSea = getCandidateHexes(nextAllHexes, allSeaKeys);

      // Обрезаем у всех рек концевые вершины, торчащие в море, чтобы они
      // заканчивались у берега, а не шли «из моря в море» (учитываем и новое море).
      const landVertexKeys = getLandVertexKeys(nextAllHexes);
      const seaVertexKeys = new Set<string>();
      for (const seaKey of allSeaKeys) {
        for (const corner of getHexCornerPoints(parseHexKey(seaKey))) seaVertexKeys.add(corner.key);
      }
      finalizedRivers = sanitizeRiversForSea(
        riversForGeneration,
        finalizedRivers,
        landVertexKeys,
        seaVertexKeys,
        allNewSeaKeys,
        regionHexes
      );
      if (sizeCategory === 'tract' && allNewSeaKeys.length > 0) {
        finalizedRivers = trimTractRiverSourcesAwayFromSea(finalizedRivers, regionHexes, allSeaKeys);
      }
      // sanitizeRiversForSea can trim endpoint vertices and change which region,
      // lake, sea, or boundary each river edge belongs to, so derived sector
      // metadata must be rebuilt before delta generation and validation.
      finalizedRivers = assignRiverSectors(
        finalizedRivers,
        getLakesForRegions(nextRegions, nextHexTerrainByKeyPreview),
        nextRegions,
        nextCandidateHexesExclSea,
        allSeaKeys,
        { recalculatedRegionId: regionId }
      );

      let riversWithDeltas = finalizedRivers;

      riversWithDeltas = restoreInvalidGeneratedRiversForRegion(regionForRiverGeneration, riversForGeneration, riversWithDeltas, nextCandidateHexesExclSea);
      riversWithDeltas = sanitizeRiversForSea(
        riversForGeneration,
        riversWithDeltas,
        landVertexKeys,
        seaVertexKeys,
        allNewSeaKeys,
        regionHexes
      );
      if (sizeCategory === 'tract' && allNewSeaKeys.length > 0) {
        riversWithDeltas = trimTractRiverSourcesAwayFromSea(riversWithDeltas, regionHexes, allSeaKeys);
      }
      // Deltas, restoreInvalidGeneratedRiversForRegion, and sea sanitizing can
      // all change river paths; rebuild sectors one final
      // time so validation and saved debug data use the final geometry.
      riversWithDeltas = assignRiverSectors(
        riversWithDeltas,
        getLakesForRegions(nextRegions, nextHexTerrainByKeyPreview),
        nextRegions,
        nextCandidateHexesExclSea,
        allSeaKeys,
        { recalculatedRegionId: regionId }
      );

      const finalRiverSeaHeightViolation = getRiverSeaHeightViolation(riversWithDeltas, allSeaKeys);
      if (finalRiverSeaHeightViolation) {
        generationLog.warning('Candidate region has a river violating final sea height', {
          attempt,
          regionId,
          riverId: finalRiverSeaHeightViolation.river.id,
          reason: finalRiverSeaHeightViolation.reason,
          acceptedOnFinalAttempt: isLastRegionAttempt
        });
        if (!isLastRegionAttempt) { rejectAttempt('river_sea_height_violation'); continue; }
      }
      const finalRiverCycleValidation = validateRiverCycleSafety(riversWithDeltas);
      if (!finalRiverCycleValidation.valid) {
        generationLog.warning('Candidate region final river cycle was detected', { attempt, regionId, acceptedOnFinalAttempt: isLastRegionAttempt, ...finalRiverCycleValidation });
        if (!isLastRegionAttempt) { rejectAttempt('river_cycle_final'); continue; }
      }
      if (!validateExistingRiverEdgeFullnessPreserved(rivers, riversWithDeltas)) {
        generationLog.warning('Candidate region final river edge fullness changed old rivers', { attempt, regionId, acceptedOnFinalAttempt: isLastRegionAttempt });
        if (!isLastRegionAttempt) { rejectAttempt('old_fullness_final'); continue; }
      }
      const { seaKeys: finalSeaKeysToWrite, region: finalRegionAfterLandPockets,
        landHexes: finalLandHexesForCandidates, candidates: finalCandidateHexes } = resolveRegionShoreline({
        region: finalRegion, previousLand: allRegionHexes, previousSea: existingSeaKeysBeforeRegion,
        newSea: allNewSeaKeys, terrain: nextHexTerrainByKeyPreview, rivers: riversWithDeltas,
        roadEndpoints: roadEndpointKeysBeforeRoads, forbiddenHexes: options.forbiddenHexes,
        candidates: nextCandidateHexesExclSea
      });
      if (sizeCategory === 'tract') {
        const finalSeaKeysForRiverTrim = new Set<string>(existingSeaKeysBeforeRegion);
        for (const key of finalSeaKeysToWrite) finalSeaKeysForRiverTrim.add(key);
        const trimmedRivers = trimTractRiverSourcesAwayFromSea(riversWithDeltas, regionHexes, finalSeaKeysForRiverTrim);
        if (trimmedRivers !== riversWithDeltas) {
          riversWithDeltas = assignRiverSectors(
            trimmedRivers,
            getLakesForRegions([...regions, finalRegionAfterLandPockets], nextHexTerrainByKeyPreview),
            [...regions, finalRegionAfterLandPockets],
            finalCandidateHexes,
            finalSeaKeysForRiverTrim,
            { recalculatedRegionId: regionId }
          );
        }
      }
      // Reject lake re-entry; the final numerical model also rejects directed cycles.
      const riverLakeReentryViolation = getNewRiverLakeReentryViolation(
        riversWithDeltas, nextRegions, nextHexTerrainByKeyPreview, rivers, regions, hexTerrainByKey);
      if (riverLakeReentryViolation) {
        rejectAttempt('river_lake_reentry');
        generationLog.warning('Candidate region has a river re-entering a lake it already left', {
          attempt,
          regionId,
          acceptedOnFinalAttempt: isLastRegionAttempt,
          ...riverLakeReentryViolation
        });
        continue;
      }

      const modelTerrain = prepareRegularRegionWater(
        nextHexTerrainByKeyPreview, finalRegionAfterLandPockets, finalSeaKeysToWrite,
        [...regions, finalRegionAfterLandPockets], computedNextLakeId, riversWithDeltas
      );
      generationProgress.stage = 'river_model';
      const regionWithBank = [...regions, finalRegionAfterLandPockets];
      if (lakeShore && options.mode !== 'mythic') {
        riversWithDeltas = lakeShore.stopAtLakes(riversWithDeltas, rivers, regionWithBank, modelTerrain);
      }
      const modelResult = completeRegionRiverEnds(
        riversWithDeltas, rivers, finalRegionAfterLandPockets,
        regionWithBank, finalCandidateHexes, modelTerrain, candidateHexes, accepted.hexTerrainByKey, recoveryClosedEnds(anchorHex)
      );
      if (!modelResult.success) {
        rejectAttempt(modelResult.reason);
        generationLog.warning('River model rejected region attempt', { attempt, reason: modelResult.reason });
        continue;
      }
      const finalHexTerrainByKey = modelResult.terrain;
      if (hasCentralPoi(finalRegionAfterLandPockets) && finalHexTerrainByKey.get(hexKey(finalCenterHex))?.terrainOverride) {
        rejectAttempt('central_poi_on_final_water');
        continue;
      }
      const finalRegionForRoads = excludeWaterFromGeneratedLandPoi(finalRegionAfterLandPockets, finalHexTerrainByKey);
      riversWithDeltas = modelResult.rivers;
      // BR-009 is a coastal rendering/distributary rule, separate from RIV confluences.
      if (allNewSeaKeys.length > 0) {
        const finalSea = getSeaHexKeys(modelResult.terrain);
        const seaBoundary = buildSeaMouthBoundary(finalSea);
        const graph = buildRiverGraphForRegion(finalRegionAfterLandPockets.hexes, finalLandHexesForCandidates, finalCandidateHexes);
        const extension = options.mode !== 'mythic' ? {
          mouths: getSeaVertexKeysFromSeaKeys([...finalSea].filter(key => !existingSeaKeysBeforeRegion.has(key))),
          lakeVertices: new Set([...modelResult.terrain].flatMap(([key, terrain]) =>
            terrain.terrainOverride === 'lake' ? getHexCornerPoints(parseHexKey(key)).map(vertex => vertex.key) : [])),
        } : undefined;
        const arms = buildDeltaArmsForRivers(
          riversWithDeltas, regionId, graph, seaBoundary.vertexKeys, seaBoundary.edgeKeys,
          Math.max(0, ...riversWithDeltas.map(r => r.id)) + 1, rng, extension
        );
        riversWithDeltas = [...riversWithDeltas, ...arms];
      }

      let allocatedRegionRivers = reserveGeneratedRiverIds(rivers, riversWithDeltas, nextRiverId);
      if (lakeShore && options.mode !== 'mythic') {
        allocatedRegionRivers = lakeShore.connectBank({
          ...accepted, ...allocatedRegionRivers, regions: regionWithBank, hexTerrainByKey: finalHexTerrainByKey
        }, finalRegionAfterLandPockets);
      }
      riversWithDeltas=allocatedRegionRivers.rivers;
      nextHexTerrainByKeyPreview.clear();
      for (const [key, value] of modelResult.terrain) nextHexTerrainByKeyPreview.set(key, value);
      const hexTerrainByKeyForRoads = new Map(nextHexTerrainByKeyPreview);
      for (const key of finalSeaKeysToWrite) hexTerrainByKeyForRoads.set(key, { terrainOverride: 'sea' });
      const roadResult = generateRoadsForRegion({
        region: finalRegionForRoads,
        regions,
        roads,
        rivers: riversWithDeltas,
        hexTerrainByKey: hexTerrainByKeyForRoads,
        nextRoadId,
        candidateHexes: finalCandidateHexes
      }, rng);

      if (finalRegionAfterLandPockets.biomeLandType === 'settled' && !finalRegionAfterLandPockets.isTract &&
        roadResult.roads.filter(road => road.regionId === regionId && road.segments.some(segment => segment.kind === 'road')).length < getSettledMainRoadLimit(finalRegionAfterLandPockets)) {
        rejectAttempt('road_minimum_after_river_completion');
        continue;
      }

      const finalRegionWithPoiKinds: Region = {
        ...finalRegionForRoads,
        pointOfInterestKinds: assignPoiKindsForRegion({
          region: finalRegionForRoads,
          roads: roadResult.roads,
          rivers: riversWithDeltas,
          hexTerrainByKey: hexTerrainByKeyForRoads
        }, rng)
      };
      const finalRegions = [...regions, assignWoodlandStyle(finalRegionWithPoiKinds, regions, biomeOverrideByHexKey)];
      const nextLakeIdAfterLandlockedSea = prepareRegularRegionWaterTerrain(
        nextHexTerrainByKeyPreview, finalRegionWithPoiKinds, finalSeaKeysToWrite, finalRegions, computedNextLakeId
      ).nextLakeId;

      if (options.mode === 'mythic') {
        const full = buildRegionRiverNetwork(riversWithDeltas, [], finalRegions, finalCandidateHexes, finalHexTerrainByKey, true);
        if (full.issues.length || !validateRiverNetwork(full.network).valid) { rejectAttempt('mythic_full_river_network'); continue; }
      }

      const finalRegionKeySet = new Set(finalRegionWithPoiKinds.hexes.map(hexKey));
      const newlyCheckedWaterHexKeys = new Set([...finalRegionKeySet, ...finalSeaKeysToWrite]);
      generationProgress.stage = 'prepare_commit';
      const proposal = prepareRegionProposal(accepted, checkpointGeneration, {
        generation: workGeneration, regions: finalRegions, candidateHexes: finalCandidateHexes,
        rivers: riversWithDeltas, roads: roadResult.roads, hexTerrainByKey: finalHexTerrainByKey,
        nextRoadId: roadResult.nextRoadId, nextRiverId: allocatedRegionRivers.nextRiverId
      }, { kind: 'region', selection: finalCenterHex, builtRegion: finalRegionWithPoiKinds },
        newlyCheckedWaterHexKeys, options.mode, nextLakeIdAfterLandlockedSea, options.previousToponyms);

      const validation = validateRegularProposal?.(proposal, finalRegionWithPoiKinds);
      if (!validation) return proposal;
      if (validation.success) return { ...proposal, prepared: validation.prepared };
      rejectAttempt(validation.reason);
    }

    generationProgress.exhausted = true;
    generationLog.detail('Could not create region after max attempts', {
      anchorHex,
      maxRegionAttempts,
      fallback: 'tract'
    });
    return prepareFallbackTract(context, workGeneration, anchorHex, false, options, generationProgress.lastRejection ?? 'attempts_exhausted', 1, hexTerrainByKey, candidateHexes);
  };


  function regionContext(accepted: MapSnapshot, checkpointGeneration: GenerationState): RegionAttemptContext {
    return {
      accepted, checkpointGeneration,
      allRegionHexes: accepted.regions.flatMap(region => region.hexes)
    };
  }

  function buildRegion({
    accepted, anchorHex, options = {}, checkpointGeneration = accepted.generation,
    startingGeneration = accepted.generation, action = 'add', recoverSea = true,
    requireClassicCandidate = action === 'add' && options.mode !== 'mythic'
  }: RegionCommandInput & {
    action?: RegionTrialProgress['action'];
    recoverSea?: boolean;
    requireClassicCandidate?: boolean;
  }) {
    if (requireClassicCandidate) {
      const reason = classicRegionAnchorRejection(anchorHex, accepted.regions, accepted.candidateHexes);
      if (reason) return { success: false as const, reason };
    }
    const context = regionContext(accepted, checkpointGeneration);
    const generation = cloneGenerationState(startingGeneration);
    // Draw a manual category once, before any trials, using the command's detached stream.
    const trialOptions = options.targetSize === undefined && options.sizeCategory !== undefined
      ? { ...options, targetSize: rollRegionSizeInCategory(options.sizeCategory, streamsFor(generation)) }
      : options;
    const result = runRegionTrials({
      anchor: anchorHex, terrain: accepted.hexTerrainByKey, candidates: accepted.candidateHexes,
      landHexes: context.allRegionHexes, rivers: accepted.rivers, recoverSea, action,
      attempt: (terrain, candidates) => prepareRegion(context, generation, anchorHex, trialOptions, terrain, candidates),
      onRecovery: (keys, reason) => generationLog.warning('Retrying generation with local sea reclamation', { keys, reason })
    }, generationProgress);
    if (result.success && requireClassicCandidate) {
      try {
        assertGeneratedIds(result.proposal.map);
      } catch (error) {
        if (!(error instanceof SaveValidationError)) throw error;
        return { success: false as const, reason: `invalid_generated_ids:${error.path}` };
      }
    }
    return result;
  }

  function buildTract({
    accepted, anchorHex, options = {}, checkpointGeneration = accepted.generation,
    startingGeneration = accepted.generation, forceCoastalSea = false
  }: RegionCommandInput & { forceCoastalSea?: boolean }) {
    return prepareFallbackTract(
      regionContext(accepted, checkpointGeneration), cloneGenerationState(startingGeneration),
      anchorHex, forceCoastalSea, options
    );
  }

  return { buildRegion, buildTract };
}
