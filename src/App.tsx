import {
  getRiversOnHexEdges, assignPointsOfInterestForRegion as assignPointsOfInterestForRegionImpl,
  hexHasRoadSegment, SECONDARY_POI_KIND_ORDER, assignPoiKindsForRegion
} from './regionPoi';
import {
  areHexesAdjacent, getRoadSegmentKeys, getRoadHexKeys, isLakeHex, isSeaHex,
  getRoadEndpointHexKeysImpl, getSettledMainRoadLimit
} from './regionRoadConnections';
import { createRegionRoadGenerator, getRegionCenterHexKeys } from './regionRoadGeneration';
import { getNonSolitarySeaHexKeys, mergeAdjacentLakeIds } from './regionWater';
import {
  candidateTouchesRoadEndpoint, getConnectedSeaComponent,
  getRiverSeaHeightViolation, getSeaEdgeKeysFromSeaKeys, getSeaVertexKeysFromSeaKeys,
  hexTouchesLake, seaHexTouchesRiverMouth
} from './regionShoreline';
import { getRegionSizeCategory, regionCenterCandidates } from './regionFootprint';
export { chooseRegionCenter, getRegionSizeCategory } from './regionFootprint';
import { createRegionTrialProgress } from './regionTrials';
import { createRegionCommand, type CoastalPreference, type GenerationOptions, type RegionConstructionProposal } from './regionConstruction';
import { getRegionByHexKey,
  type RiverSlopeDirection, type RiverSlopeInfo, type BiomeLandType, type CentralPoiKind,
  type PoiKind, type WaterPoiKind,
  type RegionHeightLevel, type AutomaticBiomeId, type BiomeId, type Region,
  type RiverStartMode, type RiverSector, type River, type RoadKind,
  type Road, type RiverCrossing, type RiverVertex,
  type HexTerrainData, normalizeRoadSegmentKey, randomInt, randomFrom,
  type MapSnapshot, getToponymEntities, getHexCornerPoints, getRiverEdgeKey,
  getRiverSectorFullnessByEdge, getRiverFallbackFullness, getNextLakeIdFromTerrain, edgeKey,
  getWaterPoiKindPool, getSharedHexEdgeVertexKeys, shuffleArray,
  getRiverCrossingFullnessByEdge, getRiverCrossingKey, reconcileRiverCrossings, cloneRoads
} from './regionDocument';
import {
  classicRegionAnchorRejection, getSeaHexKeys, getCandidateHexes as getCandidateHexesImpl, findFillableEnclosedEmptyAreas as scanRegionEnclosures,
  getFrontierCandidateHexes as regionGrowthFrontier, getHexNeighbors, growConnectedRegion,
  growFallbackTract, hexDistance, hexKey, isSameHex, NEIGHBOR_DIRECTIONS, parseHexKey, START_HEX, type AxialHex
} from './regionGrowth';
export { getGrowthCandidate, getHexNeighbors, weightedPickCandidate } from './regionGrowth';
import { automaticCrowsEnvironment, CROWS_ENVIRONMENTS, CROWS_ENVIRONMENT_ORDER, validCrowsEnvironmentByHex, type CrowsEnvironment, type CrowsEnvironmentByHex } from './crowsEnvironment';
import { CROWS_BUILDINGS, CROWS_SETTLEMENTS, EMPTY_CROWS_SETTLEMENTS, isCrowsSettlementKind, isCrowsStructureSite, rebindCrowsSettlements, rollCrowsPoint, starterCrowsSettlement, validCrowsSettlements, villageBeaconRadius, type CrowsSettlement, type CrowsSettlements } from './crowsSettlements';
import { CrowsVillageInfo } from './CrowsVillageInfo';
import { fillCornathWorld, type MapWorld } from './crowsWorld';
import { MapWorldInfo } from './MapWorldInfo';
import {clearVttMapDraft, discardVttLaunchDraft, findVttExpiredMap, finishVttMapEdit, forgetVttMap, isVttProfileLaunch, readVttLaunchDrafts, readVttMap, readVttMapDraft, readVttMapEdit, readVttRoom, readVttRoomMap, rememberVttLaunchDraft, rememberVttMap, stageVttMapEdit, vttDigest, vttRoomCacheKey, withVttMapEditLock, writeVttRoom, writeVttLaunchDraft, writeVttMap, writeVttMapDraft} from './vttMapCache';
import {assignDiscovery, type DiscoveryMap} from './poiDiscovery';
import {routeClearance} from './routeClearance';
import {refinedRouteBends} from './refinedRouteBends';
import {ends, roundedRoutes, svgPoints} from './routeBends';
import {FINE_HEX_WIDTH, finePoiLabel} from './oneMilePresentation';
import {prepareAutomaticSceneCandidate,automaticSceneFailureMessage,OneMileGeometryConflict} from './automaticOneMileScene';
import {addManualSmallLake,exactAutomaticLakeRollback,hasFullDrySupport,hasFullOneMileSupport,prepareSmallLakeSupport,rollSmallLakeFootprints,validateSmallLakeSupport,type SmallLakeLayer} from './smallLakes';
import {prepareAcceptedSmallLakeViews,prepareAutomaticSmallLakeBatch,prepareSmallLakeShore,type SmallLakeProtection} from './smallLakeShore';
import {OneMileArtwork} from './OneMileArtwork';
import {RefinedGeographyArtwork} from './RefinedGeographyArtwork';
import {normalizeRefinementRiverSource} from './geometryRefinementSource';
import {OneMilePanel,type FineDraft} from './OneMilePanel';
import {createDetailGrid,detailCellCenter,detailCellPolygon,worldToDetailCell,type DetailCell} from './detailGrid';
import {summarizeDetailCell} from './detailSummary';
import {detailFootprintHasOutline,detailFootprintWorldAnchor} from './detailSizes';
import {prepareRefinementLakeModes} from './geometryRefinementMouths';
import {prepareGeometryPlan,rebindGeometryRegionOwners,validateGeometryRefinementSource,type GeometrySourceValidationInput} from './geometryPlan';
import {prepareGeometryRefinementBoundary,geometryBoundaryHasValidClosure} from './geometryRefinementBoundary';
import {composeScopedDetailState} from './geometryRefinementState';
import {projectGeometryRefinementEdit,projectSplitGeometryRefinement,type GeometryScopeRemovalIntent} from './geometryRefinementScope';
import {parseDetail1StateV11,validateDetail1Document,detailAuthoredState,type Detail1State} from './detailModel';
import {buildDetailGeographyPreview,reconcileDetailGeography,validateDetailGeographyFootprints,detailSourcePixelToWorld,detailCrossingPoint,DetailRouteOutsideFootprint,type DetailRouteReplacement} from './detailGeography';
import {projectOneMile,oneMileCandidates,oneMileSourceOverlaps,chooseOneMileAnchor,parseFineCellEdits,prepareFineCellEdit,prepareFineCellLoss,type OneMileSource} from './oneMile';
import knaveCatalogData from './tags/knaveCatalogData';
import {emptyKnaveContent,fillKnaveContent,rerollKnaveContent,validateKnaveCatalog,knaveResultText,type KnaveCatalog,type KnaveFacts} from './tags/knave';
import {knaveLossValue,dropKnaveLoss,newKnaveLayer,setKnaveDifficulty,type Difficulty,type Discovery,validateKnaveLayer,remapKnavePois,knaveLosses,type KnaveLayer,type KnaveContext} from './knaveClassic';
import {detachCapital,hasCentralPoi,preparePoiMove,poiLocatorKey,type PoiLocator,assertPoiEditorNames,poiNameLocators,renamePoiEditorName,PoiMoveError,type EditorNames} from './manualPois';
import {migrateSeas,prepareSeaIdentity,withLegacySeas,type SeaRecord,type SeaChoices} from './seaIdentity';
import {parseWaterHex,prepareWaterGeometry,connectedWaterBody,waterKindAt,WaterEditError,compareWaterHexes,type WaterEdit,type WaterKind} from './manualWater';
import {prepareRegionGeometry,prepareRegionPoiIdentity,RegionEditError,type RegionEdit} from './manualRegions';
import { nextRegionId, prepareRegionSplits, regionNumber, type SplitRegionNumber } from './regionSplit';
import {prepareEditedRiverCrossings,validateEditedRiverDeltas,knownRiverEdgeFullness,manualDeltaMaximum} from './manualRiverDependencies';
import {buildManualRiverNetwork,solveManualRiverPath, type RiverEditingGeometry} from './manualRiverGeometry';
import {prepareRiverEdit,validateEditedRiverNetwork,rebuildRiverWaterSectors,rebuildRiverRegionSectors,validateRegionRiverHeights,resolveRiverFeatureEdits,type RiverEdit,type FeatureEdit,emptyRiverFeatures, migrateRiverEditing, validateRiverCounter, validateRiverFeatures, type RiverFeatures, type FeatureEligibility, type RiverEditContext, type EditableRiver} from './manualRivers';
import {emptyTags,findTag,ownerKey,tagKey,rollTag,editTag,validateTags,TagCapacityError,type TagState,type TagOwner} from './tags/engine';
import {mythicDefinitions,tagOwners,tagPolicy,reconcileTags,fillMythicTags} from './tags/mythic';
import {localizedTagText} from './tags/tagPresentation';
import {TagRow} from './tags/TagRow';
import {KnaveContentRow} from './tags/KnaveContentRow';
import {prepareRoadEdit, type RoadEdit} from './manualRoads';
import { type RandomStreams, type GenerationState, fallbackRandomStreams, poiRandomStreams, createGenerationState, cloneGenerationState, draw, streamsFor, toponymSeedFor, newWorldSeed, isUint32 } from './worldRandom';
import { validateSaveStructure, SaveValidationError, assertGeneratedIds } from './saveValidation';
import { installViewportRasterCache } from './rendering/viewportRasterCache';
import {assignWoodlandStyle,type WoodlandStyle} from './modes/woodlandStyle';
import {buildNaturalLakes} from './rendering/lakeGeometry';
import { Engraving, EngravingLoading } from './rendering/EngravedTerrain';
import { engravingFor, engravingUrl, type TerrainKind } from './rendering/engravingAssets';
import { terrainTextures } from './rendering/terrainBlend';
import { HEX_SIZE, toPixel, getHexPolygonPoints, hexPoints, getHexWidth } from './rendering/baseHexArtwork';
import * as vttGeometry from './rendering/baseHexArtwork';
import {isPlayerArchive, playerArchiveFrame, readPlayerArchive, type PlayerArchive} from './vttPlayerArchive';
import {createRoomArtwork, type RoomArtwork} from './rendering/vttMapArtwork';
import {ColorHexGrid} from './rendering/ColorHexGrid';
import {forestFamily} from './rendering/forestStyle';
import { MANUAL_BIOMES, manualBiome, type ManualBiomeId } from './rendering/manualBiomes';
import { WATER_PALETTE } from './rendering/terrainStyle';
import { validateKingdomLayers } from './modes/persistence';
import { findKingdomOrigin, kingdomHexes, kingdomKeys, connectionPath, distance, type Kingdom, type GenerationMode } from './modes/kingdoms';
import { modeRegionSize } from './modes/regionSize';
import { MYTHIC_POI, mythicPoiChoices, allocateKingdomPoi, type MythicPoi } from './modes/pointsOfInterest';
import { createObstacles, pairKey, type Obstacle } from './modes/obstacles';
import {prepareObstacleEdit,migrateLegacyObstacles,normalizeObstacleCounter,type ObstacleEdit,type EditableObstacle} from './manualObstacles';
import { kingdomBoundary } from './modes/kingdomBoundaries';
import { createGenerationLogger, type GenerationEvent } from './generationDiagnostics';
import { solveRiverNetwork, validateRiverNetwork, minimumLakeHexes, isFullness, type RiverNetwork as ModelNetwork, type RiverEdge as ModelEdge, type SolveResult as ModelSolveResult } from './riverModel/core';
import { type ReactNode, type ChangeEvent, type CSSProperties, type KeyboardEvent, type MouseEvent, type WheelEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  getOutgoingConnectorFullnessFromEndpoint,
  type RiverFullness
} from './riverFullness';
import { chooseRiverCrossingKind, type RiverCrossingKind } from './riverCrossings';
import { hasRiverRapids } from './riverRapids';
import { hasRiverWaterfall } from './riverWaterfalls';
import { getOnlyOutgoingRiversPreferredHeight } from './biomeHeight';
import { DEFAULT_TOPONYM_MODEL, isToponymRegistry, synchronizeToponyms, renameToponym, type ToponymEntity, type ToponymRegistry, type ToponymModelId, type ToponymKind } from './toponyms';

const generationLog = createGenerationLogger(typeof window !== 'undefined' ? window.location?.search : '');

// ===== ЛОКАЛЬНОЕ ПРОФИЛИРОВАНИЕ (безопасно для прода) =====
// Включается ТОЛЬКО при ?profile=1 в URL. По умолчанию выключено: __profiled
// возвращает функцию как есть (ноль накладных), таблица в консоль не печатается,
// у обычных пользователей ничего не появляется. Для замеров открыть страницу как
// localhost:5173/?profile=1 и генерировать регион — таблица снова печатается в F12.
const __PROFILE_ENABLED = typeof window !== 'undefined'
  && typeof window.location !== 'undefined'
  && new URLSearchParams(window.location.search).has('profile');
const __profileStats = new Map<string, { calls: number; totalMs: number }>();
function __profiled<T extends (...args: any[]) => any>(name: string, fn: T): T {
  if (!__PROFILE_ENABLED) return fn;
  return ((...args: any[]) => {
    const start = performance.now();
    try {
      return fn(...args);
    } finally {
      const elapsed = performance.now() - start;
      const entry = __profileStats.get(name) ?? { calls: 0, totalMs: 0 };
      entry.calls += 1;
      entry.totalMs += elapsed;
      __profileStats.set(name, entry);
    }
  }) as T;
}
const regionRoadGenerator = createRegionRoadGenerator(generationLog, __profiled);
const { generateRoadsForRegion, ensureRoadAdjacentTractPoiAndTrail } = regionRoadGenerator;

function __profileHit(name: string) {
  if (!__PROFILE_ENABLED) return;
  const entry = __profileStats.get(name) ?? { calls: 0, totalMs: 0 };
  entry.calls += 1;
  __profileStats.set(name, entry);
}
let __profileClickStart = 0;
function __profileBeginClick() {
  if (!__PROFILE_ENABLED) return;
  __profileStats.clear();
  __profileClickStart = performance.now();
  setTimeout(() => {
    const totalMs = performance.now() - __profileClickStart;
    const rows = Array.from(__profileStats.entries())
      .map(([name, { calls, totalMs: t }]) => ({
        'функция': name,
        'вызовов': calls,
        'сумма мс': Math.round(t * 100) / 100,
        'среднее мс': Math.round((t / Math.max(1, calls)) * 1000) / 1000
      }))
      .sort((a, b) => b['сумма мс'] - a['сумма мс']);
    console.log(`%c[PROFILE] Регион сгенерирован за ${Math.round(totalMs)} мс`, 'font-weight:bold;color:#2b6b9e;font-size:13px');
    console.table(rows);
  }, 0);
}
// ===== КОНЕЦ ВРЕМЕННОГО ПРОФИЛИРОВАНИЯ =====

// Яндекс Метрика: номер счётчика и безопасная отправка цели (reachGoal).
// window.ym приходит из сниппета в index.html. Если его нет (adblock,
// локальный запуск, счётчик ещё не прогрузился) — вызов молча игнорируется,
// чтобы аналитика никогда не могла уронить приложение.
const YM_COUNTER_ID = 110340124;

type YandexMetrikaFn = (counterId: number, action: string, ...rest: unknown[]) => void;

function trackGoal(goal: string): void {
  if (typeof window === 'undefined') return;
  const ym = (window as unknown as { ym?: YandexMetrikaFn }).ym;
  if (typeof ym === 'function') {
    ym(YM_COUNTER_ID, 'reachGoal', goal);
  }
}

type HexType = 'region' | 'candidate' | 'center';

type HexMeta = {
  regionId: number;
  isCenter: boolean;
  isAnchor: boolean;
};

type HexEdge = {
  from: RiverVertex;
  to: RiverVertex;
  neighborHex: AxialHex;
  edgeKey: string;
};

type RiverConfluence = {
  id: string;
  tributaryRiverId: number;
  mainRiverId: number;
  vertexKey: string;
};

type RiverConnectorSplit = {
  vertex: RiverVertex;
  upstreamFullness: RiverFullness;
  downstreamFullness: RiverFullness;
};
type LakeVertex = RiverVertex;

type Lake = {
  lakeId: number;
  hexes: AxialHex[];
  vertices: RiverVertex[];
};


type RiverConnectionType = 'start' | 'end';

type RiverConnection = {
  riverId: number;
  type: RiverConnectionType;
  vertex: RiverVertex;
};

type RiverEndpointTouch = {
  riverId: number;
  endpointType: RiverConnectionType;
  vertex: RiverVertex;
};

type VertexUsage = {
  vertex: RiverVertex;
  currentRegionCount: number;
  otherRegionCount: number;
  candidateCount: number;
};

type RiverHeightConstraint = {
  minHeight?: RegionHeightLevel;
  maxHeight?: RegionHeightLevel;
  preferredHeight?: RegionHeightLevel;
  reasons: string[];
};
type ChooseBiomeResult = {
  biomeId: BiomeId | null;
  reason?: 'river_height_constraint_failed';
};

const SQRT3 = Math.sqrt(3);
const SHOW_BIOME_EMOJI = true;
const REGION_CENTER_EMOJI = '★';
const CENTRAL_POI_DETAILS: Record<CentralPoiKind, { emoji: string; label: Record<Language, string> }> = {
  ...MYTHIC_POI,
  natural_place:{emoji:'◆',label:{ru:'Природное место',en:'Natural site'}},
  structure:{emoji:'▣',label:{ru:'Постройка',en:'Structure'}},
  dungeon:{emoji:'🕳️',label:{ru:'Подземелье',en:'Dungeon'}},
  capital: { emoji: '👑', label: { ru: 'Столица', en: 'Capital' } },
  city: { emoji: '🏰', label: { ru: 'Город', en: 'City' } },
  town: { emoji: '🏘️', label: { ru: 'Городок', en: 'Town' } },
  village: { emoji: '🛖', label: { ru: 'Деревня', en: 'Village' } },
  lair: { emoji: '🐾', label: { ru: 'Логово', en: 'Lair' } },
  ruins: { emoji: '🏚️', label: { ru: 'Руины', en: 'Ruins' } },
  cursed_place: { emoji: '☠️', label: { ru: 'Проклятое место', en: 'Cursed place' } },
  holy_place: { emoji: '✨', label: { ru: 'Святое место', en: 'Holy place' } }
};
const POI_DETAILS: Record<PoiKind, { emoji: string; label: Record<Language, string> }> = {
  ...CENTRAL_POI_DETAILS,
  dungeon: { emoji: '🕳️', label: { ru: 'Подземелье', en: 'Dungeon' } },
  camp: { emoji: '⛺', label: { ru: 'Лагерь', en: 'Camp' } },
  castle: { emoji: '🏯', label: { ru: 'Замок', en: 'Castle' } },
  pasture: { emoji: '🐑', label: { ru: 'Пастбище', en: 'Pasture' } },
  cave: { emoji: '🪨', label: { ru: 'Пещера', en: 'Cave' } },
  graveyard: { emoji: '🪦', label: { ru: 'Кладбище', en: 'Graveyard' } },
  fort: { emoji: '🛡️', label: { ru: 'Форт', en: 'Fort' } },
  hut: { emoji: '🏚️', label: { ru: 'Хижина', en: 'Hut' } },
  mine: { emoji: '⛏️', label: { ru: 'Рудник', en: 'Mine' } },
  obelisk: { emoji: '🗿', label: { ru: 'Обелиск', en: 'Obelisk' } },
  tavern: { emoji: '🍺', label: { ru: 'Таверна', en: 'Tavern' } },
  tower: { emoji: '🗼', label: { ru: 'Башня', en: 'Tower' } },
  portal: { emoji: '🌀', label: { ru: 'Портал', en: 'Portal' } },
  mill: { emoji: '🌾', label: { ru: 'Мельница', en: 'Mill' } },
  monastery: { emoji: '⛪', label: { ru: 'Монастырь', en: 'Monastery' } },
  farm: { emoji: '🚜', label: { ru: 'Ферма', en: 'Farm' } },
  statue: { emoji: '🗽', label: { ru: 'Статуя', en: 'Statue' } },
  stronghold: { emoji: '🏰', label: { ru: 'Крепость', en: 'Stronghold' } },
  brewery: { emoji: '🍻', label: { ru: 'Пивоварня', en: 'Brewery' } },
  distillery: { emoji: '🥃', label: { ru: 'Винокурня', en: 'Distillery' } },
  sawmill: { emoji: '🪚', label: { ru: 'Лесопилка', en: 'Sawmill' } },
  stone_quarry: { emoji: '⛏️', label: { ru: 'Каменоломня', en: 'Stone quarry' } },
  apiary: { emoji: '🐝', label: { ru: 'Пасека', en: 'Apiary' } },
  quarry: { emoji: '🚧', label: { ru: 'Карьер', en: 'Quarry' } }
};
const WILD_CENTRAL_POI_KINDS: CentralPoiKind[] = ['lair', 'ruins', 'cursed_place', 'holy_place'];
const WATER_POI_DETAILS: Record<WaterPoiKind, { emoji: string; label: Record<Language, string> }> = {
  whirlpool: { emoji: '🌀', label: { ru: 'Водоворот', en: 'Whirlpool' } },
  underwater_ruins: { emoji: '🏛️', label: { ru: 'Подводные руины', en: 'Underwater ruins' } },
  lair: { emoji: '🐉', label: { ru: 'Логово', en: 'Lair' } },
  rocks: { emoji: '🪨', label: { ru: 'Скалы', en: 'Rocks' } },
  underwater_cave: { emoji: '🕳️', label: { ru: 'Подводная пещера', en: 'Underwater cave' } },
  shipwreck: { emoji: '⛵', label: { ru: 'Кораблекрушение', en: 'Shipwreck' } }
};
const POI_EMOJI = '◆';
const WATER_COLOR = 'var(--water-color)';
// Море (прибрежные воды) — заметно темнее озёр и рек (BR-006).
const SEA_HEX_COLOR = '#2b6b9e';
const SEA_EMOJI = '🌊';
const MOBILE_LAYOUT_QUERY = '(max-width: 900px)';
const MIN_MAP_SCALE = 0.2;
const MAX_MAP_SCALE = 6;
const WHEEL_ZOOM_SENSITIVITY = 0.0015;
const TELEGRAM_URL = 'https://t.me/+npFQfQkVklo5Njky';
const YOUTUBE_URL = 'https://www.youtube.com/@Hex_Crawl';

// Разреженный слой ручных переопределений: отсутствие записи означает,
// что гекс отображает биом своего региона.
type HexBiomeOverrideByKey = Record<string, BiomeId>;

type Biome = {
  id: BiomeId;
  label: string;
  color: string;
  primaryEmoji: string;
  secondaryEmojis: string[];
  wildWeight: number;
  settledWeight: number;
  heightLevel: RegionHeightLevel;
};

const drawRoomMap = createRoomArtwork(vttGeometry, terrainTextures, engravingFor);

function VttPlayerArtwork({view, transform}: {view?: RoomArtwork; transform: string}) {
  const group = useRef<SVGGElement>(null);
  useEffect(() => {
    if (!group.current || !view) {
      group.current?.replaceChildren();
      return;
    }
    const {defs, layer} = drawRoomMap(view, {prefix: 'vtt-editor-', transform: ''});
    group.current.replaceChildren(defs, layer);
  }, [view]);
  return <g ref={group} transform={transform} pointerEvents="none" data-vtt-player-projection={view ? 'ready' : 'pending'} />;
}

const VTT_FOG_OPACITY = {current: 0, earlier: .24, unseen: .52, hidden: .7} as const;
type VttVisibilityStatus = keyof typeof VTT_FOG_OPACITY;
const vttPoiSourceIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const vttPoiVisibilityKey = (owner: string, icon: string | null) =>
  `poi:${owner}:${icon?.slice(icon.lastIndexOf('/') + 1).replace(/\.svg$/, '')}`;

type VttVisibilityMode = 'current' | 'remembered';
type VttRoomSnapshot = {visibilityMode?: VttVisibilityMode; schema: 1; position: AxialHex; revision: number; rotated: boolean; mapMode: string; history: string[]; mapVersion?: string; recovery?: Record<string, unknown>; backupSeal?: string};
type VttRestorePolicy = 'replace-all' | 'keep-newer';
type VttDetachedRecord = {kind: string; key: string; value: string | {ru: string; en: string}; pointIds?: string[]};
type VttMasterDocument = {snapshot: VttRoomSnapshot; save?: HexcrawlSaveData; detachedRecords?: VttDetachedRecord[]};
type VttMasterSave = {version: 1; masterKey: string; snapshot: VttRoomSnapshot};

function isVttSnapshot(value: unknown): value is VttRoomSnapshot {
  return isRecord(value) && value.schema === 1 && isRecord(value.position) &&
    Number.isSafeInteger(value.position.q) && Number.isSafeInteger(value.position.r) &&
    typeof value.revision === 'number' && Number.isSafeInteger(value.revision) && value.revision >= 0 &&
    typeof value.rotated === 'boolean' && typeof value.mapMode === 'string' &&
    ['classic', 'knave', 'crows', 'mythic'].includes(value.mapMode) &&
    (value.visibilityMode === undefined || value.visibilityMode === 'current' || value.visibilityMode === 'remembered') &&
    Array.isArray(value.history) && value.history.every(key => typeof key === 'string');
}

function isVttMasterSave(value: unknown): value is VttMasterSave {
  return isRecord(value) && value.version === 1 && typeof value.masterKey === 'string' &&
    /^[A-Za-z0-9_-]{32}$/.test(value.masterKey) && isVttSnapshot(value.snapshot) &&
    (value.snapshot.recovery === undefined || (isRecord(value.snapshot.recovery) && value.snapshot.recovery.version === 1 &&
      typeof value.snapshot.backupSeal === 'string' && /^[0-9a-f]{64}$/.test(value.snapshot.backupSeal)));
}

type HexcrawlSaveData = {
  schema: 'hexcrawl-map';
  version: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 15 | 16;
  generation?: GenerationState;
  savedAt: string;
  map: {
    physicalGrid?:Detail1State;
    world?: MapWorld;
    crowsSettlements?: CrowsSettlements;
    crowsEnvironmentByHex?: CrowsEnvironmentByHex;
    knave?: KnaveLayer;
    riverFeatures?: RiverFeatures;
    tags?: TagState;
    kingdoms?: Kingdom[];
    obstacles?: (Obstacle | EditableObstacle)[];
    regions: Region[];
    candidateHexes: AxialHex[];
    rivers: River[];
    roads: Road[];
    crossings: RiverCrossing[];
    seas?: SeaRecord[];
    nextSeaId?: number;
    editorNames?: EditorNames;
    poiDiscovery?: DiscoveryMap;
    vttPoiSourceIds?: Record<string, string>;
    gmNotesByHexKey?: Record<string, string>;
    terrainByHexKey: Record<string, HexTerrainData>;
    waterPoiByHexKey?: Record<string, WaterPoiKind>;
    biomeOverrideByHexKey?: HexBiomeOverrideByKey;
    toponyms?: { seed: number; model: ToponymModelId; names: ToponymRegistry };
  };
  counters: {
    nextLakeId: number;
    nextRoadId: number;
    nextRiverId?: number;
    nextObstacleId?: number;
  };
  ui: {
    generationMode?: GenerationMode;
    knaveEnabled?: boolean;
    crowsEnabled?: boolean;
    selectedHex: AxialHex | null;
    isMapRotated: boolean;
    mapScale: number;
  };
};

type ValidatedHexcrawlSaveData = HexcrawlSaveData & {
  map: HexcrawlSaveData['map'] & {
    seas?: SeaRecord[];
    nextSeaId?: number;
    editorNames?: EditorNames;
    gmNotesByHexKey?: Record<string, string>;
    terrainByHexKey: Record<string, HexTerrainData>;
    waterPoiByHexKey?: Record<string, WaterPoiKind>;
  };
};

const HEXCRAWL_SAVE_SCHEMA = 'hexcrawl-map';
const HEXCRAWL_SAVE_VERSION = 10;
const PNG_EXPORT_SCALE = 2;
const EXPORT_FILE_PREFIX = 'hexcrawl-map';

const SVG_EXPORT_STYLES = `
  svg { --water-color: #3ea2ff; background: #0c1423; }
  .hex { stroke:#617187; stroke-width:1; }
  .hex.center { stroke:#707f96; }
  .hex.candidate { fill:#4f5f72; stroke:#7f8ea3; cursor:pointer; stroke-dasharray:2 2; }
  .hex.click-prompt { stroke:#f7dc6f; stroke-width:2; }
  .click-prompt-label { fill:#fff7bf; stroke:#0c1423; stroke-width:3px; paint-order:stroke; font-size:12px; font-weight:800; pointer-events:none; }
  .hex-label { fill:#f4f8ff; font-size:11px; pointer-events:none; }
  .hex-coordinate-label { fill:#253247; font-size:7px; font-weight:700; letter-spacing:.02em; pointer-events:none; user-select:none; }
  .rivers-layer, .roads-layer, .river-debug-layer { pointer-events:none; }
  .river-polyline { fill:none; stroke:var(--water-color); stroke-linecap:round; stroke-linejoin:round; }
  .river-direction-arrow, .river-rapid-mark { stroke:var(--water-marks, #ffffff); stroke-width:1.2; stroke-linecap:round; }
  .river-waterfall { pointer-events:none; }
  .river-arrow-head { fill:var(--water-marks, #ffffff); }
  .road-line { stroke:#8b6a3f; stroke-width:3; stroke-linecap:round; }
  .road-line--ford { opacity:.42; }
  .trail-line { stroke:#8b6a3f; stroke-width:2.25; stroke-linecap:butt; stroke-dasharray:4.04145 4.04145; stroke-dashoffset:2.02073; }
  .trail-line--ford { stroke-dasharray:none; stroke-dashoffset:0; opacity:.42; }
  .bridge-rail { fill:none; stroke:#4f3922; stroke-width:1.1; stroke-linecap:round; stroke-linejoin:round; }
  .trail-ferry-mark { fill:none; stroke:#f6eed5; stroke-width:1.5; stroke-linecap:round; stroke-linejoin:round; }
  .dbg-node-all { fill:#a0a7b2; opacity:.85; }
  .dbg-node-boundary { fill:#ffd84a; }
  .dbg-node-candidate { fill:#57df63; }
  .dbg-first-segment { stroke:#c17cff; stroke-width:4; stroke-linecap:round; }
  .dbg-last-segment { stroke:#ff9f40; stroke-width:4; stroke-linecap:round; }
  .dbg-start { fill:#3f83ff; }
  .dbg-end { fill:#ff4b4b; }
  .dbg-river-id { fill:#ffffff; font-size:10px; }
  .dbg-lake-vertex { fill:#ff4d00; stroke:#2b1200; stroke-width:0.6; }
  .dbg-node-exterior { fill:#ff2a2a; opacity:0.95; }
  .dbg-node-central { fill:#9b59ff; opacity:0.95; }
  .dbg-node-neighbor-region { fill:#ff9a2a; opacity:0.95; }
`;


type Language = 'ru' | 'en';
/** Domain failures retain stable entity references without exposing internal
 * stage names as the user-facing explanation. No success/movement notice. */
function geometryCommandError(error:unknown,language:Language):string|null{
 const raw=error instanceof Error?error.message:String(error);
 if(!raw.startsWith('GEO2 '))return null;
 const ru=language==='ru';
 const cause=/budget|capacity/.test(raw)?(ru?'Не удалось завершить уточнение этой карты.':'This map could not be fully refined.')
  :/stale|fingerprint/.test(raw)?(ru?'Карта изменилась после подготовки уточнения.':'The map changed after refinement was prepared.')
  :/scoped_|boundary|closure/.test(raw)?(ru?'Не удалось согласовать географию на границе областей.':'Geography at the area boundary could not be reconciled.')
  :/poi|footprint/i.test(raw)?(ru?'Не удалось согласовать положение связанного объекта с берегом и дорогами.':'The linked place could not be reconciled with its bank and roads.')
  :/road|crossing/.test(raw)?(ru?'Не удалось согласовать дороги и переправы с берегами.':'Roads and crossings could not be reconciled with the banks.')
  :/mouth|lake|water/.test(raw)?(ru?'Не удалось согласовать устья рек с берегами водоёмов.':'River mouths could not be reconciled with the water shores.')
  :(ru?'Не удалось согласовать реки и связанные объекты.':'Rivers and linked places could not be reconciled.');
 const labels:Record<string,string>=ru?{river:'река',road:'дорога',lake:'озеро',POI:'объект'}:{river:'river',road:'road',lake:'lake',POI:'place'};
 const entities=[...new Set([...raw.matchAll(/\b(river|road|lake|POI):([\w:-]+)/g)].map(m=>`${labels[m[1]]} ${m[2]}`).concat([...raw.matchAll(/\bdetail-poi:\d+\b/g)].map(m=>`${labels.POI} ${m[0]}`)))].slice(0,3);
 return `${cause}${entities.length?` (${entities.join(', ')})`:''} ${ru?'Карта сохранена без изменений.':'Map unchanged.'}`;
}

const UI_TEXT = {
  ru: {
    languageName: 'Русский', switchLanguage: 'Switch to English', reset: 'Сбросить', regenerateRegion: 'Перегенерировать регион', deleteLastRegion: 'Удалить последний регион', export: 'Выгрузить', importJson: 'Загрузить JSON', debug: 'Отладка', controlsLabel: 'Управление картой', genParamsLabel: 'Параметры генерации', size: 'Размер', type: 'Тип', biome: 'Биом', coast: 'Берег', auto: 'Авто', settled: 'Освоенный', wild: 'Дикий', coastOption: 'Побережье', mainland: 'Материк', closeNotice: 'Закрыть уведомление', mapAria: 'Карта: перетаскивайте пальцем или мышью, стрелки клавиатуры перемещают область просмотра', rotateMap: 'Повернуть карту на 90 градусов', rotateMapTitle: 'Повернуть карту на 90°', unrotateMap: 'Вернуть исходный поворот карты', showTiles: 'Включить тайлы', showTilesTitle: 'Показывать гексы тайлами', hexesDisplay: 'Гексы', pointsDisplay: 'Точки интереса', iconsMode: 'Значки', showPoiEmojiTitle: 'Показывать точки интереса эмоджи', showPoiIconsTitle: 'Показывать точки интереса значками', tilesMode: 'Тайлы', emojiMode: 'Эмоджи', showEmoji: 'Включить эмоджи', showEmojiTitle: 'Показывать гексы эмоджи', hexCoordinatesMode: 'Координаты', showHexCoordinates: 'Показать координаты гексов', showHexCoordinatesTitle: 'Показать или скрыть координаты гексов', showPanel: 'Показать панель управления и информации', hidePanel: 'Скрыть панель управления и информации', startPrompt: 'Нажми на стартовый гекс', candidatePrompt: 'Выберите гекс-кандидат для добавления региона', selectedHexInfo: 'Информация о выбранном гексе', candidateForRegion: 'Кандидат для нового региона', noHexSelected: 'Гекс не выбран', lake: 'Озеро', settledRegion: 'Освоенный регион', wildArea: 'Дикая местность', centralPoi: 'Центральная точка интереса', poi: 'Точка интереса', addPoi: 'Добавить точку интереса', choosePoi: 'Выберите точку интереса', editPoi: 'Редактировать точку интереса', deletePoi: 'Удалить точку интереса', road: 'Дорога', trail: 'Тропа', nearby: 'Рядом:', river: 'Река', rapids: 'пороги', bridge: 'Мост', ferry: 'Переправа', ford: 'Брод', sea: 'Море', debugInfo: 'Отладочная информация', regions: 'Регионов', lastRegion: 'Последний регион', regionSize: 'Размер региона', height: 'Высота', targetSize: 'Целевой размер', finalSize: 'Фактический размер региона', poiCount: 'Точек интереса', selectedHex: 'Координаты гекса', selectedRegionHeight: 'Высота выбранного региона', selectedRegionSize: 'Размер выбранного региона', yes: 'да', no: 'нет', roadNumbers: 'Номера дорог', trailNumbers: 'Номера троп', regionPoiCount: 'Точек интереса в регионе', regionRoads: 'Дорог региона', regionTrails: 'Троп региона', regionRivers: 'Реки региона', riverSectors: 'Речные сектора:', sector: 'сектор', fullness: 'полноводность', confluences: 'Слияния:', flowsInto: 'впадает в', regionLakes: 'Озёра региона', selectRegionHex: 'Выберите региональный гекс.', noRiverInRegion: 'В выбранном регионе нет реки для подробной отладки.', pngExportError: 'Не удалось выгрузить PNG-файл.', jsonImportError: 'Не удалось загрузить JSON-файл.', youtubeLabel: 'YouTube канал', telegramLabel: 'Telegram канал', showHeaderLinks: 'Показать кнопки языка и соцсетей', hideHeaderLinks: 'Скрыть кнопки языка и соцсетей', editHexBiome: 'Изменить биом гекса', resetHexBiome: 'Сбросить биом гекса' },
  en: {
    languageName: 'English', switchLanguage: 'Переключить на русский', reset: 'Reset', regenerateRegion: 'Regenerate region', deleteLastRegion: 'Delete last region', export: 'Export', importJson: 'Load JSON', debug: 'Debug', controlsLabel: 'Map controls', genParamsLabel: 'Generation parameters', size: 'Size', type: 'Type', biome: 'Biome', coast: 'Coast', auto: 'Auto', settled: 'Settled', wild: 'Wild', coastOption: 'Coast', mainland: 'Mainland', closeNotice: 'Close notice', mapAria: 'Map: drag with touch or mouse; keyboard arrows move the viewport', rotateMap: 'Rotate map 90 degrees', rotateMapTitle: 'Rotate map 90°', unrotateMap: 'Restore original map rotation', showTiles: 'Show tiles', showTilesTitle: 'Show hexes as tiles', hexesDisplay: 'Hexes', pointsDisplay: 'Points of interest', iconsMode: 'Icons', showPoiEmojiTitle: 'Show points of interest as emoji', showPoiIconsTitle: 'Show points of interest as icons', tilesMode: 'Tiles', emojiMode: 'Emoji', showEmoji: 'Show emoji', showEmojiTitle: 'Show hexes as emoji', hexCoordinatesMode: 'Coordinates', showHexCoordinates: 'Show hex coordinates', showHexCoordinatesTitle: 'Show or hide hex coordinates', showPanel: 'Show controls and information panel', hidePanel: 'Hide controls and information panel', startPrompt: 'Click the starting hex', candidatePrompt: 'Select a candidate hex to add a region', selectedHexInfo: 'Selected hex information', candidateForRegion: 'Candidate for a new region', noHexSelected: 'No hex selected', lake: 'Lake', settledRegion: 'Settled region', wildArea: 'Wild area', centralPoi: 'Central point of interest', poi: 'Point of interest', addPoi: 'Add point of interest', choosePoi: 'Choose a point of interest', editPoi: 'Edit point of interest', deletePoi: 'Delete point of interest', road: 'Road', trail: 'Trail', nearby: 'Nearby:', river: 'River', rapids: 'rapids', bridge: 'Bridge', ferry: 'Ferry', ford: 'Ford', sea: 'Sea', debugInfo: 'Debug information', regions: 'Regions', lastRegion: 'Last region', regionSize: 'Region size', height: 'Height', targetSize: 'Target size', finalSize: 'Final region size', poiCount: 'Points of interest', selectedHex: 'Hex coordinates', selectedRegionHeight: 'Selected region height', selectedRegionSize: 'Selected region size', yes: 'yes', no: 'no', roadNumbers: 'Road numbers', trailNumbers: 'Trail numbers', regionPoiCount: 'Points of interest in region', regionRoads: 'Region roads', regionTrails: 'Region trails', regionRivers: 'Region rivers', riverSectors: 'River sectors:', sector: 'sector', fullness: 'fullness', confluences: 'Confluences:', flowsInto: 'flows into', regionLakes: 'Region lakes', selectRegionHex: 'Select a region hex.', noRiverInRegion: 'The selected region has no river for detailed debugging.', pngExportError: 'Failed to export PNG file.', jsonImportError: 'Failed to load JSON file.', youtubeLabel: 'YouTube channel', telegramLabel: 'Telegram channel', showHeaderLinks: 'Show language and social buttons', hideHeaderLinks: 'Hide language and social buttons', editHexBiome: 'Edit hex biome', resetHexBiome: 'Reset hex biome' }
} as const;

const SIZE_LABELS: Record<Language, Record<Region['sizeCategory'], string>> = {
  ru: { tract: 'Урочище', locality: 'Местность', small_region: 'Малый регион', region: 'Регион', large_region: 'Большой регион', land: 'Край', vast_land: 'Обширный край' },
  en: { tract: 'Tract', locality: 'Locality', small_region: 'Small region', region: 'Region', large_region: 'Large region', land: 'Land', vast_land: 'Vast land' }
};

const BIOME_LABELS_EN: Record<AutomaticBiomeId, string> = {
  plain_deciduous_forest: 'Lowland deciduous forest', plain_mixed_forest: 'Lowland mixed forest', plain_coniferous_forest: 'Lowland coniferous forest', deciduous_forested_hills: 'Deciduous forested hills', mixed_forested_hills: 'Mixed forested hills', coniferous_forested_hills: 'Coniferous forested hills', open_hills: 'Open hills', coniferous_mountain_forest: 'Coniferous mountain forest', mixed_mountain_forest: 'Mixed mountain forest', deciduous_mountain_forest: 'Deciduous mountain forest', mountains: 'Mountains', open_plains: 'Open plains', swamp_forest: 'Swamp forest', swamp: 'Swamp', hilly_woodland: 'Hilly woodland', mountain_woodland: 'Mountain woodland', deciduous_woodland: 'Deciduous woodland', mixed_woodland: 'Mixed woodland', coniferous_woodland: 'Coniferous woodland', semi_desert: 'Semi-desert', dead_forest: 'Dead forest', dead_woodland: 'Dead woodland', dead_forested_hills: 'Dead forested hills', dead_mountain_forest: 'Dead mountain forest'
};

function getBiomeLabel(biomeId: BiomeId, language: Language): string {
  const manual = manualBiome(biomeId);
  if (manual) return manual[language];
  return language === 'en' ? BIOME_LABELS_EN[biomeId as AutomaticBiomeId] : BIOMES[biomeId].label;
}

function getPoiSvgHref(kind?: CentralPoiKind | PoiKind | WaterPoiKind, water = false): string {
  if (kind && kind in MYTHIC_POI) kind = MYTHIC_POI[kind as MythicPoi].icon as PoiKind;
  return kind ? `/poi/v2/${water ? 'water' : 'land'}/${kind}.svg` : '/poi/v2/unknown.svg';
}

function translateCoastNotice(message: string, language: Language): string {
  return message;
}

const AUTOMATIC_BIOMES: Record<AutomaticBiomeId, Biome> = {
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
const BIOMES: Record<BiomeId, Biome> = {
  ...AUTOMATIC_BIOMES,
  ...Object.fromEntries(Object.entries(MANUAL_BIOMES).map(([key, biome]) => {
    const id = key as ManualBiomeId;
    return [id, {
      id, label: biome.ru, color: engravingFor(id)!.color, heightLevel: biome.height,
      primaryEmoji: biome.emoji, secondaryEmojis: [...biome.secondaryEmojis],
      wildWeight: 0, settledWeight: 0,
    } satisfies Biome];
  })) as Record<ManualBiomeId, Biome>,
};

const FALLBACK_BIOME_ID: BiomeId = 'plain_deciduous_forest';
const FALLBACK_SETTLED_BIOME_ID: BiomeId = 'open_plains';
const FALLBACK_WILD_BIOME_ID: BiomeId = 'plain_deciduous_forest';
const START_PROMPT_HEX_SCALE = 1.45;
const START_PROMPT_HEX_PADDING = HEX_SIZE * (START_PROMPT_HEX_SCALE - 1);
const CLICK_PROMPT_INTERVAL_MS = 5000;
const CLICK_PROMPT_LABEL = 'Click Me!';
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

function normalizeEdgeKey(hexA: AxialHex, hexB: AxialHex): string {
  const a = hexKey(hexA);
  const b = hexKey(hexB);
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}
function pruneRoadsToRegionHexes(roads: Road[], regions: Region[]): Road[] {
  const regionHexKeys = new Set(regions.flatMap((region) => region.hexes.map(hexKey)));
  return roads
    .map((road) => ({
      ...road,
      segments: road.segments.filter((segment) => regionHexKeys.has(hexKey(segment.from)) && regionHexKeys.has(hexKey(segment.to)))
    }))
    .filter((road) => road.segments.length > 0);
}
function removeSeaOverridesForCandidateHexes(
  hexTerrainByKey: Map<string, HexTerrainData>,
  candidateHexes: AxialHex[]
): Map<string, HexTerrainData> {
  if (candidateHexes.length === 0) return hexTerrainByKey;
  let next: Map<string, HexTerrainData> | null = null;
  for (const candidateHex of candidateHexes) {
    const key = hexKey(candidateHex);
    if (hexTerrainByKey.get(key)?.terrainOverride !== 'sea') continue;
    if (!next) next = new Map(hexTerrainByKey);
    next.delete(key);
  }
  return next ?? hexTerrainByKey;
}
// Расстояние В ТАЙЛАХ (число гексов) от центра карты по гексовой метрике.
function hexDistanceFromCenter(hex: AxialHex): number {
  return (Math.abs(hex.q) + Math.abs(hex.q + hex.r) + Math.abs(hex.r)) / 2;
}

function getHexCoordinateLabelLayout(cx: number, cy: number, sourceHeight: number, isRotated: boolean) {
  const points = getHexPolygonPoints(cx, cy, HEX_SIZE);

  // When the map is rotated, keep labels aligned with the bottom edge of each
  // individual rotated hex rather than with the overall map viewport.
  if (isRotated) {
    const rotatedPoints = points.map((point) => rotateMapPoint(point.x, point.y, sourceHeight));
    const edgeCandidates = rotatedPoints.map((point, index) => {
      const nextPoint = rotatedPoints[(index + 1) % rotatedPoints.length];
      return {
        x: (point.x + nextPoint.x) / 2,
        y: (point.y + nextPoint.y) / 2
      };
    });
    const bottomEdge = edgeCandidates.reduce((lowest, edge) => (edge.y > lowest.y ? edge : lowest), edgeCandidates[0]);
    return { x: bottomEdge.x, y: bottomEdge.y - HEX_SIZE * 0.14, angle: 0 };
  }

  // In the default orientation, place the label parallel to the lower-right edge
  // of the flat-top hex. The p1→p2 edge is angled at 150°/-30° in screen
  // coordinates, so use -30° for a readable left-to-right baseline.
  const lowerRightStart = points[1];
  const lowerRightEnd = points[2];
  const edgeMidpoint = {
    x: (lowerRightStart.x + lowerRightEnd.x) / 2,
    y: (lowerRightStart.y + lowerRightEnd.y) / 2
  };
  const inwardOffset = HEX_SIZE * 0.12;
  const inwardVector = {
    x: (cx - edgeMidpoint.x) / (HEX_SIZE * 0.5),
    y: (cy - edgeMidpoint.y) / (HEX_SIZE * 0.5)
  };
  return {
    x: edgeMidpoint.x + inwardVector.x * inwardOffset,
    y: edgeMidpoint.y + inwardVector.y * inwardOffset,
    angle: -30
  };
}


function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAxialHex(value: unknown): value is AxialHex {
  return isRecord(value) && typeof value.q === 'number' && Number.isFinite(value.q) && typeof value.r === 'number' && Number.isFinite(value.r);
}

function isCentralPoiKind(value: unknown): value is CentralPoiKind {
  return typeof value === 'string' && value in CENTRAL_POI_DETAILS;
}

function isPoiKind(value: unknown): value is PoiKind {
  return typeof value === 'string' && value in POI_DETAILS;
}

function isWaterPoiKind(value: unknown): value is WaterPoiKind {
  return typeof value === 'string' && value in WATER_POI_DETAILS;
}

function isBiomeId(value: unknown): value is BiomeId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(BIOMES, value);
}

function isHexTerrainData(value: unknown): value is HexTerrainData {
  if (!isRecord(value)) return false;
  const terrainOverride = value.terrainOverride;
  const lakeId = value.lakeId;
  return (
    (terrainOverride === undefined || terrainOverride === 'lake' || terrainOverride === 'sea') &&
    (lakeId === undefined || (typeof lakeId === 'number' && Number.isFinite(lakeId)))
  );
}

function isRiverCrossing(value: unknown): value is RiverCrossing {
  if (!isRecord(value)) return false;
  return typeof value.key === 'string'
    && typeof value.roadId === 'number'
    && typeof value.roadSegmentKey === 'string'
    && typeof value.riverId === 'number'
    && typeof value.riverEdgeKey === 'string'
    && (value.kind === 'bridge' || value.kind === 'ferry' || value.kind === 'ford');
}

function assertHexcrawlSaveData(value: unknown): asserts value is ValidatedHexcrawlSaveData {
  validateSaveStructure(value, {
    biome: v => typeof v === 'string' && Object.prototype.hasOwnProperty.call(BIOMES, v),
    poi: v => typeof v === 'string' && Object.prototype.hasOwnProperty.call(POI_DETAILS, v),
    centralPoi: v => typeof v === 'string' && Object.prototype.hasOwnProperty.call(CENTRAL_POI_DETAILS, v),
    waterPoi: v => typeof v === 'string' && Object.prototype.hasOwnProperty.call(WATER_POI_DETAILS, v),
    names: isToponymRegistry, toponymModel: DEFAULT_TOPONYM_MODEL,
    kingdoms: (map, version) => validateKingdomLayers(map, getHexEdgeKeys, version >= 5)
  });
  const data=value as HexcrawlSaveData;
  if (data.map.vttPoiSourceIds !== undefined) {
    const ids = data.map.vttPoiSourceIds;
    const live = poiNameLocators({regions:data.map.regions, waterPoiByKey:new Map(Object.entries(data.map.waterPoiByHexKey??{}))});
    if (!isRecord(ids) || Array.isArray(ids) || Object.entries(ids).some(([key, id]) =>
      !live.has(key) || typeof id !== 'string' || !vttPoiSourceIdPattern.test(id)) ||
      new Set(Object.values(ids)).size !== Object.keys(ids).length) {
      throw new SaveValidationError('map.vttPoiSourceIds', 'invalid or missing point identity');
    }
  }
  if (data.map.crowsEnvironmentByHex !== undefined && !validCrowsEnvironmentByHex(data.map.crowsEnvironmentByHex,
    actualHexKeys({regions:data.map.regions,hexTerrainByKey:new Map(Object.entries(data.map.terrainByHexKey))}))) {
    throw new SaveValidationError('map.crowsEnvironmentByHex','invalid environment trait or missing hex');
  }
  if (data.map.crowsSettlements !== undefined && !validCrowsSettlements(data.map.crowsSettlements,
    crowsLandPoiKinds({regions:data.map.regions, hexTerrainByKey:new Map(Object.entries(data.map.terrainByHexKey))}))) {
    throw new SaveValidationError('map.crowsSettlements', 'invalid settlement owner, prosperity or building');
  }
  if (data.map.poiDiscovery !== undefined) {
    const live = poiNameLocators({regions:data.map.regions, waterPoiByKey:new Map(Object.entries(data.map.waterPoiByHexKey??{}))});
    if (!isRecord(data.map.poiDiscovery) || Array.isArray(data.map.poiDiscovery) || Object.entries(data.map.poiDiscovery).some(([key, mode]) =>
      !live.has(key) || !['passage','exploration','interaction'].includes(mode))) throw new SaveValidationError('map.poiDiscovery','invalid mode or missing place');
  }
  try{validateImportedOneMile(data);}catch(error){throw new SaveValidationError('map.physicalGrid',error instanceof Error?error.message:'invalid physical grid');}
  try{validateKnaveLayer(data.map.knave,knaveMapContext({regions:data.map.regions,hexTerrainByKey:new Map(Object.entries(data.map.terrainByHexKey)),waterPoiByKey:new Map(Object.entries(data.map.waterPoiByHexKey??{}))}),data.version,data.ui.generationMode??'classic');}catch{throw new SaveValidationError('map.knave','invalid profile or annotations');}
  if(data.version>=8)try{assertEditorNames({...data.map,seas:data.version>=9?data.map.seas:[],obstacles:(data.map.obstacles??[]) as EditableObstacle[],hexTerrainByKey:new Map(Object.entries(data.map.terrainByHexKey)),waterPoiByKey:new Map(Object.entries(data.map.waterPoiByHexKey??{})),riverFeatures:data.map.riverFeatures??emptyRiverFeatures(),editorNames:data.map.editorNames===undefined?{}:data.map.editorNames});}catch{throw new SaveValidationError('map.editorNames','invalid or dangling authored object name');}
  if(data.version>=7)try{validateMapRiverFeatures(data.map.riverFeatures,data.map.rivers,data.map.regions,new Map(Object.entries(data.map.terrainByHexKey)),data.map.crossings);}catch{throw new SaveValidationError('map.riverFeatures','invalid or ineligible river feature');}
  if(data.map.tags!==undefined)try{validateTags(data.map.tags,new Set(tagOwners({regions:data.map.regions,rivers:data.map.rivers,hexTerrainByKey:new Map(Object.entries(data.map.terrainByHexKey))}).keys()),mythicDefinitions);}catch{throw new SaveValidationError('map.tags','invalid tag data');}
}



// Structural validation runs before this transformation. Keep it local to
// import so editor transactions never rewrite existing region ownership.
function splitImportedRegions(data: ValidatedHexcrawlSaveData): ValidatedHexcrawlSaveData {
  const map=data.map;
  const plans=prepareRegionSplits(map.regions);
  if (!plans.size) return data;

  const terrain=new Map(Object.entries(map.terrainByHexKey));
  const regions=map.regions.flatMap(region=>{
    const plan=plans.get(region.id);
    if (!plan) return [region];
    return plan.parts.map(part=>{
      const primary=part.id===region.id;
      // Plan hexes are already in ascending coordinate order. The first
      // highest-neighbour candidate is deterministic and consumes no RNG.
      const fallback=regionCenterCandidates(part.hexes)[0];
      const owns=(hex: AxialHex)=>plan.byHex.get(hexKey(hex))===part.id;
      const pointsOfInterest=region.pointsOfInterest.filter(owns);
      const pointOfInterestKinds=region.pointOfInterestKinds && Object.fromEntries(
        Object.entries(region.pointOfInterestKinds).filter(([key])=>plan.byHex.get(key)===part.id)
      );
      const size=getRegionSizeCategory(part.hexes.length);
      return {
        ...region,...part,...size,
        centerHex: primary ? region.centerHex : fallback,
        anchorHex: owns(region.anchorHex) ? region.anchorHex : fallback,
        targetSize: part.hexes.length,
        finalSize: part.hexes.length,
        isCoastal: part.hexes.some(hex=>[hex,...getHexNeighbors(hex)].some(h=>waterKindAt(terrain,hexKey(h))==='sea')),
        isTract: hasCentralPoi(region)&&primary ? false : size.sizeCategory==='tract',
        pointsOfInterest,pointOfInterestKinds,
        centralPoiKind: primary ? region.centralPoiKind : undefined,
        suppressCentralPoi: primary ? region.suppressCentralPoi : true,
        riverSlope: undefined
      };
    });
  });

  const atHex=(key: string, owner: number)=>plans.get(owner)?.byHex.get(key)??owner;
  const alias=(key: string)=>{
    const match=/^(poi|settlement):(\d+):(-?\d+,-?\d+)$/.exec(key);
    return match ? `${match[1]}:${atHex(match[3],Number(match[2]))}:${match[3]}` : key;
  };
  const rekey=<T,>(record: Record<string,T>, path: string, keyFor=alias): Record<string,T>=>{
    const entries=Object.entries(record).map(([key,value])=>[keyFor(key),value] as const);
    if (new Set(entries.map(([key])=>key)).size!==entries.length) {
      throw new SaveValidationError(path,'duplicate reference after splitting region');
    }
    return Object.fromEntries(entries);
  };
  const originalNames=map.toponyms?.names??{};
  const seed=map.toponyms?.seed??legacyToponymSeed(map.regions);
  const stableNames=synchronizeToponyms(originalNames,getToponymEntities(map.regions,map.rivers,terrain),seed);
  const names=rekey({...stableNames,...originalNames},'map.toponyms.names');
  for (const [id,plan] of plans) {
    const name=names[`region:${id}`];
    for (const part of plan.parts.slice(1)) {
      const suffix=` (${regionNumber(part)})`;
      const withSuffix=(value: string)=>value.slice(0,80-suffix.length).replace(/[\uD800-\uDBFF]$/u,'')+suffix;
      names[`region:${part.id}`]={...name,ru:withSuffix(name.ru),en:withSuffix(name.en)};
    }
  }
  const roads=map.roads.map(road=>{
    const start=road.segments[0]?.from;
    return plans.has(road.regionId) && start ? {...road,regionId:atHex(hexKey(start),road.regionId)} : road;
  });
  const geography=new Map([...plans].map(([id,{parts}])=>[id,parts.map(part=>({
    id:part.id,vertices:getRegionVertexKeys(part.hexes),edges:new Set(part.hexes.flatMap(hex=>[...getHexEdgeKeys(hex)]))
  }))]));
  const rivers=map.rivers.map((river, riverIndex)=>{
    const parts=geography.get(river.regionId);
    const start=river.vertexPath[0]?.key;
    const regionId=(start && parts?.find(part=>part.vertices.has(start))?.id)||river.regionId;
    const sectors=river.sectors.map((sector, sectorIndex)=>{
      // Resolve the legacy fallback before changing the owner of the river.
      const oldOwner=sector.assignedRegionId??river.regionId;
      const parts=geography.get(oldOwner);
      if (!parts) return sector;
      const part=sector.edgeKeys.length
        ? parts.find(candidate=>sector.edgeKeys.every(edge=>candidate.edges.has(edge)))
        : parts.find(candidate=>candidate.id===oldOwner);
      if (!part) {
        throw new SaveValidationError(`map.rivers[${riverIndex}].sectors[${sectorIndex}].assignedRegionId`,
          `no part of region ${oldOwner} supports river ${river.id} sector ${sector.id}`);
      }
      return sector.assignedRegionId===undefined && part.id===regionId
        ? sector : {...sector,assignedRegionId:part.id};
    });
    return {...river,regionId,sectors};
  });
  const kingdoms=map.kingdoms?.map(kingdom=>({...kingdom,regionIds:kingdom.regionIds.flatMap(id=>plans.get(id)?.parts.map(part=>part.id)??[id])}));
  const tags=map.tags && {
    ...map.tags,
    instances:map.tags.instances.map(tag=>tag.owner.kind==='poi'
      ? {...tag,owner:{...tag.owner,regionId:atHex(tag.owner.hexKey,tag.owner.regionId)}} : tag),
    rollCounters:rekey(map.tags.rollCounters,'map.tags.rollCounters', key=>{
      // Counter keys are stored as owner|definition|slot. Keep the entire suffix.
      const separator=key.indexOf('|');
      return alias(key.slice(0,separator))+key.slice(separator);
    })
  };
  const knave=map.knave && {
    ...map.knave,
    discoveryByPoi:rekey(map.knave.discoveryByPoi,'map.knave.discoveryByPoi'),
    ...(map.knave.content?{content:{
      ...map.knave.content,
      byPoi:rekey(map.knave.content.byPoi,'map.knave.content.byPoi'),
      rollCounters:rekey(map.knave.content.rollCounters,'map.knave.content.rollCounters')
    }}:{})
  };
  const remapDetail=(state: Detail1State): Detail1State=>{
    const identities=state.poiIdentities;
    return {...state,
      ...(identities?{poiIdentities:{...identities,byLegacyRef:rekey(identities.byLegacyRef,'map.physicalGrid.poiIdentities')}}:{}),
      poiFootprints:state.poiFootprints.map(footprint=>({...footprint,legacyRef:footprint.legacyRef===null?null:alias(footprint.legacyRef)})),
      ...(state.globalAuthoredState?{globalAuthoredState:remapDetail(state.globalAuthoredState)}:{})
    };
  };
  const imported:ValidatedHexcrawlSaveData={...data,map:{...map,regions,roads,rivers,kingdoms,tags,knave,
    physicalGrid:map.physicalGrid && remapDetail(map.physicalGrid),
    poiDiscovery:map.poiDiscovery && rekey(map.poiDiscovery,'map.poiDiscovery'),
    vttPoiSourceIds:map.vttPoiSourceIds && rekey(map.vttPoiSourceIds,'map.vttPoiSourceIds'),
    crowsSettlements:map.crowsSettlements && {...map.crowsSettlements,
      byPoi:rekey(map.crowsSettlements.byPoi,'map.crowsSettlements.byPoi'),
      standaloneByPoi:map.crowsSettlements.standaloneByPoi && rekey(map.crowsSettlements.standaloneByPoi,'map.crowsSettlements.standaloneByPoi')},
    editorNames:map.editorNames && rekey(map.editorNames,'map.editorNames'),
    toponyms:{seed,model:DEFAULT_TOPONYM_MODEL,names}
  }};
  const state=imported.map.physicalGrid;
  if (state?.geometryRefinement) {
    try {
      const accepted=state.geometryRefinement;
      const sourceState=structuredClone(remapDetail(accepted.sourceState));
      let input:GeometrySourceValidationInput=refinementSourceInput(importedOneMileMap(imported),state,accepted.riverPlan);
      if (state.globalAuthoredState) {
        const parts=new Map([...plans].map(([id,plan])=>[id,plan.parts.map(part=>part.id)]));
        const scoped=projectSplitGeometryRefinement(input,{...accepted,sourceState},parts,alias);
        if (scoped.status==='error') throw Error(`${scoped.code}: ${scoped.refs.join(', ')}`);
        input=scoped.input;
      }
      imported.map.physicalGrid={...state,geometryRefinement:rebindGeometryRegionOwners(input,accepted,sourceState)};
    } catch (error) {
      throw new SaveValidationError('map.physicalGrid.geometryRefinement',isRecord(error)&&typeof error.message==='string'?error.message:'invalid refinement');
    }
  }
  return imported;
}

function riverSourceKey(river: River): string | undefined {
  return river.deltaParentRiverId === undefined ? river.vertexPath[0]?.key : undefined;
}

function riverFeatureEligibility(rivers:River[],regions:Region[],terrain:Map<string,HexTerrainData>,crossings:RiverCrossing[]):FeatureEligibility{
  const hidden=new Set([...getLakeEdgeKeys(regions.flatMap(r=>r.hexes),terrain),...getSeaEdgeKeys(terrain)]);
  const crossingEdges=new Set(crossings.map(c=>c.riverEdgeKey));
  const starts=new Set(rivers.map(riverSourceKey));
  const confluences=new Set(getRiverConfluences(rivers).map(c=>c.vertexKey));
  const lake=new Set(getLakeVertices(regions.flatMap(r=>r.hexes),terrain).map(v=>v.key));
  const sea=getSeaVertexKeysFromSeaKeys(getSeaHexKeys(terrain));
  const edges=new Map(rivers.map(r=>[r.id,new Set(r.vertexPath.slice(1).map((v,i)=>edgeKey(r.vertexPath[i],v)))]));
  const visibleVertices=new Set(rivers.flatMap(r=>r.vertexPath.slice(1).flatMap((v,i)=>hidden.has(edgeKey(r.vertexPath[i],v))?[]:[v.key,r.vertexPath[i].key])));
  return {rapid:(id,key)=>!!edges.get(id)?.has(key)&&!hidden.has(key)&&!crossingEdges.has(key),
    waterfall:key=>visibleVertices.has(key)&&!starts.has(key)&&!confluences.has(key)&&!lake.has(key)&&!sea.has(key)};
}
/** Detached E5 physical/numeric context. Crossings/delta/feature dependency
 * preparation is deliberately supplied by the final edit transaction, not a no-op
 * callback masquerading as complete acceptance. */
function buildManualRiverGeometryContext(map:Pick<MapSnapshot,'regions'|'rivers'|'hexTerrainByKey'>&Partial<Pick<MapSnapshot,'obstacles'>>):Pick<RiverEditContext,'vertex'|'edgeOwners'|'blocked'|'event'|'reason'|'network'|'solvePath'>&{geometry:RiverEditingGeometry}{
  const all=map.regions.flatMap(r=>r.hexes),graph=buildRiverGraphForRegion(all,all,getCandidateHexes(all,getSeaHexKeys(map.hexTerrainByKey)));
  const edgeOwners=new Map<string,number[]>();
  for(const region of map.regions)for(const hex of region.hexes)for(const key of getHexEdgeKeys(hex)){
    const owners=edgeOwners.get(key)??[];if(!owners.includes(region.id))owners.push(region.id);edgeOwners.set(key,owners);
  }
  for(const owners of edgeOwners.values())owners.sort((a,b)=>a-b);
  const lakeByVertex=new Map<string,string>(),lakeHexes=new Map<string,Set<string>>();
  for(const lake of getLakesForRegions(map.regions,map.hexTerrainByKey)){
    const id=`lake:${lake.lakeId}`,keys=lakeHexes.get(id)??new Set<string>();
    for(const h of lake.hexes)keys.add(hexKey(h));lakeHexes.set(id,keys);
    for(const v of lake.vertices)lakeByVertex.set(v.key,id);
  }
  const geometry:RiverEditingGeometry={vertices:graph.nodes,edgeOwners,heights:new Map(map.regions.map(r=>[r.id,r.heightLevel])),lakeByVertex,
    lakeHexCount:new Map([...lakeHexes].map(([id,keys])=>[id,keys.size])),seaVertices:getSeaVertexKeysFromSeaKeys(getSeaHexKeys(map.hexTerrainByKey)),
    openVertices:new Set([...graph.nodes.values()].filter(v=>v.isCandidateBoundaryVertex).map(v=>v.key))};
  const network=(rivers:EditableRiver[])=>buildManualRiverNetwork(rivers,geometry);
  const blocked=new Set([...getSeaEdgeKeys(map.hexTerrainByKey),...(map.obstacles??[]).map(o=>o.edgeKey)]);
  const boundaries=getRegionBoundaryVertexKeys(map.regions);
  const confluence=(key:string,rivers:readonly EditableRiver[])=>{
    const main=rivers.filter(r=>r.deltaParentRiverId===undefined);
    let incoming=0,outgoing=0;
    for(const r of main)for(let i=1;i<r.vertexPath.length;i++){
      if(r.vertexPath[i].key===key)incoming++;if(r.vertexPath[i-1].key===key)outgoing++;
    }
    return incoming===2&&outgoing===1;
  };
  return {geometry,solvePath:(before,river,path,fixed)=>solveManualRiverPath(before,river,path,fixed,geometry),vertex:key=>geometry.vertices.get(key),edgeOwners:key=>edgeOwners.get(key)??[],blocked:key=>blocked.has(key),network,
    event:(key,rivers)=>lakeByVertex.has(key)||geometry.seaVertices.has(key)||confluence(key,rivers),
    reason:(key,start,endpoint,river)=>start&&endpoint&&river.deltaParentRiverId!==undefined?'split':lakeByVertex.has(key)?'lake':confluence(key,[...map.rivers.filter(r=>r.id!==river.id),river])?'river_confluence':endpoint?(start?'river_start':'river_end'):boundaries.has(key)?'region_boundary':'split'};
}
class RiverFeatureConflict extends Error {
  constructor(readonly featureCode:string){super('Ручная отметка реки конфликтует с изменением. Снимите отметку или измените действие.');this.name='RiverFeatureConflict';}
}
function validateMapRiverFeatures(features:unknown,rivers:River[],regions:Region[],terrain:Map<string,HexTerrainData>,crossings:RiverCrossing[]):void{
  let eligibility:FeatureEligibility|undefined;
  const current=()=>eligibility??(eligibility=riverFeatureEligibility(rivers,regions,terrain,crossings));
  try {validateRiverFeatures(features,rivers,{rapid:(id,key)=>current().rapid(id,key),waterfall:key=>current().waterfall(key)});}
  catch(error){if(error instanceof Error&&['ineligible_rapid','ineligible_waterfall'].includes(error.message))throw new RiverFeatureConflict(error.message);throw error;}
}
function retainPoiNames(map:EditorObjectMap & {editorNames:EditorNames},current:EditorNames):EditorNames{
  const retained=Object.fromEntries(Object.entries(current).filter(([key])=>!key.startsWith('sea:')));
  const names={...(map.editorNames??{}),...retained};assertEditorNames({...map,editorNames:names});return names;
}
function currentClassicRerollRiverFeatures(checkpoint: MapSnapshot, current: MapSnapshot): RiverFeatures {
  const previous = checkpoint.riverFeatures ?? emptyRiverFeatures();
  const live = current.riverFeatures;
  if (!previous.rapids.length && !previous.waterfalls.length && !live.rapids.length && !live.waterfalls.length) return previous;

  const replaced = current.regions[current.regions.length - 1];
  const replacedVertices = new Set(replaced.hexes.flatMap(hex => getHexCornerPoints(hex).map(vertex => vertex.key)));
  const exteriorVertex = (key: string) => !replacedVertices.has(key);
  const checkpointVertices = new Set(checkpoint.rivers.flatMap(river => river.vertexPath.map(vertex => vertex.key)));
  const liveVertices = new Set(current.rivers.flatMap(river => river.vertexPath.map(vertex => vertex.key)));
  const exteriorWaterfall = ({vertexKey}: RiverFeatures['waterfalls'][number]) =>
    exteriorVertex(vertexKey) && checkpointVertices.has(vertexKey) && liveVertices.has(vertexKey);
  const checkpointEdges = new Map(checkpoint.rivers.map(river => [river.id,
    new Set(river.vertexPath.slice(1).map((vertex,index) => edgeKey(river.vertexPath[index],vertex)))]));
  const liveEdges = new Map(current.rivers.map(river => [river.id,
    new Set(river.vertexPath.slice(1).map((vertex,index) => edgeKey(river.vertexPath[index],vertex)))]));
  const exteriorRapid = ({riverId,edgeKey}: RiverFeatures['rapids'][number]) =>
    edgeKey.split('|').every(exteriorVertex) && !!checkpointEdges.get(riverId)?.has(edgeKey) && !!liveEdges.get(riverId)?.has(edgeKey);
  const eligible = riverFeatureEligibility(checkpoint.rivers,checkpoint.regions,checkpoint.hexTerrainByKey,checkpoint.crossings);
  return {
    rapids: [...previous.rapids.filter(mark => !exteriorRapid(mark)),
      ...live.rapids.filter(mark => exteriorRapid(mark) && (mark.state === 'off' || eligible.rapid(mark.riverId,mark.edgeKey)))],
    waterfalls: [...previous.waterfalls.filter(mark => !exteriorWaterfall(mark)),
      ...live.waterfalls.filter(mark => exteriorWaterfall(mark) && (mark.state === 'off' || eligible.waterfall(mark.vertexKey)))]
  };
}
// A new exterior road is already accepted on the current map. Transfer it to
// the temporary map only if both land support and river contacts still match.
function exteriorRoadAdditions(checkpoint: MapSnapshot, current: MapSnapshot, exterior: ReadonlySet<string>) {
  const knownIds = new Set(checkpoint.roads.map(road => road.id));
  const available = new Set(checkpoint.regions.flatMap(region => region.hexes.map(hexKey)));
  const onDryExterior = (hex: AxialHex) => {
    const key = hexKey(hex);
    return exterior.has(key) && available.has(key) && waterKindAt(checkpoint.hexTerrainByKey,key) === 'land';
  };
  const additions = current.roads.filter(road => !knownIds.has(road.id) && road.segments.length > 0 &&
    road.segments.every(segment => onDryExterior(segment.from) && onDryExterior(segment.to)));
  if (!additions.length) return {roads:[] as Road[],crossings:[] as RiverCrossing[]};

  const liveRoads = new Map(current.roads.map(road => [road.id,road]));
  const occupied = new Set(checkpoint.roads.flatMap(road => {
    const live = liveRoads.get(road.id);
    const liveKeys = new Set(live?.segments.map(segment => normalizeRoadSegmentKey(segment.from,segment.to)));
    return road.segments.flatMap(segment => {
      const key = normalizeRoadSegmentKey(segment.from,segment.to);
      return liveKeys.has(key) || !key.split('|').every(cell => exterior.has(cell)) ? [key] : [];
    });
  }));
  const obstacles = new Set((checkpoint.obstacles ?? []).map(obstacle => obstacle.edgeKey));
  const riverContacts = new Map<string,River[]>();
  for (const river of checkpoint.rivers) for (let i = 1; i < river.vertexPath.length; i++) {
    const key = edgeKey(river.vertexPath[i-1],river.vertexPath[i]);
    const contacts = riverContacts.get(key) ?? [];
    contacts.push(river);
    riverContacts.set(key,contacts);
  }

  const roads: Road[] = [], crossings: RiverCrossing[] = [];
  for (const road of additions) {
    const live = current.crossings.filter(crossing => crossing.roadId === road.id);
    const supported = road.segments.every(segment => {
      const key = normalizeRoadSegmentKey(segment.from,segment.to);
      const shared = getSharedHexEdgeVertexKeys(segment.from,segment.to);
      if (occupied.has(key) || !shared) return false;
      const riverEdge = [...shared].sort().join('|');
      if (obstacles.has(riverEdge)) return false;
      const contacts = riverContacts.get(riverEdge) ?? [];
      const marks = live.filter(crossing => crossing.roadSegmentKey === key);
      return contacts.length === marks.length && contacts.every(river =>
        marks.some(mark => mark.riverId === river.id && mark.riverEdgeKey === riverEdge &&
          (mark.kind !== 'ford' || (knownRiverEdgeFullness(river,riverEdge) ?? Infinity) < 3)));
    });
    if (!supported) continue;
    roads.push(road);
    crossings.push(...live);
    for (const segment of road.segments) occupied.add(normalizeRoadSegmentKey(segment.from,segment.to));
  }
  return {roads,crossings};
}
function withoutDeletedExteriorRivers(checkpoint: MapSnapshot, current: MapSnapshot): MapSnapshot {
  const live = new Set(current.rivers.map(river => river.id));
  const exterior = new Set(current.regions.slice(0,-1).map(region => region.id));
  const referencedParents = new Set(checkpoint.rivers.map(river => river.deltaParentRiverId));
  const deleted = checkpoint.rivers.filter(river => !live.has(river.id) && river.deltaParentRiverId === undefined &&
    !referencedParents.has(river.id) && exterior.has(river.regionId) &&
    river.sectors.every(sector => exterior.has(sector.assignedRegionId ?? river.regionId)));
  if (!deleted.length) return checkpoint;

  const liveVertices = new Set(current.rivers.flatMap(river => river.vertexPath.map(vertex => vertex.key)));
  const checkpointOwners = new Map<string,Set<number>>();
  for (const river of checkpoint.rivers) for (const vertex of river.vertexPath) {
    const owners = checkpointOwners.get(vertex.key) ?? new Set<number>();
    owners.add(river.id);
    checkpointOwners.set(vertex.key,owners);
  }
  // An absent id can also result from a merge or continuation. Keep any
  // historical reach whose vertices are still used by another river.
  const removed = deleted.filter(river => river.vertexPath.every(vertex =>
    !liveVertices.has(vertex.key) && checkpointOwners.get(vertex.key)?.size === 1));
  if (!removed.length) return checkpoint;

  const ids = new Set(removed.map(river => river.id));
  const rivers = checkpoint.rivers.filter(river => !ids.has(river.id));
  const model = buildRegionRiverNetwork(rivers,[],checkpoint.regions,checkpoint.candidateHexes,checkpoint.hexTerrainByKey,true);
  if (model.issues.length || !validateRiverNetwork(model.network).valid) return checkpoint;
  const vertices = new Set(removed.flatMap(river => river.vertexPath.map(vertex => vertex.key)));
  const {rapids,waterfalls} = checkpoint.riverFeatures ?? emptyRiverFeatures();
  const editorNames = Object.fromEntries(Object.entries(checkpoint.editorNames).filter(([key]) =>
    !(key.startsWith('rapid:') && ids.has(Number(key.split(':')[1]))) &&
    !(key.startsWith('waterfall:') && vertices.has(key.slice('waterfall:'.length)))));
  return {...checkpoint,rivers,
    crossings:checkpoint.crossings.filter(crossing => !ids.has(crossing.riverId)),
    riverFeatures:{rapids:rapids.filter(mark => !ids.has(mark.riverId)),waterfalls:waterfalls.filter(mark => !vertices.has(mark.vertexKey))},
    nextRiverId:Math.max(checkpoint.nextRiverId,current.nextRiverId),editorNames};
}
function withEditedExteriorRivers(checkpoint: MapSnapshot, current: MapSnapshot): MapSnapshot {
  const exterior = new Set(checkpoint.regions.map(region => region.id));
  const whollyExterior = (river: River) => exterior.has(river.regionId) &&
    river.sectors.every(sector => exterior.has(sector.assignedRegionId ?? river.regionId));
  const old = new Map(checkpoint.rivers.map(river => [river.id,river]));
  const attached = new Set([...checkpoint.rivers,...current.rivers].flatMap(river =>
    river.deltaParentRiverId === undefined ? [] : [river.id,river.deltaParentRiverId]));
  const exteriorHexes = new Set(current.regions.slice(0,-1).flatMap(region => region.hexes.map(hexKey)));
  const exteriorCrossing = (crossing: RiverCrossing) =>
    crossing.roadSegmentKey.split('|').every(key => exteriorHexes.has(key));
  const wanted = current.rivers.filter(river => {
    const previous = old.get(river.id);
    return whollyExterior(river) && (!previous || whollyExterior(previous)) && !attached.has(river.id) &&
      [...checkpoint.crossings,...current.crossings].every(crossing => crossing.riverId !== river.id || exteriorCrossing(crossing)) &&
      JSON.stringify(previous) !== JSON.stringify(river);
  });
  if (!wanted.length) return checkpoint;

  const supported = new Set(checkpoint.regions.flatMap(region => region.hexes.flatMap(hex => [...getHexEdgeKeys(hex)])));
  const otherOwners = new Map<string,Set<number>>();
  for (const river of [...checkpoint.rivers,...current.rivers]) for (const vertex of river.vertexPath) {
    const owners = otherOwners.get(vertex.key) ?? new Set<number>();
    owners.add(river.id);
    otherOwners.set(vertex.key,owners);
  }
  const isolated = (vertices: readonly RiverVertex[]) => vertices.every(vertex => otherOwners.get(vertex.key)?.size === 1);
  const currentById = new Map(current.rivers.map(river => [river.id,river]));
  // Allow a tributary to keep its edited mouth on the same exterior trunk.
  // The two attachment vertices must already be inside the retained channel.
  const exteriorTrunk = (river: River): number | undefined => {
    const path = river.vertexPath;
    const mouth = path[path.length - 1];
    if (!mouth || !isolated(path.slice(0,-1))) return undefined;
    const owners = otherOwners.get(mouth.key);
    if (owners?.size !== 2) return undefined;
    const trunkId = [...owners].find(id => id !== river.id);
    if (trunkId === undefined || attached.has(trunkId)) return undefined;
    const containsInterior = (trunk: River | undefined) =>
      trunk?.vertexPath.slice(1,-1).some(vertex => vertex.key === mouth.key);
    return containsInterior(old.get(trunkId)) && containsInterior(currentById.get(trunkId)) ? trunkId : undefined;
  };
  const keepsExteriorAttachments = (river: River) => {
    const previous = old.get(river.id);
    if (isolated(river.vertexPath) && isolated(previous?.vertexPath ?? [])) return true;
    if (!previous) return false;
    const trunk = exteriorTrunk(previous);
    return trunk !== undefined && exteriorTrunk(river) === trunk;
  };
  const replacements = new Map<number,River>();
  const acceptedCrossings: RiverCrossing[] = [];
  for (const river of wanted) {
    if (!keepsExteriorAttachments(river) ||
        !river.vertexPath.slice(1).every((vertex,index) => supported.has(edgeKey(river.vertexPath[index],vertex)))) continue;
    const previous = old.get(river.id);
    const oldCrossings = checkpoint.crossings.filter(crossing => crossing.riverId === river.id);
    const liveCrossings = current.crossings.filter(crossing => crossing.riverId === river.id);
    const oldKinds = new Map(oldCrossings.map(crossing => [crossing.key,crossing.kind]));
    const changedKinds = Object.fromEntries(liveCrossings.filter(crossing => oldKinds.get(crossing.key) !== crossing.kind)
      .map(crossing => [crossing.key,crossing.kind]));
    try {
      const predicted = prepareEditedRiverCrossings(
        previous ? [previous] : [], [river], checkpoint.roads, oldCrossings,
        (a,b) => getSharedHexEdgeVertexKeys(a,b)?.sort().join('|'), changedKinds
      );
      if (predicted.length !== liveCrossings.length ||
          predicted.some(mark => !liveCrossings.some(live => live.key === mark.key &&
            live.riverEdgeKey === mark.riverEdgeKey && live.kind === mark.kind))) continue;
      replacements.set(river.id,river);
      acceptedCrossings.push(...liveCrossings);
    } catch {
      // The historical road support cannot carry this accepted set of crossings.
      // Leave the existing checkpoint warning and fallback in charge.
      continue;
    }
  }
  if (!replacements.size) return checkpoint;

  let rivers = checkpoint.rivers.map(river => replacements.get(river.id) ?? river)
    .concat([...replacements.values()].filter(river => !old.has(river.id)));
  const junctionRivers = new Set<number>();
  for (const river of replacements.values()) {
    const trunk = exteriorTrunk(river);
    const previousPath = old.get(river.id)?.vertexPath;
    const path = river.vertexPath;
    if (trunk !== undefined && previousPath &&
        previousPath[previousPath.length - 1]?.key !== path[path.length - 1]?.key) {
      junctionRivers.add(trunk);
      junctionRivers.add(river.id);
    }
  }
  if (junctionRivers.size) {
    // The tract fallback can reuse checkpoint sectors without rebuilding them.
    const lakes = getLakesForRegions(checkpoint.regions,checkpoint.hexTerrainByKey);
    const updated = assignRiverSectors(rivers,lakes,checkpoint.regions,checkpoint.candidateHexes,
      getSeaHexKeys(checkpoint.hexTerrainByKey));
    rivers = rivers.map((river,index) => junctionRivers.has(river.id) ? updated[index] : river);
  }
  const model = buildRegionRiverNetwork(rivers,[],checkpoint.regions,checkpoint.candidateHexes,checkpoint.hexTerrainByKey,true);
  if (model.issues.length || !validateRiverNetwork(model.network).valid) return checkpoint;

  const affectedVertices = new Set([...replacements.values()].flatMap(river =>
    [...river.vertexPath,...(old.get(river.id)?.vertexPath ?? [])].map(vertex => vertex.key)));
  const acceptedVertices = new Set([...replacements.values()].flatMap(river => river.vertexPath.map(vertex => vertex.key)));
  const replacedCrossingNames = new Set(checkpoint.crossings.filter(crossing => replacements.has(crossing.riverId))
    .map(crossing => `crossing:${crossing.key}`));
  const acceptedCrossingNames = new Set(acceptedCrossings.map(crossing => `crossing:${crossing.key}`));
  const names = (key: string, vertices: ReadonlySet<string>) =>
    key.startsWith('rapid:') && replacements.has(Number(key.split(':')[1])) ||
    key.startsWith('waterfall:') && vertices.has(key.slice('waterfall:'.length));
  const editorNames = Object.fromEntries([
    ...Object.entries(checkpoint.editorNames).filter(([key]) => !names(key,affectedVertices) &&
      !replacedCrossingNames.has(key)),
    ...Object.entries(current.editorNames).filter(([key]) => names(key,acceptedVertices) || acceptedCrossingNames.has(key))
  ]);
  const previous = checkpoint.riverFeatures ?? emptyRiverFeatures();
  return {...checkpoint,rivers,crossings:[...checkpoint.crossings.filter(crossing => !replacements.has(crossing.riverId)),...acceptedCrossings],
    editorNames,nextRiverId:Math.max(checkpoint.nextRiverId,current.nextRiverId),riverFeatures:{
    rapids:[...previous.rapids.filter(mark => !replacements.has(mark.riverId)),
      ...current.riverFeatures.rapids.filter(mark => replacements.has(mark.riverId))],
    waterfalls:[...previous.waterfalls.filter(mark => !affectedVertices.has(mark.vertexKey)),
      ...current.riverFeatures.waterfalls.filter(mark => acceptedVertices.has(mark.vertexKey))]
  }};
}
// Keep the exterior run of a river with one replaceable end. Its old
// confluences and road contacts must still refer to the same physical nodes.
function withExteriorSectorsOfMixedRivers(checkpoint: MapSnapshot, current: MapSnapshot): MapSnapshot {
  const exterior = new Set(checkpoint.regions.map(region => region.id));
  const live = new Map(current.rivers.map(river => [river.id,river]));
  const delta = new Set([...checkpoint.rivers,...current.rivers].flatMap(river =>
    river.deltaParentRiverId === undefined ? [] : [river.id,river.deltaParentRiverId]));
  const projected = new Map<number,River>();
  for (const previous of checkpoint.rivers) {
    const actual = live.get(previous.id);
    if (!actual || delta.has(previous.id) || actual.sectors.length < 2) continue;
    const keep = actual.sectors.filter(sector => exterior.has(sector.assignedRegionId ?? actual.regionId));
    if (!keep.length || actual.sectors.length === keep.length ||
        keep.some((sector,index) => index > 0 && keep[index-1].endVertexKey !== sector.startVertexKey)) continue;
    const lostStart = actual.sectors[0] !== keep[0];
    const lostEnd = actual.sectors[actual.sectors.length-1] !== keep[keep.length-1];
    if (lostStart === lostEnd) continue;
    const vertexPath = [keep[0].vertexPath[0], ...keep.flatMap(sector => sector.vertexPath.slice(1))];
    if (vertexPath.some(vertex => !vertex)) continue;
    if (vertexPath.length === previous.vertexPath.length && vertexPath.every((vertex,index) => vertex.key === previous.vertexPath[index].key)) continue;
    const sectors = keep.map((sector,index): RiverSector => ({
      ...sector, sectorIndex:index+1,
      startReason:lostStart && index === 0 ? 'river_start' : sector.startReason,
      endReason:lostEnd && index === keep.length-1 ? 'river_end' : sector.endReason
    }));
    const {controlPoints:discarded,...rest} = actual;
    projected.set(previous.id,{...rest,vertexPath,sectors});
  }
  if (!projected.size) return checkpoint;

  const roads = new Set(checkpoint.roads.flatMap(road => road.segments.flatMap(segment => {
    const edge = getSharedHexEdgeVertexKeys(segment.from,segment.to);
    return edge ? [[...edge].sort().join('|')] : [];
  })));
  const touches = (river: River) => new Set(river.vertexPath.slice(1)
    .map((vertex,index) => edgeKey(river.vertexPath[index],vertex)).filter(key => roads.has(key)));
  const otherOwners = new Map<string,Set<number>>();
  for (const river of checkpoint.rivers) for (const vertex of river.vertexPath) {
    const owners = otherOwners.get(vertex.key) ?? new Set<number>();
    owners.add(river.id);
    otherOwners.set(vertex.key,owners);
  }
  let changed = false;
  const rivers = checkpoint.rivers.map(previous => {
    const candidate = projected.get(previous.id);
    if (!candidate) return previous;
    const oldRoads = touches(previous), nextRoads = touches(candidate);
    const joins = (route: River) => new Set(route.vertexPath.map(vertex => vertex.key)
      .filter(key => [...(otherOwners.get(key) ?? [])].some(id => id !== route.id)));
    const oldJoins = joins(previous), nextJoins = joins(candidate);
    if (oldRoads.size !== nextRoads.size || [...oldRoads].some(key => !nextRoads.has(key)) ||
        oldJoins.size !== nextJoins.size || [...oldJoins].some(key => !nextJoins.has(key))) return previous;
    changed = true;
    return candidate;
  });
  if (!changed) return checkpoint;
  const model = buildRegionRiverNetwork(rivers,[],checkpoint.regions,checkpoint.candidateHexes,checkpoint.hexTerrainByKey,true);
  if (model.issues.length || !validateRiverNetwork(model.network).valid) return checkpoint;
  return {...checkpoint,rivers,nextRiverId:Math.max(checkpoint.nextRiverId,current.nextRiverId)};
}
// Preserve lakes whose whole footprint belongs to the retained regions.
// A connected lake may transfer when the retained river can keep its route
// and pass the same water-topology checks as the manual editor.
function withExteriorLakes(checkpoint: MapSnapshot, current: MapSnapshot, allowRiverAttachments = true): MapSnapshot {
  const byId = (terrain: Map<string,HexTerrainData>) => {
    const lakes = new Map<number,Set<string>>();
    for (const [key,data] of terrain) {
      if (data.terrainOverride !== 'lake' || data.lakeId === undefined) continue;
      const cells = lakes.get(data.lakeId) ?? new Set<string>();
      cells.add(key);
      lakes.set(data.lakeId,cells);
    }
    return lakes;
  };
  const previous = byId(checkpoint.hexTerrainByKey), live = byId(current.hexTerrainByKey);
  if (!previous.size && !live.size) return checkpoint;
  const retained = new Set(current.regions.slice(0,-1).flatMap(region => region.hexes.map(hexKey)));
  const available = new Set(checkpoint.regions.flatMap(region => region.hexes.map(hexKey)));
  const riverVertices = new Set([...checkpoint.rivers,...current.rivers].flatMap(river => river.vertexPath.map(v => v.key)));
  const landObjects = new Set([...checkpoint.roads,...current.roads].flatMap(road =>
    road.segments.flatMap(segment => [hexKey(segment.from),hexKey(segment.to)])));
  for (const obstacle of [...(checkpoint.obstacles ?? []),...(current.obstacles ?? [])]) {
    landObjects.add(hexKey(obstacle.hex));
    landObjects.add(hexKey(obstacle.neighborHex));
  }
  const wetMaps = [checkpoint.hexTerrainByKey,current.hexTerrainByKey];
  const accepted = new Set<number>(), cells = new Set<string>(), connectedVertices = new Set<string>();
  for (const id of new Set([...previous.keys(),...live.keys()])) {
    const before = previous.get(id) ?? new Set<string>(), after = live.get(id) ?? new Set<string>();
    const footprint = new Set([...before,...after]);
    if ([...footprint].some(key => !retained.has(key) || !available.has(key))) continue;
    const changed = before.size !== after.size || [...before].some(key => !after.has(key));
    if (changed && [...footprint].some(key => {
      const hex = parseHexKey(key);
      if (landObjects.has(key) ||
          !allowRiverAttachments && getHexCornerPoints(hex).some(vertex => riverVertices.has(vertex.key))) return true;
      return wetMaps.some(terrain => [hex,...getHexNeighbors(hex)].some(cell => {
        const water = terrain.get(hexKey(cell));
        return water?.terrainOverride === 'sea' || water?.terrainOverride === 'lake' && water.lakeId !== id;
      }));
    })) continue;
    accepted.add(id);
    for (const key of footprint) {
      cells.add(key);
      if (changed) for (const vertex of getHexCornerPoints(parseHexKey(key))) {
        if (riverVertices.has(vertex.key)) connectedVertices.add(vertex.key);
      }
    }
  }
  if (!accepted.size) return checkpoint;

  const copyCells = <V,>(older: Map<string,V>, newer: Map<string,V>) => {
    const map = new Map(older);
    for (const key of cells) {
      const value = newer.get(key);
      if (value === undefined) map.delete(key);
      else map.set(key,value);
    }
    return map;
  };
  const lakeName = (key: string) => key.startsWith('lake:') && accepted.has(Number(key.slice('lake:'.length)));
  const waterName = (key: string) => lakeName(key) || key.startsWith('waterPoi:') && cells.has(key.slice('waterPoi:'.length));
  const keep = <V,>(older: Record<string,V>, newer: Record<string,V>, belongs: (key:string)=>boolean) =>
    Object.fromEntries([...Object.entries(older).filter(([key]) => !belongs(key)),
      ...Object.entries(newer).filter(([key]) => belongs(key))]);
  const olderTags = checkpoint.tags ?? emptyTags(), newerTags = current.tags ?? emptyTags();
  const lakeCounter = (key: string) => lakeName(key.split('|')[0]);
  const candidate: MapSnapshot = {...checkpoint,
    hexTerrainByKey:copyCells(checkpoint.hexTerrainByKey,current.hexTerrainByKey),
    waterPoiByKey:copyCells(checkpoint.waterPoiByKey,current.waterPoiByKey),
    editorNames:keep(checkpoint.editorNames,current.editorNames,waterName),
    toponyms:keep(checkpoint.toponyms,current.toponyms,lakeName),
    poiDiscovery:keep(checkpoint.poiDiscovery??{},current.poiDiscovery??{},waterName),
    vttPoiSourceIds:keep(checkpoint.vttPoiSourceIds??{},current.vttPoiSourceIds??{},waterName),
    nextLakeId:Math.max(checkpoint.nextLakeId,current.nextLakeId),
    tags:{...olderTags,instances:[...olderTags.instances.filter(tag => !lakeName(ownerKey(tag.owner))),
      ...newerTags.instances.filter(tag => lakeName(ownerKey(tag.owner)))],
      rollCounters:keep(olderTags.rollCounters,newerTags.rollCounters,lakeCounter)}
  };
  if (!connectedVertices.size) return candidate;
  try {
    const before = buildManualRiverGeometryContext(checkpoint);
    const after = buildManualRiverGeometryContext(candidate);
    const rivers = checkpoint.rivers.map(river => river.vertexPath.some(vertex => connectedVertices.has(vertex.key))
      ? rebuildRiverWaterSectors(river,after) as River : river);
    validateEditedRiverNetwork(checkpoint.rivers,rivers,after,before);
    validateEditedRiverDeltas(checkpoint.rivers,rivers,after.geometry,before.geometry);
    if (getNewRiverLakeReentryViolation(rivers,candidate.regions,candidate.hexTerrainByKey,
        checkpoint.rivers,checkpoint.regions,checkpoint.hexTerrainByKey)) {
      return withExteriorLakes(checkpoint,current,false);
    }
    const result = {...candidate,rivers};
    validateMapRiverFeatures(result.riverFeatures,rivers,result.regions,result.hexTerrainByKey,result.crossings);
    return result;
  } catch {
    return withExteriorLakes(checkpoint,current,false);
  }
}
// Preserve an accepted change to the exterior coast when it can retain its
// region ownership and does not change the support for a road or a river.
function withExteriorSeas(checkpoint: MapSnapshot, current: MapSnapshot): MapSnapshot {
  const before = getSeaHexKeys(checkpoint.hexTerrainByKey);
  const after = getSeaHexKeys(current.hexTerrainByKey);
  if (!before.size && !after.size) return checkpoint;
  const cells = new Set([...before,...after]);
  const changed = [...cells].filter(key => before.has(key) !== after.has(key));
  if (changed.length) {
    const lastRegion = current.regions[current.regions.length - 1];
    const replaced = new Set(lastRegion.hexes.map(hexKey));
    const beforeOwners = getRegionByHexKey(checkpoint.regions);
    const afterOwners = getRegionByHexKey(current.regions);
    const riverVertices = new Set([...checkpoint.rivers,...current.rivers].flatMap(river => river.vertexPath.map(vertex => vertex.key)));
    const landObjects = new Set([...checkpoint.roads,...current.roads].flatMap(road =>
      road.segments.flatMap(segment => [hexKey(segment.from),hexKey(segment.to)])));
    for (const obstacle of [...(checkpoint.obstacles ?? []),...(current.obstacles ?? [])]) {
      landObjects.add(hexKey(obstacle.hex));
      landObjects.add(hexKey(obstacle.neighborHex));
    }
    if (changed.some(key => replaced.has(key) || landObjects.has(key) ||
        beforeOwners.get(key)?.id !== afterOwners.get(key)?.id ||
        checkpoint.hexTerrainByKey.get(key)?.terrainOverride === 'lake' ||
        current.hexTerrainByKey.get(key)?.terrainOverride === 'lake' ||
        getHexCornerPoints(parseHexKey(key)).some(vertex => riverVertices.has(vertex.key)))) return checkpoint;
  }

  const hexTerrainByKey = new Map(checkpoint.hexTerrainByKey);
  const waterPoiByKey = new Map(checkpoint.waterPoiByKey);
  for (const key of cells) {
    if (after.has(key)) hexTerrainByKey.set(key,current.hexTerrainByKey.get(key)!);
    else if (before.has(key)) hexTerrainByKey.delete(key);
    const point = current.waterPoiByKey.get(key);
    if (point !== undefined) waterPoiByKey.set(key,point);
    else waterPoiByKey.delete(key);
  }
  const waterPoint = (key: string) => key.startsWith('waterPoi:') && cells.has(key.slice('waterPoi:'.length));
  const waterName = (key: string) => key.startsWith('sea:') || waterPoint(key);
  const keep = <V,>(older: Record<string,V>, newer: Record<string,V>, belongs: (key:string)=>boolean) =>
    Object.fromEntries([...Object.entries(older).filter(([key]) => !belongs(key)),
      ...Object.entries(newer).filter(([key]) => belongs(key))]);
  return {...checkpoint,hexTerrainByKey,waterPoiByKey,seas:current.seas,
    nextSeaId:Math.max(checkpoint.nextSeaId,current.nextSeaId),
    candidateHexes:changed.length ? getCandidateHexes(checkpoint.regions.flatMap(region => region.hexes),after) : checkpoint.candidateHexes,
    editorNames:keep(checkpoint.editorNames,current.editorNames,waterName),
    poiDiscovery:keep(checkpoint.poiDiscovery??{},current.poiDiscovery??{},waterPoint),
    vttPoiSourceIds:keep(checkpoint.vttPoiSourceIds??{},current.vttPoiSourceIds??{},waterPoint),
    gmNotesByHexKey:keep(checkpoint.gmNotesByHexKey,current.gmNotesByHexKey,key => cells.has(key))};
}
// The checkpoint supplies the generation baseline. The accepted map supplies
// current ownership and author changes for the regions that will stay.
function currentClassicRerollCheckpoint(checkpoint: MapSnapshot, current: MapSnapshot): MapSnapshot {
  const retained = new Map(current.regions.slice(0, -1).map(region => [region.id, region]));
  const beforeOwners = getRegionByHexKey(checkpoint.regions);
  const exteriorOwners = getRegionByHexKey([...retained.values()]);
  const exterior = new Set(exteriorOwners.keys());
  const changedCells = new Set([...beforeOwners.keys(),...exterior].filter(key =>
    beforeOwners.get(key)?.id !== exteriorOwners.get(key)?.id));
  const retainedPoiKeys = new Set<string>();
  const replacedPoiKeys = new Set<string>();
  const regions = checkpoint.regions.map(region => {
    const live = retained.get(region.id);
    if (!live) return region;
    const poiCells = hasCentralPoi(live) ? [live.centerHex, ...live.pointsOfInterest] : live.pointsOfInterest;
    const poiKeys = (value: Region) => poiNameLocators({regions:[value],waterPoiByKey:new Map()});
    const base = {...region,hexes:live.hexes,finalSize:live.finalSize,sizeCategory:live.sizeCategory,sizeLabel:live.sizeLabel,
      heightLevel:live.heightLevel,biomeId:live.biomeId,biomeLabel:live.biomeLabel,biomePrimaryEmoji:live.biomePrimaryEmoji,
      biomeSecondaryEmojis:live.biomeSecondaryEmojis,biomeEmojiLabel:live.biomeEmojiLabel};
    if (poiCells.some(cell => waterKindAt(checkpoint.hexTerrainByKey, hexKey(cell)) !== 'land')) {
      const keepsPoint = (key: string) => exteriorOwners.get(key)?.id === region.id;
      const result = {...base,pointsOfInterest:region.pointsOfInterest.filter(cell => keepsPoint(hexKey(cell))),
        pointOfInterestKinds:region.pointOfInterestKinds &&
          Object.fromEntries(Object.entries(region.pointOfInterestKinds).filter(([key]) => keepsPoint(key)))};
      const supported = poiKeys(result);
      for (const key of poiKeys(region)) if (!supported.has(key)) replacedPoiKeys.add(key);
      return result;
    }
    for (const key of poiKeys(region)) replacedPoiKeys.add(key);
    for (const key of poiKeys(live)) retainedPoiKeys.add(key);
    return {...base,centralPoiKind:live.centralPoiKind,suppressCentralPoi:live.suppressCentralPoi,
      pointsOfInterest:live.pointsOfInterest,pointOfInterestKinds:live.pointOfInterestKinds};
  });
  const sea = getSeaHexKeys(checkpoint.hexTerrainByKey);
  const candidateHexes = changedCells.size ?
    getCandidateHexes(regions.flatMap(region => region.hexes),sea) : checkpoint.candidateHexes;
  let rivers = checkpoint.rivers;
  if (changedCells.size && rivers.length) {
    const affectedEdges = new Set([...changedCells].flatMap(key => [...getHexEdgeKeys(parseHexKey(key))]));
    const lakes = getLakesForRegions(regions,checkpoint.hexTerrainByKey);
    const assigned = assignRiverSectors(rivers,lakes,regions,candidateHexes,sea);
    rivers = rivers.map((river,index) => river.sectors.some(sector => sector.edgeKeys.some(key => affectedEdges.has(key)))
      ? assigned[index] : river);
  }
  checkpoint = {...checkpoint,regions,candidateHexes,rivers};
  const keepCurrent = <V,>(previous: Record<string,V>, live: Record<string,V>, settlement = false): Record<string,V> => {
    const poiKey = (key: string) => settlement ? key.replace(/^settlement:/, 'poi:') : key;
    return Object.fromEntries([
      ...Object.entries(previous).filter(([key]) => !replacedPoiKeys.has(poiKey(key)) && !retainedPoiKeys.has(poiKey(key))),
      ...Object.entries(live).filter(([key]) => retainedPoiKeys.has(poiKey(key)))
    ]);
  };
  const exteriorRoadSegment = (key: string) => key.split('|').every(hex => exterior.has(hex));
  const liveByRoad = new Map(current.roads.map(road => [road.id,
    new Map(road.segments.map(segment => [normalizeRoadSegmentKey(segment.from,segment.to),segment]))]));
  const liveRoadSegments = new Set([...liveByRoad.values()].flatMap(segments => [...segments.keys()]));
  const checkpointRoadCandidates = checkpoint.roads.flatMap(road => {
    const segments = road.segments.flatMap(segment => {
      const key = normalizeRoadSegmentKey(segment.from,segment.to);
      if (key.split('|').some(cell => changedCells.has(cell) && !exterior.has(cell))) return [];
      if (!exteriorRoadSegment(key)) return [segment];
      const live = liveByRoad.get(road.id)?.get(key);
      if (live) return [live.kind === segment.kind ? segment : {...segment,kind:live.kind}];
      // A link carried by another id is still live. Leave seam reconciliation
      // to generation when the original road also has an inside segment.
      return liveRoadSegments.has(key) ? [segment] : [];
    });
    return segments.length ? [{...road,segments}] : [];
  });
  const added = exteriorRoadAdditions({...checkpoint,roads:checkpointRoadCandidates},current,exterior);
  const replacedSegments = new Set(added.roads.flatMap(road =>
    road.segments.map(segment => normalizeRoadSegmentKey(segment.from,segment.to))));
  const roads = checkpointRoadCandidates.flatMap(road => {
    const segments = road.segments.filter(segment => !replacedSegments.has(normalizeRoadSegmentKey(segment.from,segment.to)));
    return segments.length ? [{...road,segments}] : [];
  });
  const checkpointRoads = new Map(roads.map(road => [road.id,road]));
  const liveCrossings = new Map(current.crossings.map(crossing => [crossing.key,crossing]));
  const crossings = checkpoint.crossings.flatMap(crossing => {
    const road = checkpointRoads.get(crossing.roadId);
    if (!road?.segments.some(segment => normalizeRoadSegmentKey(segment.from,segment.to) === crossing.roadSegmentKey)) return [];
    const live = liveCrossings.get(crossing.key);
    if (!live || live.riverEdgeKey !== crossing.riverEdgeKey || !exteriorRoadSegment(crossing.roadSegmentKey)) return [crossing];
    return [live.kind === crossing.kind ? crossing : {...crossing,kind:live.kind}];
  });
  const editorNames = keepCurrent(checkpoint.editorNames,current.editorNames);
  const syncName = (key: string) => {
    const live = current.editorNames[key];
    if (live) editorNames[key] = live;
    else delete editorNames[key];
  };
  for (const road of checkpoint.roads) {
    const key = `road:${road.id}`;
    if (!checkpointRoads.has(road.id)) delete editorNames[key];
    else if (road.segments.every(segment => exteriorRoadSegment(normalizeRoadSegmentKey(segment.from,segment.to)))) syncName(key);
  }
  const crossingKeys = new Set(crossings.map(crossing => crossing.key));
  for (const crossing of checkpoint.crossings) {
    const key = `crossing:${crossing.key}`;
    if (!crossingKeys.has(crossing.key)) delete editorNames[key];
    else if (exteriorRoadSegment(crossing.roadSegmentKey) && liveCrossings.has(crossing.key)) syncName(key);
  }
  for (const road of added.roads) syncName(`road:${road.id}`);
  for (const crossing of added.crossings) syncName(`crossing:${crossing.key}`);
  const gmNotesByHexKey = Object.fromEntries([
    ...Object.entries(checkpoint.gmNotesByHexKey).filter(([key]) => !exterior.has(key)),
    ...Object.entries(current.gmNotesByHexKey).filter(([key]) => exterior.has(key))
  ]);
  const retainedCrossings = [...crossings,...added.crossings];
  const riverFeatures = currentClassicRerollRiverFeatures({...checkpoint,crossings:retainedCrossings},current);
  const riverObjectNames = new Set([...Object.keys(checkpoint.editorNames),...Object.keys(current.editorNames)]
    .filter(key => key.startsWith('rapid:') || key.startsWith('waterfall:')));
  if (riverObjectNames.size) {
    const exteriorEdges = new Map(current.rivers.map(river => [river.id,new Set(river.sectors
      .filter(sector => retained.has(sector.assignedRegionId ?? river.regionId))
      .flatMap(sector => sector.edgeKeys))]));
    const exteriorVertices = new Set([...exteriorEdges.values()].flatMap(edges => [...edges].flatMap(key => key.split('|'))));
    const acceptedObjects = editorNameLocators({...checkpoint,crossings:retainedCrossings,riverFeatures});
    for (const key of riverObjectNames) {
      const [,riverId,edge] = key.split(':');
      const isExterior = key.startsWith('rapid:') ? exteriorEdges.get(Number(riverId))?.has(edge) : exteriorVertices.has(riverId);
      if (!isExterior) continue;
      if (acceptedObjects.has(key)) syncName(key);
      else if (!current.editorNames[key]) delete editorNames[key];
    }
  }
  return {...checkpoint,regions,roads:[...roads,...added.roads],crossings:retainedCrossings,riverFeatures,
    nextRoadId:Math.max(checkpoint.nextRoadId,current.nextRoadId),
    editorNames,gmNotesByHexKey,
    poiDiscovery:keepCurrent(checkpoint.poiDiscovery??{},current.poiDiscovery??{}),
    vttPoiSourceIds:keepCurrent(checkpoint.vttPoiSourceIds??{},current.vttPoiSourceIds??{}),
    toponyms:keepCurrent(checkpoint.toponyms,current.toponyms,true)};
}
function knaveMapContext(map:Pick<MapSnapshot,'regions'|'hexTerrainByKey'|'waterPoiByKey'>):KnaveContext{
  const hexes=new Set([...map.regions.flatMap(r=>r.hexes.map(hexKey)),...map.hexTerrainByKey.keys()]);
  return {hexes,dryHexes:new Set([...hexes].filter(key=>waterKindAt(map.hexTerrainByKey,key)==='land')),pois:poiNameLocators(map)};
}
function knaveGenerationCatalog():KnaveCatalog {
  validateKnaveCatalog(knaveCatalogData);return knaveCatalogData;
}
/** Accepted physical context, shared with actual map presentation. No new
 * coordinates, climate/geology inference or random draws are introduced. */
function knaveFactsForMap(map:MapSnapshot):KnaveFacts[]{
  const live=poiNameLocators(map),regionsById=new Map(map.regions.map(r=>[r.id,r]));
  const marks=regionMarkKeys(map),roadNeighbors=new Map<string,Set<string>>();
  for(const road of map.roads)for(const segment of road.segments){const a=hexKey(segment.from),b=hexKey(segment.to);for(const [from,to]of [[a,b],[b,a]]){const neighbors=roadNeighbors.get(from)??new Set<string>();neighbors.add(to);roadNeighbors.set(from,neighbors);}}
  return [...live].sort().map(owner=>{
    const water=owner.startsWith('waterPoi:'),parts=owner.split(':'),key=parts[water?1:2],[q,r]=key.split(',').map(Number),hex={q,r};
    const region=water?map.regions.find(r=>r.hexes.some(h=>hexKey(h)===key)):regionsById.get(Number(parts[1]));
    const central=!!region&&!region.isTract&&!region.suppressCentralPoi&&hexKey(region.centerHex)===key&&!!region.centralPoiKind;
    const kind=central?region!.centralPoiKind:region?.pointOfInterestKinds?.[key];
    const biome=map.biomeOverrideByHexKey.get(key)??region?.biomeId;
    const vertices=new Set(getHexCornerPoints(hex).map(v=>v.key)),edges=new Set(getHexEdgeKeys(hex));
    const nearby=getRiversOnHexEdges(hex,map.rivers);
    const crossings=[...new Set(map.crossings.filter(c=>map.roads.find(r=>r.id===c.roadId)?.segments.some(s=>normalizeRoadSegmentKey(s.from,s.to)===c.roadSegmentKey&&(hexKey(s.from)===key||hexKey(s.to)===key))).map(c=>c.kind))];
    const dry=waterKindAt(map.hexTerrainByKey,key)==='land';
    if(!water&&(!region||!dry))throw Error('knave_invalid_land_owner');
    return {owner,kind:water?'water':['capital','city','town','village'].includes(kind??'')?'settlement':'land',dry,
      height:region?.heightLevel??null,forest:!!biome&&forestFamily(biome)!==null,wetland:biome==='swamp'||biome==='swamp_forest',sand:biome!==undefined&&biomeHasSand(biome),coldIce:false,
      river:nearby.length>0,riverStart:nearby.some(r=>r.sectors.some(s=>s.startReason==='river_start'&&vertices.has(s.startVertexKey))),
      rapids:[...edges].some(k=>marks.rapids.has(k)),waterfall:[...vertices].some(k=>marks.waterfalls.has(k)),
      waterContact:nearby.length>0||getHexNeighbors(hex).some(h=>waterKindAt(map.hexTerrainByKey,hexKey(h))!=='land'),
      road:(roadNeighbors.get(key)?.size??0)>0,roadJunction:(roadNeighbors.get(key)?.size??0)>=3,crossings};
  });
}
/** Pure preparation before history or state writes. Existing owner snapshots and
 * markers remain literal. Only new nonsettlement land owners change markers. */
function prepareKnaveGeneratedMap(map:MapSnapshot,catalog:KnaveCatalog,preservedOwners?:ReadonlySet<string>):MapSnapshot {
  if(!map.knave)return map;
  const facts=knaveFactsForMap(map),mythicRegions=new Set(map.regions.filter(r=>r.generationMode==='mythic').map(r=>r.id));
  const preserved=new Set(preservedOwners);
  for(const fact of facts)if(fact.owner.startsWith('poi:')&&mythicRegions.has(Number(fact.owner.split(':')[1])))preserved.add(fact.owner);
  const before=map.knave.content??emptyKnaveContent(),content=fillKnaveContent(before,catalog,facts,map.generation.masterSeed,preserved);
  if(content===before)return map;
  const regions=map.regions.map(r=>{
    let next=r;
    for(const [key,c]of Object.entries(content.byPoi)){
      if(Object.prototype.hasOwnProperty.call(before.byPoi,key)||!key.startsWith(`poi:${r.id}:`)||!c.site)continue;
      const coord=key.slice(`poi:${r.id}:`.length),central=!r.isTract&&!r.suppressCentralPoi&&hexKey(r.centerHex)===coord&&!!r.centralPoiKind;
      if(next===r)next={...r,pointOfInterestKinds:{...r.pointOfInterestKinds}};
      if(central)next.centralPoiKind=c.category==='natural'?'natural_place':c.category==='structure'?'structure':'dungeon';
      else{if(!isPoiKind(c.site.representation))throw Error('knave_unknown_marker');next.pointOfInterestKinds![coord]=c.site.representation;}
    }
    return next;
  });
  // recordGenerated reconciles the final marker owners/physical layer before
  // its mandatory checkedRiverMap. This provisional content preparation must
  // not validate an old fine identity set against newly generated POI.
  return {...map,regions,knave:{...map.knave,content}};
}
type DetailRiverMap=Pick<MapSnapshot,'regions'|'rivers'|'roads'|'crossings'|'riverFeatures'|'hexTerrainByKey'>;
function detailMapRiverGeometry(map:DetailRiverMap,origin:{x:number;y:number}){
  const marks=regionMarkKeys(map);
  const world=(p:RiverVertex)=>detailSourcePixelToWorld(p,origin);
  return map.rivers.map(river=>({id:river.id,
    edges:river.vertexPath.slice(1).map((to,index)=>{
      const from=river.vertexPath[index],id=edgeKey(from,to),segment={from:world(from),to:world(to)};
      const crossings=map.crossings.filter(c=>c.riverId===river.id&&c.riverEdgeKey===id).map(c=>{
        const road=map.roads.find(r=>r.id===c.roadId),part=road?.segments.find(s=>normalizeRoadSegmentKey(s.from,s.to)===c.roadSegmentKey);
        const point=part?detailCrossingPoint(segment,{from:detailSourcePixelToWorld(toPixel(part.from.q,part.from.r),origin),to:detailSourcePixelToWorld(toPixel(part.to.q,part.to.r),origin)}):null;
        if(!point||c.kind==='ford'&&Number(knownRiverEdgeFullness(river,id))>=3)throw Error('DETAIL1 incompatible_crossing_geometry');
        return {id:`crossing:${c.key}`,kind:c.kind,point};
      });
      return {id,segment,rapid:marks.rapids.has(id),crossings};
    }),
    starts:river.vertexPath.filter(v=>river.sectors.some(s=>s.startReason==='river_start'&&s.startVertexKey===v.key)).map(world),
    waterfalls:river.vertexPath.filter(v=>marks.waterfalls.has(v.key)).map(v=>({id:`vertex:${v.key}`,point:world(v)}))
  }));
}
/** Accepted geography only: ordinary terrain placeholders do not create land. */
function oneMileSources(map:Pick<MapSnapshot,'regions'|'hexTerrainByKey'|'biomeOverrideByHexKey'>):OneMileSource[]{
 const sources=new Map<string,OneMileSource>();
 for(const region of map.regions)for(const cell of region.hexes){const key=hexKey(cell);sources.set(key,{cell,landBiomeId:map.biomeOverrideByHexKey.get(key)??region.biomeId});}
 for(const [key,t]of map.hexTerrainByKey)if(t.terrainOverride==='sea'||t.terrainOverride==='lake')sources.set(key,{cell:parseWaterHex(key),water:t.terrainOverride});
 return [...sources.values()];
}
type OneMileDocumentMap=Pick<MapSnapshot,'regions'|'rivers'|'roads'|'crossings'|'riverFeatures'|'hexTerrainByKey'|'biomeOverrideByHexKey'|'waterPoiByKey'|'knave'|'physicalGrid'|'seas'|'toponymSeed'>;
/** Source-only input adapter. Loading uses the stored plan and never allocates paths. */
function refinementSourceInput(map:OneMileDocumentMap,state:Detail1State,riverPlan:NonNullable<Detail1State['geometryRefinement']>['riverPlan']){
 const origin=state.grid.origin;
 return {map,origin,riverPlan,liveRivers:detailMapRiverGeometry(map,origin),marks:regionMarkKeys(map),
  landCells:map.regions.flatMap(r=>r.hexes).filter(c=>!['lake','sea'].includes(map.hexTerrainByKey.get(hexKey(c))?.terrainOverride??''))};
}
/** All accepted writers prepare a detached candidate before touching history. */
function geometryLakeInputs(map:Pick<MapSnapshot,'regions'|'hexTerrainByKey'|'toponymSeed'>,origin:{x:number;y:number}){
 // One stable body may span several source regions. Per-region rendering
 // fragments are not separate hydrological bodies or contour inputs.
 const bodies=new Map<number,AxialHex[]>();
 for(const [key,value]of map.hexTerrainByKey)if(value.terrainOverride==='lake'&&value.lakeId!==undefined){
  const [q,r]=key.split(',').map(Number),cells=bodies.get(value.lakeId)??[];cells.push({q,r});bodies.set(value.lakeId,cells);
 }
 return [...bodies].sort(([a],[b])=>a-b).map(([lakeId,hexes])=>({lakeId,hexes:hexes.sort((a,b)=>a.q-b.q||a.r-b.r)})).map(lake=>{
  const shapes=buildNaturalLakes(lake.hexes.map(c=>({...c,...toPixel(c.q,c.r),lakeId:lake.lakeId})),28,map.toponymSeed,[]);
  if(shapes.length!==1)throw Error('GEO2 ambiguous_lake_contour');
  return {lakeId:lake.lakeId,cells:[...lake.hexes],colorPath:shapes[0].path,colorScale:detailSourcePixelToWorld({x:1,y:0}).x,origin};
 });
}
/** BR-009 arms are deliberately absent from the numerical RIV network.
 * Add their already validated physical sea terminals only to GEO2's geometry
 * adapter; never solve or charge them as ordinary numeric confluences. */
function geometryRiverHydrology(map:MapSnapshot){
 const hydrology=buildRegionRiverNetwork(map.rivers,map.rivers,map.regions,map.candidateHexes,map.hexTerrainByKey,true);
 const arms=map.rivers.filter(r=>r.deltaParentRiverId!==undefined);
 if(!arms.length)return hydrology;
 const geometry=buildManualRiverGeometryContext(map).geometry;
 validateEditedRiverDeltas([],map.rivers,geometry);
 const nodes=new Map(hydrology.network.nodes.map(n=>[n.id,n])),edges=[...hydrology.network.edges];
 for(const arm of arms){
  const [from,to]=arm.vertexPath,key=edgeKey(from,to),fullness=knownRiverEdgeFullness(arm,key),owner=arm.sectors.find(s=>s.edgeKeys.includes(key))?.assignedRegionId??arm.regionId;
  const region=map.regions.find(r=>r.id===owner);
  if(!region||!fullness||!geometry.seaVertices.has(to.key)||!nodes.has(from.key)||edges.some(e=>e.id===key))throw Error('GEO2 invalid_delta_terminal');
  const prior=nodes.get(to.key);if(prior&&prior.kind!=='sea')throw Error('GEO2 conflicting_delta_terminal');
  nodes.set(to.key,{id:to.key,kind:'sea'});
  edges.push({id:key,from:from.key,to:to.key,regionId:owner,height:region.heightLevel,fullness:fullness as RiverFullness});
 }
 return {...hydrology,network:{nodes:[...nodes.values()],edges}};
}
function localLakeGrid(state:Detail1State|undefined):boolean{
 return state?.version===3&&!!state.smallLakes&&!state.poiIdentities&&!state.poiFootprints.length;
}
function geometryPlanInput(map:MapSnapshot,boundaryMap?:MapSnapshot,continuationKeys?:ReadonlySet<string>){
 const origin=map.physicalGrid?.grid.origin??{x:0,y:0};
 const cells=projectOneMile(oneMileSources(map),origin).map(row=>row.cell);
 const marks=regionMarkKeys(map);
 const widths=new Map(([1,2,3,4,5] as const).map(f=>[f,detailSourcePixelToWorld({x:getRiverWidth(getHexWidth(28),f),y:0}).x]));
 const lakeInputs=geometryLakeInputs(map,origin);
 const hydrology=geometryRiverHydrology(boundaryMap??map);
 const retainedEdges=new Set(map.rivers.flatMap(r=>r.sectors.flatMap(s=>s.edgeKeys)));
 const scopedHydrology=boundaryMap?{...hydrology,network:{...hydrology.network,edges:hydrology.network.edges.filter(e=>retainedEdges.has(e.id))},internalLakeEdges:new Map([...(hydrology.internalLakeEdges??[])].filter(([k])=>retainedEdges.has(k)))}:hydrology;
 // A local lake overlay does not author or lock any projected point.
 return {map:localLakeGrid(map.physicalGrid)?{...map,physicalGrid:undefined}:map,origin,liveRivers:detailMapRiverGeometry(map,origin),marks,
  landCells:map.regions.flatMap(r=>r.hexes).filter(c=>!['lake','sea'].includes(map.hexTerrainByKey.get(hexKey(c))?.terrainOverride??'')),
  riverInput:{rivers:map.rivers,marks,origin,cells,seed:map.generation.masterSeed},
  riverContext:{hydrology:scopedHydrology,candidates:map.candidateHexes,continuationKeys},widths,lakeInputs};
}
/** A display scene is detached from the accepted document. In particular,
 * opening an old map at one mile does not accept a GeometryPlan or migrate it.
 * Every dependent layer is prepared before the controller replaces the scene. */
function prepareAutomaticOneMileScene(map:MapSnapshot):Detail1State {
 checkedRiverMap(map);
 const scene=prepareAutomaticSceneCandidate({...geometryPlanInput(map),scopePolicy:'automatic_presentation'});
 return finishAutomaticOneMileScene(map,scene);
}
function finishAutomaticOneMileScene(map:MapSnapshot,scene:Detail1State):Detail1State {
 const state=map.physicalGrid?.fineCellEdits ? {...scene,fineCellEdits:map.physicalGrid.fineCellEdits} : scene;
 validateOneMileMap(map,state);
 const local=localLakeGrid(map.physicalGrid)?map.physicalGrid:undefined;
 return {...state,viewStep:1,...(local?.selectedCell?{selectedCell:local.selectedCell,selectedWorldPoint:local.selectedWorldPoint}:{})};
}
function scopedGeometryBoundary(map:OneMileDocumentMap,state:Detail1State){
 const refinement=state.geometryRefinement;if(!refinement)throw Error('GEO2 missing_scoped_refinement');
 const widths=new Map(([1,2,3,4,5] as const).map(f=>[f,detailSourcePixelToWorld({x:getRiverWidth(getHexWidth(28),f),y:0}).x]));
 // Current road half-stroke1.5px; each rail point is at most
 // hypot(11,4+2)+1.1/2 <14px from its crossing axis, including end caps.
 // This outward envelope changes no road/rail width or physical calibration.
 return prepareGeometryRefinementBoundary({...refinementSourceInput(map,state,refinement.riverPlan),widths,lakeInputs:geometryLakeInputs(map,state.grid.origin),roadPaddingMiles:detailSourcePixelToWorld({x:14,y:0}).x},refinement);
}
function reconcilePoiMetadata(before: MapSnapshot, after: MapSnapshot, moves: ReadonlyMap<string,string|null> = new Map(), creationMode?: GenerationMode): MapSnapshot {
  const previous = poiNameLocators(before);
  const live = poiNameLocators(after);
  const values: DiscoveryMap = {};
  const sourceIds: Record<string,string> = {};
  const moved = new Map([...moves].map(([from,to]) => [to, from]));
  const regions = new Map(after.regions.map(region => [region.id, region]));
  for (const owner of live) {
    const source = moved.get(owner) ?? owner;
    const identity = previous.has(source) ? before.vttPoiSourceIds?.[source] : undefined;
    if (identity) sourceIds[owner] = identity;
    else if (!previous.has(source) && creationMode !== undefined && typeof crypto.randomUUID === 'function') {
      sourceIds[owner] = crypto.randomUUID();
    }
    const existing = source === owner ? after.poiDiscovery?.[owner] : before.poiDiscovery?.[source];
    if (existing) values[owner] = existing;
    else if (!previous.has(source)) {
      const [prefix, id, cell] = owner.split(':');
      const region = prefix === 'waterPoi' ? undefined : regions.get(Number(id));
      // Manual edits follow the active profile even inside imported regions.
      // Other transitions may reconcile places from several region profiles.
      if (creationMode === 'mythic') continue;
      if (creationMode === undefined) {
        const origin = prefix === 'waterPoi' ? after.regions.find(r => r.hexes.some(h => hexKey(h) === id)) : region;
        if (origin?.generationMode === 'mythic' || (!origin && after.regions.every(r => r.generationMode === 'mythic'))) continue;
      }
      const kind = prefix === 'waterPoi' ? 'water:' + after.waterPoiByKey.get(id)
        : region && hasCentralPoi(region) && hexKey(region.centerHex) === cell ? region.centralPoiKind
        : region?.pointOfInterestKinds?.[cell];
      values[owner] = assignDiscovery(kind ?? 'none', after.generation.masterSeed, owner);
    }
  }
  const discovery = after.poiDiscovery || Object.keys(values).length ? {poiDiscovery:values} : {};
  const identities = after.vttPoiSourceIds || Object.keys(sourceIds).length ? {vttPoiSourceIds:sourceIds} : {};
  return {...after, ...discovery, ...identities};
}

function crowsLandPoiKinds(map: Pick<MapSnapshot, 'regions' | 'hexTerrainByKey'>) {
  const live = poiNameLocators({ regions: map.regions, waterPoiByKey: new Map() });
  const byId = new Map(map.regions.map(region => [String(region.id), region]));
  return (owner: string) => {
    if (!live.has(owner)) return undefined;
    const [, id, key] = owner.split(':');
    const region = byId.get(id);
    const central = region && hasCentralPoi(region) && hexKey(region.centerHex) === key;
    const kind = central ? region.centralPoiKind : region?.pointOfInterestKinds?.[key];
    return waterKindAt(map.hexTerrainByKey, key) === 'land' ? kind : undefined;
  };
}

function actualHexKeys(map: Pick<MapSnapshot, 'regions' | 'hexTerrainByKey'>) {
  return new Set([...map.regions.flatMap(region => region.hexes.map(hexKey)),...map.hexTerrainByKey.keys()]);
}

function retainedCrowsEnvironment(map: MapSnapshot, layer = map.crowsEnvironmentByHex): CrowsEnvironmentByHex | undefined {
  if (!layer) return;
  const cells=actualHexKeys(map);
  const kept=Object.entries(layer).filter(([key])=>cells.has(key));
  return kept.length ? Object.fromEntries(kept) : undefined;
}

function retainCrowsSettlements(map: MapSnapshot, moves: ReadonlyMap<string, string | null> = new Map()): MapSnapshot {
  if (!map.crowsSettlements) return map;
  return {...map,crowsSettlements:rebindCrowsSettlements(map.crowsSettlements,crowsLandPoiKinds(map),moves)};
}

function prepareSourceTransition(before:MapSnapshot,candidate:MapSnapshot,moves:ReadonlyMap<string,string|null>=new Map(),permittedScopeRemovals:GeometryScopeRemovalIntent={},creationMode?:GenerationMode,routeReplacement?:DetailRouteReplacement):MapSnapshot{
 candidate=retainCrowsSettlements(reconcilePoiMetadata(before,candidate,moves,creationMode),moves);
 if (candidate.crowsEnvironmentByHex) candidate={...candidate,crowsEnvironmentByHex:retainedCrowsEnvironment(candidate)};
 const layer=before.physicalGrid;
 if(!layer?.geometryRefinement)return candidate;
 const accepted=candidate.physicalGrid??layer;
 const preserveSmallLakes=(state:Detail1State|undefined)=>state&&accepted.smallLakes?{...state,smallLakes:accepted.smallLakes}:state;
 if(!accepted.globalAuthoredState&&accepted.geometryRefinement&&validateGeometryRefinementSource(refinementSourceInput(candidate,accepted,accepted.geometryRefinement.riverPlan),accepted.geometryRefinement))return candidate;
 const source=detailAuthoredState(accepted);
 const sourceMap={...candidate,physicalGrid:source};
 const live=poiNameLocators(sourceMap,true);
 const removals=new Map(moves);
 for(const alias of Object.keys(source.poiIdentities?.byLegacyRef??{}))if(!live.has(alias)&&!removals.has(alias))removals.set(alias,null);
 const authored=reconcileDetailGeography(sourceMap,detailMapRiverGeometry(sourceMap,source.grid.origin),removals,routeReplacement)!;
 const priorRegions=new Set(before.regions.map(r=>r.id));
 if(accepted.globalAuthoredState||candidate.regions.some(r=>!priorRegions.has(r.id))){
  // Project changed authored input before composing: the old layer is stale
  // until a new complete plan has passed its existing dependency checks.
  const projected=projectGeometryRefinementEdit(refinementSourceInput({...candidate,physicalGrid:authored},authored,layer.geometryRefinement.riverPlan),layer.geometryRefinement,permittedScopeRemovals);
  if(projected.status==='error')throw Error(`GEO2 scoped_closure_pending: ${projected.code}`);
  const retainedMap={...candidate,...projected.input.map,physicalGrid:{...projected.input.map.physicalGrid,version:4 as const,geometryRefinement:layer.geometryRefinement}} as MapSnapshot;
  const result=prepareGeometryPlan({...geometryPlanInput(retainedMap,candidate,projected.continuationKeys),authoredState:projected.input.map.physicalGrid});
  if(result.status==='error')throw Error(`GEO2 ${result.stage}: ${result.refs.join('; ')}`);
  const scoped=composeScopedDetailState(authored,result.status==='prepared'?result.geometryRefinement:layer.geometryRefinement),map={...candidate,physicalGrid:preserveSmallLakes(scoped)},boundary=scopedGeometryBoundary(map,scoped);
  if(geometryBoundaryHasValidClosure(boundary))return map;
  // Potential pairs are not confirmed defects or permission to move them.
  // Until exact mixed closure is integrated, preserve the complete old state.
  throw Error(`GEO2 scoped_closure_pending: ${boundary.status==='error'?boundary.code:'potential_boundary_dependency'}`);
 }
 const map={...candidate,physicalGrid:{...accepted,version:4 as const,geometryRefinement:layer.geometryRefinement}};
 const result=prepareGeometryPlan({...geometryPlanInput(map),authoredState:authored});
 if(result.status==='error')throw Error(`GEO2 ${result.stage}: ${result.refs.join('; ')}`);
 return {...candidate,physicalGrid:preserveSmallLakes(result.candidateState)};
}
function validateOneMileMap(map:OneMileDocumentMap,state:Detail1State):void{
 if(map.knave&&state.source.physicalConvention!=='unknown')throw Error('DETAIL1 unproven_knave_source_convention');
 const authored=detailAuthoredState(state);
 if(!localLakeGrid(state))validateDetailGeographyFootprints({...map,physicalGrid:authored},detailMapRiverGeometry(map,state.grid.origin),authored);
 if(state.geometryRefinement){
  if(map.rivers.some(r=>r.deltaParentRiverId!==undefined))validateEditedRiverDeltas([],map.rivers,buildManualRiverGeometryContext(map).geometry);
  if(state.globalAuthoredState){
   const boundary=scopedGeometryBoundary(map,state);
   if(!geometryBoundaryHasValidClosure(boundary))throw Error(`GEO2 scoped_boundary_requires_closure: ${boundary.status==='error'?boundary.code:'potential_dependency'}`);
  }else if(!validateGeometryRefinementSource(refinementSourceInput(map,state,state.geometryRefinement.riverPlan),state.geometryRefinement))throw Error('GEO2 stale_source_fingerprint');
  if(!state.globalAuthoredState){
   if(state.geometryRefinement.riverPlan.terminations.some(t=>t.kind==='continuation'))throw Error('GEO2 continuation_requires_scoped_source');
   const lakes=prepareRefinementLakeModes(geometryLakeInputs(map,state.grid.origin));
   if(lakes.status!=='prepared'||lakes.lakes.length!==state.geometryRefinement.riverPlan.lakes.length||lakes.lakes.some(l=>{const old=state.geometryRefinement!.riverPlan.lakes.find(old=>old.lakeId===l.lakeId);return !old||(['tiles','emoji','color'] as const).some(mode=>l.modes[mode].signature!==old.modes[mode].signature);}))throw Error('GEO2 stale_lake_contours');
  }
 }
 const cells=projectOneMile(oneMileSources(map),state.grid.origin);
 const smallLakes=map.physicalGrid?.smallLakes??state.smallLakes;
 if(smallLakes)validateSmallLakeSupport(smallLakes,cells);
 parseFineCellEdits(state.fineCellEdits??{},cells,id=>Object.prototype.hasOwnProperty.call(BIOMES,id));
 if(state.selectedCell&&!cells.some(row=>row.cell.q===state.selectedCell!.q&&row.cell.r===state.selectedCell!.r))throw Error('DETAIL1 stale_fine_selection');
}
function importedOneMileMap(data:HexcrawlSaveData):OneMileDocumentMap{
 return {...data.map,toponymSeed:data.map.toponyms?.seed??legacyToponymSeed(data.map.regions),
  hexTerrainByKey:new Map(Object.entries(data.map.terrainByHexKey)),biomeOverrideByHexKey:new Map(Object.entries(data.map.biomeOverrideByHexKey??{})),waterPoiByKey:new Map(Object.entries(data.map.waterPoiByHexKey??{})),seas:data.map.seas??[],riverFeatures:data.map.riverFeatures??emptyRiverFeatures()};
}
function validateImportedOneMile(data:HexcrawlSaveData):void{
 validateDetail1Document(data.map.physicalGrid,data.version,undefined,state=>validateOneMileMap(importedOneMileMap(data),state));
}

/** Use the same world geometry for the editor and for a detached import. */
function smallLakeProtectionForMap(map:OneMileDocumentMap,state:Detail1State):SmallLakeProtection{
 const origin=state.grid.origin,grid=createDetailGrid(1,origin),detail=state.geometryRefinement;
 const world=(x:number,y:number)=>detailSourcePixelToWorld({x,y},origin);
 const baseRoads=renderRoadSegments(map.roads,0,0),refined=detail?.roads;
 const segments=new Set(refined?.roads.map(r=>JSON.stringify([r.roadId,r.sourceRoadSegmentKey])));
 const crossings=new Set(refined?.crossings.map(c=>c.key));
 return {
  roads:[...refined?.roads.map(r=>({ref:String(r.roadId),points:r.points}))??[],
   ...baseRoads.filter(r=>!segments.has(JSON.stringify([r.roadId,r.segmentKey]))).map(r=>({ref:String(r.roadId),points:[world(r.x1,r.y1),world(r.x2,r.y2)]}))],
  crossings:[...refined?.crossings.map(c=>({ref:c.key,points:c.bankPath}))??[],
   ...renderRiverCrossings(baseRoads,map.crossings).filter(c=>!crossings.has(c.key)).map(c=>({ref:c.key,points:[world(c.x,c.y)]}))],
  anchors:localLakeGrid(state)?[...poiNameLocators(map,true)].map(ref=>{
   const cell=parseHexKey(ref.slice(ref.lastIndexOf(':')+1));
   return {ref,point:detailCellCenter(createDetailGrid(6,origin),cell)};
  }):state.poiFootprints.flatMap(fp=>[
   ...(!detailFootprintHasOutline(fp,grid)?[{ref:fp.poiId,point:detailFootprintWorldAnchor(fp,grid)}]:[]),
   ...fp.attachments.map(a=>({ref:fp.poiId,point:a.kind==='route'?a.entry:a.contact})),
  ]),
 };
}

/** Prepare the fine lake layer against the finished terrain, paths and POIs. */
function prepareGeneratedSmallLakes(before:MapSnapshot,map:MapSnapshot,generated:readonly Region[]){
 const origin=map.physicalGrid?.grid.origin??{x:0,y:0};
 const grid=createDetailGrid(1,origin),baseGrid=createDetailGrid(6,origin);
 const source=oneMileSources(map),previous=projectOneMile(oneMileSources(before),origin);
 const coverage=new Map(projectOneMile(source,origin).map(row=>[hexKey(row.cell),row]));
 const previouslyCovered=new Set(previous.filter(hasFullOneMileSupport).map(row=>hexKey(row.cell)));
 const centers=new Set(map.regions.map(r=>hexKey(worldToDetailCell(grid,detailCellCenter(baseGrid,r.centerHex)))));
 const owners=new Map(generated.flatMap(r=>r.hexes.map(c=>[hexKey(c),r.biomeId] as const)));
 const biomes=new Map(map.regions.flatMap(r=>r.hexes.map(c=>[hexKey(c),r.biomeId] as const)));
 const acceptedSource=new Set(source.map(row=>hexKey(row.cell)));
 const layer=map.physicalGrid?.smallLakes;
 const support=layer&&prepareSmallLakeSupport(layer,[...coverage.values()]);
 const losses=[...support?.losses??[]];
 if(support?.losses.length&&map.physicalGrid)map={...map,physicalGrid:{...map.physicalGrid,smallLakes:support.layer}};
 const reserved=new Set(support?.layer.lakes.flatMap(lake=>lake.cells.map(hexKey)));
 const eligible=generated.length?[...coverage.values()].flatMap(row=>{
  const key=hexKey(row.cell);
  if(previouslyCovered.has(key)||centers.has(key)||reserved.has(key)||!hasFullDrySupport(row))return [];
  const overlaps=oneMileSourceOverlaps(row.cell,origin,acceptedSource);
  if(!overlaps.some(hit=>owners.has(hexKey(hit.cell))))return [];
  const owner=hexKey(overlaps[0].cell),biome=owners.get(owner)??biomes.get(owner);
  return biome?[{cell:row.cell,chance:getLakeChanceForBiome(biome)}]:[];
 }):[];
 const footprints=rollSmallLakeFootprints(eligible,map.generation.masterSeed,LAKE_EXPANSION_CHANCE);
 if(!footprints.length&&!support?.layer.lakes.length)return {map,scene:null,losses};
 let scene:Detail1State|null=null;
 try{scene=prepareAutomaticOneMileScene(map);}
 catch(error){
  // An already unsupported detail view cannot certify any new shoreline.
  // Keep the ordinary source region available independently of that view.
  if(!(error instanceof OneMileGeometryConflict)||support?.layer.lakes.length&&!localLakeGrid(map.physicalGrid))throw error;
  generationLog.detail('Automatic small lakes skipped: detail geometry conflict',{stage:error.stage,components:footprints.length});
 }
 const geometry=scene??map.physicalGrid;
 if(!geometry)return {map,scene,losses};
 const protection=smallLakeProtectionForMap(map,geometry);

 // Retain each lake whose accepted terrain and protected features still permit it.
 const existing=support?.layer.lakes??[];
 const retained=existing.filter(lake=>{
  const {conflict}=prepareSmallLakeShore(lake,origin,protection);
  if(conflict)losses.push(lake);
  return !conflict;
 });
 const allocation=prepareAcceptedSmallLakeViews(retained);
 const batch=prepareAutomaticSmallLakeBatch(scene?footprints:[],layer?.nextId??1,origin,protection,allocation.reserved);
 const lakes=[...retained,...batch.lakes],{nextId}=batch;
 if(lakes.length===existing.length&&nextId===(layer?.nextId??1)&&lakes.every((lake,i)=>lake===existing[i]))return {map,scene,losses};
 const physicalGrid=map.physicalGrid??{schema:geometry.schema,version:3 as const,active:true as const,grid:geometry.grid,source:geometry.source,viewStep:6 as const,poiFootprints:[],fineCellEdits:{}};
 return {map:{...map,physicalGrid:{...physicalGrid,smallLakes:{nextId,lakes}}},scene,losses};
}

function checkedRiverMap<T extends MapSnapshot>(map:T):T{
  validateDetail1Document(map.physicalGrid,map.physicalGrid?.version===4?16:map.physicalGrid?15:10,undefined,state=>validateOneMileMap(map,state));
  map=withLegacySeas(map);
  assertEditorNames(map);
  validateKnaveLayer(map.knave,knaveMapContext(map),10,map.regions.some(r=>r.generationMode==='mythic')?'mythic':'classic');
  validateRiverCounter(map.rivers,map.nextRiverId);
  validateMapRiverFeatures(map.riverFeatures,map.rivers,map.regions,map.hexTerrainByKey,map.crossings);
  return map;
}

type RiverEditOptions={crossingKinds?:Record<string,RiverCrossingKind>;featureEdits?:FeatureEdit[];confirmed?:boolean};
function deriveRapidKeys({rivers,crossings,regions,riverFeatures}:Pick<MapSnapshot,'rivers'|'crossings'|'regions'|'riverFeatures'>){
    const crossingEdgeKeys = new Set(crossings.map((crossing) => crossing.riverEdgeKey));
    const regionHeightById = new Map(regions.map((region) => [region.id, region.heightLevel]));
    const rapidEdgeKeys = new Set<string>();
    for (const river of rivers) {
      const fullnessByEdge = getRiverSectorFullnessByEdge(river);
      const assignedRegionByEdge = getRiverSectorAssignedRegionByEdge(river);
      const fallbackFullness = getRiverFallbackFullness(river);
      for (let index = 1; index < river.vertexPath.length; index += 1) {
        const riverEdgeKey = edgeKey(river.vertexPath[index - 1], river.vertexPath[index]);
        if (crossingEdgeKeys.has(riverEdgeKey)) continue;
        const fullness = fullnessByEdge.get(riverEdgeKey) ?? fallbackFullness;
        const heightLevel = regionHeightById.get(assignedRegionByEdge.get(riverEdgeKey) ?? river.regionId) ?? 1;
        const override=riverFeatures.rapids.find(e=>e.riverId===river.id&&e.edgeKey===riverEdgeKey)?.state;
        if (override==='on'||override!=='off'&&hasRiverRapids({ fullness, heightLevel }, () => getStableRandomValue(`${river.id}:${riverEdgeKey}`))) {
          rapidEdgeKeys.add(riverEdgeKey);
        }
      }
    }
    return rapidEdgeKeys;
}
function deriveWaterfalls({rivers,regions,riverFeatures}:Pick<MapSnapshot,'rivers'|'regions'|'riverFeatures'>,positionedHexes:{hexes:AxialHex[]},lakeVertices:ReturnType<typeof getLakeVertices>){
    const all = positionedHexes.hexes;
    if (all.length === 0) return [];

    const minBaseX = Math.min(...all.map((hex) => toPixel(hex.q, hex.r).x));
    const minBaseY = Math.min(...all.map((hex) => toPixel(hex.q, hex.r).y));
    const offsetX = (HEX_SIZE * SQRT3) / 2 - minBaseX;
    const offsetY = HEX_SIZE - minBaseY;
    const regionHeightById = new Map(regions.map((region) => [region.id, region.heightLevel]));
    const lakeVertexKeys = new Set(lakeVertices.map((vertex) => vertex.key));
    const confluenceVertexKeys = new Set(getRiverConfluences(rivers).map((confluence) => confluence.vertexKey));
    const riverStartVertexKeys = new Set(rivers.flatMap((river) => river.vertexPath[0] ? [river.vertexPath[0].key] : []));
    const waterfallsByVertexKey = new Map<string, { key: string; vertexKey: string; x: number; y: number }>();

    for (const river of rivers) {
      const fullnessByEdge = getRiverSectorFullnessByEdge(river);
      const fallbackFullness = getRiverFallbackFullness(river);
      const assignedRegionByEdge = getRiverSectorAssignedRegionByEdge(river);
      for (let index = 0; index < river.vertexPath.length; index += 1) {
        const vertex = river.vertexPath[index];
        if (waterfallsByVertexKey.has(vertex.key)) continue;

        const adjacentEdgeKeys = [
          index > 0 ? edgeKey(river.vertexPath[index - 1], vertex) : undefined,
          index < river.vertexPath.length - 1 ? edgeKey(vertex, river.vertexPath[index + 1]) : undefined
        ].filter((edge): edge is string => edge !== undefined);
        const heightLevel = Math.max(...adjacentEdgeKeys.map((edge) =>
          regionHeightById.get(assignedRegionByEdge.get(edge) ?? river.regionId) ?? 1
        )) as RegionHeightLevel;
        const fullness = Math.max(...adjacentEdgeKeys.map((edge) =>
          fullnessByEdge.get(edge) ?? fallbackFullness
        )) as RiverFullness;

        const override=riverFeatures.waterfalls.find(e=>e.vertexKey===vertex.key)?.state;
        if (override==='off'||override!=='on'&&!hasRiverWaterfall({
          fullness,
          heightLevel,
          isRiverStart: riverStartVertexKeys.has(vertex.key),
          isConfluence: confluenceVertexKeys.has(vertex.key),
          touchesLake: lakeVertexKeys.has(vertex.key)
        }, () => getStableRandomValue(`waterfall:${vertex.key}`))) continue;

        waterfallsByVertexKey.set(vertex.key, {
          key: `river-waterfall-${vertex.key}`,
          vertexKey: vertex.key,
          x: vertex.x + offsetX,
          y: vertex.y + offsetY
        });
      }
    }

    return Array.from(waterfallsByVertexKey.values());
}
function regionMarkKeys(map:Pick<MapSnapshot,'regions'|'rivers'|'crossings'|'riverFeatures'|'hexTerrainByKey'>){
  const all=map.regions.flatMap(r=>r.hexes),hidden=new Set([...getLakeEdgeKeys(all,map.hexTerrainByKey),...getSeaEdgeKeys(map.hexTerrainByKey)]);
  return {rapids:new Set([...deriveRapidKeys(map)].filter(key=>!hidden.has(key))),
    waterfalls:new Set(deriveWaterfalls(map,{hexes:all},getLakeVertices(all,map.hexTerrainByKey)).map(v=>v.vertexKey))};
}
/** Authored labels use the same physical identities and visibility as the map.
 * Composite suffixes are opaque: in particular Crossing.key is never split. */
type EditorObjectMap=Pick<MapSnapshot,'regions'|'rivers'|'roads'|'crossings'|'obstacles'|'hexTerrainByKey'|'waterPoiByKey'|'riverFeatures'>&{seas?:SeaRecord[]};
type EditorObject={key:string;type:'sea'|'road'|'obstacle'|'crossing'|'rapid'|'waterfall';hex?:AxialHex;riverId?:number;edgeKey?:string;vertexKey?:string;roadId?:number;segmentKey?:string};
function editorObjects(map:EditorObjectMap):EditorObject[]{
  const objects:EditorObject[]=[],hexes=map.regions.flatMap(r=>r.hexes);
  const hexByEdge=new Map<string,AxialHex>(),hexByVertex=new Map<string,AxialHex>();
  for(const h of hexes){for(const edge of getHexEdgeKeys(h))if(!hexByEdge.has(edge))hexByEdge.set(edge,h);for(const vertex of getHexCornerPoints(h))if(!hexByVertex.has(vertex.key))hexByVertex.set(vertex.key,h);}
  const edgeHex=(key:string)=>hexByEdge.get(key);
  const unique=<T,>(items:T[],key:(item:T)=>string)=>{const counts=new Map<string,number>();for(const item of items)counts.set(key(item),(counts.get(key(item))??0)+1);return items.filter(item=>counts.get(key(item))===1);};
  for(const sea of map.seas??[])objects.push({key:`sea:${sea.id}`,type:'sea',hex:parseHexKey([...sea.hexKeys].sort(compareWaterHexes)[0])});
  for(const road of unique(map.roads,r=>String(r.id)))if(road.segments.length)objects.push({key:`road:${road.id}`,type:'road',hex:road.segments[0].from,roadId:road.id,segmentKey:normalizeRoadSegmentKey(road.segments[0].from,road.segments[0].to)});
  for(const o of unique(map.obstacles??[],o=>String(o.id)))objects.push({key:`obstacle:${o.id}`,type:'obstacle',hex:o.hex});
  for(const c of unique(map.crossings,c=>c.key))objects.push({key:`crossing:${c.key}`,type:'crossing',hex:edgeHex(c.riverEdgeKey),roadId:c.roadId,segmentKey:c.roadSegmentKey});
  const hidden=new Set([...getLakeEdgeKeys(hexes,map.hexTerrainByKey),...getSeaEdgeKeys(map.hexTerrainByKey)]);
  for(const river of unique(map.rivers,r=>String(r.id)))for(const edge of deriveRapidKeys({...map,rivers:[river]}))if(!hidden.has(edge))objects.push({key:`rapid:${river.id}:${edge}`,type:'rapid',hex:edgeHex(edge),riverId:river.id,edgeKey:edge});
  // deriveWaterfalls deduplicates a shared physical vertex across all rivers.
  for(const waterfall of deriveWaterfalls(map,{hexes},getLakeVertices(hexes,map.hexTerrainByKey))){
    const river=map.rivers.find(r=>r.vertexPath.some(v=>v.key===waterfall.vertexKey));
    objects.push({key:`waterfall:${waterfall.vertexKey}`,type:'waterfall',hex:hexByVertex.get(waterfall.vertexKey),riverId:river?.id,vertexKey:waterfall.vertexKey});
  }
  return objects;
}
function editorNameLocators(map:EditorObjectMap):Set<string>{return new Set([...poiNameLocators(map),...editorObjects(map).map(o=>o.key)]);}
class AuthoredNameConflict extends Error{
  constructor(readonly key:string,readonly pair:{ru:string;en:string}){super(`authored_name_loss:${key}`);this.name='AuthoredNameConflict';}
}
function assertEditorNames(map:EditorObjectMap & {editorNames?:EditorNames}):void{
  const names=map.editorNames===undefined?{}:map.editorNames;
  if(!Object.keys(names).length){assertPoiEditorNames(names,new Set());return;}
  const live=editorNameLocators(map);
  for(const [key,pair]of Object.entries(names))if(!live.has(key))throw new AuthoredNameConflict(key,pair);
  assertPoiEditorNames(names,live);
}
function authoredNameError(error:unknown,language:Language):string|undefined{
  if(!(error instanceof AuthoredNameConflict))return;
  const label=error.pair[language]||error.pair.ru||error.pair.en;
  return language==='ru'?`Изменение удалит авторское имя «${label}». Сначала очистите его явно. Карта не изменена.`:`The edit would remove the authored name “${label}”. Clear it explicitly first. Your map is unchanged.`;
}
/** E7 prepares a complete candidate without history, RNG, reconciliation or live
 * setters. All authored dependency records survive literally or the edit fails. */
function prepareRegionMapEdit(map:MapSnapshot,edit:RegionEdit):MapSnapshot{
  const geometry=prepareRegionGeometry(map,edit,{
    biome:id=>{
      if(!Object.prototype.hasOwnProperty.call(BIOMES,id))return undefined;
      const biome=BIOMES[id as BiomeId];
      return {heightLevel:biome.heightLevel,biomeId:biome.id,biomeLabel:biome.label,biomePrimaryEmoji:biome.primaryEmoji,
        biomeSecondaryEmojis:[...biome.secondaryEmojis],biomeEmojiLabel:biome.primaryEmoji+biome.secondaryEmojis.join('')};
    },
    compatible:(a,b)=>a===b||isBiomesCompatible(a as BiomeId,b as BiomeId,BIOME_COMPATIBILITY_MATRIX),
    size:getRegionSizeCategory,
    inKingdomArea:(id,h)=>{const kingdom=map.kingdoms?.find(k=>k.id===id);return !!kingdom&&kingdomKeys(kingdom.origin).has(hexKey(h));}
  });
  if(geometry.regions===map.regions)return map;
  checkedRiverMap(map);
  let candidate:MapSnapshot={...map,regions:geometry.regions};
  const poiMoves = new Map<string,string>();
  if(geometry.poiTransfer){
    const identity=prepareRegionPoiIdentity(map.toponyms,map.tags??emptyTags(),geometry.poiTransfer);
    const transfer=geometry.poiTransfer,from=`poi:${transfer.fromRegionId}:${transfer.hexKey}`,to=`poi:${transfer.toRegionId}:${transfer.hexKey}`;
    const authored=map.editorNames??{};
    if(Object.prototype.hasOwnProperty.call(authored,to))throw new RegionEditError('identity_conflict',to);
    const editorNames=Object.fromEntries(Object.entries(authored).map(([key,v])=>[key===from?to:key,v]));
    candidate={...candidate,...identity,editorNames};
    poiMoves.set(from,to);
    if(map.knave)candidate.knave=remapKnavePois(map.knave,knaveMapContext(map),knaveMapContext(candidate),poiMoves);
  }
  // A road keeps its origin regionId even when a cell underneath it changes
  // owner. Size changes cannot silently invent another road or waive a minimum.
  for(const next of candidate.regions){
    const prior=map.regions.find(r=>r.id===next.id)!;
    const minimum=(r:Region)=>r.biomeLandType==='settled'&&!r.isTract?getSettledMainRoadLimit(r):0;
    const count=map.roads.filter(r=>r.regionId===next.id&&r.segments.some(s=>s.kind==='road')).length;
    if(count<minimum(next)&&(minimum(next)!==minimum(prior)||next.sizeCategory!==prior.sizeCategory))
      throw new RegionEditError('road_minimum',String(next.id),String(count),String(minimum(next)));
  }
  const before=buildManualRiverGeometryContext(map),after=buildManualRiverGeometryContext(candidate);
  const transfer=edit.type==='transfer_hex'?edit:undefined;
  const support=(r:River,ctx:ReturnType<typeof buildManualRiverGeometryContext>)=>JSON.stringify(r.vertexPath.map((v,i)=>{
    const key=i?edgeKey(r.vertexPath[i-1],v):undefined;
    const owner=key?r.sectors.find(s=>s.edgeKeys.includes(key))?.assignedRegionId??r.regionId:undefined;
    return [v.key,key?ctx.edgeOwners(key):null,owner===undefined?null:ctx.geometry.heights.get(owner),ctx.geometry.lakeByVertex.get(v.key),
      ctx.geometry.seaVertices.has(v.key),ctx.geometry.openVertices.has(v.key),ctx.reason?.(v.key,i===0,i===0||i===r.vertexPath.length-1,r)];
  }));
  const affected=map.rivers.filter(r=>support(r,before)!==support(r,after));
  const rivers=map.rivers.map(r=>{
    if(!affected.includes(r))return r;
    try{return rebuildRiverRegionSectors(r,before,after,transfer) as River;}
    catch{throw new RegionEditError('river_owner',`river:${r.id}`);}
  });
  const verifyRiverRule=(verify:()=>void)=>{
    try{verify();}catch(error){
      if(error instanceof RegionEditError)throw error;
      const reason=error instanceof Error?error.message:'';
      if(reason.startsWith('region_river_uphill:')){
        const contact=JSON.parse(reason.slice('region_river_uphill:'.length));
        const riverIds=rivers.filter(r=>r.sectors.some(s=>s.edgeKeys.includes(contact[1])||s.edgeKeys.includes(contact[5]))).map(r=>`river:${r.id}`);
        throw new RegionEditError('region_river_uphill',`region:${contact[2]}`,String(contact[3]),`region:${contact[6]}`,String(contact[7]),...riverIds);
      }
      throw new RegionEditError('river_rule',...affected.map(r=>`river:${r.id}`),reason.split(':').slice(0,2).join(':'));
    }
  };
  verifyRiverRule(()=>validateEditedRiverNetwork(map.rivers,rivers,after,before));
  // Arms participate in directed elevation contacts, while ordinary numeric RIV
  // validation above still keeps BR-009 separate from a 2→1 confluence.
  const heightNetwork=(values:River[],ctx:typeof before)=>buildManualRiverNetwork(values.map(r=>({...r,deltaParentRiverId:undefined})),ctx.geometry).network;
  verifyRiverRule(()=>validateRegionRiverHeights(heightNetwork(map.rivers,before),heightNetwork(rivers,after)));
  verifyRiverRule(()=>validateEditedRiverDeltas(map.rivers,rivers,after.geometry,before.geometry));
  const reentry=getNewRiverLakeReentryViolation(rivers,candidate.regions,candidate.hexTerrainByKey,map.rivers,map.regions,map.hexTerrainByKey);
  if(reentry)throw new RegionEditError('river_reentry',String(reentry.riverId),String(reentry.lakeId));
  candidate={...candidate,rivers};
  // These validators inspect the same unchanged crossing/marker intentions;
  // there is no automatic clearing, route repair or dependency deletion in E7.
  let crossings=map.crossings;
  verifyRiverRule(()=>{crossings=prepareEditedRiverCrossings(map.rivers,rivers,map.roads,map.crossings,(a,b)=>getSharedHexEdgeVertexKeys(a,b)?.sort().join('|'));});
  if(crossings!==map.crossings)throw new RegionEditError('crossing_conflict');
  const eligibility=riverFeatureEligibility(rivers,candidate.regions,candidate.hexTerrainByKey,map.crossings);
  const rapid=map.riverFeatures.rapids.find(e=>e.state==='on'&&!eligibility.rapid(e.riverId,e.edgeKey));
  if(rapid)throw new RegionEditError('river_marker',`river:${rapid.riverId}`,rapid.edgeKey);
  const waterfall=map.riverFeatures.waterfalls.find(e=>e.state==='on'&&!eligibility.waterfall(e.vertexKey));
  if(waterfall)throw new RegionEditError('river_marker',waterfall.vertexKey);
  candidate=prepareSourceTransition(map,candidate,poiMoves);
  checkedRiverMap(candidate);
  validateTags(candidate.tags??emptyTags(),new Set(tagOwners(candidate).keys()),mythicDefinitions);
  return candidate;
}
/** Complete detached map preparation; history/names/tags are prepared by the
 * existing document transaction only after the UI has confirmed any losses. */
function prepareRiverMapEdit(map:MapSnapshot,edit:RiverEdit,options:RiverEditOptions={},preview=false){
  checkedRiverMap(map);
  const physical=buildManualRiverGeometryContext(map),input={rivers:map.rivers,riverFeatures:map.riverFeatures,nextRiverId:map.nextRiverId};
  const result=prepareRiverEdit(input,edit,{...physical,...riverFeatureEligibility(map.rivers,map.regions,map.hexTerrainByKey,map.crossings),
    additionalValidation:(before,after)=>{
      validateEditedRiverDeltas(before,after,physical.geometry);
      const violation=getNewRiverLakeReentryViolation(after,map.regions,map.hexTerrainByKey,before,map.regions,map.hexTerrainByKey);
      if(violation)throw new Error('river_lake_reentry');
    }});
  const deltaArm=edit.type==='create'&&edit.deltaParentRiverId!==undefined
    ? result.rivers.find(r=>r.id===map.nextRiverId)
    : undefined;
  // Replaying the proposal from a detached stream keeps the preview stable.
  // The same map transaction commits both the chosen crossings and the stream.
  const generation=deltaArm?cloneGenerationState(map.generation):map.generation;
  const deltaCrossingKinds=deltaArm?Object.fromEntries(
    reconcileRiverCrossings(map.roads,[deltaArm],map.regions,[],{
      geography:()=>draw(generation,'geography'),poi:()=>draw(generation,'poi')
    },{uniqueKeys:true}).map(c=>[c.key,c.kind])
  ):undefined;
  // A preview may stage a safe candidate, but never supplies an implicit answer
  // to the user's ford/marker choices. The ordinary writer remains strict.
  const deepFords=map.crossings.filter(c=>c.kind==='ford'&&result.rivers.some(r=>r.id===c.riverId&&r.vertexPath.slice(1).some((v,i)=>edgeKey(r.vertexPath[i],v)===c.riverEdgeKey)&&Number(knownRiverEdgeFullness(r,c.riverEdgeKey))>=3&&knownRiverEdgeFullness(r,c.riverEdgeKey)!==knownRiverEdgeFullness(map.rivers.find(old=>old.id===r.id)!,c.riverEdgeKey)));
  const unresolvedCrossings=deepFords.filter(c=>!options.crossingKinds?.[c.key]);
  const crossingKinds=preview?{...Object.fromEntries(unresolvedCrossings.map(c=>[c.key,'bridge' as const])),...options.crossingKinds}:options.crossingKinds;
  const crossings=prepareEditedRiverCrossings(map.rivers,result.rivers,map.roads,map.crossings,(a,b)=>getSharedHexEdgeVertexKeys(a,b)?.sort().join('|'),{...crossingKinds,...deltaCrossingKinds});
  const eligibility=riverFeatureEligibility(result.rivers,map.regions,map.hexTerrainByKey,crossings);
  const invalidFeatures:FeatureEdit[]=[...result.riverFeatures.rapids.filter(e=>e.state==='on'&&!eligibility.rapid(e.riverId,e.edgeKey)).map(e=>({type:'rapid' as const,...e})),...result.riverFeatures.waterfalls.filter(e=>e.state==='on'&&!eligibility.waterfall(e.vertexKey)).map(e=>({type:'waterfall' as const,...e}))];
  const sameFeature=(a:FeatureEdit,b:FeatureEdit)=>a.type===b.type&&(a.type==='rapid'&&b.type==='rapid'?a.riverId===b.riverId&&a.edgeKey===b.edgeKey:a.type==='waterfall'&&b.type==='waterfall'&&a.vertexKey===b.vertexKey);
  const unresolvedFeatures=invalidFeatures.filter(e=>!options.featureEdits?.some(choice=>sameFeature(e,choice)&&choice.state!=='on'));
  const featureEdits=preview?[...unresolvedFeatures.map(e=>({...e,state:'auto' as const})),...options.featureEdits??[]]:options.featureEdits??[];
  const riverFeatures=resolveRiverFeatureEdits(result.riverFeatures,featureEdits,result.rivers,eligibility);
  const removedRiverIds=map.rivers.filter(r=>!result.rivers.some(n=>n.id===r.id)).map(r=>r.id);
  const losses={crossings:map.crossings.filter(c=>!crossings.some(n=>n.key===c.key)).length,rapids:map.riverFeatures.rapids.length-result.riverFeatures.rapids.length,waterfalls:map.riverFeatures.waterfalls.length-result.riverFeatures.waterfalls.length,removedRiverIds};
  const changed=result.rivers!==map.rivers||crossings!==map.crossings||riverFeatures!==map.riverFeatures||result.nextRiverId!==map.nextRiverId;
  const permittedScopeRemovals:GeometryScopeRemovalIntent={riverIds:edit.type==='remove'?new Set([edit.riverId,...map.rivers.filter(r=>edit.includeArms&&r.deltaParentRiverId===edit.riverId).map(r=>r.id)]):new Set<number>()};
  return {map:changed?checkedRiverMap(prepareSourceTransition(map,{...map,...result,crossings,riverFeatures,generation},new Map(),permittedScopeRemovals)):map,losses,unresolvedCrossings,unresolvedFeatures,permittedScopeRemovals,confirmationRequired:changed&&(!!deltaArm||edit.type==='remove'||edit.type==='reverse'||edit.type==='replace'||crossings!==map.crossings||losses.rapids>0||losses.waterfalls>0||invalidFeatures.length>0)};
}

type WaterEditOptions=SeaChoices&{acceptedLosses?:string[];featureEdits?:FeatureEdit[];crossingKinds?:Record<string,RiverCrossingKind>};
type WaterLoss={id:string;type:'lake'|'poi'|'name'|'tag'|'waterPoi'|'crossing'|'obstacle'|'knave'|'discovery';key:string;value:unknown};
/** Full E6 detached preparation. Staged preview answers never reach a setter. */
function prepareWaterMapEdit(map:MapSnapshot,edit:WaterEdit,options:WaterEditOptions={}){
  const geometry=prepareWaterGeometry(map,edit);
  const empty={map,geometry,sea:{choices:[],unresolved:[]} as Pick<ReturnType<typeof prepareSeaIdentity>,'choices'|'unresolved'>,losses:[] as WaterLoss[],smallLakeLosses:[] as SmallLakeLayer['lakes'],unresolvedLosses:[] as WaterLoss[],unresolvedFeatures:[] as FeatureEdit[],unresolvedCrossings:[] as RiverCrossing[],newCrossings:[] as RiverCrossing[],invalidFeatures:[] as FeatureEdit[],confirmationRequired:false};
  if(geometry.hexTerrainByKey===map.hexTerrainByKey)return empty;
  map=checkedRiverMap(map);
  const beforeContext=buildManualRiverGeometryContext(map);
  let candidate:MapSnapshot={...map,regions:geometry.regions,hexTerrainByKey:geometry.hexTerrainByKey,nextLakeId:geometry.nextLakeId};
  const affectedKeys=new Set(geometry.changedHexKeys),losses:WaterLoss[]=[];
  const formerOwner=new Map(map.regions.flatMap(r=>r.hexes.map(h=>[hexKey(h),r.id] as const)));
  const nextOwner=new Map(candidate.regions.flatMap(r=>r.hexes.map(h=>[hexKey(h),r] as const)));
  for(const region of candidate.regions)for(const h of region.hexes)if(!formerOwner.has(hexKey(h))){
    for(const adjacent of getHexNeighbors(h)){const other=nextOwner.get(hexKey(adjacent));
      if(other&&other.id!==region.id&&region.biomeId!==other.biomeId&&!isBiomesCompatible(region.biomeId,other.biomeId,BIOME_COMPATIBILITY_MATRIX))throw new WaterEditError('biome_boundary',String(region.id),String(other.id),hexKey(h));
    }
  }

  const wet=(m:MapSnapshot,h:AxialHex)=>waterKindAt(m.hexTerrainByKey,hexKey(h))!=='land';
  const owner=(m:MapSnapshot,key:string)=>m.regions.find(r=>r.hexes.some(h=>hexKey(h)===key));
  const known=(m:MapSnapshot,key:string)=>!!owner(m,key)||m.hexTerrainByKey.has(key);
  const destination=(m:MapSnapshot,key:string)=>m.regions.some(r=>(!r.isTract&&!r.suppressCentralPoi&&hexKey(r.centerHex)===key)||r.pointsOfInterest.some(h=>hexKey(h)===key));
  const open=(m:MapSnapshot,h:AxialHex)=>!wet(m,h)&&getHexNeighbors(h).some(n=>!known(m,hexKey(n)));
  const removedPoi=new Set<string>(),waterPoiByKey=new Map(map.waterPoiByKey);
  for(const r of map.regions)for(const h of r.pointsOfInterest){const key=hexKey(h);if(affectedKeys.has(key)&&!wet(map,h)&&wet(candidate,h)){
    const entity=`poi:${r.id}:${key}`;removedPoi.add(entity);losses.push({id:entity,type:'poi',key,value:{regionId:r.id,kind:r.pointOfInterestKinds?.[key]}});
  }}
  for(const [key,kind]of map.waterPoiByKey){
    const target=waterKindAt(candidate.hexTerrainByKey,key),before=waterKindAt(map.hexTerrainByKey,key);
    if(target===before)continue;
    const region=owner(candidate,key),allowed=target==='sea'?getWaterPoiKindPool('sea'):target==='lake'?getWaterPoiKindPool(region?.biomeLandType??'wild'):[];
    if(!allowed.includes(kind)){losses.push({id:`waterPoi:${key}`,type:'waterPoi',key,value:kind});waterPoiByKey.delete(key);}
  }
  candidate={...candidate,waterPoiByKey,regions:candidate.regions.map(r=>{
    const points=r.pointsOfInterest.filter(h=>!removedPoi.has(`poi:${r.id}:${hexKey(h)}`));if(points.length===r.pointsOfInterest.length)return r;
    const kinds={...r.pointOfInterestKinds};for(const h of r.pointsOfInterest)if(removedPoi.has(`poi:${r.id}:${hexKey(h)}`))delete kinds[hexKey(h)];
    return {...r,pointsOfInterest:points,pointOfInterestKinds:Object.keys(kinds).length?kinds:undefined};
  })};
  const roadDegree=new Map<string,number>();for(const road of map.roads)for(const s of road.segments)for(const h of[s.from,s.to])roadDegree.set(hexKey(h),(roadDegree.get(hexKey(h))??0)+1);
  for(const road of map.roads)for(const s of road.segments){
    for(const h of[s.from,s.to])if(!wet(map,h)&&wet(candidate,h))throw new WaterEditError('road_water',String(road.id),hexKey(h));
    for(const h of[s.from,s.to])if(roadDegree.get(hexKey(h))===1){
      const wasValid=destination(map,hexKey(h))||open(map,h),isValid=destination(candidate,hexKey(h))||open(candidate,h);
      if(!isValid&&(wasValid||wet(map,h)!==wet(candidate,h)))throw new WaterEditError('road_end',String(road.id),hexKey(h));
    }
  }
  const obstacles=(map.obstacles??[]).filter(o=>{
    if((!wet(map,o.hex)&&wet(candidate,o.hex))||(!wet(map,o.neighborHex)&&wet(candidate,o.neighborHex))){losses.push({id:`obstacle:${o.id}`,type:'obstacle',key:o.edgeKey,value:o});return false;}return true;
  });
  candidate={...candidate,obstacles,candidateHexes:getCandidateHexes(candidate.regions.flatMap(r=>r.hexes),getSeaHexKeys(candidate.hexTerrainByKey))};
  const afterContext=buildManualRiverGeometryContext(candidate);
  const support=(r:River,ctx:ReturnType<typeof buildManualRiverGeometryContext>)=>JSON.stringify(r.vertexPath.map((v,i)=>[v.key,ctx.geometry.lakeByVertex.get(v.key),ctx.geometry.lakeHexCount.get(ctx.geometry.lakeByVertex.get(v.key)??''),ctx.geometry.seaVertices.has(v.key),ctx.geometry.openVertices.has(v.key),ctx.reason?.(v.key,i===0,i===0||i===r.vertexPath.length-1,r)]));
  const rivers=map.rivers.map(r=>{
    if(support(r,beforeContext)===support(r,afterContext))return r;
    try{return rebuildRiverWaterSectors(r,afterContext) as River;}catch{throw new WaterEditError('river_unverified',String(r.id));}
  });
  try{
    validateEditedRiverNetwork(map.rivers,rivers,afterContext,beforeContext);
    validateEditedRiverDeltas(map.rivers,rivers,afterContext.geometry,beforeContext.geometry);
    const reentry=getNewRiverLakeReentryViolation(rivers,candidate.regions,candidate.hexTerrainByKey,map.rivers,map.regions,map.hexTerrainByKey);
    if(reentry)throw new WaterEditError('river_reentry',String(reentry.riverId),String(reentry.lakeId));
  }catch(error){
    if(error instanceof WaterEditError)throw error;
    const reason=error instanceof Error?error.message:String(error);
    const involved=map.rivers.filter(r=>r.vertexPath.some(v=>beforeContext.geometry.lakeByVertex.get(v.key)!==afterContext.geometry.lakeByVertex.get(v.key)||beforeContext.geometry.lakeHexCount.get(beforeContext.geometry.lakeByVertex.get(v.key)??'')!==afterContext.geometry.lakeHexCount.get(afterContext.geometry.lakeByVertex.get(v.key)??'')||beforeContext.geometry.seaVertices.has(v.key)!==afterContext.geometry.seaVertices.has(v.key)||beforeContext.geometry.openVertices.has(v.key)!==afterContext.geometry.openVertices.has(v.key)));
    const network=afterContext.network(rivers).network;
    const lakeNeeds=network.nodes.filter(n=>n.kind==='lake').map(n=>{const inputs=network.edges.filter(e=>e.to===n.id).map(e=>e.fullness!),outputs=network.edges.filter(e=>e.from===n.id).map(e=>e.fullness!);return {id:n.id,area:n.lakeHexCount??0,minimum:minimumLakeHexes(inputs,outputs),inputs,outputs};}).filter(n=>n.minimum!==null&&n.area<n.minimum);
    throw new WaterEditError('river_rule',reason,JSON.stringify({rivers:involved.map(r=>r.id),lakes:lakeNeeds}));
  }
  candidate={...candidate,rivers};
  const hidden=(m:MapSnapshot)=>new Set([...getLakeEdgeKeys(m.regions.flatMap(r=>r.hexes),m.hexTerrainByKey),...getSeaEdgeKeys(m.hexTerrainByKey)]),oldHidden=hidden(map),newHidden=hidden(candidate);
  const crossings=map.crossings.filter(c=>{
    if(newHidden.has(c.riverEdgeKey)&&!oldHidden.has(c.riverEdgeKey)){losses.push({id:`crossing:${c.key}`,type:'crossing',key:c.key,value:c});return false;}return true;
  });
  const unresolvedCrossings:RiverCrossing[]=[],newCrossings:RiverCrossing[]=[];
  for(const road of candidate.roads)for(const segment of road.segments){
    if(wet(candidate,segment.from)||wet(candidate,segment.to))continue;
    const vertices=getSharedHexEdgeVertexKeys(segment.from,segment.to),edge=vertices?.sort().join('|');if(!edge||newHidden.has(edge)||!oldHidden.has(edge))continue;
    const pair=normalizeRoadSegmentKey(segment.from,segment.to);
    for(const river of rivers.filter(r=>r.vertexPath.slice(1).some((v,i)=>edgeKey(r.vertexPath[i],v)===edge))){
      const key=getRiverCrossingKey(road.id,pair,river.id);if(crossings.some(c=>c.key===key))continue;
      const selected=options.crossingKinds?.[key],f=knownRiverEdgeFullness(river,edge);
      if(selected&&(!['bridge','ferry','ford'].includes(selected)||selected==='ford'&&(f===undefined||f>=3)))throw new WaterEditError('crossing_kind',key);
      const crossing:RiverCrossing={key,roadId:road.id,roadSegmentKey:pair,riverId:river.id,riverEdgeKey:edge,kind:selected??'bridge'};
      if(!selected)unresolvedCrossings.push(crossing);newCrossings.push(crossing);crossings.push(crossing);
    }
  }
  if(Object.keys(options.crossingKinds??{}).some(key=>!newCrossings.some(c=>c.key===key)))throw new WaterEditError('crossing_kind');
  const eligibility=riverFeatureEligibility(rivers,candidate.regions,candidate.hexTerrainByKey,crossings);
  const invalid:FeatureEdit[]=[...map.riverFeatures.rapids.filter(e=>e.state==='on'&&!eligibility.rapid(e.riverId,e.edgeKey)).map(e=>({type:'rapid' as const,...e})),...map.riverFeatures.waterfalls.filter(e=>e.state==='on'&&!eligibility.waterfall(e.vertexKey)).map(e=>({type:'waterfall' as const,...e}))];
  const same=(a:FeatureEdit,b:FeatureEdit)=>a.type===b.type&&(a.type==='rapid'&&b.type==='rapid'?a.riverId===b.riverId&&a.edgeKey===b.edgeKey:a.type==='waterfall'&&b.type==='waterfall'&&a.vertexKey===b.vertexKey);
  if(options.featureEdits?.some(e=>e.state==='on'||!invalid.some(f=>same(e,f))))throw new WaterEditError('feature_choice');
  const unresolvedFeatures=invalid.filter(e=>!options.featureEdits?.some(v=>same(e,v)&&v.state!=='on'));
  const riverFeatures=resolveRiverFeatureEdits(map.riverFeatures,[...unresolvedFeatures.map(e=>({...e,state:'auto' as const})),...options.featureEdits??[]],rivers,eligibility);
  candidate={...candidate,crossings,riverFeatures};
  const removedOwners=new Set([...geometry.removedLakeIds.map(id=>`lake:${id}`),...removedPoi]);
  for(const id of geometry.removedLakeIds)losses.push({id:`lake:${id}`,type:'lake',key:`lake:${id}`,value:id});
  const oldNames=map.toponyms,removedNames=new Set([...geometry.removedLakeIds.map(id=>`lake:${id}`),...Array.from(removedPoi,key=>`settlement:${key.slice(4)}`)]);
  const retainedNames=Object.fromEntries(Object.entries(oldNames).filter(([key])=>!removedNames.has(key)));
  const newEntities=getToponymEntities(candidate.regions,rivers,candidate.hexTerrainByKey).filter(e=>!retainedNames[e.key]);
  const names=newEntities.length?synchronizeToponyms(retainedNames,[...Object.entries(retainedNames).map(([key,t])=>({key,kind:t.kind})),...newEntities],map.toponymSeed):retainedNames;
  for(const [key,name]of Object.entries(retainedNames))if(JSON.stringify(names[key])!==JSON.stringify(name))throw new WaterEditError('name_conflict',key);
  for(const [key,name]of Object.entries(oldNames))if(removedNames.has(key))losses.push({id:`name:${key}`,type:'name',key,value:name});
  // No global MB reconciliation: preserved owners keep exact dice and counters.
  const oldTags=map.tags??emptyTags(),instances=oldTags.instances.filter(i=>!removedOwners.has(ownerKey(i.owner)));
  const removedTags=oldTags.instances.filter(i=>removedOwners.has(ownerKey(i.owner)));
  for(const tag of removedTags)losses.push({id:`tag:${tagKey(tag.owner,tag.definitionId)}`,type:'tag',key:ownerKey(tag.owner),value:tag});
  const prefixes=removedTags.map(i=>tagKey(i.owner,i.definitionId)+'|');
  const tags=removedTags.length?{...oldTags,instances,rollCounters:Object.fromEntries(Object.entries(oldTags.rollCounters).filter(([key])=>!prefixes.some(p=>key.startsWith(p))))}:oldTags;
  validateTags(tags,new Set(tagOwners(candidate).keys()),mythicDefinitions);
  const sea=prepareSeaIdentity(map,candidate.hexTerrainByKey,options);
  candidate={...candidate,seas:sea.seas,nextSeaId:sea.nextSeaId};
  const livePoi=editorNameLocators(candidate),authored:EditorNames={};
  for(const [key,name]of Object.entries(map.editorNames??{})){if(livePoi.has(key))authored[key]=name;else {const seaId=key.startsWith('sea:')?Number(key.slice(4)):undefined;const old=seaId===undefined?undefined:map.seas.find(s=>s.id===seaId);const into=old?sea.seas.filter(s=>s.hexKeys.some(k=>old.hexKeys.includes(k))).map(s=>s.id):undefined;losses.push({id:`editorName:${key}`,type:'name',key,value:into?{...name,seaInto:into}:name});}}
  for(const [key,mode] of Object.entries(map.poiDiscovery??{})){
    if(!livePoi.has(key))losses.push({id:`discovery:${key}`,type:'discovery',key,value:mode});
  }
  if(map.knave){
    const removed=knaveLosses(map.knave,knaveMapContext(candidate));
    const layer=structuredClone(map.knave);
    for(const loss of removed){losses.push({id:`knave:${loss.kind}:${loss.key}`,type:'knave',key:loss.key,value:{kind:loss.kind,data:knaveLossValue(layer,loss)}});dropKnaveLoss(layer,loss);}
    candidate={...candidate,knave:layer};
  }
  const physical=candidate.physicalGrid;
  const smallLakes=physical?.smallLakes?.lakes.length
    ?prepareSmallLakeSupport(physical.smallLakes,projectOneMile(oneMileSources(candidate),physical.grid.origin))
    :undefined;
  if(physical&&smallLakes){
    candidate={...candidate,physicalGrid:{...physical,smallLakes:smallLakes.layer}};
  }
  candidate=checkedRiverMap(prepareSourceTransition(map,{...candidate,editorNames:authored,toponyms:names,tags}));assertGeneratedIds(candidate);
  const unresolvedLosses=losses.filter(loss=>!options.acceptedLosses?.includes(loss.id));
  const smallLakeLosses=smallLakes?.losses??[];
  return {map:candidate,geometry,sea,losses,smallLakeLosses,unresolvedLosses,unresolvedFeatures,unresolvedCrossings,newCrossings,invalidFeatures:invalid,confirmationRequired:losses.length>0||sea.choices.length>0||geometry.choices.length>0||invalid.length>0||newCrossings.length>0};
}

function downloadBlob(blob: Blob, filename: string): void {
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function getTimestampForFilename(date = new Date()): string {
  return date.toISOString().replace(/[:.]/g, '-');
}

async function createExportSvgClone(svg: SVGSVGElement, includeScreenCandidates = false): Promise<SVGSVGElement> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll(includeScreenCandidates ? '[data-editor-only]:not([data-editor-only="candidate"])' : '[data-editor-only]')
    .forEach(node => node.remove());
  const viewBox = clone.viewBox.baseVal;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(viewBox.width));
  clone.setAttribute('height', String(viewBox.height));
  clone.style.width = '';
  clone.style.height = '';
  clone.style.transform = '';
  clone.style.willChange = '';

  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = SVG_EXPORT_STYLES;
  clone.insertBefore(style, clone.firstChild);

  const background = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  background.setAttribute('x', '0');
  background.setAttribute('y', '0');
  background.setAttribute('width', String(viewBox.width));
  background.setAttribute('height', String(viewBox.height));
  background.setAttribute('fill', '#0c1423');
  clone.insertBefore(background, style.nextSibling);

  shareExportEngravings(clone);
  await inlineExportImageHrefs(clone);

  return clone;
}

// The fine grid repeats full-size source PNGs thousands of times. Embed each
// distinct engraving once and preserve its original position and transform.
function shareExportEngravings(svg: SVGSVGElement): void {
  const engravings = [...svg.querySelectorAll<SVGImageElement>('image.terrain-engraving')];
  if (!engravings.length) return;
  const namespace = 'http://www.w3.org/2000/svg';
  const defs = document.createElementNS(namespace, 'defs');
  svg.prepend(defs);
  const references = new Map<string,string>();
  for (const image of engravings) {
    const href = image.getAttribute('href');
    if (!href) continue;
    let reference = references.get(href);
    if (!reference) {
      reference = `export-engraving-${references.size}`;
      references.set(href,reference);
      const source = document.createElementNS(namespace,'image');
      source.setAttribute('id',reference);
      source.setAttribute('href',href);
      source.setAttribute('width','1');
      source.setAttribute('height','1');
      source.setAttribute('preserveAspectRatio','none');
      defs.append(source);
    }
    const use = document.createElementNS(namespace,'use');
    const x = image.getAttribute('x'), y = image.getAttribute('y');
    const width = image.getAttribute('width'), height = image.getAttribute('height');
    const placement = `translate(${x} ${y}) scale(${width} ${height})`;
    const rotation = image.getAttribute('transform');
    use.setAttribute('transform',rotation ? `${rotation} ${placement}` : placement);
    use.setAttribute('href',`#${reference}`);
    image.replaceWith(use);
  }
}

type PngExportFailure = 'read-image' | 'load-image' | 'prepare-svg' | 'canvas' | 'create-png';
class PngExportError extends Error {
  constructor(readonly code: PngExportFailure, readonly asset?: string) { super(`PNG export: ${code}`); }
}
function pngExportErrorText(error: unknown, language: Language): string {
  const messages: Record<PngExportFailure, [string, string]> = {
    'read-image': ['Не удалось встроить изображение тайла в PNG-экспорт.', 'Could not embed a tile image in the PNG export.'],
    'load-image': ['Не удалось загрузить изображение для PNG-экспорта.', 'Could not load an image for the PNG export.'],
    'prepare-svg': ['Не удалось подготовить SVG для PNG-экспорта.', 'Could not prepare the SVG for the PNG export.'],
    canvas: ['Canvas 2D недоступен в этом браузере.', 'Canvas 2D is unavailable in this browser.'],
    'create-png': ['Не удалось создать PNG-файл.', 'Could not create the PNG file.']
  };
  if (!(error instanceof PngExportError)) return UI_TEXT[language].pngExportError;
  const message = messages[error.code][language === 'ru' ? 0 : 1];
  return error.asset ? `${message} ${error.asset}. ${language === 'ru' ? 'Повторите выгрузку PNG.' : 'Retry the PNG export.'}` : message;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new PngExportError('read-image'));
    reader.readAsDataURL(blob);
  });
}

async function inlineExportImageHrefs(svg: SVGSVGElement): Promise<void> {
  const cache = new Map<string, Promise<string>>();
  const images = Array.from(svg.querySelectorAll('image'));

  await Promise.all(images.map(async (image) => {
    const href = image.getAttribute('href') ?? image.getAttribute('xlink:href');
    if (!href || href.startsWith('data:')) return;

    const absoluteHref = new URL(href, window.location.href).toString();
    let pendingDataUrl = cache.get(absoluteHref);
    if (!pendingDataUrl) {
      pendingDataUrl = fetch(absoluteHref).then(async (response) => {
        if (!response.ok) throw new Error('Image request failed');
        const blob = await response.blob();
        if (href.startsWith('/terrain/engravings/')) {
          const decoded = await createImageBitmap(blob);
          decoded.close();
        }
        return blobToDataUrl(blob);
      }).catch(() => {
        throw new PngExportError('load-image',new URL(absoluteHref).pathname.split('/').pop());
      });
      cache.set(absoluteHref, pendingDataUrl);
    }

    const dataUrl = await pendingDataUrl;
    image.setAttribute('href', dataUrl);
    image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', dataUrl);
  }));
}

async function exportSvgToPng(svg: SVGSVGElement, filename: string, scale = PNG_EXPORT_SCALE): Promise<void> {
  const clone = await createExportSvgClone(svg);
  const viewBox = clone.viewBox.baseVal;
  const svgText = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
  const objectUrl = URL.createObjectURL(svgBlob);

  try {
    const image = new Image();
    image.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new PngExportError('prepare-svg'));
      image.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(viewBox.width * scale));
    canvas.height = Math.max(1, Math.ceil(viewBox.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new PngExportError('canvas');
    context.fillStyle = '#0c1423';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new PngExportError('create-png'))), 'image/png');
    });
    downloadBlob(pngBlob, filename);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Не удалось прочитать файл.'));
    reader.readAsText(file);
  });
}

function getNewRiverFullnessForHeight(heightLevel: RegionHeightLevel): RiverFullness {
  if (heightLevel === 1) return 3;
  if (heightLevel === 2) return 2;
  return 1;
}

function getTributaryRiverFullnessForHeight(heightLevel: RegionHeightLevel): RiverFullness {
  if (heightLevel === 1) return 2;
  if (heightLevel === 2) return 1;
  return 1;
}

function getRiverWidth(hexWidth: number, fullness: RiverFullness): number {
  return hexWidth * (0.04 + fullness * 0.035);
}

function getRiverArrowScale(fullness: RiverFullness): number {
  return 0.4 + fullness * 0.2;
}

// A stable pseudo-random roll lets a rapid remain in the same place after any
// re-render, export, or save/load cycle without adding mutable map state.
function getStableRandomValue(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 0x100000000;
}

function getRegionHeightLevelFromBiomeId(biomeId: BiomeId): RegionHeightLevel {
  return BIOMES[biomeId]?.heightLevel ?? 1;
}

function getRegionHeightLabel(heightLevel: RegionHeightLevel, language: Language = 'ru'): string {
  if (language === 'en') {
    if (heightLevel === 3) return '3 — mountains';
    if (heightLevel === 2) return '2 — hills';
    return '1 — plains';
  }
  if (heightLevel === 3) return '3 — горы';
  if (heightLevel === 2) return '2 — холмы';
  return '1 — равнина';
}

function getHexEmojiLayout(
  emojis: string[],
  centerX: number,
  centerY: number,
  hexRadius: number,
  spacing = 1
): Array<{ emoji: string; x: number; y: number; fontSize: number }> {
  const visibleEmojis = emojis.slice(0, 4);

  if (visibleEmojis.length === 0) return [];

  if (visibleEmojis.length === 1) {
    return [{ emoji: visibleEmojis[0], x: centerX, y: centerY, fontSize: clamp(hexRadius * 0.55, 16, 28) }];
  }

  if (visibleEmojis.length === 2) {
    const fontSize = clamp(hexRadius * 0.42, 14, 22);
    return [
      { emoji: visibleEmojis[0], x: centerX - hexRadius * 0.18 * spacing, y: centerY, fontSize },
      { emoji: visibleEmojis[1], x: centerX + hexRadius * 0.18 * spacing, y: centerY, fontSize }
    ];
  }

  if (visibleEmojis.length === 3) {
    const fontSize = clamp(hexRadius * 0.34, 12, 18);
    return [
      { emoji: visibleEmojis[0], x: centerX, y: centerY - hexRadius * 0.18 * spacing, fontSize },
      { emoji: visibleEmojis[1], x: centerX - hexRadius * 0.22 * spacing, y: centerY + hexRadius * 0.16 * spacing, fontSize },
      { emoji: visibleEmojis[2], x: centerX + hexRadius * 0.22 * spacing, y: centerY + hexRadius * 0.16 * spacing, fontSize }
    ];
  }

  const fontSize = clamp(hexRadius * 0.30, 11, 16);
  return [
    { emoji: visibleEmojis[0], x: centerX - hexRadius * 0.18 * spacing, y: centerY - hexRadius * 0.16 * spacing, fontSize },
    { emoji: visibleEmojis[1], x: centerX + hexRadius * 0.18 * spacing, y: centerY - hexRadius * 0.16 * spacing, fontSize },
    { emoji: visibleEmojis[2], x: centerX - hexRadius * 0.18 * spacing, y: centerY + hexRadius * 0.17 * spacing, fontSize },
    { emoji: visibleEmojis[3], x: centerX + hexRadius * 0.18 * spacing, y: centerY + hexRadius * 0.17 * spacing, fontSize }
  ];
}

function rotateMapPoint(x: number, y: number, sourceHeight: number): { x: number; y: number } {
  return { x: sourceHeight - y, y: x };
}


function assignCentralPoiKindForRegion(biomeLandType: BiomeLandType, sizeCategory: Region['sizeCategory'], rng: RandomStreams = fallbackRandomStreams): CentralPoiKind {
  if (biomeLandType === 'wild') return randomFrom(WILD_CENTRAL_POI_KINDS, poiRandomStreams(rng));
  if (sizeCategory === 'vast_land') return 'capital';
  if (sizeCategory === 'land' || sizeCategory === 'large_region') return 'city';
  if (sizeCategory === 'region' || sizeCategory === 'small_region') return 'town';
  return 'village';
}

function getCentralPoiEmoji(region: Region): string {
  return region.centralPoiKind ? CENTRAL_POI_DETAILS[region.centralPoiKind]?.emoji ?? REGION_CENTER_EMOJI : REGION_CENTER_EMOJI;
}

function getCentralPoiLabel(region: Region, language: Language): string {
  return region.centralPoiKind ? CENTRAL_POI_DETAILS[region.centralPoiKind]?.label[language] ?? UI_TEXT[language].centralPoi : UI_TEXT[language].centralPoi;
}

const REGION_SIZE_CATEGORY_RANGES: Record<Region['sizeCategory'], [number, number]> = {
  tract: [5, 8],
  locality: [6, 10],
  small_region: [11, 20],
  region: [21, 30],
  large_region: [31, 40],
  land: [41, 50],
  vast_land: [51, 60]
};

function rollRegionSizeInCategory(category: Region['sizeCategory'], rng: RandomStreams = fallbackRandomStreams): number {
  const [min, max] = REGION_SIZE_CATEGORY_RANGES[category];
  return randomInt(min, max, rng);
}

function rollTractTargetSize(rng: RandomStreams = fallbackRandomStreams): number {
  return rollRegionSizeInCategory('tract', rng);
}

// Kept only for the lifetime of a generation checkpoint, independently of the
// bounded Undo stack. Manual actions may add history without changing lakes.
type GenerationCheckpoint = MapSnapshot & { generatedLakeLayer?: SmallLakeLayer };

type OneMileView = Pick<Detail1State, 'selectedCell' | 'selectedWorldPoint'>;
// Exact rollback state: unlike user undo, error recovery never recalculates names or roads.
type DocumentSnapshot = {
  requiresFineAdaptation?:boolean;
  map: MapSnapshot; generationHistory: GenerationCheckpoint[]; selectedHex: AxialHex | null;
  generationMode: GenerationMode; knaveEnabled?: boolean; crowsEnabled?: boolean; isMapRotated: boolean; mapScale: number;
  // Reset snapshots remember the detached view without adding it to the save format.
  oneMileView?: OneMileView | false;
};
type MapTransaction = { before: DocumentSnapshot; after: DocumentSnapshot };
type GenerationBackup = {
  checkpointWarnings?:string[];
  fineRegeneration?:Detail1State;
  fineRetainedPoiOwners?:string[];
  map: MapSnapshot; history: GenerationCheckpoint[]; selectedHex: AxialHex | null;
  document?: DocumentSnapshot; undo?: MapTransaction[]; redo?: MapTransaction[];
};
type GenerationActionContext = { action: 'add' | 'regenerate'; inputOptions: Record<string, unknown> };
type KingdomJob = { actionContext: GenerationActionContext; preferredAnchor?: AxialHex; recoveries?: number; failureBackup?: GenerationBackup; backup: GenerationBackup; origin: AxialHex; anchor: AxialHex; id: number; startCount: number; steps: number; phase: 'connect' | 'build'; first: boolean; };
type GenerationDiagnostic = ReturnType<typeof generationLog.finish>;
// Expected refusal: only canonical coordinates, never the note text, reach UI.
class FineRegenerationCancelled extends Error {}
class NotesLossConflict extends Error {
  constructor(readonly hexKeys: string[]) {
    super(`Generation removes hexes with notes (${hexKeys.length}): ${hexKeys.join('; ')}. Move or clear the notes first.`);
    this.name = 'NotesLossConflict';
  }
}

function createToponymSeed(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    return crypto.getRandomValues(new Uint32Array(1))[0];
  }
  return Date.now() >>> 0;
}

function legacyToponymSeed(regions: Region[]): number {
  // Stable across imports of the same old (unnamed) map, independent of UI RNG.
  let value = 2166136261;
  for (const region of regions) {
    for (const char of `${region.id}:${region.anchorHex.q},${region.anchorHex.r};`) {
      value = Math.imul(value ^ char.charCodeAt(0), 16777619);
    }
  }
  return value >>> 0;
}

function chooseBiomeLandType(regionCount: number, rng: RandomStreams = fallbackRandomStreams): BiomeLandType {
  if (regionCount === 0) return 'settled';
  return Math.floor(rng.geography() * 100) + 1 <= 20 ? 'settled' : 'wild';
}

type BiomeCompatibilityMatrix = Partial<Record<BiomeId, Partial<Record<BiomeId, boolean>>>>;

const BIOME_COMPATIBILITY_MATRIX: BiomeCompatibilityMatrix = {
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

function isBiomesCompatible(biomeA: BiomeId, biomeB: BiomeId, compatibilityMatrix: BiomeCompatibilityMatrix): boolean {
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

function isBiomeAllowedByRiverHeightConstraint(
  biomeId: BiomeId,
  constraint: RiverHeightConstraint
): boolean {
  const height = BIOMES[biomeId]?.heightLevel ?? 1;

  if (constraint.minHeight !== undefined && height < constraint.minHeight) return false;
  if (constraint.maxHeight !== undefined && height > constraint.maxHeight) return false;

  return true;
}

function chooseBiomeId(
  landType: BiomeLandType,
  adjacentBiomeIds: BiomeId[],
  regionId?: number,
  riverHeightConstraint?: RiverHeightConstraint, rng: RandomStreams = fallbackRandomStreams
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

    generationLog.detail('Biome strict filter had no available weights; restored incompatible biome weights', {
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

function chooseBiomeIdAtHeightLevel(
  landType: BiomeLandType,
  adjacentBiomeIds: BiomeId[],
  regionId: number | undefined,
  requiredHeightLevel: RegionHeightLevel,
  riverHeightConstraint?: RiverHeightConstraint, rng: RandomStreams = fallbackRandomStreams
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
    generationLog.detail('Biome height filter restored adjacent/incompatible biome weights', {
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

function getHexEdgesAsVertexPairs(hex: AxialHex): HexEdge[] {
  const corners = getHexCornerPoints(hex);
  return HEX_EDGE_DIRECTIONS.map((direction, i) => ({
    from: corners[i],
    to: corners[(i + 1) % 6],
    neighborHex: { q: hex.q + direction.q, r: hex.r + direction.r },
    edgeKey: [corners[i].key, corners[(i + 1) % 6].key].sort().join('|')
  }));
}

function getRiverVertexDistance(a: RiverVertex, b: RiverVertex): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function getHexEdgeKeys(hex: AxialHex): Set<string> {
  return new Set(getHexEdgesAsVertexPairs(hex).map((edge) => edge.edgeKey));
}

function riverPathTouchesCenterHex(
  path: RiverVertex[],
  centerHex: AxialHex | undefined,
  riverGraph: RiverGraph
): boolean {
  if (!centerHex) return false;

  const centerHexEdgeKeys = getHexEdgeKeys(centerHex);
  const pathEdgeKeys = getRiverPathEdgeKeys(path, riverGraph);

  if (!pathEdgeKeys) return false;

  return pathEdgeKeys.some((pathEdgeKey) => centerHexEdgeKeys.has(pathEdgeKey));
}

function riverPathTouchesCenterHexVertex(
  path: RiverVertex[],
  centerHex: AxialHex | undefined
): boolean {
  if (!centerHex || path.length === 0) return false;
  const centerVertexKeys = new Set(getHexCornerPoints(centerHex).map((vertex) => vertex.key));
  return path.some((vertex) => centerVertexKeys.has(vertex.key));
}



function getAdjacentHexesForVertex(vertex: RiverVertex, sourceHex: AxialHex): AxialHex[] {
  const corners = getHexCornerPoints(sourceHex);
  const cornerIndex = corners.findIndex((corner) => corner.key === vertex.key);
  if (cornerIndex === -1) return [sourceHex];
  const leftDirection = (cornerIndex + 5) % 6;
  const rightDirection = cornerIndex;
  const adjacent = new Map<string, AxialHex>();
  adjacent.set(hexKey(sourceHex), sourceHex);
  const leftHex = getHexEdgeNeighbor(sourceHex, leftDirection);
  const rightHex = getHexEdgeNeighbor(sourceHex, rightDirection);
  if (leftHex) adjacent.set(hexKey(leftHex), leftHex);
  if (rightHex) adjacent.set(hexKey(rightHex), rightHex);
  return Array.from(adjacent.values());
}

function isRegionExteriorVertex(vertex: RiverVertex, regionHexes: AxialHex[]): boolean {
  if (regionHexes.length === 0) return false;
  const regionSet = new Set(regionHexes.map(hexKey));
  const sourceHexes = regionHexes.filter((hex) => getHexCornerPoints(hex).some((corner) => corner.key === vertex.key));
  if (sourceHexes.length === 0) return false;
  const adjacentHexes = new Map<string, AxialHex>();
  for (const sourceHex of sourceHexes) {
    for (const adjacentHex of getAdjacentHexesForVertex(vertex, sourceHex)) {
      adjacentHexes.set(hexKey(adjacentHex), adjacentHex);
    }
  }
  return Array.from(adjacentHexes.keys()).some((key) => !regionSet.has(key));
}

function getRegionExteriorVertices(regionHexes: AxialHex[]): RiverVertex[] {
  const unique = new Map<string, RiverVertex>();
  for (const hex of regionHexes) {
    for (const vertex of getHexCornerPoints(hex)) {
      if (isRegionExteriorVertex(vertex, regionHexes)) {
        unique.set(vertex.key, vertex);
      }
    }
  }
  return Array.from(unique.values());
}

function getRegionSharedVertices(
  region: Region,
  regions: Region[] = [],
  candidateHexes: AxialHex[] = []
): { candidateVertices: RiverVertex[]; neighborRegionVertices: RiverVertex[] } {
  if (!region?.hexes?.length) return { candidateVertices: [], neighborRegionVertices: [] };
  const currentRegionHexKeys = new Set(region.hexes.map(hexKey));
  const vertexUsageByKey = new Map<string, VertexUsage>();

  const addHexUsage = (hex: AxialHex, kind: 'current' | 'other' | 'candidate') => {
    for (const vertex of getHexCornerPoints(hex)) {
      const usage = vertexUsageByKey.get(vertex.key) ?? {
        vertex,
        currentRegionCount: 0,
        otherRegionCount: 0,
        candidateCount: 0
      };
      if (kind === 'current') usage.currentRegionCount += 1;
      if (kind === 'other') usage.otherRegionCount += 1;
      if (kind === 'candidate') usage.candidateCount += 1;
      vertexUsageByKey.set(vertex.key, usage);
    }
  };

  for (const hex of region.hexes) addHexUsage(hex, 'current');
  for (const otherRegion of regions) {
    if (otherRegion.id === region.id) continue;
    for (const hex of otherRegion.hexes) addHexUsage(hex, 'other');
  }
  for (const candidateHex of candidateHexes) {
    if (currentRegionHexKeys.has(hexKey(candidateHex))) continue;
    addHexUsage(candidateHex, 'candidate');
  }

  const uniqueCandidate = new Map<string, RiverVertex>();
  const uniqueNeighborRegion = new Map<string, RiverVertex>();
  for (const hex of region.hexes) {
    for (const vertex of getHexCornerPoints(hex)) {
      const usage = vertexUsageByKey.get(vertex.key) ?? {
        vertex,
        currentRegionCount: 0,
        otherRegionCount: 0,
        candidateCount: 0
      };
      if (usage.currentRegionCount > 0 && usage.candidateCount > 0) uniqueCandidate.set(vertex.key, vertex);
      if (usage.currentRegionCount > 0 && usage.otherRegionCount > 0) uniqueNeighborRegion.set(vertex.key, vertex);
    }
  }
  return { candidateVertices: Array.from(uniqueCandidate.values()), neighborRegionVertices: Array.from(uniqueNeighborRegion.values()) };
}

function getVertexUsageByKeyForRegion(
  region: Region,
  regions: Region[] = [],
  candidateHexes: AxialHex[] = []
): Map<string, VertexUsage> {
  const map = new Map<string, VertexUsage>();
  if (!region?.hexes?.length) return map;
  const currentRegionHexKeys = new Set(region.hexes.map(hexKey));
  const addHexUsage = (hex: AxialHex, kind: 'current' | 'other' | 'candidate') => {
    for (const vertex of getHexCornerPoints(hex)) {
      const usage = map.get(vertex.key) ?? {
        vertex,
        currentRegionCount: 0,
        otherRegionCount: 0,
        candidateCount: 0
      };
      if (kind === 'current') usage.currentRegionCount += 1;
      if (kind === 'other') usage.otherRegionCount += 1;
      if (kind === 'candidate') usage.candidateCount += 1;
      map.set(vertex.key, usage);
    }
  };
  for (const hex of region.hexes) addHexUsage(hex, 'current');
  for (const otherRegion of regions) {
    if (otherRegion.id === region.id) continue;
    for (const hex of otherRegion.hexes) addHexUsage(hex, 'other');
  }
  for (const candidateHex of candidateHexes) {
    if (currentRegionHexKeys.has(hexKey(candidateHex))) continue;
    addHexUsage(candidateHex, 'candidate');
  }
  return map;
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

function getLakesForRegion(
  region: Region,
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

function getLakesForRegions(regions: Region[], hexTerrainByKey: Map<string, HexTerrainData>): Lake[] {
  return regions.flatMap((region) => getLakesForRegion(region, hexTerrainByKey));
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

function getRiverSimpleEdgeKeys(vertexPath: RiverVertex[]): string[] {
  const edgeKeys: string[] = [];
  for (let i = 1; i < vertexPath.length; i += 1) {
    edgeKeys.push(getRiverEdgeKey(vertexPath[i - 1], vertexPath[i]));
  }
  return edgeKeys;
}

function createInitialRiverSectors(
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

function getRiverSectorAssignedRegionByEdge(river: River): Map<string, number> {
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

function getRiverSectorFullness(edgeKeys: string[], fullnessByEdge: Map<string, RiverFullness>, fallback: RiverFullness): RiverFullness {
  for (const edgeKey of edgeKeys) {
    const fullness = fullnessByEdge.get(edgeKey);
    if (fullness) return fullness;
  }
  return fallback;
}

function getMaxRiverSectorIndex(river: River): number {
  return Math.max(0, ...(river.sectors ?? []).map((sector) => sector.sectorIndex));
}

function getMinRiverSectorIndex(river: River): number {
  return Math.min(1, ...(river.sectors ?? []).map((sector) => sector.sectorIndex));
}

function withRiverSectorOrder(riverId: number | string, sectors: RiverSector[], firstSectorIndex: number): RiverSector[] {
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

function getRiverEndpointSectorFullness(river: River, vertexKey: string): RiverFullness {
  const firstVertex = river.vertexPath[0];
  const lastVertex = river.vertexPath[river.vertexPath.length - 1];
  const endpointSectors = (river.sectors ?? []).filter((sector) => (
    (firstVertex?.key === vertexKey && sector.startVertexKey === vertexKey)
    || (lastVertex?.key === vertexKey && sector.endVertexKey === vertexKey)
  ));

  if (endpointSectors.length > 0) {
    return Math.max(...endpointSectors.map((sector) => sector.fullness)) as RiverFullness;
  }

  const touchingBoundarySectors = (river.sectors ?? []).filter((sector) => (
    sector.startVertexKey === vertexKey || sector.endVertexKey === vertexKey
  ));
  if (touchingBoundarySectors.length > 0) {
    return Math.max(...touchingBoundarySectors.map((sector) => sector.fullness)) as RiverFullness;
  }

  return getRiverFullnessAtVertex(river, vertexKey);
}

function getRiverFullnessAtEndpointVertex(rivers: River[], vertexKey: string, excludedRiverId?: number): RiverFullness | null {
  let fullness: RiverFullness | null = null;

  for (const river of rivers) {
    if (excludedRiverId !== undefined && river.id === excludedRiverId) continue;
    const firstVertex = river.vertexPath[0];
    const lastVertex = river.vertexPath[river.vertexPath.length - 1];
    if (firstVertex?.key !== vertexKey && lastVertex?.key !== vertexKey) continue;

    const endpointFullness = getRiverEndpointSectorFullness(river, vertexKey);
    if (fullness === null || endpointFullness > fullness) fullness = endpointFullness;
  }

  return fullness;
}

function chooseRiverFullnessFromAdjacentSectors(
  vertexPath: RiverVertex[],
  existingRivers: River[],
  fallbackFullness: RiverFullness,
  preferredFullness?: RiverFullness,
  excludedRiverId?: number
): RiverFullness {
  const startVertexKey = vertexPath[0]?.key;
  const endVertexKey = vertexPath[vertexPath.length - 1]?.key;
  const startFullness = startVertexKey ? getRiverFullnessAtEndpointVertex(existingRivers, startVertexKey, excludedRiverId) : null;
  const endFullness = endVertexKey ? getRiverFullnessAtEndpointVertex(existingRivers, endVertexKey, excludedRiverId) : null;

  if (startFullness !== null && endFullness !== null && startFullness !== endFullness) {
    return preferredFullness ?? startFullness;
  }
  return startFullness ?? endFullness ?? preferredFullness ?? fallbackFullness;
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

function normalizeRiverSectorOrder(riverId: number | string, sectors: RiverSector[]): RiverSector[] {
  return sectors.map((sector, index) => {
    const sectorIndex = index + 1;
    return {
      ...sector,
      id: `${riverId}:sector:${sectorIndex}:${sector.startVertexKey}:${sector.endVertexKey}`,
      riverId,
      sectorIndex
    };
  });
}

function prependRiverPathSector(river: River, path: RiverVertex[], fullness: RiverFullness, assignedRegionId?: number): RiverSector[] {
  const createdSectors = createInitialRiverSectors(river.id, path, fullness, { endReason: 'region_boundary' }, assignedRegionId);
  if (createdSectors.length === 0) return river.sectors ?? [];

  const firstSectorIndex = getMinRiverSectorIndex(river) - createdSectors.length;
  return [
    ...withRiverSectorOrder(river.id, createdSectors, firstSectorIndex),
    ...(river.sectors ?? [])
  ];
}

function appendRiverPathSector(river: River, path: RiverVertex[], fullness: RiverFullness, assignedRegionId?: number): RiverSector[] {
  const createdSectors = createInitialRiverSectors(river.id, path, fullness, { startReason: 'region_boundary' }, assignedRegionId);
  if (createdSectors.length === 0) return river.sectors ?? [];

  const firstSectorIndex = getMaxRiverSectorIndex(river) + 1;
  return [
    ...(river.sectors ?? []),
    ...withRiverSectorOrder(river.id, createdSectors, firstSectorIndex)
  ];
}



function getRiverDownstreamFullness(river: River): RiverFullness {
  const downstreamVertexKey = river.vertexPath?.[river.vertexPath.length - 1]?.key;
  const downstreamSector = downstreamVertexKey
    ? [...(river.sectors ?? [])].reverse().find((sector) => sector.endVertexKey === downstreamVertexKey)
    : undefined;
  return downstreamSector?.fullness ?? river.sectors?.[river.sectors.length - 1]?.fullness ?? getRiverFallbackFullness(river);
}

function getRiverFullnessAtVertex(river: River, vertexKey: string): RiverFullness {
  let fullness: RiverFullness | null = null;

  for (const sector of river.sectors ?? []) {
    const touchesVertex = sector.startVertexKey === vertexKey
      || sector.endVertexKey === vertexKey
      || sector.vertexPath.some((vertex) => vertex.key === vertexKey);
    if (touchesVertex && (fullness === null || sector.fullness > fullness)) fullness = sector.fullness;
  }

  return fullness ?? getRiverFallbackFullness(river);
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

// Geometry adapter for RIV-001…018. Old edges are immutable boundary conditions;
// legacy junctions outside the extension are not silently migrated.
function buildRegionRiverNetwork(
  rivers: River[], previous: River[], regions: Region[], candidates: AxialHex[],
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
  for (const { edge } of physical.values()) {
    if (!active.has(edge.from) && !active.has(edge.to)) continue;
    const from = active.has(edge.from) ? edge.from : `fixed:start:${edge.id}`;
    const to = active.has(edge.to) ? edge.to : `fixed:end:${edge.id}`;
    network.edges.push({ ...edge, from, to });
    if (from !== edge.from) network.nodes.push({ id: from, kind: 'open' });
    if (to !== edge.to) network.nodes.push({ id: to, kind: 'open' });
  }
  for (const id of active) {
    const ins = network.edges.filter(e => e.to === id), outs = network.edges.filter(e => e.from === id);
    if (!ins.length && !outs.length) continue;
    if (lakeHexes.has(id)) network.nodes.push({ id, kind: 'lake', lakeHexCount: lakeHexes.get(id)!.size });
    else if (sea.has(id)) {
      if (outs.length) issues.push(`River flows out of sea at ${id}`);
      network.nodes.push({ id, kind: 'sea' });
    } else if (ins.length + outs.length === 1 && frontier.has(id)) network.nodes.push({ id, kind: 'open' });
    else if (ins.length === 0 && outs.length === 1) network.nodes.push({ id, kind: 'source' });
    else if (ins.length === 1 && outs.length === 0) {
      // A closed inland mouth needs a real sink lake, never an invented open border.
      network.nodes.push({ id, kind: 'lake', lakeHexCount: 0 });
    } else network.nodes.push({ id, kind: ins.length === 2 && outs.length === 1 ? 'confluence' : 'continuation' });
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

function reconcileRegionRiverModel(
  rivers: River[], previous: River[], region: Region, regions: Region[],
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

// Complete every closed end touched by the new land. All trials are detached;
// old edges/directions/fullness remain fixed in the numerical model.
function completeRegionRiverEnds(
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
          previous, regions.filter(r => r.id !== region.id), previousTerrain);
        if (violation) {
          lastReason = `river_lake_reentry: river ${violation.riverId}, lake ${violation.lakeId}, vertex ${violation.vertexKey}`;
          return { success: false, reason: lastReason };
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

function getRiverSectorsForHex(hex: AxialHex, rivers: River[]): RiverSector[] {
  const hexEdges = getHexEdgeKeys(hex);
  const hexVertexKeys = new Set(getHexCornerPoints(hex).map((vertex) => vertex.key));
  const sectorsById = new Map<string, RiverSector>();

  for (const river of rivers) {
    for (const sector of river.sectors ?? []) {
      const touchesHex = sector.edgeKeys.some((sectorEdgeKey) => hexEdges.has(sectorEdgeKey))
        || sector.vertexPath.some((vertex) => hexVertexKeys.has(vertex.key));
      if (touchesHex) sectorsById.set(sector.id, sector);
    }
  }

  return Array.from(sectorsById.values()).sort((a, b) => {
    const riverCompare = String(a.riverId).localeCompare(String(b.riverId), undefined, { numeric: true });
    return riverCompare || a.sectorIndex - b.sectorIndex;
  });
}

function getRiverSectorsForRegion(region: Region, rivers: River[]): RiverSector[] {
  const regionEdgeKeys = new Set<string>();
  for (const hex of region.hexes) {
    for (const edgeKey of getHexEdgeKeys(hex)) regionEdgeKeys.add(edgeKey);
  }

  const sectorsById = new Map<string, RiverSector>();
  for (const river of rivers) {
    for (const sector of river.sectors ?? []) {
      if (sector.assignedRegionId !== undefined && sector.assignedRegionId !== region.id) continue;
      if (sector.edgeKeys.some((edgeKey) => regionEdgeKeys.has(edgeKey))) {
        sectorsById.set(sector.id, sector);
      }
    }
  }

  return Array.from(sectorsById.values()).sort((a, b) => {
    const riverCompare = String(a.riverId).localeCompare(String(b.riverId), undefined, { numeric: true });
    return riverCompare || a.sectorIndex - b.sectorIndex;
  });
}

function getRiverSectorsTouchingRegion(region: Region, rivers: River[]): RiverSector[] {
  const regionEdgeKeys = new Set<string>();
  const regionVertexKeys = new Set<string>();
  for (const hex of region.hexes) {
    for (const edgeKey of getHexEdgeKeys(hex)) regionEdgeKeys.add(edgeKey);
    for (const vertex of getHexCornerPoints(hex)) regionVertexKeys.add(vertex.key);
  }

  const sectorsById = new Map<string, RiverSector>();
  for (const river of rivers) {
    for (const sector of river.sectors ?? []) {
      const touchesRegion = sector.edgeKeys.some((edgeKey) => regionEdgeKeys.has(edgeKey))
        || sector.vertexPath.some((vertex) => regionVertexKeys.has(vertex.key));
      if (touchesRegion) sectorsById.set(sector.id, sector);
    }
  }

  return Array.from(sectorsById.values()).sort((a, b) => {
    const riverCompare = String(a.riverId).localeCompare(String(b.riverId), undefined, { numeric: true });
    return riverCompare || a.sectorIndex - b.sectorIndex;
  });
}

function getRiverConfluences(rivers: River[]): RiverConfluence[] {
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


function buildRiverDownstreamAdjacency(rivers: River[]): Map<number, Set<number>> {
  const downstreamByRiverId = new Map<number, Set<number>>();
  for (const confluence of getRiverConfluences(rivers)) {
    const downstream = downstreamByRiverId.get(confluence.tributaryRiverId) ?? new Set<number>();
    downstream.add(confluence.mainRiverId);
    downstreamByRiverId.set(confluence.tributaryRiverId, downstream);
  }
  return downstreamByRiverId;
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

function wouldCreateRiverDrainageCycleImpl(
  rivers: River[],
  upstreamRiverId: number,
  downstreamRiverId: number
): boolean {
  if (upstreamRiverId === downstreamRiverId) return true;
  return riverDrainsInto(buildRiverDownstreamAdjacency(rivers), downstreamRiverId, upstreamRiverId);
}
const wouldCreateRiverDrainageCycle = __profiled('  ↳ wouldCreateRiverDrainageCycle', wouldCreateRiverDrainageCycleImpl);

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

function validateRiverCycleSafety(rivers: River[]): { valid: true } | { valid: false; reason: string; riverId?: number } {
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

function getRiverConfluenceVertexKeys(rivers: River[]): Set<string> {
  return new Set(getRiverConfluences(rivers).map((confluence) => confluence.vertexKey));
}

function getRiverConfluencesForRegion(region: Region, rivers: River[]): RiverConfluence[] {
  const regionVertexKeys = new Set<string>();
  for (const hex of region.hexes) {
    for (const vertex of getHexCornerPoints(hex)) regionVertexKeys.add(vertex.key);
  }

  return getRiverConfluences(rivers).filter((confluence) => regionVertexKeys.has(confluence.vertexKey));
}

function getRiversForHex(hex: AxialHex, rivers: River[]): River[] {
  const hexEdges = getHexEdgeKeys(hex);
  const hexVertexKeys = new Set(getHexCornerPoints(hex).map((vertex) => vertex.key));
  return rivers
    .filter((river) => {
      if (river.vertexPath.some((vertex) => hexVertexKeys.has(vertex.key))) return true;
      for (let i = 1; i < river.vertexPath.length; i += 1) {
        if (hexEdges.has(getRiverEdgeKey(river.vertexPath[i - 1], river.vertexPath[i]))) return true;
      }
      return false;
    })
    .sort((a, b) => a.id - b.id);
}


function vertexTouchesAnyHex(vertex: RiverVertex, hexes: AxialHex[]): boolean {
  return hexes.some((hex) => getHexCornerPoints(hex).some((corner) => corner.key === vertex.key));
}

function getRegionHexesTouchingVertex(vertex: RiverVertex, region: Region): AxialHex[] {
  return region.hexes.filter((hex) => getHexCornerPoints(hex).some((corner) => corner.key === vertex.key));
}

function lakeHasRiverConnection(
  lakeHexes: AxialHex[],
  rivers: River[]
): boolean {
  const lakeVertexKeys = new Set(getRegionExteriorVertices(lakeHexes).map((vertex) => vertex.key));
  if (lakeVertexKeys.size === 0) return false;

  return rivers.some((river) =>
    river.vertexPath.some((vertex) => lakeVertexKeys.has(vertex.key))
  );
}

function getNeighborRiverVertices(
  vertex: RiverVertex,
  riverGraph: RiverGraph
): RiverVertex[] {
  const node = riverGraph.nodes.get(vertex.key);
  if (!node) return [];

  return node.incidentEdgeKeys
    .map((edgeKey) => riverGraph.edges.get(edgeKey))
    .filter((edge): edge is RiverGraphEdge => Boolean(edge))
    .map((edge) => {
      const nextNode = edge.a.key === vertex.key ? edge.b : edge.a;
      return { key: nextNode.key, x: nextNode.x, y: nextNode.y };
    });
}

type MinorRiverGenerationReason =
  | 'wrong_region_size'
  | 'wrong_height'
  | 'no_start_candidates'
  | 'no_valid_first_edge'
  | 'no_valid_path'
  | 'reached_lake'
  | 'max_length_reached'
  | 'ok';

type RiverControlPoints = {
  startVertex: RiverVertex;
  middlePurpleVertex?: RiverVertex;
  endVertex: RiverVertex;
  startMode: RiverStartMode;
  endMode?: 'existing river endpoint' | 'red vertex';
};

type MinorRiverBuildResult = {
  path: RiverVertex[];
  reason: Extract<MinorRiverGenerationReason, 'reached_lake' | 'max_length_reached' | 'ok'>;
  reachedLake: boolean;
};


function hasMountainOutgoingRiverWithFullness(
  region: Region,
  rivers: River[],
  riverGraph: RiverGraph,
  allowedFullnesses: Set<RiverFullness>
): boolean {
  if (region.heightLevel !== 3) return false;

  return findRiverEndpointsTouchingRegion(region, rivers, riverGraph).some((endpoint) => {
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

type EdgeTributaryGenerationReason =
  | 'not_edge_size'
  | 'height_not_supported'
  | 'no_candidate_start_vertices'
  | 'no_outgoing_rivers'
  | 'no_valid_path'
  | 'invalid_result'
  | 'ok';

const tryAddEdgeMinorTributaryRiver = __profiled('  ↳ tryAddEdgeMinorTributaryRiver', tryAddEdgeMinorTributaryRiverImpl);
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
    generationLog.detail('Edge tributary generation', {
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
    for (const endpoint of findRiverEndpointsTouchingRegion(region, rivers, riverGraph)) {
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
    generationLog.detail('Minor river generation', {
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
const tryAddSmallTributaryRiver = __profiled('    ↳↳ tryAddSmallTributaryRiver', tryAddSmallTributaryRiverImpl);

function getRiversForRegion(region: Region, rivers: River[]): River[] {
  const regionVertexKeys = new Set<string>();
  for (const hex of region.hexes) {
    for (const vertex of getHexCornerPoints(hex)) regionVertexKeys.add(vertex.key);
  }

  return rivers
    .filter((river) => river.vertexPath.some((vertex) => regionVertexKeys.has(vertex.key)))
    .sort((a, b) => a.id - b.id);
}

function getLakeSummariesForRegion(
  region: Region,
  hexTerrainByKey: Map<string, HexTerrainData>
): Array<{ lakeId: number; size: number }> {
  const lakeSizes = new Map<number, number>();
  for (const hex of region.hexes) {
    const terrain = hexTerrainByKey.get(hexKey(hex));
    if (terrain?.terrainOverride !== 'lake' || terrain.lakeId == null) continue;
    lakeSizes.set(terrain.lakeId, (lakeSizes.get(terrain.lakeId) ?? 0) + 1);
  }

  return Array.from(lakeSizes.entries())
    .map(([lakeId, size]) => ({ lakeId, size }))
    .sort((a, b) => a.lakeId - b.lakeId);
}

function formatHexCount(count: number, language: Language = 'ru'): string {
  if (language === 'en') return count === 1 ? 'hex' : 'hexes';
  if (count === 1) return 'гекс';
  if (count >= 2 && count <= 4) return 'гекса';
  return 'гексов';
}


function getRiverSlopeVector(riverSlope?: RiverSlopeInfo): { x: number; y: number } | null {
  if (!riverSlope || riverSlope.direction === 'none' || riverSlope.strength <= 0) return null;
  const length = Math.hypot(riverSlope.vector.x, riverSlope.vector.y);
  if (length <= 0) return null;
  return { x: riverSlope.vector.x / length, y: riverSlope.vector.y / length };
}

function getRiverSlopeProjection(vertex: RiverVertex, riverSlope?: RiverSlopeInfo): number | null {
  const vector = getRiverSlopeVector(riverSlope);
  if (!vector) return null;
  return vertex.x * vector.x + vertex.y * vector.y;
}

function chooseRiverSlopeExtremeVertex(
  vertices: RiverVertex[],
  riverSlope: RiverSlopeInfo | undefined,
  flowPosition: 'downstream' | 'upstream',
  fallback: (vertices: RiverVertex[]) => RiverVertex
): RiverVertex {
  if (vertices.length === 0) return fallback(vertices);
  const vector = getRiverSlopeVector(riverSlope);
  if (!vector) return fallback(vertices);

  const scored = vertices.map((vertex) => ({
    vertex,
    score: vertex.x * vector.x + vertex.y * vector.y
  }));
  const targetScore = flowPosition === 'downstream'
    ? Math.max(...scored.map((item) => item.score))
    : Math.min(...scored.map((item) => item.score));
  const epsilon = 0.001;
  const extremeVertices = scored
    .filter((item) => Math.abs(item.score - targetScore) < epsilon)
    .map((item) => item.vertex);
  return fallback(extremeVertices);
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

function getMountainInteriorSourceVertices(
  region: Region,
  regions: Region[],
  candidateHexes: AxialHex[],
  riverGraph: RiverGraph,
  candidateVertices: RiverVertex[],
  neighborRegionVertices: RiverVertex[]
): RiverVertex[] {
  const vertexUsageByKey = getVertexUsageByKeyForRegion(region, regions, candidateHexes);
  const candidateVertexKeys = new Set(candidateVertices.map((vertex) => vertex.key));
  const neighborRegionVertexKeys = new Set(neighborRegionVertices.map((vertex) => vertex.key));
  const regionVerticesByKey = new Map<string, RiverVertex>();
  for (const hex of region.hexes) {
    for (const vertex of getHexCornerPoints(hex)) regionVerticesByKey.set(vertex.key, vertex);
  }

  return Array.from(regionVerticesByKey.values()).filter((vertex) => {
    if (candidateVertexKeys.has(vertex.key)) return false;
    if (neighborRegionVertexKeys.has(vertex.key)) return false;
    if (!riverGraph.nodes.has(vertex.key)) return false;
    const usage = vertexUsageByKey.get(vertex.key);
    if (!usage || usage.currentRegionCount < 1) return false;
    if (usage.candidateCount > 0) return false;
    if (usage.otherRegionCount > 0) return false;
    return true;
  });
}

function findBestPathFromSourceToOutgoingEndpointImpl(
  sourceVertices: RiverVertex[],
  outgoingEndpoint: RiverEndpointTouch,
  riverGraph: RiverGraph,
  usedRiverEdges: Set<string>,
  options?: { requireCenterHexVertex?: AxialHex; occupiedVertexKeys?: Set<string>; allowedOccupiedVertexKeys?: Set<string>; riverSlope?: RiverSlopeInfo }
): RiverVertex[] | null {
  let bestPath: RiverVertex[] | null = null;
  for (const sourceVertex of sourceVertices) {
    const controlPoints: RiverControlPoints = {
      startVertex: sourceVertex,
      endVertex: outgoingEndpoint.vertex,
      startMode: 'mountain source',
      endMode: 'existing river endpoint'
    };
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
const findBestPathFromSourceToOutgoingEndpoint = __profiled('  ↳ findBestPathFromSourceToOutgoingEndpoint', findBestPathFromSourceToOutgoingEndpointImpl);

function findBestPathFromLakeToOutgoingEndpoint(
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

function chooseRandomRegionExteriorVertexPair(regionExteriorVertices: RiverVertex[], rng: RandomStreams = fallbackRandomStreams): { startVertex: RiverVertex; endVertex: RiverVertex } | null {
  if (regionExteriorVertices.length < 2) return null;
  const startVertex = randomFrom(regionExteriorVertices, rng);
  const endPool = regionExteriorVertices.filter((vertex) => vertex.key !== startVertex.key);
  if (endPool.length === 0) return null;
  return { startVertex, endVertex: randomFrom(endPool, rng) };
}

function validateRiverPathUsesExteriorEndpoints(
  vertexPath: RiverVertex[],
  regionExteriorVertices: RiverVertex[],
  riverGraph: RiverGraph
): boolean {
  if (!vertexPath || vertexPath.length < 2) return false;
  const exteriorSet = new Set(regionExteriorVertices.map((vertex) => vertex.key));
  const startKey = vertexPath[0].key;
  const endKey = vertexPath[vertexPath.length - 1].key;
  if (!exteriorSet.has(startKey) || !exteriorSet.has(endKey)) return false;
  for (let i = 1; i < vertexPath.length; i += 1) {
    if (!riverGraph.edges.has(edgeKey(vertexPath[i - 1], vertexPath[i]))) {
      return false;
    }
  }
  return true;
}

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

function hasDuplicateEdgeKeys(edgeKeys: string[]): boolean {
  return new Set(edgeKeys).size !== edgeKeys.length;
}

function buildUsedRiverEdges(rivers: River[]): Set<string> {
  const used = new Set<string>();
  for (const river of rivers) {
    if (!river.vertexPath || river.vertexPath.length < 2) continue;
    for (let i = 1; i < river.vertexPath.length; i += 1) {
      used.add(edgeKey(river.vertexPath[i - 1], river.vertexPath[i]));
    }
  }
  return used;
}

function validateNoDuplicateRiverEdgesImpl(rivers: River[]): void {
  const seen = new Map<string, { regionId: number; riverId: number }>();

  for (const river of rivers) {
    if (!river.vertexPath || river.vertexPath.length < 2) continue;
    for (let i = 1; i < river.vertexPath.length; i += 1) {
      const key = edgeKey(river.vertexPath[i - 1], river.vertexPath[i]);

      if (seen.has(key)) {
        generationLog.warning('Duplicate river edge detected', {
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
const validateNoDuplicateRiverEdges = __profiled('  ↳ validateNoDuplicateRiverEdges', validateNoDuplicateRiverEdgesImpl);

function reverseRiverPath(vertexPath: RiverVertex[]): RiverVertex[] {
  return [...vertexPath].reverse().map((vertex) => ({ ...vertex }));
}

function validateRiverDirectionImpl(river: River): void {
  if (!river.vertexPath || river.vertexPath.length < 2) return;
  for (let i = 0; i < river.vertexPath.length - 1; i += 1) {
    if (river.vertexPath[i].key === river.vertexPath[i + 1].key) {
      generationLog.warning('Broken river direction/order', {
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
      generationLog.warning('Multiple outgoing river segments from one startPoint', { riverId: river.id, vertexKey, outgoing });
    }
  }
}
const validateRiverDirection = __profiled('  ↳ validateRiverDirection', validateRiverDirectionImpl);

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

function validateRiverContinuityImpl(river: River): boolean {
  if (!river?.vertexPath || river.vertexPath.length < 2) return true;
  for (let i = 0; i < river.vertexPath.length - 1; i += 1) {
    const current = river.vertexPath[i];
    const next = river.vertexPath[i + 1];
    if (!current || !next || current.key === next.key) {
      generationLog.warning('Broken river continuity', { riverId: river.id, index: i });
      return false;
    }
  }
  return true;
}
const validateRiverContinuity = __profiled('  ↳ validateRiverContinuity', validateRiverContinuityImpl);

const findRiverEndpointsTouchingRegion = __profiled('findRiverEndpointsTouchingRegion', findRiverEndpointsTouchingRegionImpl);
function findRiverEndpointsTouchingRegionImpl(region: Region, rivers: River[], riverGraph: RiverGraph): RiverEndpointTouch[] {
  void region;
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

function findRegionTouchingVertex(
  vertex: RiverVertex,
  regions: Region[]
): Region | undefined {
  for (const region of regions) {
    for (const hex of region.hexes) {
      if (getHexCornerPoints(hex).some((corner) => corner.key === vertex.key)) {
        return region;
      }
    }
  }

  return undefined;
}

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

function canConnectIncomingToOutgoingByRegionHeight(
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

function mergeRiversWithConnectorImpl(
  existingRivers: River[],
  upstreamRiverId: number,
  downstreamRiverId: number,
  connectorPath: RiverVertex[],
  connectorFullness?: RiverFullness,
  assignedRegionId?: number,
  connectorSplit?: RiverConnectorSplit
): River[] | null {
  const upstreamRiver = existingRivers.find((river) => river.id === upstreamRiverId);
  const downstreamRiver = existingRivers.find((river) => river.id === downstreamRiverId);
  if (!upstreamRiver || !downstreamRiver) {
    generationLog.warning('Cannot merge rivers: missing river', { upstreamRiverId, downstreamRiverId });
    return null;
  }
  if (wouldCreateRiverDrainageCycle(existingRivers, upstreamRiverId, downstreamRiverId)) {
    generationLog.warning('Cannot merge rivers: connection would create a drainage cycle', { upstreamRiverId, downstreamRiverId });
    return null;
  }
  if (!upstreamRiver.vertexPath?.length || !downstreamRiver.vertexPath?.length || connectorPath.length < 2) {
    generationLog.warning('Cannot merge rivers: invalid path data', { upstreamRiverId, downstreamRiverId });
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
const mergeRiversWithConnector = __profiled('  ↳ mergeRiversWithConnector', mergeRiversWithConnectorImpl);


function getHexCenterDistanceToVertex(hex: AxialHex, vertex: RiverVertex): number {
  const center = toPixel(hex.q, hex.r);
  const dx = center.x - vertex.x;
  const dy = center.y - vertex.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function addLakeAroundRiverSplitVertex(
  region: Region,
  splitVertex: RiverVertex,
  lakeHexCount: number,
  terrainMap: Map<string, HexTerrainData>, rng: RandomStreams = fallbackRandomStreams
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

  generationLog.detail('Created river fullness drop lake', {
    regionId: region.id,
    lakeId,
    requestedLakeHexCount: targetHexCount,
    actualLakeHexCount: lakeHexes.length,
    splitVertexKey: splitVertex.key,
  });

  return { lakeId, hexes: lakeHexes };
}


function riverTouchesCenterHexArea(river: River, centerHex: AxialHex, riverGraph: RiverGraph): boolean {
  return riverPathTouchesCenterHex(river.vertexPath, centerHex, riverGraph)
    || riverPathTouchesCenterHexVertex(river.vertexPath, centerHex);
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
  generationLog.detail('Created central fallback lake because no river touches central hex', {
    regionId: region.id,
    lakeId,
    centerHexKey: hexKey(region.centerHex),
    lakeHexKey: hexKey(lakeHex),
  });
}
const ensureCentralAdjacentLakeWhenNoRiverTouchesCenter = __profiled('    ↳↳ ensureCentralAdjacentLakeWhenNoRiverTouchesCenter', ensureCentralAdjacentLakeWhenNoRiverTouchesCenterImpl);

function getRiverById(rivers: River[], riverId: number): River | undefined {
  return rivers.find((river) => river.id === riverId);
}

function getEndpointFullnessForRiver(rivers: River[], riverId: number, vertexKey: string): RiverFullness | null {
  const river = getRiverById(rivers, riverId);
  return river ? getRiverEndpointSectorFullness(river, vertexKey) : null;
}

function buildConnectorSplitForFullnessDrop(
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

  const splitCandidateVertices = connectorPath;
  if (splitCandidateVertices.length === 0) return null;

  return {
    vertex: randomFrom(splitCandidateVertices, rng),
    upstreamFullness,
    downstreamFullness
  };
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
    terrainMap, rng
  );
}


function connectIncomingTributariesToMainPath(
  region: Region,
  rivers: River[],
  tributaryEndpoints: RiverEndpointTouch[],
  mainPath: RiverVertex[],
  riverGraph: RiverGraph,
  initialBlockedEdgeKeys: Set<string>,
  initialOccupiedVertexKeys: Set<string>,
  riverSlope?: RiverSlopeInfo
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
      generationLog.warning('Could not connect incoming tributary to through river', {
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

function chooseRandomRiverControlPoints(
  redVertices: RiverVertex[],
  purpleVertices: RiverVertex[],
  existingRiverEndpointVerticesInRegion: RiverVertex[],
  riverSlope?: RiverSlopeInfo, rng: RandomStreams = fallbackRandomStreams
): { startVertex: RiverVertex; middlePurpleVertex?: RiverVertex; endVertex: RiverVertex; startMode: 'existing river endpoint' | 'red vertex' } | null {
  const choosePreferredEndVertex = (endPool: RiverVertex[]): RiverVertex => chooseRiverSlopeExtremeVertex(endPool, riverSlope, 'downstream', vertices => randomFrom(vertices, rng));

  if (existingRiverEndpointVerticesInRegion.length > 0) {
    if (redVertices.length < 1) return null;
    const startVertex = randomFrom(existingRiverEndpointVerticesInRegion, rng);
    const endPool = redVertices.filter((vertex) => vertex.key !== startVertex.key);
    if (endPool.length === 0) return null;
    const endVertex = choosePreferredEndVertex(endPool);
    if (purpleVertices.length === 0) return { startVertex, endVertex, startMode: 'existing river endpoint' };
    const preferredMiddle = purpleVertices.filter((vertex) => vertex.key !== startVertex.key && vertex.key !== endVertex.key);
    const middlePool = preferredMiddle.length > 0 ? preferredMiddle : purpleVertices;
    return { startVertex, middlePurpleVertex: randomFrom(middlePool, rng), endVertex, startMode: 'existing river endpoint' };
  }
  if (redVertices.length < 2) return null;
  const startVertex = chooseRiverSlopeExtremeVertex(redVertices, riverSlope, 'upstream', vertices => randomFrom(vertices, rng));
  const candidateEndVertices = redVertices.filter((vertex) => vertex.key !== startVertex.key);
  if (candidateEndVertices.length === 0) return null;
  const endVertex = choosePreferredEndVertex(candidateEndVertices);
  generationLog.detail('River red endpoint selection', {
    mode: 'river_slope',
    startVertexKey: startVertex.key,
    endVertexKey: endVertex.key,
    distance: getRiverVertexDistance(startVertex, endVertex),
    redVertexCount: redVertices.length
  });
  if (purpleVertices.length === 0) return { startVertex, endVertex, startMode: 'red vertex' };
  const preferredMiddle = purpleVertices.filter(
    (vertex) => vertex.key !== startVertex.key && vertex.key !== endVertex.key
  );
  const middlePool = preferredMiddle.length > 0 ? preferredMiddle : purpleVertices;
  const middlePurpleVertex = randomFrom(middlePool, rng);
  return { startVertex, middlePurpleVertex, endVertex, startMode: 'red vertex' };
}


function uniqueHexes(hexes: AxialHex[]): AxialHex[] {
  const unique = new Map<string, AxialHex>();
  for (const hex of hexes) unique.set(hexKey(hex), hex);
  return Array.from(unique.values());
}

function getAdjacentSeaHexesForRegion(
  regionHexes: AxialHex[],
  hexTerrainByKey: Map<string, HexTerrainData>
): AxialHex[] {
  const regionKeys = new Set(regionHexes.map(hexKey));
  const seaHexes = new Map<string, AxialHex>();
  for (const hex of regionHexes) {
    for (const neighbor of getHexNeighbors(hex)) {
      const key = hexKey(neighbor);
      if (regionKeys.has(key)) continue;
      if (hexTerrainByKey.get(key)?.terrainOverride === 'sea') seaHexes.set(key, neighbor);
    }
  }
  return Array.from(seaHexes.values());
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

function getBlockedRiverEndpointBoundaryEdgeKeys(
  node: RiverGraphNode | undefined,
  blockedEdgeKeys: Set<string>
): Set<string> {
  const nextBlockedEdgeKeys = new Set(blockedEdgeKeys);
  if (!node?.isCandidateBoundaryVertex) return nextBlockedEdgeKeys;

  // Candidate-facing river endpoints are selected at gate vertices: one edge
  // leads into the region while two edges lie on the candidate/region border.
  // The terminal river segment must use the inward edge, so boundary edges are
  // blocked while pathfinding away from or toward such an endpoint.
  for (const edgeKey of node.candidateBoundaryIncidentEdgeKeys) {
    nextBlockedEdgeKeys.add(edgeKey);
  }
  return nextBlockedEdgeKeys;
}

function isInteriorTerminalRiverEdge(
  endpointVertex: RiverVertex,
  adjacentVertex: RiverVertex,
  riverGraph: RiverGraph
): boolean {
  const endpointNode = riverGraph.nodes.get(endpointVertex.key);
  if (!endpointNode?.isCandidateBoundaryVertex) return true;
  const terminalEdge = riverGraph.edges.get(edgeKey(endpointVertex, adjacentVertex));
  return Boolean(terminalEdge?.isInsideRegionEdge && !terminalEdge.isCandidateBoundaryEdge);
}

function buildRiverPathViaControlPointsImpl(
  controlPoints: { startVertex: RiverVertex; middlePurpleVertex?: RiverVertex; endVertex: RiverVertex },
  riverGraph: RiverGraph,
  blockedEdgeKeys: Set<string> = new Set()
): RiverVertex[] {
  const startNode = riverGraph.nodes.get(controlPoints.startVertex.key);
  const endNode = riverGraph.nodes.get(controlPoints.endVertex.key);
  if (!startNode || !endNode) return [];
  if (!controlPoints.middlePurpleVertex) {
    const endpointBlockedEdgeKeys = getBlockedRiverEndpointBoundaryEdgeKeys(
      endNode,
      getBlockedRiverEndpointBoundaryEdgeKeys(startNode, blockedEdgeKeys)
    );
    return findRiverPath(startNode, endNode, riverGraph, endpointBlockedEdgeKeys).map((node) => ({ key: node.key, x: node.x, y: node.y }));
  }
  const middleNode = riverGraph.nodes.get(controlPoints.middlePurpleVertex.key);
  if (!middleNode) return [];
  const path1 = findRiverPath(
    startNode,
    middleNode,
    riverGraph,
    getBlockedRiverEndpointBoundaryEdgeKeys(startNode, blockedEdgeKeys)
  );
  const path2 = findRiverPath(
    middleNode,
    endNode,
    riverGraph,
    getBlockedRiverEndpointBoundaryEdgeKeys(endNode, blockedEdgeKeys)
  );
  if (path1.length < 1 || path2.length < 1) return [];
  const joined = [...path1, ...path2.slice(1)];
  return joined.map((node) => ({ key: node.key, x: node.x, y: node.y }));
}
const buildRiverPathViaControlPoints = __profiled('  ↳ buildRiverPathViaControlPoints', buildRiverPathViaControlPointsImpl);

function findBestConnectorPathBetweenRiverEndpointsImpl(
  startVertex: RiverVertex,
  endVertex: RiverVertex,
  middleVertices: RiverVertex[],
  riverGraph: RiverGraph,
  blockedEdgeKeys: Set<string>,
  occupiedVertexKeys: Set<string>
): RiverVertex[] | null {
  const allowedOccupiedVertexKeys = new Set([startVertex.key, endVertex.key]);
  const candidates: RiverVertex[][] = [
    buildRiverPathViaControlPoints({ startVertex, endVertex }, riverGraph, blockedEdgeKeys),
    ...middleVertices
      .filter((middlePurpleVertex) => middlePurpleVertex.key !== startVertex.key && middlePurpleVertex.key !== endVertex.key)
      .map((middlePurpleVertex) => buildRiverPathViaControlPoints({ startVertex, middlePurpleVertex, endVertex }, riverGraph, blockedEdgeKeys))
  ];

  let bestPath: RiverVertex[] | null = null;
  for (const path of candidates) {
    if (path.length < 2) continue;
    if (path[0].key !== startVertex.key || path[path.length - 1].key !== endVertex.key) continue;
    if (new Set(path.map((vertex) => vertex.key)).size !== path.length) continue;
    const pathEdgeKeys = getRiverPathEdgeKeys(path, riverGraph);
    if (!pathEdgeKeys) continue;
    if (pathEdgeKeys.some((pathEdgeKey) => blockedEdgeKeys.has(pathEdgeKey))) continue;
    if (!riverPathAvoidsOccupiedVertices(path, occupiedVertexKeys, allowedOccupiedVertexKeys)) continue;
    if (!bestPath || path.length < bestPath.length) bestPath = path;
  }

  return bestPath;
}
const findBestConnectorPathBetweenRiverEndpoints = __profiled('  ↳ findBestConnectorPathBetweenRiverEndpoints', findBestConnectorPathBetweenRiverEndpointsImpl);

function findBestFreeRiverPathFromEndpointsImpl(
  existingRiverEndpointVerticesInRegion: RiverVertex[],
  redVertices: RiverVertex[],
  purpleVertices: RiverVertex[],
  riverGraph: RiverGraph,
  blockedEdgeKeys: Set<string>,
  centerHex: AxialHex | undefined,
  occupiedVertexKeys: Set<string> = new Set(),
  preferredEndVertices: RiverVertex[] = []
): { controlPoints: { startVertex: RiverVertex; middlePurpleVertex: RiverVertex; endVertex: RiverVertex; startMode: 'existing river endpoint' }; path: RiverVertex[] } | null {
  if (purpleVertices.length === 0) return null;
  let bestTouchingCenter: { controlPoints: { startVertex: RiverVertex; middlePurpleVertex: RiverVertex; endVertex: RiverVertex; startMode: 'existing river endpoint' }; path: RiverVertex[] } | null = null;
  let bestFallback: { controlPoints: { startVertex: RiverVertex; middlePurpleVertex: RiverVertex; endVertex: RiverVertex; startMode: 'existing river endpoint' }; path: RiverVertex[] } | null = null;
  const preferredEndKeys = new Set(preferredEndVertices.map((vertex) => vertex.key));
  const endVertices = preferredEndKeys.size > 0
    ? redVertices.filter((vertex) => preferredEndKeys.has(vertex.key))
    : redVertices;
  if (endVertices.length === 0) return null;

  for (const endpoint of existingRiverEndpointVerticesInRegion) {
    for (const redVertex of endVertices) {
      if (redVertex.key === endpoint.key) continue;
      for (const middlePurpleVertex of purpleVertices) {
        const controlPoints = { startVertex: endpoint, middlePurpleVertex, endVertex: redVertex, startMode: 'existing river endpoint' as const };
        const path = buildRiverPathViaControlPoints(controlPoints, riverGraph, blockedEdgeKeys);
        if (path.length < 2) continue;
        if (!validateRiverPathViaControlPoints(
          path,
          controlPoints,
          riverGraph,
          redVertices,
          existingRiverEndpointVerticesInRegion,
          blockedEdgeKeys,
          occupiedVertexKeys,
          new Set([endpoint.key])
        )) continue;
        const touchesCenter = riverPathTouchesCenterHex(path, centerHex, riverGraph);
        if (touchesCenter) {
          if (!bestTouchingCenter || path.length < bestTouchingCenter.path.length) {
            bestTouchingCenter = { controlPoints, path };
          }
        } else if (!bestFallback || path.length < bestFallback.path.length) {
          bestFallback = { controlPoints, path };
        }
      }
    }
  }

  return bestTouchingCenter ?? bestFallback;
}
const findBestFreeRiverPathFromEndpoints = __profiled('  ↳ findBestFreeRiverPathFromEndpoints', findBestFreeRiverPathFromEndpointsImpl);

function riverPathAvoidsOccupiedVertices(
  vertexPath: RiverVertex[],
  occupiedVertexKeys: Set<string>,
  allowedOccupiedVertexKeys: Set<string> = new Set()
): boolean {
  return vertexPath.every((vertex) => !occupiedVertexKeys.has(vertex.key) || allowedOccupiedVertexKeys.has(vertex.key));
}

function validateRiverPathViaControlPointsImpl(
  vertexPath: RiverVertex[],
  controlPoints: { startVertex: RiverVertex; middlePurpleVertex?: RiverVertex; endVertex: RiverVertex; startMode: RiverStartMode },
  riverGraph: RiverGraph,
  redVertices: RiverVertex[],
  existingRiverEndpointVerticesInRegion: RiverVertex[],
  usedRiverEdges: Set<string>,
  occupiedVertexKeys: Set<string> = new Set(),
  allowedOccupiedVertexKeys: Set<string> = new Set()
): boolean {
  if (!vertexPath || vertexPath.length < 2) return false;
  const redSet = new Set(redVertices.map((vertex) => vertex.key));
  const endpointSet = new Set(existingRiverEndpointVerticesInRegion.map((vertex) => vertex.key));
  const hasCandidateBoundary = Array.from(riverGraph.nodes.values()).some((node) => node.isCandidateBoundaryVertex);
  const isValidOutgoingBoundaryVertex = (vertex: RiverVertex): boolean => {
    const node = riverGraph.nodes.get(vertex.key);
    if (!node?.isRegionBoundaryVertex) return false;
    if (hasCandidateBoundary && !node.isCandidateBoundaryVertex) return false;
    return true;
  };
  if (vertexPath[0].key !== controlPoints.startVertex.key) return false;
  if (vertexPath[vertexPath.length - 1].key !== controlPoints.endVertex.key) return false;
  if (!redSet.has(controlPoints.endVertex.key)) return false;
  if (!isValidOutgoingBoundaryVertex(controlPoints.endVertex)) return false;
  if (controlPoints.startMode === 'red vertex' && !redSet.has(controlPoints.startVertex.key)) return false;
  if (controlPoints.startMode === 'red vertex' && !isValidOutgoingBoundaryVertex(controlPoints.startVertex)) return false;
  if (controlPoints.startMode === 'mountain source' && redSet.has(controlPoints.startVertex.key)) return false;
  if (controlPoints.startMode === 'existing river endpoint' && !endpointSet.has(controlPoints.startVertex.key)) return false;
  if (controlPoints.middlePurpleVertex && !vertexPath.some((vertex) => vertex.key === controlPoints.middlePurpleVertex?.key)) return false;
  if (new Set(vertexPath.map((vertex) => vertex.key)).size !== vertexPath.length) return false;
  const riverPathEdgeKeys = getRiverPathEdgeKeys(vertexPath, riverGraph);
  if (!riverPathEdgeKeys) return false;
  const firstEdge = riverGraph.edges.get(edgeKey(vertexPath[0], vertexPath[1]));
  const lastEdge = riverGraph.edges.get(edgeKey(vertexPath[vertexPath.length - 2], vertexPath[vertexPath.length - 1]));
  if (controlPoints.startMode === 'red vertex' && !firstEdge?.isInsideRegionEdge) return false;
  if (!lastEdge?.isInsideRegionEdge) return false;
  if (hasCandidateBoundary && controlPoints.startMode === 'red vertex' && !isInteriorTerminalRiverEdge(vertexPath[0], vertexPath[1], riverGraph)) return false;
  if (hasCandidateBoundary && !isInteriorTerminalRiverEdge(vertexPath[vertexPath.length - 1], vertexPath[vertexPath.length - 2], riverGraph)) return false;
  if (hasDuplicateEdgeKeys(riverPathEdgeKeys)) return false;
  if (riverPathEdgeKeys.some((pathEdgeKey) => usedRiverEdges.has(pathEdgeKey))) return false;
  if (!riverPathAvoidsOccupiedVertices(vertexPath, occupiedVertexKeys, allowedOccupiedVertexKeys)) return false;
  return true;
}
const validateRiverPathViaControlPoints = __profiled('  ↳ validateRiverPathViaControlPoints', validateRiverPathViaControlPointsImpl);

function getExistingRiverEndpointVerticesInRegion(region: Region, rivers: River[], riverGraph: RiverGraph): RiverVertex[] {
  void region;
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

function getHexNeighbor(hex: AxialHex, direction: number): AxialHex | undefined {
  const delta = NEIGHBOR_DIRECTIONS[direction];
  if (!delta) return undefined;
  return { q: hex.q + delta.q, r: hex.r + delta.r };
}

function getHexEdgeNeighbor(hex: AxialHex, edgeIndex: number): AxialHex | undefined {
  const delta = HEX_EDGE_DIRECTIONS[edgeIndex];
  if (!delta) return undefined;
  return { q: hex.q + delta.q, r: hex.r + delta.r };
}

function getHexEdgeForDirection(hex: AxialHex, direction: number): HexEdge | undefined {
  if (direction < 0 || direction >= HEX_EDGE_DIRECTIONS.length) return undefined;
  return getHexEdgesAsVertexPairs(hex)[direction];
}

function getCandidateBoundaryEdgesForRegion(regionHexes: AxialHex[] = [], candidateHexes: AxialHex[] = []): HexEdge[] {
  if (regionHexes.length === 0 || candidateHexes.length === 0) return [];
  const regionSet = new Set(regionHexes.map(hexKey));
  const candidateSet = new Set(candidateHexes.map(hexKey));
  const edges = new Map<string, HexEdge>();
  for (const hex of regionHexes) {
    for (let direction = 0; direction < 6; direction += 1) {
      const neighbor = getHexEdgeNeighbor(hex, direction);
      if (!neighbor) continue;
      const neighborKey = hexKey(neighbor);
      if (regionSet.has(neighborKey)) continue;
      if (!candidateSet.has(neighborKey)) continue;
      const edge = getHexEdgeForDirection(hex, direction);
      if (!edge) continue;
      edges.set(edge.edgeKey, edge);
    }
  }
  return Array.from(edges.values());
}

function getCandidateBoundaryVerticesForRegion(regionHexes: AxialHex[] = [], candidateHexes: AxialHex[] = []): RiverVertex[] {
  const vertices = new Map<string, RiverVertex>();
  for (const edge of getCandidateBoundaryEdgesForRegion(regionHexes, candidateHexes)) {
    vertices.set(edge.from.key, edge.from);
    vertices.set(edge.to.key, edge.to);
  }
  return Array.from(vertices.values());
}

function validateCandidateBoundaryVertices(
  regionHexes: AxialHex[] = [],
  candidateHexes: AxialHex[] = [],
  candidateBoundaryVertices: RiverVertex[] = []
): RiverVertex[] {
  if (regionHexes.length === 0 || candidateHexes.length === 0 || candidateBoundaryVertices.length === 0) return [];
  const validVertexKeys = new Set<string>();
  for (const edge of getCandidateBoundaryEdgesForRegion(regionHexes, candidateHexes)) {
    validVertexKeys.add(edge.from.key);
    validVertexKeys.add(edge.to.key);
  }
  return candidateBoundaryVertices.filter((vertex) => !validVertexKeys.has(vertex.key));
}

export function rollRegionTargetSize(rng: RandomStreams = fallbackRandomStreams): number {
  const roll = randomInt(1, 100, rng);
  if (roll <= 5) return randomInt(6, 10, rng);
  if (roll <= 40) return randomInt(11, 20, rng);
  if (roll <= 65) return randomInt(21, 30, rng);
  if (roll <= 83) return randomInt(31, 40, rng);
  if (roll <= 95) return randomInt(41, 50, rng);
  return randomInt(51, 60, rng);
}

export function getRegionSizeDisplay(region: Partial<Region> & { hexes?: AxialHex[] }, language: Language = 'ru'): string {
  const size = region.finalSize ?? region.hexes?.length ?? region.targetSize ?? 0;
  const { sizeCategory, sizeLabel } = getRegionSizeCategory(size);
  return `${language === 'en' ? SIZE_LABELS.en[sizeCategory] : sizeLabel} (${size})`;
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

type RiverGraphNode = {
  key: string;
  x: number;
  y: number;
  incidentEdgeKeys: string[];
  regionIncidentEdgeKeys: string[];
  boundaryIncidentEdgeKeys: string[];
  candidateBoundaryIncidentEdgeKeys: string[];
  isInsideRegion: boolean;
  isRegionBoundaryVertex: boolean;
  isCandidateBoundaryVertex: boolean;
};

type RiverGraphEdge = {
  key: string;
  a: RiverGraphNode;
  b: RiverGraphNode;
  hexA?: AxialHex;
  hexB?: AxialHex;
  touchesRegion: boolean;
  isInsideRegionEdge: boolean;
  isRegionBoundaryEdge: boolean;
  isCandidateBoundaryEdge: boolean;
};

type RiverGraph = {
  nodes: Map<string, RiverGraphNode>;
  edges: Map<string, RiverGraphEdge>;
};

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

function buildRiverGraphForRegionImpl(regionHexes: AxialHex[], allHexes: AxialHex[], candidateHexes: AxialHex[] = []): RiverGraph {
  const regionKeys = new Set(regionHexes.map(hexKey));
  const allHexSet = new Set(allHexes.map(hexKey));
  const candidateBoundaryEdgeKeys = new Set(
    getCandidateBoundaryEdgesForRegion(regionHexes, candidateHexes).map((edge) => edge.edgeKey)
  );
  const nodes = new Map<string, RiverGraphNode>();
  const edges = new Map<string, RiverGraphEdge>();

  for (const hex of regionHexes) {
    for (const edge of getHexEdgesAsVertexPairs(hex)) {
      if (!nodes.has(edge.from.key)) {
        nodes.set(edge.from.key, {
          key: edge.from.key,
          x: edge.from.x,
          y: edge.from.y,
          incidentEdgeKeys: [],
          regionIncidentEdgeKeys: [],
          boundaryIncidentEdgeKeys: [],
          candidateBoundaryIncidentEdgeKeys: [],
          isInsideRegion: true,
          isRegionBoundaryVertex: false,
          isCandidateBoundaryVertex: false
        });
      }
      if (!nodes.has(edge.to.key)) {
        nodes.set(edge.to.key, {
          key: edge.to.key,
          x: edge.to.x,
          y: edge.to.y,
          incidentEdgeKeys: [],
          regionIncidentEdgeKeys: [],
          boundaryIncidentEdgeKeys: [],
          candidateBoundaryIncidentEdgeKeys: [],
          isInsideRegion: true,
          isRegionBoundaryVertex: false,
          isCandidateBoundaryVertex: false
        });
      }
      if (edges.has(edge.edgeKey)) continue;
      const hasRegionNeighbor = regionKeys.has(hexKey(edge.neighborHex));
      const isInsideRegionEdge = hasRegionNeighbor;
      const isRegionBoundaryEdge = !hasRegionNeighbor;
      const isCandidateBoundaryEdge = candidateBoundaryEdgeKeys.has(edge.edgeKey);
      const touchesRegion = true;
      edges.set(edge.edgeKey, {
        key: edge.edgeKey,
        a: nodes.get(edge.from.key)!,
        b: nodes.get(edge.to.key)!,
        hexA: hex,
        hexB: allHexSet.has(hexKey(edge.neighborHex)) ? edge.neighborHex : undefined,
        touchesRegion,
        isInsideRegionEdge,
        isRegionBoundaryEdge,
        isCandidateBoundaryEdge
      });
    }
  }

  for (const edge of edges.values()) {
    for (const node of [edge.a, edge.b]) {
      node.incidentEdgeKeys.push(edge.key);
      node.regionIncidentEdgeKeys.push(edge.key);
      if (edge.isRegionBoundaryEdge) {
        node.boundaryIncidentEdgeKeys.push(edge.key);
        node.isRegionBoundaryVertex = true;
      }
      if (edge.isCandidateBoundaryEdge) {
        node.candidateBoundaryIncidentEdgeKeys.push(edge.key);
        node.isCandidateBoundaryVertex = true;
      }
    }
  }

  return { nodes, edges };
}
const buildRiverGraphForRegion = __profiled('  ↳ buildRiverGraphForRegion', buildRiverGraphForRegionImpl);

function findRiverPathImpl(
  startNode: RiverGraphNode,
  endNode: RiverGraphNode,
  riverGraph: RiverGraph,
  blockedEdgeKeys: Set<string> = new Set()
): RiverGraphNode[] {
  const previous = new Map<string, string>();
  const queue: string[] = [startNode.key];
  const visited = new Set<string>([startNode.key]);
  for (let queueIndex = 0; queueIndex < queue.length; queueIndex += 1) {
    const currentKey = queue[queueIndex]!;
    if (currentKey === endNode.key) break;
    const currentNode = riverGraph.nodes.get(currentKey);
    if (!currentNode) continue;
    for (const edgeKey of currentNode.incidentEdgeKeys) {
      if (blockedEdgeKeys.has(edgeKey)) continue;
      const edge = riverGraph.edges.get(edgeKey);
      if (!edge?.touchesRegion) continue;
      const nextKey = edge.a.key === currentKey ? edge.b.key : edge.a.key;
      if (visited.has(nextKey)) continue;
      visited.add(nextKey);
      previous.set(nextKey, currentKey);
      queue.push(nextKey);
    }
  }
  if (!visited.has(endNode.key)) return [];
  const path: RiverGraphNode[] = [];
  let currentKey: string | undefined = endNode.key;
  while (currentKey) {
    const node = riverGraph.nodes.get(currentKey);
    if (!node) return [];
    path.push(node);
    if (currentKey === startNode.key) break;
    currentKey = previous.get(currentKey);
  }
  return path.reverse();
}
const findRiverPath = __profiled('findRiverPath', findRiverPathImpl);

function findBestFreeRiverPathToAnyTargetImpl(
  startVertex: RiverVertex,
  targetVertices: RiverVertex[],
  riverGraph: RiverGraph,
  blockedEdgeKeys: Set<string>,
  excludedTargetVertexKeys: Set<string> = new Set(),
  occupiedVertexKeys: Set<string> = new Set(),
  allowedOccupiedVertexKeys: Set<string> = new Set(),
  riverSlope?: RiverSlopeInfo
): RiverVertex[] | null {
  const startNode = riverGraph.nodes.get(startVertex.key);
  if (!startNode || targetVertices.length === 0) return null;

  let bestPath: RiverVertex[] | null = null;
  for (const targetVertex of targetVertices) {
    if (excludedTargetVertexKeys.has(targetVertex.key)) continue;
    const targetNode = riverGraph.nodes.get(targetVertex.key);
    if (!targetNode) continue;

    const path = findRiverPath(startNode, targetNode, riverGraph, blockedEdgeKeys)
      .map((node) => ({ key: node.key, x: node.x, y: node.y }));
    if (path.length < 2) continue;
    if (new Set(path.map((vertex) => vertex.key)).size !== path.length) continue;
    const pathEdgeKeys = getRiverPathEdgeKeys(path, riverGraph);
    if (!pathEdgeKeys) continue;
    if (pathEdgeKeys.some((edgeKey) => blockedEdgeKeys.has(edgeKey))) continue;
    if (!riverPathAvoidsOccupiedVertices(path, occupiedVertexKeys, allowedOccupiedVertexKeys)) continue;

    if (!bestPath) {
      bestPath = path;
      continue;
    }
    const currentProjection = getRiverSlopeProjection(path[path.length - 1], riverSlope);
    const bestProjection = getRiverSlopeProjection(bestPath[bestPath.length - 1], riverSlope);
    if (currentProjection !== null && bestProjection !== null) {
      if (currentProjection > bestProjection + 0.001 || (Math.abs(currentProjection - bestProjection) < 0.001 && path.length < bestPath.length)) bestPath = path;
    } else if (path.length < bestPath.length) {
      bestPath = path;
    }
  }

  return bestPath;
}
const findBestFreeRiverPathToAnyTarget = __profiled('  ↳ findBestFreeRiverPathToAnyTarget', findBestFreeRiverPathToAnyTargetImpl);

export const findFillableEnclosedEmptyAreas = __profiled(
  'findFillableEnclosedEmptyAreas (замыкания, каждый шаг роста)', scanRegionEnclosures);
export const getFrontierCandidateHexes = __profiled(
  'getFrontierCandidateHexes (фронтир, каждый шаг роста)', regionGrowthFrontier);
function generateConnectedRegionFromAnchorImpl(
  anchor: AxialHex, size: number, occupied: Set<string>, zeroWeight = new Set<string>(),
  neutralWeight = new Set<string>(), rng: RandomStreams = fallbackRandomStreams
): AxialHex[] {
  return growConnectedRegion(anchor, size, occupied, zeroWeight, neutralWeight, rng, findFillableEnclosedEmptyAreas);
}
export const generateConnectedRegionFromAnchor = __profiled('generateConnectedRegionFromAnchor', generateConnectedRegionFromAnchorImpl);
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

function getBiomeColor(biomeId: BiomeId | undefined): string {
  if (!biomeId) return BIOMES[FALLBACK_BIOME_ID].color;
  return BIOMES[biomeId]?.color ?? BIOMES[FALLBACK_BIOME_ID].color;
}

export const getCandidateHexes = __profiled('getCandidateHexes', getCandidateHexesImpl);
// BR-002: вероятность побережья для нового региона по протяжённости карты.
// Берётся максимальная протяжённость уже сгенерированной карты по трём осям
// гекс-сетки, ограничивается 400, и делится на 400.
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

// BR-002 (принудительное продолжение): новый регион граничит с гексом, который
// граничит с прибрежным (морским) гексом — тогда регион гарантированно прибрежный.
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

function chooseSeaAdjacentCenterHex(regionHexes: AxialHex[], seaKeys: Set<string>, rng: RandomStreams = fallbackRandomStreams): AxialHex | null {
  const regionKeys = new Set(regionHexes.map(hexKey));
  const candidates = regionHexes.filter((hex) => getHexNeighbors(hex).some((neighbor) => seaKeys.has(hexKey(neighbor))));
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

function getSeaCandidateNeighborKeys(key: string, candidates: Map<string, AxialHex>): string[] {
  const hex = candidates.get(key);
  if (!hex) return [];
  return getHexNeighbors(hex).map(hexKey).filter((neighborKey) => candidates.has(neighborKey));
}

function findSeaCandidatePath(
  startKeys: Set<string>,
  targetKey: string,
  candidates: Map<string, AxialHex>
): string[] | null {
  if (!candidates.has(targetKey)) return null;
  if (startKeys.has(targetKey)) return [targetKey];

  const queue = Array.from(startKeys).filter((key) => candidates.has(key));
  const previousByKey = new Map<string, string | null>();
  for (const key of queue) previousByKey.set(key, null);

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const currentKey = queue[cursor];
    for (const neighborKey of getSeaCandidateNeighborKeys(currentKey, candidates)) {
      if (previousByKey.has(neighborKey)) continue;
      previousByKey.set(neighborKey, currentKey);
      if (neighborKey === targetKey) {
        const path = [targetKey];
        let previousKey: string | null = currentKey;
        while (previousKey) {
          path.push(previousKey);
          previousKey = previousByKey.get(previousKey) ?? null;
        }
        return path.reverse();
      }
      queue.push(neighborKey);
    }
  }

  return null;
}

function connectRequiredSeaKeys(candidates: Map<string, AxialHex>, requiredKeys: string[]): Set<string> {
  const existingRequiredKeys = requiredKeys.filter((key) => candidates.has(key));
  if (existingRequiredKeys.length === 0) return new Set<string>();

  const connectedKeys = new Set<string>([existingRequiredKeys[0]]);
  for (const targetKey of existingRequiredKeys.slice(1)) {
    const path = findSeaCandidatePath(connectedKeys, targetKey, candidates);
    if (!path) return new Set<string>();
    for (const key of path) connectedKeys.add(key);
  }

  return connectedKeys;
}

function getExpandableSeaNeighborKeys(seaKeys: Set<string>, candidates: Map<string, AxialHex>): string[] {
  const frontier = new Set<string>();
  for (const key of seaKeys) {
    for (const neighborKey of getSeaCandidateNeighborKeys(key, candidates)) {
      if (!seaKeys.has(neighborKey)) frontier.add(neighborKey);
    }
  }
  return Array.from(frontier);
}

function expandConnectedSeaArea(seaKeys: Set<string>, candidates: Map<string, AxialHex>, rng: RandomStreams = fallbackRandomStreams): Set<string> {
  const nextSeaKeys = new Set(seaKeys);
  const firstFrontier = getExpandableSeaNeighborKeys(nextSeaKeys, candidates);
  const extraCount = Math.max(firstFrontier.length, Math.floor(candidates.size * 0.6));

  for (let i = 0; i < extraCount; i += 1) {
    const frontier = getExpandableSeaNeighborKeys(nextSeaKeys, candidates);
    if (frontier.length === 0) break;
    // Вариант 1b: рост моря "наружу" — предпочитаем кандидатов дальше от центра карты
    // (ближе к открытому океану). Берём случайного из более дальней половины фронтира,
    // чтобы сохранить разнообразие между попытками, но смещать форму к берегу.
    const sortedByOutward = [...frontier].sort(
      (left, right) => hexDistanceFromCenter(parseHexKey(right)) - hexDistanceFromCenter(parseHexKey(left))
    );
    const outwardPool = sortedByOutward.slice(0, Math.max(1, Math.ceil(sortedByOutward.length / 2)));
    nextSeaKeys.add(randomFrom(outwardPool, rng));
  }

  return nextSeaKeys;
}

// Вариант 2: точный fail-safe поиск связной раскладки моря. Кандидаты уже отфильтрованы
// по рекам (любое подмножество безопасно по рекам), поэтому задача — чисто связность:
// найти связное подмножество кандидатов-моря, при котором ВСЁ море (включая зажатые
// морские гексы) достижимо от открытого океана. Растим море от обязательных ключей наружу
// (DFS) и проверяем существующими валидаторами. Лимит узлов держит UI отзывчивым; если
// решения нет или лимит превышен — возвращаем null, и наверху отрабатывает обычная логика
// (регион честно бракуется). Хуже текущего не станет.
function searchConnectedSeaSubset(
  candidates: Map<string, AxialHex>,
  requiredConnectedKeys: Set<string>,
  existingSeaKeys: Set<string>,
  allRegionHexes: AxialHex[],
  regionHexes: AxialHex[],
  rivers: River[],
  regionId: number,
  existingRegions: Region[],
  nodeLimit: number
): string[] | null {
  if (requiredConnectedKeys.size === 0) return null;
  const isValidSeaSet = (seaSet: Set<string>): boolean => {
    const seaKeys = Array.from(seaSet);
    const coastalValidation = validateCoastalSeaArea(regionHexes, seaKeys, rivers);
    if (!coastalValidation.valid) return false;
    const allSea = new Set(existingSeaKeys);
    for (const key of seaSet) allSea.add(key);
    return validateSeaConnectivityThroughOpenTiles(allRegionHexes, allSea, rivers).valid;
  };

  let nodes = 0;
  const seen = new Set<string>();
  const stack: Set<string>[] = [new Set(requiredConnectedKeys)];
  while (stack.length > 0) {
    if (nodes >= nodeLimit) return null;
    nodes += 1;
    const current = stack.pop() as Set<string>;
    const signature = Array.from(current).sort().join('|');
    if (seen.has(signature)) continue;
    seen.add(signature);

    if (isValidSeaSet(current)) return Array.from(current);

    // Растим наружу: добавляем по одному кандидату с фронтира, ближние к океану — позже
    // (кладём в стек так, чтобы дальние от центра разворачивались первыми).
    const frontier = getExpandableSeaNeighborKeys(current, candidates).sort(
      (left, right) => hexDistanceFromCenter(parseHexKey(left)) - hexDistanceFromCenter(parseHexKey(right))
    );
    for (const frontierKey of frontier) {
      const next = new Set(current);
      next.add(frontierKey);
      stack.push(next);
    }
  }
  return null;
}

function seaKeysTouchExistingSea(seaKeys: Set<string>, existingSeaKeys: Set<string>): boolean {
  for (const key of seaKeys) {
    for (const neighbor of getHexNeighbors(parseHexKey(key))) {
      if (existingSeaKeys.has(hexKey(neighbor))) return true;
    }
  }
  return false;
}

function getSeaFlowingRiversForRegion(rivers: River[], regionId: number, existingRegions: Region[]): River[] {
  return rivers.filter((river) => {
    if (!river.vertexPath?.length) return false;
    const belongsToRegion = river.regionId === regionId || river.sectors?.some((sector) => sector.assignedRegionId === regionId);
    if (!belongsToRegion) return false;
    const mouth = river.vertexPath[river.vertexPath.length - 1];
    const touchingExistingRegion = findRegionTouchingVertex(mouth, existingRegions);
    return !touchingExistingRegion;
  });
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

function seaKeysAreConnected(seaKeys: Set<string>): boolean {
  if (seaKeys.size <= 1) return true;
  const firstKey = Array.from(seaKeys)[0];
  return getConnectedSeaComponent([firstKey], seaKeys).size === seaKeys.size;
}

type GlobalSeaValidationResult = { valid: true } | { valid: false; reason: string };

function validateGlobalSeaConnectivity(existingSeaKeys: Set<string>, newSeaKeys: Iterable<string>): GlobalSeaValidationResult {
  const newSeaSet = new Set(newSeaKeys);
  if (newSeaSet.size === 0) return { valid: true };
  const allSeaKeys = new Set(existingSeaKeys);
  for (const key of newSeaSet) allSeaKeys.add(key);

  if (existingSeaKeys.size > 0 && seaKeysAreConnected(existingSeaKeys) && !seaKeysTouchExistingSea(newSeaSet, existingSeaKeys)) {
    return { valid: false, reason: 'new_sea_not_connected_to_existing_sea' };
  }
  if (existingSeaKeys.size > 0 && seaKeysAreConnected(existingSeaKeys) && !seaKeysAreConnected(allSeaKeys)) {
    return { valid: false, reason: 'sea_would_be_disconnected' };
  }
  return { valid: true };
}

function openTileTouchesRiverAwayFromMouth(hex: AxialHex, rivers: River[]): boolean {
  const vertexKeys = new Set(getHexCornerPoints(hex).map((vertex) => vertex.key));
  const edgeKeys = new Set(getHexEdgesAsVertexPairs(hex).map((edge) => edge.edgeKey));

  for (const river of rivers) {
    const path = river.vertexPath ?? [];
    if (path.length < 2) continue;
    const mouthIndex = path.length - 1;

    for (let index = 0; index < mouthIndex; index += 1) {
      if (vertexKeys.has(path[index].key)) return true;
    }

    for (let index = 1; index < path.length; index += 1) {
      const currentEdgeKey = edgeKey(path[index - 1], path[index]);
      if (!edgeKeys.has(currentEdgeKey)) continue;
      const isLastEdgeToMouth = index === mouthIndex;
      if (!isLastEdgeToMouth) return true;
    }
  }

  return false;
}

// Возвращает множество морских гексов, НЕ достижимых от открытого океана (снаружи карты)
// по проходимым тайлам: море + пустые тайлы, не касающиеся реки вне устья; суша — стена.
function getUnreachableSeaKeysImpl(landHexes: AxialHex[], seaKeys: Iterable<string>, rivers: River[] = []): Set<string> {
  const seaSet = new Set(seaKeys);
  if (seaSet.size === 0) return new Set<string>();

  const landKeys = new Set(landHexes.map(hexKey));
  const knownHexes = [...landHexes, ...Array.from(seaSet).map(parseHexKey)];
  if (knownHexes.length === 0) return new Set<string>();

  // Рамка обхода = ОБЪЕДИНЕНИЕ двух рамок по всем известным гексам (land + sea):
  //   - осевая (q/r), как было раньше, +2 гекса;
  //   - пиксельная (x/y) — прямоугольник по центрам гексов, +2 гекса с каждой стороны.
  // Осевой бокс — это параллелограмм и теряет «чёрную пустоту» у одних углов карты,
  // пиксельный прямоугольник — у других. Объединение НИКОГДА не у́же прежней осевой рамки,
  // поэтому раньше работавшая генерация не ломается, а пустота у углов теперь тоже
  // проходима — и связное у берега море перестаёт ложно браковаться.
  let minQ = Infinity, maxQ = -Infinity, minR = Infinity, maxR = -Infinity;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const hex of knownHexes) {
    if (hex.q < minQ) minQ = hex.q;
    if (hex.q > maxQ) maxQ = hex.q;
    if (hex.r < minR) minR = hex.r;
    if (hex.r > maxR) maxR = hex.r;
    const { x, y } = toPixel(hex.q, hex.r);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  minQ -= 2; maxQ += 2; minR -= 2; maxR += 2;
  const HEX_WIDTH = HEX_SIZE * SQRT3;
  const HEX_ROW_HEIGHT = HEX_SIZE * 1.5;
  minX -= HEX_WIDTH * 2; maxX += HEX_WIDTH * 2; minY -= HEX_ROW_HEIGHT * 2; maxY += HEX_ROW_HEIGHT * 2;

  const isInsideBounds = (hex: AxialHex) => {
    if (hex.q >= minQ && hex.q <= maxQ && hex.r >= minR && hex.r <= maxR) return true;
    const { x, y } = toPixel(hex.q, hex.r);
    return x >= minX && x <= maxX && y >= minY && y <= maxY;
  };
  const reachable = new Set<string>();
  const queue: AxialHex[] = [];
  const enqueue = (hex: AxialHex) => {
    if (!isInsideBounds(hex)) return;
    const key = hexKey(hex);
    if (landKeys.has(key) || reachable.has(key)) return;
    if (!seaSet.has(key) && openTileTouchesRiverAwayFromMouth(hex, rivers)) return;
    reachable.add(key);
    queue.push(hex);
  };

  // Затравка с осевой границы (она внутри объединённой рамки и заведомо пустая —
  // открытый океан снаружи). BFS дальше сам растекается и по пиксельным углам.
  for (let q = minQ; q <= maxQ; q += 1) {
    enqueue({ q, r: minR });
    enqueue({ q, r: maxR });
  }
  for (let r = minR; r <= maxR; r += 1) {
    enqueue({ q: minQ, r });
    enqueue({ q: maxQ, r });
  }

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    for (const neighbor of getHexNeighbors(queue[cursor])) enqueue(neighbor);
  }

  const unreachable = new Set<string>();
  for (const seaKey of seaSet) {
    if (!reachable.has(seaKey)) unreachable.add(seaKey);
  }
  return unreachable;
}
const getUnreachableSeaKeys = __profiled('getUnreachableSeaKeys', getUnreachableSeaKeysImpl);

function validateSeaConnectivityThroughOpenTiles(landHexes: AxialHex[], seaKeys: Iterable<string>, rivers: River[] = []): GlobalSeaValidationResult {
  const seaSet = new Set(seaKeys);
  if (seaSet.size <= 1) return { valid: true };
  if (getUnreachableSeaKeys(landHexes, seaSet, rivers).size > 0) {
    return { valid: false, reason: 'sea_not_connected_through_open_tiles' };
  }
  return { valid: true };
}

type CoastalSeaValidationResult = { valid: true } | { valid: false; reason: string };

function validateCoastalSeaArea(
  regionHexes: AxialHex[],
  seaHexKeys: string[],
  rivers: River[]
): CoastalSeaValidationResult {
  const seaKeys = new Set(seaHexKeys);
  if (seaKeys.size === 0) return { valid: false, reason: 'no_sea_hexes' };

  const regionKeys = new Set(regionHexes.map(hexKey));
  const seaHexTouchesRegion = (key: string) =>
    getHexNeighbors(parseHexKey(key)).some((neighbor) => regionKeys.has(hexKey(neighbor)));
  const touchesRegion = Array.from(seaKeys).some(seaHexTouchesRegion);
  if (!touchesRegion) return { valid: false, reason: 'sea_area_does_not_touch_region' };

  // Связность моря с открытым океаном здесь больше не проверяем: после
  // финальной геометрии региона новое море будет отфильтровано только по
  // связности с морским гексом устья реки. Если устье уже упирается в
  // существующее море, этот существующий гекс устья становится валидной
  // затравкой связного компонента.

  const riverHeightViolation = getRiverSeaHeightViolation(rivers, seaKeys);
  if (riverHeightViolation) return { valid: false, reason: `sea_height_${riverHeightViolation.reason}` };

  const riverConflict = getCoastalSeaRiverConflict(rivers, seaKeys, regionHexes);
  if (riverConflict) return { valid: false, reason: 'sea_touches_river_not_at_mouth' };

  return { valid: true };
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

// Гексы-море для прибрежного региона: пустые гексы на отвёрнутой от центра
// ("береговой") стороне региона. Никогда не ставятся на гексы какого-либо
// региона и на гексы с уже заданным terrain (озёра/существующее море).
type RiverLakeReentryViolation = {
  riverId: number;
  lakeId: number;
  vertexKey: string;
};

// Compare each river/lake interaction, not the first violation on the whole map.
// Unchanged legacy reentries may remain; new contacts, changed lake shapes and
// changed paths between contacts must be validated even on the same old river.
function getNewRiverLakeReentryViolation(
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

function buildLakeIdByVertexKey(lakes: Lake[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const lake of lakes) {
    for (const vertex of getRegionExteriorVertices(lake.hexes)) map.set(vertex.key, lake.lakeId);
  }
  return map;
}

// Море прибрежного региона по модели дяди:
//   1. Берём гексы-кандидаты вокруг региона.
//   2. Убираем «красные кресты» — кандидатов, касающихся «объектов»: вершин рек
//      (через filterSeaCandidatesByRiverInteraction; устье — исключение, там море
//      и должно соприкасаться с рекой) и концов дорог (filterSeaCandidatesByRoadEndpoints).
//      Оставшиеся кандидаты образуют граф, в котором реки и концы дорог — стены.
//   3. «Гарантированное море» (двойная галочка) — кандидаты, смежные с уже существующим
//      открытым океаном, плюс устья рек, впадающих в этот регион.
//   4. Заполняем море от гарантированного наружу по графу кандидатов, пока не упрёмся
//      в стены (реки/дороги) — это «зелёные галочки». Кандидаты, отрезанные стенами от
//      гарантированного моря, остаются сушей — это «красные минусы».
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

// Выбор освоенности (BR-007): прибрежный регион освоен с вероятностью 40%,
// материковый — 20%.
function chooseCoastalAwareLandType(isCoastal: boolean, rng: RandomStreams = fallbackRandomStreams): BiomeLandType {
  const settledChance = isCoastal ? 0.4 : 0.2;
  return rng.geography() < settledChance ? 'settled' : 'wild';
}

type RiverGenerationResult =
  | { success: true; rivers: River[] }
  | { success: false; rivers: River[]; reason: string };

function getMinimumMountainRiverCountForRegion(region: Region): number {
  if (region.heightLevel !== 3) return 0;
  if (region.sizeCategory === 'locality' || region.sizeCategory === 'small_region') return 1;
  if (region.sizeCategory === 'region' || region.sizeCategory === 'large_region') return 2;
  return 3;
}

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
      generationLog.warning('Could not add minimum mountain river', {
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
const ensureMinimumMountainRiversForRegion = __profiled('    ↳↳ ensureMinimumMountainRiversForRegion', ensureMinimumMountainRiversForRegionImpl);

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
  return findRiverEndpointsTouchingRegion(region, rivers, riverGraph)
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

function getOutgoingInteriorConnectorFullness(river: River, outgoingVertexKey: string): RiverFullness {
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
  return findRiverEndpointsTouchingRegion(region, rivers, riverGraph)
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

function connectRemainingIncomingRiversForRegionImpl(
  region: Region,
  terrainMap: Map<string, HexTerrainData>,
  riverGraph: RiverGraph,
  rivers: River[],
  candidateVertices: RiverVertex[]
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
      generationLog.warning('Could not connect remaining incoming river', {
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
      validateRiverDirection(river);
      validateRiverContinuity(river);
    }
    validateNoDuplicateRiverEdges(nextRivers);

    generationLog.detail('Connected remaining incoming river', {
      regionId: region.id,
      incomingRiverId: currentConnection.river.id,
      fullness: currentConnection.fullness,
      mode: selectedMode,
      pathLength: selectedPath.length,
    });
  }

  return nextRivers;
}
const connectRemainingIncomingRiversForRegion = __profiled('    ↳↳ connectRemainingIncomingRiversForRegion', connectRemainingIncomingRiversForRegionImpl);

function connectRemainingOutgoingRiversForRegionImpl(
  region: Region,
  regions: Region[],
  terrainMap: Map<string, HexTerrainData>,
  riverGraph: RiverGraph,
  rivers: River[],
  candidateHexes: AxialHex[],
  candidateVertices: RiverVertex[],
  neighborRegionVertices: RiverVertex[]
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
      generationLog.warning('Could not connect remaining outgoing river', {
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
      generationLog.warning('Remaining outgoing river connector failed edge validation', {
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
      validateRiverDirection(river);
      validateRiverContinuity(river);
    }
    validateNoDuplicateRiverEdges(nextRivers);

    generationLog.detail('Connected remaining outgoing river', {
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
const connectRemainingOutgoingRiversForRegion = __profiled('    ↳↳ connectRemainingOutgoingRiversForRegion', connectRemainingOutgoingRiversForRegionImpl);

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
    candidateEndpointVertices
  );
  const riversWithRemainingOutgoingConnected = connectRemainingOutgoingRiversForRegion(
    region,
    regions,
    terrainMap,
    riverGraph,
    riversWithRemainingIncomingConnected,
    candidateHexes,
    candidateVertices,
    neighborRegionVertices
  );

  ensureCentralAdjacentLakeWhenNoRiverTouchesCenter(
    region,
    terrainMap,
    riverGraph,
    riversWithRemainingOutgoingConnected
  );

  return { success: true, rivers: riversWithRemainingOutgoingConnected };
}
const finalizeRiverGenerationForRegion = __profiled('  ↳ finalizeRiverGenerationForRegion', finalizeRiverGenerationForRegionImpl);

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
    const existingRiverEndpointVerticesInRegion = getExistingRiverEndpointVerticesInRegion(region, existingRivers, riverGraph);
    const usedRiverEdges = buildUsedRiverEdges(existingRivers);
    const existingRiverVertexKeys = new Set(existingRivers.flatMap((river) => river.vertexPath.map((vertex) => vertex.key)));
    const touchingEndpoints = findRiverEndpointsTouchingRegion(region, existingRivers, riverGraph);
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
        generationLog.warning('Could not connect tract source to outgoing river', {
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
        generationLog.warning('Mountain incoming fallback failed: no boundary path', {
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
        generationLog.warning('Mountain incoming fallback failed: boundary path validation failed', {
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

      generationLog.detail('Mountain incoming fallback: incoming river extended to boundary; outgoing rivers will be connected separately', {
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
        generationLog.warning('Could not connect coastal candidate source to outgoing river', {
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
          generationLog.warning('Could not extend fullness-2/3 outgoing mountain river from candidate boundary through center', {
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

      generationLog.detail('Mountain region with outgoing rivers', {
        regionId: region.id,
        incomingRiverIds: incomingEndpoints.map((endpoint) => endpoint.riverId),
        outgoingRiverIds: sortedOutgoingEndpoints.map((endpoint) => endpoint.riverId),
        mainOutgoingRiverId: mainOutgoingEndpoint.riverId,
      });
      generationLog.detail('Connecting main mountain outgoing river', {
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
        const merged = mergeRiversWithConnector(nextRivers, mainIncomingEndpoint.riverId, mainOutgoingEndpoint.riverId, connectorPath, undefined, region.id, connectorSplit);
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
          region.heightLevel === 3 ? undefined : region.riverSlope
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
          generationLog.warning('Could not eagerly connect secondary mountain outgoing river; deferring to final outgoing connector pass', {
            regionId: region.id,
            outgoingRiverId: outgoingEndpoint.riverId,
          });
          continue;
        }
        const pathEdgeKeys = getRiverPathEdgeKeys(selectedPath, riverGraph);
        if (!pathEdgeKeys) {
          generationLog.warning('Secondary mountain outgoing river has invalid edge keys; deferring to final outgoing connector pass', {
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
        generationLog.detail('Connecting secondary mountain outgoing river', {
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

      generationLog.detail('Multiple incoming rivers: building main river and tributaries', {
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

      generationLog.detail('Tributary target vertices for main river', {
        regionId: region.id,
        mainRiverId: mainIncomingEndpoint.riverId,
        mainBuiltPathLength: mainBuiltPath.length,
        tributaryTargetVerticesCount: tributaryTargetVertices.length,
        excludedStartVertex: mainBuiltPath[0]?.key,
        excludedEndVertex: mainBuiltPath[mainBuiltPath.length - 1]?.key,
      });

      if (tributaryTargetVertices.length === 0) {
        generationLog.warning('Main river has no internal vertices for tributary connection', {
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
          generationLog.warning('Could not connect tributary to main river', {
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
      const candidatePairs = touchingEndpoints.flatMap((left) => touchingEndpoints
        .filter((right) => right.riverId !== left.riverId)
        .map((right) => ({ left, right })))
        .filter(({ left, right }) => left.endpointType === 'end' && right.endpointType === 'start');

      if (candidatePairs.length > 0) {
        const validConnectors = candidatePairs
          .filter((pair) => !wouldCreateRiverDrainageCycle(existingRivers, pair.left.riverId, pair.right.riverId))
          .filter((pair) => canConnectIncomingToOutgoingByRegionHeight(region, regions, pair.left, pair.right))
          .map((pair) => {
            const connectorPath = findBestConnectorPathBetweenRiverEndpoints(
              pair.left.vertex,
              pair.right.vertex,
              purpleVertices,
              riverGraph,
              usedRiverEdges,
              existingRiverVertexKeys
            );
            if (!connectorPath) return null;
            const connectorEdgeKeys = getRiverPathEdgeKeys(connectorPath, riverGraph);
            if (!connectorEdgeKeys) return null;
            const connectorSplit = buildConnectorSplitForFullnessDrop(
              existingRivers,
              pair.left.riverId,
              pair.left.vertex,
              pair.right.riverId,
              pair.right.vertex,
              connectorPath, rng
            );
            if (connectorSplit === null) return null;
            return { pair, connectorPath, connectorSplit };
          })
          .filter((candidate): candidate is { pair: { left: RiverEndpointTouch; right: RiverEndpointTouch }; connectorPath: RiverVertex[]; connectorSplit: RiverConnectorSplit } => candidate !== null)
          .sort((a, b) => a.connectorPath.length - b.connectorPath.length);

        const bestConnector = validConnectors[0];
        if (bestConnector) {
          const merged = mergeRiversWithConnector(
            existingRivers,
            bestConnector.pair.left.riverId,
            bestConnector.pair.right.riverId,
            bestConnector.connectorPath,
            undefined,
            region.id,
            bestConnector.connectorSplit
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
              existingRiverVertexKeys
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
          generationLog.warning('Could not connect river pair: no free connector path', {
            regionId: region.id,
            candidatePairs,
          });
        }
      } else {
        generationLog.warning('Cannot merge rivers automatically: no valid end->start pair', { regionId: region.id, touchingEndpoints });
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
        generationLog.warning('Could not extend river in region: no valid free path', {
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
        generationLog.warning('Could not extend river in region: no valid free path', {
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

    if (region.heightLevel === 3) {
      const interiorStartVertices = getMountainInteriorSourceVertices(region, regions, candidateHexes ?? [], riverGraph, candidateVertices, neighborRegionVertices)
        .filter((vertex) => !existingRiverVertexKeys.has(vertex.key));
      const centerVertexKeys = new Set(getHexCornerPoints(region.centerHex).map((vertex) => vertex.key));
      const preferredStartVertices = interiorStartVertices.filter((vertex) => !centerVertexKeys.has(vertex.key));

      const findBestMountainSourcePath = (startVertices: RiverVertex[]) => {
        let bestPath: RiverVertex[] | null = null;
        let bestControlPoints: RiverControlPoints | null = null;
        const coastalEndpointKeys = new Set(coastalEndpointVertices.map((vertex) => vertex.key));
        const endVertices = coastalEndpointKeys.size > 0
          ? redVertices.filter((vertex) => coastalEndpointKeys.has(vertex.key))
          : redVertices;
        for (const startVertex of startVertices) {
          for (const endVertex of endVertices) {
            if (startVertex.key === endVertex.key) continue;
            const controlPoints: RiverControlPoints = { startVertex, endVertex, startMode: 'mountain source', endMode: 'red vertex' };
            const path = buildRiverPathViaControlPoints(controlPoints, riverGraph, usedRiverEdges);
            if (!validateRiverPathViaControlPoints(
              path,
              controlPoints,
              riverGraph,
              redVertices,
              existingRiverEndpointVerticesInRegion,
              usedRiverEdges,
              existingRiverVertexKeys
            )) continue;
            if (requireRiverThroughOriginalCenter && !riverPathTouchesCenterHexVertex(path, region.centerHex)) continue;
            if (!bestPath || path.length < bestPath.length) {
              bestPath = path;
              bestControlPoints = controlPoints;
            }
          }
        }
        return { bestPath, bestControlPoints };
      };

      let { bestPath, bestControlPoints } = findBestMountainSourcePath(preferredStartVertices);
      let usedFallback = false;
      if (!bestPath || !bestControlPoints) {
        usedFallback = true;
        ({ bestPath, bestControlPoints } = findBestMountainSourcePath(interiorStartVertices));
      }

      generationLog.detail('mountain-source-branch:', {
        regionId: region.id,
        interiorStartVerticesLength: interiorStartVertices.length,
        preferredStartVerticesLength: preferredStartVertices.length,
        usedFallback,
        selectedStartVertexKey: bestControlPoints?.startVertex.key ?? null,
        selectedStartIsCenterHexVertex: bestControlPoints ? centerVertexKeys.has(bestControlPoints.startVertex.key) : null
      });

      if (!bestPath || !bestControlPoints) {
        return { success: false, rivers: existingRivers, reason: 'mountain_source_river_path_not_found' };
      }

      const newRiverId = Math.max(0,...existingRivers.map(r=>r.id)) + 1;
      const river: River = {
        id: newRiverId,
        regionId: region.id,
        vertexPath: bestPath,
        sectors: createInitialRiverSectors(newRiverId, bestPath, chooseRiverFullnessFromAdjacentSectors(bestPath, existingRivers, getNewRiverFullnessForHeight(region.heightLevel)), {}, region.id),
        controlPoints: bestControlPoints
      };
      const nextRivers = [...existingRivers, river];
      for (const nextRiver of nextRivers) {
        validateRiverDirection(nextRiver);
        validateRiverContinuity(nextRiver);
      }
      validateNoDuplicateRiverEdges(nextRivers);
      return finalizeRiverGenerationForRegion(region, regions, terrainMap, riverGraph, nextRivers, candidateHexes ?? [], candidateVertices, neighborRegionVertices, candidateEndpointVertices, rng);
    }

    const RANDOM_PAIR_ATTEMPTS = 50;
    for (let attempt = 0; attempt < RANDOM_PAIR_ATTEMPTS; attempt += 1) {
      const controlPoints = chooseRandomRiverControlPoints(
        redVertices,
        purpleVertices,
        existingRiverEndpointVerticesInRegion,
        region.riverSlope, rng
      );
      if (!controlPoints) continue;
      const path = buildRiverPathViaControlPoints(controlPoints, riverGraph, usedRiverEdges);
      if (!validateRiverPathViaControlPoints(path, controlPoints, riverGraph, redVertices, existingRiverEndpointVerticesInRegion, usedRiverEdges)) continue;
      const connection = controlPoints.startMode === 'existing river endpoint'
        ? findRiverConnectionByStartVertex(existingRivers, controlPoints.startVertex)
        : null;

      let nextRivers: River[];
      if (connection) {
        nextRivers = existingRivers.map((river) => {
          if (river.id !== connection.riverId) return river;
          const extensionPath = connection.type === 'start' ? reverseRiverPath(path) : path;
          const mergedPath = connection.type === 'start'
            ? [...extensionPath.slice(0, -1), ...river.vertexPath]
            : [...river.vertexPath, ...extensionPath.slice(1)];
          return { ...river, vertexPath: mergedPath, sectors: connection.type === 'start'
            ? prependRiverPathSector(river, extensionPath, chooseRiverFullnessFromAdjacentSectors(extensionPath, existingRivers, getNewRiverFullnessForHeight(region.heightLevel)), region.id)
            : appendRiverPathSector(river, extensionPath, getRiverDownstreamFullness(river), region.id) };
        });
      } else {
        const newRiverId = Math.max(0,...existingRivers.map(r=>r.id)) + 1;
        const river: River = {
          id: newRiverId,
          regionId: region.id,
          vertexPath: path,
          sectors: createInitialRiverSectors(newRiverId, path, chooseRiverFullnessFromAdjacentSectors(path, existingRivers, getNewRiverFullnessForHeight(region.heightLevel)), {}, region.id),
          controlPoints
        };
        nextRivers = [...existingRivers, river];
      }

      for (const river of nextRivers) validateRiverDirection(river);
      validateNoDuplicateRiverEdges(nextRivers);
      return finalizeRiverGenerationForRegion(region, regions, terrainMap, riverGraph, nextRivers, candidateHexes ?? [], candidateVertices, neighborRegionVertices, candidateEndpointVertices, rng);
    }
  } catch (error) {
    // Constraint rejections return normally; an exception is a programming error.
    throw error;
  }

  return { success: false, rivers: existingRivers, reason: 'no_valid_random_path' };
}
const generateRiverForRegion = __profiled('generateRiverForRegion', generateRiverForRegionImpl);

function renderRiverSegments(river: River, offsetX: number, offsetY: number, lakeEdgeKeys: Set<string>) {
  const hexWidth = getHexWidth(HEX_SIZE);
  const fullnessByEdge = getRiverSectorFullnessByEdge(river);
  const fallbackFullness = getRiverFallbackFullness(river);
  const segments: Array<{ key: string; riverId:number; edgeKey:string; x1: number; y1: number; x2: number; y2: number; width: number; fullness: RiverFullness }> = [];
  for (let i = 1; i < river.vertexPath.length; i += 1) {
    const start = river.vertexPath[i - 1];
    const end = river.vertexPath[i];
    const segmentEdgeKey = edgeKey(start, end);
    if (isLakeEdge(segmentEdgeKey, lakeEdgeKeys)) continue;
    const fullness=fullnessByEdge.get(segmentEdgeKey) ?? fallbackFullness;
    segments.push({
      key: `river-segment-${river.id}-${i}`,
      riverId: river.id, edgeKey: segmentEdgeKey,
      x1: start.x + offsetX,
      y1: start.y + offsetY,
      x2: end.x + offsetX,
      y2: end.y + offsetY,
      width: getRiverWidth(hexWidth, fullness),
      fullness
    });
  }
  return segments;
}

function renderRiverDirectionArrows(river: River, offsetX: number, offsetY: number, lakeEdgeKeys: Set<string>) {
  const fullnessByEdge = getRiverSectorFullnessByEdge(river);
  const fallbackFullness = getRiverFallbackFullness(river);
  const arrows: Array<{ key: string; edgeKey: string; x1: number; y1: number; x2: number; y2: number; fullness: RiverFullness }> = [];
  for (let i = 1; i < river.vertexPath.length; i += 1) {
    const start = river.vertexPath[i - 1];
    const end = river.vertexPath[i];
    const segmentEdgeKey = edgeKey(start, end);
    if (isLakeEdge(segmentEdgeKey, lakeEdgeKeys)) continue;
    const fullness = fullnessByEdge.get(segmentEdgeKey) ?? fallbackFullness;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    if (length < 0.001) continue;

    const ux = dx / length;
    const uy = dy / length;
    const arrowLength = Math.min(10 * getRiverArrowScale(fullness), length * 0.6);
    const halfArrow = arrowLength / 2;
    const mx = (start.x + end.x) / 2;
    const my = (start.y + end.y) / 2;
    arrows.push({
      key: `river-arrow-${river.id}-${i}`,
      edgeKey: segmentEdgeKey,
      x1: mx - ux * halfArrow + offsetX,
      y1: my - uy * halfArrow + offsetY,
      x2: mx + ux * halfArrow + offsetX,
      y2: my + uy * halfArrow + offsetY,
      fullness
    });
  }
  return arrows;
}

function renderRiverRapidMarks(
  river: River,
  offsetX: number,
  offsetY: number,
  lakeEdgeKeys: Set<string>,
  rapidEdgeKeys: Set<string>
) {
  const fullnessByEdge = getRiverSectorFullnessByEdge(river);
  const fallbackFullness = getRiverFallbackFullness(river);
  const marks: Array<{ key: string; x1: number; y1: number; x2: number; y2: number; fullness: RiverFullness; edgeKey:string }> = [];
  for (let i = 1; i < river.vertexPath.length; i += 1) {
    const start = river.vertexPath[i - 1];
    const end = river.vertexPath[i];
    const segmentEdgeKey = edgeKey(start, end);
    if (isLakeEdge(segmentEdgeKey, lakeEdgeKeys) || !rapidEdgeKeys.has(segmentEdgeKey)) continue;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    if (length < 0.001) continue;
    const fullness = fullnessByEdge.get(segmentEdgeKey) ?? fallbackFullness;
    const nx = -dy / length;
    const ny = dx / length;
    const halfMarkLength = Math.max(2.5, getRiverWidth(getHexWidth(HEX_SIZE), fullness) * 0.7);
    for (const position of [0.38, 0.5, 0.62]) {
      const x = start.x + dx * position + offsetX;
      const y = start.y + dy * position + offsetY;
      marks.push({
        key: `river-rapid-${river.id}-${i}-${position}`,
        edgeKey: segmentEdgeKey,
        x1: x - nx * halfMarkLength,
        y1: y - ny * halfMarkLength,
        x2: x + nx * halfMarkLength,
        y2: y + ny * halfMarkLength,
        fullness
      });
    }
  }
  return marks;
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

function restoreRiversStartingFromSea(previousRivers: River[], nextRivers: River[], seaVertexKeys: Set<string>): River[] {
  const previousById = new Map(previousRivers.map((river) => [river.id, river]));
  const restored: River[] = [];
  const usedRiverIds = new Set<number>();

  for (const river of nextRivers) {
    const startVertex = river.vertexPath[0];
    let nextRiver: River | null = river;
    if (startVertex && seaVertexKeys.has(startVertex.key)) {
      const previousRiver = previousById.get(river.id);
      generationLog.warning(previousRiver ? 'Restoring previous river because generated river starts from sea' : 'Removing generated river because it starts from sea', {
        riverId: river.id,
        startVertexKey: startVertex.key
      });
      nextRiver = previousRiver ?? null;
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
const EDITABLE_POI_KIND_ORDER: PoiKind[] = ['capital', 'city', 'town', 'village', ...SECONDARY_POI_KIND_ORDER];

function getPoiKindForHex(region: Region | undefined, hex: AxialHex): PoiKind | undefined {
  return region?.pointOfInterestKinds?.[hexKey(hex)];
}

function getPoiLabelForHex(region: Region, hex: AxialHex, language: Language): string {
  const kind = getPoiKindForHex(region, hex);
  return kind ? POI_DETAILS[kind].label[language] : UI_TEXT[language].poi;
}

function getWaterPoiEmoji(kind: WaterPoiKind): string {
  return WATER_POI_DETAILS[kind].emoji;
}

function getWaterPoiLabel(kind: WaterPoiKind, language: Language): string {
  return WATER_POI_DETAILS[kind].label[language];
}
type RenderedRoadSegment = { key: string; roadId: number; segmentKey: string; x1: number; y1: number; x2: number; y2: number; kind: RoadKind };
type RenderedRiverCrossing = RiverCrossing & { x: number; y: number; ux: number; uy: number; nx: number; ny: number };
const TRAIL_DASH_LENGTH = 4.04145;

function renderRoadSegments(roads: Road[], offsetX: number, offsetY: number): RenderedRoadSegment[] {
  const result: RenderedRoadSegment[] = [];
  for (const road of roads) {
    for (let i = 0; i < road.segments.length; i += 1) {
      const s = road.segments[i];
      const p1 = toPixel(s.from.q, s.from.r);
      const p2 = toPixel(s.to.q, s.to.r);
      result.push({ key: `road-${road.id}-${i}`, roadId: road.id, segmentKey: normalizeRoadSegmentKey(s.from, s.to), x1: p1.x + offsetX, y1: p1.y + offsetY, x2: p2.x + offsetX, y2: p2.y + offsetY, kind: s.kind });
    }
  }
  return result;
}

function renderRiverCrossings(roadSegments: RenderedRoadSegment[], crossings: RiverCrossing[]): RenderedRiverCrossing[] {
  const segmentsByKey = new Map(roadSegments.map((segment) => [`${segment.roadId}:${segment.segmentKey}`, segment]));
  return crossings.flatMap((crossing) => {
    const segment = segmentsByKey.get(`${crossing.roadId}:${crossing.roadSegmentKey}`);
    if (!segment) return [];
    const dx = segment.x2 - segment.x1;
    const dy = segment.y2 - segment.y1;
    const length = Math.hypot(dx, dy);
    if (length < 0.001) return [];
    const ux = dx / length;
    const uy = dy / length;
    return [{ ...crossing, x: (segment.x1 + segment.x2) / 2, y: (segment.y1 + segment.y2) / 2, ux, uy, nx: -uy, ny: ux }];
  });
}

function getLakeVertices(allHexes: AxialHex[], hexTerrainByKey: Map<string, HexTerrainData>): LakeVertex[] {
  const uniqueVertices = new Map<string, LakeVertex>();
  for (const hex of allHexes) {
    const terrain = hexTerrainByKey.get(hexKey(hex));
    if (terrain?.terrainOverride !== 'lake') continue;
    for (const vertex of getHexCornerPoints(hex)) {
      uniqueVertices.set(vertex.key, vertex);
    }
  }
  return Array.from(uniqueVertices.values());
}

function getLakeEdgeKeys(allHexes: AxialHex[], hexTerrainByKey: Map<string, HexTerrainData>): Set<string> {
  const edgeKeys = new Set<string>();
  for (const hex of allHexes) {
    const terrain = hexTerrainByKey.get(hexKey(hex));
    if (terrain?.terrainOverride !== 'lake') continue;
    for (const edge of getHexEdgesAsVertexPairs(hex)) {
      edgeKeys.add(edge.edgeKey);
    }
  }
  return edgeKeys;
}

function isLakeEdge(edge: string, lakeEdgeKeys: Set<string>): boolean {
  return lakeEdgeKeys.has(edge);
}

// Рёбра морских гексов: сегменты рек, лежащие на них, не отрисовываются —
// река визуально заканчивается у берега и не «течёт по морю» (как с озёрами).
function getSeaEdgeKeys(hexTerrainByKey: Map<string, HexTerrainData>): Set<string> {
  const edgeKeys = new Set<string>();
  for (const [key, terrain] of hexTerrainByKey) {
    if (terrain.terrainOverride !== 'sea') continue;
    for (const edge of getHexEdgesAsVertexPairs(parseHexKey(key))) {
      edgeKeys.add(edge.edgeKey);
    }
  }
  return edgeKeys;
}

// Все вершины (углы) суши — вершины, принадлежащие хотя бы одному гексу региона.
function getLandVertexKeys(allRegionHexes: AxialHex[]): Set<string> {
  const keys = new Set<string>();
  for (const hex of allRegionHexes) {
    for (const corner of getHexCornerPoints(hex)) keys.add(corner.key);
  }
  return keys;
}

// BR-009: рукава дельты. Для рек, впадающих в море, при полноводности 4 строится
// 1 рукав, при 5 — 2 рукава. Рукав ответвляется за 1 (и 2) ребра до устья и идёт
// к соседней береговой вершине по суше (короткий распределитель). Полноводность
// рукава случайна (1–3 для f4, 1–4 для f5). Всё дополнительно — основные реки не
// меняются; вызывается в try/catch, поэтому сбой просто не добавит рукав.
function buildDeltaArmsForRivers(
  rivers: River[],
  regionId: number,
  riverGraph: RiverGraph,
  seaVertexKeys: Set<string>,
  seaEdgeKeys: Set<string>,
  startRiverId: number, rng: RandomStreams = fallbackRandomStreams
): River[] {
  const arms: River[] = [];
  const usedVertexKeys = new Set(rivers.flatMap((r) => r.vertexPath.map((v) => v.key)));
  let nextId = startRiverId;
  for (const river of rivers) {
    if (river.regionId !== regionId) continue;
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
      const node = riverGraph.nodes.get(branch.key);
      if (!node) continue;
      let target: RiverVertex | null = null;
      for (const incidentEdgeKey of node.incidentEdgeKeys) {
        const [k1, k2] = incidentEdgeKey.split('|');
        const otherKey = k1 === branch.key ? k2 : k1;
        if (otherKey === mouth.key || usedVertexKeys.has(otherKey)) continue;
        if (!seaVertexKeys.has(otherKey)) continue;          // конец рукава — у берега
        const otherNode = riverGraph.nodes.get(otherKey);
        if (!otherNode) continue;
        const candidate = { key: otherKey, x: otherNode.x, y: otherNode.y };
        if (seaEdgeKeys.has(edgeKey(branch, candidate))) continue; // ребро не по морю (иначе скрыто)
        target = candidate;
        break;
      }
      if (!target) continue;
      const armPath = [branch, target];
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
          sectorIndex: 0,
          vertexPath: armPath,
          edgeKeys: [edgeKey(branch, target)],
          startVertexKey: branch.key,
          endVertexKey: target.key,
          startReason: 'split',
          endReason: 'river_end',
          fullness: armFullness
        }]
      });
      usedVertexKeys.add(target.key);
    }
  }
  return arms;
}
// а также не даёт реке соединять море с морем: если ОБА конца — устья у моря,
// один конец уводится вглубь суши, оставляя единственное устье.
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

function getRiverStartingFromSea(rivers: River[], seaVertexKeys: Set<string>, seaEdgeKeys: Set<string> = new Set()): River | null {
  return rivers.find((river) => {
    const path = river.vertexPath ?? [];
    const start = path[0];
    if (start && seaVertexKeys.has(start.key)) return true;
    if (path.length >= 2 && seaEdgeKeys.has(edgeKey(path[0], path[1]))) return true;
    return false;
  }) ?? null;
}

function getRiverMouthVertexKeys(rivers: River[]): Set<string> {
  const mouthKeys = new Set<string>();
  for (const river of rivers) {
    const mouth = river.vertexPath?.[river.vertexPath.length - 1];
    if (mouth) mouthKeys.add(mouth.key);
  }
  return mouthKeys;
}

function getRiverTouchingSeaAwayFromMouth(
  rivers: River[],
  seaKeys: Iterable<string>,
  allowedMouthVertexKeys: Set<string>
): River | null {
  const seaKeyList = Array.from(seaKeys);
  const seaVertexKeys = getSeaVertexKeysFromSeaKeys(seaKeyList);
  const seaEdgeKeys = getSeaEdgeKeysFromSeaKeys(seaKeyList);
  if (seaVertexKeys.size === 0 && seaEdgeKeys.size === 0) return null;

  return rivers.find((river) => {
    const path = river.vertexPath ?? [];
    if (path.length < 2) return false;
    const mouthIndex = path.length - 1;
    const touchesInvalidVertex = path.some((vertex, index) => {
      if (!seaVertexKeys.has(vertex.key)) return false;
      return !(index === mouthIndex && allowedMouthVertexKeys.has(vertex.key));
    });
    if (touchesInvalidVertex) return true;

    for (let index = 1; index < path.length; index += 1) {
      const currentEdgeKey = edgeKey(path[index - 1], path[index]);
      if (!seaEdgeKeys.has(currentEdgeKey)) continue;
      const isLastEdgeToAllowedMouth = index === mouthIndex && allowedMouthVertexKeys.has(path[index].key);
      if (!isLastEdgeToAllowedMouth) return true;
    }
    return false;
  }) ?? null;
}

function getRiverTouchingSeaThroughRegionHexAwayFromMouth(
  rivers: River[],
  seaKeys: Iterable<string>,
  regionHexes: AxialHex[]
): River | null {
  const regionHexByKey = new Map(regionHexes.map((hex) => [hexKey(hex), hex]));
  for (const seaKey of seaKeys) {
    const seaHex = parseHexKey(seaKey);
    for (const neighbor of getHexNeighbors(seaHex)) {
      const regionHex = regionHexByKey.get(hexKey(neighbor));
      if (!regionHex) continue;
      for (const river of getRiversForHex(regionHex, rivers)) {
        const mouth = river.vertexPath?.[river.vertexPath.length - 1];
        if (!mouth || !seaHexTouchesRiverMouth(seaHex, mouth)) return river;
      }
    }
  }
  return null;
}

function getCoastalSeaRiverConflict(
  rivers: River[],
  seaKeys: Iterable<string>,
  _regionHexes: AxialHex[]
): River | null {
  const seaKeyList = Array.from(seaKeys);
  const seaVertexKeys = getSeaVertexKeysFromSeaKeys(seaKeyList);
  const seaEdgeKeys = getSeaEdgeKeysFromSeaKeys(seaKeyList);

  // This validation is intentionally narrow: it only rejects rivers that would
  // start from the sea. Broader "sea touches a river away from its mouth"
  // checks duplicated getRiverSeaHeightViolation and were stricter than the
  // coastline generator itself, causing valid coast candidates to be discarded
  // after river-mouth extension or delta generation.
  return getRiverStartingFromSea(rivers, seaVertexKeys, seaEdgeKeys);
}

// Инвертированный индекс для морских проверок рек (#4). Строится ОДИН РАЗ по набору рек,
// затем проверка кандидата — O(1) по его ~6 углам/рёбрам вместо скана всех рек на каждого.
//   sourceVertexKeys  — вершины-истоки рек (path[0]): кандидат с таким углом морем быть не может.
//   blockingEdgeKeys  — все рёбра рек, КРОМЕ последнего ребра к разрешённому устью:
//                       кандидат, чьё ребро совпало с таким, морем быть не может.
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

// Заблокирован ли кандидат ребром реки вне устья (без проверки истоков).
function hexBlockedByRiverEdgeIndex(hex: AxialHex, index: RiverSeaBlockIndex): boolean {
  if (index.blockingEdgeKeys.size === 0) return false;
  return getHexEdgesAsVertexPairs(hex).some((edge) => index.blockingEdgeKeys.has(edge.edgeKey));
}

// Заблокирован ли кандидат ребром реки вне устья ИЛИ вершиной-истоком.
function hexBlockedByRiverEdgeOrSourceIndex(hex: AxialHex, index: RiverSeaBlockIndex): boolean {
  if (index.sourceVertexKeys.size > 0
    && getHexCornerPoints(hex).some((vertex) => index.sourceVertexKeys.has(vertex.key))) {
    return true;
  }
  return hexBlockedByRiverEdgeIndex(hex, index);
}

// Обёртка со старой сигнатурой: строит индекс на месте. В циклах по кандидатам стройте индекс
// один раз через buildRiverSeaBlockIndex и зовите hexBlockedByRiverEdgeOrSourceIndex напрямую.
function candidateHexHasRiverEdgeOrSourceAwayFromMouth(
  hex: AxialHex,
  rivers: River[],
  allowedMouthVertexKeys: Set<string>
): boolean {
  return hexBlockedByRiverEdgeOrSourceIndex(hex, buildRiverSeaBlockIndex(rivers, allowedMouthVertexKeys));
}

function canPlaceSeaHexNearRiversImpl(
  hex: AxialHex,
  rivers: River[],
  allowedMouthVertexKeys: Set<string>,
  _regionHexes: AxialHex[] = [],
  index?: RiverSeaBlockIndex
): boolean {
  const idx = index ?? buildRiverSeaBlockIndex(rivers, allowedMouthVertexKeys);
  return !hexBlockedByRiverEdgeOrSourceIndex(hex, idx);
}
const canPlaceSeaHexNearRivers = __profiled('canPlaceSeaHexNearRivers', canPlaceSeaHexNearRiversImpl);

function filterSeaCandidatesByRiverInteraction(
  candidates: Map<string, AxialHex>,
  rivers: River[],
  allowedMouthVertexKeys: Set<string>,
  regionHexes: AxialHex[] = []
): Map<string, AxialHex> {
  const filtered = new Map<string, AxialHex>();
  const riverSeaBlockIndex = buildRiverSeaBlockIndex(rivers, allowedMouthVertexKeys);
  for (const [key, hex] of candidates) {
    if (canPlaceSeaHexNearRivers(hex, rivers, allowedMouthVertexKeys, regionHexes, riverSeaBlockIndex)) filtered.set(key, hex);
  }
  return filtered;
}

// Дядина модель: концы дорог — это «объекты» разметки (наряду с вершинами рек).
// Концы троп намеренно не учитываются: море не должно упираться в trail-only выходы.
// Гекс-кандидат, КАСАЮЩИЙСЯ конца дороги (сам гекс — конец дороги или его сосед),
// получает «красный крест»: морем стать не может. Поэтому фронт заполнения моря об такие
// гексы упирается так же, как об реки, а отрезанные ими кандидаты остаются сушей
// («красные минусы» — не могут быть смежными с морем, потому что кресты мешают).
// Профилируется: вложенный roads.some() → ~O(дороги²·концы) (см. ?profile).
const getRoadEndpointHexKeys = __profiled('getRoadEndpointHexKeys (концы дорог, O(дороги²))', getRoadEndpointHexKeysImpl);

function filterSeaCandidatesByRoadEndpoints(
  candidates: Map<string, AxialHex>,
  roads: Road[]
): Map<string, AxialHex> {
  const roadEndpointKeys = getRoadEndpointHexKeys(roads);
  if (roadEndpointKeys.size === 0) return candidates;
  const filtered = new Map<string, AxialHex>();
  for (const [key, hex] of candidates) {
    if (!candidateTouchesRoadEndpoint(hex, roadEndpointKeys)) filtered.set(key, hex);
  }
  return filtered;
}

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

function candidateTouchesHexTouchingRiverStartVertex(hex: AxialHex, rivers: River[]): boolean {
  // Тонкая обёртка над версией с предпосчитанным множеством. Внутри цикла кандидатов
  // используйте candidateTouchesRiverStartVertexKeys, построив множество один раз, — иначе
  // riverStartVertexKeys пересобирается из всех рек на каждого кандидата.
  return candidateTouchesRiverStartVertexKeys(hex, buildRiverStartVertexKeys(rivers));
}

// Обёртка со старой сигнатурой: строит индекс на месте. В циклах по кандидатам стройте индекс
// один раз через buildRiverSeaBlockIndex и зовите hexBlockedByRiverEdgeIndex напрямую.
function candidateHexHasRiverEdgeAwayFromMouth(
  hex: AxialHex,
  rivers: River[],
  allowedMouthVertexKeys: Set<string>
): boolean {
  return hexBlockedByRiverEdgeIndex(hex, buildRiverSeaBlockIndex(rivers, allowedMouthVertexKeys));
}

// (Дядина модель, п.1) Единый сет «не-морских» гексов — кандидаты, которые НЕ МОГУТ стать
// морем, потому что касаются буферных гексов рядом с объектами, у которых моря быть не должно:
//   - рёбра рек (вне устья) — как и раньше, через candidateHexHasRiverEdgeAwayFromMouth;
//   - гексы, касающиеся начальной вершины реки (места, где река втекает в регион);
//   - концы дорог (но не троп);
//   - гексы около озёр.
// Дальше эти ключи просто выкидываются из кандидатов перед раскладкой моря.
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

// Юрий: при генерации ПОБЕРЕЖЬЯ режем низовой хвост реки по сегментам, чьё ребро делит
// ОТКРЫТЫЙ гекс (суша региона) и НЕ ОТКРЫТЫЙ (кандидатный/серый) гекс. Идём от устья
// (последняя вершина) назад и убираем такие сегменты ПОДРЯД — река просто укорачивается,
// не распадается. Сегмент = ребро между двумя смежными гексами; эти два гекса — те, что
// содержат ОБЕ вершины ребра как свои углы (пересечение множеств в hexesByCornerKey).
// Сегмент суша|море (устье) не режется, т.к. морская сторона не кандидат.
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

function trimRiverEndsToLand(river: River, landVertexKeys: Set<string>, seaVertexKeys: Set<string>): River | null {
  const path = river.vertexPath;
  let start = 0;
  let end = path.length - 1;
  while (start <= end && !landVertexKeys.has(path[start].key)) start += 1;
  while (end >= start && !landVertexKeys.has(path[end].key)) end -= 1;
  // Река не может вытекать из моря и впадать в море одновременно: если оба конца
  // примыкают к морю, отрезаем начало вглубь, пока оно не перестанет касаться моря.
  while (start < end && seaVertexKeys.has(path[start].key)) start += 1;
  while (start <= end && !landVertexKeys.has(path[start].key)) start += 1;
  if (start > end) return null;
  if (start === 0 && end === path.length - 1) return river;
  const trimmed = path.slice(start, end + 1);
  if (trimmed.length < 2) return null;
  if (seaVertexKeys.has(trimmed[0].key)) return null;
  return { ...river, vertexPath: trimmed };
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

function riverTouchesSea(river: River, seaVertexKeys: Set<string>, seaEdgeKeys: Set<string>): boolean {
  const path = river.vertexPath ?? [];
  if (path.length < 2) return false;
  if (path.some((vertex) => seaVertexKeys.has(vertex.key))) return true;
  for (let index = 1; index < path.length; index += 1) {
    if (seaEdgeKeys.has(edgeKey(path[index - 1], path[index]))) return true;
  }
  return false;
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

function drawLakeVerticesDebug(lakeVertices: LakeVertex[], offsetX: number, offsetY: number) {
  return lakeVertices.map((vertex) => ({
    key: `dbg-lake-vertex-${vertex.key}`,
    cx: vertex.x + offsetX,
    cy: vertex.y + offsetY
  }));
}
declare const __HEXCRAWL_VTT_PREVIEW_URL__: string | null;
// Some editor harnesses compile this module without the Vite preview definitions.
const vttPreview = typeof __HEXCRAWL_VTT_PREVIEW_URL__ === 'string'
  ? {url: __HEXCRAWL_VTT_PREVIEW_URL__}
  : null;

// The existing biome and river rules are wired here while their standalone
// counterparts are being extracted. The command and its state are DOM-free.
export function regionAttemptRules() {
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

export type RegionAttemptRules = ReturnType<typeof regionAttemptRules>;

export function App() {
  const [initialGeneration] = useState(() => createGenerationState(newWorldSeed()));
  const generationRef = useRef(cloneGenerationState(initialGeneration));
  // Synchronous revision invalidates callbacks from an older document, including
  // duplicate events in the same batch before React has rendered the commit.
  const documentRevision = useRef(0);
  const poiDocumentToken=useRef<object>({});
  const renderedDocumentRevision = documentRevision.current;
  const activeGenerationBefore = useRef<GenerationState | null>(null);
  const activeGenerationBackup = useRef<GenerationBackup | null>(null);
  const [seedInput, setSeedInput] = useState(String(initialGeneration.masterSeed));
  const [seedError, setSeedError] = useState(false);
  const [legacyNotice, setLegacyNotice] = useState(false);
  const rng: RandomStreams = { geography: () => draw(generationRef.current, 'geography'), poi: () => draw(generationRef.current, 'poi') };
  const restoreGeneration = (state: GenerationState) => { generationRef.current = cloneGenerationState(state); setSeedInput(String(state.masterSeed)); setSeedError(false); };

  const mapSvgRef = useRef<SVGSVGElement | null>(null);
  const [engravingAttempts, setEngravingAttempts] = useState<ReadonlyMap<TerrainKind, number>>(() => new Map());
  const [visibleEngravingFailures, setVisibleEngravingFailures] = useState<TerrainKind[]>([]);
  const engravingChecks = useRef(new Map<TerrainKind, {href:string; loaded:Promise<boolean>}>());
  const selectedHexOverlayRef = useRef<SVGSVGElement | null>(null);
  const vttOverlayRef = useRef<SVGSVGElement | null>(null);
  const mapViewportRef = useRef<HTMLDivElement | null>(null);
  // Native wheel/touch listeners are installed once; consult the latest editor closure.
  const finishMapNameRef = useRef<() => boolean>(() => true);
  const mapScaleRef = useRef(1);
  const mapStageRef = useRef<HTMLDivElement | null>(null);
  const mapZoomFrameRef = useRef<number | null>(null);
  const mapNavigationIdleRef = useRef<number | null>(null);
  const pendingMapZoomRef = useRef<{ scale: number; clientX?: number; clientY?: number } | null>(null);
  const mapPanFrameRef = useRef<number | null>(null);
  const pendingMapPanRef = useRef<{ left: number; top: number } | null>(null);
  const pinchZoomRef = useRef<{ distance: number; scale: number } | null>(null);
  const mapDragRef = useRef<{ pointerId: number; startX: number; startY: number; scrollLeft: number; scrollTop: number } | null>(null);
  const mapToolbarRef = useRef<HTMLDivElement | null>(null);
  const jsonImportInputRef = useRef<HTMLInputElement | null>(null);
  const [language, setLanguage] = useState<Language>('en');
  const t = UI_TEXT[language];
  const [generationMode, setGenerationMode] = useState<GenerationMode>('classic');
  const [kingdoms, setKingdoms] = useState<Kingdom[]>([]);
  const [obstacles, setObstacles] = useState<EditableObstacle[]>([]);
  const kingdomInFlight = useRef(false);
  const advancedJobs = useRef(new WeakSet<KingdomJob>());
  const consumedRegenerations = useRef(new WeakSet<object>());
  const [kingdomJob, setKingdomJob] = useState<KingdomJob | null>(null);
  const [detailedRenderReady, setDetailedRenderReady] = useState(true);
  const [physicalGrid,setPhysicalGrid]=useState<Detail1State|undefined>();
  // The accepted physical layer remains the only input to captureMap/save.
  // Scale and picking can use a complete derived scene without accepting it.
  const [automaticFineScene,setAutomaticFineScene]=useState<Detail1State|null>(null);
  const [automaticFineError,setAutomaticFineError]=useState<string|null>(null);
  const [automaticFinePreparing,setAutomaticFinePreparing]=useState(false);
  const automaticFineJob=useRef<{revision:number;cancel?:()=>void}|null>(null);
  const cancelAutomaticFinePreparation=()=>{automaticFineJob.current?.cancel?.();automaticFineJob.current=null;setAutomaticFinePreparing(false);};
  useEffect(()=>()=>{automaticFineJob.current?.cancel?.();automaticFineJob.current=null;},[]);
  const automaticFineSceneRef=useRef(automaticFineScene);automaticFineSceneRef.current=automaticFineScene;
  const updateAutomaticFineScene=(state:Detail1State|null)=>{automaticFineSceneRef.current=state;setAutomaticFineScene(state);};
  const preparedAutomaticSceneRef=useRef<{map:MapSnapshot;state:Detail1State}|null>(null);
  const fineDisplay=automaticFineScene??physicalGrid;
  // Presentation only: keep the last accepted scene while the generator builds
  // provisional paths. Never put this snapshot in the saved document/history.
  const fineBusyViewRef=useRef<{artwork:ReactNode;panel:ReactNode;width:number;height:number}|null>(null);
  const busyFineView=kingdomJob?fineBusyViewRef.current:null;
  useEffect(()=>{if(!kingdomJob)fineBusyViewRef.current=null;},[kingdomJob]);
  const physicalGridRef=useRef(physicalGrid);physicalGridRef.current=physicalGrid;
  const updatePhysicalGrid=(state:Detail1State|undefined)=>{
    physicalGridRef.current=state;setPhysicalGrid(state);
    const prepared=preparedAutomaticSceneRef.current;
    if(prepared&&prepared.map.physicalGrid===state){updateAutomaticFineScene(prepared.state);preparedAutomaticSceneRef.current=null;}
  };
  const oneMilePreviewRef=useRef<{revision:number;state:Detail1State}|null>(null);
  const [fineHover,setFineHover]=useState<DetailCell|null>(null);
  const [smallLakeDraft,setSmallLakeDraft]=useState<{revision:number;cells:readonly DetailCell[]}|null>(null);
  const [fineDraft,setFineDraft]=useState<FineDraft|null>(null);
  const fineDraftRef=useRef(fineDraft);fineDraftRef.current=fineDraft;
  const fineComposing=useRef(false);
  const [fineExit,setFineExit]=useState<{action:()=>void;revision:number;draft:FineDraft}|null>(null);
  const fineLegacyRef=useRef(false);
  const fineFocusRef=useRef<{x:number;y:number;clientX:number;clientY:number}|null>(null);
  const fineBusyRef=useRef(false);
  const fineGenerationTargetRef=useRef<{cell:DetailCell;point:{x:number;y:number}}|null>(null);
  const [tags,setTags] = useState<TagState>(emptyTags);
  const [activeTagDraftCount,setActiveTagDraftCount]=useState(0);
  const activeTagDraftKeys=useRef(new Set<string>());
  const notifyTagDraft=(key:string,active:boolean)=>{
    const keys=activeTagDraftKeys.current,before=keys.size;
    if(active)keys.add(key);else keys.delete(key);
    if(keys.size!==before)setActiveTagDraftCount(keys.size);
  };
  const tagsRef=useRef(tags);
  const updateTags=(value:TagState)=>{tagsRef.current=value;setTags(value);};
  const tagLocks=useRef(new Map<string,number>());
  const [tagAnimations,setTagAnimations]=useState<Record<string,{key:string;slot?:number;revision:number;expiresAt:number}>>({});
  const [tagAnnouncement,setTagAnnouncement]=useState('');
  const [regions, setRegions] = useState<Region[]>([]);
  const [candidateHexes, setCandidateHexes] = useState<AxialHex[]>([]);
  const [rivers, setRivers] = useState<River[]>([]);
  const [knave,setKnave]=useState<KnaveLayer|undefined>(undefined);
  const knaveRef=useRef(knave);knaveRef.current=knave;
  const updateKnave=(value:KnaveLayer|undefined)=>{knaveRef.current=value;setKnave(value);};
  const [world, setWorld] = useState<MapWorld>();
  const worldRef = useRef<MapWorld>();
  const updateWorld = (value: MapWorld | undefined) => {
    worldRef.current = value;
    setWorld(value);
  };
  const [crowsEnabled, setCrowsEnabled] = useState(false);
  const crowsActive = crowsEnabled && generationMode === 'classic';
  const [crowsSettlements, setCrowsSettlements] = useState<CrowsSettlements>();
  const crowsSettlementsRef = useRef<CrowsSettlements>();
  const [crowsEnvironmentByHex,setCrowsEnvironmentByHex] = useState<CrowsEnvironmentByHex>();
  const crowsEnvironmentRef = useRef<CrowsEnvironmentByHex>();
  const updateCrowsEnvironment = (layer: CrowsEnvironmentByHex | undefined) => {
    crowsEnvironmentRef.current=layer;
    setCrowsEnvironmentByHex(layer);
  };
  const updateCrowsSettlements = (value: CrowsSettlements | undefined) => {
    crowsSettlementsRef.current = value;
    setCrowsSettlements(value);
  };
  const [knaveEnabled,setKnaveEnabled]=useState(false);
  const knaveEnabledRef=useRef(knaveEnabled);knaveEnabledRef.current=knaveEnabled;
  const updateKnaveEnabled=(value:boolean)=>{knaveEnabledRef.current=value;setKnaveEnabled(value);};
  const [editorNames,setEditorNames]=useState<EditorNames>({});
  const editorNamesRef=useRef(editorNames);editorNamesRef.current=editorNames;
  const updateEditorNames=(value:EditorNames)=>{editorNamesRef.current=value;setEditorNames(value);};
  const [toponyms, setToponyms] = useState<ToponymRegistry>({});
  const [toponymSeed, setToponymSeed] = useState(() => toponymSeedFor(initialGeneration.masterSeed));
  const [roads, setRoads] = useState<Road[]>([]);
  const [crossings, setCrossings] = useState<RiverCrossing[]>([]);
  const [selectedHex, setSelectedHex] = useState<AxialHex | null>(START_HEX);
  const [debugRivers, setDebugRivers] = useState(false);
  const [hexTerrainByKey, setHexTerrainByKey] = useState<Map<string, HexTerrainData>>(new Map());
  const [waterPoiByKey, setWaterPoiByKey] = useState<Map<string, WaterPoiKind>>(new Map());
  const [biomeOverrideByHexKey, setBiomeOverrideByHexKey] = useState<Map<string, BiomeId>>(new Map());
  const [editingHexBiomeKey, setEditingHexBiomeKey] = useState<string | null>(null);
  const [editingPoiHexKey, setEditingPoiHexKey] = useState<string | null>(null);
  const [editingCentralPoiRegionId, setEditingCentralPoiRegionId] = useState<number | null>(null);
  const [nextLakeId, setNextLakeId] = useState(1);
  const [seaIdentity,setSeaIdentity]=useState(()=>({seas:[] as SeaRecord[],nextSeaId:1}));
  const seaIdentityRef=useRef(seaIdentity);
  const updateSeaIdentity=(value:{seas:SeaRecord[];nextSeaId:number})=>{const next={seas:value.seas,nextSeaId:value.nextSeaId};seaIdentityRef.current=next;setSeaIdentity(next);};
  const [nextRoadId, setNextRoadId] = useState(1);
  const [nextObstacleId, setNextObstacleId] = useState(1);
  const [nextRiverId, setNextRiverId] = useState(1);
  const [riverFeatureOverrides,setRiverFeatureOverrides] = useState<RiverFeatures>(emptyRiverFeatures);
  const importInFlight = useRef(Boolean(vttPreview));
  const [isImporting, setIsImporting] = useState(Boolean(vttPreview));
  const discoveries = useRef<DiscoveryMap>({});
  const vttPoiSourceIds = useRef<Record<string, string>>({});
  const [gmNotesByHexKey, setGmNotesByHexKey] = useState<Record<string, string>>({});
  const notesMapRef = useRef(gmNotesByHexKey);
  notesMapRef.current = gmNotesByHexKey;
  const [notesEditorKey, setNotesEditorKey] = useState<string | null>(null);
  const notesTextRef = useRef<HTMLTextAreaElement | null>(null);
  const [notesError, setNotesError] = useState(false);
  const notesSelectionRef = useRef<string | null>(null);
  notesSelectionRef.current = selectedHex ? hexKey(selectedHex) : null;
  const [undoHistory, setUndoHistory] = useState<MapTransaction[]>([]);
  const [redoHistory, setRedoHistory] = useState<MapTransaction[]>([]);
  const undoHistoryRef = useRef(undoHistory), redoHistoryRef = useRef(redoHistory);
  undoHistoryRef.current = undoHistory; redoHistoryRef.current = redoHistory;
  const notesGroupRef = useRef<{key: string; before: DocumentSnapshot; undo: MapTransaction[]; redo: MapTransaction[]} | null>(null);
  const notesTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notesComposingRef = useRef(false);
  const finishNotesGroup = () => {
    if (notesTimerRef.current !== null) clearTimeout(notesTimerRef.current);
    notesTimerRef.current = null; notesGroupRef.current = null;
  };
  const clearNotesDraft = () => { finishNotesGroup(); setNotesEditorKey(null); setNotesError(false); };
  const updateNotesMap = (notes: Record<string, string>) => { notesMapRef.current = notes; setGmNotesByHexKey(notes); };
  useEffect(() => { finishNotesGroup(); setNotesEditorKey(null); setNotesError(false); }, [selectedHex?.q, selectedHex?.r]);
  useEffect(() => { if (notesEditorKey) notesTextRef.current?.focus(); }, [notesEditorKey]);
  useEffect(() => () => { if (notesTimerRef.current !== null) clearTimeout(notesTimerRef.current); }, []);
  // Generation checkpoints are separate from the user's undo/redo timeline.
  const [history, setHistory] = useState<GenerationCheckpoint[]>([]);
  // Отложенная перегенерация: ставим заявку, ждём пока React применит
  // восстановленный снимок, и только потом генерируем регион заново.
  const [pendingRegen, setPendingRegen] = useState<{ anchorHex: AxialHex; options: GenerationOptions; backup: GenerationBackup; actionContext: GenerationActionContext } | null>(null);
  // Параметры ручной генерации ('auto' — прежнее случайное поведение).
  const [genSizeCategory, setGenSizeCategory] = useState<'auto' | Exclude<Region['sizeCategory'], 'tract'>>('auto');
  const [genLandType, setGenLandType] = useState<'auto' | BiomeLandType>('auto');
  const [genBiome, setGenBiome] = useState<'auto' | BiomeId>('auto');
  const [genCoastal, setGenCoastal] = useState<'auto' | CoastalPreference>('mainland');
  // Inline drafts are UI-only; only their captured locale is committed.
  type NameTarget = { key: string; type: 'region' | 'settlement' | 'river' | 'lake' | 'kingdom' | 'poi' | 'waterPoi' | EditorObject['type']; ru: string; en: string; location: string; poiLocator?:string; editorLocator?:string; fallback?:{ru:string;en:string} };
  type NameDraft = { target: NameTarget; revision: number; language: Language; value: string; otherValue?:string; surface: string };
  const [editMode, setEditMode] = useState(false);
  type KnaveDraft={id:number;revision:number;token:object;hexKey:string;poiKey:string|null;difficulty:Difficulty;mode:Discovery};
  const [knaveDraft,setKnaveDraft]=useState<KnaveDraft|null>(null);
  const knaveDraftRef=useRef<KnaveDraft|null>(null),knaveDraftSerial=useRef(0),knaveComposing=useRef(false);
  const [knaveError,setKnaveError]=useState<string|null>(null);
  const [knaveExitRequest,setKnaveExitRequest]=useState<{draft:KnaveDraft;action:()=>void}|null>(null);
  const knaveFocusReturn=useRef<HTMLElement|null>(null);
  const updateKnaveDraft=(value:KnaveDraft|null)=>{knaveDraftRef.current=value;setKnaveDraft(value);setKnaveError(null);if(!value){setKnaveExitRequest(null);knaveComposing.current=false;}};
  type PoiDraft={id:number;revision:number;token:object;source:PoiLocator;q:string;r:string;ambiguous:string[]};
  const [poiDraft,setPoiDraft]=useState<PoiDraft|null>(null);
  const poiDraftRef=useRef<PoiDraft|null>(null),poiDraftSerial=useRef(0);
  const [poiExitRequest,setPoiExitRequest]=useState<{draft:PoiDraft;action:()=>void}|null>(null);
  const updatePoiDraft=(draft:PoiDraft|null)=>{poiDraftRef.current=draft;setPoiDraft(draft);if(!draft)setPoiExitRequest(null);};
  type RegionDraft={id:number;revision:number;originKey:string;edit:RegionEdit;ambiguousRegionIds?:number[]};
  const [regionDraft,setRegionDraft]=useState<RegionDraft|null>(null);
  const regionDraftRef=useRef<RegionDraft|null>(null),regionDraftSerial=useRef(0);
  const [regionTargetHoverId,setRegionTargetHoverId]=useState<number|null>(null);
  const updateRegionDraft=(value:RegionDraft|null)=>{regionDraftRef.current=value;setRegionDraft(value);if(!value)setRegionTargetHoverId(null);};
  type RiverFeatureTarget = {riverId:number;hexKey:string;edgeKey?:string;vertexKey?:string};
  const [riverFeatureTarget,setRiverFeatureTarget]=useState<RiverFeatureTarget|null>(null);
  const riverFeatureTargetRef=useRef<RiverFeatureTarget|null>(null);
  riverFeatureTargetRef.current=riverFeatureTarget;
  type WaterDraft={id:number;revision:number;originKey:string;edit:WaterEdit;options:WaterEditOptions;preview:boolean};
  const [waterDraft,setWaterDraft]=useState<WaterDraft|null>(null);
  const waterDraftRef=useRef<WaterDraft|null>(null),waterDraftSerial=useRef(0);
  const waterDraftOverlayRef=useRef<SVGSVGElement|null>(null);
  const updateWaterDraft=(value:WaterDraft|null)=>{waterDraftRef.current=value;setWaterDraft(value);};
  type RiverDraft = {path:RiverVertex[];riverId?:number;revision:number;context:ReturnType<typeof buildManualRiverGeometryContext>;options:RiverEditOptions};
  const [riverDraft,setRiverDraft]=useState<RiverDraft|null>(null);
  const riverDraftRef=useRef<RiverDraft|null>(null);
  const [riverDraftAmbiguity,setRiverDraftAmbiguity]=useState<string[]>([]);
  const [riverDraftHover,setRiverDraftHover]=useState<string|null>(null);
  const riverDraftGesture=useRef<{x:number;y:number;pointerId:number;active:boolean;moved:boolean}|null>(null);
  const updateRiverDraft=(value:RiverDraft|null)=>{riverDraftRef.current=value;setRiverDraft(value);setRiverDraftAmbiguity([]);setRiverDraftHover(null);};
  type RiverCommandPreview={edit:RiverEdit;options:RiverEditOptions;revision:number;draft?:RiverDraft};
  const [riverCommandPreview,setRiverCommandPreview]=useState<RiverCommandPreview|null>(null);
  const riverCommandPreviewRef=useRef<RiverCommandPreview|null>(null);
  const updateRiverPreview=(value:RiverCommandPreview|null)=>{riverCommandPreviewRef.current=value;setRiverCommandPreview(value);};
  const [riverHitChoices,setRiverHitChoices]=useState<RiverFeatureTarget[]>([]);
  const [riverRoadHitChoices,setRiverRoadHitChoices]=useState<{roadId:number;pair:string}[]>([]);
  const [riverHitHover,setRiverHitHover]=useState<RiverFeatureTarget|null>(null);
  type RoadDraft = {path:AxialHex[];kind:RoadKind;crossingKinds:Record<string,RiverCrossingKind>;revision:number};
  const [roadDraft,setRoadDraft] = useState<RoadDraft|null>(null);
  const roadDraftRef = useRef<RoadDraft|null>(null);
  const updateRoadDraft = (draft:RoadDraft|null) => {roadDraftRef.current=draft;setRoadDraft(draft);};
  type RoadFeatureResolution={edit:RoadEdit;draft?:RoadDraft;revision:number;conflicts:FeatureEdit[];edits:FeatureEdit[]};
  const [roadFeatureResolution,setRoadFeatureResolution]=useState<RoadFeatureResolution|null>(null);
  const roadFeatureResolutionRef=useRef<RoadFeatureResolution|null>(null);
  const updateRoadResolution=(value:RoadFeatureResolution|null)=>{roadFeatureResolutionRef.current=value;setRoadFeatureResolution(value);};
  type ObstacleDraft = {id:number|null;revision:number};
  const [obstacleDraft,setObstacleDraft] = useState<ObstacleDraft|null>(null);
  const obstacleDraftRef = useRef<ObstacleDraft|null>(null);
  const updateObstacleDraft = (draft:ObstacleDraft|null) => {obstacleDraftRef.current=draft;setObstacleDraft(draft);};
  const obstacleReturnFocus = useRef<number|'nearby'|'add'|'edges'|'ambiguity'|null>(null);
  const [ambiguousObstacleIds,setAmbiguousObstacleIds] = useState<number[]>([]);
  const [hoverObstacleEdge,setHoverObstacleEdge] = useState<string|null>(null);
  const [selectedObstacleId,setSelectedObstacleId] = useState<number|null>(null);
  const pendingRoadExport = useRef<'png'|'json'|null>(null);
  const [selectedRoadTarget, setSelectedRoadTarget] = useState<{roadId:number; crossingKey?:string} | null>(null);
  const [selectedRoadPair, setSelectedRoadPair] = useState<string | null>(null);
  const [confirmRoadRemoval, setConfirmRoadRemoval] = useState<{roadId:number;segmentKey?:string;revision:number} | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [editingRegionBiomeId, setEditingRegionBiomeId] = useState<number | null>(null);
  const [nameDraft, setNameDraft] = useState<NameDraft | null>(null);
  const nameDraftRef = useRef(nameDraft); nameDraftRef.current = nameDraft;
  const [namesOpen, setNamesOpen] = useState(false);
  const [nameQuery, setNameQuery] = useState('');
  const [nameType, setNameType] = useState('all');
  const [nameErrors, setNameErrors] = useState<{general?: string}>({});
  const [nameStatus, setNameStatus] = useState<'saved' | 'stale' | null>(null);
  const nameFocusRef = useRef<HTMLInputElement | null>(null);
  const nameComposingRef = useRef(false);
  const infoFocusRef = useRef<HTMLElement | null>(null);
  const nameReturnFocusRef = useRef<HTMLElement | null>(null);
  useEffect(()=>{
    const target=obstacleReturnFocus.current;if(target===null)return;
    const selector=target==='edges'?'[data-obstacle-editor] button[aria-label]:not(:disabled)':target==='ambiguity'?'[data-obstacle-ambiguity] button':target==='nearby'?'[data-obstacle-list]':target==='add'?'[data-obstacle-add]':`[data-obstacle-id="${target}"] .direct-value`;
    const node=infoFocusRef.current?.querySelector<HTMLElement>(selector)??infoFocusRef.current;
    node?.focus();obstacleReturnFocus.current=null;
  });
  const dirtyNameDraft = () => {
    const draft = nameDraftRef.current;
    return !!draft && (draft.value !== draft.target[draft.language] || draft.otherValue !== undefined && draft.otherValue !== draft.target[draft.language==='ru'?'en':'ru']);
  };
  useEffect(() => { nameFocusRef.current?.focus(); }, [nameDraft?.target.key, nameDraft?.surface]);
  useEffect(() => {
    if (nameDraftRef.current && nameDraftRef.current.revision !== documentRevision.current) {
      nameDraftRef.current = null; setNameDraft(null); setNameErrors({}); setNameStatus('stale');
    }
  }, [renderedDocumentRevision]);

  // Уведомление пользователю (например, почему не создалось побережье).
  const [generationError, setGenerationError] = useState<GenerationDiagnostic | null>(null);
  useEffect(()=>{if(obstacleDraftRef.current&&obstacleDraftRef.current.revision!==documentRevision.current)updateObstacleDraft(null);},[renderedDocumentRevision]);
  const captureGenerationInputs = () => ({ sizeCategory: genSizeCategory, landType: genLandType, biome: genBiome, coastal: genCoastal, mode: generationMode });
  const generationProgress = createRegionTrialProgress();
  const generationEvent = (anchorHex: AxialHex, options: GenerationOptions, kind: GenerationEvent['kind'], reason: string, result: GenerationEvent['result'], context?: GenerationActionContext): GenerationEvent => ({
    kind, reason, result, action: context?.action ?? generationProgress.action, anchorHex,
    options: { mode: options.mode ?? 'classic', targetSize: options.targetSize ?? 'auto', landType: options.landType ?? 'auto',
      biomeId: options.biomeId ?? 'auto', coastalPreference: options.coastalPreference ?? 'auto' },
    attempt: generationProgress.attempt, tractAttempt: generationProgress.tractAttempt, stage: generationProgress.stage,
    seaRecoveryAttempt: generationProgress.seaRecoveryAttempt, reclaimedSeaKeys: generationProgress.reclaimedSeaKeys,
    random: { before: cloneGenerationState(activeGenerationBefore.current ?? generationRef.current), after: cloneGenerationState(generationRef.current) },
    inputOptions: context?.inputOptions ?? captureGenerationInputs(),
    targetSize: generationProgress.targetSize, rejectionCounts: generationProgress.rejectionCounts
  });
  const [coastNotice, setCoastNotice] = useState<string | null>(null);
  const [clickPromptCandidateKey, setClickPromptCandidateKey] = useState<string | null>(null);

  // Accepted frontier is derived without sea cells at generation/import.
  // Never mutate accepted terrain in an effect outside its document transaction.

  const allRegionHexes = useMemo(() => regions.flatMap((region) => region.hexes), [regions]);

  const metadataMap = useMemo(() => {
    const map = new Map<string, HexMeta>();
    for (const region of regions) {
      for (const hex of region.hexes) {
        const key = hexKey(hex);
        map.set(key, {
          regionId: region.id,
          isCenter: !region.isTract && !region.suppressCentralPoi && hexKey(region.centerHex) === key,
          isAnchor: hexKey(region.anchorHex) === key
        });
      }
    }
    return map;
  }, [regions]);

  // Each mutation prepares names before commit. No post-commit normalizer may
  // rewrite an imported map or a snapshot restored by undo/redo.

  const positionedHexes = useMemo(() => {
    const isStartPromptVisible = allRegionHexes.length === 0 && candidateHexes.length === 0;
    // E6 retains regional ownership/biome underneath water. A persisted sea
    // override is authoritative even inside Region.hexes; never render it twice.
    const regionHexKeySet = new Set(allRegionHexes.map(hexKey));
    const seaHexList: AxialHex[] = [];
    const lakeHexList: AxialHex[] = [];
    for (const [key, terrain] of hexTerrainByKey) {
      if (regionHexKeySet.has(key)) continue;
      if (terrain.terrainOverride === 'sea') seaHexList.push(parseHexKey(key));
      if (terrain.terrainOverride === 'lake') lakeHexList.push(parseHexKey(key));
    }
    const terrainHexKeySet = new Set([...seaHexList, ...lakeHexList].map(hexKey));
    const all = [
      ...allRegionHexes.map((hex) => ({ ...hex, kind: isSeaHex(hex,hexTerrainByKey)?'sea' as const:'region' as const })),
      ...lakeHexList.map((hex) => ({ ...hex, kind: 'region' as const })),
      ...seaHexList.map((hex) => ({ ...hex, kind: 'sea' as const })),
      ...candidateHexes.filter((hex) => !terrainHexKeySet.has(hexKey(hex))).map((hex) => ({ ...hex, kind: 'candidate' as const }))
    ];
    if (all.length === 0) {
      all.push({ ...START_HEX, kind: 'candidate' as const });
    }

    const withPixels = all.map((hex) => ({ ...hex, ...toPixel(hex.q, hex.r), key: hexKey(hex), regionId: metadataMap.get(hexKey(hex))?.regionId }));
    const minX = Math.min(...withPixels.map((h) => h.x));
    const maxX = Math.max(...withPixels.map((h) => h.x));
    const minY = Math.min(...withPixels.map((h) => h.y));
    const maxY = Math.max(...withPixels.map((h) => h.y));
    const hexWidth = HEX_SIZE * SQRT3;
    const hexHeight = HEX_SIZE * 2;
    const promptPadding = isStartPromptVisible ? START_PROMPT_HEX_PADDING : 0;
    const offsetX = -minX + hexWidth / 2 + promptPadding;
    const offsetY = -minY + HEX_SIZE + promptPadding;

    return {
      width: maxX - minX + hexWidth + promptPadding * 2,
      height: maxY - minY + hexHeight + promptPadding * 2,
      hexes: withPixels.map((h) => ({ ...h, x: h.x + offsetX, y: h.y + offsetY }))
    };
  }, [allRegionHexes, candidateHexes, metadataMap, hexTerrainByKey]);

  useEffect(() => {
    if (regions.length < 1 || regions.length > 2 || candidateHexes.length === 0) {
      setClickPromptCandidateKey(null);
      return;
    }

    const pickRandomCandidateKey = (previousKey: string | null = null) => {
      const candidateKeys = candidateHexes.map(hexKey);
      const availableKeys = candidateKeys.length > 1
        ? candidateKeys.filter((candidateKey) => candidateKey !== previousKey)
        : candidateKeys;
      // The animated click hint is presentation only; never advance a world stream.
      return availableKeys[Math.floor(getStableRandomValue(`${generationRef.current.masterSeed}:click-hint:${previousKey ?? 'initial'}`) * availableKeys.length)] ?? null;
    };

    setClickPromptCandidateKey((previousKey) => pickRandomCandidateKey(previousKey));
    const intervalId = window.setInterval(() => {
      setClickPromptCandidateKey((previousKey) => pickRandomCandidateKey(previousKey));
    }, CLICK_PROMPT_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [regions.length, candidateHexes]);

  const lakeVertices = useMemo(() => getLakeVertices(allRegionHexes, hexTerrainByKey), [allRegionHexes, hexTerrainByKey]);
  const lakeEdgeKeys = useMemo(() => getLakeEdgeKeys(allRegionHexes, hexTerrainByKey), [allRegionHexes, hexTerrainByKey]);
  // Сегменты рек скрываются и над озёрами, и над морем (река заканчивается у берега).
  const hiddenRiverEdgeKeys = useMemo(() => {
    const combined = new Set(lakeEdgeKeys);
    for (const key of getSeaEdgeKeys(hexTerrainByKey)) combined.add(key);
    return combined;
  }, [lakeEdgeKeys, hexTerrainByKey]);

  const riverSegments = useMemo(() => {
    const all = positionedHexes.hexes;
    if (all.length === 0) return [];
    const minBaseX = Math.min(...all.map((h) => toPixel(h.q, h.r).x));
    const minBaseY = Math.min(...all.map((h) => toPixel(h.q, h.r).y));
    const offsetX = (HEX_SIZE * SQRT3) / 2 - minBaseX;
    const offsetY = HEX_SIZE - minBaseY;
    return rivers.flatMap((river) => renderRiverSegments(river, offsetX, offsetY, hiddenRiverEdgeKeys));
  }, [positionedHexes, rivers, hiddenRiverEdgeKeys]);
  const rapidRiverEdgeKeys = useMemo(() => deriveRapidKeys({rivers,crossings,regions,riverFeatures:riverFeatureOverrides}), [rivers,crossings,regions,riverFeatureOverrides]);
  const riverDirectionArrows = useMemo(() => {
    const all = positionedHexes.hexes;
    if (all.length === 0) return [];
    const minBaseX = Math.min(...all.map((h) => toPixel(h.q, h.r).x));
    const minBaseY = Math.min(...all.map((h) => toPixel(h.q, h.r).y));
    const offsetX = (HEX_SIZE * SQRT3) / 2 - minBaseX;
    const offsetY = HEX_SIZE - minBaseY;
    const crossingEdges = new Set(crossings.map(crossing => crossing.riverEdgeKey));
    return rivers.flatMap((river) => renderRiverDirectionArrows(river, offsetX, offsetY, hiddenRiverEdgeKeys).map(arrow => ({...arrow, riverId: river.id})))
      .filter(arrow => !rapidRiverEdgeKeys.has(arrow.edgeKey) && !crossingEdges.has(arrow.edgeKey));
  }, [positionedHexes, rivers, hiddenRiverEdgeKeys, rapidRiverEdgeKeys, crossings]);
  const riverRapidMarks = useMemo(() => {
    const all = positionedHexes.hexes;
    if (all.length === 0) return [];
    const minBaseX = Math.min(...all.map((h) => toPixel(h.q, h.r).x));
    const minBaseY = Math.min(...all.map((h) => toPixel(h.q, h.r).y));
    const offsetX = (HEX_SIZE * SQRT3) / 2 - minBaseX;
    const offsetY = HEX_SIZE - minBaseY;
    return rivers.flatMap((river) => renderRiverRapidMarks(river, offsetX, offsetY, hiddenRiverEdgeKeys, rapidRiverEdgeKeys).map(mark => ({...mark, riverId: river.id})));
  }, [positionedHexes, rivers, hiddenRiverEdgeKeys, rapidRiverEdgeKeys]);
  const riverWaterfalls = useMemo(() => deriveWaterfalls({rivers,regions,riverFeatures:riverFeatureOverrides},positionedHexes,lakeVertices), [positionedHexes,rivers,regions,lakeVertices,riverFeatureOverrides]);
  const roadSegments = useMemo(() => {
    const all = positionedHexes.hexes;
    if (all.length === 0) return [];
    const minBaseX = Math.min(...all.map((h) => toPixel(h.q, h.r).x));
    const minBaseY = Math.min(...all.map((h) => toPixel(h.q, h.r).y));
    const segments = renderRoadSegments(roads, (HEX_SIZE * SQRT3) / 2 - minBaseX, HEX_SIZE - minBaseY);
    const splitCrossingSegments = new Set(crossings.filter(({kind}) => kind === 'ferry' || kind === 'ford')
      .map(crossing => `${crossing.roadId}:${crossing.roadSegmentKey}`));
    const drawnSegments = new Set<string>();
    // Older saves can contain both directions of an edge. Use one direction
    // for the crossing geometry and the approaches on both banks.
    return segments.filter(segment => {
      const key = `${segment.roadId}:${segment.segmentKey}`;
      if (!splitCrossingSegments.has(key)) return true;
      if (drawnSegments.has(key)) return false;
      drawnSegments.add(key);
      return true;
    });
  }, [positionedHexes, roads, crossings]);
  const renderedCrossings = useMemo(() => renderRiverCrossings(roadSegments, crossings), [roadSegments, crossings]);

  const riverOffset = useMemo(() => {
    const all = positionedHexes.hexes;
    if (all.length === 0) return { x: 0, y: 0 };
    const minBaseX = Math.min(...all.map((h) => toPixel(h.q, h.r).x));
    const minBaseY = Math.min(...all.map((h) => toPixel(h.q, h.r).y));
    return { x: (HEX_SIZE * SQRT3) / 2 - minBaseX, y: HEX_SIZE - minBaseY };
  }, [positionedHexes]);
  const nativeClearance=useMemo(()=>routeClearance(roadSegments.map(ends),riverSegments.map(ends)),[roadSegments,riverSegments]);
  const riverPaint = useMemo(() => {
    const shore = lakeVertices.map(p => ({x:p.x+riverOffset.x,y:p.y+riverOffset.y}));
    const paths = riverSegments.map(s => ({key:s.riverId+':'+s.edgeKey, routeId:s.riverId, points:ends(s)}));
    return roundedRoutes(paths,[...shore,...riverWaterfalls],(p,r)=>nativeClearance(p,'river',r),{halfSteps:24});
  }, [riverSegments,lakeVertices,riverOffset,riverWaterfalls,nativeClearance]);
  const roadPins=useMemo(()=>regions.flatMap(r => hasCentralPoi(r) ? [r.centerHex,...r.pointsOfInterest] : r.pointsOfInterest)
      .map(h => toPixel(h.q,h.r)).map(p => ({x:p.x+riverOffset.x,y:p.y+riverOffset.y})),[regions,riverOffset]);
  const roadPaint = useMemo(() => {
    const byRoad = new Map(renderedCrossings.map(c => [c.roadId+':'+c.roadSegmentKey,c]));
    const paths = roadSegments.map(s => {
      const crossing = byRoad.get(s.roadId+':'+s.segmentKey);
      return {key:s.key,routeId:s.roadId,points:ends(s),fixed:!!crossing && crossing.kind!=='bridge',
        trim:crossing ? .24 : .38};
    });
    return roundedRoutes(paths,roadPins,(p,r)=>nativeClearance(p,'road',r),{halfSteps:24,joinRouteEnds:true});
  }, [roadSegments,renderedCrossings,roadPins,nativeClearance]);
  const lakeVerticesDebug = useMemo(
    () => drawLakeVerticesDebug(lakeVertices, riverOffset.x, riverOffset.y),
    [lakeVertices, riverOffset.x, riverOffset.y]
  );

  const riverGraphsByRegion = useMemo(() => {
    const map = new Map<number, RiverGraph>();
    for (const region of regions) {
      try {
        map.set(region.id, buildRiverGraphForRegion(region.hexes, region.hexes, candidateHexes));
      } catch {
        // debug only
      }
    }
    return map;
  }, [regions, candidateHexes]);

  const candidateBoundaryDebugByRegion = useMemo(() => {
    const map = new Map<number, { edges: HexEdge[]; vertices: RiverVertex[]; invalidVertices: RiverVertex[]; edgeKeys: string[]; vertexKeys: string[] }>();
    for (const region of regions) {
      const edges = getCandidateBoundaryEdgesForRegion(region.hexes, candidateHexes);
      const vertices = getCandidateBoundaryVerticesForRegion(region.hexes, candidateHexes);
      const invalidVertices = validateCandidateBoundaryVertices(region.hexes, candidateHexes, vertices);
      map.set(region.id, {
        edges,
        vertices,
        invalidVertices,
        edgeKeys: edges.map((edge) => edge.edgeKey),
        vertexKeys: vertices.map((vertex) => vertex.key)
      });
    }
    return map;
  }, [regions, candidateHexes]);

  const createEditorRegionCommand = () => createRegionCommand(regionAttemptRules(), generationProgress, generationLog,
    (proposal, region) => {
      const reroll = pendingRegen?.options.mode === 'classic' ? pendingRegen.backup : undefined;
      if (!reroll?.fineRetainedPoiOwners?.length) return undefined;
      try {
        return { success: true, prepared: prepareGeneratedDocument(proposal.checkpoint, proposal.map, reroll, [region]) };
      } catch (error) {
        if (!(error instanceof DetailRouteOutsideFootprint) || !reroll.fineRetainedPoiOwners.includes(error.owner)) throw error;
        return { success: false, reason: 'reroll_external_site_access_conflict' };
      }
    });

  type EditorRegionProposal = RegionConstructionProposal<ReturnType<typeof prepareGeneratedDocument>>;

  const applyRegionProposal = (proposal: EditorRegionProposal, anchor: AxialHex, options: GenerationOptions) => {
    const { checkpoint, map, selection } = proposal;
    generationRef.current = map.generation;
    const generated = proposal.kind === 'region' ? [proposal.builtRegion] : undefined;
    const committed = recordGenerated(checkpoint, map, selection, pendingRegen?.backup, history, generated, proposal.prepared);
    setRegions(committed.regions);
    setCandidateHexes(map.candidateHexes);
    setHexTerrainByKey(map.hexTerrainByKey);
    setWaterPoiByKey(committed.waterPoiByKey);
    setNextLakeId(committed.nextLakeId);
    setNextRiverId(map.nextRiverId);
    setRivers(map.rivers);
    setToponyms(committed.toponyms);
    setRoads(map.roads);
    setCrossings(committed.crossings);
    setNextRoadId(map.nextRoadId);
    setSelectedHex(selection);
    generationLog.finish(proposal.kind === 'region'
      ? generationEvent(anchor, options, 'generated', 'region_created', 'region')
      : generationEvent(anchor, options, generationProgress.exhausted ? 'attempts-exhausted' : 'tract-created', proposal.reason, 'tract'));
  };

  const addFallbackTractToMap = (anchor: AxialHex, forceCoastalSea = false, options: GenerationOptions = {}) => {
    const accepted = captureMap();
    const proposal = createEditorRegionCommand().buildTract({
      accepted, checkpointGeneration: activeGenerationBefore.current ?? accepted.generation,
      anchorHex: anchor, forceCoastalSea, options
    });
    if (proposal) applyRegionProposal(proposal, anchor, options);
  };

  const captureMap = (): MapSnapshot => ({ poiDiscovery:discoveries.current,vttPoiSourceIds:vttPoiSourceIds.current,physicalGrid:physicalGridRef.current,world:worldRef.current,crowsSettlements:crowsSettlementsRef.current,crowsEnvironmentByHex:crowsEnvironmentRef.current,knave:knaveRef.current,...seaIdentityRef.current,editorNames:editorNamesRef.current,riverFeatures:riverFeatureOverrides,nextRiverId,tags:tagsRef.current, gmNotesByHexKey: notesMapRef.current, generation: cloneGenerationState(generationRef.current), kingdoms, obstacles, nextObstacleId, regions, candidateHexes, rivers, roads, crossings,
    hexTerrainByKey, waterPoiByKey, biomeOverrideByHexKey, toponyms, toponymSeed, nextLakeId, nextRoadId });
  const captureDocument = (): DocumentSnapshot => ({ requiresFineAdaptation:fineLegacyRef.current,map: captureMap(), generationHistory: history, selectedHex,
    // Camera coordinates belong to the accepted document, not its detached
    // automatic display. Import/Undo convert them to the resulting view below.
    generationMode, knaveEnabled:knaveEnabledRef.current, crowsEnabled, isMapRotated, mapScale: (pendingMapZoomRef.current?.scale ?? mapScaleRef.current)
      *((automaticFineSceneRef.current??physicalGridRef.current)?.viewStep??6)/(physicalGridRef.current?.viewStep??6) });
  const closeEditors = () => {
    updateKnaveDraft(null);
    updatePoiDraft(null);
    updateRegionDraft(null);
    setRiverFeatureTarget(null);
    updateRiverPreview(null);updateRoadResolution(null);setRiverHitChoices([]);setRiverRoadHitChoices([]);setRiverHitHover(null);
    setAmbiguousObstacleIds([]);
    setHoverObstacleEdge(null); updateObstacleDraft(null); setSelectedObstacleId(null);
    setEditingHexBiomeKey(null); setEditingPoiHexKey(null); setEditingCentralPoiRegionId(null); setEditingRegionBiomeId(null); setEditError(null);
  };
  const recordTransaction = (before: DocumentSnapshot, after: DocumentSnapshot, options: {replaceMap?:true;preparedScene?:Detail1State} = {}) => {
    const lakeState=after.map.physicalGrid;
    if(!options.replaceMap&&before.map.physicalGrid?.smallLakes?.lakes.length&&!lakeState?.smallLakes)throw Error('The accepted small lake layer would be lost');
    if(lakeState?.smallLakes?.lakes.length)validateSmallLakeSupport(lakeState.smallLakes,projectOneMile(oneMileSources(after.map),lakeState.grid.origin));
    // Source edits while viewing one mile must also have a complete next
    // display. A preparation failure occurs before either history is changed.
    const keepOneMile = after.oneMileView !== false && automaticFineSceneRef.current?.viewStep === 1;
    let scene = keepOneMile ? options.preparedScene ?? prepareAutomaticOneMileScene(after.map) : null;
    const target=fineGenerationTargetRef.current;
    if(scene&&target&&projectOneMile(oneMileSources(after.map),scene.grid.origin).some(row=>isSameHex(row.cell,target.cell)))scene={...scene,selectedCell:target.cell,selectedWorldPoint:target.point};
    const transaction = { before: copyDocument(before), after: copyDocument(after) };
    preparedAutomaticSceneRef.current=scene?{map:after.map,state:scene}:null;
    documentRevision.current++;
    setUndoHistory(current => [...current, transaction].slice(-100));
    setRedoHistory([]);
  };
  const applyExactMap = (map: MapSnapshot, oneMileView?: OneMileView | false) => {
    cancelAutomaticFinePreparation();
    // A document replacement cannot keep artwork derived from another map.
    setAutomaticFineError(null);
    let nextScene:Detail1State|null=null;
    const showOneMile = oneMileView === undefined
      ? automaticFineSceneRef.current?.viewStep === 1 || map.physicalGrid?.viewStep === 1
      : oneMileView !== false;
    if(showOneMile){
      try{nextScene=preparedAutomaticSceneRef.current?.map===map?preparedAutomaticSceneRef.current.state:prepareAutomaticOneMileScene(map);}
      catch(error){nextScene=map.physicalGrid?{...map.physicalGrid,viewStep:6}:null;setAutomaticFineError(automaticSceneFailureMessage(error,language,true));console.error('One-mile scene preparation failed',error);}
    }
    const selected=oneMileView || automaticFineSceneRef.current;
    if(nextScene?.viewStep===1&&selected?.selectedCell&&projectOneMile(oneMileSources(map),nextScene.grid.origin).some(row=>isSameHex(row.cell,selected.selectedCell!)))nextScene={...nextScene,selectedCell:selected.selectedCell,selectedWorldPoint:selected.selectedWorldPoint};
    preparedAutomaticSceneRef.current=null;updateAutomaticFineScene(nextScene);
    updatePhysicalGrid(map.physicalGrid);
    map=withLegacySeas(map);updateSeaIdentity(map);
    discoveries.current=map.poiDiscovery??{};vttPoiSourceIds.current=map.vttPoiSourceIds??{};updateKnave(map.knave);
    updateWorld(map.world);
    updateCrowsSettlements(map.crowsSettlements);
    updateCrowsEnvironment(retainedCrowsEnvironment(map));
    updateEditorNames(map.editorNames??{});
    setRiverFeatureOverrides(map.riverFeatures);setNextRiverId(map.nextRiverId);
    updateTags(map.tags??emptyTags());
    updateNotesMap({...map.gmNotesByHexKey}); clearNotesDraft();
    restoreGeneration(map.generation);
    setKingdoms(map.kingdoms ?? []); setObstacles(map.obstacles ?? []);
    setRegions(map.regions); setCandidateHexes(map.candidateHexes); setRivers(map.rivers);
    setRoads(map.roads); setCrossings(map.crossings); setHexTerrainByKey(map.hexTerrainByKey);
    setWaterPoiByKey(map.waterPoiByKey); setBiomeOverrideByHexKey(map.biomeOverrideByHexKey);
    setToponyms(map.toponyms); setToponymSeed(map.toponymSeed);
    setNextLakeId(map.nextLakeId); setNextRoadId(map.nextRoadId); setNextObstacleId(map.nextObstacleId ?? 1);
  };
  // Checkpoints are detached once at generation commit and thereafter immutable.
  // Share those checkpoints between transactions instead of copying the whole
  // map's generation history for every POI click.
  const copyDocument = (doc: DocumentSnapshot): DocumentSnapshot => ({
    ...doc, map: structuredClone((validateKnaveLayer(doc.map.knave,knaveMapContext(doc.map),10,doc.generationMode),checkedRiverMap(doc.map))), selectedHex: doc.selectedHex ? {...doc.selectedHex} : null,
    generationHistory: [...doc.generationHistory]
  });
  const applyPreparedDocument = (doc: DocumentSnapshot) => {
    fineGenerationTargetRef.current=null;
    setSmallLakeDraft(null);
    fineLegacyRef.current=doc.requiresFineAdaptation??false;fineDraftRef.current=null;setFineDraft(null);setFineHover(null);setFineExit(null);
    poiDocumentToken.current={};
    tagLocks.current.clear();setTagAnimations({});
    documentRevision.current++;
    updateWaterDraft(null); updateRiverDraft(null); updateRoadDraft(null); setSelectedRoadPair(null); setSelectedRoadTarget(null); setConfirmRoadRemoval(null);
    applyExactMap(doc.map, doc.oneMileView); setHistory(doc.generationHistory); setSelectedHex(doc.selectedHex);
    setGenerationMode(doc.generationMode); updateKnaveEnabled(doc.knaveEnabled??!!doc.map.knave); setCrowsEnabled(doc.crowsEnabled ?? false); setIsMapRotated(doc.isMapRotated);
    updateMapScale(doc.mapScale*(doc.map.physicalGrid?.viewStep??6)/((automaticFineSceneRef.current??physicalGridRef.current)?.viewStep??6)); setPendingRegen(null); closeEditors();
    nameDraftRef.current = null; setNameDraft(null); setNameErrors({});
  };
  const applyDocument = (value: DocumentSnapshot) => applyPreparedDocument(copyDocument(value));
  const documentBusy = () => documentRevision.current !== renderedDocumentRevision
    || !!automaticFineJob.current || importInFlight.current || kingdomInFlight.current || !!kingdomJob || !!pendingRegen;
  const mutationBlocked = (finishGroup = true) => {
    if (fineDraftRef.current || knaveDraftRef.current || poiDraftRef.current || regionDraftRef.current || waterDraftRef.current || roadFeatureResolutionRef.current || riverCommandPreviewRef.current || riverDraftRef.current || roadDraftRef.current || documentBusy() || dirtyNameDraft()) return true;
    if (finishGroup) finishNotesGroup();
    return false;
  };
  // Every input is already part of the document. Only history entries coalesce;
  // no timer may later write a pending value into another hex or imported world.
  const changeNotesText = (key: string, text: string) => {
    if (knaveDraftRef.current || poiDraftRef.current || regionDraftRef.current || waterDraftRef.current || riverDraftRef.current || roadDraftRef.current || documentBusy() || dirtyNameDraft() || notesSelectionRef.current !== key
      || (!hexTerrainByKey.has(key) && !regions.some(r => r.hexes.some(h => hexKey(h) === key)))) return;
    if (text === (notesMapRef.current[key] ?? '')) return;
    if (notesGroupRef.current?.key !== key) finishNotesGroup();
    const group = notesGroupRef.current ?? {key, before: copyDocument(captureDocument()),
      undo: undoHistoryRef.current, redo: redoHistoryRef.current};
    notesGroupRef.current = group;
    const notes = {...notesMapRef.current};
    if (text === '') delete notes[key]; else notes[key] = text;
    const after = copyDocument({...captureDocument(), map: {...captureMap(), gmNotesByHexKey: notes}});
    const noChange = text === (group.before.map.gmNotesByHexKey[key] ?? '');
    const undo = noChange ? group.undo : [...group.undo, {before: group.before, after}].slice(-100);
    const redo = noChange ? group.redo : [];
    documentRevision.current++;
    undoHistoryRef.current = undo; redoHistoryRef.current = redo;
    setUndoHistory(undo); setRedoHistory(redo); updateNotesMap(notes); setNotesError(false);
    if (notesTimerRef.current !== null) clearTimeout(notesTimerRef.current);
    if (!notesComposingRef.current) notesTimerRef.current = setTimeout(finishNotesGroup, 500);
  };
  const openNotesEditor = (key: string) => { if (!mutationBlocked()) setNotesEditorKey(key); };
  const toggleNotesEditor = (key: string) => {
    if (mutationBlocked()) return;
    setNotesEditorKey(current => current === key ? null : key);
  };
  // Preview is UI-only: no migration from import, no identity/RNG/history write.
  const previewOneMile = () => {
    if(mutationBlocked()||physicalGridRef.current)return null;
    try{
    const map=captureMap();checkedRiverMap(map);
    const preview=buildDetailGeographyPreview(map,detailMapRiverGeometry(map,{x:0,y:0}),{x:0,y:0});
    const state=parseDetail1StateV11({schema:'hexcrawl.detail1',version:3,active:true,grid:preview.grid,source:preview.source,
      poiIdentities:preview.poiIdentities,poiFootprints:preview.poiFootprints,viewStep:6,fineCellEdits:{}});
    validateOneMileMap(map,state);
    const value={revision:documentRevision.current,state};oneMilePreviewRef.current=value;return value;
    }catch(error){setEditError(error instanceof Error?error.message:'Invalid one-mile adaptation');return null;}
  };
  const applyOneMilePreview = (expected:NonNullable<typeof oneMilePreviewRef.current>) => {
    if(expected!==oneMilePreviewRef.current||expected.revision!==documentRevision.current||mutationBlocked()||physicalGridRef.current)return false;
    try{
      const before=copyDocument(captureDocument()),after=copyDocument({...captureDocument(),map:{...captureMap(),physicalGrid:expected.state}});
      assertHexcrawlSaveData(createSaveData(after));recordTransaction(before,after);applyPreparedDocument(after);oneMilePreviewRef.current=null;return true;
    }catch(error){setEditError(error instanceof Error?error.message:'Invalid one-mile adaptation');return false;}
  };
  const cancelOneMilePreview = () => {oneMilePreviewRef.current=null;};
  const editOneMileCell = (target:AxialHex,values:{name?:string;note?:string;landBiomeId?:string;localPlace?:Discovery|null;projected?:DiscoveryMap},revision:number,locale:Language) => {
    const display=automaticFineSceneRef.current??physicalGridRef.current;
    const state=physicalGridRef.current??display?.geometryRefinement?.sourceState??display;
    if(!state||!display?.selectedCell||display.selectedCell.q!==target.q||display.selectedCell.r!==target.r||mutationBlocked())return false;
    if(!values||typeof values!=='object'||Array.isArray(values)||Object.keys(values).some(key=>!['name','note','landBiomeId','localPlace','projected'].includes(key)))return false;
    try{
      const map=captureMap(),edits=prepareFineCellEdit({edits:state.fineCellEdits??{},target,revision:documentRevision.current,expectedRevision:revision,
        accepted:projectOneMile(oneMileSources(map),state.grid.origin),language:locale,localPlace:values.localPlace,name:values.name,note:values.note,landBiomeId:values.landBiomeId},id=>Object.prototype.hasOwnProperty.call(BIOMES,id));
      const projected=Object.entries(values.projected??{});
      if (projected.length) {
        const places=summarizeDetailCell({...display,selectedWorldPoint:undefined},target,new Map()).pois;
        const owners=new Set(places.map(place=>place.legacyRef));
        if(projected.some(([owner])=>!owners.has(owner)))return false;
      }
      const poiDiscovery={...map.poiDiscovery};
      for(const [owner,mode] of projected){
        if((poiDiscovery[owner]??'passage')!==mode)poiDiscovery[owner]=mode;
      }
      const before=copyDocument(captureDocument()),after=copyDocument({...captureDocument(),map:{...map,poiDiscovery,physicalGrid:{...state,fineCellEdits:edits}}});
      assertHexcrawlSaveData(createSaveData(after));recordTransaction(before,after);applyPreparedDocument(after);return true;
    }catch(error){setEditError(error instanceof Error?error.message:'Invalid one-mile edit');return false;}
  };
  const editRoadDocument = (edit: RoadEdit, expectedDraft?:RoadDraft, featureEdits:FeatureEdit[]=[],expectedResolution?:RoadFeatureResolution,confirmedNames:string[]=[]): boolean => {
    if(regionDraftRef.current||waterDraftRef.current)return false;
    if(roadFeatureResolutionRef.current&&(expectedResolution!==roadFeatureResolutionRef.current||expectedResolution.revision!==documentRevision.current))return false;
    if (expectedDraft ? roadDraftRef.current!==expectedDraft || expectedDraft.revision!==documentRevision.current || documentBusy() || dirtyNameDraft() : expectedResolution?riverDraftRef.current||documentBusy()||dirtyNameDraft():mutationBlocked()) return false;
    try {
      const landRegion = (hex: AxialHex) => isLakeHex(hex, hexTerrainByKey) || isSeaHex(hex, hexTerrainByKey)
        ? undefined : regions.find(r => r.hexes.some(h => isSameHex(h, hex)))?.id;
      checkedRiverMap(captureMap());
      const result = prepareRoadEdit({roads, crossings, nextRoadId}, edit, {
        landRegion,
        destination: hex => regions.some(r => (!r.isTract && !r.suppressCentralPoi && isSameHex(r.centerHex, hex)) || r.pointsOfInterest.some(h => isSameHex(h, hex))),
        openExit: hex => landRegion(hex) !== undefined && getHexNeighbors(hex).some(h =>
          !hexTerrainByKey.has(hexKey(h)) && !regions.some(r => r.hexes.some(v => isSameHex(v, h)))),
        blocked: (a, b) => obstacles.some(o => pairKey(o.hex, o.neighborHex) === pairKey(a, b)),
        intersections: (a, b) => {
          const edge = getSharedHexEdgeVertexKeys(a, b);
          if (!edge) throw new Error('invalid_shared_edge');
          const riverEdgeKey = [...edge].sort().join('|');
          return rivers.filter(r => r.vertexPath.slice(1).some((v, i) => getRiverEdgeKey(r.vertexPath[i], v) === riverEdgeKey))
            .map(r => ({riverId: r.id, riverEdgeKey, fullness:knownRiverEdgeFullness(r,riverEdgeKey)??Number.NaN}));
        },
        minima: regions.filter(r => r.biomeLandType === 'settled' && !r.isTract)
          .map(r => ({regionId: r.id, minimum: getSettledMainRoadLimit(r)}))
      });
      const eligibility=riverFeatureEligibility(rivers,regions,hexTerrainByKey,result.crossings);
      const conflicts:FeatureEdit[]=riverFeatureOverrides.rapids.filter(e=>e.state==='on'&&!eligibility.rapid(e.riverId,e.edgeKey)).map(e=>({type:'rapid',...e}));
      if(editMode&&conflicts.some(e=>!featureEdits.some(choice=>choice.type==='rapid'&&e.type==='rapid'&&choice.riverId===e.riverId&&choice.edgeKey===e.edgeKey&&choice.state!=='on'))){
        updateRoadResolution({edit,draft:expectedDraft,revision:documentRevision.current,conflicts,edits:featureEdits});setEditError(null);return false;
      }
      const riverFeatures=resolveRiverFeatureEdits(riverFeatureOverrides,featureEdits,rivers,eligibility);
      if (result.roads === roads && result.crossings === crossings && result.nextRoadId === nextRoadId&&riverFeatures===riverFeatureOverrides) return true;
      const before = copyDocument(captureDocument());
      let editorNames=captureMap().editorNames;
      if(confirmedNames.length){
        const confirmation=confirmRoadRemoval;
        if(edit.type!=='remove'||!confirmation||confirmation.revision!==documentRevision.current||confirmation.roadId!==edit.roadId||confirmation.segmentKey!==edit.segmentKey)return false;
        const allowed=new Set(roadRemovalNames(edit.roadId,edit.segmentKey).map(([key])=>key));
        if(confirmedNames.some(key=>!allowed.has(key)))return false;
        editorNames=Object.fromEntries(Object.entries(editorNames).filter(([key])=>!confirmedNames.includes(key)));
      }
      const permittedScopeRemovals:GeometryScopeRemovalIntent=edit.type==='remove'?{roadParts:new Map([[edit.roadId,new Set((roads.find(r=>r.id===edit.roadId)?.segments??[]).filter(s=>!edit.segmentKey||pairKey(s.from,s.to)===edit.segmentKey).map(s=>pairKey(s.from,s.to)))]])}:{};
      const after = copyDocument({...captureDocument(), map: prepareSourceTransition(captureMap(),{...captureMap(), ...result,riverFeatures,editorNames},new Map(),permittedScopeRemovals)});
      validateAcceptedLakeShores(after.map);
      // Both copies are complete before any state write. Never reconcile crossings here.
      setUndoHistory(current => [...current, {before, after}].slice(-100)); setRedoHistory([]);
      applyPreparedDocument(after);
      return true;
    } catch (error) {
      setEditError(authoredNameError(error,language)??`${language === 'ru' ? 'Путь не изменён' : 'Path unchanged'}: ${lakeSourceError(error)??roadErrorText(error instanceof Error ? error.message : '')}`);
      return false;
    }
  };
  const notesForSurvivingHexes = (map: Pick<MapSnapshot, 'regions' | 'hexTerrainByKey'>) => {
    const keys = actualHexKeys(map);
    return Object.fromEntries(Object.entries(notesMapRef.current).filter(([key]) => keys.has(key)));
  };
  const removedNoteKeys = (notes: Record<string, string>) => Object.keys(notesMapRef.current).filter(key => !(key in notes));
  const undoMap = () => {
    updateObstacleDraft(null); setSelectedObstacleId(null);
    if (mutationBlocked() || !undoHistoryRef.current.length) return;
    const currentUndo = undoHistoryRef.current;
    const transaction = currentUndo[currentUndo.length - 1];
    applyDocument(transaction.before);
    setUndoHistory(currentUndo.slice(0,-1)); setRedoHistory(current => [...current, transaction]);
  };
  const redoMap = () => {
    updateObstacleDraft(null); setSelectedObstacleId(null);
    if (mutationBlocked() || !redoHistoryRef.current.length) return;
    const currentRedo = redoHistoryRef.current;
    const transaction = currentRedo[currentRedo.length - 1];
    applyDocument(transaction.after);
    setRedoHistory(currentRedo.slice(0,-1)); setUndoHistory(current => [...current, transaction].slice(-100));
  };
  const tagCommandError=(error:unknown)=>error instanceof TagCapacityError
    ? language==='ru' ? (error.capacity==='owner'?'На объекте уже 64 тега. Карта не изменена.':'В этом тексте уже 8 языков. Карта не изменена.')
      : (error.capacity==='owner'?'This object already has 64 tags. Your map is unchanged.':'This text already has 8 languages. Your map is unchanged.')
    : language==='ru'?'Не удалось изменить тег. Карта не изменена.':'Could not change tag. Your map is unchanged.';
  const commitManualMap = (map: MapSnapshot, reconcileNames = true,permittedScopeRemovals:GeometryScopeRemovalIntent={}) => {
    try {
      // Preserve a settlement label before the type ceases to enumerate it.
      const nextEntities=new Set(getToponymEntities(map.regions,map.rivers,map.hexTerrainByKey).map(e=>e.key));
      const poiLive=poiNameLocators(map),authored={...map.editorNames};
      for(const [key,name]of Object.entries(map.toponyms)){if(key.startsWith('settlement:')&&!nextEntities.has(key)){const owner='poi:'+key.slice(11);if(poiLive.has(owner)&&!Object.prototype.hasOwnProperty.call(authored,owner))authored[owner]={en:name.en,ru:name.ru};}}
      map={...map,editorNames:authored};
      // Prepare every clone before the first history/revision/state write.
      map={...map,tags:reconcileTags(map.tags??emptyTags(),map,captureMap(),generationRef.current.masterSeed,generationMode==='mythic')};
      if(map.knave){const losses=knaveLosses(map.knave,knaveMapContext(map));
        if(losses.length){if(!window.confirm(language==='ru'?`Изменение удалит содержимое точек и данные проходимости/обнаружения Knave (${losses.length}). Отмена вернёт их.`:`This edit removes Knave point content and terrain/discovery data (${losses.length}). Undo can restore it.`))return false;
          const layer=structuredClone(map.knave);for(const loss of losses){dropKnaveLoss(layer,loss);}map={...map,knave:layer};}}
      map=prepareSourceTransition(captureMap(),map,new Map(),permittedScopeRemovals,generationMode);
      checkedRiverMap(map);
      validateAcceptedLakeShores(map);
      const prepared = structuredClone({ ...map, toponyms: reconcileNames ? synchronizeToponyms(map.toponyms,
        getToponymEntities(map.regions, map.rivers, map.hexTerrainByKey), map.toponymSeed) : map.toponyms });
      const before = captureDocument(), after = { ...before, map: prepared };
      recordTransaction(before, after); applyExactMap(prepared); closeEditors();
      return true;
    } catch (error) {
      setEditError(lakeSourceError(error)??geometryCommandError(error,language)??authoredNameError(error,language)??(error instanceof PoiMoveError?(language==='ru'?'Изменение удалит авторское имя POI. Сначала очистите его явно. Карта не изменена.':'The edit would remove an authored POI name. Clear it explicitly first. Your map is unchanged.'):error instanceof TagCapacityError?tagCommandError(error):language === 'ru' ? 'Не удалось изменить значение. Карта не изменена.' : 'Could not change the value. Your map is unchanged.'));
      return false;
    }
  };
  const riverCommandError=(error:unknown)=>{
    const geography=geometryCommandError(error,language);if(geography)return geography;
    const authored=authoredNameError(error,language);if(authored)return authored;
    const reason=error instanceof Error?error.message:'';
    if(reason==='delta_mouth_occupied')return language==='ru'?'Выберите отдельное свободное устье у моря.':'Choose a separate, unused mouth by the sea.';
    if(reason==='delta_parent_conflict')return language==='ru'?'У основной реки должно быть морское устье с полноводностью не ниже 4 и свободное место для рукава.':'The main river needs a sea mouth with fullness of at least 4 and room for another arm.';
    if(reason==='delta_geometry_conflict')return language==='ru'?'Выберите свободную развилку у устья и одно ребро к морю.':'Choose a free fork near the mouth and one edge to the sea.';
    const rules:[string,string,string][]=[['CYCLE','Русло создаёт замкнутый цикл.','The route creates a directed cycle.'],['RIV-007','Сухопутный исток должен иметь полноводность 1.','A dry source must have fullness 1.'],['RIV-005','Полноводность в месте слияния несовместима с притоками.','Fullness at the confluence conflicts with its tributaries.'],['RIV-008','Площадь озера недостаточна для этого истока.','The lake is too small for this source.'],['RIV-009','Площадь озера не выдерживает разницу входа и выхода.','The lake cannot support this inflow/outflow difference.'],['RIV-010','Площадь озера недостаточна для закрытого устья.','The lake is too small for this closed mouth.'],['RIV-006','Недопустимый исток, устье или разветвление; море не может быть истоком.','Invalid source, mouth or split; the sea cannot be a source.'],['owner','Регион владельца не прилегает к ребру.','The owner region does not adjoin the edge.'],['unknown_fixed_river_fullness','Неоднозначная полноводность старого участка.','The old reach has ambiguous fullness.']];
    const rule=rules.find(r=>reason.includes(r[0]));if(rule)return rule[language==='ru'?1:2];
    return language==='ru'?(reason.includes('solver_limit')?'Проверка слишком сложна; упростите русло.':reason.includes('crossing_kind_required')?'Брод стал слишком глубоким. Выберите мост или переправу.':reason.includes('delta_')?'Рукав дельты несовместим с этим изменением.':reason.includes('ineligible_')?'Ручная отметка конфликтует с изменением. Выберите «Авто» или «Нет».':reason.includes('solver_unsatisfiable')?'Полноводность несовместима с соседними участками или размером озера.':'Реку не удалось изменить. Карта не изменена.')
      :(reason.includes('solver_limit')?'Validation is too complex; simplify the route.':reason.includes('crossing_kind_required')?'The ford is too deep. Choose a bridge or ferry.':reason.includes('delta_')?'A delta arm conflicts with this change.':reason.includes('ineligible_')?'A manual feature conflicts with this change. Choose Auto or Off.':reason.includes('solver_unsatisfiable')?'Fullness conflicts with neighbouring reaches or lake area.':'Could not change the river. Your map is unchanged.');
  };
  const editRiverDocument=(edit:RiverEdit,options:RiverEditOptions={},expectedRevision=renderedDocumentRevision,expectedDraft?:RiverDraft,expectedPreview?:RiverCommandPreview):boolean=>{
    if(regionDraftRef.current||waterDraftRef.current||expectedRevision!==documentRevision.current||obstacleDraftRef.current||notesComposingRef.current
      ||(expectedPreview?riverCommandPreviewRef.current!==expectedPreview:!!riverCommandPreviewRef.current)
      ||(expectedDraft||expectedPreview?(expectedDraft?riverDraftRef.current!==expectedDraft||expectedDraft.revision!==documentRevision.current:!!riverDraftRef.current)||roadDraftRef.current||documentBusy()||dirtyNameDraft():mutationBlocked(false)))return false;
    try{
      const original=captureMap(),plan=prepareRiverMapEdit(original,edit,options);
      if(plan.map===original)return true;
      if(plan.confirmationRequired&&!options.confirmed){setEditError(language==='ru'?'Подтвердите изменение реки и её зависимостей.':'Confirm the river change and its dependencies.');return false;}
      finishNotesGroup();return commitManualMap(plan.map,true,plan.permittedScopeRemovals);
    }catch(error){setEditError(riverCommandError(error));return false;}
  };
  const requestRiverCommand=(edit:RiverEdit,options:RiverEditOptions={},draft?:RiverDraft):boolean=>{
    if(regionDraftRef.current||waterDraftRef.current||notesComposingRef.current||obstacleDraftRef.current||documentBusy()||(draft?riverDraftRef.current!==draft:mutationBlocked(false)))return false;
    try{
      const plan=prepareRiverMapEdit(captureMap(),edit,options,true);
      if(plan.unresolvedCrossings.length||plan.unresolvedFeatures.length||plan.confirmationRequired){
        updateRiverPreview({edit,options,revision:documentRevision.current,draft});setEditError(null);setIsSidePanelCollapsed(false);return false;
      }
      return editRiverDocument(edit,options,documentRevision.current,draft);
    }catch(error){
      const subject=edit.type==='create'?undefined:rivers.find(r=>r.id===edit.riverId),keys=new Set(subject?.vertexPath.map(v=>v.key));
      const related=subject?rivers.filter(r=>r.id!==subject.id&&r.vertexPath.some(v=>keys.has(v.key))):[];
      setEditError(riverCommandError(error)+(related.length?` ${language==='ru'?'Связанные реки':'Connected rivers'}: ${related.map(r=>`${riverLabel(r.id)} (${riverPlace(r)})`).join('; ')}`:''));return false;
    }
  };
  const confirmRiverCommand=(expected:RiverCommandPreview|null=riverCommandPreview)=>{
    const preview=riverCommandPreviewRef.current;
    if(!preview||preview!==expected||preview.revision!==documentRevision.current||documentBusy())return false;
    try{
      const plan=prepareRiverMapEdit(captureMap(),preview.edit,preview.options,true);
      if(plan.unresolvedCrossings.length||plan.unresolvedFeatures.length)return false;
      if(!editRiverDocument(preview.edit,{...preview.options,confirmed:true},preview.revision,preview.draft,preview))return false;
      if(preview.draft)updateRiverDraft(null);updateRiverPreview(null);
      return true;
    }catch(error){setEditError(riverCommandError(error));return false;}
  };
  const cancelRiverCommand=(expected:RiverCommandPreview|null=riverCommandPreview)=>{
    if(riverCommandPreviewRef.current!==expected)return false;
    updateRiverPreview(null);setEditError(null);
    const id=expected?.edit.type==='create'?undefined:expected?.edit.riverId;
    if(typeof document!=='undefined')setTimeout(()=>document.querySelector<HTMLButtonElement>(id?`[data-river-choice="${id}"]`:'[data-add-river]')?.focus(),0);
    return true;
  };
  const editRiverFeatures=(edits:FeatureEdit[],expectedRevision=renderedDocumentRevision):boolean=>{
    if(expectedRevision!==documentRevision.current||mutationBlocked(false)||obstacleDraftRef.current)return false;
    try{
      const map=checkedRiverMap(captureMap()),features=resolveRiverFeatureEdits(map.riverFeatures,edits,map.rivers,riverFeatureEligibility(map.rivers,map.regions,map.hexTerrainByKey,map.crossings));
      if(features===map.riverFeatures)return true;
      finishNotesGroup();return commitManualMap({...map,riverFeatures:features},false);
    }catch(error){setEditError(riverCommandError(error));return false;}
  };
  const waterKindLabel=(kind:WaterKind)=>language==='ru'?({land:'Суша',lake:'Озеро',sea:'Море'}[kind]):({land:'Land',lake:'Lake',sea:'Sea'}[kind]);
  const waterName=(key:string)=>editorNames[key]?.[language]??toponyms[key]?.[language]??(language==='ru'?'Без названия':'Unnamed');
  const waterCommandError=(error:unknown)=>{
    const geography=geometryCommandError(error,language);if(geography)return geography;
    const authored=authoredNameError(error,language);if(authored)return authored;
    const ru=language==='ru',end=ru?' Карта не изменена.':' Your map is unchanged.';
    if(!(error instanceof WaterEditError))return (error instanceof TagCapacityError?tagCommandError(error):ru?'Не удалось подготовить изменение воды.':'Could not prepare the water edit.')+end;
    const [first,second]=error.details;
    if(error.code.startsWith('sea_'))return (error.code==='sea_name_choice'?(ru?'Именованное море изменяет состав. Сначала разрешите разделение/слияние вручную.':'A named sea changes identity. Resolve its split or merge with the water editor first.'):(ru?'Не удалось проверить идентичность моря. Обновите выбор клеток или проверьте сохранение.':'Sea identity could not be validated. Update the cell choices or check the save.'))+end;
    const message:Record<string,string>={
      coordinate:ru?'Некорректные координаты клетки.':'Invalid cell coordinates.',unregistered:ru?'Эта клетка ещё не создана.':'This cell has not been created.',kind:ru?'Выберите сушу, озеро или море.':'Choose land, lake or sea.',
      protected_region_hex:ru?`Здесь центр или опорный гекс региона «${waterName(`region:${first}`)}» (${second}). Измените выделение.`:`This is the centre or anchor of region “${waterName(`region:${first}`)}” (${second}). Change the selection.`,
      sea_minimum:ru?'Морю нужны хотя бы две соседние клетки. Добавьте клетку или выберите озеро.':'The sea needs at least two adjacent cells. Add a cell or choose a lake.',
      no_region:ru?'У возвращаемой воды нет соседнего региона. Сначала создайте соседний регион.':'The reclaimed water has no adjacent region. Create an adjacent region first.',
      region_choice:ru?'Выберите соседний регион для возвращаемой воды.':'Choose an adjacent region for reclaimed water.',
      legacy_disconnected_lake:ru?`Озеро «${waterName(`lake:${first}`)}» уже имеет несвязные части. Эта правка неоднозначна; выберите другой водоём.`:`Lake “${waterName(`lake:${first}`)}” already has disconnected parts. This edit is ambiguous; choose another body.`,
      road_water:ru?`Дорога / тропа ${first}, гекс ${second}, окажется под водой. Измените выделение или сначала измените путь.`:`Road / trail ${first} at ${second} would be underwater. Change the selection or edit the path first.`,
      road_end:ru?`Путь ${first} потеряет назначение или выход у ${second}. Сначала измените путь.`:`Path ${first} would lose its destination or exit at ${second}. Edit the path first.`,
      lake_overflow:ru?'Невозможно выделить новый ID озера.':'No new lake ID is available.',lake_counter:ru?'Некорректный счётчик озёр.':'Invalid lake counter.',
      river_unverified:ru?`Не удалось подтвердить полноводность или геометрию реки «${waterName(`river:${first}`)}». Сначала исправьте реку.`:`Fullness or geometry of river “${waterName(`river:${first}`)}” could not be verified. Edit the river first.`,
      biome_boundary:ru?`Регион «${waterName(`region:${first}`)}» несовместим с соседним «${waterName(`region:${second}`)}» по биому. Выберите другой регион или сначала измените биом.`:`Region “${waterName(`region:${first}`)}” conflicts with neighbour “${waterName(`region:${second}`)}” by biome. Choose another region or change its biome first.`,
      river_reentry:ru?`Река «${waterName(`river:${first}`)}» повторно войдёт в озеро «${waterName(`lake:${second}`)}». Измените берег или русло.`:`River “${waterName(`river:${first}`)}” would re-enter lake “${waterName(`lake:${second}`)}”. Change the shore or route.`,
      enclosed_sea:ru?'Замкнутый водоём должен быть озером.':'An enclosed body must be a lake.',
      crossing_kind:ru?'Выберите допустимый вид переправы; глубокий брод запрещён.':'Choose a valid crossing type; a deep ford is not allowed.',
      name_conflict:ru?'Новое имя изменило бы принятое название. Изменение отклонено.':'A new name would change an accepted name. The edit was rejected.'
    };
    if(error.code==='river_rule'){
      let description=riverCommandError(new Error(first));
      try{const d=JSON.parse(second) as {rivers:number[];lakes:{id:string;area:number;minimum:number|null;inputs:number[];outputs:number[]}[]};
        if(d.rivers.length)description+=` ${ru?'Реки':'Rivers'}: ${d.rivers.map(id=>{const r=rivers.find(r=>r.id===id),fs=[...new Set(r?.sectors.map(s=>s.fullness)??[])].sort((a,b)=>a-b);return `${waterName(`river:${id}`)} · F${fs.join('/')}`;}).join(', ')}.`;
        for(const l of d.lakes)description+=` ${l.id.startsWith('lake:')?waterName(l.id):(ru?'Устье':'Mouth')}: N=${l.area}, ${ru?'требуется':'required'} N≥${l.minimum??'?'}, F ${l.inputs.join('+')||'—'} → ${l.outputs.join('+')||'—'}.`;
      }catch{/* The primary domain reason remains available. */}
      return description+(ru?' Измените выделение либо сбросьте правку и измените реку.':' Change the selection, or reset this edit and change the river.')+end;
    }
    return (message[error.code]??(ru?'Недопустимое изменение воды.':'Invalid water edit.'))+end;
  };
  const regionCommandError=(error:unknown)=>{
    const authored=authoredNameError(error,language);if(authored)return authored;
    const ru=language==='ru',code=error instanceof RegionEditError?error.code:error instanceof Error?error.message.split(':')[0]:'';
    const unchanged=ru?' Карта не изменена.':' Your map is unchanged.';
    const regionName=(id:string)=>toponyms[`region:${id}`]?.[language]??`${ru?'Регион':'Region'} ${id}`;
    if(error instanceof RegionEditError&&code==='region_river_uphill'){
      const [from,fromHeight,to,toHeight,...riverKeys]=error.details;
      const label=(key:string)=>`${toponyms[key]?.[language]??(key.startsWith('river:')?(ru?'Река':'River'):(ru?'Регион':'Region'))} (#${key.split(':')[1]})`;
      const rivers=riverKeys.map(label).join(', '),transition=`${label(from)} → ${label(to)}, ${ru?'уровни':'levels'} ${fromHeight} → ${toHeight}`;
      return `${rivers}: ${transition}. ${ru?'Течение вверх недопустимо.':'Uphill flow is not allowed.'}`+unchanged
        +(ru?' Выберите другую высоту или измените реку отдельным действием.':' Choose another height or edit the river as a separate action.');
    }
    if(error instanceof RegionEditError&&code==='road_minimum'){
      const [id,count,minimum]=error.details;
      return (ru?`${regionName(id)}: дорог ${count}, требуется ${minimum}. Сначала добавьте дорогу отдельным действием.`
        :`${regionName(id)}: ${count} roads, ${minimum} required. Add a road as a separate action first.`)+unchanged;
    }
    const messages:Record<string,[string,string]>={
      height_biome:['Выберите базовую местность той же высоты.','Choose base terrain at the selected height.'],
      biome_compatibility:['Местность несовместима с соседним регионом.','Terrain is incompatible with a neighboring region.'],
      protected_center:['Центральный гекс нельзя передать.','The center hex cannot be transferred.'],
      protected_anchor:['Якорный гекс нельзя передать.','The anchor hex cannot be transferred.'],
      disconnected_region:['Перенос разорвёт регион на части.','The transfer would disconnect a region.'],
      empty_region:['Регион должен сохранить хотя бы один гекс.','A region must keep at least one hex.'],
      target_not_adjacent:['Нужен регион с общей стороной гекса.','Choose a region sharing a side of this hex.'],
      kingdom_membership_change:['Оба региона должны принадлежать одному королевству.','Both regions must belong to the same kingdom.'],
      outside_kingdom_area:['Регион должен пересекать область своего королевства.','The region must intersect its kingdom area.'],
      identity_conflict:['У получателя уже есть имя или теги этой точки.','The destination already has a name or tags for this point.'],
      road_minimum:['Сначала добавьте недостающую дорогу отдельным действием.','Add the missing road as a separate action first.'],
      crossing_conflict:['Изменение потребовало бы изменить переправы. Сначала исправьте пересечение отдельным действием.','The edit would require changing crossings. Fix the intersection separately first.'],
      river_marker:['Ручная отметка реки конфликтует с изменением.','A manual river marker conflicts with the edit.'],
      region_river_uphill:['Изменение направит реку вверх по рельефу.','The edit would make a river flow uphill.'],
      river_owner:['Нельзя сохранить владельца или полноводность указанной реки. Сначала исправьте реку отдельным действием.','The named river owner or fullness cannot be preserved. Edit the river separately first.'],
      river_rule:['Нельзя сохранить гидрологические правила указанных рек. Сначала измените реку отдельным действием.','The named rivers cannot preserve their hydrology rules. Edit the river separately first.'],
      region_river_owner_conflict:['Не удалось сохранить принадлежность речного ребра.','The river edge owner cannot be preserved.']
    };
    return (messages[code]?.[ru?0:1]??(ru?'Изменение конфликтует с данными региона или реки.':'The edit conflicts with region or river data.'))
      +(error instanceof RegionEditError&&error.details.length?` (${error.details.slice(0,3).map((value,i)=>{
        const regional=['biome_compatibility','protected_center','protected_anchor','disconnected_region','empty_region','kingdom_membership_change','outside_kingdom_area'];
        return regional.includes(code)&&/^\d+$/.test(value)&&(i===0||code==='biome_compatibility'||code==='kingdom_membership_change')?regionName(value):toponyms[value]?.[language]??value;
      }).join('; ')})`:'')+unchanged;
  };
  const resetRegionDraft=(expected=regionDraft)=>{
    if(regionDraftRef.current!==expected)return false;updateRegionDraft(null);setEditError(null);return true;
  };
  const currentRegionDraft=(expected:RegionDraft|null):expected is RegionDraft=>{
    if(!expected||regionDraftRef.current!==expected)return false;
    if(expected.revision!==documentRevision.current){updateRegionDraft(null);setEditError(language==='ru'?'Карта изменилась. Выберите значение заново.':'The map changed. Select the value again.');return false;}
    return true;
  };
  const startRegionDraft=(type:RegionEdit['type'])=>{
    if(!editMode||!selectedRegion||!selectedHexKey||notesSelectionRef.current!==selectedHexKey||notesComposingRef.current||obstacleDraftRef.current||!finishInlineName()||mutationBlocked())return false;
    closeEditors();
    const edit:RegionEdit=type==='region_height'?{type,regionId:selectedRegion.id,heightLevel:selectedRegion.heightLevel,biomeId:selectedRegion.biomeId}
      :{type,hexKey:selectedHexKey,fromRegionId:selectedRegion.id,toRegionId:selectedRegion.id};
    updateRegionDraft({id:++regionDraftSerial.current,revision:documentRevision.current,originKey:selectedHexKey,edit});return true;
  };
  const changeRegionDraft=(expected:RegionDraft,edit:RegionEdit)=>{
    if(!currentRegionDraft(expected)||documentBusy()||edit.type!==expected.edit.type)return false;
    if(edit.type==='region_height'&&expected.edit.type==='region_height'&&edit.regionId!==expected.edit.regionId
      ||edit.type==='transfer_hex'&&expected.edit.type==='transfer_hex'&&(edit.hexKey!==expected.edit.hexKey||edit.fromRegionId!==expected.edit.fromRegionId))return false;
    const original=regions.find(r=>r.id===(edit.type==='region_height'?edit.regionId:edit.fromRegionId));
    if(edit.type==='transfer_hex'&&edit.toRegionId===edit.fromRegionId||edit.type==='region_height'&&original?.heightLevel===edit.heightLevel&&original.biomeId===edit.biomeId)return resetRegionDraft(expected);
    updateRegionDraft({...expected,edit,ambiguousRegionIds:[]});setEditError(null);return true;
  };
  const finishRegionDraft=(expected=regionDraft):boolean=>{
    const draft=regionDraftRef.current;if(!draft)return !expected;
    if(draft!==expected||!currentRegionDraft(draft)||documentBusy()||notesComposingRef.current||dirtyNameDraft())return false;
    if(draft.ambiguousRegionIds?.length){setEditError(language==='ru'?'Здесь несколько целей. Выберите регион в списке.':'Several targets overlap here. Choose a region from the list.');return false;}
    try{
      const original=captureMap(),map=prepareRegionMapEdit(original,draft.edit);
      if(map===original){resetRegionDraft(draft);return true;}
      const before=copyDocument(captureDocument()),after=copyDocument({...captureDocument(),map});
      const scene=validateAcceptedLakeShores(after.map);
      assertHexcrawlSaveData(createSaveData(after));
      recordTransaction(before,after,scene?{preparedScene:scene}:undefined);applyPreparedDocument(after);return true;
    }catch(error){setEditError(lakeSourceError(error)??regionCommandError(error));return false;}
  };
  const resetWaterDraft=(expected:WaterDraft|null=waterDraft)=>{
    if(waterDraftRef.current!==expected)return false;updateWaterDraft(null);setEditError(null);return true;
  };
  const startWaterDraft=(target:WaterKind,key=selectedHexKey)=>{
    if(!editMode||!key||notesComposingRef.current||obstacleDraftRef.current||!finishInlineName()||mutationBlocked())return false;
    if(!actualHexKeys(captureMap()).has(key))return false;
    finishNotesGroup();clearNotesDraft();closeEditors();setSelectedRoadPair(null);setSelectedRoadTarget(null);setConfirmRoadRemoval(null);
    updateWaterDraft({id:++waterDraftSerial.current,revision:documentRevision.current,originKey:key,edit:{target,hexKeys:[key]},options:{},preview:false});return true;
  };
  const changeWaterDraft=(expected:WaterDraft,patch:Partial<Pick<WaterDraft,'edit'|'options'|'preview'>>)=>{
    if(waterDraftRef.current!==expected||expected.revision!==documentRevision.current||documentBusy())return false;
    updateWaterDraft({...expected,...patch});setEditError(null);return true;
  };
  const toggleWaterHex=(key:string,expected:WaterDraft|null=waterDraftRef.current)=>{
    if(!expected||waterDraftRef.current!==expected||expected.revision!==documentRevision.current||documentBusy()||!actualHexKeys(captureMap()).has(key))return false;
    const keys=expected.edit.hexKeys.includes(key)?expected.edit.hexKeys.filter(k=>k!==key):[...expected.edit.hexKeys,key];
    return changeWaterDraft(expected,{edit:{target:expected.edit.target,hexKeys:keys},options:{},preview:false});
  };
  const selectWholeWaterBody=(expected:WaterDraft|null=waterDraft)=>{
    if(!expected||waterDraftRef.current!==expected)return false;
    const keys=connectedWaterBody(hexTerrainByKey,expected.originKey);
    return !!keys.length&&changeWaterDraft(expected,{edit:{target:expected.edit.target,hexKeys:[...new Set([...expected.edit.hexKeys,...keys])]},options:{},preview:false});
  };
  const finishWaterDraft=(expected:WaterDraft|null=waterDraft,confirmed=false):boolean=>{
    const draft=waterDraftRef.current;if(!draft)return !expected;
    if(draft!==expected)return false;
    if(draft.revision!==documentRevision.current){updateWaterDraft(null);setEditError(language==='ru'?'Карта изменилась. Выберите клетки заново.':'The map changed. Select cells again.');return false;}
    if(documentBusy()||notesComposingRef.current||dirtyNameDraft())return false;
    try{
      const original=captureMap(),plan=prepareWaterMapEdit(original,draft.edit,draft.options);
      if(plan.map===original){updateWaterDraft(null);setEditError(null);return true;}
      if(plan.sea.unresolved.length||plan.geometry.unresolved.length||plan.unresolvedLosses.length||plan.unresolvedFeatures.length||plan.unresolvedCrossings.length||plan.confirmationRequired&&!confirmed){
        updateWaterDraft({...draft,preview:true});setEditError(null);setIsSidePanelCollapsed(false);return false;
      }
      // Both full snapshots, validation and all allocation are ready before any setter.
      const before=copyDocument(captureDocument()),after=copyDocument({...captureDocument(),map:plan.map});
      const scene=validateAcceptedLakeShores(after.map);
      recordTransaction(before,after,scene?{preparedScene:scene}:undefined);applyPreparedDocument(after);return true;
    }catch(error){
      if(!(error instanceof WaterEditError)&&!(error instanceof TagCapacityError)){
        // Retain the original cause/stack without attaching map or authored data.
        try{console.error('Water edit preparation failed',error);}catch{/* Diagnostics must not interrupt the atomic refusal. */}
      }
      updateWaterDraft({...draft,preview:true});setEditError(lakeSourceError(error)??waterCommandError(error));return false;
    }
  };
  const prepareGeneratedDocument = (checkpoint: MapSnapshot, map: MapSnapshot,
    backup?: GenerationBackup, lakeRegions:readonly Region[] = []) => {
    const starter = lakeRegions[0];
    if (crowsActive && !kingdomJob && starter &&
        !map.crowsSettlements?.starterGranted && hasCentralPoi(starter) &&
        waterKindAt(map.hexTerrainByKey, hexKey(starter.centerHex)) === 'land' &&
        poiNameLocators(map).has(`poi:${starter.id}:${hexKey(starter.centerHex)}`)) {
      const owner = `poi:${starter.id}:${hexKey(starter.centerHex)}`;
      const regions = map.regions.map(region => region.id === starter.id ? {...region,centralPoiKind:'village' as const} : region);
      const village = starterCrowsSettlement(map.generation.masterSeed, starter.id, starter.centerHex);
      map = {...map,regions,crowsSettlements:{starterGranted:true,byPoi:{...map.crowsSettlements?.byPoi,[owner]:village}},
        toponyms:synchronizeToponyms(map.toponyms,getToponymEntities(regions,map.rivers,map.hexTerrainByKey),map.toponymSeed)};
    }
    if (crowsActive && !kingdomJob) {
      const beforeIds = new Set(checkpoint.regions.map(region => region.id));
      const generated = map.regions.filter(region => !beforeIds.has(region.id));
      const layer = map.crowsSettlements ?? EMPTY_CROWS_SETTLEMENTS;
      const byPoi = {...layer.byPoi}, standaloneByPoi = {...layer.standaloneByPoi};
      const kindFor = crowsLandPoiKinds(map);
      for (const region of generated) {
        const points = hasCentralPoi(region) ? [region.centerHex,...region.pointsOfInterest] : region.pointsOfInterest;
        for (const point of points) {
          const owner = `poi:${region.id}:${hexKey(point)}`;
          if (byPoi[owner] || standaloneByPoi[owner]) continue;
          const kind = kindFor(owner);
          if (!kind) continue;
          const result = rollCrowsPoint(kind,map.generation.masterSeed,region.id,point,
            region.biomeLandType === 'settled',isCrowsStructureSite(kind) && hexHasRoadSegment(point,map.roads));
          if (result.settlement) byPoi[owner] = result.settlement;
          if (result.building) standaloneByPoi[owner] = result.building;
        }
      }
      map = {...map,crowsSettlements:{...layer,byPoi,standaloneByPoi}};
    }
    if(map.knave&&knaveEnabledRef.current&&!kingdomJob&&generationMode==='classic'){
      let catalog:KnaveCatalog;try{catalog=knaveGenerationCatalog();}catch{throw Error(language==='ru'?'Не удалось загрузить данные Knave 2e. Карта не изменена.':'Knave 2e data could not be loaded. Your map is unchanged.');}
      map=prepareKnaveGeneratedMap(map,catalog,poiNameLocators(checkpoint));
    }
    if(generationMode==='classic'&&!kingdomJob)map=reconcilePoiMetadata(checkpoint,map);
    map=retainCrowsSettlements(map);
    if (map.crowsEnvironmentByHex) map={...map,crowsEnvironmentByHex:retainedCrowsEnvironment(map)};
    const sea=prepareSeaIdentity(captureMap(),map.hexTerrainByKey);
    if(sea.unresolved.length)throw new WaterEditError('sea_name_choice',...sea.unresolved.map(c=>c.key));
    for(const id of sea.removedSeaIds){const pair=map.editorNames[`sea:${id}`];if(pair)throw new AuthoredNameConflict(`sea:${id}`,pair);}
    map.seas=sea.seas;map.nextSeaId=sea.nextSeaId;
    if (!kingdomJob) backup ??= activeGenerationBackup.current ?? undefined;
    const originalFine=backup?.fineRegeneration;
    const accepted=originalFine&&projectOneMile(oneMileSources(map),originalFine.grid.origin);
    const smallLakes=accepted&&originalFine.smallLakes?.lakes.length
      ?prepareSmallLakeSupport(originalFine.smallLakes,accepted)
      :undefined;
    let fineLost:string[]=[];
    if(originalFine&&accepted){
      const {edits,losses}=prepareFineCellLoss(originalFine.fineCellEdits??{},accepted,true);
      fineLost=[...losses];
      const layer={...originalFine,fineCellEdits:edits,...(smallLakes?{smallLakes:smallLakes.layer}:{})};
      if(layer.selectedCell&&!accepted.some(row=>isSameHex(row.cell,layer.selectedCell!))){delete layer.selectedCell;delete layer.selectedWorldPoint;}
      const candidate={...map,physicalGrid:layer};
      const previousRegions = backup?.map.regions;
      const replacedRegion = pendingRegen?.options.mode==='classic' && previousRegions
        ? previousRegions[previousRegions.length - 1]
        : undefined;
      const routeReplacement = replacedRegion && backup
        ? {previousRoads:backup.map.roads,replacedHexKeys:new Set(replacedRegion.hexes.map(hexKey))}
        : undefined;
      if(originalFine.geometryRefinement){
        map=prepareSourceTransition(backup!.map,candidate,undefined,undefined,undefined,routeReplacement);
      }else{
        const retainedOwners=new Set(backup?.fineRetainedPoiOwners??[]);
        if(originalFine.poiFootprints.some(fp=>fp.legacyRef&&!retainedOwners.has(fp.legacyRef)&&['manual_size','measured_polygon'].includes(fp.extent.kind)))throw Error('Regeneration would replace authored POI geometry; explicit adaptation required');
        const live=poiNameLocators(candidate,true);
        const removed=new Map<string,string|null>(Object.keys(layer.poiIdentities?.byLegacyRef??{}).filter(alias=>!retainedOwners.has(alias)||!live.has(alias)).map(alias=>[alias,null]));
        map={...candidate,physicalGrid:reconcileDetailGeography(candidate,detailMapRiverGeometry(candidate,layer.grid.origin),removed,routeReplacement)};
      }
    }else if(map.physicalGrid?.geometryRefinement){
      map=prepareSourceTransition(checkpoint.physicalGrid?.geometryRefinement?checkpoint:captureMap(),map);
    }else if(map.physicalGrid){const state=reconcileDetailGeography(map,detailMapRiverGeometry(map,map.physicalGrid.grid.origin));map={...map,physicalGrid:state};}
    let preparedScene:Detail1State|undefined;
    if((lakeRegions.length||map.physicalGrid?.smallLakes?.lakes.length)&&(!kingdomJob||backup)){
      const prepared=prepareGeneratedSmallLakes(backup?.map??checkpoint,map,lakeRegions);
      map=prepared.map;
      preparedScene=prepared.scene??undefined;
    }
    const fineTarget=fineGenerationTargetRef.current;
    if(map.physicalGrid&&fineTarget&&projectOneMile(oneMileSources(map),map.physicalGrid.grid.origin).some(row=>isSameHex(row.cell,fineTarget.cell)))map={...map,physicalGrid:{...map.physicalGrid,selectedCell:fineTarget.cell,selectedWorldPoint:fineTarget.point}};
    checkedRiverMap(map);
    assertGeneratedIds(map);
    return {map,backup,preparedScene,fineLost};
  };

  const recordGenerated = (checkpoint: MapSnapshot, proposed: MapSnapshot, selection: AxialHex,
    backup?: GenerationBackup, checkpoints = history, lakeRegions:readonly Region[] = [],
    prepared = prepareGeneratedDocument(checkpoint, proposed, backup, lakeRegions)) => {
    const {map,preparedScene,fineLost} = prepared;
    backup = prepared.backup;
    if (kingdomJob && !backup) {
      setHistory(current => [...current, structuredClone(checkpoint)]);
      updateSeaIdentity(map);updatePhysicalGrid(map.physicalGrid);return map;
    } // Internal kingdom steps form one transaction at finish.
    const before = backup?.document ?? { ...captureDocument(), map: { ...captureMap(), generation: cloneGenerationState(checkpoint.generation) } };
    const notes = before.map.gmNotesByHexKey ?? gmNotesByHexKey;
    const keys = actualHexKeys(map), missing = Object.keys(notes).filter(key => !keys.has(key));
    if (missing.length) throw new NotesLossConflict(missing);
    map.tags=reconcileTags(map.tags??emptyTags(),map,checkpoint,generationRef.current.masterSeed,generationMode==='mythic'||!!kingdomJob);
    map.gmNotesByHexKey = {...notes};
    const lossMessages=[...(backup?.checkpointWarnings??[])];
    if(fineLost.length)lossMessages.push(language==='ru'?`Будут удалены локальные правки одномильных гексов (${fineLost.length}): ${fineLost.join('; ')}.`:`Local one-mile edits will be removed (${fineLost.length}): ${fineLost.join('; ')}.`);
    if(lossMessages.length){
      lossMessages.push(language==='ru'?'«Отменить» восстановит прежнюю карту. Продолжить?':'Undo restores the previous map. Continue?');
      if(!window.confirm(lossMessages.join('\n')))throw new FineRegenerationCancelled();
    }
    const savedCheckpoint: GenerationCheckpoint = structuredClone(withLegacySeas(checkpoint));
    // The reroll starts from a temporary map with its detailed grid detached.
    // Keep the grid from before the region was first added, even across repeated rerolls.
    const replaced = before.generationHistory[checkpoints.length];
    if (replaced) {
      savedCheckpoint.physicalGrid = structuredClone(replaced.physicalGrid);
      // The temporary Classic map carries current exterior edits. Keep the
      // original pre-addition state for Delete Last Region.
      if (generationMode === 'classic' && !kingdomJob) {
        savedCheckpoint.biomeOverrideByHexKey = new Map(replaced.biomeOverrideByHexKey);
        savedCheckpoint.regions = structuredClone(replaced.regions);
        savedCheckpoint.roads = cloneRoads(replaced.roads);
        savedCheckpoint.nextRoadId = replaced.nextRoadId;
        savedCheckpoint.crossings = structuredClone(replaced.crossings);
        savedCheckpoint.riverFeatures = structuredClone(replaced.riverFeatures);
        savedCheckpoint.rivers = structuredClone(replaced.rivers);
        savedCheckpoint.nextRiverId = replaced.nextRiverId;
        savedCheckpoint.editorNames = structuredClone(replaced.editorNames);
        savedCheckpoint.poiDiscovery = structuredClone(replaced.poiDiscovery);
        savedCheckpoint.vttPoiSourceIds = structuredClone(replaced.vttPoiSourceIds);
        savedCheckpoint.toponyms = structuredClone(replaced.toponyms);
      }
    }
    const lakesUnedited = !replaced || (replaced.generatedLakeLayer !== undefined &&
      JSON.stringify(replaced.generatedLakeLayer) === JSON.stringify(before.map.physicalGrid?.smallLakes));
    if (lakesUnedited && map.physicalGrid?.smallLakes) {
      savedCheckpoint.generatedLakeLayer = structuredClone(map.physicalGrid.smallLakes);
    }
    const generationHistory = [...checkpoints, savedCheckpoint];
    recordTransaction(before, { ...captureDocument(), map, selectedHex: selection, generationHistory }, {preparedScene});
    setHistory(generationHistory);
    fineGenerationTargetRef.current=null;updateSeaIdentity(map);updatePhysicalGrid(map.physicalGrid);discoveries.current=map.poiDiscovery??{};vttPoiSourceIds.current=map.vttPoiSourceIds??{};updateKnave(map.knave);updateCrowsSettlements(map.crowsSettlements);updateCrowsEnvironment(map.crowsEnvironmentByHex);updateTags(map.tags);updateNotesMap(map.gmNotesByHexKey);return map;
  };

  const mutateKnaveContent=(owner:string,part:'primary'|'trait'|'both')=>{
    if(mutationBlocked()||obstacleDraftRef.current||activeTagDraftKeys.current.size>0||notesEditorKey!==null)return false;
    const key=`knave:${owner}`,now=Date.now();
    if((tagLocks.current.get(key)??0)>now)return false;
    try{
      const map=captureMap(),layer=map.knave,facts=knaveFactsForMap(map).find(f=>f.owner===owner);
      if(!layer?.content||!facts)return false;
      const content=rerollKnaveContent(layer.content,knaveGenerationCatalog(),facts,generationRef.current.masterSeed,part),result=content.byPoi[owner];
      const regions=part==='trait'||!result.site?map.regions:map.regions.map(region=>{
        const prefix=`poi:${region.id}:`;if(!owner.startsWith(prefix))return region;
        const coord=owner.slice(prefix.length),central=!region.isTract&&!region.suppressCentralPoi&&hexKey(region.centerHex)===coord&&!!region.centralPoiKind;
        if(central)return {...region,centralPoiKind:result.category==='natural'?'natural_place' as const:result.category==='structure'?'structure' as const:'dungeon' as const};
        if(!isPoiKind(result.site!.representation))throw Error('knave_unknown_marker');
        return {...region,pointOfInterestKinds:{...region.pointOfInterestKinds,[coord]:result.site!.representation}};
      });
      if(!commitManualMap({...map,regions,knave:{...layer,content}},false))return false;
      tagLocks.current.set(key,now+350);
      setTagAnimations(current=>({...current,[key]:{key,slot:part==='primary'?0:part==='trait'?1:undefined,revision:content.rollCounters[owner].primary+content.rollCounters[owner].trait,expiresAt:now+350}}));
      const siteText=result.site?knaveResultText(result.site,result.site.table,language):'',traitText=knaveResultText(result.trait,'place_traits',language);
      setTagAnnouncement(part==='primary'?siteText:part==='trait'?traitText:`${siteText} · ${traitText}`);return true;
    }catch{setEditError(language==='ru'?'Не удалось перебросить результат Knave 2e: нет доступного совместимого выбора или данных. Карта не изменена.':'Could not reroll Knave 2e: no compatible choice or data is available. Your map is unchanged.');return false;}
  };
  const mutateTag=(owner:TagOwner,id:string,slot?:number,edit?:{index:number;text:string})=>{
    if(mutationBlocked()||obstacleDraftRef.current||!edit&&(activeTagDraftKeys.current.size>0||notesEditorKey!==null))return false;
    const key=tagKey(owner,id),now=Date.now();
    if((tagLocks.current.get(key)??0)>now||!tagOwners(captureMap()).has(ownerKey(owner)))return false;
    const def=mythicDefinitions[id],existing=findTag(tagsRef.current,owner,id);
    if(!def||(existing&&existing.definitionVersion!==def.version))return false;
    try{
      const next=edit?editTag(tagsRef.current,owner,id,edit.index,language,edit.text):rollTag(tagsRef.current,owner,def,generationRef.current.masterSeed,slot);
      if(!commitManualMap({...captureMap(),tags:next},false))return false;
      const result=findTag(next,owner,id)!;
      setTagAnnouncement(result.texts.map((_,i)=>localizedTagText(result,def,i,language)).join(' · '));
      if(!edit){tagLocks.current.set(key,now+350);setTagAnimations(current=>({...current,[key]:{key,slot,revision:result.revision,expiresAt:now+350}}));}
      return true;
    }catch(error){setEditError(tagCommandError(error));return false;}
  };
  const materialReadBlocked=()=>activeTagDraftCount>0||activeTagDraftKeys.current.size>0||!!nameDraftRef.current||notesEditorKey!==null||mutationBlocked(false)||!!obstacleDraftRef.current;
  const guardMaterialRead=(event:React.SyntheticEvent<HTMLDivElement>)=>{
    if((event.target as Element).closest('[data-myth-material]')&&materialReadBlocked()){
      event.preventDefault();event.stopPropagation();return true;
    }
    return false;
  };
  const renderTags=(owner:TagOwner,type:string)=>{
    const policy=tagPolicy(type),available=[...policy.automatic,...policy.optional].map(n=>'mb.'+n);
    const instances=tags.instances.filter(i=>ownerKey(i.owner)===ownerKey(owner));
    const ids=generationMode==='mythic'?[...new Set([...available,...instances.filter(i=>!mythicDefinitions[i.definitionId]).map(i=>i.definitionId)])]:[...new Set(instances.map(i=>i.definitionId))];
    const rows=ids.filter(id=>generationMode==='mythic'||findTag(tags,owner,id)).map(id=>{
      const def=mythicDefinitions[id],instance=findTag(tags,owner,id);
      return <TagRow key={`${tagKey(owner,id)}:${instance?.revision??0}`} owner={owner} definition={def} instance={instance} language={language} editMode={editMode} rollDisabled={activeTagDraftCount>0}
        materialContext={type==='myth'?{poiType:type,documentRevision:renderedDocumentRevision,disabled:materialReadBlocked()}:undefined}
        disabled={!!knaveDraft||!!poiDraft||!!regionDraft||isImporting||!!kingdomJob||!!pendingRegen||!!waterDraft||!!riverDraft||!!roadDraft||!!obstacleDraft||!!riverCommandPreview||!!roadFeatureResolution||dirtyNameDraft()||notesEditorKey!==null}
        animation={tagAnimations[tagKey(owner,id)]}
        onDraftChange={(active,token)=>notifyTagDraft(token,active)}
        onRoll={slot=>mutateTag(owner,id,slot)} onEdit={(index,text)=>mutateTag(owner,id,undefined,{index,text})}/>;
    });
    return generationMode==='mythic'?<>{rows}</>:rows.length?<details className="tag-mode"><summary>Mythic Bastionland</summary>{rows}</details>:null;
  };
  const fillMissingTags=()=>{if(mutationBlocked()||obstacleDraftRef.current)return;try{const next=fillMythicTags(tagsRef.current,captureMap(),generationRef.current.masterSeed);if(next!==tagsRef.current)commitManualMap({...captureMap(),tags:next},false);}catch(error){setEditError(tagCommandError(error));}};

  const captureGenerationBackup = (): GenerationBackup => ({
    map: structuredClone(captureMap()), history: [...history], selectedHex: selectedHex ? {...selectedHex} : null,
    document: copyDocument(captureDocument()), undo: undoHistory, redo: redoHistory
  });

  const restoreGenerationBackup = (backup: GenerationBackup) => {
    fineGenerationTargetRef.current=null;
    const map = withLegacySeas(backup.map);
    updatePhysicalGrid(map.physicalGrid);
    updateSeaIdentity(map);
    discoveries.current=map.poiDiscovery??{};vttPoiSourceIds.current=map.vttPoiSourceIds??{};updateKnave(map.knave);
    updateWorld(map.world);
    updateCrowsSettlements(map.crowsSettlements);
    updateCrowsEnvironment(retainedCrowsEnvironment(map));
    updateEditorNames(map.editorNames??{});
    setRiverFeatureOverrides(map.riverFeatures);setNextRiverId(map.nextRiverId);
    updateTags(map.tags??emptyTags());
    updateNotesMap({...map.gmNotesByHexKey}); clearNotesDraft();
    restoreGeneration(map.generation);
    setKingdoms(map.kingdoms ?? []);
    setObstacles(map.obstacles ?? []);
    setRegions(map.regions);
    setCandidateHexes(map.candidateHexes);
    setRivers(map.rivers);
    setRoads(map.roads);
    setCrossings(map.crossings);
    setHexTerrainByKey(map.hexTerrainByKey);
    setWaterPoiByKey(map.waterPoiByKey);
    setBiomeOverrideByHexKey(map.biomeOverrideByHexKey);
    setToponyms(map.toponyms);
    setToponymSeed(map.toponymSeed);
    setNextLakeId(map.nextLakeId);
    setNextRoadId(map.nextRoadId); setNextObstacleId(map.nextObstacleId ?? 1);
    setHistory(backup.history);
    setSelectedHex(backup.selectedHex);
    if (backup.document) {
      setGenerationMode(backup.document.generationMode); updateKnaveEnabled(backup.document.knaveEnabled??!!backup.document.map.knave); setCrowsEnabled(backup.document.crowsEnabled ?? false); setIsMapRotated(backup.document.isMapRotated);
      updateMapScale(backup.document.mapScale*(backup.document.map.physicalGrid?.viewStep??6)/((automaticFineSceneRef.current??physicalGridRef.current)?.viewStep??6));
    }
    if (backup.undo) setUndoHistory(backup.undo);
    if (backup.redo) setRedoHistory(backup.redo);
  };

  const reportGenerationFailure = (error: unknown, anchorHex: AxialHex, options: GenerationOptions, backup: GenerationBackup, context?: GenerationActionContext) => {
    restoreGenerationBackup(backup);
    if(error instanceof FineRegenerationCancelled){setGenerationError(null);return {success:false as const,diagnostic:generationLog.finish({...generationEvent(anchorHex,options,'constraint-rejection','fine_edit_loss_cancelled','rolled-back',context)})};}
    const seaConflict=error instanceof WaterEditError&&error.code.startsWith('sea_');
    const authored=authoredNameError(error,language);if(authored)setEditError(authored);else if(seaConflict)setEditError(waterCommandError(error));
    activeGenerationBefore.current = cloneGenerationState(backup.map.generation);
    const notesLossHexKeys = error instanceof NotesLossConflict ? [...error.hexKeys] : undefined;
    const diagnostic = generationLog.finish({
      ...generationEvent(anchorHex, options, notesLossHexKeys||authored||seaConflict||error instanceof RiverFeatureConflict ? 'constraint-rejection' : 'programming-error',
        notesLossHexKeys ? 'notes_loss_conflict' : seaConflict ? 'sea_identity_conflict' : authored ? 'authored_name_loss' : error instanceof RiverFeatureConflict ? 'river_feature_conflict' : String(error), 'rolled-back', context),
      ...(notesLossHexKeys ? { notesLossHexKeys } : {}),
      message: String(error),
      stack: error && typeof error === 'object' && 'stack' in error ? String(error.stack) : undefined
    });
    setGenerationError(diagnostic);
    return { success: false as const, diagnostic };
  };

  const safelyAddRegionToMap = (anchorHex: AxialHex, options: GenerationOptions = {}, rollback?: GenerationBackup, clickGeneration?: GenerationState) => {
    if (importInFlight.current) return { success: false as const, diagnostic: generationError! };
    const backup = rollback ?? captureGenerationBackup();
    activeGenerationBefore.current = cloneGenerationState(backup.map.generation);
    activeGenerationBackup.current = backup;
    setGenerationError(null);
    generationLog.begin();
    try {
      __profileBeginClick();
      const accepted = captureMap();
      if (options.mode !== 'mythic' || (options.targetSize ?? 12) > 5) setCoastNotice(null);
      const outcome = createEditorRegionCommand().buildRegion({
        accepted, checkpointGeneration: backup.map.generation, startingGeneration: clickGeneration,
        anchorHex, options, recoverSea: !kingdomJob, action: pendingRegen ? 'regenerate' : 'add',
        requireClassicCandidate: clickGeneration !== undefined
      });
      if (!outcome.success) {
        restoreGenerationBackup(backup);
        const diagnostic = generationLog.finish(generationEvent(anchorHex, options,
          'constraint-rejection', outcome.reason, 'rolled-back'));
        setGenerationError(diagnostic);
        return { success: false as const, diagnostic };
      }
      applyRegionProposal(outcome.proposal, anchorHex, options);
      return { success: true as const, fallbackReason: outcome.fallbackReason };
    } catch (error) {
      return reportGenerationFailure(error, anchorHex, options, backup);
    }
  };

  const startKingdom = (anchor: AxialHex, failureBackup?: GenerationBackup, context?: GenerationActionContext) => {
    if (importInFlight.current || kingdomInFlight.current || kingdomJob) return;
    kingdomInFlight.current = true;
    const backup = captureGenerationBackup();
    fineBusyViewRef.current=fineDisplay?.viewStep===1&&fineArtwork?{
      artwork:<OneMileArtwork {...fineArtwork.props} busy={true} onHover={()=>{}} onPick={()=>{}}/>,
      panel:<OneMilePanel {...finePanel.props} busy={true} canEdit={false}/>,
      width:displayMapWidth,height:displayMapHeight
    }:null;
    // An ordinary Mythic kingdom is accepted as a whole. Never bind new POI
    // footprints to its temporary paths; restore/reconcile only at final commit.
    // User action context outlives pendingRegen and every React render/tick.
    const actionContext = context ?? { action: failureBackup ? 'regenerate' : 'add', inputOptions: captureGenerationInputs() };
    try {
    if(backup.map.physicalGrid){backup.fineRegeneration=structuredClone(backup.map.physicalGrid);backup.fineRetainedPoiOwners=[...poiNameLocators(backup.map,true)];updatePhysicalGrid(undefined);}
      const id = Math.max(0,...kingdoms.map(k=>k.id))+1;
      if (!Number.isSafeInteger(id)) throw new SaveValidationError('map.kingdoms','ID overflow');
      const occupied = new Set([...allRegionHexes.map(hexKey), ...hexTerrainByKey.keys()]);
      const origin = findKingdomOrigin(anchor, occupied);
      const area = kingdomKeys(origin);
      setGenerationError(null);
      setDetailedRenderReady(false);
      setKingdomJob({backup,failureBackup,actionContext,origin,anchor,id,startCount:regions.length,steps:0,phase:area.has(hexKey(anchor))?'build':'connect',first:true});
    } catch(error) { kingdomInFlight.current=false; reportGenerationFailure(error,anchor,{mode:'mythic'},failureBackup ?? backup,actionContext); }
  };

  const finishKingdom = (job: KingdomJob) => {
    const area = kingdomKeys(job.origin);
    const dry = (h:AxialHex) => !hexTerrainByKey.get(hexKey(h))?.terrainOverride;
    let members = regions.filter(r=>r.kingdomId===job.id);
    const eligible = members.filter(r=>!r.isTract && area.has(hexKey(r.centerHex)) && dry(r.centerHex));
    const settled = eligible.filter(r=>r.biomeLandType==='settled');
    for (const region of eligible.filter(r=>r.biomeLandType==='wild').sort((a,b)=>b.finalSize-a.finalSize)) {
      if(settled.length>=4)break;
      const choice=chooseBiomeIdAtHeightLevel('settled',[],region.id,region.heightLevel,{reasons:[]}, rng);
      if(!choice.biomeId)continue;
      const biome=BIOMES[choice.biomeId];
      const promoted:Region={...region,biomeLandType:'settled',biomeId:biome.id,biomeLabel:biome.label,biomePrimaryEmoji:biome.primaryEmoji,biomeSecondaryEmojis:[...biome.secondaryEmojis],biomeEmojiLabel:biome.primaryEmoji+biome.secondaryEmojis.join('')};
      members=members.map(r=>r.id===promoted.id?promoted:r);settled.push(promoted);
    }
    const assigned=allocateKingdomPoi(members,area,dry, rng.poi).map(r=>({...r,suppressCentralPoi:!r.isTract&&!r.centralPoiKind}));
    const byId=new Map(assigned.map(r=>[r.id,r]));
    const finalRegions=regions.map(r=>byId.get(r.id)??r);
    // Rebuild only this action's regions, in generation order, from the exact
    // pre-action road network. Earlier regions and their segments remain fixed.
    let rebuiltRoads=cloneRoads(job.backup.map.roads),roadId=job.backup.map.nextRoadId;
    const processed=finalRegions.slice(0,job.backup.map.regions.length);
    for(const region of finalRegions.slice(job.backup.map.regions.length)) {
      processed.push(region);
      const candidates=getCandidateHexes(processed.flatMap(r=>r.hexes),getSeaHexKeys(hexTerrainByKey));
      const result=generateRoadsForRegion({region,regions:processed,roads:rebuiltRoads,rivers,hexTerrainByKey,nextRoadId:roadId,candidateHexes:candidates}, rng);
      rebuiltRoads=result.roads;roadId=result.nextRoadId;
    }
    const heights=new Map(finalRegions.flatMap(r=>r.hexes.map(h=>[hexKey(h),r.heightLevel] as const)));
    const riverEdges=new Set(rivers.flatMap(r=>r.vertexPath.slice(1).map((v,i)=>edgeKey(r.vertexPath[i],v))));
    const roadPairs=new Set(rebuiltRoads.flatMap(r=>r.segments.map(s=>pairKey(s.from,s.to))));
    if(obstacles.some(o=>roadPairs.has(pairKey(o.hex,o.neighborHex))))throw new Error('Дорога пересекла существующее препятствие.');
    const addedObstacles=createObstacles(job.id,kingdomHexes(job.origin),getHexEdgesAsVertexPairs,h=>heights.get(hexKey(h))??0,h=>!dry(h),riverEdges,roadPairs, rng.geography);
    if(normalizeObstacleCounter(obstacles,nextObstacleId)!==nextObstacleId||nextObstacleId>Number.MAX_SAFE_INTEGER-addedObstacles.length)throw new SaveValidationError('counters.nextObstacleId','counter overflow');
    const identifiedObstacles=addedObstacles.map((o,i)=>({...o,id:nextObstacleId+i}));
    const finalNextObstacleId=nextObstacleId+identifiedObstacles.length;
    const names=synchronizeToponyms({},[{key:`kingdom:${job.id}`,kind:'region'}],toponymSeed);
    const kingdom:Kingdom={id:job.id,origin:job.origin,anchor:job.anchor,regionIds:assigned.map(r=>r.id),name:names[`kingdom:${job.id}`],color:`hsl(${Math.round((job.id*137.508)%360)} 65% 68%)`};
    const finalCrossings=reconcileRiverCrossings(rebuiltRoads,rivers,finalRegions,crossings, rng);
    recordGenerated(job.backup.map, { ...captureMap(), regions: finalRegions, roads: rebuiltRoads,
      nextRoadId: roadId, crossings: finalCrossings,
      toponyms: synchronizeToponyms(toponyms,getToponymEntities(finalRegions,rivers,hexTerrainByKey),toponymSeed),
      kingdoms: [...kingdoms,kingdom], obstacles: [...obstacles,...identifiedObstacles], nextObstacleId: finalNextObstacleId },
      assigned.find(r=>r.centralPoiKind==='throne')!.centerHex, job.failureBackup ?? job.backup, job.backup.history,
      regions.slice(job.backup.map.regions.length).filter(r=>!r.isTract));
    setRegions(finalRegions);
    setRoads(rebuiltRoads);setNextRoadId(roadId);
    setCrossings(finalCrossings);
    setToponyms(synchronizeToponyms(toponyms,getToponymEntities(finalRegions,rivers,hexTerrainByKey),toponymSeed));
    setKingdoms([...kingdoms,kingdom]);setObstacles([...obstacles,...identifiedObstacles]);setNextObstacleId(finalNextObstacleId);
    setSelectedHex(assigned.find(r=>r.centralPoiKind==='throne')!.centerHex);
    activeGenerationBefore.current = cloneGenerationState((job.failureBackup ?? job.backup).map.generation);
    generationProgress.action = job.failureBackup ? 'regenerate' : 'add';
    generationLog.finish(generationEvent(job.anchor,{mode:'mythic'},'generated','kingdom_created','region',job.actionContext));
    kingdomInFlight.current=false; setKingdomJob(null);
  };

  const advanceKingdom = () => {
    const job=kingdomJob;if(!job || advancedJobs.current.has(job))return;
    // A consumed tick remains stale even after a newer tick has executed.
    advancedJobs.current.add(job);
    try {
      if(!job.first && regions.length===job.startCount+1) {
        const first=regions[job.startCount];
        if(first.isTract || first.biomeLandType!=='settled' || (![11,12].includes(first.targetSize) || first.finalSize < first.targetSize)) {
          if((job.recoveries??0)>=12)throw new Error('Не удалось создать первый освоенный регион на 11–12 гексов.');
          restoreSnapshot({...history[history.length-1], generation: cloneGenerationState(generationRef.current)});setHistory(history.slice(0,-1));
          setKingdomJob({...job,first:true,recoveries:(job.recoveries??0)+1,steps:job.steps+1});return;
        }
      }
      if(job.steps>300)throw new Error('Превышен лимит построения королевства.');
      const area=kingdomKeys(job.origin),occupied=new Set([...allRegionHexes.map(hexKey),...hexTerrainByKey.keys()]);
      if(job.phase==='connect') {
        const path=connectionPath(job.anchor,area,new Set([...job.backup.map.regions.flatMap(r=>r.hexes.map(hexKey)),...hexTerrainByKey.keys()]));
        const next=path.find(h=>!occupied.has(hexKey(h)));
        if(!next||area.has(hexKey(next))) {setKingdomJob({...job,phase:'build',startCount:regions.length});return;}
        const result=safelyAddRegionToMap(next,{coastalPreference:'mainland',forbiddenHexes:area});
        if(!result.success)throw new Error('Не удалось построить соединительный регион.');
        setKingdomJob({...job,steps:job.steps+1});return;
      }
      const uncovered=kingdomHexes(job.origin).filter(h=>!occupied.has(hexKey(h)));
      if(!uncovered.length) {finishKingdom(job);return;}
      // The throne and first settlement start at offset column 6, row 6.
      // Later anchors belong to the rectangle and touch the built map.
      const center=kingdomHexes(job.origin)[78];
      const candidates=job.first?uncovered:uncovered.filter(h=>getHexNeighbors(h).some(n=>occupied.has(hexKey(n))));
      if(!candidates.length)throw new Error('Не найден следующий гекс королевства.');
      const anchor=job.first ? center : job.preferredAnchor && !occupied.has(hexKey(job.preferredAnchor)) ? job.preferredAnchor : candidates.sort((a,b)=>distance(a,center)-distance(b,center))[0];
      const targetSize=modeRegionSize('mythic',()=>rollRegionTargetSize(rng),job.first, rng.geography);
      const result=safelyAddRegionToMap(anchor,{mode:'mythic',kingdomId:job.id,kingdomArea:area,fixedCenter:job.first?center:undefined,targetSize,landType:job.first?'settled':undefined,coastalPreference:'mainland'});
      if(!result.success) {
        if(result.diagnostic.kind==='constraint-rejection' && regions.length>job.startCount+1 && (job.recoveries??0)<12) {
          restoreSnapshot({...history[history.length-1], generation: cloneGenerationState(generationRef.current)});setHistory(history.slice(0,-1));
          setKingdomJob({...job,preferredAnchor:anchor,recoveries:(job.recoveries??0)+1,steps:job.steps+1});return;
        }
        throw new Error('Не удалось построить регион королевства.');
      }
      setKingdomJob({...job,preferredAnchor:undefined,first:false,steps:job.steps+1});
    } catch(error) {reportGenerationFailure(error,job.anchor,{mode:'mythic'},job.failureBackup ?? job.backup,job.actionContext);kingdomInFlight.current=false;setKingdomJob(null);}
  };
  useEffect(()=>{
    if(!kingdomJob)return;
    const timer=window.setTimeout(advanceKingdom,0);
    return ()=>window.clearTimeout(timer);
  },[kingdomJob]);

  // Let the completed basic map paint before building the detailed SVG once.
  useEffect(() => {
    if (kingdomJob || detailedRenderReady) return;
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => setDetailedRenderReady(true));
    });
    return () => { cancelAnimationFrame(firstFrame); cancelAnimationFrame(secondFrame); };
  }, [kingdomJob, detailedRenderReady]);

  const hasRegions = regions.length > 0;
  const hasResettableMap = hasRegions || hexTerrainByKey.size > 0 || physicalGrid !== undefined
    || obstacles.length > 0 || kingdoms.length > 0 || knave !== undefined || world !== undefined;

  const resetMapToMode = (nextMode?:GenerationMode) => {
    updateObstacleDraft(null); setSelectedObstacleId(null);
    if (mutationBlocked()) return;
    if (!regions.length && !rivers.length && !roads.length && !kingdoms.length && !obstacles.length
      && !hexTerrainByKey.size && !waterPoiByKey.size && !biomeOverrideByHexKey.size && !candidateHexes.length
      && !Object.keys(toponyms).length && nextLakeId===1 && nextRoadId===1 && nextObstacleId===1 && !isMapRotated
      && seaIdentityRef.current.nextSeaId===1 && !seaIdentityRef.current.seas.length
      && nextRiverId===1 && !riverFeatureOverrides.rapids.length && !riverFeatureOverrides.waterfalls.length
      && !knaveRef.current && !worldRef.current && !crowsEnabled && !physicalGridRef.current && selectedHex?.q===START_HEX.q && selectedHex?.r===START_HEX.r) return;
    const view = automaticFineSceneRef.current ?? physicalGridRef.current;
    const oneMileView = view?.viewStep === 1
      ? {selectedCell:view.selectedCell, selectedWorldPoint:view.selectedWorldPoint}
      : false;
    const before: DocumentSnapshot = {...captureDocument(), oneMileView};
    const newGeneration = createGenerationState(newWorldSeed());
    const after: DocumentSnapshot = { ...before, map: { seas:[],nextSeaId:1,editorNames:{},riverFeatures:emptyRiverFeatures(),nextRiverId:1,tags:emptyTags(), gmNotesByHexKey: {}, generation: newGeneration, kingdoms: [], obstacles: [], regions: [], candidateHexes: [],
      rivers: [], roads: [], crossings: [], hexTerrainByKey: new Map(), waterPoiByKey: new Map(), biomeOverrideByHexKey: new Map(),
      toponyms: {}, toponymSeed: toponymSeedFor(newGeneration.masterSeed), nextLakeId: 1, nextRoadId: 1, nextObstacleId: 1 },
      requiresFineAdaptation:false,generationHistory: [], selectedHex: START_HEX, isMapRotated: false, generationMode:nextMode??before.generationMode,knaveEnabled:false,crowsEnabled:false,oneMileView:false };
    recordTransaction(before,after,{replaceMap:true}); applyDocument(after); setEditMode(false); setGenerationError(null);
  };

  const resetMap = () => resetMapToMode();
  const chooseKnaveProfile=(enabled:boolean)=>{
    if(generationMode!=='classic'||mutationBlocked())return false;
    if(enabled===knaveEnabledRef.current)return true;
    const layer=knaveRef.current??(enabled?newKnaveLayer():undefined);
    if(!crowsEnabled&&!regions.length&&!hexTerrainByKey.size&&!kingdoms.length){documentRevision.current++;updateKnave(layer);updateKnaveEnabled(enabled);return true;}
    finishNotesGroup();
    const before=captureDocument(),after={...before,map:prepareSourceTransition(before.map,{...before.map,knave:layer}),knaveEnabled:enabled,crowsEnabled:enabled?false:before.crowsEnabled};
    recordTransaction(before,after);applyPreparedDocument(after);return true;
  };
  const chooseCrowsProfile = (enabled: boolean) => {
    if (generationMode !== 'classic' || enabled === crowsEnabled || mutationBlocked()) return;
    const before = captureDocument();
    const after: DocumentSnapshot = {
      ...before,
      map: enabled ? { ...before.map, world: fillCornathWorld(before.map.world) } : before.map,
      crowsEnabled: enabled,
      knaveEnabled: enabled ? false : before.knaveEnabled
    };
    recordTransaction(before, after);
    applyPreparedDocument(after);
  };
  const editWorldField = (field: keyof MapWorld, value: string) => {
    if (mutationBlocked() || worldRef.current?.[field] === value) return;
    const before = captureDocument();
    const nextWorld = { ...before.map.world, [field]: value };
    recordTransaction(before, { ...before, map: { ...before.map, world: nextWorld } });
    updateWorld(nextWorld);
  };
  const changeGenerationMode=(mode:GenerationMode)=>{
    if(mutationBlocked()||mode===generationMode)return;
    setGenerationMode(mode);
  };
  const applyWorldSeed = () => {
    if (mutationBlocked()) return false;
    if (regions.length || hexTerrainByKey.size || kingdoms.length) return true;
    const seed = /^\d+$/.test(seedInput) ? Number(seedInput) : NaN;
    if (!isUint32(seed)) { setSeedError(true); return false; }
    setSeedError(false);
    if (seed === generationRef.current.masterSeed) return true;
    const before = captureDocument();
    const map = {...before.map, generation: createGenerationState(seed), toponymSeed: toponymSeedFor(seed)};
    recordTransaction(before, {...before, map}); applyExactMap(map);
    return true;
  };
  const generateAt = (anchor: AxialHex) => {
    if (mutationBlocked(false)) return;
    if (generationMode === 'classic') {
      const reason = classicRegionAnchorRejection(anchor, regions, candidateHexes);
      if (reason) {
        setEditError(language === 'ru' ? 'Выберите доступный гекс-кандидат.' : 'Choose an available candidate hex.');
        return { success: false as const, reason };
      }
    }
    finishNotesGroup();
    if (!applyWorldSeed()) return;
    documentRevision.current++;
    if (generationMode === 'mythic') { startKingdom(anchor); return; }
    const backup = captureGenerationBackup();
    try {
      const workGeneration = cloneGenerationState(backup.map.generation);
      const options = buildGenerationOptions(streamsFor(workGeneration));
      safelyAddRegionToMap(anchor, options, backup, workGeneration);
    } catch(error) { reportGenerationFailure(error, anchor, {}, backup); }
  };

  // Текущие параметры генерации, собранные из выпадающих списков.
  // Размер перебрасывается в момент вызова, чтобы каждая генерация в рамках
  // выбранной категории давала новое случайное значение из её диапазона.
  const buildGenerationOptions = (streams: RandomStreams = rng): GenerationOptions => ({
    targetSize: genSizeCategory === 'auto' ? undefined : rollRegionSizeInCategory(genSizeCategory, streams),
    landType: genLandType === 'auto' ? undefined : genLandType,
    biomeId: genBiome === 'auto' ? undefined : genBiome,
    coastalPreference: genCoastal === 'auto' ? undefined : genCoastal
  });

  const retainedDiscoveryCheckpoint=(snapshot:MapSnapshot):DiscoveryMap=>{
    const owners=poiNameLocators(snapshot);
    const modes={...snapshot.poiDiscovery,...discoveries.current};
    return Object.fromEntries(Object.entries(modes).filter(([owner])=>owners.has(owner)));
  };
  const retainedKnaveCheckpoint=(snapshot:MapSnapshot)=>{
    const current=knaveRef.current;if(!current)return snapshot.knave;
    const layer=structuredClone(current),target=knaveMapContext(snapshot);
    for(const loss of knaveLosses(layer,target)){dropKnaveLoss(layer,loss);}
    validateKnaveLayer(layer,target,10,'classic');return layer;
  };
  // Удаление последнего региона = восстановление снимка состояния, сделанного
  // перед его добавлением. Это надёжно откатывает и реки, и дороги, в том
  // числе изменения, которые новый регион внёс в соседние регионы.
  const retainFineCheckpoint=(snapshot:MapSnapshot,allowFineLoss=false,confirmedSmallLakes?:{layer?:SmallLakeLayer}):MapSnapshot=>{
    const current=physicalGridRef.current,edits=current?.fineCellEdits??{};
    if(!current||(!current.geometryRefinement&&!current.smallLakes&&!Object.keys(edits).length))return snapshot;
    const accepted=projectOneMile(oneMileSources(snapshot),current.grid.origin);
    const smallLakes=confirmedSmallLakes?confirmedSmallLakes.layer:current.smallLakes;
    if(smallLakes)validateSmallLakeSupport(smallLakes,accepted);
    const retained=prepareFineCellLoss(edits,accepted,allowFineLoss).edits;
    if(current.geometryRefinement){
      const {smallLakes:discarded,...base}=current;
      const layer={...base,fineCellEdits:retained,...(smallLakes?{smallLakes}:{})};
      if(layer.selectedCell&&!accepted.some(row=>isSameHex(row.cell,layer.selectedCell!))){delete layer.selectedCell;delete layer.selectedWorldPoint;}
      const retainedMap=prepareSourceTransition(captureMap(),{...snapshot,physicalGrid:layer});
      return smallLakes&&retainedMap.physicalGrid?{...retainedMap,physicalGrid:{...retainedMap.physicalGrid,smallLakes}}:retainedMap;
    }
    const {smallLakes:discarded,...base}=snapshot.physicalGrid??current;
    if(!smallLakes&&!Object.keys(retained).length)return snapshot.physicalGrid?{...snapshot,physicalGrid:{...base,fineCellEdits:{}}}:snapshot;
    // Preserve accepted local data even when the checkpoint predates the
    // detailed layer. Reconcile its POIs before committing the replacement.
    const layer={...base,fineCellEdits:retained,...(smallLakes?{smallLakes}:{})};
    const acceptedKeys=new Set(accepted.map(row=>hexKey(row.cell)));
    if(layer.selectedCell&&!acceptedKeys.has(hexKey(layer.selectedCell))){delete layer.selectedCell;delete layer.selectedWorldPoint;}
    const candidate={...snapshot,physicalGrid:layer};
    const live=poiNameLocators(candidate,true);
    const removals=new Map<string,string|null>(Object.keys(layer.poiIdentities?.byLegacyRef??{}).filter(alias=>!live.has(alias)).map(alias=>[alias,null]));
    const reconciled=reconcileDetailGeography(candidate,detailMapRiverGeometry(candidate,layer.grid.origin),removals);
    const next={...candidate,physicalGrid:reconciled};checkedRiverMap(next);return next;
  };
  const retainedCrowsCheckpoint = (snapshot: MapSnapshot): CrowsSettlements | undefined => {
    const current = crowsSettlementsRef.current;
    if (!current && !snapshot.crowsSettlements) return undefined;
    const saved = snapshot.crowsSettlements ?? EMPTY_CROWS_SETTLEMENTS;
    const combined = {...saved,byPoi:{...saved.byPoi,...current?.byPoi},
      standaloneByPoi:{...saved.standaloneByPoi,...current?.standaloneByPoi}};
    return rebindCrowsSettlements(combined,crowsLandPoiKinds(snapshot),new Map());
  };

  const restoreSnapshot = (snapshot: MapSnapshot, exactWater=false, deferFineRegeneration=false, currentNames=editorNamesRef.current) => {
    snapshot = withLegacySeas(structuredClone({...snapshot,riverFeatures:snapshot.riverFeatures??emptyRiverFeatures(),nextRiverId:snapshot.nextRiverId??migrateRiverEditing(snapshot.rivers).nextRiverId}));
    snapshot=deferFineRegeneration?{...snapshot,physicalGrid:undefined}:retainFineCheckpoint(snapshot);
    snapshot={...snapshot,world:worldRef.current,crowsSettlements:retainedCrowsCheckpoint(snapshot),crowsEnvironmentByHex:retainedCrowsEnvironment(snapshot,crowsEnvironmentRef.current??{})};
    snapshot={...snapshot,poiDiscovery:retainedDiscoveryCheckpoint(snapshot),knave:retainedKnaveCheckpoint(snapshot)};
    checkedRiverMap(snapshot);
    if(exactWater){applyExactMap(snapshot);return;}
    updateSeaIdentity(snapshot);discoveries.current=snapshot.poiDiscovery??{};vttPoiSourceIds.current=snapshot.vttPoiSourceIds??{};updateKnave(snapshot.knave);updateCrowsSettlements(snapshot.crowsSettlements);updateCrowsEnvironment(snapshot.crowsEnvironmentByHex);updatePhysicalGrid(snapshot.physicalGrid);
    const retainedPoiNames=retainPoiNames(snapshot,currentNames);
    updateTags(reconcileTags(tagsRef.current,snapshot,captureMap(),generationRef.current.masterSeed,false));
    restoreGeneration(snapshot.generation);
    setKingdoms(snapshot.kingdoms ?? []);
    setObstacles(snapshot.obstacles ?? []);
    setRegions(snapshot.regions);
    setCandidateHexes(snapshot.candidateHexes);
    setRiverFeatureOverrides(snapshot.riverFeatures??emptyRiverFeatures());setNextRiverId(snapshot.nextRiverId??migrateRiverEditing(snapshot.rivers).nextRiverId);
    setRivers(snapshot.rivers);
    updateEditorNames(retainedPoiNames);
    const survivingEntities = getToponymEntities(snapshot.regions, snapshot.rivers, snapshot.hexTerrainByKey);
    const retainedNames: ToponymRegistry = { ...(snapshot.toponyms ?? {}) };
    for (const { key } of survivingEntities) {
      if (toponyms[key]) retainedNames[key] = toponyms[key];
    }
    setToponyms(synchronizeToponyms(retainedNames, survivingEntities, snapshot.toponymSeed ?? toponymSeed));
    setToponymSeed(snapshot.toponymSeed ?? toponymSeed);
    setRoads(pruneRoadsToRegionHexes(cloneRoads(snapshot.roads), snapshot.regions));
    setCrossings(snapshot.crossings);
    setHexTerrainByKey(snapshot.hexTerrainByKey);
    setWaterPoiByKey(snapshot.waterPoiByKey);
    setBiomeOverrideByHexKey(snapshot.biomeOverrideByHexKey);
    setNextLakeId(snapshot.nextLakeId);
    setNextRoadId(snapshot.nextRoadId); setNextObstacleId(snapshot.nextObstacleId ?? 1);
  };

  const checkpointWaterChanged=(checkpoint:MapSnapshot)=>{
    const retainedIds=new Set(checkpoint.regions.map(r=>r.id));
    const keys=new Set([...checkpoint.regions.flatMap(r=>r.hexes.map(hexKey)),...checkpoint.hexTerrainByKey.keys(),...regions.filter(r=>retainedIds.has(r.id)).flatMap(r=>r.hexes.map(hexKey))]);
    const previous=withLegacySeas(checkpoint),current=seaIdentityRef.current;
    const seaNames=(names:EditorNames)=>Object.fromEntries(Object.entries(names).filter(([key])=>key.startsWith('sea:')));
    return JSON.stringify(current)!==JSON.stringify({seas:previous.seas,nextSeaId:previous.nextSeaId})
      ||JSON.stringify(seaNames(editorNamesRef.current))!==JSON.stringify(seaNames(checkpoint.editorNames??{}))
      ||[...keys].some(key=>JSON.stringify(hexTerrainByKey.get(key))!==JSON.stringify(checkpoint.hexTerrainByKey.get(key)));
  };
  const riverCheckpointWarning=(checkpoint:MapSnapshot)=>{
    const retained=new Set(checkpoint.regions.map(r=>r.id));
    const currentById=new Map(rivers.map(r=>[r.id,r]));
    const checkpointById=new Map(checkpoint.rivers.map(r=>[r.id,r]));
    // A manual deletion is lost too when the older generation checkpoint
    // restores that river. Compare both identity sets, not only live rivers.
    const candidates=new Map([...checkpointById,...currentById]);
    const changed=[...candidates.values()].filter(r=>{
      const current=currentById.get(r.id),previous=checkpointById.get(r.id);
      // Path replacement may move the owner into the removed region while
      // the checkpoint restores that same identity in a retained region.
      // A new river may start in the removed region yet own retained sectors.
      // Sector ownership describes that footprint; global owner alone does not.
      const affectsRetained=[current,previous].some(river=>river&&(retained.has(river.regionId)
        ||river.sectors.some(sector=>retained.has(sector.assignedRegionId??river.regionId))));
      return affectsRetained&&JSON.stringify(current)!==JSON.stringify(previous);
    });
    const featuresChanged=JSON.stringify(riverFeatureOverrides)!==JSON.stringify(checkpoint.riverFeatures??emptyRiverFeatures());
    const waterChanged=checkpointWaterChanged(checkpoint);
    if(!changed.length&&!featuresChanged&&!waterChanged)return null;
    if(waterChanged)return language==='ru'?`Будет восстановлена вода и берег из контрольной точки. Также будут восстановлены её POI, названия, теги, заметки и счётчики. Изменённые реки: ${changed.map(r=>riverLabel(r.id)).join(', ')||'нет'}. Undo вернёт текущую карту точно.`:`The checkpoint water and shore will be restored together with its POI, names, tags, notes and counters. Changed rivers: ${changed.map(r=>riverLabel(r.id)).join(', ')||'none'}. Undo restores this current map exactly.`;
    return language==='ru'?`Будет восстановлено исходное состояние рек. Изменённые русла: ${changed.map(r=>riverLabel(r.id)).join(', ')||'нет'}. Ручные отметки: ${featuresChanged?'будут заменены':'сохранятся'}. Отмена вернёт карту точно.`:`Original river state will be restored. Changed routes: ${changed.map(r=>riverLabel(r.id)).join(', ')||'none'}. Manual markers: ${featuresChanged?'will be replaced':'retained'}. Undo restores this map exactly.`;
  };
  const checkpointWarnings=(checkpoint:MapSnapshot,currentNames=editorNamesRef.current):string[]|null=>{
    try{
      retainPoiNames(checkpoint,currentNames);
    }catch(error){
      setEditError(authoredNameError(error,language)??(language==='ru'?'Контрольная точка удалит авторское имя. Сначала очистите его явно.':'The checkpoint would remove an authored name. Clear it explicitly first.'));
      return null;
    }
    const warnings:string[]=[];
    const losses=knaveRef.current?knaveLosses(knaveRef.current,knaveMapContext(checkpoint)):[];
    if(losses.length)warnings.push(language==='ru'
      ?`Контрольная точка удалит содержимое точек и данные проходимости/обнаружения Knave (${losses.length}).`
      :`The checkpoint removes Knave point content and terrain/discovery data (${losses.length}).`);
    const riverWarning=riverCheckpointWarning(checkpoint);
    if(riverWarning)warnings.push(riverWarning);
    return warnings;
  };
  const deleteLastRegion = () => {
    if (mutationBlocked() || history.length === 0) return;
    let checkpoint = history[history.length-1];
    const warnings:string[]=[];
    let exactLakeRollback=false;
    try{
      const state=physicalGridRef.current;
      const accepted=state?projectOneMile(oneMileSources(checkpoint),state.grid.origin):[];
      const support=new Set(accepted.map(row=>hexKey(row.cell)));
      const losses=Object.keys(state?.fineCellEdits??{}).filter(key=>!support.has(key));
      if(losses.length)warnings.push(language==='ru'
        ?`Будут удалены локальные правки одномильных гексов (${losses.length}): ${losses.join('; ')}.`
        :`Local one-mile edits will be removed (${losses.length}): ${losses.join('; ')}.`);
      const smallLakes=state?.smallLakes?prepareSmallLakeSupport(state.smallLakes,accepted):undefined;
      const priorLayer=checkpoint.physicalGrid?.smallLakes;
      if(state?.smallLakes&&smallLakes){
        const uneditedExpansion = checkpoint.generatedLakeLayer !== undefined &&
          JSON.stringify(checkpoint.generatedLakeLayer) === JSON.stringify(state.smallLakes);
        exactLakeRollback=uneditedExpansion||exactAutomaticLakeRollback(state.smallLakes,priorLayer,smallLakes);
      }
      checkpoint=retainFineCheckpoint(checkpoint,losses.length>0,smallLakes?{layer:exactLakeRollback?priorLayer:smallLakes.layer}:undefined);
    }catch(error){setEditError(error instanceof Error?error.message:'Local edits cannot be retained');return;}
    const restoredLayers=checkpointWarnings(checkpoint);
    if(!restoredLayers)return;
    warnings.push(...restoredLayers);
    const entities = getToponymEntities(checkpoint.regions, checkpoint.rivers, checkpoint.hexTerrainByKey);
    const retainedNames: ToponymRegistry = { ...(checkpoint.toponyms ?? {}) };
    for (const {key} of entities) if(toponyms[key]) retainedNames[key]=toponyms[key];
    const exactWater=checkpointWaterChanged(checkpoint);
    const retainedNotes = exactWater?checkpoint.gmNotesByHexKey:notesForSurvivingHexes(checkpoint);
    const removedNotes=removedNoteKeys(retainedNotes);
    if(removedNotes.length)warnings.push(language==='ru'
      ?`Будут удалены заметки мастера (${removedNotes.length}) в гексах ${removedNotes.join('; ')}.`
      :`GM notes will be removed (${removedNotes.length}) at ${removedNotes.join('; ')}.`);
    const map = exactWater?structuredClone(checkedRiverMap(checkpoint)):{ ...checkpoint,editorNames:retainPoiNames(checkpoint,editorNamesRef.current), tags:reconcileTags(tagsRef.current,checkpoint,captureMap(),generationRef.current.masterSeed,false), gmNotesByHexKey: retainedNotes, toponymSeed: checkpoint.toponymSeed ?? toponymSeed,
      toponyms: synchronizeToponyms(retainedNames,entities,checkpoint.toponymSeed ?? toponymSeed),
      roads: pruneRoadsToRegionHexes(cloneRoads(checkpoint.roads),checkpoint.regions) };
    const before = captureDocument();
    map.poiDiscovery=retainedDiscoveryCheckpoint(map);
    map.knave=retainedKnaveCheckpoint(map);
    map.world=before.map.world;
    map.crowsSettlements=retainedCrowsCheckpoint(map);
    map.crowsEnvironmentByHex=retainedCrowsEnvironment(map,crowsEnvironmentRef.current??{});
    try{
      // Check the roads and sites restored by the checkpoint as well as dry support.
      const prepared=map.physicalGrid?.smallLakes?.lakes.length?prepareGeneratedSmallLakes(exactLakeRollback?map:before.map,map,[]):null;
      if(warnings.length){
        warnings.push(language==='ru'?'Удалить регион? Отмена действия восстановит карту.':'Delete the region? Undo restores the map.');
        if(!window.confirm(warnings.join('\n\n')))return;
      }
      const after={...before,map:prepared?.map??map,generationHistory:history.slice(0,-1),
        selectedHex:checkpoint.regions.length?checkpoint.regions[checkpoint.regions.length-1].centerHex:START_HEX};
      recordTransaction(before,after,{...(exactLakeRollback?{replaceMap:true}:{}),preparedScene:prepared?.scene??undefined});applyDocument(after);
    }catch(error){
      setEditError(error instanceof Error?error.message:'The map checkpoint could not be restored');
    }
  };

  const regenerateLastRegion = () => {
    if (mutationBlocked()) return;
    if (regions.length === 0 || history.length === 0) return;
    const lastRegion = regions[regions.length-1];
    const lastKingdom = kingdoms.find(k=>k.regionIds.includes(lastRegion.id));
    const oldSnapshot = history[history.length - 1];
    const classicReroll = !lastKingdom && generationMode === 'classic';
    const current = classicReroll ? captureMap() : null;
    let snapshot = oldSnapshot;
    if (current) {
      snapshot = withoutDeletedExteriorRivers(snapshot,current);
      snapshot = withEditedExteriorRivers(snapshot,current);
      snapshot = withExteriorSectorsOfMixedRivers(snapshot,current);
      snapshot = withExteriorLakes(snapshot,current);
      snapshot = withExteriorSeas(snapshot,current);
      snapshot = currentClassicRerollCheckpoint(snapshot,current);
    }
    let currentNames = editorNamesRef.current;
    let replacedNames = 0;
    if (classicReroll) {
      const kept = Object.entries(currentNames).filter(([key]) => !key.startsWith(`poi:${lastRegion.id}:`));
      replacedNames = Object.keys(currentNames).length - kept.length;
      if (replacedNames) currentNames = Object.fromEntries(kept);
    }
    const warnings=checkpointWarnings(snapshot,currentNames);
    if(!warnings)return;
    if (replacedNames) warnings.push(language==='ru'
      ? `Будут заменены авторские названия точек в последнем регионе (${replacedNames}).`
      : `Authored point names in the last region will be replaced (${replacedNames}).`);
    documentRevision.current++;
    const backup = captureGenerationBackup();
    backup.checkpointWarnings=warnings;
    const lastAnchor = lastKingdom?.anchor ?? regions[regions.length - 1].anchorHex;
    generationLog.begin();
    generationProgress.action = 'regenerate';
    generationProgress.stage = 'prepare_regeneration';
    let options: GenerationOptions = {};
    try {
      activeGenerationBefore.current = cloneGenerationState(backup.map.generation);
      // Mythic owns its size/biome controls. Hidden classic controls must not
      // consume RNG before startKingdom captures its regeneration checkpoint.
      options = lastKingdom
        ? { mode: 'mythic', previousToponyms: toponyms }
        : { ...buildGenerationOptions(), mode: 'classic', previousToponyms: toponyms };
      backup.fineRegeneration=backup.map.physicalGrid?structuredClone(backup.map.physicalGrid):undefined;
      backup.fineRetainedPoiOwners=[...poiNameLocators(snapshot,true)];
      let biomeOverrides = snapshot.biomeOverrideByHexKey;
      if (classicReroll) {
        const protectedHexes = new Set(backup.map.regions.slice(0, -1).flatMap(region => region.hexes.map(hexKey)));
        biomeOverrides = new Map(biomeOverrides);
        for (const region of snapshot.regions) {
          for (const cell of region.hexes) {
            const key = hexKey(cell);
            if (!protectedHexes.has(key)) continue;
            const current = backup.map.biomeOverrideByHexKey.get(key);
            if (current === undefined) biomeOverrides.delete(key);
            else biomeOverrides.set(key, current);
          }
        }
      }
      restoreSnapshot({...snapshot, biomeOverrideByHexKey:biomeOverrides,
        generation: cloneGenerationState(generationRef.current)},checkpointWaterChanged(snapshot),true,currentNames);
      setHistory(history.slice(0, -1));
      // Wait for React to apply the snapshot before the generation callback reads it.
      setPendingRegen({ backup, anchorHex: lastAnchor, options, actionContext: { action: 'regenerate', inputOptions: captureGenerationInputs() } });
    } catch (error) {
      reportGenerationFailure(error, lastAnchor, options, backup);
    }
  };

  const finishPendingRegeneration = () => {
    // Keep every consumed request inert, including a captured A callback after B.
    // Reject stale renders before starting a job, drawing RNG or using a backup.
    if (!pendingRegen || consumedRegenerations.current.has(pendingRegen)
      || documentRevision.current !== renderedDocumentRevision) return;
    consumedRegenerations.current.add(pendingRegen);
    if (pendingRegen.options.mode === 'mythic') startKingdom(pendingRegen.anchorHex, pendingRegen.backup, pendingRegen.actionContext);
    else safelyAddRegionToMap(pendingRegen.anchorHex, pendingRegen.options, pendingRegen.backup);
    setPendingRegen(null);
  };

  useEffect(() => {
    finishPendingRegeneration();
    // addRegionToMap намеренно не в зависимостях: эффект должен сработать
    // ровно один раз на установку заявки, уже с восстановленным состоянием.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingRegen]);

  const selectedHexKey = selectedHex ? hexKey(selectedHex) : null;
  const canEditNotes = !!selectedHexKey && (hexTerrainByKey.has(selectedHexKey) || regions.some(r => r.hexes.some(h => hexKey(h) === selectedHexKey)));
  const notesValue = selectedHexKey ? gmNotesByHexKey[selectedHexKey] ?? '' : '';
  const notesOpen = notesEditorKey === selectedHexKey;
  const selectedMeta = selectedHexKey ? metadataMap.get(selectedHexKey) : undefined;
  const selectedTerrain = selectedHexKey ? hexTerrainByKey.get(selectedHexKey) : undefined;
  const selectedWaterPoiKind = selectedHexKey ? waterPoiByKey.get(selectedHexKey) : undefined;
  const isSelectedLake = selectedTerrain?.terrainOverride === 'lake';
  const isSelectedSea = selectedTerrain?.terrainOverride === 'sea';
  const selectedSurfaceIsWater = isSelectedLake || isSelectedSea;
  const isSelectedCandidate = selectedHex ? candidateHexes.some((c) => hexKey(c) === selectedHexKey) : false;
  const selectedHexRoadIds = selectedHex
    ? Array.from(new Set(roads
      .filter((road) => road.segments.some((s) => s.kind === 'road' && (hexKey(s.from) === selectedHexKey || hexKey(s.to) === selectedHexKey)))
      .map((road) => road.id)))
    : [];
  const selectedHexTrailIds = selectedHex
    ? Array.from(new Set(roads
      .filter((road) => road.segments.some((s) => s.kind === 'trail' && (hexKey(s.from) === selectedHexKey || hexKey(s.to) === selectedHexKey)))
      .map((road) => road.id)))
    : [];
  const nearbyHexes = selectedHex ? getHexNeighbors(selectedHex) : [];
  const nearbyRivers = selectedHex ? getRiversOnHexEdges(selectedHex, rivers) : [];
  const selectedHexEdgeKeys = selectedHex ? new Set(getHexEdgeKeys(selectedHex)) : new Set<string>();
  const selectedHexVertexKeys = selectedHex ? new Set(getHexCornerPoints(selectedHex).map((vertex) => vertex.key)) : new Set<string>();
  const waterfallLabel = language === 'ru' ? 'водопад' : 'waterfall';
  const waterfallRiverVertexKeys = useMemo(
    () => new Set(riverWaterfalls.map((waterfall) => waterfall.vertexKey)),
    [riverWaterfalls]
  );
  const selectedHexCrossings = selectedHexKey
    ? crossings.filter((crossing) => {
      const road = roads.find((item) => item.id === crossing.roadId);
      return road?.segments.some((segment) =>
        normalizeRoadSegmentKey(segment.from, segment.to) === crossing.roadSegmentKey
        && (hexKey(segment.from) === selectedHexKey || hexKey(segment.to) === selectedHexKey));
    })
    : [];
  const nearbyLakeIds = Array.from(new Set(nearbyHexes
    .map((hex) => hexTerrainByKey.get(hexKey(hex)))
    .filter((terrain): terrain is HexTerrainData & { lakeId: number } => terrain?.terrainOverride === 'lake' && typeof terrain.lakeId === 'number')
    .map((terrain) => terrain.lakeId)
    .filter((lakeId) => lakeId !== selectedTerrain?.lakeId)));
  const hasNearbySea = nearbyHexes.some((hex) => hexTerrainByKey.get(hexKey(hex))?.terrainOverride === 'sea');

  const selectedType: HexType | 'none' = !selectedHex
    ? 'none'
    : selectedMeta?.isCenter
      ? 'center'
      : selectedMeta
        ? 'region'
        : isSelectedCandidate
          ? 'candidate'
          : 'none';

  const regionSharedVerticesByRegion = useMemo(() => {
    const map = new Map<number, { candidateVertices: RiverVertex[]; neighborRegionVertices: RiverVertex[] }>();
    for (const region of regions) map.set(region.id, getRegionSharedVertices(region, regions, candidateHexes));
    return map;
  }, [regions, candidateHexes]);

  const regionExteriorVertexUsageByRegion = useMemo(() => {
    const map = new Map<number, Map<string, VertexUsage>>();
    for (const region of regions) {
      map.set(region.id, getVertexUsageByKeyForRegion(region, regions, candidateHexes));
    }
    return map;
  }, [regions, candidateHexes]);

  const lastRegion = regions[regions.length - 1];
  const selectedRegion = selectedMeta ? regions.find((region) => region.id === selectedMeta.regionId) : undefined;
  const selectedKingdom = selectedRegion ? kingdoms.find(k=>k.regionIds.includes(selectedRegion.id)) : undefined;
  const selectedObstacles = selectedHex ? obstacles.filter(o=>hexKey(o.hex)===hexKey(selectedHex)||hexKey(o.neighborHex)===hexKey(selectedHex)) : [];
  const editableCentralKinds = generationMode === 'mythic' ? mythicPoiChoices(selectedRegion?.biomeLandType==='settled',true) : ['capital','city','town','village','lair','ruins','cursed_place','holy_place',...(knave?['natural_place','structure','dungeon']:[])];
  const selectedHexBiomeOverride = selectedHexKey ? biomeOverrideByHexKey.get(selectedHexKey) : undefined;
  const selectedEffectiveBiomeId = selectedHexBiomeOverride ?? selectedRegion?.biomeId;
  const automaticEnvironment = crowsActive && selectedHex && selectedEffectiveBiomeId && !selectedSurfaceIsWater
    ? automaticCrowsEnvironment(selectedEffectiveBiomeId,BIOMES[selectedEffectiveBiomeId].heightLevel,
      getHexNeighbors(selectedHex).some(neighbor=>waterKindAt(hexTerrainByKey,hexKey(neighbor))!=='land'))
    : [];
  const manualEnvironment = selectedHexKey ? crowsEnvironmentByHex?.[selectedHexKey] ?? [] : [];
  const visibleEnvironment = CROWS_ENVIRONMENT_ORDER.filter(trait=>automaticEnvironment.includes(trait)||manualEnvironment.includes(trait));
  const setCrowsEnvironment = (trait: CrowsEnvironment, enabled: boolean) => {
    if (!crowsActive || !editMode || !selectedRegion || !selectedHexKey || selectedSurfaceIsWater ||
        notesSelectionRef.current !== selectedHexKey || mutationBlocked()) return;
    const layer={...crowsEnvironmentRef.current};
    const existing=layer[selectedHexKey]??[];
    if (existing.includes(trait) === enabled) return;
    const next=enabled ? CROWS_ENVIRONMENT_ORDER.filter(value=>value===trait||existing.includes(value))
      : existing.filter(value=>value!==trait);
    if (next.length) layer[selectedHexKey]=next;
    else delete layer[selectedHexKey];
    const before=captureDocument(), crowsEnvironmentByHex=Object.keys(layer).length ? layer : undefined;
    recordTransaction(before,{...before,map:{...before.map,crowsEnvironmentByHex}});
    updateCrowsEnvironment(crowsEnvironmentByHex);
  };
  const isEditingSelectedHexBiome = selectedHexKey !== null && editingHexBiomeKey === selectedHexKey;
  const isEditingSelectedPoi = selectedHexKey !== null && editingPoiHexKey === selectedHexKey;
  // Geometry remains protected by E7 even when a legacy region has no central POI.
  const selectedHasCentralPoi = Boolean(selectedMeta?.isCenter && selectedRegion && hasCentralPoi(selectedRegion));
  const selectedHasSecondaryPoi = selectedRegion?.pointsOfInterest.some(h => hexKey(h) === selectedHexKey);
  const selectedCentralCapital = selectedHasCentralPoi && generationMode === 'classic' && selectedRegion?.centralPoiKind === 'capital';
  const editableCapital = selectedCentralCapital && !selectedHasSecondaryPoi;
  const selectedPoiKind = editableCapital ? 'capital' : selectedRegion && selectedHex ? getPoiKindForHex(selectedRegion, selectedHex) : undefined;
  const editablePoiKinds: PoiKind[] = generationMode === 'mythic' ? mythicPoiChoices(selectedRegion?.biomeLandType==='settled',false) : [...EDITABLE_POI_KIND_ORDER.filter(k=>(k!=='capital'||selectedPoiKind==='capital')&&(!(k in MYTHIC_POI)||k==='ruins')),...(knave?['natural_place','structure'] as PoiKind[]:[])];
  const isEditingSelectedCentralPoi = selectedHasCentralPoi && editingCentralPoiRegionId === selectedRegion?.id;
  const selectedLandPoi: PoiLocator | null = selectedHexKey && selectedRegion
    && poiNameLocators({regions,waterPoiByKey}).has(`poi:${selectedRegion.id}:${selectedHexKey}`)
    ? {kind:'land',regionId:selectedRegion.id,hexKey:selectedHexKey} : null;
  const canEditSelectedPoi = Boolean(selectedRegion && selectedHex && !selectedSurfaceIsWater && (!selectedWaterPoiKind || selectedLandPoi));
  const crowsVillageOwner = crowsActive && selectedLandPoi && !selectedSurfaceIsWater
    ? poiLocatorKey(selectedLandPoi) : undefined;
  const selectedCrowsVillage = crowsVillageOwner ? crowsSettlements?.byPoi[crowsVillageOwner] : undefined;
  const selectedCrowsBuilding = crowsVillageOwner ? crowsSettlements?.standaloneByPoi?.[crowsVillageOwner] : undefined;
  const crowsPoiPresentation = (owner: string, kind?: string) => {
    if (!crowsActive) return undefined;
    const building = crowsSettlements?.standaloneByPoi?.[owner];
    if (building) return {icon:CROWS_BUILDINGS[building.type].icon, label:CROWS_BUILDINGS[building.type][language]};
    if (isCrowsSettlementKind(kind)) return {icon:'village' as const, label:CROWS_SETTLEMENTS[kind][language]};
  };
  const selectedCrowsPoi = crowsVillageOwner ? crowsPoiPresentation(crowsVillageOwner,
    selectedHasCentralPoi ? selectedRegion?.centralPoiKind : selectedPoiKind) : undefined;
  const crowsBeaconSources = useMemo(() => [
    ...Object.entries(crowsSettlements?.byPoi ?? {}).map(([owner,village])=>({owner,radius:villageBeaconRadius(village)})),
    ...Object.entries(crowsSettlements?.standaloneByPoi ?? {}).filter(([,building])=>building.type === 'beacon')
      .map(([owner,building])=>({owner,radius:building.level}))
  ].filter(({radius})=>radius>0).map(({owner,radius})=>{
    const [q,r]=owner.split(':')[2].split(',').map(Number);
    return {q,r,radius};
  }),[crowsSettlements]);
  const crowsMiasma = crowsActive && selectedHex && !isSelectedCandidate &&
    (selectedRegion || isSelectedLake || isSelectedSea)
    ? !crowsBeaconSources.some(source=>hexDistance(selectedHex,source)<=source.radius)
    : undefined;
  const editCrowsVillage = (village: CrowsSettlement) => {
    if (!crowsVillageOwner || !editMode || mutationBlocked() || !selectedCrowsVillage ||
        notesSelectionRef.current !== selectedHexKey) return;
    const map = captureMap();
    const layer = map.crowsSettlements ?? EMPTY_CROWS_SETTLEMENTS;
    commitManualMap({...map,crowsSettlements:{...layer,byPoi:{...layer.byPoi,[crowsVillageOwner]:village}}},false);
  };
  const setCrowsHome = (home: boolean) => {
    if (!crowsVillageOwner || !editMode || mutationBlocked() || !selectedRegion || !selectedHexKey ||
        notesSelectionRef.current !== selectedHexKey) return;
    if (selectedCrowsVillage?.home === home) return;
    const map = captureMap();
    const layer = map.crowsSettlements ?? EMPTY_CROWS_SETTLEMENTS;
    const row = selectedCrowsVillage ?? {home:false,prosperity:0,buildings:[]};
    const regions = !home ? map.regions : map.regions.map(region => region.id !== selectedRegion.id ? region :
      selectedHasCentralPoi ? {...region,centralPoiKind:'village' as const} :
        {...region,pointOfInterestKinds:{...region.pointOfInterestKinds,[selectedHexKey]:'village' as const}});
    commitManualMap({...map,regions,crowsSettlements:{...layer,byPoi:{...layer.byPoi,[crowsVillageOwner]:{...row,home}}}});
  };

  const waterPoiKindOrder = generationMode === 'mythic'  ? [] : getWaterPoiKindPool(isSelectedSea ? 'sea' : selectedRegion?.biomeLandType ?? 'wild');
  const setSelectedHexBiomeOverride = (biomeId: BiomeId) => {
    if(mutationBlocked() || !selectedHexKey || notesSelectionRef.current !== selectedHexKey || !selectedRegion || isSelectedLake || isSelectedSea || !isBiomeId(biomeId)) return;
    if(biomeOverrideByHexKey.get(selectedHexKey)===biomeId) { closeEditors(); return; }
    const layer=new Map(biomeOverrideByHexKey); layer.set(selectedHexKey,biomeId);
    commitManualMap({...captureMap(), biomeOverrideByHexKey:layer}, false);
  };
  const resetSelectedHexBiomeOverride = () => {
    if(mutationBlocked() || !selectedHexKey || notesSelectionRef.current !== selectedHexKey) return;
    if(!biomeOverrideByHexKey.has(selectedHexKey)) { closeEditors(); return; }
    const layer=new Map(biomeOverrideByHexKey); layer.delete(selectedHexKey);
    commitManualMap({...captureMap(), biomeOverrideByHexKey:layer}, false);
  };
  const setSelectedPoiKind = (poiKind: PoiKind) => {
    if(mutationBlocked() || notesSelectionRef.current !== selectedHexKey || !editablePoiKinds.includes(poiKind) || !canEditSelectedPoi || (selectedHasCentralPoi && !editableCapital) || !selectedRegion || !selectedHex || !selectedHexKey) return;
    if(selectedPoiKind===poiKind) { closeEditors(); return; }
    const region=editableCapital ? detachCapital(selectedRegion) : selectedRegion;
    const hasPoi=region.pointsOfInterest.some(h=>hexKey(h)===selectedHexKey);
    commitManualMap({...captureMap(), regions:regions.map(r=>r.id!==region.id?r:{...region,
      pointsOfInterest:hasPoi?region.pointsOfInterest:[...region.pointsOfInterest,selectedHex],
      pointOfInterestKinds:{...region.pointOfInterestKinds,[selectedHexKey]:poiKind}})});
  };
  const setSelectedCentralPoiKind = (poiKind: CentralPoiKind) => {
    if(editableCapital) { setSelectedPoiKind(poiKind as PoiKind); return; }
    if(mutationBlocked() || notesSelectionRef.current !== selectedHexKey || !editableCentralKinds.includes(poiKind as MythicPoi) || !selectedRegion || !selectedHasCentralPoi) return;
    if(selectedRegion.centralPoiKind===poiKind) { closeEditors(); return; }
    commitManualMap({...captureMap(),regions:regions.map(r=>r.id===selectedRegion.id?{...r,centralPoiKind:poiKind}:r)});
  };
  const setSelectedWaterPoiKind = (poiKind: WaterPoiKind) => {
    if(mutationBlocked() || notesSelectionRef.current !== selectedHexKey || !(poiKind in WATER_POI_DETAILS) || !selectedHexKey || !selectedSurfaceIsWater || (selectedLandPoi && !selectedWaterPoiKind)) return;
    if(waterPoiByKey.get(selectedHexKey)===poiKind) { closeEditors(); return; }
    const layer=new Map(waterPoiByKey); layer.set(selectedHexKey,poiKind);
    commitManualMap({...captureMap(),waterPoiByKey:layer});
  };
  const deleteSelectedWaterPoi = () => {
    if(mutationBlocked() || !selectedHexKey || notesSelectionRef.current !== selectedHexKey) return;
    if(!waterPoiByKey.has(selectedHexKey)) { closeEditors(); return; }
    const layer=new Map(waterPoiByKey); layer.delete(selectedHexKey);
    commitManualMap({...captureMap(),waterPoiByKey:layer});
  };
  const deleteSelectedPoi = () => {
    if(mutationBlocked() || notesSelectionRef.current !== selectedHexKey || !selectedRegion || !selectedHexKey) return;
    if(selectedHasCentralPoi){
      if(editableCapital)commitManualMap({...captureMap(),regions:regions.map(r=>r===selectedRegion?{...r,centralPoiKind:undefined,suppressCentralPoi:true}:r)});
      return;
    }
    if(!selectedRegion.pointsOfInterest.some(h=>hexKey(h)===selectedHexKey)) { closeEditors(); return; }
    const kinds={...selectedRegion.pointOfInterestKinds}; delete kinds[selectedHexKey];
    commitManualMap({...captureMap(),regions:regions.map(r=>r.id!==selectedRegion.id?r:{...r,
      pointsOfInterest:r.pointsOfInterest.filter(h=>hexKey(h)!==selectedHexKey),
      pointOfInterestKinds:Object.keys(kinds).length?kinds:undefined})});
  };
  const regionBiomeReason = (region: Region, biomeId: BiomeId): string | null => {
    const biome = BIOMES[biomeId];
    if (!biome || biome.heightLevel !== region.heightLevel)
      return language === 'ru' ? 'Другая высота' : 'Different height';
    const neighbors = new Set(region.hexes.flatMap(h => getHexNeighbors(h).map(hexKey)));
    if (regions.some(r => r.id !== region.id && r.hexes.some(h => neighbors.has(hexKey(h))) && biomeId !== r.biomeId && !isBiomesCompatible(biomeId, r.biomeId, BIOME_COMPATIBILITY_MATRIX)))
      return language === 'ru' ? 'Несовместимо с соседним регионом' : 'Incompatible with a neighboring region';
    return null;
  };
  const setSelectedRegionBiome = (biomeId: BiomeId) => {
    if (mutationBlocked() || !selectedRegion || notesSelectionRef.current !== selectedHexKey) return;
    // An unchanged legacy value remains a no-op even if its neighbors are incompatible.
    if (selectedRegion.biomeId === biomeId) { closeEditors(); return; }
    const reason = regionBiomeReason(selectedRegion, biomeId);
    if (reason) { setEditError(reason); return; }
    const biome = BIOMES[biomeId];
    commitManualMap({...captureMap(), regions: regions.map(r => r.id !== selectedRegion.id ? r : {...r,
      biomeId, biomeLabel: biome.label, biomePrimaryEmoji: biome.primaryEmoji,
      biomeSecondaryEmojis: [...biome.secondaryEmojis], biomeEmojiLabel: biome.primaryEmoji + biome.secondaryEmojis.join('')})}, false);
  };
  const selectedRegionRivers = selectedRegion ? getRiversForRegion(selectedRegion, rivers) : [];
  const selectedRegionRiverSectors = selectedRegion ? getRiverSectorsForRegion(selectedRegion, rivers) : [];
  const selectedRegionDebugRiverSectors = selectedRegion ? getRiverSectorsTouchingRegion(selectedRegion, rivers) : [];
  const selectedRegionRiver = selectedRegionDebugRiverSectors.length > 0
    ? rivers.find((river) => String(river.id) === String(selectedRegionDebugRiverSectors[0].riverId))
    : selectedRegionRivers[0];
  const selectedRegionConfluences = selectedRegion ? getRiverConfluencesForRegion(selectedRegion, rivers) : [];
  const selectedRegionLakes = selectedRegion ? getLakeSummariesForRegion(selectedRegion, hexTerrainByKey) : [];
  const selectedRegionRoadStats = selectedRegion ? (() => {
    const regionKeys = new Set(selectedRegion.hexes.map(hexKey));
    const roadIds = new Set<number>();
    let trail = 0;
    for (const r of roads) for (const s of r.segments) {
      if (regionKeys.has(hexKey(s.from)) || regionKeys.has(hexKey(s.to))) {
        if (s.kind === 'road') roadIds.add(r.id); else trail += 1;
      }
    }
    return { road: roadIds.size, trail };
  })() : { road: 0, trail: 0 };
  const selectedRegionGraph = selectedRegion ? riverGraphsByRegion.get(selectedRegion.id) : undefined;
  const selectedRegionSharedVertices = selectedRegion
    ? (regionSharedVerticesByRegion.get(selectedRegion.id) ?? { candidateVertices: [], neighborRegionVertices: [] })
    : { candidateVertices: [], neighborRegionVertices: [] };
  const selectedRegionRedVertices = useMemo(() => {
    const orangeKeys = new Set(selectedRegionSharedVertices.neighborRegionVertices.map((vertex) => vertex.key));
    return selectedRegionSharedVertices.candidateVertices.filter((vertex) => !orangeKeys.has(vertex.key));
  }, [selectedRegionSharedVertices]);
  const debugVerticesByRegion = useMemo(() => {
    const map = new Map<number, { key: string; x: number; y: number; type: 'red' | 'orange' | 'purple' }[]>();
    for (const region of regions) {
      const sharedVertices = regionSharedVerticesByRegion.get(region.id) ?? { candidateVertices: [], neighborRegionVertices: [] };
      const orangeKeys = new Set(sharedVertices.neighborRegionVertices.map((vertex) => vertex.key));
      const redVertices = sharedVertices.candidateVertices.filter((vertex) => !orangeKeys.has(vertex.key));
      const orangeVertices = sharedVertices.neighborRegionVertices;
      const centralHexVertices = region.centerHex ? getHexCornerPoints(region.centerHex) : [];
      const redSet = new Set(redVertices.map((vertex) => vertex.key));
      const orangeSet = new Set(orangeVertices.map((vertex) => vertex.key));
      const purpleSet = new Set(centralHexVertices.map((vertex) => vertex.key));
      const byKey = new Map<string, RiverVertex>();
      for (const vertex of [...centralHexVertices, ...orangeVertices, ...redVertices]) byKey.set(vertex.key, vertex);
      const merged = new Map<string, { key: string; x: number; y: number; type: 'red' | 'orange' | 'purple' }>();
      for (const [key, vertex] of byKey) {
        if (orangeSet.has(key)) merged.set(key, { ...vertex, type: 'orange' });
        else if (redSet.has(key)) merged.set(key, { ...vertex, type: 'red' });
        else if (purpleSet.has(key)) merged.set(key, { ...vertex, type: 'purple' });
      }

      map.set(region.id, Array.from(merged.values()));
    }
    return map;
  }, [regions, regionSharedVerticesByRegion]);
  const selectedRegionVertexUsage = selectedRegion ? regionExteriorVertexUsageByRegion.get(selectedRegion.id) : undefined;
  const selectedRedVertexFromHex = selectedRegion && selectedHex
    ? getHexCornerPoints(selectedHex).find((vertex) => selectedRegionRedVertices.some((redVertex) => redVertex.key === vertex.key))
    : undefined;
  const selectedRedVertexUsage = selectedRedVertexFromHex && selectedRegionVertexUsage
    ? selectedRegionVertexUsage.get(selectedRedVertexFromHex.key)
    : undefined;
  const selectedIssues = selectedRegion && selectedRegionRiver && selectedRegionGraph
    ? validateRiverEndpoints(selectedRegion, selectedRegionRiver, selectedRegionGraph)
    : [];
  const selectedCandidateBoundaryDebug = selectedRegion ? candidateBoundaryDebugByRegion.get(selectedRegion.id) : undefined;
  const [isMobileLayout, setIsMobileLayout] = useState(() => (typeof window === 'undefined' ? false : window.matchMedia(MOBILE_LAYOUT_QUERY).matches));
  const [isMapRotated, setIsMapRotated] = useState(false);
  const renderDetails = !kingdomJob && detailedRenderReady;
  const [showHexCoordinates, setShowHexCoordinates] = useState(false);
  const [mapToolbarHeight, setMapToolbarHeight] = useState(0);
  const [isSidePanelCollapsed, setIsSidePanelCollapsed] = useState(false);
  const [isHeaderLinksCollapsed, setIsHeaderLinksCollapsed] = useState(false);
  const headerLinksAutoCollapseTimerRef = useRef<number | null>(null);
  const displayMapWidth = busyFineView?.width ?? (isMapRotated ? positionedHexes.height : positionedHexes.width)+(fineDisplay?.viewStep===1?16:0);
  const displayMapHeight = busyFineView?.height ?? (isMapRotated ? positionedHexes.width : positionedHexes.height)+(fineDisplay?.viewStep===1?16:0);
  const mapRotationTransform = isMapRotated ? `translate(${positionedHexes.height} 0) rotate(90)` : undefined;
  const mapCardStyle = { '--map-toolbar-height': `${mapToolbarHeight}px` } as CSSProperties;
  const sidePanelToggleLabel = isSidePanelCollapsed ? t.showPanel : t.hidePanel;
  const headerLinksToggleLabel = isHeaderLinksCollapsed ? t.showHeaderLinks : t.hideHeaderLinks;
  const coarseTerrain = useMemo(() => {
    const regionBiomes = new Map(regions.map(region => [region.id, region.biomeId]));
    return new Map(positionedHexes.hexes.filter(hex => hex.kind !== 'candidate').map(hex => {
      const terrain = hexTerrainByKey.get(hex.key)?.terrainOverride;
      const id: TerrainKind = hex.kind === 'sea' || terrain === 'sea' ? 'sea' : terrain === 'lake' ? 'lake' :
        biomeOverrideByHexKey.get(hex.key) ?? regionBiomes.get(hex.regionId ?? -1) ?? FALLBACK_BIOME_ID;
      return [hex.key, id];
    }));
  }, [positionedHexes, regions, hexTerrainByKey, biomeOverrideByHexKey]);
  const fineActive = !!busyFineView || fineDisplay?.viewStep === 1;
  const coarseTextures = useMemo(() => !renderDetails || fineActive ? new Map<string, string>() : terrainTextures(
    positionedHexes.hexes.flatMap(hex => {
      const id = coarseTerrain.get(hex.key);
      return id ? [{q:hex.q, r:hex.r, color:engravingFor(id)!.color}] : [];
    }),
  ), [renderDetails, fineActive, positionedHexes, coarseTerrain]);

  useEffect(() => {
    headerLinksAutoCollapseTimerRef.current = window.setTimeout(() => {
      setIsHeaderLinksCollapsed(true);
      headerLinksAutoCollapseTimerRef.current = null;
    }, 120_000);

    return () => {
      if (headerLinksAutoCollapseTimerRef.current !== null) {
        window.clearTimeout(headerLinksAutoCollapseTimerRef.current);
        headerLinksAutoCollapseTimerRef.current = null;
      }
    };
  }, []);

  const toggleHeaderLinks = () => {
    setIsHeaderLinksCollapsed((value) => {
      const nextValue = !value;
      if (nextValue && headerLinksAutoCollapseTimerRef.current !== null) {
        window.clearTimeout(headerLinksAutoCollapseTimerRef.current);
        headerLinksAutoCollapseTimerRef.current = null;
      }
      return nextValue;
    });
  };

  useEffect(() => {
    if (isMobileLayout) {
      setMapToolbarHeight(0);
      return;
    }

    const toolbar = mapToolbarRef.current;
    if (!toolbar) return;

    const updateToolbarHeight = () => setMapToolbarHeight(toolbar.offsetHeight);
    updateToolbarHeight();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateToolbarHeight);
      return () => window.removeEventListener('resize', updateToolbarHeight);
    }

    const resizeObserver = new ResizeObserver(updateToolbarHeight);
    resizeObserver.observe(toolbar);

    return () => resizeObserver.disconnect();
  }, [isMobileLayout]);

  useEffect(() => {
    const mobileLayout = window.matchMedia(MOBILE_LAYOUT_QUERY);
    const syncMobileLayout = () => setIsMobileLayout(mobileLayout.matches);

    syncMobileLayout();
    mobileLayout.addEventListener('change', syncMobileLayout);

    return () => mobileLayout.removeEventListener('change', syncMobileLayout);
  }, []);

  const clampMapScale = (scale: number) => Math.min(MAX_MAP_SCALE*((automaticFineSceneRef.current??physicalGridRef.current)?.viewStep===1?6:1), Math.max(MIN_MAP_SCALE*((automaticFineSceneRef.current??physicalGridRef.current)?.viewStep===1?6:1), scale));

  const beginMapNavigation = () => {
    mapViewportRef.current?.classList.add('is-navigating');
    if (mapNavigationIdleRef.current !== null) clearTimeout(mapNavigationIdleRef.current);
    mapNavigationIdleRef.current = window.setTimeout(() => {
      mapNavigationIdleRef.current = null;
      // Release the cached raster so vectors regain full sharpness at the new scale.
      mapViewportRef.current?.classList.remove('is-navigating');
    }, 180);
  };

  // Navigation changes only the composited SVG layer, never React map state.
  const applyMapScale = (scale: number) => {
    const nextScale = clampMapScale(scale);
    mapScaleRef.current = nextScale;
    const svg = mapSvgRef.current;
    const stage = mapStageRef.current;
    if (svg && stage) {
      stage.style.width = `${svg.viewBox.baseVal.width * nextScale}px`;
      stage.style.height = `${svg.viewBox.baseVal.height * nextScale}px`;
      svg.style.transform = `translateZ(0) scale(${nextScale})`;
      svg.style.setProperty("--road-hit-width", `${44 / nextScale}px`);
      svg.style.setProperty("--crossing-hit-radius", `${22 / nextScale}px`);
      svg.querySelector('[data-fine-selected]')?.setAttribute('stroke-width',String(2/nextScale));
    }
    const overlay = selectedHexOverlayRef.current;
    if (overlay) {
      overlay.style.transform = `translateZ(0) scale(${nextScale})`;
      const outline = overlay.querySelector<SVGPolygonElement>('[data-selected-hex]');
      if (outline) {
        outline.setAttribute('stroke-width', `${2 / nextScale}`);
        outline.style.filter = `drop-shadow(0 0 ${1 / nextScale}px #0c1423)`;
      }
    }
    const vttOverlay = vttOverlayRef.current;
    if (vttOverlay) vttOverlay.style.transform = `translateZ(0) scale(${nextScale})`;
    const waterOverlay=waterDraftOverlayRef.current;
    if(waterOverlay){waterOverlay.style.transform=`translateZ(0) scale(${nextScale})`;waterOverlay.querySelectorAll('[data-water-draft-cell],[data-region-draft-cell],[data-region-target-contour]').forEach(node=>node.setAttribute('stroke-width',`${2/nextScale}`));waterOverlay.querySelectorAll('[data-region-map-target]').forEach(node=>node.setAttribute('r',`${22/nextScale}`));}
    return nextScale;
  };

  const updateMapScale = (scale: number) => {
    if (mapZoomFrameRef.current !== null) cancelAnimationFrame(mapZoomFrameRef.current);
    mapZoomFrameRef.current = null;
    pendingMapZoomRef.current = null;
    applyMapScale(scale);
  };

  const zoomMapAtPoint = (scale: number, clientX?: number, clientY?: number) => {
    if (importInFlight.current) return;
    beginMapNavigation();
    pendingMapZoomRef.current = { scale: clampMapScale(scale), clientX, clientY };
    if (mapZoomFrameRef.current !== null) return;
    mapZoomFrameRef.current = requestAnimationFrame(() => {
      mapZoomFrameRef.current = null;
      const pending = pendingMapZoomRef.current;
      pendingMapZoomRef.current = null;
      const viewport = mapViewportRef.current;
      const svg = mapSvgRef.current;
      if (!pending || !viewport || !svg) return;
      const previousScale = mapScaleRef.current;
      if (pending.scale === previousScale) return;
      const viewportRect = viewport.getBoundingClientRect();
      const focalX = pending.clientX ?? viewportRect.left + viewport.clientWidth / 2;
      const focalY = pending.clientY ?? viewportRect.top + viewport.clientHeight / 2;
      const before = svg.getBoundingClientRect();
      const mapX = (focalX - before.left) / previousScale;
      const mapY = (focalY - before.top) / previousScale;
      applyMapScale(pending.scale);
      const after = svg.getBoundingClientRect();
      viewport.scrollLeft += after.left + mapX * pending.scale - focalX;
      viewport.scrollTop += after.top + mapY * pending.scale - focalY;
    });
  };

  const panMapTo = (left: number, top: number) => {
    pendingMapPanRef.current = { left, top };
    if (mapPanFrameRef.current !== null) return;
    mapPanFrameRef.current = requestAnimationFrame(() => {
      mapPanFrameRef.current = null;
      const pending = pendingMapPanRef.current;
      pendingMapPanRef.current = null;
      if (pending && mapViewportRef.current) {
        mapViewportRef.current.scrollLeft = pending.left;
        mapViewportRef.current.scrollTop = pending.top;
      }
    });
  };

  const getTouchDistance = (touches: TouchList) => {
    const [first, second] = [touches.item(0), touches.item(1)];
    if (!first || !second) return 0;
    return Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY);
  };

  const getTouchCenter = (touches: TouchList) => {
    const [first, second] = [touches.item(0), touches.item(1)];
    if (!first || !second) return null;
    return {
      x: (first.clientX + second.clientX) / 2,
      y: (first.clientY + second.clientY) / 2
    };
  };

  const handleMapWheel = (event: Pick<WheelEvent<HTMLDivElement>, 'preventDefault' | 'deltaY' | 'deltaMode' | 'clientX' | 'clientY'>) => {
    event.preventDefault();
    if (!finishMapNameRef.current()) return;
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? (mapViewportRef.current?.clientHeight ?? 800) : 1);
    const zoomFactor = Math.exp(-delta * WHEEL_ZOOM_SENSITIVITY);
    zoomMapAtPoint((pendingMapZoomRef.current?.scale ?? mapScaleRef.current) * zoomFactor, event.clientX, event.clientY);
  };


  const handleMapMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.button !== 2) return;
    if (!finishMapNameRef.current()) { event.preventDefault(); return; }

    const viewport = mapViewportRef.current;
    if (!viewport) return;

    beginMapNavigation();
    viewport.focus({ preventScroll: true });
    mapDragRef.current = {
      pointerId: event.button,
      startX: event.clientX,
      startY: event.clientY,
      scrollLeft: viewport.scrollLeft,
      scrollTop: viewport.scrollTop
    };
    viewport.classList.add('is-dragging');
    event.preventDefault();
  };

  const handleMapMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    const drag = mapDragRef.current;
    const viewport = mapViewportRef.current;
    if (!drag || !viewport) return;

    const requiredButtonMask = drag.pointerId === 2 ? 2 : 1;
    if ((event.buttons & requiredButtonMask) === 0) {
      mapDragRef.current = null;
      viewport.classList.remove('is-dragging');
      return;
    }

    panMapTo(drag.scrollLeft - (event.clientX - drag.startX), drag.scrollTop - (event.clientY - drag.startY));
    event.preventDefault();
  };

  const handleMapMouseUp = () => {
    mapDragRef.current = null;
    mapViewportRef.current?.classList.remove('is-dragging');
  };

  const handleMapKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const viewport = mapViewportRef.current;
    if (!viewport) return;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key) && !finishMapNameRef.current()) {
      event.preventDefault(); return;
    }

    const step = event.shiftKey ? 120 : 40;
    switch (event.key) {
      case 'ArrowLeft':
        viewport.scrollLeft -= step;
        break;
      case 'ArrowRight':
        viewport.scrollLeft += step;
        break;
      case 'ArrowUp':
        viewport.scrollTop -= step;
        break;
      case 'ArrowDown':
        viewport.scrollTop += step;
        break;
      default:
        return;
    }

    event.preventDefault();
  };

  const handleMapTouchStart = (event: Pick<TouchEvent, 'touches'>) => {
    if (event.touches.length !== 2) {
      pinchZoomRef.current = null;
      return;
    }

    pinchZoomRef.current = {
      distance: getTouchDistance(event.touches),
      scale: mapScaleRef.current
    };
  };

  const handleMapTouchMove = (event: Pick<TouchEvent, 'touches' | 'preventDefault'>) => {
    if (!finishMapNameRef.current()) { event.preventDefault(); return; }
    if (event.touches.length !== 2 || !pinchZoomRef.current) return;
    event.preventDefault();

    const distance = getTouchDistance(event.touches);
    const center = getTouchCenter(event.touches);
    if (distance <= 0 || !center) return;

    zoomMapAtPoint(pinchZoomRef.current.scale * (distance / pinchZoomRef.current.distance), center.x, center.y);
  };

  const handleMapTouchEnd = (event: Pick<TouchEvent, 'touches'>) => {
    if (event.touches.length < 2) pinchZoomRef.current = null;
  };

  useEffect(() => {
    const viewport = mapViewportRef.current;
    if (!viewport) return;
    // React delegates wheel/touch as passive listeners; cancellation must be native.
    viewport.addEventListener('scroll', beginMapNavigation, { passive: true });
    viewport.addEventListener('wheel', handleMapWheel, { passive: false });
    viewport.addEventListener('touchstart', handleMapTouchStart, { passive: true });
    viewport.addEventListener('touchmove', handleMapTouchMove, { passive: false });
    viewport.addEventListener('touchend', handleMapTouchEnd);
    viewport.addEventListener('touchcancel', handleMapTouchEnd);
    return () => {
      viewport.removeEventListener('scroll', beginMapNavigation);
      viewport.removeEventListener('wheel', handleMapWheel);
      viewport.removeEventListener('touchstart', handleMapTouchStart);
      viewport.removeEventListener('touchmove', handleMapTouchMove);
      viewport.removeEventListener('touchend', handleMapTouchEnd);
      viewport.removeEventListener('touchcancel', handleMapTouchEnd);
      if (mapZoomFrameRef.current !== null) cancelAnimationFrame(mapZoomFrameRef.current);
      if (mapPanFrameRef.current !== null) cancelAnimationFrame(mapPanFrameRef.current);
      if (mapNavigationIdleRef.current !== null) clearTimeout(mapNavigationIdleRef.current);
    };
  }, []);

  const savedVttPoiIdentities = (map: MapSnapshot) => {
    if (!Object.keys(map.vttPoiSourceIds ?? {}).length) return {};
    const live = poiNameLocators(map);
    const ids = Object.fromEntries(Object.entries(map.vttPoiSourceIds ?? {}).filter(([key]) => live.has(key)));
    return Object.keys(ids).length ? {vttPoiSourceIds:ids} : {};
  };
  const createSaveData = (doc=captureDocument()): HexcrawlSaveData => ({
    schema: HEXCRAWL_SAVE_SCHEMA,
    generation: cloneGenerationState(doc.map.generation),
    version: doc.map.physicalGrid?.version===4?16:doc.map.physicalGrid?15:HEXCRAWL_SAVE_VERSION,
    savedAt: new Date().toISOString(),
    map: {
      ...(doc.map.physicalGrid?{physicalGrid:structuredClone(doc.map.physicalGrid)}:{}),
      ...(doc.map.knave===undefined?{}:{knave:structuredClone(doc.map.knave)}),
      ...(doc.map.world?{world:{...doc.map.world}}:{}),
      ...(doc.map.crowsSettlements?{crowsSettlements:structuredClone(doc.map.crowsSettlements)}:{}),
      ...(doc.map.crowsEnvironmentByHex?{crowsEnvironmentByHex:structuredClone(doc.map.crowsEnvironmentByHex)}:{}),
      seas:structuredClone(doc.map.seas).sort((a,b)=>a.id-b.id).map(sea=>({...sea,hexKeys:sea.hexKeys.sort(compareWaterHexes)})),
      nextSeaId:doc.map.nextSeaId,
      editorNames:structuredClone(doc.map.editorNames??{}),
      riverFeatures:structuredClone(doc.map.riverFeatures),
      tags:structuredClone(doc.map.tags??emptyTags()),
      ...(Object.keys(doc.map.poiDiscovery??{}).length?{poiDiscovery:{...doc.map.poiDiscovery}}:{}),
      ...savedVttPoiIdentities(doc.map),
      gmNotesByHexKey: {...doc.map.gmNotesByHexKey},
      kingdoms:doc.map.kingdoms, obstacles:doc.map.obstacles,
      regions:doc.map.regions,
      candidateHexes: doc.generationMode === 'classic'
        ? doc.map.candidateHexes.filter(hex => !isLakeHex(hex, doc.map.hexTerrainByKey))
        : doc.map.candidateHexes,
      rivers:doc.map.rivers,
      roads:doc.map.roads,
      crossings:doc.map.crossings,
      terrainByHexKey: Object.fromEntries(doc.map.hexTerrainByKey.entries()),
      waterPoiByHexKey: Object.fromEntries(doc.map.waterPoiByKey.entries()),
      biomeOverrideByHexKey: Object.fromEntries(doc.map.biomeOverrideByHexKey.entries()),
      toponyms: { seed: doc.map.toponymSeed, model: DEFAULT_TOPONYM_MODEL, names: doc.map.toponyms }
    },
    counters: {
      nextLakeId:doc.map.nextLakeId,
      nextRoadId:doc.map.nextRoadId, nextObstacleId:doc.map.nextObstacleId, nextRiverId:doc.map.nextRiverId
    },
    ui: {
      generationMode:doc.generationMode,
      ...(doc.map.knave?{knaveEnabled:doc.knaveEnabled??true}:{}),
      ...(doc.crowsEnabled?{crowsEnabled:true}:{}),
      selectedHex:doc.selectedHex,
      isMapRotated:doc.isMapRotated,
      mapScale:doc.mapScale
    }
  });

  const [playerArchive, setPlayerArchive] = useState<PlayerArchive>();
  const playerArchiveDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = playerArchiveDialog.current;
    if (dialog && playerArchive && !dialog.open) dialog.showModal();
  }, [playerArchive]);
  const [vttLaunchStatus, setVttLaunchStatus] = useState<'idle' | 'pending' | 'different-map' | 'room-changed' | 'room-check-unavailable' | 'invalid-save' | 'restore-unavailable' | 'error'>('idle');
  const [vttCacheStatus, setVttCacheStatus] = useState<'idle' | 'restored' | 'restore-error' | 'write-error'>('idle');
  const vttCachedRoom = useRef<{identity: string; masterKey: string; mapVersion?: string}>();
  const vttStagedRoom = useRef<{identity: string; masterKey: string; expiresAt: number}>();
  const vttRecoveryTarget = useRef<{
    sourceIdentity: string; save: HexcrawlSaveData; masterKey: string; stagedKeyAtSelection?: string;
  }>();
  const vttRoomLaunch = useRef<symbol>();
  type LiveRoomView = {
    position: AxialHex; revision: number; proposal: number | null; proposedRoute?: number[];
    routes?: (RoomArtwork['routes'][number] & {visibilityKey?: string})[];
    pois?: (RoomArtwork['pois'][number] & {visibilityKey?: string; openFields?: string[]})[]; rotated: boolean; mapMode: string; mapVersion: string;
    visibilityMode: VttVisibilityMode; visibility?: Record<string, VttVisibilityStatus>; history: string[]; playerPath: string | null; playerUrl?: string; detachedRecords?: VttDetachedRecord[];
  };
  const [vttKey, setVttKey] = useState<string>();
  const activeVttKey = useRef<string>();
  const [vttPlay, setVttPlay] = useState(false);
  const [vttPreviewRequested, setVttPreviewRequested] = useState(false);
  const vttAsPlayer = vttPlay && vttPreviewRequested;
  type PlayerProjection = RoomArtwork & {revision: number};
  const [vttProjection, setVttProjection] = useState<{key: string; view: PlayerProjection}>();
  const [vttProjectionError, setVttProjectionError] = useState(false);
  const [vttRouteMode, setVttRouteMode] = useState(false);
  const [vttSelectionMode, setVttSelectionMode] = useState(false);
  const [vttSelection, setVttSelection] = useState<string[]>([]);
  const clearVttSelection = () => setVttSelection([]);
  const [vttView, setVttView] = useState<LiveRoomView>();
  const vttObjectVisibility = vttPlay ? vttView?.visibility : undefined;
  const [vttConnected, setVttConnected] = useState(false);
  const [vttOffline, setVttOffline] = useState<VttRoomSnapshot>();
  const [vttImportIsOlder, setVttImportIsOlder] = useState(false);
  const [vttBackupChoice, setVttBackupChoice] = useState<{
    save: HexcrawlSaveData; layer: VttMasterSave; revision: number; hasLiveDocument: boolean;
  }>();
  const [vttRestorePolicy, setVttRestorePolicy] = useState<VttRestorePolicy>();
  const [vttRestoreMessage, setVttRestoreMessage] = useState<'changed' | 'failed'>();

  const persistedVtt = useRef<{key: string; revision: number}>();
  const saveConfirmedVtt = async (key: string, snapshot: VttRoomSnapshot) => {
    if (persistedVtt.current?.key === key && persistedVtt.current.revision >= snapshot.revision) return;
    const pending = {key, revision: snapshot.revision};
    persistedVtt.current = pending;
    try {
      await writeVttRoom(await vttRoomCacheKey(key), snapshot);
    } catch {
      if (persistedVtt.current === pending) persistedVtt.current = undefined;
    }
  };
  const [vttCommandBusy, setVttCommandBusy] = useState(false);
  const [vttCommandError, setVttCommandError] = useState<boolean | 'map-changed' | 'invalid-edit'>(false);
  const vttCommand = useRef(false);
  const acceptVttView = (key: string, view: LiveRoomView) => {
    if (activeVttKey.current !== key) return;
    setVttView(previous => previous && previous.revision >= view.revision ? previous : view);
    setVttConnected(true);
    const {position, revision, rotated, mapMode, history, visibilityMode} = view;
    void saveConfirmedVtt(key, {schema: 1, position, revision, rotated, mapMode, history, visibilityMode});
  };
  const attachVttRoom = (key: string) => {
    if (activeVttKey.current !== key) {
      activeVttKey.current = key;
      setVttPreviewRequested(false);
      setVttProjection(undefined);
      setVttProjectionError(false);
      setVttRouteMode(false);
      setVttSelectionMode(false);
      clearVttSelection();
      setVttView(undefined);
      setVttOffline(undefined);
      setVttConnected(false);
      setVttKey(key);
    }
    setVttPlay(true);
    setVttCommandError(false);
  };
  useEffect(() => {
    if (!vttPreview || !vttKey) return;
    const controller = new AbortController();
    const url = new URL('/state', vttPreview.url);
    void vttRoomCacheKey(vttKey).then(readVttRoom).then(snapshot => {
      if (!controller.signal.aborted && isVttSnapshot(snapshot)) setVttOffline(snapshot);
    }).catch(() => {});
    let retry: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const reply = await fetch(url, {headers: {authorization: 'Bearer ' + vttKey},
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(4000)])});
        if (!reply.ok) throw new Error('Room unavailable');
        const view = await reply.json() as LiveRoomView;
        if (!controller.signal.aborted) acceptVttView(vttKey, view);
      } catch {
        if (!controller.signal.aborted && activeVttKey.current === vttKey) setVttConnected(false);
      } finally {
        if (!controller.signal.aborted) retry = setTimeout(refresh, 500);
      }
    };
    void refresh();
    return () => { controller.abort(); clearTimeout(retry); };
  }, [vttKey]);
  const vttPendingImport = useRef<{save: HexcrawlSaveData; layer: VttMasterSave; revision: number}>();
  const [vttImportUpgrade, setVttImportUpgrade] = useState<{
    pending: NonNullable<typeof vttPendingImport.current>;
    snapshot: VttRoomSnapshot;
  }>();
  const [vttExportFailed, setVttExportFailed] = useState(false);
  const vttNativeSave = (save: ReturnType<typeof createSaveData>): ReturnType<typeof createSaveData> => {
    const grid = save.map.physicalGrid;
    if (!grid || grid.viewStep === 6) return save;
    // The stored zoom uses the saved grid's step. Preserve the view when
    // rewriting that step for the native-scale room and editor restoration.
    return {
      ...save,
      map: {...save.map, physicalGrid: {...grid, viewStep: 6}},
      ui: {...save.ui, mapScale: save.ui.mapScale * grid.viewStep / 6}
    };
  };
  const vttMapIdentity = (save: ReturnType<typeof createSaveData>) =>
    JSON.stringify([save.ui.generationMode, !!save.ui.knaveEnabled, !!save.ui.crowsEnabled, vttNativeSave(save).map]);
  const vttMapVersion = async (save: HexcrawlSaveData) => {
    const {generationMode, crowsEnabled, knaveEnabled, isMapRotated} = save.ui;
    const mode = generationMode === 'mythic' ? 'mythic' : crowsEnabled ? 'crows' : knaveEnabled ? 'knave' : 'classic';
    const digest = await vttDigest(JSON.stringify([mode, save.map]));
    return digest + ':' + Number(isMapRotated === true);
  };
  const vttAvailable = vttPreview && !fineActive && !automaticFinePreparing && (!editMode || !!vttKey);
  const vttStartHex = vttAvailable && selectedHex && positionedHexes.hexes.some(h => h.key === hexKey(selectedHex) && h.kind !== 'candidate')
    ? selectedHex : null;

  const vttRouteStrokes = () => mapSvgRef.current?.querySelectorAll<SVGPolylineElement | SVGLineElement>(
    '.rivers-layer > polyline.river-polyline, .rivers-layer > .river-direction-arrow, .rivers-layer > .river-rapid-mark, .roads-layer .road-line, .roads-layer .trail-line, .roads-layer .bridge-rail, .roads-layer .trail-ferry-mark'
  );
  const vttRouteSectionKey = (object: 'road' | 'river', id: string | number, section?: string | null) =>
    object + ':' + id + (section ? ':' + section.replace(/\./g, 'd').replace(/\|/g, '_') : '');
  const vttRouteKey = (stroke: SVGGeometryElement) => {
    const riverId = stroke.getAttribute('data-river-id');
    const road = stroke.closest('[data-road-id]');
    const roadId = road?.getAttribute('data-road-id');
    if (riverId) return vttRouteSectionKey('river', riverId, stroke.getAttribute('data-source-edge') ?? stroke.getAttribute('data-vtt-river-edge'));
    if (roadId) return vttRouteSectionKey('road', roadId, road?.getAttribute('data-source-segment') ?? road?.getAttribute('data-vtt-road-segment'));
  };
  const captureVttRoutes = () => {
    const renderedRoutes = vttRouteStrokes();
    return Array.from(renderedRoutes ?? [], stroke => {
      const kind = stroke.classList.contains('river-polyline') ? 'river'
        : stroke.classList.contains('river-direction-arrow') ? 'river-arrow'
        : stroke.classList.contains('river-rapid-mark') ? 'rapid'
        : stroke.classList.contains('bridge-rail') ? 'rail'
        : stroke.classList.contains('trail-ferry-mark') ? 'ferry'
        : stroke.classList.contains('trail-line') ? 'trail' : 'road';
      const points = stroke.tagName === 'polyline'
        ? stroke.getAttribute('points')!.split(' ').map(point => point.split(',').map(Number))
        : [['x1', 'y1'], ['x2', 'y2']].map(pair => pair.map(name => Number(stroke.getAttribute(name))));
      const style = getComputedStyle(stroke);
      const crossing = (kind === 'rail' || kind === 'ferry' || stroke.classList.contains('road-line--ford') ||
        stroke.classList.contains('trail-line--ford')) && stroke.closest('[data-vtt-crossing-anchor]')
        ?.getAttribute('data-vtt-crossing-anchor')?.split(',').map(Number);
      const visibilityKey = vttRouteKey(stroke);
      return {
        kind,
        ...(visibilityKey && {visibilityKey}),
        width: Number.parseFloat(style.strokeWidth),
        faded: Number(style.opacity) < 1,
        solid: style.strokeDasharray === 'none',
        ...(kind === 'river-arrow' ? {arrowSize: Number(stroke.getAttribute('data-vtt-arrow-size'))} : {}),
        ...(crossing ? {crossing: [crossing[0] - riverOffset.x, crossing[1] - riverOffset.y]} : {}),
        points: points.map(([x, y]) => [x - riverOffset.x, y - riverOffset.y])
      };
    });
  };

  const captureVttMasterLines = () => {
    const lines = mapSvgRef.current?.querySelectorAll<SVGLineElement>('.kingdom-boundaries > line, .obstacles-layer > line');
    return Array.from(lines ?? []).map(line => ({
      kind: line.parentElement?.classList.contains('kingdom-boundaries') ? 'kingdom' : 'obstacle',
      from: [Number(line.getAttribute('x1')) - riverOffset.x, Number(line.getAttribute('y1')) - riverOffset.y],
      to: [Number(line.getAttribute('x2')) - riverOffset.x, Number(line.getAttribute('y2')) - riverOffset.y],
      stroke: line.getAttribute('stroke')
    }));
  };

  const captureVttMarks = () => [
    ...renderedCrossings.map(({kind, x, y, roadId, roadSegmentKey}) => ({
      kind, x: x - riverOffset.x, y: y - riverOffset.y,
      visibilityKey: vttRouteSectionKey('road', roadId, roadSegmentKey)
    })),
    ...riverWaterfalls.map(({x, y, vertexKey}) => {
      const river = rivers.find(river => river.vertexPath.some(vertex => vertex.key === vertexKey));
      const index = river?.vertexPath.findIndex(vertex => vertex.key === vertexKey) ?? -1;
      const section = river && index >= 0
        ? edgeKey(river.vertexPath[index], river.vertexPath[index > 0 ? index - 1 : index + 1] ?? river.vertexPath[index])
        : undefined;
      return {kind: 'waterfall', x: x - riverOffset.x, y: y - riverOffset.y,
        ...(river && {visibilityKey: vttRouteSectionKey('river', river.id, section)})};
    })
  ];

  const captureVttPois = () => {
    const markers = mapSvgRef.current?.querySelectorAll<SVGGElement>('.emoji-layer > [data-vtt-poi-owner]');
    return Array.from(markers ?? []).flatMap(marker => {
      const cell = marker.getAttribute('data-engraved-poi')!;
      const [q, r] = cell.split(',').map(Number);
      const owner = marker.getAttribute('data-vtt-poi-owner')!;
      const fill = marker.querySelector('circle')!.getAttribute('fill');
      const point = (key: string, icon: string | null, label: string | null) => ({q, r, icon, fill, label,
        visibilityKey: vttPoiVisibilityKey(key, icon),
        authorFields: {name: editorNamesRef.current[key]?.[language]},
        discovery: discoveries.current[key] ?? (generationMode === 'classic' ? 'passage' : null)});
      const image = marker.querySelector('image')!;
      const points = [point(owner, image.getAttribute('href'), image.getAttribute('aria-label'))];
      const water = waterPoiByKey.get(cell);
      if (water && owner.startsWith('poi:')) {
        points.push(point(`waterPoi:${cell}`, getPoiSvgHref(water, true), getWaterPoiLabel(water, language)));
      }
      return points;
    });
  };

  const cacheVttMap = async (save: HexcrawlSaveData, masterKey: string, isCurrent = () => true,
    selection: Parameters<typeof writeVttMap>[4] = 'launch', revision?: number, mapVersion?: string) => {
    if (!vttPreview || !isCurrent()) return false;
    const binding = {identity:vttMapIdentity(save), masterKey, mapVersion:mapVersion ?? await vttMapVersion(save)};
    if (!isCurrent()) return false;
    let saved = true;
    try {
      await writeVttMap(vttPreview.url, save, masterKey, isCurrent, selection, revision);
      if (isCurrent() && (!vttStagedRoom.current || vttStagedRoom.current.masterKey === masterKey)) {
        await clearVttMapDraft(vttPreview.url);
        if (isCurrent()) vttStagedRoom.current = undefined;
      }
    } catch {
      saved = false;
    }
    if (!isCurrent()) return false;
    vttCachedRoom.current = binding;
    setVttCacheStatus(saved ? 'idle' : 'write-error');
    return saved;
  };

  const requestVttRoom = (url: string, save: HexcrawlSaveData, position: AxialHex, masterKey?: string,
    {verifyOnly, editRevision, editBase, editId, signal}: {
      verifyOnly?: boolean; editRevision?: number; editBase?: string; editId?: string; signal?: AbortSignal;
    } = {}) =>
    fetch(new URL('/open', url), {
      method: 'POST',
      headers: {'content-type': 'application/json', ...(masterKey ? {authorization: 'Bearer ' + masterKey} : {})},
      signal: signal ?? (editRevision !== undefined || verifyOnly ? AbortSignal.timeout(8000) : undefined),
      body: JSON.stringify({save, position, resume: Boolean(masterKey), ...(!masterKey ? {deferActivation: true} : {}),
        editRevision, editBase, editId, crossingArtworkVersion: 6,
        ...(verifyOnly ? {verifyOnly, routes: [], marks: []} : {
        routes: captureVttRoutes(), marks: captureVttMarks(),
        pois: captureVttPois(), masterLines: captureVttMasterLines()
      })})
    });

  const recoverVttMapEdit = async (url: string, masterKey: string, isCurrent: () => boolean) => {
    const edit = await readVttMapEdit(url, masterKey);
    if (!edit || !isCurrent()) return;
    const {save} = edit;
    assertHexcrawlSaveData(save);
    const resolveEdit = {revision:edit.before.revision, ...(edit.hasReceipt ? {id:edit.id} : {legacyMapVersion:await vttMapVersion(save)})};
    const response = await fetch(new URL('/open', url), {
      method:'POST', headers:{authorization:'Bearer ' + masterKey, 'content-type':'application/json'},
      signal:AbortSignal.timeout(8000), body:JSON.stringify({resolveEdit})
    });
    if (!response.ok) throw new Error('Unable to check pending map edit');
    const {masterPath, applied, view} = await response.json() as {masterPath: string; applied: boolean; view: LiveRoomView};
    if (masterPath !== '/master#' + masterKey || typeof applied !== 'boolean' ||
      typeof view?.mapVersion !== 'string' || !Number.isSafeInteger(view.revision) || view.revision <= edit.before.revision ||
      (applied && view.rotated !== (save.ui.isMapRotated === true))) throw new Error('Unexpected map edit outcome');
    if (!isCurrent()) return;
    const finished = await finishVttMapEdit(url, masterKey, edit.id, applied ? view.revision : undefined);
    if (!finished) throw new Error('Map edit was checked in another tab');
    return {applied, save, view};
  };

  const checkVttRoom = async (url: string, key: string) => {
    const response = await fetch(new URL('/open', url), {
      method: 'HEAD', headers: {authorization: 'Bearer ' + key}, signal: AbortSignal.timeout(3000)
    }).catch(() => undefined);
    if (response?.status === 204) return 'active';
    if (response?.status === 202) return 'reserved';
    if (response?.status === 404) return 'absent';
    return 'unavailable';
  };

  const parseVttLaunch = (draft: unknown) =>
    isRecord(draft) && isRecord(draft.vttLaunch) && typeof draft.vttLaunch.masterKey === 'string'
      && /^[A-Za-z0-9_-]{32}$/.test(draft.vttLaunch.masterKey)
      && typeof draft.vttLaunch.activationExpiresAt === 'number' && Number.isSafeInteger(draft.vttLaunch.activationExpiresAt)
      ? {save: draft.save, masterKey: draft.vttLaunch.masterKey, expiresAt: draft.vttLaunch.activationExpiresAt}
      : undefined;

  const findVttProfileLaunch = async (url: string, candidates: unknown[], isCurrent: () => boolean) => {
    let reserved: ReturnType<typeof parseVttLaunch>;
    for (const candidate of candidates) {
      const launch = parseVttLaunch(candidate);
      if (!launch || !isCurrent()) continue;
      const status = await checkVttRoom(url, launch.masterKey);
      if (!isCurrent()) return;
      if (status === 'active' || status === 'unavailable') return {launch, status} as const;
      if (status === 'absent') await discardVttLaunchDraft(url, launch.masterKey, launch.expiresAt).catch(() => {});
      else reserved ??= launch;
    }
    if (reserved) return {launch: reserved, status: 'reserved' as const};
  };

  const parseVttMapBinding = (record: unknown) =>
    isRecord(record) && 'save' in record && typeof record.masterKey === 'string' &&
      /^[A-Za-z0-9_-]{32}$/.test(record.masterKey)
      ? {save: record.save, masterKey: record.masterKey} : undefined;

  const selectVttRecovery = (confirmed: ReturnType<typeof parseVttMapBinding>,
    launch: ReturnType<typeof parseVttLaunch>, status: Awaited<ReturnType<typeof checkVttRoom>> | undefined) =>
    launch && (status === 'active' || status === 'unavailable' || !confirmed) ? launch : confirmed;

  const activateVttRoom = async (url: string, masterKey: string) => {
    const reply = await fetch(new URL('/activate', url), {method: 'POST',
      headers: {authorization: 'Bearer ' + masterKey}, signal: AbortSignal.timeout(5000)});
    if (!reply.ok) throw new Error('Unable to activate room');
  };

  const sendVttAction = async (kind: string, options = {}) => {
    if (!vttPreview || !vttKey || !vttView || !vttConnected || vttCommand.current) return;
    if (vttView.mapVersion !== vttCachedRoom.current?.mapVersion) return;
    vttCommand.current = true;
    setVttCommandBusy(true);
    setVttCommandError(false);
    try {
      const reply = await fetch(new URL('/state', vttPreview.url), {method: 'POST',
        headers: {authorization: 'Bearer ' + vttKey, 'content-type': 'application/json'},
        body: JSON.stringify({kind, revision: vttView.revision, ...options}),
        signal: AbortSignal.timeout(5000)});
      if (!reply.ok) throw new Error('Action not applied');
      const {view} = await reply.json() as {view: LiveRoomView};
      acceptVttView(vttKey, view);
      return true;
    } catch {
      if (activeVttKey.current === vttKey) setVttCommandError(true);
    } finally {
      vttCommand.current = false;
      setVttCommandBusy(false);
    }
  };

  const returnToVtt = async () => {
    if (!vttPreview || !vttKey || !renderDetails || vttCommand.current || mutationBlocked()) return;
    const save = vttNativeSave(createSaveData());
    const identity = vttMapIdentity(save);
    const revision = documentRevision.current;
    const isCurrent = () => activeVttKey.current === vttKey && documentRevision.current === revision;
    vttCommand.current = true;
    setVttCommandBusy(true);
    setVttCommandError(false);
    try {
      const url = vttPreview.url;
      await withVttMapEditLock(url, vttKey, async () => {
        const recovered = await recoverVttMapEdit(url, vttKey, isCurrent);
        if (!isCurrent()) return;
        if (recovered) {
          acceptVttView(vttKey, recovered.view);
          if (recovered.applied) {
            const confirmed = vttMapIdentity(recovered.save);
            if (confirmed !== identity || recovered.view.rotated !== (save.ui.isMapRotated === true)) {
              setVttCommandError('map-changed');
              return;
            }
            vttCachedRoom.current = {identity:confirmed, masterKey:vttKey, mapVersion:recovered.view.mapVersion};
          }
        }
        const view = recovered?.view ?? vttView;
        const editBase = vttCachedRoom.current?.mapVersion;
        if (view && view.mapVersion !== editBase) {
          setVttPlay(false);
          setVttCommandError('map-changed');
          return;
        }
        if (vttCachedRoom.current?.identity === identity && (!view || save.ui.isMapRotated === view.rotated)) {
          setVttPlay(true);
          return;
        }
        if ((!vttConnected && !recovered) || !view || !editBase) return;
        const {revision: roomRevision, position, rotated, mapMode, history} = view;
        const edit = {id:crypto.randomUUID(), hasReceipt:true as const, save,
          before:{schema:1 as const, revision:roomRevision, position, rotated, mapMode, history}};
        if (!await stageVttMapEdit(url, vttKey, edit)) throw new Error('Another map edit is awaiting confirmation');
        if (!isCurrent()) {
          await finishVttMapEdit(url, vttKey, edit.id);
          return;
        }
        const reply = await requestVttRoom(url, save, position, vttKey, {editRevision:roomRevision, editBase, editId:edit.id});
        if (!reply.ok) {
          if ([400, 409, 413].includes(reply.status)) {
            await finishVttMapEdit(url, vttKey, edit.id);
            if (activeVttKey.current !== vttKey) return;
            const failure = await reply.json().catch(() => undefined);
            setVttCommandError(failure?.code === 'map-changed' ? 'map-changed' : reply.status === 409 ? true : 'invalid-edit');
            return;
          }
          throw new Error('Map edit confirmation unavailable');
        }
        const {masterPath, view: confirmedView} = await reply.json() as {masterPath: string; view: LiveRoomView};
        if (masterPath !== '/master#' + vttKey || confirmedView?.revision !== roomRevision + 1 ||
            typeof confirmedView.mapVersion !== 'string' ||
            confirmedView.rotated !== (save.ui.isMapRotated === true)) throw new Error('Unexpected map edit confirmation');
        if (!await finishVttMapEdit(url, vttKey, edit.id, confirmedView.revision)) throw new Error('Map edit was checked in another tab');
        acceptVttView(vttKey, confirmedView);
        if (activeVttKey.current === vttKey) vttCachedRoom.current = {identity, masterKey:vttKey, mapVersion:confirmedView.mapVersion};
        if (isCurrent()) setVttPlay(true);
      });
    } catch {
      if (activeVttKey.current === vttKey) setVttCommandError(true);
    } finally {
      vttCommand.current = false;
      setVttCommandBusy(false);
    }
  };

  const openVttPreview = async (newGame=false) => {
    if (!vttPreview || !vttAvailable || !vttStartHex || !renderDetails || documentBusy() || vttRoomLaunch.current || vttLaunchStatus === 'pending') return;
    const launch = Symbol();
    const revision = documentRevision.current;
    vttRoomLaunch.current = launch;
    const isCurrent = () => vttRoomLaunch.current === launch && documentRevision.current === revision;
    let unclaimedKey: string | undefined;
    const discardSupersededLaunch = () => {
      if (isCurrent()) return false;
      if (vttRoomLaunch.current === launch) setVttLaunchStatus('idle');
      return true;
    };
    setVttLaunchStatus('pending');
    try {
      let save = vttNativeSave(createSaveData());
      let position = vttStartHex;
      let replacement: ReturnType<typeof prepareSavedDocument> | undefined;
      const identity = vttMapIdentity(save);
      const cached = vttCachedRoom.current;
      let masterKey = !newGame && cached?.identity === identity ? cached.masterKey : undefined;
      let pendingUntil: number | undefined;
      const staged = vttStagedRoom.current;
      const retry = vttRecoveryTarget.current;
      const pinned = !newGame && retry?.sourceIdentity === identity ? retry : undefined;
      const profileRecovery = !newGame && staged?.identity === identity &&
        isVttProfileLaunch(vttPreview.url, staged.masterKey);
      if (pinned || profileRecovery) {
        let target: {save: unknown; masterKey: string} | undefined = pinned;
        if (pinned && staged?.identity === identity && staged.masterKey !== pinned.stagedKeyAtSelection) {
          // A later launch from this tab takes over once its master has opened it.
          const status = await checkVttRoom(vttPreview.url, staged.masterKey);
          if (discardSupersededLaunch()) return;
          if (status === 'unavailable') {
            setVttLaunchStatus('room-check-unavailable');
            return;
          }
          if (status === 'active') target = {save, masterKey: staged.masterKey};
        }
        if (!target) {
          const [candidates, confirmed] = await Promise.all([
            readVttLaunchDrafts(vttPreview.url, true), readVttMap(vttPreview.url, true)
          ]);
          const found = await findVttProfileLaunch(vttPreview.url, candidates, isCurrent);
          if (discardSupersededLaunch()) return;
          if (found?.status === 'unavailable') {
            setVttLaunchStatus('room-check-unavailable');
            return;
          }
          target = selectVttRecovery(parseVttMapBinding(confirmed), found?.launch, found?.status);
          if (found?.status === 'reserved' && target === found.launch) pendingUntil = found.launch.expiresAt;
        }
        masterKey = target?.masterKey;
        if (target) {
          const restoredSave = target.save;
          assertHexcrawlSaveData(restoredSave);
          if (pendingUntil === undefined && target !== pinned) {
            // Keep the selected game across transient failures before its map
            // can be applied, including when it lives on a different map.
            vttRecoveryTarget.current = {
              sourceIdentity: identity, save: restoredSave, masterKey: target.masterKey, stagedKeyAtSelection: staged?.masterKey
            };
          }
          if (vttMapIdentity(restoredSave) !== identity) {
            save = vttNativeSave(restoredSave);
            replacement = prepareSavedDocument(save);
            position = replacement.prepared.selectedHex ?? vttStartHex;
          }
        } else {
          vttStagedRoom.current = undefined;
          await clearVttMapDraft(vttPreview.url).catch(() => {});
        }
      } else if (!newGame && staged) {
        const status = await checkVttRoom(vttPreview.url, staged.masterKey);
        if (discardSupersededLaunch()) return;
        if (status === 'absent') {
          await discardVttLaunchDraft(vttPreview.url, staged.masterKey, staged.expiresAt).catch(() => {});
          if (discardSupersededLaunch()) return;
          vttStagedRoom.current = undefined;
        }
        if (status === 'unavailable') {
          setVttLaunchStatus('room-check-unavailable');
          return;
        }
        if (status !== 'absent' && (status === 'active' || !masterKey || masterKey === staged.masterKey)) {
          if (staged.identity !== vttMapIdentity(save)) {
            setVttLaunchStatus('different-map');
            return;
          }
          masterKey = staged.masterKey;
          if (status === 'reserved') pendingUntil = staged.expiresAt;
        }
      }
      if (!masterKey && !cached && !vttStagedRoom.current) {
        // Stage an unlinked map while its first room opens. An existing
        // binding remains authoritative until a replacement is confirmed.
        forgetVttMap(vttPreview.url);
        await writeVttMapDraft(vttPreview.url, save, isCurrent).catch(() => {
          if (isCurrent()) setVttCacheStatus('write-error');
        });
      }
      if (discardSupersededLaunch()) return;
      if (masterKey && pendingUntil === undefined) {
        const key = masterKey;
        const url = vttPreview.url;
        const recovered = await withVttMapEditLock(url, key, async () => {
          try {
            return await recoverVttMapEdit(url, key, isCurrent);
          } catch (error) {
            const pending = await readVttMapEdit(url, key);
            if (!replacement && isVttSnapshot(pending?.before)) return {offline:pending.before};
            throw error;
          }
        });
        if (discardSupersededLaunch()) return;
        if (recovered && 'offline' in recovered) {
          // A live snapshot may already refer to the unconfirmed map. Show
          // the saved baseline without polling until the edit can be checked.
          setVttOffline(recovered.offline);
          setVttPlay(true);
          setVttLaunchStatus('room-check-unavailable');
          return;
        }
        if (recovered?.applied) {
          vttCachedRoom.current = {identity:vttMapIdentity(recovered.save), masterKey, mapVersion:recovered.view.mapVersion};
          vttRecoveryTarget.current = undefined;
          applySavedDocument(prepareSavedDocument(recovered.save), false);
          attachVttRoom(masterKey);
          acceptVttView(masterKey, recovered.view);
          setVttLaunchStatus('idle');
          return;
        }
      }
      const response = await requestVttRoom(vttPreview.url, save, position, masterKey, {verifyOnly:Boolean(replacement)}).catch(() => undefined);
      if (response?.status === 409) {
        if (discardSupersededLaunch()) return;
        const conflict = await response.json().catch(() => null);
        if (discardSupersededLaunch()) return;
        if (conflict?.code === 'room-changed') {
          setVttLaunchStatus('room-changed');
        } else if (conflict?.code === 'different-map' || conflict?.error === 'The room belongs to another map') {
          setVttLaunchStatus('different-map');
        } else {
          setVttLaunchStatus('error');
        }
        return;
      }
      if (masterKey && !replacement && pendingUntil === undefined &&
        (!response || response.status === 404 || response.status === 503)) {
        if (discardSupersededLaunch()) return;
        const saved = await vttRoomCacheKey(masterKey).then(readVttRoom).catch(() => undefined);
        if (discardSupersededLaunch()) return;
        if (!isVttSnapshot(saved)) throw new Error('No confirmed room snapshot');
        attachVttRoom(masterKey);
        setVttOffline(saved);
        setVttLaunchStatus('idle');
        return;
      }
      if (masterKey && response?.status === 404 && pendingUntil !== undefined) {
        if (discardSupersededLaunch()) return;
        await activateVttRoom(vttPreview.url, masterKey);
        if (discardSupersededLaunch()) return;
        if (profileRecovery) vttStagedRoom.current = undefined;
        await cacheVttMap(save, masterKey, isCurrent);
        if (discardSupersededLaunch()) return;
        if (replacement) applySavedDocument(replacement, false);
        attachVttRoom(masterKey);
        setVttLaunchStatus('idle');
        return;
      }
      if (!response?.ok) throw new Error('Unable to open room');
      const {masterPath, activationExpiresAt, revision: roomRevision, snapshot, mapVersion} = await response.json();
      const openedKey = typeof masterPath === 'string' && /^\/master#([A-Za-z0-9_-]{32})$/.exec(masterPath)?.[1];
      if (!openedKey || (masterKey && openedKey !== masterKey)) throw new Error('Unexpected master room');
      if (!masterKey) unclaimedKey = openedKey;
      if (discardSupersededLaunch()) return;
      if (!masterKey && Number.isSafeInteger(activationExpiresAt)) {
        // Persist before activation, so a fresh editor can recover the
        // reservation if the page or connection closes mid-launch.
        await writeVttLaunchDraft(vttPreview.url, {save, vttLaunch:{masterKey:openedKey, activationExpiresAt}}, isCurrent).catch(() => {
          if (isCurrent()) setVttCacheStatus('write-error');
        });
        if (discardSupersededLaunch()) return;
        vttStagedRoom.current = {identity, masterKey:openedKey, expiresAt:activationExpiresAt};
        // A missing activation reply cannot tell us whether the room went live.
        // Keep its durable reservation for the next open to reconcile.
        unclaimedKey = undefined;
        await activateVttRoom(vttPreview.url, openedKey);
        if (discardSupersededLaunch()) return;
      }
      unclaimedKey = undefined;
      const immediateCreation = !masterKey && !Number.isSafeInteger(activationExpiresAt);
      if (pinned || profileRecovery) vttStagedRoom.current = undefined;
      const boundVersion = isVttSnapshot(snapshot) && 'mapVersion' in snapshot ? snapshot.mapVersion : mapVersion;
      const roomRotated = typeof boundVersion === 'string' ? boundVersion.endsWith(':1') : save.ui.isMapRotated;
      if (save.ui.isMapRotated !== roomRotated) {
        save = {...save, ui:{...save.ui, isMapRotated:roomRotated}};
        if (replacement) {
          assertHexcrawlSaveData(save);
          replacement = prepareSavedDocument(save);
        }
      }
      await cacheVttMap(save, openedKey, isCurrent, immediateCreation ? 'explicit' : 'launch',
        isVttSnapshot(snapshot) ? snapshot.revision : Number.isSafeInteger(roomRevision) ? roomRevision : undefined,
        typeof boundVersion === 'string' ? boundVersion : undefined);
      if (discardSupersededLaunch()) return;
      vttRecoveryTarget.current = undefined;
      if (replacement) applySavedDocument(replacement, false);
      else if (typeof roomRotated === 'boolean') setIsMapRotated(roomRotated);
      attachVttRoom(openedKey);
      setVttImportIsOlder(false);
      setVttLaunchStatus('idle');
    } catch {
      if (discardSupersededLaunch()) return;
      setVttLaunchStatus('error');
    } finally {
      if (unclaimedKey) {
        // Only unactivated creations are eligible for deletion. The server
        // expires them if the reply or this best-effort cancellation is lost.
        void fetch(new URL('/open', vttPreview.url), {method:'DELETE',
          headers:{authorization:'Bearer ' + unclaimedKey}, keepalive:true}).catch(() => {});
        void discardVttLaunchDraft(vttPreview.url, unclaimedKey).catch(() => {});
      }
      if (vttRoomLaunch.current === launch) vttRoomLaunch.current = undefined;
    }
  };

  const handleExportVttGame = async () => {
    if (!vttPreview || documentBusy() || importInFlight.current) return;
    const room = vttCachedRoom.current;
    if (!room) return;
    const save = vttNativeSave(createSaveData());
    if (room.identity !== vttMapIdentity(save)) {
      setVttExportFailed(true);
      return;
    }
    setVttExportFailed(false);
    try {
      const url = new URL('/open', vttPreview.url);
      url.searchParams.set('backup', '1');
      const response = await fetch(url, {headers: {authorization: 'Bearer ' + room.masterKey}});
      if (!response.ok) throw new Error('Room snapshot unavailable');
      const snapshot: unknown = await response.json();
      if (!isVttSnapshot(snapshot)) throw new Error('Invalid room snapshot');
      const {mapVersion, ...confirmed} = snapshot;
      if (mapVersion !== room.mapVersion || snapshot.rotated !== (save.ui.isMapRotated === true)) {
        throw new Error('Room map is out of date');
      }
      const privateSave = {...save, vttMaster: {version: 1, masterKey: room.masterKey, snapshot:snapshot.recovery ? snapshot : confirmed}};
      const blob = new Blob([JSON.stringify(privateSave, null, 2)], {type: 'application/json;charset=utf-8'});
      downloadBlob(blob, `${EXPORT_FILE_PREFIX}-vtt-master-${getTimestampForFilename()}.json`);
    } catch {
      setVttExportFailed(true);
    }
  };

  const readLiveMasterDocument = async (masterKey: string): Promise<VttMasterDocument | null> => {
    if (!vttPreview) throw new Error('VTT unavailable');
    const url = new URL('/open', vttPreview.url);
    url.searchParams.set('document', '1');
    const response = await fetch(url, {headers:{authorization:'Bearer ' + masterKey}, signal:AbortSignal.timeout(8000)});
    if ([400, 401, 403, 404].includes(response.status)) return null;
    if (!response.ok) throw new Error('Master room unavailable');
    const value = await response.json() as VttMasterDocument;
    if (!isVttSnapshot(value.snapshot) || typeof value.snapshot.mapVersion !== 'string') throw new Error('Invalid live revision');
    if (value.save) assertHexcrawlSaveData(value.save);
    return value;
  };

  const mapForLiveMaster = async (live: VttMasterDocument, fallback: HexcrawlSaveData) => {
    const candidate = live.save ?? {...fallback, ui:{...fallback.ui, isMapRotated:live.snapshot.rotated}};
    if (await vttMapVersion(candidate) !== live.snapshot.mapVersion) throw new Error('Current master map unavailable');
    return candidate;
  };

  const resumeImportedVtt = async () => {
    const pending = vttPendingImport.current;
    if (!vttPreview || !pending) return;
    const {save, layer, revision} = pending;
    const isCurrent = () => vttPendingImport.current === pending && documentRevision.current === revision;
    if (!isCurrent()) {
      vttPendingImport.current = undefined;
      setVttLaunchStatus('invalid-save');
      return;
    }
    setVttLaunchStatus('pending');
    try {
      if (layer.snapshot.recovery) {
        const live = await readLiveMasterDocument(layer.masterKey);
        if (!isCurrent()) return;
        if (!live) {
          vttPendingImport.current = undefined;
          await writeVttMapDraft(vttPreview.url, save).catch(() => setVttCacheStatus('write-error'));
          setVttLaunchStatus('invalid-save');
          return;
        }
        const currentSave = await mapForLiveMaster(live, save);
        if (!isCurrent()) return;
        if (live.snapshot.revision > layer.snapshot.revision) {
          assertHexcrawlSaveData(currentSave);
          applySavedDocument(prepareSavedDocument(currentSave), false);
        }
        const currentRevision = documentRevision.current;
        await finishImportedVtt(currentSave, layer, live.snapshot,
          () => vttPendingImport.current === pending && documentRevision.current === currentRevision);
        if (activeVttKey.current === layer.masterKey && live.snapshot.revision > layer.snapshot.revision) {
          setVttBackupChoice({save, layer, revision:live.snapshot.revision, hasLiveDocument:!!live.save});
          setVttRestorePolicy(undefined);
          setVttRestoreMessage(undefined);
        }
        return;
      }
      const response = await requestVttRoom(vttPreview.url, save, layer.snapshot.position, layer.masterKey, {verifyOnly:true});
      if (!isCurrent()) return;
      if ([400, 401, 403, 404, 409].includes(response.status)) {
        vttPendingImport.current = undefined;
        await writeVttMapDraft(vttPreview.url, save).catch(() => setVttCacheStatus('write-error'));
        setVttLaunchStatus('invalid-save');
        return;
      }
      if (!response.ok) throw new Error('Room unavailable');
      const {masterPath, snapshot, artworkUpgradeNeeded} = await response.json();
      if (masterPath !== '/master#' + layer.masterKey || !isVttSnapshot(snapshot)) throw new Error('Unexpected master room');
      if (!isCurrent()) return;
      if (artworkUpgradeNeeded === true) {
        setIsMapRotated(snapshot.rotated);
        setVttImportUpgrade({pending, snapshot});
        return;
      }
      await finishImportedVtt(save, layer, snapshot, isCurrent);
    } catch {
      if (vttPendingImport.current === pending) setVttLaunchStatus('restore-unavailable');
    }
  };

  const finishImportedVtt = async (save: HexcrawlSaveData, layer: VttMasterSave, snapshot: VttRoomSnapshot,
    isCurrent: () => boolean, restoredRevision = snapshot.revision) => {
    if (!isCurrent()) return;
    await saveConfirmedVtt(layer.masterKey, snapshot);
    if (!isCurrent()) return;
    const aligned = {...save, ui:{...save.ui, isMapRotated:snapshot.rotated}};
    const version = 'mapVersion' in snapshot && typeof snapshot.mapVersion === 'string' ? snapshot.mapVersion : undefined;
    await cacheVttMap(aligned, layer.masterKey, isCurrent, 'explicit', snapshot.revision, version);
    if (!isCurrent()) return;
    setIsMapRotated(snapshot.rotated);
    vttPendingImport.current = undefined;
    attachVttRoom(layer.masterKey);
    setVttImportIsOlder(restoredRevision > layer.snapshot.revision);
    setVttLaunchStatus('idle');
  };

  const applyVttBackupChoice = async () => {
    const choice = vttBackupChoice;
    if (!choice || !vttRestorePolicy || !vttPreview || vttCommand.current ||
        activeVttKey.current !== choice.layer.masterKey) return;
    const {masterKey} = choice.layer;
    const revision = documentRevision.current;
    const isCurrent = () => activeVttKey.current === masterKey && documentRevision.current === revision;
    setVttCommandBusy(true);
    vttCommand.current = true;
    setVttRestoreMessage(undefined);
    try {
      const response = await fetch(new URL('/open', vttPreview.url), {
        method:'POST', headers:{authorization:'Bearer ' + masterKey, 'content-type':'application/json'},
        body:JSON.stringify({restoreBackup:{save:choice.save, snapshot:choice.layer.snapshot,
          expectedRevision:choice.revision, policy:vttRestorePolicy}}),
        signal:AbortSignal.timeout(12000)
      });
      if (!isCurrent()) return;
      const conflict = response.status === 409;
      if (!conflict && !response.ok) throw new Error('Backup rejected');
      const live = conflict ? await readLiveMasterDocument(masterKey) : await response.json() as VttMasterDocument;
      if (!live || !isVttSnapshot(live.snapshot) || (!conflict && !live.save)) throw new Error('Restored document unavailable');
      const candidate = await mapForLiveMaster(live, choice.save);
      assertHexcrawlSaveData(candidate);
      if (!isCurrent()) return;
      applySavedDocument(prepareSavedDocument(candidate), false);
      const appliedRevision = documentRevision.current;
      const stillOpen = () => activeVttKey.current === masterKey && documentRevision.current === appliedRevision;
      await cacheVttMap(candidate, masterKey, stillOpen, 'explicit', live.snapshot.revision, live.snapshot.mapVersion);
      if (!stillOpen()) return;
      await saveConfirmedVtt(masterKey, live.snapshot);
      setVttRestorePolicy(undefined);
      if (conflict) {
        setVttBackupChoice({...choice, revision:live.snapshot.revision, hasLiveDocument:!!live.save});
        setVttRestoreMessage('changed');
      } else {
        setVttBackupChoice(undefined);
        setVttImportIsOlder(false);
      }
    } catch {
      if (activeVttKey.current === masterKey) setVttRestoreMessage('failed');
    } finally {
      vttCommand.current = false;
      setVttCommandBusy(false);
    }
  };

  useEffect(() => {
    if (!vttPreview || !vttImportUpgrade || !renderDetails || isImporting ||
      isMapRotated !== vttImportUpgrade.snapshot.rotated) return;
    const {pending, snapshot} = vttImportUpgrade;
    const {save, layer, revision} = pending;
    const isCurrent = () => vttPendingImport.current === pending && documentRevision.current === revision;
    if (renderedDocumentRevision !== revision || !isCurrent()) {
      setVttImportUpgrade(undefined);
      if (vttPendingImport.current === pending) {
        vttPendingImport.current = undefined;
        setVttLaunchStatus('invalid-save');
      }
      return;
    }
    // The imported editor SVG has committed. Resume rechecks the exact map
    // digest before replacing legacy artwork in the existing live room.
    setVttImportUpgrade(undefined);
    importInFlight.current = true;
    setIsImporting(true);
    const upgrade = async () => {
      try {
        const resume = await requestVttRoom(vttPreview.url, save, snapshot.position, layer.masterKey,
          {signal:AbortSignal.timeout(8000)});
        if (!resume.ok) throw new Error('Unable to upgrade room artwork');
        if (!isCurrent()) return;
        const verify = await requestVttRoom(vttPreview.url, save, snapshot.position, layer.masterKey, {verifyOnly:true});
        if (!verify.ok) throw new Error('Unable to verify room artwork');
        const restored = await verify.json();
        if (restored.masterPath !== '/master#' + layer.masterKey || restored.artworkUpgradeNeeded !== false ||
          !isVttSnapshot(restored.snapshot)) throw new Error('Unexpected artwork upgrade');
        await finishImportedVtt(save, layer, restored.snapshot, isCurrent, snapshot.revision);
      } catch {
        if (vttPendingImport.current === pending) setVttLaunchStatus('restore-unavailable');
      } finally {
        importInFlight.current = false;
        setIsImporting(false);
      }
    };
    void upgrade();
  }, [vttImportUpgrade, renderDetails, isImporting, isMapRotated, renderedDocumentRevision]);

  const loadLatestVttMap = async () => {
    if (!vttPreview || !vttKey || !vttView || vttCommand.current || mutationBlocked()) return;
    const url = vttPreview.url;
    const revision = documentRevision.current;
    const isCurrent = () => activeVttKey.current === vttKey && documentRevision.current === revision;
    vttCommand.current = true;
    setVttCommandBusy(true);
    try {
      await withVttMapEditLock(url, vttKey, async () => {
        await recoverVttMapEdit(url, vttKey, isCurrent);
        if (!isCurrent()) return;
        const binding = parseVttMapBinding(await readVttRoomMap(url, vttKey));
        if (!binding || !isCurrent()) return;
        const {save} = binding;
        assertHexcrawlSaveData(save);
        const version = await vttMapVersion(save);
        const response = await requestVttRoom(url, save, vttView.position, vttKey, {verifyOnly:true});
        if (!response.ok) throw new Error('Room map does not match the saved copy');
        const {masterPath, snapshot} = await response.json();
        if (masterPath !== '/master#' + vttKey || !isVttSnapshot(snapshot) ||
            !('mapVersion' in snapshot) || snapshot.mapVersion !== version) throw new Error('Room map does not match the saved copy');
        if (!isCurrent()) return;
        applySavedDocument(prepareSavedDocument(save), false);
        vttCachedRoom.current = {identity:vttMapIdentity(save), masterKey:vttKey, mapVersion:version};
        setVttCommandError(false);
        setVttPlay(true);
      });
    } catch {
      if (isCurrent()) setVttCommandError('map-changed');
    } finally {
      vttCommand.current = false;
      setVttCommandBusy(false);
    }
  };

  const handleExportPng = async () => {
    updateObstacleDraft(null); setSelectedObstacleId(null);
    if(roadDraftRef.current&&!roadFeatureResolutionRef.current) {if(finishRoadDraft())pendingRoadExport.current='png';return;}
    if (documentBusy() || !renderDetails) return;
    finishNotesGroup();
    if (!mapSvgRef.current) return;
    try {
      await exportSvgToPng(mapSvgRef.current, `${EXPORT_FILE_PREFIX}-${getTimestampForFilename()}.png`);
      trackGoal('export_png');
    } catch (error) {
      console.error('PNG export failed', error);
      window.alert(pngExportErrorText(error, language));
    }
  };

  const pendingNameExport = useRef(false);
  const handleExportJson = () => {
    updateObstacleDraft(null); setSelectedObstacleId(null);
    if(roadDraftRef.current&&!roadFeatureResolutionRef.current) {if(finishRoadDraft())pendingRoadExport.current='json';return;}
    if (nameDraftRef.current) {
      const revision = documentRevision.current;
      if (!finishInlineName()) return;
      if (revision !== documentRevision.current) { pendingNameExport.current = true; return; }
    }
    if(documentBusy())return;
    finishNotesGroup();
    const saveData = createSaveData();
    const blob = new Blob([JSON.stringify(saveData, null, 2)], { type: 'application/json;charset=utf-8' });
    downloadBlob(blob, `${EXPORT_FILE_PREFIX}-${getTimestampForFilename()}.json`);
    trackGoal('export_json');
  };

  useEffect(() => { if (pendingNameExport.current && !documentBusy()) { pendingNameExport.current = false; handleExportJson(); } }, [renderedDocumentRevision]);

  useEffect(()=>{const kind=pendingRoadExport.current;if(kind&&!documentBusy()){pendingRoadExport.current=null;if(kind==='png')void handleExportPng();else handleExportJson();}},[renderedDocumentRevision]);
  const handleImportJsonClick = () => {
    updateObstacleDraft(null); setSelectedObstacleId(null);
    if(mutationBlocked()) return;
    jsonImportInputRef.current?.click();
  };
  const prepareSavedDocument = (parsed: ValidatedHexcrawlSaveData) => {
    const detached=structuredClone(parsed);
    const imported=splitImportedRegions(detached);
    if (imported!==detached) assertHexcrawlSaveData(imported);
    const terrain=new Map(Object.entries(imported.map.terrainByHexKey));
    const hexes=imported.map.regions.flatMap(r=>r.hexes);
    const classic = (imported.ui.generationMode ?? 'classic') === 'classic';
    const blockedGrowthKeys = getSeaHexKeys(terrain);
    if (classic) {
      for (const [key, entry] of terrain) {
        if (entry.terrainOverride === 'lake') blockedGrowthKeys.add(key);
      }
    }
    const frontier = getCandidateHexes(hexes, blockedGrowthKeys);
    const frontierKeys = new Set(frontier.map(hexKey));
    const savedCandidates = imported.map.candidateHexes ?? [];
    let candidates = frontier;
    if (imported.version >= 7) {
      const savedKeys = savedCandidates.map(hexKey);
      const unique = new Set(savedKeys).size === savedKeys.length;
      if (unique && classic && savedCandidates.every(candidate =>
        frontierKeys.has(hexKey(candidate)) || isLakeHex(candidate, terrain)
      )) {
        // Preserve valid saved order while removing lake entries and filling omissions.
        const retained = savedCandidates.filter(candidate => frontierKeys.delete(hexKey(candidate)));
        candidates = [...retained, ...frontier.filter(candidate => frontierKeys.has(hexKey(candidate)))];
      } else if (unique && savedKeys.length === frontier.length && savedKeys.every(key => frontierKeys.has(key))) {
        candidates = savedCandidates;
      }
    }
    const seed=imported.map.toponyms?.seed ?? legacyToponymSeed(imported.map.regions);
    const retainedNames=imported.map.toponyms?.names ?? {};
    const names={...synchronizeToponyms(retainedNames,getToponymEntities(imported.map.regions,imported.map.rivers,terrain),seed),...retainedNames};
    const validSelection=new Set([...hexes.map(hexKey),...candidates.map(hexKey),...terrain.keys()]);
    const obstacleData=imported.version>=5
      ? {obstacles:(imported.map.obstacles ?? []) as EditableObstacle[],nextObstacleId:normalizeObstacleCounter((imported.map.obstacles ?? []) as EditableObstacle[],imported.counters.nextObstacleId!)}
      : migrateLegacyObstacles(imported.map.obstacles as Obstacle[] | undefined);
    const riverData=imported.version>=7
      ? {riverFeatures:structuredClone(imported.map.riverFeatures!),nextRiverId:imported.counters.nextRiverId!}
      : migrateRiverEditing(imported.map.rivers);
    const seaData=imported.version>=9?{seas:imported.map.seas!,nextSeaId:imported.map.nextSeaId!}:migrateSeas(terrain);
    const selection=imported.ui.selectedHex;
    const after:DocumentSnapshot={
      map:{physicalGrid:imported.map.physicalGrid,world:imported.map.world,crowsSettlements:imported.map.crowsSettlements,crowsEnvironmentByHex:imported.map.crowsEnvironmentByHex,
        vttPoiSourceIds:imported.map.vttPoiSourceIds,
        poiDiscovery:{...Object.fromEntries(Object.entries(imported.map.knave?.discoveryByPoi??{}).map(([key,value])=>[key,value.mode])),...imported.map.poiDiscovery},
        knave:imported.map.knave?{...imported.map.knave,discoveryByPoi:{}}:undefined,...riverData,...seaData,editorNames:imported.version>=8?structuredClone(imported.map.editorNames??{}):{},tags: imported.map.tags??emptyTags(),gmNotesByHexKey: Object.fromEntries(Object.entries(imported.map.gmNotesByHexKey ?? {}).filter(([,text]) => text !== '')), generation: imported.generation ?? createGenerationState(seed >>> 0), kingdoms:imported.map.kingdoms ?? [],...obstacleData,regions:imported.map.regions,
        candidateHexes:candidates,rivers:imported.map.rivers,roads:imported.map.roads,crossings:imported.map.crossings,
        hexTerrainByKey:terrain,waterPoiByKey:new Map(Object.entries(imported.map.waterPoiByHexKey ?? {})),
        biomeOverrideByHexKey:new Map(Object.entries(imported.map.biomeOverrideByHexKey ?? {})),toponyms:names,toponymSeed:seed,
        nextLakeId:Math.max(imported.counters.nextLakeId,Math.max(0,...Array.from(terrain.values(),t=>t.lakeId??0))+1),
        nextRoadId:Math.max(imported.counters.nextRoadId,Math.max(0,...imported.map.roads.map(r=>r.id))+1)},
      requiresFineAdaptation:!imported.map.physicalGrid,generationHistory:[],generationMode:imported.ui.generationMode ?? 'classic',knaveEnabled:imported.ui.knaveEnabled??!!imported.map.knave,crowsEnabled:imported.ui.crowsEnabled,
      selectedHex:!hexes.length&&!terrain.size?START_HEX:selection&&validSelection.has(hexKey(selection))?selection:null,
      isMapRotated:imported.ui.isMapRotated,mapScale:clamp(imported.ui.mapScale,MIN_MAP_SCALE*(imported.map.physicalGrid?.viewStep===1?6:1),MAX_MAP_SCALE*(imported.map.physicalGrid?.viewStep===1?6:1))
    };
    const prepared=copyDocument(after);
    return {prepared, scene:validateAcceptedLakeShores(prepared.map), legacy:!imported.generation};
  };
  const applySavedDocument = (
    {prepared, scene, legacy}: ReturnType<typeof prepareSavedDocument>,
    recordUndo: boolean
  ) => {
    if (recordUndo) {
      const transaction={before:copyDocument(captureDocument()),after:copyDocument(prepared)};
      setUndoHistory(current=>[...current,transaction].slice(-100));
      setRedoHistory([]);
    }
    if(scene)preparedAutomaticSceneRef.current={map:prepared.map,state:scene};
    applyPreparedDocument(prepared);
    setEditMode(false);
    setLegacyNotice(legacy);
    setGenerationError(null);
  };
  useEffect(() => {
    if (!vttPreview) return;
    let cancelled = false;
    const restore = async () => {
      try {
        const [draft, cached, candidates] = await Promise.all([
          readVttMapDraft(vttPreview.url), readVttMap(vttPreview.url), readVttLaunchDrafts(vttPreview.url)
        ]);
        if (cancelled) return;
        let record = parseVttMapBinding(cached);
        const staged = isRecord(draft) && isVttMasterSave(draft.vttMaster)
          ? {save: draft.save, layer: draft.vttMaster}
          : undefined;
        let launch = parseVttLaunch(draft);
        let launchStatus: Awaited<ReturnType<typeof checkVttRoom>> | undefined =
          launch ? await checkVttRoom(vttPreview.url, launch.masterKey) : undefined;
        if (cancelled) return;
        const retryProfile = launchStatus === 'absent' && launch && isVttProfileLaunch(vttPreview.url, launch.masterKey);
        if (launch && launchStatus === 'absent') {
          await discardVttLaunchDraft(vttPreview.url, launch.masterKey, launch.expiresAt).catch(() => {});
          if (retryProfile) {
            await clearVttMapDraft(vttPreview.url).catch(() => {});
            record = parseVttMapBinding(await readVttMap(vttPreview.url, true)) ?? record;
          }
        }
        if (draft === undefined || retryProfile) {
          const list = retryProfile ? await readVttLaunchDrafts(vttPreview.url, true) : candidates;
          const found = await findVttProfileLaunch(vttPreview.url, list, () => !cancelled);
          if (found) {
            ({launch, status: launchStatus} = found);
            rememberVttLaunchDraft(vttPreview.url, launch.masterKey, true);
          }
        }
        if (record && !draft && !launch) {
          const masterKey = record.masterKey;
          try {
            const url = vttPreview.url;
            const recovered = await withVttMapEditLock(url, masterKey, () =>
              recoverVttMapEdit(url, masterKey, () => !cancelled));
            if (recovered?.applied) {
              const {position, revision, rotated, mapMode, history} = recovered.view;
              await saveConfirmedVtt(masterKey, {schema:1, position, revision, rotated, mapMode, history});
            }
          } catch {
            if (!cancelled) setVttLaunchStatus('room-check-unavailable');
          }
          record = parseVttMapBinding(await readVttRoomMap(vttPreview.url, masterKey)) ?? record;
        }
        const activeLaunch = launchStatus === 'active' ? launch : undefined;
        const saved = staged ? staged.save : launch ? selectVttRecovery(record, launch, launchStatus)?.save
          : draft ?? (record ? record.save : cached) ?? await findVttExpiredMap(vttPreview.url);
        if (cancelled || saved === undefined) return;
        assertHexcrawlSaveData(saved);
        if (launch && launchStatus !== 'absent') {
          const launchSave = launch.save;
          assertHexcrawlSaveData(launchSave);
          vttStagedRoom.current = {identity:vttMapIdentity(launchSave), masterKey:launch.masterKey, expiresAt:launch.expiresAt};
        }
        applySavedDocument(prepareSavedDocument(saved), false);
        const launchSaved = !activeLaunch || await cacheVttMap(vttNativeSave(saved), activeLaunch.masterKey, () => !cancelled);
        if (!activeLaunch && (draft === undefined || launch) && typeof record?.masterKey === 'string' && /^[A-Za-z0-9_-]{32}$/.test(record.masterKey)) {
          try {
            const roomSave = record.save;
            assertHexcrawlSaveData(roomSave);
            const mapVersion = await vttMapVersion(vttNativeSave(roomSave));
            if (cancelled) return;
            vttCachedRoom.current = {identity:vttMapIdentity(roomSave), masterKey:record.masterKey, mapVersion};
            rememberVttMap(vttPreview.url, record.masterKey);
          } catch {
            // A stale confirmed map must not prevent recovery of the current draft.
          }
        }
        if (launchSaved) setVttCacheStatus('restored');
        if (launchStatus === 'unavailable') setVttLaunchStatus('room-check-unavailable');
        if (staged) {
          vttPendingImport.current = {save: saved, layer: staged.layer, revision: documentRevision.current};
          await resumeImportedVtt();
        }
      } catch {
        if (!cancelled) setVttCacheStatus('restore-error');
      } finally {
        if (!cancelled) {
          importInFlight.current = false;
          setIsImporting(false);
        }
      }
    };
    void restore();
    return () => { cancelled = true; };
  }, []);

  const handleImportJson = async (event: ChangeEvent<HTMLInputElement>) => {
    const file=event.target.files?.[0]; event.target.value='';
    if(!file || mutationBlocked()) return;
    importInFlight.current=true; setIsImporting(true);
    let stage='read';
    try {
      const text=await readTextFile(file); stage='json';
      const parsed:unknown=JSON.parse(text);
      stage='validation';
      if (isPlayerArchive(parsed)) {
        setPlayerArchive(readPlayerArchive(parsed));
        return;
      }
      assertHexcrawlSaveData(parsed);
      stage='preparation';
      const {vttMaster, ...save} = parsed as ValidatedHexcrawlSaveData & {vttMaster?: unknown};
      applySavedDocument(prepareSavedDocument(save), true);
      vttRoomLaunch.current = undefined;
      activeVttKey.current = undefined;
      setVttKey(undefined);
      setVttView(undefined);
      setVttOffline(undefined);
      setVttImportIsOlder(false);
      setVttBackupChoice(undefined);
      setVttRestorePolicy(undefined);
      setVttRestoreMessage(undefined);
      setVttConnected(false);
      setVttPlay(false);
      vttCachedRoom.current = undefined;
      vttStagedRoom.current = undefined;
      vttRecoveryTarget.current = undefined;
      vttPendingImport.current = undefined;
      setVttImportUpgrade(undefined);
      setVttLaunchStatus('idle');
      setVttExportFailed(false);
      trackGoal('import_json');
      if (vttPreview) {
        forgetVttMap(vttPreview.url);
        await clearVttMapDraft(vttPreview.url).catch(() => setVttCacheStatus('write-error'));
        if (vttMaster !== undefined) {
          if (!isVttMasterSave(vttMaster)) {
            setVttLaunchStatus('invalid-save');
            return;
          }
          const nativeSave = vttNativeSave(save);
          vttPendingImport.current = {save: nativeSave, layer: vttMaster, revision: documentRevision.current};
          await writeVttMapDraft(vttPreview.url, {save: nativeSave, vttMaster}).catch(() => setVttCacheStatus('write-error'));
          await resumeImportedVtt();
        }
      }
    } catch(error) {
      console.error('JSON import failed', {stage, path: error instanceof SaveValidationError ? error.path : '$'});
      const path=error instanceof SaveValidationError?error.path:'$';
      const category=language==='ru'
        ? ({read:'ошибка чтения файла',json:'ошибка синтаксиса JSON',validation:'некорректные данные',preparation:'ошибка подготовки карты'}[stage])
        : ({read:'file read error',json:'invalid JSON syntax',validation:'invalid map data',preparation:'map preparation error'}[stage]);
      const reason=error instanceof SaveValidationError
        ? language==='ru'&&error.reason==='two distinct adjacent hexes'?'нужны два разных соседних гекса':error.reason
        :category;
      window.alert(language==='ru'?`Не удалось загрузить JSON: ${category} (${path}: ${reason}). Текущая карта сохранена.`
        :`Failed to load JSON: ${category} (${path}: ${reason}). Your current map is intact.`);
    } finally { importInFlight.current=false; setIsImporting(false); }
  };

  const poiPolicy=()=>({mode:generationMode,landKinds:(region:Pick<Region,'biomeLandType'>)=>generationMode==='mythic'?mythicPoiChoices(region.biomeLandType==='settled',false):[...EDITABLE_POI_KIND_ORDER.filter(k=>!(k in MYTHIC_POI)||k==='ruins'),...(knaveRef.current?['natural_place','structure']:[])],waterKinds:getWaterPoiKindPool,inKingdomArea:(id:number,h:AxialHex)=>{const kingdom=kingdoms.find(k=>k.id===id);return !!kingdom&&kingdomKeys(kingdom.origin).has(hexKey(h));}});
  const currentPoiDraft=(draft:PoiDraft|null):draft is PoiDraft=>!!draft&&poiDraftRef.current===draft&&draft.revision===documentRevision.current&&draft.token===poiDocumentToken.current&&!documentBusy();
  const poiCommandError=(error:unknown)=>{
    const code=(error as {code?:string})?.code,ru=language==='ru';
    const texts:Record<string,[string,string]>={central_poi:['Центральная точка связана с центром региона. Измените её тип или имя на месте.','The central point is bound to the region center. Edit its type or name in place.'],ambiguous_poi:['На этом гексе несколько объектов; перенос неоднозначен.','Several objects share this hex; the move is ambiguous.'],occupied_poi_target:['Гекс уже занят точкой интереса.','This hex already has a point of interest.'],poi_environment_mismatch:['Наземную точку нельзя переносить в воду, а водную — на сушу.','Land and water points need matching terrain.'],unknown_poi_target:['Выберите существующий гекс карты.','Choose an existing map hex.'],poi_kind_mismatch:['Тип точки несовместим с назначением.','The point type is incompatible with its destination.'],poi_kingdom_mismatch:['Перенос между королевствами здесь недоступен.','Moving between kingdoms is unavailable here.'],poi_myth_area:['Миф должен оставаться в дикой местности внутри области королевства.','A Myth must stay in a wild region inside its kingdom area.'],poi_myth_duplicate:['В целевом регионе уже есть Миф.','The destination region already has a Myth.'],water_poi_in_mythic:['Водные точки можно переносить в режиме Classic.','Move water points in Classic mode.'],poi_path_dependency:['С исходным гексом связан путь. Отмените перенос и измените путь явно.','A path touches the source hex. Discard this move and edit the path explicitly.'],poi_identity_conflict:['В назначении есть данные другой точки; перезапись запрещена.','Other point data exists at the destination;overwriting is blocked.'],coordinate:['Нужны канонические целые координаты q/r.','Enter canonical integer q/r coordinates.'],stale_poi_move:['Карта изменилась. Выберите точку заново.','The map changed. Select the point again.']};
    const details=(error as {details?:string[]})?.details??[];
    return (code&&texts[code]?texts[code][ru?0:1]:(ru?'Перенос недоступен.':'Move unavailable.'))+(details.length?` (${details.slice(0,6).join('; ')})`:'');
  };
  const resetPoiDraft=(expected=poiDraft)=>{if(poiDraftRef.current!==expected)return false;updatePoiDraft(null);setEditError(null);setTimeout(()=>infoFocusRef.current?.focus(),0);return true;};
  const startPoiDraft=(source:PoiLocator)=>{
    if(!editMode||mutationBlocked()||notesComposingRef.current||obstacleDraftRef.current||!finishInlineName()||source.hexKey!==selectedHexKey)return false;
    try{const original={...captureMap(),tags:tagsRef.current};preparePoiMove(original,{source,targetKey:source.hexKey},poiPolicy());}
    catch(error){setEditError(poiCommandError(error));return false;}
    finishNotesGroup();clearNotesDraft();closeEditors();updatePoiDraft({id:++poiDraftSerial.current,revision:documentRevision.current,token:poiDocumentToken.current,source,q:'',r:'',ambiguous:[]});return true;
  };
  const changePoiTarget=(q:string,r:string,expected=poiDraft)=>{if(!currentPoiDraft(expected))return false;updatePoiDraft({...expected,q,r,ambiguous:[]});setEditError(null);return true;};
  const preparePoiDraft=(draft:PoiDraft)=>{
    if(!currentPoiDraft(draft))throw new PoiMoveError('stale_poi_move');
    if(draft.q===''||draft.r===''||draft.ambiguous.length)throw new PoiMoveError('unknown_poi_target');
    const original={...captureMap(),tags:tagsRef.current},map=preparePoiMove(original,{source:draft.source,targetKey:`${draft.q},${draft.r}`},poiPolicy());
    if(original.knave&&map!==original){const from=poiLocatorKey(draft.source),to=draft.source.kind==='water'?`waterPoi:${draft.q},${draft.r}`:`poi:${map.regions.find(r=>r.hexes.some(h=>hexKey(h)===`${draft.q},${draft.r}`))!.id}:${draft.q},${draft.r}`;map.knave=remapKnavePois(original.knave,knaveMapContext(original),knaveMapContext(map),new Map([[from,to]]));}
    return {original,map};
  };
  const finishPoiDraft=(expected=poiDraft):boolean=>{
    const draft=poiDraftRef.current;if(!draft)return !expected;
    if(draft!==expected||!currentPoiDraft(draft)||notesComposingRef.current||dirtyNameDraft())return false;
    try{const {original,map}=preparePoiDraft(draft);if(map===original){resetPoiDraft(draft);return true;}
      const before=copyDocument(captureDocument()),after=copyDocument({...captureDocument(),map:prepareSourceTransition(original,map,new Map([[poiLocatorKey(draft.source),draft.source.kind==='water'?`waterPoi:${draft.q},${draft.r}`:`poi:${map.regions.find(r=>r.hexes.some(c=>hexKey(c)===`${draft.q},${draft.r}`))!.id}:${draft.q},${draft.r}`]])),selectedHex:{q:Number(draft.q),r:Number(draft.r)}});
      const scene=validateAcceptedLakeShores(after.map);
      assertHexcrawlSaveData(createSaveData(after));recordTransaction(before,after,scene?{preparedScene:scene}:undefined);applyPreparedDocument(after);return true;
    }catch(error){setEditError(lakeSourceError(error)??poiCommandError(error));return false;}
  };
  const poiPreview=(()=>{if(!poiDraft)return null;try{return {plan:preparePoiDraft(poiDraft),error:null,code:null};}catch(error){return {plan:null,error:poiCommandError(error),code:(error as {code?:string}).code};}})();
  const requestPoiExit=(action:()=>void)=>{const draft=poiDraftRef.current;if(!draft)return;setPoiExitRequest({draft,action});};
  const resolvePoiExit=(choice:'finish'|'discard'|'stay')=>{
    const request=poiExitRequest;if(!request)return false;
    if(choice==='stay'){setPoiExitRequest(null);return true;}
    if(!currentPoiDraft(request.draft)){setPoiExitRequest(null);return false;}
    if(choice==='finish'){if(!finishPoiDraft(request.draft))return false;}else resetPoiDraft(request.draft);
    setPoiExitRequest(null);setTimeout(()=>request.action(),0);return true;
  };
  const currentKnaveDraft=(draft:KnaveDraft|null):draft is KnaveDraft=>!!draft&&knaveDraftRef.current===draft&&draft.revision===documentRevision.current&&draft.token===poiDocumentToken.current&&draft.hexKey===notesSelectionRef.current&&!documentBusy();
  const changeKnaveDraft=(patch:Partial<Pick<KnaveDraft,'difficulty'|'mode'>>,expected=knaveDraft,poiKey=knaveDiscoveryKey)=>{
    if(!editMode||generationMode!=='classic'||!selectedHexKey)return false;
    if(expected?!currentKnaveDraft(expected):mutationBlocked()||notesComposingRef.current||obstacleDraftRef.current||!finishInlineName())return false;
    const context=knaveMapContext(captureMap());if(!context.hexes.has(selectedHexKey))return false;
    if(patch.difficulty!==undefined&&!context.dryHexes.has(selectedHexKey))return false;
    if('mode' in patch&&(!poiKey||(expected&&expected.poiKey!==poiKey)))return false;
    const previous=poiKey?discoveries.current[poiKey]:undefined;
    const draft=expected??{id:++knaveDraftSerial.current,revision:documentRevision.current,token:poiDocumentToken.current,hexKey:selectedHexKey,poiKey,difficulty:knaveRef.current?.difficultyByHex[selectedHexKey]??'unspecified',mode:previous??'passage'};
    finishNotesGroup();clearNotesDraft();updateKnaveDraft({...draft,...patch});return true;
  };
  const resetKnaveDraft=(expected=knaveDraftRef.current)=>{if(knaveDraftRef.current!==expected)return false;updateKnaveDraft(null);return true;};
  const finishKnaveDraft=(expected=knaveDraftRef.current)=>{
    if(!expected)return true;
    if(!currentKnaveDraft(expected)||knaveComposing.current)return false;
    try{
      const original=knaveRef.current,context=knaveMapContext(captureMap());
      const next=original && context.dryHexes.has(expected.hexKey)?setKnaveDifficulty(original,context,expected.hexKey,expected.difficulty):original;
      const map=captureMap();
      const changed=expected.poiKey!==null && (map.poiDiscovery?.[expected.poiKey]??'passage')!==expected.mode;
      if(next===original&&!changed){resetKnaveDraft(expected);return true;}
      return commitManualMap({...map,knave:next,poiDiscovery:changed?{...map.poiDiscovery,[expected.poiKey!]:expected.mode}:map.poiDiscovery},false);
    }catch{setKnaveError(language==='ru'?'Не удалось сохранить свойства точки.':'Could not save point properties.');return false;}
  };
  const requestKnaveExit=(action:()=>void)=>{const draft=knaveDraftRef.current;if(draft)setKnaveExitRequest({draft,action});};
  const stayInKnaveEditor=()=>{setKnaveExitRequest(null);setTimeout(()=>{if(knaveFocusReturn.current?.isConnected)knaveFocusReturn.current.focus();},0);};
  const resolveKnaveExit=(choice:'finish'|'discard'|'stay')=>{
    const request=knaveExitRequest;if(!request)return false;
    if(choice==='stay'){stayInKnaveEditor();return true;}
    if(!currentKnaveDraft(request.draft)){setKnaveExitRequest(null);return false;}
    if(choice==='finish'){if(!finishKnaveDraft(request.draft))return false;}else resetKnaveDraft(request.draft);
    setKnaveExitRequest(null);setTimeout(request.action,0);return true;
  };
  const poiClickGate=(event:React.MouseEvent<HTMLDivElement>)=>{
    if(knaveDraftRef.current){
      if((event.target as Element).closest('[data-knave-panel],[data-knave-exit-dialog],[data-poi-done],[data-poi-export],[data-poi-navigation],.side-panel-toggle'))return;
      const target=(event.target as Element).closest<HTMLElement>('button,a,input,select,polygon.hex');
      if(target){event.preventDefault();event.stopPropagation();requestKnaveExit(()=>{if(target.isConnected)target.dispatchEvent(new MouseEvent('click',{bubbles:true}));});}return;
    }
    if((event.target as Element).closest('[data-myth-material]')){guardMaterialRead(event);return;}
    if(!poiDraftRef.current||(event.target as Element).closest('[data-poi-panel],[data-poi-done],[data-poi-exit-dialog],[data-poi-export],[data-poi-navigation],.map-viewport,.side-panel-toggle'))return;
    const target=(event.target as Element).closest<HTMLElement>('button,a,input,select');if(!target)return;
    event.preventDefault();event.stopPropagation();requestPoiExit(()=>{if(target.isConnected)target.click();});
  };
  const poiSelectGate=(event:React.FormEvent<HTMLDivElement>)=>{
    if(knaveDraftRef.current&&!(event.target as Element).closest('[data-knave-panel],[data-knave-exit-dialog]')&&event.target instanceof HTMLSelectElement){
      const target=event.target,value=target.value;event.preventDefault();event.stopPropagation();requestKnaveExit(()=>{if(target.isConnected){target.value=value;target.dispatchEvent(new Event('change',{bubbles:true}));}});return;
    }
    if(!poiDraftRef.current||(event.target as Element).closest('[data-poi-panel],[data-poi-exit-dialog]')||!(event.target instanceof HTMLSelectElement))return;
    const target=event.target,value=target.value;event.preventDefault();event.stopPropagation();requestPoiExit(()=>{if(!target.isConnected)return;target.value=value;target.dispatchEvent(new Event('change',{bubbles:true}));});
  };
  const nameTypeLabels = language === 'ru'
    ? {region:'Регион', settlement:'Поселение', river:'Река', lake:'Озеро', kingdom:'Королевство',poi:'Точка интереса',waterPoi:'Водная точка',sea:'Море',road:'Путь',obstacle:'Препятствие',crossing:'Переправа',rapid:'Порог',waterfall:'Водопад'}
    : {region:'Region', settlement:'Settlement', river:'River', lake:'Lake', kingdom:'Kingdom',poi:'Point of interest',waterPoi:'Water point',sea:'Sea',road:'Path',obstacle:'Barrier',crossing:'Crossing',rapid:'Rapids',waterfall:'Waterfall'};
  const stableNameObjects=useMemo(()=>editorObjects({seas:seaIdentity.seas,regions,rivers,roads,crossings,obstacles,hexTerrainByKey,waterPoiByKey,riverFeatures:riverFeatureOverrides}),[seaIdentity,regions,rivers,roads,crossings,obstacles,hexTerrainByKey,waterPoiByKey,riverFeatureOverrides]);
  const nameTargetHex = (key:string):AxialHex|null => {
    const object=stableNameObjects.find(o=>o.key===key);if(object)return object.hex??null;
    const [type,id,coord]=key.split(':');
    const existing=new Map<string,AxialHex>();
    for(const r of regions)for(const h of r.hexes)existing.set(hexKey(h),h);
    for(const k of hexTerrainByKey.keys()){const [q,r]=k.split(',').map(Number);existing.set(k,{q,r});}
    const sorted=[...existing.values()].sort((a,b)=>a.q-b.q||a.r-b.r);
    if(type==='region'){const r=regions.find(r=>r.id===Number(id));return r&&r.hexes.some(h=>isSameHex(h,r.centerHex))?r.centerHex:null;}
    if(type==='settlement'||type==='poi')return existing.get(coord)??null;
    if(type==='waterPoi')return existing.get(id)??null;
    if(type==='lake')return sorted.find(h=>{const t=hexTerrainByKey.get(hexKey(h));return t?.terrainOverride==='lake'&&t.lakeId===Number(id);})??null;
    if(type==='river'){
      const river=rivers.find(r=>r.id===Number(id));if(!river)return null;
      const edges=new Set(river.vertexPath.slice(1).map((v,i)=>getRiverEdgeKey(river.vertexPath[i],v)));
      const touches=(h:AxialHex)=>getHexEdgeKeys(h).size>0&&[...getHexEdgeKeys(h)].some(e=>edges.has(e));
      const preferred=regions.find(r=>r.id===river.regionId)?.centerHex;
      return preferred&&existing.has(hexKey(preferred))&&touches(preferred)?preferred:sorted.find(touches)??null;
    }
    const kingdom=kingdoms.find(k=>`kingdom:${k.id}`===key);if(!kingdom)return null;
    const area=kingdomKeys(kingdom.origin);if(existing.has(hexKey(kingdom.anchor))&&area.has(hexKey(kingdom.anchor)))return kingdom.anchor;
    return [...regions].filter(r=>kingdom.regionIds.includes(r.id)).sort((a,b)=>a.id-b.id).map(r=>r.centerHex).find(h=>existing.has(hexKey(h))&&area.has(hexKey(h)))??null;
  };
  const nameCatalog = useMemo((): {targets: NameTarget[]; unavailable: boolean} => {
    const coord = (h?: AxialHex) => h ? `${h.q}/${h.r}` : '';
    const targets: NameTarget[] = [];
    let entities: ToponymEntity[];
    try { entities = getToponymEntities(regions, rivers, hexTerrainByKey); }
    catch { return {targets:[], unavailable:true}; }
    const livePoiNames=poiNameLocators({regions,waterPoiByKey});
    for (const entity of entities) {
      const poiLocator=entity.key.startsWith('settlement:')?'poi:'+entity.key.slice(11):undefined;
      if(poiLocator&&(!livePoiNames.has(poiLocator)||editorNames[poiLocator]))continue;
      const name = toponyms[entity.key]; if (!name) continue;
      const [type, id, hex] = entity.key.split(':');
      const location=coord(nameTargetHex(entity.key)??undefined);
      targets.push({key:entity.key, type:type as NameTarget['type'], ru:name.ru, en:name.en, location,poiLocator,editorLocator:poiLocator});
    }
    for(const key of livePoiNames){
      if(targets.some(t=>t.poiLocator===key))continue;
      const water=key.startsWith('waterPoi:'),parts=key.split(':'),region=water?undefined:regions.find(r=>r.id===Number(parts[1]));
      const coordKey=water?parts[1]:parts[2],kind=water?waterPoiByKey.get(coordKey):region?(hasCentralPoi(region)&&hexKey(region.centerHex)===coordKey?region.centralPoiKind:region.pointOfInterestKinds?.[coordKey]):undefined;
      const fallback=water?WATER_POI_DETAILS[kind as WaterPoiKind]?.label:(POI_DETAILS[kind as PoiKind]?.label??CENTRAL_POI_DETAILS[kind as CentralPoiKind]?.label);
      targets.push({key,type:water?'waterPoi':'poi',poiLocator:key,editorLocator:key,...editorNames[key]??{ru:'',en:''},fallback:fallback??{ru:'Точка интереса',en:'Point of interest'},location:coordKey.replace(',','/')});
    }
    for(const object of stableNameObjects)targets.push({key:object.key,type:object.type,editorLocator:object.key,...editorNames[object.key]??{ru:'',en:''},fallback:{ru:({sea:'Море',road:'Путь',obstacle:'Препятствие',crossing:'Переправа',rapid:'Порог',waterfall:'Водопад'})[object.type],en:({sea:'Sea',road:'Path',obstacle:'Barrier',crossing:'Crossing',rapid:'Rapids',waterfall:'Waterfall'})[object.type]},location:coord(object.hex)});
    for (const kingdom of kingdoms) targets.push({key:`kingdom:${kingdom.id}`,type:'kingdom',...kingdom.name,location:coord(nameTargetHex(`kingdom:${kingdom.id}`)??undefined)});
    return {targets, unavailable:false};
  }, [regions, rivers, hexTerrainByKey, toponyms, kingdoms,editorNames,waterPoiByKey,stableNameObjects]);
  const nameTargets = nameCatalog.targets;
  const setLiveNameDraft = (draft: NameDraft | null) => { nameDraftRef.current = draft; setNameDraft(draft); };
  const restoreNameFocus = () => {
    const origin = nameReturnFocusRef.current;
    setTimeout(() => {
      if (typeof document !== 'undefined' && document.activeElement?.matches('input,textarea,select')) return;
      (origin?.isConnected ? origin : infoFocusRef.current)?.focus();
    }, 0);
  };
  const cancelNameDraft = (restoreFocus=true) => {
    setLiveNameDraft(null); setNameErrors({}); nameComposingRef.current = false; if(restoreFocus)restoreNameFocus();
  };
  const saveNameDraft = (expected = nameDraftRef.current, restoreFocus=true): boolean => {
    if (!expected || nameDraftRef.current !== expected || nameComposingRef.current) return false;
    if (documentBusy() || expected.revision !== documentRevision.current) {
      setNameErrors({general:language === 'ru' ? 'Карта изменилась или занята. Откройте поле заново.' : 'The map changed or is busy. Reopen the field.'});
      return false;
    }
    const current = nameTargets.find(t => t.key === expected.target.key);
    if (!current || current.ru !== expected.target.ru || current.en !== expected.target.en) {
      setNameErrors({general:language === 'ru' ? 'Объект изменился. Откройте поле заново.' : 'The object changed. Reopen the field.'}); return false;
    }
    const field = expected.language;
    // Exact legacy no-op is allowed before validating new text.
    if (expected.value === current[field] && (expected.otherValue===undefined||expected.otherValue===current[field==='ru'?'en':'ru'])) { cancelNameDraft(restoreFocus); return true; }
    if(current.editorLocator){
      const other=field==='ru'?'en':'ru',pair={ru:current.ru,en:current.en,[field]:expected.value.trim(),[other]:(expected.otherValue??current[other]).trim()};
      // EN edits only its visible field. Retain an existing RU name; new names
      // start with the authored spelling in both locales until RU is edited.
      if(field==='en'){
        if(pair.en&&!pair.ru)pair.ru=pair.en;
        else if(!pair.en&&current.type!=='settlement')pair.ru='';
      }
      if(pair.ru===current.ru&&pair.en===current.en){cancelNameDraft(restoreFocus);return true;}
      try{
        if([expected.value,expected.otherValue??current[other]].some(v=>/[\u0000-\u001f\u007f]/.test(v)))throw Error('invalid_poi_name');
        const map=structuredClone(captureMap()),selfSettlement=current.poiLocator?'settlement:'+current.poiLocator.slice(4):'';
        const others=[...Object.entries(map.toponyms).filter(([k])=>k!==current.key&&k!==selfSettlement).map(([,v])=>v),...(map.kingdoms??[]).map(k=>k.name)];
        if(current.type==='settlement'){
          if(!pair.ru||!pair.en||pair.ru.length>80||pair.en.length>80||[...others,...Object.values(map.editorNames)].some(n=>n.ru.trim().toLocaleLowerCase()===pair.ru.toLocaleLowerCase()||n.en.trim().toLocaleLowerCase()===pair.en.toLocaleLowerCase()))throw Error('invalid_or_duplicate_poi_name');
          const names=renameToponym(map.toponyms,current.key,pair.en,pair.ru);if(!names)throw Error('invalid_poi_name');map.toponyms=names;
        }else map.editorNames=renamePoiEditorName(map.editorNames,current.editorLocator,pair,editorNameLocators(map),others);
        checkedRiverMap(map);const before=captureDocument(),after={...before,map};
        recordTransaction(before,after);applyExactMap(map);cancelNameDraft(restoreFocus);setNameStatus('saved');return true;
      }catch(error){const code=(error as {code?:string;message?:string})?.code??(error as {message?:string})?.message;const invalid=code==='invalid_poi_name'||code==='invalid_or_duplicate_poi_name'||code==='duplicate_poi_name';setNameErrors({general:invalid?(language==='ru'?'Укажите оба имени до 80 символов без повторов. Для очистки авторского имени оставьте оба поля пустыми.':'Enter a unique name of up to 80 characters. Leave the field blank to clear an authored name.'):(language==='ru'?'Не удалось изменить название. Карта не изменена.':'Could not change the name. Your map is unchanged.')});nameFocusRef.current?.focus();return false;}
    }
    const value = expected.value.trim();
    let error: string | undefined;
    if (!value || value.length > 80 || /[\u0000-\u001f\u007f]/.test(expected.value))
      error = language === 'ru' ? 'От 1 до 80 символов, одна строка без управляющих знаков.' : 'Use 1–80 characters on one line, without control characters.';
    // Preserve legacy kingdom-only policy; the new authored-name layer is shared in both directions.
    else if ((current.type !== 'kingdom' && Object.entries(toponyms).some(([key, n]) => key !== current.key && n[field].trim().toLocaleLowerCase() === value.toLocaleLowerCase()))||Object.values(editorNames).some(n=>n[field].trim().toLocaleLowerCase()===value.toLocaleLowerCase()))
      error = language === 'ru' ? 'Такое название уже есть. Выберите другое.' : 'This name is already used. Choose another.';
    if (error) { setNameErrors({general:error}); nameFocusRef.current?.focus(); return false; }
    if (value === current[field]) { cancelNameDraft(restoreFocus); return true; }
    try {
      const map = structuredClone(captureMap());
      if (current.type === 'kingdom') map.kingdoms = (map.kingdoms ?? []).map(k => `kingdom:${k.id}` === current.key ? {...k,name:{...k.name,[field]:value}} : k);
      else map.toponyms = {...map.toponyms, [current.key]:{...map.toponyms[current.key], [field]:value}};
      const before = captureDocument(), after = {...before, map};
      recordTransaction(before, after); applyExactMap(map);
      cancelNameDraft(restoreFocus); setNameStatus('saved'); return true;
    } catch {
      setNameErrors({general:language === 'ru' ? 'Не удалось изменить название. Карта не изменена.' : 'Could not change the name. Your map is unchanged.'});
      nameFocusRef.current?.focus(); return false;
    }
  };
  const finishInlineName = () => !nameDraftRef.current || saveNameDraft(nameDraftRef.current);
  finishMapNameRef.current = finishInlineName;
  const showNameTarget = (key: string | null, origin?: HTMLElement, surface = 'info') => {
    if (documentBusy() || !finishPathDrafts() || !finishInlineName()) return;
    setNameErrors({}); setNameStatus(null);
    if (key === null) { setNamesOpen(false); return; }
    const target = nameTargets.find(t => t.key === key);
    if (!target) { setNameStatus('stale'); return; }
    finishNotesGroup(); clearNotesDraft(); closeEditors();
    nameReturnFocusRef.current = origin ?? null;
    setLiveNameDraft({target:{...target}, revision:documentRevision.current, language, value:target[language],otherValue:target.editorLocator?target[language==='ru'?'en':'ru']:undefined, surface});
  };
  const nameNavigationRef=useRef<(key:string)=>boolean>(()=>false);
  const selectNameTarget=(key:string)=>nameNavigationRef.current(key);
  nameNavigationRef.current=key=>{
    const current=nameTargets.find(t=>t.key===key),hex=current?nameTargetHex(key):null;
    if(!current||!hex){setNameStatus('stale');return false;}
    if(documentBusy()||nameComposingRef.current||!finishPathDrafts()||!finishInlineName())return false;
    finishNotesGroup();clearNotesDraft();closeEditors();
    setSelectedHex({...hex});setNameStatus(null);
    const object=stableNameObjects.find(o=>o.key===key);
    if(editMode&&object){if(object.roadId!==undefined&&object.segmentKey)chooseRoadPair(object.segmentKey,object.roadId,object.type==='crossing'?object.key.slice('crossing:'.length):undefined);else if(object.type==='obstacle')chooseObstacle(Number(object.key.slice('obstacle:'.length)));else if(object.riverId!==undefined)setRiverFeatureTarget({riverId:object.riverId,hexKey:hexKey(hex),edgeKey:object.edgeKey,vertexKey:object.vertexKey});}
    if(editMode&&current.type==='river'){const river=rivers.find(r=>`river:${r.id}`===key);if(river)setRiverFeatureTarget({riverId:river.id,hexKey:hexKey(hex)});}
    setTimeout(()=>infoFocusRef.current?.focus(),0);return true;
  };
  const requestNameTarget = showNameTarget;
  const changeNameDraft = (value: string, expected: NameDraft) => {
    if (nameDraftRef.current !== expected || expected.revision !== documentRevision.current || documentBusy()) return;
    setLiveNameDraft({...expected, value}); setNameErrors({}); setNameStatus(null);
  };
  const changeOtherNameDraft=(value:string,expected:NameDraft)=>{if(nameDraftRef.current!==expected||documentBusy()||expected.revision!==documentRevision.current)return;setLiveNameDraft({...expected,otherValue:value});setNameErrors({});};
  const renderName = (key: string, surface = 'info') => {
    const target = nameTargets.find(t => t.key === key);
    if (!target) return null;
    const active = nameDraft?.target.key === key && nameDraft.surface === surface;
    return active ? <span className="direct-name-field" data-inline-name>
      {target.editorLocator&&<small>{nameDraft.language==='ru'?'Русский':'English'}</small>}
      <input ref={nameFocusRef} aria-label={language === 'ru' ? 'Название' : 'Name'} value={nameDraft.value}
        aria-invalid={!!nameErrors.general} aria-describedby={nameErrors.general ? 'direct-name-error' : undefined}
        onChange={e => changeNameDraft(e.target.value, nameDraft)}
        onCompositionStart={() => { nameComposingRef.current = true; }} onCompositionEnd={() => { nameComposingRef.current = false; }}
        onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); cancelNameDraft(); }
          else if (e.key === 'Tab') { if (!nameDraft.target.editorLocator&&!saveNameDraft(nameDraftRef.current)) e.preventDefault(); }
          else if (e.key === 'Enter' && !e.nativeEvent.isComposing && !nameComposingRef.current) { e.preventDefault(); saveNameDraft(nameDraftRef.current); } }}
        onBlur={e => { if (!(e.relatedTarget as Element|null)?.closest('[data-inline-name]')&&nameDraftRef.current === nameDraft) saveNameDraft(nameDraft,false); }} />
      {target.editorLocator&&nameDraft.language==='ru'&&<label className="poi-name-other">English<input aria-label="Название (English)" value={nameDraft.otherValue??''} maxLength={80} onChange={e=>changeOtherNameDraft(e.target.value,nameDraft)} onCompositionStart={()=>{nameComposingRef.current=true;}} onCompositionEnd={()=>{nameComposingRef.current=false;}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();cancelNameDraft();}else if(e.key==='Enter'&&!e.nativeEvent.isComposing&&!nameComposingRef.current){e.preventDefault();saveNameDraft(nameDraftRef.current);}}} onBlur={e=>{if(!(e.relatedTarget as Element|null)?.closest('[data-inline-name]')&&nameDraftRef.current===nameDraft)saveNameDraft(nameDraft,false);}} /></label>}
      {nameErrors.general && <span id="direct-name-error" role="alert" className="direct-error">{nameErrors.general}</span>}
    </span> : editMode ? <button type="button" className="direct-value" data-name-key={key}
      aria-label={`${language === 'ru' ? 'Название' : 'Name'}: ${target[language]||target.fallback?.[language]||''}`}
      onClick={e => showNameTarget(key, e.currentTarget, surface)}><strong>{target[language]||(language==='ru'?'Назвать объект':'Name object')}</strong></button>
      : target[language]?<strong>{target[language]}</strong>:null;
  };
  const renderToponym = (key: string, surface = 'info') => renderName(key.startsWith('settlement:')?(nameTargets.find(t=>t.poiLocator==='poi:'+key.slice(11))?.key??key):key, surface);
  const editableValue = (label: string, value: string, open: () => void) => editMode
    ? <button type="button" className="direct-value" aria-label={label} onClick={() => {if (!mutationBlocked()) { clearNotesDraft(); closeEditors(); open(); }}}>{value}</button>
    : <span>{value}</span>;
  const renderWaterPoi = () => {
    const name = selectedWaterPoiKind ? <>{' '}{renderName(`waterPoi:${selectedHexKey}`)}</> : null;
    const label = selectedWaterPoiKind ? `${getWaterPoiEmoji(selectedWaterPoiKind)} ${getWaterPoiLabel(selectedWaterPoiKind, language)}` : t.addPoi;
    if (!selectedSurfaceIsWater) return selectedWaterPoiKind ? <><span>{label}</span>{name}</> : null;
    if (selectedLandPoi && !selectedWaterPoiKind) return null;
    return <>{isEditingSelectedPoi && editMode ? <select autoFocus aria-label={t.choosePoi}
      value={selectedWaterPoiKind ?? ''} onBlur={() => setEditingPoiHexKey(null)}
      onChange={e => e.target.value ? setSelectedWaterPoiKind(e.target.value as WaterPoiKind) : deleteSelectedWaterPoi()}>
      <option value="">{language === 'ru' ? 'Нет точки' : 'No point'}</option>
      {waterPoiKindOrder.map(kind => <option key={kind} value={kind}>{WATER_POI_DETAILS[kind].emoji} {WATER_POI_DETAILS[kind].label[language]}</option>)}
    </select> : selectedWaterPoiKind || (editMode && waterPoiKindOrder.length) ? editableValue(t.editPoi, label,
      () => setEditingPoiHexKey(selectedHexKey)) : null}{name}</>;
  };
  const selectedWaterPoi:PoiLocator|null=selectedHexKey&&selectedWaterPoiKind?{kind:'water',hexKey:selectedHexKey}:null;
  const selectedPoiSource=selectedWaterPoi??selectedLandPoi;
  const knaveDiscoveryKey=selectedPoiSource?poiLocatorKey(selectedPoiSource):null;
  const selectedPoiLocators=[selectedLandPoi,selectedWaterPoi].flatMap(source=>source?[poiLocatorKey(source)]:[]);
  const knaveDifficulty=knaveDraft?.difficulty??(selectedHexKey?knave?.difficultyByHex[selectedHexKey]:undefined)??'unspecified';
  const knaveControlsBlocked=!!poiDraft||!!regionDraft||!!waterDraft||!!riverDraft||!!roadDraft||!!obstacleDraft||!!riverCommandPreview||!!roadFeatureResolution||documentBusy()||dirtyNameDraft();
  const difficultyLabels:Record<Difficulty,string>=language==='ru'?{unspecified:'Не задана',normal:'Обычная',difficult:'Трудная'}:{unspecified:'Unspecified',normal:'Normal',difficult:'Difficult'};
  const discoveryLabels:Record<Discovery,string>=language==='ru'?{passage:'При прохождении',exploration:'При исследовании',interaction:'Секретное место'}:{passage:'On passage',exploration:'By exploration',interaction:'Secret place'};
  const knavePanel=generationMode==='classic'&&(knave||knaveDiscoveryKey)&&selectedHexKey&&knaveMapContext(captureMap()).hexes.has(selectedHexKey)?<div data-knave-panel className="knave-properties" onFocusCapture={e=>{if(e.target instanceof HTMLElement)knaveFocusReturn.current=e.target;}}>
    {knave&&!isSelectedLake&&!isSelectedSea&&<div className="direct-line"><label>{language==='ru'?'Проходимость: ':'Difficulty: '}{editMode?<select aria-label={language==='ru'?'Проходимость':'Difficulty'} value={knaveDifficulty} disabled={knaveControlsBlocked} onChange={e=>changeKnaveDraft({difficulty:e.target.value as Difficulty},knaveDraft)}>{Object.entries(difficultyLabels).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select>:difficultyLabels[knaveDifficulty]}</label></div>}
    {selectedPoiLocators.flatMap(key=>{
      const content=knave?.content?.byPoi[key];
      const mode=knaveDraft&&knaveDraft.poiKey===key?knaveDraft.mode:discoveries.current[key]??'passage';
      const shared=selectedPoiLocators.length>1;
      const target=shared?nameTargets.find(t=>t.poiLocator===key):undefined;
      const poiLabel=target?.[language]||target?.fallback?.[language];
      const classLabel=key.startsWith('waterPoi:')?(language==='ru'?'Водная точка':'Water point'):(language==='ru'?'Наземная точка':'Land point');
      const discoveryLabel=(language==='ru'?'Обнаружение':'Discovery')+(shared?` · ${classLabel}${poiLabel?` · ${poiLabel}`:''}`:'');
      return [
        content?<div key={`${key}:content`} className="knave-results"><KnaveContentRow content={content} owner={key} language={language} disabled={knaveControlsBlocked||!!knaveDraft||activeTagDraftCount>0||notesEditorKey!==null} animation={tagAnimations[`knave:${key}`]} onRoll={part=>mutateKnaveContent(key,part)}/></div>:null,
        <div key={key} className="direct-line" data-poi-discovery={key}><label>{discoveryLabel}: {editMode?<select aria-label={discoveryLabel} value={mode}
          disabled={knaveControlsBlocked||!!knaveDraft&&knaveDraft.poiKey!==key} onChange={e=>changeKnaveDraft({mode:e.target.value as Discovery},knaveDraft,key)}>
          {Object.entries(discoveryLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select>:discoveryLabels[mode]}</label></div>,
      ];
    })}
    {knaveError&&<p id="knave-clue-error" className="direct-error" role="alert">{knaveError}</p>}
    {knaveDraft&&<button type="button" className="direct-value knave-cancel" onClick={()=>resetKnaveDraft(knaveDraft)}>{language==='ru'?'Отмена':'Cancel'}</button>}
  </div>:null;
  const poiPanel=selectedPoiSource&&(poiDraft||editableCapital||!(selectedPoiSource.kind==='land'&&selectedHasCentralPoi))?<div data-poi-panel className="poi-move-panel">
    {poiDraft?<>
      <p><strong>{language==='ru'?'Перенос точки':'Move point'}: {nameTargets.find(t=>t.poiLocator===poiLocatorKey(poiDraft.source))?.[language]||t.poi}</strong></p>
      <p>{language==='ru'?'Источник':'Source'}: {poiDraft.source.hexKey.replace(',','/')} → {poiDraft.q!==''&&poiDraft.r!==''?`${poiDraft.q}/${poiDraft.r}`:'…'}</p>
      <p>{language==='ru'?'Нажмите гекс на карте или введите q/r. Готово — перенести, Esc — отменить.':'Click a map hex or enter q/r. Done moves; Esc discards.'}</p>
      <div className="poi-target-coords"><label>q<input inputMode="numeric" maxLength={20} aria-label={language==='ru'?'Новый гекс q':'Target hex q'} value={poiDraft.q} onChange={e=>changePoiTarget(e.target.value,poiDraft.r,poiDraft)}/></label><label>r<input inputMode="numeric" maxLength={20} aria-label={language==='ru'?'Новый гекс r':'Target hex r'} value={poiDraft.r} onChange={e=>changePoiTarget(poiDraft.q,e.target.value,poiDraft)}/></label></div>
      {poiDraft.ambiguous.length>0&&<label>{language==='ru'?'Уточните гекс':'Choose the hex'}<select aria-label={language==='ru'?'Уточните целевой гекс':'Disambiguate target hex'} value="" onChange={e=>{const [q,r]=e.target.value.split(',');if(e.target.value)changePoiTarget(q,r,poiDraft);}}><option value="">—</option>{poiDraft.ambiguous.map(k=><option key={k}>{k}</option>)}</select></label>}
      {poiPreview?.plan&&<p role="status">{language==='ru'?'С точкой сохранятся имя, тип и теги. Заметки и местность обоих гексов останутся на своих местах.':'Name, type and tags move with the point. Both hexes keep their notes and terrain.'}</p>}
      {(editError||poiDraft.q!==''&&poiDraft.r!==''&&poiPreview?.error)&&<p role="alert" className="direct-error">{editError||poiPreview?.error}</p>}
      {poiPreview?.code==='poi_path_dependency'&&roads.filter(r=>r.segments.some(s=>hexKey(s.from)===poiDraft.source.hexKey||hexKey(s.to)===poiDraft.source.hexKey)).map(road=><button type="button" className="direct-value" key={road.id} onClick={()=>requestPoiExit(()=>{const segment=road.segments.find(s=>hexKey(s.from)===poiDraft.source.hexKey||hexKey(s.to)===poiDraft.source.hexKey)!;chooseRoadPair(normalizeRoadSegmentKey(segment.from,segment.to),road.id);})}>{language==='ru'?'Посмотреть путь':'View path'} #{road.id}</button>)}
    </>:<p>{language==='ru'?'Расположение':'Location'}: {editMode?<button type="button" className="direct-value" data-poi-move onClick={()=>startPoiDraft(selectedPoiSource)}>{selectedPoiSource.hexKey.replace(',','/')} ↗</button>:selectedPoiSource.hexKey.replace(',','/')}</p>}
  </div>:null;
  const waterLossText=(loss:WaterLoss):string=>{
    const ru=language==='ru';
    if(loss.type==='discovery')return (ru?'Удалить способ обнаружения':'Delete discovery mode')+' · '+loss.key;
    if(loss.type==='knave'){const v=loss.value as {kind:string;data:{mode?:string;clueText?:string}|string};return `${ru?'Удалить':'Delete'} ${v.kind==='difficulty'?(ru?'отметку проходимости':'terrain difficulty'):v.kind==='content'?(ru?'содержимое точки':'point content'):(ru?'способ обнаружения':'discovery mode')} · ${loss.key}`;}
    if(loss.type==='lake')return `${ru?'Озеро исчезнет':'Lake will be removed'}: ${waterName(loss.key)}`;
    if(loss.type==='name'){const v=loss.value as {ru:string;en:string;seaInto?:number[]};return `${ru?'Удалить название':'Delete name'}${loss.key.startsWith('sea:')?` · ${ru?'море':'sea'} #${loss.key.slice(4)}`:''}: ${ru?`${v.ru} / ${v.en}`:v.en}${v.seaInto?(v.seaInto.length?` · ${ru?'слияние в':'merged into'} ${v.seaInto.map(id=>`${waterName(`sea:${id}`)} (#${id})`).join(', ')}`:` · ${ru?'морской объект исчезнет':'no sea remains'}`):''}`;}
    if(loss.type==='tag'){const v=loss.value as TagState['instances'][number],def=mythicDefinitions[v.definitionId];const text=ru?v.texts.map((t,i)=>Object.entries({...t,...v.overrides?.[i]}).map(([l,s])=>`${l}: ${s}`).join(' / ')).join(' · '):v.texts.map((_,i)=>localizedTagText(v,def,i,language)).join(' · ');return `${ru?'Удалить тег':'Delete tag'} ${def?.label[language]??v.definitionId}: ${text} (${v.values.map(v=>v.join('+')).join(' / ')})`;}
    if(loss.type==='waterPoi')return `${ru?'Удалить водную точку':'Delete water point'}: ${getWaterPoiLabel(loss.value as WaterPoiKind,language)} · ${loss.key}`;
    if(loss.type==='poi'){const v=loss.value as {regionId:number;kind?:PoiKind};return `${ru?'Удалить точку':'Delete point'}: ${v.kind?POI_DETAILS[v.kind]?.label[language]??v.kind:(ru?'Точка интереса':'Point of interest')} · ${loss.key}`;}
    if(loss.type==='obstacle'){const v=loss.value as EditableObstacle;return `${ru?'Удалить препятствие':'Delete barrier'} ${v.id}: ${hexKey(v.hex)} ↔ ${hexKey(v.neighborHex)}`;}
    const v=loss.value as RiverCrossing;return `${language==='ru'?'Удалить':'Delete'} ${t[v.kind]} · ${language==='ru'?'путь':'path'} ${v.roadId} · ${waterName(`river:${v.riverId}`)}`;
  };
  const waterPreview=(()=>{
    if(!waterDraft?.preview)return null;
    let geometry:ReturnType<typeof prepareWaterGeometry<Region>>|null=null;
    try{geometry=prepareWaterGeometry(captureMap(),waterDraft.edit);return {geometry,plan:prepareWaterMapEdit(captureMap(),waterDraft.edit,waterDraft.options),error:null};}
    catch(error){return {geometry,plan:null,error:waterCommandError(error)};}
  })();
  const changeWaterChoice=(draft:WaterDraft,type:'componentKinds'|'regionAssignments'|'splitKeep'|'mergeKeep',key:string,value:string)=>{
    if(!value)return;
    const old=draft.edit[type]??{},v=type==='regionAssignments'||type==='mergeKeep'?Number(value):value;
    changeWaterDraft(draft,{edit:{...draft.edit,[type]:{...old,[key]:v}},options:{},preview:true});
  };
  const changeSeaChoice=(draft:WaterDraft,type:'seaSplitKeep'|'seaMergeKeep',key:string,value:string)=>{
    const choices={seaSplitKeep:draft.options.seaSplitKeep,seaMergeKeep:draft.options.seaMergeKeep};
    const values:Record<string,string|number>={...choices[type]};if(value)values[key]=type==='seaMergeKeep'?Number(value):value;else delete values[key];
    // A new split assignment changes the merge graph, so discard stale merge answers.
    changeWaterDraft(draft,{options:type==='seaSplitKeep'?{seaSplitKeep:values as Record<string,string>}:{...choices,seaMergeKeep:values as Record<string,number>},preview:true});
  };
  const waterFeatureText=(feature:FeatureEdit)=>feature.type==='rapid'
    ? `${language==='ru'?'Пороги':'Rapids'} · ${waterName(`river:${feature.riverId}`)} · ${language==='ru'?'участок':'edge'} ${(rivers.find(r=>r.id===feature.riverId)?.vertexPath.slice(1).findIndex((v,i)=>edgeKey(rivers.find(r=>r.id===feature.riverId)!.vertexPath[i],v)===feature.edgeKey)??0)+1}`
    : `${language==='ru'?'Водопад':'Waterfall'} · ${language==='ru'?'вершина реки':'river vertex'} ${rivers.find(r=>r.vertexPath.some(v=>v.key===feature.vertexKey))?.vertexPath.findIndex(v=>v.key===feature.vertexKey)!+1}`;
  const waterFeatureChoice=(draft:WaterDraft,feature:FeatureEdit,state:'auto'|'off')=>{
    const same=(a:FeatureEdit,b:FeatureEdit)=>a.type===b.type&&(a.type==='rapid'&&b.type==='rapid'?a.riverId===b.riverId&&a.edgeKey===b.edgeKey:a.type==='waterfall'&&b.type==='waterfall'&&a.vertexKey===b.vertexKey);
    changeWaterDraft(draft,{options:{...draft.options,featureEdits:[...(draft.options.featureEdits??[]).filter(e=>!same(e,feature)),{...feature,state}]},preview:true});
  };
  const regionLabel=(id:number)=>{
    const region=regions.find(item=>item.id===id);
    return `${toponyms[`region:${id}`]?.[language]??(language==='ru'?'Регион':'Region')} (#${region ? regionNumber(region) : id})`;
  };
  const regionTransferSource=regionDraft?.edit.type==='transfer_hex'?regions.find(r=>regionDraft.edit.type==='transfer_hex'&&r.id===regionDraft.edit.fromRegionId):undefined;
  const regionTransferHex=regionTransferSource?.hexes.find(h=>hexKey(h)===regionDraft?.originKey);
  const regionTargets=regionTransferHex?regions.filter(r=>r.id!==regionTransferSource?.id&&getHexNeighbors(regionTransferHex).some(h=>r.hexes.some(v=>isSameHex(h,v)))):[];
  const selectRegionTarget=(id:number,expected=regionDraft)=>{
    if(!currentRegionDraft(expected)||expected.edit.type!=='transfer_hex'||id!==expected.edit.fromRegionId&&!regionTargets.some(r=>r.id===id))return false;
    return changeRegionDraft(expected,{...expected.edit,toRegionId:id});
  };
  const activateRegionTarget=(event:MouseEvent<SVGCircleElement>,id:number)=>{
    event.preventDefault();event.stopPropagation();
    const draft=regionDraft;if(!currentRegionDraft(draft)||riverDraftGesture.current?.moved)return;
    const hits=[...new Set(document.elementsFromPoint(event.clientX,event.clientY).filter(e=>e.matches('[data-region-map-target]')).map(e=>Number(e.getAttribute('data-region-map-target'))).filter(value=>regionTargets.some(r=>r.id===value)))];
    if(hits.length>1){updateRegionDraft({...draft,ambiguousRegionIds:hits});setEditError(language==='ru'?'Здесь несколько целей. Выберите регион в списке.':'Several targets overlap here. Choose a region from the list.');setIsSidePanelCollapsed(false);return;}
    selectRegionTarget(hits[0]??id,draft);
  };
  const regionMapTargets=regionTargets.flatMap(r=>{
    const hex=r.hexes.find(h=>regionTransferHex&&getHexNeighbors(regionTransferHex).some(v=>isSameHex(h,v)));
    const point=hex&&positionedHexes.hexes.find(p=>p.key===hexKey(hex));
    return point?[{id:r.id,x:point.x,y:point.y}]:[];
  });
  const regionTargetOutline=(()=>{
    const id=regionTargetHoverId??(regionDraft?.edit.type==='transfer_hex'?regionDraft.edit.toRegionId:undefined),target=regionTargets.find(r=>r.id===id);
    if(!target||!regionTransferHex)return [];
    const hexes=[...target.hexes,regionTransferHex],keys=new Set(hexes.map(hexKey));
    return hexes.flatMap(h=>getHexEdgesAsVertexPairs(h).filter(edge=>!keys.has(hexKey(edge.neighborHex))));
  })();
  const regionPreview=regionDraft?(()=>{
    try{
      const original=captureMap(),map=prepareRegionMapEdit(original,regionDraft.edit),before=regionMarkKeys(original),after=regionMarkKeys(map);
      const changes=(kind:'rapids'|'waterfalls')=>({added:[...after[kind]].filter(k=>!before[kind].has(k)),removed:[...before[kind]].filter(k=>!after[kind].has(k))});
      const ownerChanges=map.rivers.flatMap(r=>{const old=original.rivers.find(v=>v.id===r.id);if(!old)return [];const from=getRiverSectorAssignedRegionByEdge(old),to=getRiverSectorAssignedRegionByEdge(r);
        return r.vertexPath.slice(1).flatMap((v,i)=>{const key=edgeKey(r.vertexPath[i],v),a=from.get(key)??old.regionId,b=to.get(key)??r.regionId;return a===b?[]:[{riverId:r.id,edgeKey:key,index:i+1,from:a,to:b}];});});
      const changedHeights=new Set(original.regions.filter(r=>map.regions.find(n=>n.id===r.id)?.heightLevel!==r.heightLevel).map(r=>r.id));
      const movedEdges=regionDraft.edit.type==='transfer_hex'&&regionTransferHex?getHexEdgeKeys(regionTransferHex):new Set<string>();
      const affectedRivers=map.rivers.filter(r=>{const old=original.rivers.find(v=>v.id===r.id);if(!old||r!==old)return true;const owners=getRiverSectorAssignedRegionByEdge(old);
        return old.vertexPath.slice(1).some((v,i)=>{const key=edgeKey(old.vertexPath[i],v);return movedEdges.has(key)||changedHeights.has(owners.get(key)??old.regionId);});}).map(r=>r.id);
      const changedId=regionDraft.edit.type==='region_height'?regionDraft.edit.regionId:regionDraft.edit.fromRegionId,source=regions.find(r=>r.id===changedId);
      const sourceKeys=new Set(source?.hexes.map(hexKey)),exceptions=[...biomeOverrideByHexKey.keys()].filter(k=>sourceKeys.has(k));
      return {map,error:null,marks:{rapids:changes('rapids'),waterfalls:changes('waterfalls')},ownerChanges,affectedRivers,exceptions:{count:exceptions.length,underwater:exceptions.filter(k=>waterKindAt(hexTerrainByKey,k)!=='land').length}};
    }catch(error){return {map:null,error:regionCommandError(error),marks:null,ownerChanges:[],affectedRivers:[],exceptions:null};}
  })():null;
  const regionPanel=selectedRegion?<div data-region-editor>
    <div className="direct-line">{language==='ru'?'Высота: ':'Height: '}
      {regionDraft?.edit.type==='region_height'?<select autoFocus data-region-height aria-label={`${language==='ru'?'Высота региона':'Region height'} ${regionLabel(selectedRegion.id)}`} value={regionDraft.edit.heightLevel}
        onChange={e=>{const edit=regionDraft.edit;if(edit.type==='region_height')changeRegionDraft(regionDraft,{...edit,heightLevel:Number(e.target.value) as RegionHeightLevel,biomeId:Number(e.target.value)===selectedRegion.heightLevel?selectedRegion.biomeId:''});}}>
        {([1,2,3] as const).map(level=><option key={level} value={level}>{getRegionHeightLabel(level,language)}</option>)}
      </select>:editableValue(`${language==='ru'?'Высота региона':'Region height'} ${regionLabel(selectedRegion.id)}`,getRegionHeightLabel(selectedRegion.heightLevel,language),()=>startRegionDraft('region_height'))}
    </div>
    {regionDraft?.edit.type==='region_height'&&<div className="direct-line"><label>{language==='ru'?'Базовая местность: ':'Base terrain: '}
      <select data-region-height-biome aria-label={language==='ru'?'Местность новой высоты':'Terrain for new height'} value={regionDraft.edit.biomeId}
        onChange={e=>{const edit=regionDraft.edit;if(edit.type==='region_height')changeRegionDraft(regionDraft,{...edit,biomeId:e.target.value});}}>
        <option value="" disabled>{language==='ru'?'Выберите местность':'Choose terrain'}</option>
        {Object.values(BIOMES).filter(b=>regionDraft.edit.type==='region_height'&&b.heightLevel===regionDraft.edit.heightLevel).map(b=>{
          let reason:string|null=null;
          try{if(regionDraft.edit.type==='region_height')prepareRegionMapEdit(captureMap(),{...regionDraft.edit,biomeId:b.id});}catch(error){reason=regionCommandError(error);}
          return <option key={b.id} value={b.id} disabled={!!reason}>{getBiomeLabel(b.id,language)}{reason?` — ${reason}`:''}</option>;
        })}
      </select></label></div>}
    <div className="direct-line">{language==='ru'?'Регион гекса: ':'Hex region: '}
      {regionDraft?.edit.type==='transfer_hex'?<select autoFocus data-region-transfer aria-label={`${language==='ru'?'Передать гекс региону':'Transfer hex to region'} ${regionDraft.originKey}`} value={regionDraft.edit.toRegionId}
        onChange={e=>{const edit=regionDraft.edit;if(edit.type==='transfer_hex')changeRegionDraft(regionDraft,{...edit,toRegionId:Number(e.target.value)});}}>
        {regions.filter(r=>r.id===selectedRegion.id||getHexNeighbors(selectedHex!).some(h=>r.hexes.some(v=>isSameHex(v,h)))).map(r=>{
          let reason:string|null=null;
          try{if(regionDraft.edit.type==='transfer_hex')prepareRegionMapEdit(captureMap(),{...regionDraft.edit,toRegionId:r.id});}catch(error){reason=regionCommandError(error);}
          return <option key={r.id} value={r.id} disabled={!!reason}>{regionLabel(r.id)}{r.id===selectedRegion.id?(language==='ru'?' (текущий)':' (current)'):''}{reason?` — ${reason}`:''}</option>;
        })}
      </select>:editableValue(`${language==='ru'?'Передать гекс региону':'Transfer hex to region'} ${selectedHexKey}`,regionLabel(selectedRegion.id),()=>startRegionDraft('transfer_hex'))}
    </div>
    {regionDraft&&<div className="region-edit-preview" data-region-preview role="status" tabIndex={0} aria-label={language==='ru'?'Предпросмотр изменения региона':'Region edit preview'}>
      <p><strong>{language==='ru'?'Предпросмотр изменения':'Edit preview'}</strong></p>
      {regionPreview?.map&&<>
        {regionDraft.edit.type==='region_height'&&regionPreview.exceptions&&<p data-region-exception-count>{language==='ru'?'Локальные исключения':'Local exceptions'}: {regionPreview.exceptions.count}; {language==='ru'?'под водой':'underwater'}: {regionPreview.exceptions.underwater}. {language==='ru'?'Сохраняются.':'Preserved.'}</p>}
        {!!regionPreview.affectedRivers.length&&<p data-region-affected-rivers>{language==='ru'?'Затронутые реки':'Affected rivers'}: {regionPreview.affectedRivers.map(id=>`${toponyms[`river:${id}`]?.[language]??(language==='ru'?'Река':'River')} (#${id})`).join('; ')}.</p>}
        {regionPreview.map.regions.filter(r=>r!==regions.find(old=>old.id===r.id)).map(r=>{const old=regions.find(v=>v.id===r.id)!;return <p key={r.id}>
          {toponyms[`region:${r.id}`]?.[language]??`${language==='ru'?'Регион':'Region'} ${r.id}`}: {regionDraft.edit.type==='transfer_hex'?`${getRegionSizeDisplay(old,language)} → ${getRegionSizeDisplay(r,language)}; `:''}{getRegionHeightLabel(old.heightLevel,language)} → {getRegionHeightLabel(r.heightLevel,language)}; {getBiomeLabel(old.biomeId,language)} → {getBiomeLabel(r.biomeId,language)}.
        </p>;})}
        {regionDraft.edit.type==='transfer_hex'&&regionDraft.edit.fromRegionId!==regionDraft.edit.toRegionId&&(()=>{
          const edit=regionDraft.edit,source=regions.find(r=>r.id===edit.fromRegionId)!,target=regions.find(r=>r.id===edit.toRegionId)!,override=biomeOverrideByHexKey.get(edit.hexKey);
          const poi=source.pointsOfInterest.some(h=>hexKey(h)===edit.hexKey),name=toponyms[`settlement:${source.id}:${edit.hexKey}`]?.[language];
          const tagCount=tagsRef.current.instances.filter(t=>ownerKey(t.owner)===`poi:${source.id}:${edit.hexKey}`).length;
          return <><p data-region-cell-effect>{edit.hexKey}: {source.id} → {target.id}. {language==='ru'?'Базовая местность':'Base terrain'}: {getBiomeLabel(source.biomeId,language)} → {getBiomeLabel(target.biomeId,language)}. {language==='ru'?'Высота гекса':'Hex height'}: {source.heightLevel} → {target.heightLevel}. {override?(language==='ru'?`Локальная местность «${getBiomeLabel(override,language)}» сохранится.`:`Local terrain “${getBiomeLabel(override,language)}” is preserved.`):''}</p>
            <p>{poi?(language==='ru'?`Переходит точка интереса${name?` «${name}»`:''}; теги: ${tagCount}.`:`Point of interest${name?` “${name}”`:''} moves; tags: ${tagCount}.`):(language==='ru'?'На гексе нет точки интереса.':'This hex has no point of interest.')}</p>
            {poi&&<details data-region-poi-identity><summary>{language==='ru'?'Идентификаторы точки':'Point identifiers'}</summary><p>{`poi:${source.id}:${edit.hexKey}`} → {`poi:${target.id}:${edit.hexKey}`}</p>{Object.prototype.hasOwnProperty.call(toponyms,`settlement:${source.id}:${edit.hexKey}`)&&<p>{`settlement:${source.id}:${edit.hexKey}`} → {`settlement:${target.id}:${edit.hexKey}`}</p>}</details>}</>;
        })()}
        <details data-region-owner-plan><summary>{language==='ru'?'Смена владельца речных участков':'River edge owner changes'}: <span data-region-owner-count>{regionPreview.ownerChanges.length}</span></summary>
          {regionPreview.ownerChanges.map(change=><p key={`${change.riverId}:${change.edgeKey}`} data-region-owner-change={`${change.riverId}:${change.edgeKey}`} title={change.edgeKey}>{toponyms[`river:${change.riverId}`]?.[language]??(language==='ru'?'Река':'River')} (#{change.riverId}), {language==='ru'?'участок':'edge'} {change.index}: {regionLabel(change.from)} → {regionLabel(change.to)}</p>)}
        </details>
        {regionPreview.marks&&(['rapids','waterfalls'] as const).map(kind=>{const change=regionPreview.marks![kind];return <details key={kind} data-region-mark-change={kind}><summary>
          {kind==='rapids'?(language==='ru'?'Автоматические пороги':'Automatic rapids'):(language==='ru'?'Автоматические водопады':'Automatic waterfalls')}: +{change.added.length} / −{change.removed.length}
        </summary><p>{language==='ru'?'Появятся':'Added'}: {change.added.join('; ')||'—'}. {language==='ru'?'Исчезнут':'Removed'}: {change.removed.join('; ')||'—'}.</p></details>;})}
        <p>{language==='ru'?'Остальные объекты сохраняются. Готово — принять; Esc — сбросить.':'Other objects are preserved. Done accepts; Esc discards.'}</p>
      </>}
      {(regionPreview?.error||editError)&&<p className="direct-error" data-region-error role="alert">{editError||regionPreview?.error}</p>}
    </div>}
  </div>:null;
  const waterPanel=selectedHexKey&&!isSelectedCandidate&&(selectedRegion||isSelectedLake||isSelectedSea)?<div data-water-panel className="water-editor">
    <div className="direct-line">{language==='ru'?'Поверхность: ':'Surface: '}{editMode?<select className="water-kind-value" aria-label={language==='ru'?'Поверхность':'Surface'} disabled={!!poiDraft || !!regionDraft || !!waterDraft}
      value={waterKindAt(hexTerrainByKey,selectedHexKey)} onChange={e=>startWaterDraft(e.target.value as WaterKind)}>
      {(['land','lake','sea'] as const).map(kind=><option value={kind} key={kind}>{waterKindLabel(kind)}</option>)}
    </select>:<span>{waterKindLabel(waterKindAt(hexTerrainByKey,selectedHexKey))}</span>}
    {isSelectedSea&&selectedHexKey?<>{' '}{renderName(`sea:${seaIdentity.seas.find(sea=>sea.hexKeys.includes(selectedHexKey))?.id}`)}</>:null}
    {isSelectedLake&&selectedTerrain?.lakeId?<>{' '}{renderToponym(`lake:${selectedTerrain.lakeId}`)}{renderTags({kind:'lake',id:selectedTerrain.lakeId},'lake')}</>:null}
    {editMode&&!poiDraft&&!regionDraft&&!waterDraft&&(isSelectedLake||isSelectedSea)&&<>{' '}<button type="button" className="direct-value" data-water-shore onClick={()=>startWaterDraft(waterKindAt(hexTerrainByKey,selectedHexKey))}>{language==='ru'?'Изменить берег':'Change shore'}</button></>}
    </div>
    {waterDraft&&<div data-water-draft>
      <p><label>{language==='ru'?'Изменить на':'Change to'} <select aria-label={language==='ru'?'Вода в черновике':'Draft water'} aria-describedby={waterPreview?.error||editError?'water-edit-error':undefined} aria-invalid={!!(waterPreview?.error||editError)} value={waterDraft.edit.target} onChange={e=>changeWaterDraft(waterDraft,{edit:{target:e.target.value as WaterKind,hexKeys:waterDraft.edit.hexKeys},options:{},preview:false})}>
        {(['land','lake','sea'] as const).map(kind=><option value={kind} key={kind}>{waterKindLabel(kind)}</option>)}
      </select></label> · {language==='ru'?'Клеток':'Cells'}: {waterDraft.edit.hexKeys.length}</p>
      <p>{language==='ru'?'Выберите клетки на карте. Enter — завершить, Esc — сбросить.':'Choose cells on the map. Enter finishes; Esc resets.'}</p>
      <label className="water-cell-picker">{language==='ru'?'Клетка':'Cell'} <select value="" aria-label={language==='ru'?'Добавить или убрать клетку':'Add or remove cell'} onChange={e=>e.target.value&&toggleWaterHex(e.target.value,waterDraft)}>
        <option value="">{language==='ru'?'Выбрать по координатам':'Choose by coordinates'}</option>
        {[...actualHexKeys(captureMap())].sort(compareWaterHexes).map(key=><option key={key} value={key}>{key}{waterDraft.edit.hexKeys.includes(key)?' ✓':''}</option>)}
      </select></label>
      <div className="water-cell-list">{waterDraft.edit.hexKeys.slice().sort(compareWaterHexes).slice(0,12).map(key=><button className="direct-value" key={key} aria-label={`${language==='ru'?'Убрать гекс':'Remove hex'} ${key}`} onClick={()=>toggleWaterHex(key,waterDraft)}>{key} ×</button>)}</div>
      {waterDraft.edit.hexKeys.length>12&&<details className="water-more-cells"><summary>{language==='ru'?'Остальные клетки':'More cells'} · {waterDraft.edit.hexKeys.length-12}</summary><div className="water-cell-list">{waterDraft.edit.hexKeys.slice().sort(compareWaterHexes).slice(12).map(key=><button type="button" className="direct-value" key={key} aria-label={`${language==='ru'?'Убрать гекс':'Remove hex'} ${key}`} onClick={()=>toggleWaterHex(key,waterDraft)}>{key} ×</button>)}</div></details>}
      {waterKindAt(hexTerrainByKey,waterDraft.originKey)!=='land'&&<button type="button" className="direct-value" data-water-whole onClick={()=>selectWholeWaterBody(waterDraft)}>{language==='ru'?'Весь водоём':'Whole body'}</button>}
      {waterPreview?.geometry?.choices.map(choice=><div className="direct-line" key={`${choice.type}:${choice.key}`}>
        {choice.type==='kind'?<label>{choice.reason==='enclosed'?(language==='ru'?'Получится замкнутое озеро':'This will be an enclosed lake'):(language==='ru'?'Соединяется весь водоём':'The whole body joins')} · {choice.hexKeys.length} <select aria-label={`${language==='ru'?'Вид водоёма':'Body type'} ${choice.key}`} value={waterDraft.edit.componentKinds?.[choice.key]??''} onChange={e=>changeWaterChoice(waterDraft,'componentKinds',choice.key,e.target.value)}><option value="">{language==='ru'?'Выберите вид':'Choose type'}</option>{choice.allowed.map(kind=><option value={kind} key={kind}>{waterKindLabel(kind)}</option>)}</select></label>
        :choice.type==='region'?<label>{language==='ru'?'Регион возвращаемых клеток':'Region of reclaimed cells'} · {choice.hexKeys.join('; ')} <select aria-label={`${language==='ru'?'Регион возвращаемой воды':'Region of reclaimed water'} ${choice.key}`} value={waterDraft.edit.regionAssignments?.[choice.key]??''} onChange={e=>changeWaterChoice(waterDraft,'regionAssignments',choice.key,e.target.value)}><option value="">{language==='ru'?'Выберите регион':'Choose region'}</option>{choice.allowed.map(id=><option key={id} value={id}>{waterName(`region:${id}`)}</option>)}</select></label>
        :choice.type==='merge'?<label>{language==='ru'?'Сохранить озеро при объединении':'Keep lake when joining'} <select aria-label={`${language==='ru'?'Сохраняемое озеро':'Retained lake'} ${choice.key}`} value={waterDraft.edit.mergeKeep?.[choice.key]??''} onChange={e=>changeWaterChoice(waterDraft,'mergeKeep',choice.key,e.target.value)}><option value="">{language==='ru'?'Выберите озеро':'Choose lake'}</option>{choice.allowed.map(id=><option value={id} key={id}>{waterName(`lake:${id}`)}</option>)}</select></label>
        :<label>{language==='ru'?'Сохранить имя и теги':'Keep name and tags'} «{waterName(`lake:${choice.lakeId}`)}» <select aria-label={`${language==='ru'?'Часть сохраняемого озера':'Part retaining lake identity'} ${choice.lakeId}`} value={choice.value} onChange={e=>changeWaterChoice(waterDraft,'splitKeep',choice.key,e.target.value)}>{choice.allowed.map(key=><option value={key} key={key}>{language==='ru'?'Часть у гекса':'Part at hex'} {key}</option>)}</select></label>}
      </div>)}
      {waterPreview?.plan?.sea.choices.map(choice=><div className="direct-line" key={`sea:${choice.type}:${choice.key}`}>
        {choice.type==='split'?<label>{language==='ru'?'Где сохранить имя моря':'Part retaining sea name'} · {waterName(`sea:${choice.seaId}`)} (#{choice.seaId}) <select data-sea-split={choice.seaId} aria-label={`${language==='ru'?'Часть сохраняемого моря':'Part retaining sea identity'} ${choice.seaId}`} value={waterDraft.options.seaSplitKeep?.[choice.key]??(choice.required?'':choice.value)} onChange={e=>changeSeaChoice(waterDraft,'seaSplitKeep',choice.key,e.target.value)}>
          {choice.required&&<option value="">{language==='ru'?'Выберите часть':'Choose part'}</option>}{choice.allowed.map(key=><option value={key} key={key}>{language==='ru'?'Часть у гекса':'Part at hex'} {key} · {waterPreview.plan!.map.seas.find(s=>s.hexKeys.includes(key))?.hexKeys.length} {language==='ru'?'гекса':'cells'}</option>)}
        </select></label>:<label>{language==='ru'?'Сохранить море при слиянии':'Keep sea when joining'} <select data-sea-merge={choice.key} aria-label={`${language==='ru'?'Сохраняемое море':'Retained sea'} ${choice.key}`} value={waterDraft.options.seaMergeKeep?.[choice.key]??(choice.required?'':choice.value)} onChange={e=>changeSeaChoice(waterDraft,'seaMergeKeep',choice.key,e.target.value)}>
          {choice.required&&<option value="">{language==='ru'?'Выберите море':'Choose sea'}</option>}{choice.allowed.map(id=><option value={id} key={id}>{waterName(`sea:${id}`)} (#{id})</option>)}
        </select></label>}
      </div>)}
      {waterPreview?.plan?.losses.map(loss=><label className="water-loss" key={loss.id}><input type="checkbox" data-water-loss={loss.id} checked={waterDraft.options.acceptedLosses?.includes(loss.id)??false} onChange={e=>changeWaterDraft(waterDraft,{options:{...waterDraft.options,acceptedLosses:e.target.checked?[...waterDraft.options.acceptedLosses??[],loss.id]:(waterDraft.options.acceptedLosses??[]).filter(id=>id!==loss.id)},preview:true})}/>{' '}{waterLossText(loss)}</label>)}
      {!!waterPreview?.plan?.smallLakeLosses.length&&<div role="status" data-water-small-lake-losses>
        <p>{language==='ru'?'Изменение поверхности в выделенных гексах удалит целиком следующие малые озёра. «Отменить» восстановит поверхность и озёра.':'Changing the surface in the selected hexes removes the following small lakes in full. Undo restores the surface and the lakes.'}</p>
        <ul>{waterPreview.plan.smallLakeLosses.map(lake=><li key={lake.id}>№{lake.id} · {language==='ru'?'гексы на 1 миле':'one-mile hexes'} {lake.cells.map(hexKey).join('; ')}</li>)}</ul>
      </div>}
      {waterPreview?.plan?.newCrossings.map(c=><label className="direct-line" key={c.key}>{language==='ru'?'Новая переправа':'New crossing'} · {waterName(`river:${c.riverId}`)} · {language==='ru'?'путь':'path'} {c.roadId} <select data-water-crossing={c.key} aria-label={`${language==='ru'?'Вид новой переправы':'New crossing type'} ${c.key}`} value={waterDraft.options.crossingKinds?.[c.key]??''} onChange={e=>e.target.value&&changeWaterDraft(waterDraft,{options:{...waterDraft.options,crossingKinds:{...waterDraft.options.crossingKinds,[c.key]:e.target.value as RiverCrossingKind}},preview:true})}><option value="">{language==='ru'?'Выберите':'Choose'}</option>{(['bridge','ferry','ford'] as const).map(kind=><option key={kind} value={kind} disabled={kind==='ford'&&Number(knownRiverEdgeFullness(rivers.find(r=>r.id===c.riverId)!,c.riverEdgeKey))>=3}>{t[kind]}</option>)}</select></label>)}
      {waterPreview?.plan?.invalidFeatures.map((feature,i)=><label className="direct-line" key={i}>{waterFeatureText(feature)} <select data-water-feature={i} aria-label={waterFeatureText(feature)} value={waterDraft.options.featureEdits?.find(e=>e.type===feature.type&&(e.type==='rapid'&&feature.type==='rapid'?e.riverId===feature.riverId&&e.edgeKey===feature.edgeKey:e.type==='waterfall'&&feature.type==='waterfall'&&e.vertexKey===feature.vertexKey))?.state??''} onChange={e=>e.target.value&&waterFeatureChoice(waterDraft,feature,e.target.value as 'auto'|'off')}><option value="">{language==='ru'?'Снять ручное включение':'Resolve manual On'}</option><option value="off">{language==='ru'?'Нет':'Off'}</option><option value="auto">{language==='ru'?'Авто':'Auto'}</option></select></label>)}
      {waterDraft.preview&&<p>{language==='ru'?'Заметки гексов сохранятся. Названия и теги, не перечисленные выше, останутся прежними.':'Hex notes will be retained. Names and tags not listed above will stay unchanged.'}</p>}
      {(waterPreview?.error||editError)&&<p role="alert" id="water-edit-error" className="direct-error" data-water-error>{waterPreview?.error||editError}</p>}
      <div className="water-actions"><button type="button" className="secondary" data-water-finish onClick={()=>finishWaterDraft(waterDraft)}>{language==='ru'?'Завершить выделение':'Finish selection'}</button>
      {waterDraft.preview&&<button type="button" data-water-confirm disabled={!waterPreview?.plan||!!waterPreview.plan.sea.unresolved.length||!!waterPreview.plan.geometry.unresolved.length||!!waterPreview.plan.unresolvedLosses.length||!!waterPreview.plan.unresolvedFeatures.length||!!waterPreview.plan.unresolvedCrossings.length} onClick={()=>finishWaterDraft(waterDraft,true)}>{language==='ru'?'Подтвердить изменение':'Confirm change'}</button>}
      <button type="button" className="secondary" data-water-reset onClick={()=>resetWaterDraft(waterDraft)}>{language==='ru'?'Сбросить':'Reset draft'}</button></div>
    </div>}
  </div>:null;
  // Pointer-down ends a valid field before the ensuing click reads the new render.
  // Invalid input keeps focus and prevents the action; no modal or Save workflow.
  const finishBeforePointer = (event: React.PointerEvent<HTMLDivElement>) => {
    if((event.target as Element).closest('[data-myth-material]')){guardMaterialRead(event);return;}
    if (!nameDraftRef.current || (event.target as Element).closest('[data-inline-name]')) return;
    if (!finishInlineName()) { event.preventDefault(); event.stopPropagation(); nameFocusRef.current?.focus(); }
  };

  if (debugRivers && selectedRegion && selectedCandidateBoundaryDebug) {
    generationLog.detail('Candidate boundary debug', {
      regionId: selectedRegion.id,
      regionHexesLength: selectedRegion.hexes.length,
      candidateBoundaryEdgesLength: selectedCandidateBoundaryDebug.edges.length,
      candidateBoundaryVerticesLength: selectedCandidateBoundaryDebug.vertices.length,
      edgeKeys: selectedCandidateBoundaryDebug.edgeKeys,
      vertexKeys: selectedCandidateBoundaryDebug.vertexKeys
    });
  }

  // Artwork is independent of panel selection; candidate actions always use current options.
  const mapHexClickRef = useRef<(hex: typeof positionedHexes.hexes[number],event?:MouseEvent<SVGGElement>) => void>(() => {});
  mapHexClickRef.current = (hex,event) => {
    if (regionDraftRef.current!==regionDraft || documentBusy()||knaveDraftRef.current) return;
    if((poiDraftRef.current||regionDraftRef.current||waterDraftRef.current||riverDraftRef.current)&&riverDraftGesture.current?.moved&&event)return;
    const moving=poiDraftRef.current;
    if(moving){if(!currentPoiDraft(moving))return;const hits=event?[...new Set(document.elementsFromPoint(event.clientX,event.clientY).filter(e=>e.matches('polygon.hex[data-hex-key]')).map(e=>e.getAttribute('data-hex-key')!).filter(k=>actualHexKeys(captureMap()).has(k)))]:[hex.key];
      if(hits.length>1){updatePoiDraft({...moving,ambiguous:hits});setIsSidePanelCollapsed(false);return;}
      if(hits.length!==1){updatePoiDraft({...moving,q:'',r:'',ambiguous:[]});setEditError(poiCommandError(new PoiMoveError('unknown_poi_target')));return;}
      const [q,r]=hits[0].split(',');changePoiTarget(q,r,moving);return;
    }
    const regionEdit=regionDraftRef.current;
    if(regionEdit){
      if(!currentRegionDraft(regionEdit))return;
      if(regionEdit.edit.type!=='transfer_hex'){setEditError(language==='ru'?'Завершите правку кнопкой «Готово» или сбросьте её клавишей Esc.':'Use Done to finish this edit or Esc to discard it.');return;}
      const hits=event?[...new Set(document.elementsFromPoint(event.clientX,event.clientY).filter(e=>e.matches('polygon.hex[data-hex-key]')).map(e=>metadataMap.get(e.getAttribute('data-hex-key')??'')?.regionId).filter((id):id is number=>id!==undefined&&regionTargets.some(r=>r.id===id)))]:[];
      if(hits.length>1){updateRegionDraft({...regionEdit,ambiguousRegionIds:hits});setEditError(language==='ru'?'Здесь несколько целей. Выберите регион в списке.':'Several targets overlap here. Choose a region from the list.');setIsSidePanelCollapsed(false);return;}
      const id=hits[0]??metadataMap.get(hex.key)?.regionId;
      if(id===undefined||!selectRegionTarget(id,regionEdit))setEditError(language==='ru'?'Выберите соседний регион на карте или в списке.':'Choose an adjacent region on the map or in the list.');
      return;
    }
    if(waterDraftRef.current){toggleWaterHex(hex.key);return;}
    if(roadDraftRef.current){appendRoadDraft({q:hex.q,r:hex.r});return;}
    if (hex.kind === 'candidate') {
      updateObstacleDraft(null);
      if (mutationBlocked()) return;
      trackGoal('region_add');
      if (!kingdomJob) {
        generateAt({ q: hex.q, r: hex.r });
      }
    } else {
      if(regionDraftRef.current||roadFeatureResolutionRef.current||riverCommandPreviewRef.current||riverDraftRef.current&&!finishRiverDraft())return;
      if (!finishInlineName()) return;
      const pendingObstacle=obstacleDraftRef.current;
      finishNotesGroup(); closeEditors(); updateObstacleDraft(pendingObstacle); clearNotesDraft();
      setSelectedRoadPair(null); setSelectedRoadTarget(null); setConfirmRoadRemoval(null);
      setSelectedHex({ q: hex.q, r: hex.r });
    }
  };
  // A feature target is explicit and local to the selected hex. It never falls
  // back to a region centre, the first path edge, or an arbitrary junction.
  const chooseRiverFeatureTarget=(target:RiverFeatureTarget)=>{
    if(!editMode||notesComposingRef.current||!finishInlineName()||mutationBlocked()||obstacleDraftRef.current||target.hexKey!==selectedHexKey)return;
    closeEditors();setRiverFeatureTarget(target);
  };
  const riverLabel=(id:number)=>nameTargets.find(t=>t.key===`river:${id}`)?.[language]??`${language==='ru'?'Река':'River'} ${id}`;
  const riverPlace=(river:River)=>{
    const all=regions.flatMap(r=>r.hexes);
    if(river.vertexPath.length===2){const edge=edgeKey(...river.vertexPath as [RiverVertex,RiverVertex]),adjacent=all.filter(h=>getHexEdgeKeys(h).has(edge));if(adjacent.length>1)return `${language==='ru'?'Между гексами':'Between hexes'} ${adjacent.map(hexKey).join(' ↔ ')}`;}
    const ends=river.vertexPath.length?[river.vertexPath[0],river.vertexPath[river.vertexPath.length-1]].map(v=>all.find(h=>getHexCornerPoints(h).some(p=>p.key===v.key))).filter((h):h is AxialHex=>!!h):[];
    const keys=[...new Set(ends.map(hexKey))];return keys.length>1?`${language==='ru'?'У гексов':'Beside hexes'} ${keys.join(' → ')}`:`${language==='ru'?'Участок у гекса':'Edge beside hex'} ${keys[0]??'—'}`;
  };
  const chooseMapRiver=(target:RiverFeatureTarget)=>{
    if(!editMode||poiDraftRef.current||regionDraftRef.current||documentBusy()||riverDraftRef.current||riverCommandPreviewRef.current||roadDraftRef.current||obstacleDraftRef.current||notesComposingRef.current||!finishInlineName())return false;
    const river=rivers.find(r=>r.id===target.riverId),hex=regions.flatMap(r=>r.hexes).find(h=>hexKey(h)===target.hexKey);
    if(!river||!hex||target.edgeKey&&!getHexEdgeKeys(hex).has(target.edgeKey))return false;
    finishNotesGroup();clearNotesDraft();closeEditors();setSelectedHex({...hex});setRiverFeatureTarget(target);setIsSidePanelCollapsed(false);return true;
  };
  const riverMapTargets=editMode?rivers.flatMap(r=>r.vertexPath.slice(1).flatMap((b,i)=>{const a=r.vertexPath[i],key=edgeKey(a,b),hex=regions.flatMap(r=>r.hexes).find(h=>getHexEdgeKeys(h).has(key));return hex?[{riverId:r.id,hexKey:hexKey(hex),edgeKey:key,a,b}]:[];})):[];
  const riverEdgePoints = (id:number,a:RiverVertex,b:RiverVertex) => svgPoints(riverPaint.get(id+':'+edgeKey(a,b))
    ?? [a,b].map(p=>({x:p.x+riverOffset.x,y:p.y+riverOffset.y})));
  function selectedRiverVertexPoint(target: RiverFeatureTarget) {
    const river = rivers.find(r => r.id === target.riverId);
    if (!river || !target.vertexKey) return;
    const index = river.vertexPath.findIndex(v => v.key === target.vertexKey);
    if (index < 0) return;
    const vertex = river.vertexPath[index];
    const previous = river.vertexPath[index - 1];
    const next = river.vertexPath[index + 1];
    const paintedEdge = (neighbor: RiverVertex) => riverPaint.get(river.id + ':' + edgeKey(vertex, neighbor));
    const incoming = previous && paintedEdge(previous);
    return (incoming && incoming[incoming.length - 1]) ?? (next && paintedEdge(next)?.[0])
      ?? { x: vertex.x + riverOffset.x, y: vertex.y + riverOffset.y };
  }
  const selectedRiverVertex = editMode && riverFeatureTarget?.vertexKey
    ? selectedRiverVertexPoint(riverFeatureTarget) : undefined;
  const activateMapRiver=(event:React.MouseEvent<SVGPolylineElement>,target:RiverFeatureTarget)=>{
    event.stopPropagation();if(riverDraftGesture.current?.moved)return;
    if(event.detail===0){chooseMapRiver(target);return;}
    const nodes=event.currentTarget.parentElement?.querySelectorAll<SVGPolylineElement>('[data-river-map-edge]')??[];
    const hits=Array.from(nodes).filter(node=>{const matrix=node.getScreenCTM();return matrix&&node.isPointInStroke(new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()));});
    const choices=hits.flatMap(node=>{const hit=riverMapTargets.find(t=>`${t.riverId}:${t.edgeKey}`===node.dataset.riverMapEdge);return hit?[{riverId:hit.riverId,edgeKey:hit.edgeKey,hexKey:hit.hexKey}]:[];});
    const matrix=event.currentTarget.getScreenCTM(),point=matrix?new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()):null;
    const roadHits=point?roadSegments.filter(s=>roadPaint.get(s.key)?.some((b,i,points)=>{
      if (!i) return false;
      const a=points[i-1],dx=b.x-a.x,dy=b.y-a.y;
      const t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/(dx*dx+dy*dy||1)));
      return Math.hypot(point.x-a.x-t*dx,point.y-a.y-t*dy)<=22/mapScaleRef.current;
    })).map(s=>({roadId:s.roadId,pair:s.segmentKey})):[];
    if(choices.length>1||roadHits.length){setRiverHitChoices(choices);setRiverRoadHitChoices(roadHits);setIsSidePanelCollapsed(false);setEditError(language==='ru'?'Здесь несколько объектов. Выберите нужный участок.':'Several objects overlap. Choose the intended edge.');return;}
    if(choices[0])chooseMapRiver(choices[0]);
  };
  const riverReachKeys=(()=>{
    const target=riverFeatureTarget,river=rivers.find(r=>r.id===target?.riverId);
    if(!target?.edgeKey||!river)return new Set<string>();
    const context=buildManualRiverGeometryContext(captureMap()),index=river.vertexPath.slice(1).findIndex((v,i)=>edgeKey(river.vertexPath[i],v)===target.edgeKey);
    if(index<0)return new Set<string>();let left=index,right=index+1;
    while(left>0&&!context.event(river.vertexPath[left].key,rivers))left--;
    while(right<river.vertexPath.length-1&&!context.event(river.vertexPath[right].key,rivers))right++;
    return new Set(river.vertexPath.slice(left+1,right+1).map((v,i)=>edgeKey(river.vertexPath[left+i],v)));
  })();
  const riverFeaturePanel=(river:River)=>{
    const target=riverFeatureTarget;
    if(!editMode||waterDraft||riverDraft||roadDraft||obstacleDraft||target?.riverId!==river.id||target.hexKey!==selectedHexKey)return null;
    const edges=river.vertexPath.slice(1).map((v,i)=>({key:edgeKey(river.vertexPath[i],v),index:i+1})).filter(e=>selectedHexEdgeKeys.has(e.key));
    const vertices=river.vertexPath.map((v,i)=>({key:v.key,index:i+1})).filter(v=>selectedHexVertexKeys.has(v.key));
    const eligibility=riverFeatureEligibility(rivers,regions,hexTerrainByKey,crossings);
    const change=(edit:FeatureEdit)=>{
      if(target!==riverFeatureTargetRef.current||notesComposingRef.current||target.hexKey!==notesSelectionRef.current)return;
      if(editRiverFeatures([edit],renderedDocumentRevision))setRiverFeatureTarget(target);
    };
    const control=(type:'rapid'|'waterfall',key:string)=>{
      const rapid=type==='rapid',label=rapid?t.rapids:waterfallLabel;
      const state=rapid?riverFeatureOverrides.rapids.find(e=>e.riverId===river.id&&e.edgeKey===key)?.state:riverFeatureOverrides.waterfalls.find(e=>e.vertexKey===key)?.state;
      const onAllowed=rapid?eligibility.rapid(river.id,key):eligibility.waterfall(key);
      const effective=rapid?rapidRiverEdgeKeys.has(key):waterfallRiverVertexKeys.has(key);
      return <div className="river-feature-control" role="group" aria-label={label}>{label} <select className="direct-value" aria-label={label} value={state??'auto'}
        onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();event.currentTarget.blur();document.querySelector<HTMLButtonElement>(`[data-river-choice="${river.id}"]`)?.focus();}}}
        onChange={event=>change(rapid?{type:'rapid',riverId:river.id,edgeKey:key,state:event.target.value as FeatureEdit['state']}:{type:'waterfall',vertexKey:key,state:event.target.value as FeatureEdit['state']})}>
        <option value="auto">{language==='ru'?'Авто':'Auto'}</option><option value="on" disabled={!onAllowed}>{language==='ru'?'Есть':'On'}</option><option value="off">{language==='ru'?'Нет':'Off'}</option>
      </select> <span>{language==='ru'?(effective?'Есть':'Нет'):(effective?'Present':'Absent')} ({state?(language==='ru'?'вручную':'manual'):(language==='ru'?'авто':'auto')})</span>
      {!onAllowed&&<span className="river-feature-reason">{rapid?(crossings.some(c=>c.riverId===river.id&&c.riverEdgeKey===key)?(language==='ru'?'На участке есть переправа.':'This edge has a crossing.'):(language==='ru'?'Участок скрыт водой.':'This edge is hidden by water.')):rivers.some(r=>riverSourceKey(r)===key)?(language==='ru'?'Водопад недопустим в начале реки.':'A waterfall cannot start a river.'):(language==='ru'?'Вершина у воды или в месте слияния.':'The vertex touches water or a confluence.')}</span>}</div>;
    };
    const choice=target.edgeKey;
    const currentF=choice?knownRiverEdgeFullness(river,choice):undefined;
    const availableF=choice?[1,2,3,4,5].map(f=>{try{prepareRiverMapEdit(captureMap(),{type:'fullness',riverId:river.id,edgeKey:choice,fullness:f as RiverFullness},{},true);return {f,reason:null};}catch(error){return {f,reason:riverCommandError(error)};}}):[];
    return <><div className="river-command-editor" data-river-command-editor={river.id}>
      {choice?<><label>{language==='ru'?'Полноводность':'Fullness'} <select className="direct-value" aria-label={language==='ru'?'Полноводность':'Fullness'} value={currentF??''} onChange={event=>requestRiverCommand({type:'fullness',riverId:river.id,edgeKey:choice,fullness:Number(event.target.value) as RiverFullness})} onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();event.currentTarget.blur();}}}>
        {currentF===undefined&&<option value="">{language==='ru'?'Неизвестна':'Unknown'}</option>}{availableF.map(v=><option key={v.f} value={v.f} disabled={!!v.reason}>{v.f}{v.reason?` · ${v.reason}`:''}</option>)}
      </select></label><span>{language==='ru'?'Весь подсвеченный участок':'Entire highlighted reach'}</span>
</>:<span>{language==='ru'?'Выберите участок для изменения полноводности.':'Choose an edge to change fullness.'}</span>}
      <div className="river-command-actions"><button type="button" className="direct-value" data-river-reverse onClick={()=>requestRiverCommand({type:'reverse',riverId:river.id})}>{language==='ru'?'Развернуть реку':'Reverse river'} →</button>
      <button type="button" className="direct-value" data-river-replace onClick={()=>startRiverDraft(river.id)}>{language==='ru'?'Русло':'Route'}</button>
      <button type="button" className="direct-value" data-river-remove onClick={()=>requestRiverCommand({type:'remove',riverId:river.id,includeArms:true})}>{language==='ru'?'Удалить реку':'Delete river'}</button></div>
    </div><div className="river-feature-editor" data-river-feature-editor={river.id} onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();setRiverFeatureTarget(null);document.querySelector<HTMLButtonElement>(`[data-river-choice="${river.id}"]`)?.focus();}}}>
      {!target.edgeKey&&!target.vertexKey&&<span>{language==='ru'?'Выберите участок или вершину рядом с гексом':'Choose an edge or vertex beside this hex'}</span>}
      <div className="river-feature-places">{edges.map(e=><button type="button" className="direct-value" key={e.key} aria-pressed={target.edgeKey===e.key} data-river-edge-choice={e.key} onClick={()=>chooseRiverFeatureTarget({...target,edgeKey:e.key,vertexKey:undefined})}>{language==='ru'?'Участок':'Edge'} {e.index} →</button>)}
      {vertices.map(v=><button type="button" className="direct-value" key={v.key} aria-pressed={target.vertexKey===v.key} data-river-vertex-choice={v.key} onClick={()=>chooseRiverFeatureTarget({...target,vertexKey:v.key,edgeKey:undefined})}>{language==='ru'?'Вершина':'Vertex'} {v.index}</button>)}</div>
      {target.edgeKey&&edges.some(e=>e.key===target.edgeKey)&&control('rapid',target.edgeKey)}
      {target.vertexKey&&vertices.some(v=>v.key===target.vertexKey)&&control('waterfall',target.vertexKey)}
    </div></>;
  };
  const obstacleContext = () => ({
    exists:(h:AxialHex)=>hexTerrainByKey.has(hexKey(h))||regions.some(r=>r.hexes.some(v=>isSameHex(v,h))),
    water:(h:AxialHex)=>isLakeHex(h,hexTerrainByKey)||isSeaHex(h,hexTerrainByKey),
    edgeKey:(a:AxialHex,b:AxialHex)=>{const e=getSharedHexEdgeVertexKeys(a,b);return e?[...e].sort().join('|'):undefined;},
    riverEdges:new Set(rivers.flatMap(r=>r.vertexPath.slice(1).map((v,i)=>getRiverEdgeKey(r.vertexPath[i],v)))),
    roadPairs:new Set(roads.flatMap(r=>r.segments.map(v=>pairKey(v.from,v.to)))),kingdoms
  });
  const obstacleMessage = (error:unknown) => {
    const authored=authoredNameError(error,language);if(authored)return authored;
    const code=error instanceof Error?error.message:'';
    const messages:Record<string,[string,string]>={
      unknown_obstacle_hex:['Гекс ещё не создан','Hex does not exist'],water_obstacle_edge:['Вода','Water'],
      river_obstacle_edge:['Река','River'],road_obstacle_edge:['Дорога или тропа','Road or trail'],
      occupied_obstacle_edge:['Ребро занято','Edge occupied'],obstacle_id_overflow:['Исчерпан счётчик','ID counter exhausted'],
      stale_obstacle_selection:['Препятствие уже изменено','Barrier has changed']};
    return messages[code]?.[language==='ru'?0:1]??(language==='ru'?'Цель недоступна':'Target unavailable');
  };
  const editObstacleDocument = (edit:ObstacleEdit, expected?:ObstacleDraft):boolean => {
    if(!editMode||mutationBlocked())return false;
    if(expected&&(obstacleDraftRef.current!==expected||expected.revision!==documentRevision.current)){
      updateObstacleDraft(null);setEditError(language==='ru'?'Карта изменилась. Выберите препятствие снова.':'Map changed. Select the barrier again.');return false;
    }
    try{
      const doc={obstacles,nextObstacleId},prepared=prepareObstacleEdit(doc,edit,obstacleContext());
      if(prepared===doc){setIsSidePanelCollapsed(false);if(edit.type==='move'){obstacleReturnFocus.current=edit.id;setSelectedObstacleId(edit.id);}updateObstacleDraft(null);return true;}
      const before=captureDocument();let editorNames=before.map.editorNames;
      if(edit.type==='remove'&&editorNames[`obstacle:${edit.id}`]){
        const name=editorNames[`obstacle:${edit.id}`];
        if(!window.confirm(language==='ru'?`Удалить препятствие с именем «${name.ru}»? Отмена восстановит и объект, и имя.`:`Delete the barrier named “${name.en}”? Undo restores both the object and its name.`))return false;
        editorNames=Object.fromEntries(Object.entries(editorNames).filter(([key])=>key!==`obstacle:${edit.id}`));
      }
      const after=copyDocument({...before,map:prepareSourceTransition(before.map,{...before.map,...prepared,editorNames})});
      validateAcceptedLakeShores(after.map);
      recordTransaction(before,after);applyExactMap(after.map);closeEditors();
      setIsSidePanelCollapsed(false);
      const focusId=edit.type==='remove'?'nearby':edit.type==='move'?edit.id:prepared.nextObstacleId-1;
      setSelectedObstacleId(typeof focusId==='number'?focusId:null);obstacleReturnFocus.current=focusId;
      return true;
    }catch(error){setEditError(lakeSourceError(error)??obstacleMessage(error));return false;}
  };
  const cancelObstacleChoice = () => {setIsSidePanelCollapsed(false);obstacleReturnFocus.current=obstacleDraftRef.current?.id??'add';updateObstacleDraft(null);};
  const startObstacleChoice = (id:number|null) => {
    if(!finishInlineName()||mutationBlocked())return;
    finishNotesGroup();closeEditors();setSelectedRoadTarget(null);setConfirmRoadRemoval(null);
    setSelectedObstacleId(id);updateObstacleDraft({id,revision:documentRevision.current});
  };
  const chooseObstacle = (id:number) => {
    if(documentBusy()||!finishPathDrafts()||!finishInlineName())return;
    const obstacle=obstacles.find(o=>o.id===id);if(!obstacle)return;
    finishNotesGroup();clearNotesDraft();closeEditors();setSelectedRoadPair(null);setSelectedRoadTarget(null);setConfirmRoadRemoval(null);
    setIsSidePanelCollapsed(false);obstacleReturnFocus.current=id;setSelectedHex({...obstacle.hex});setSelectedObstacleId(id);
  };
  // Resolve physical pointer geometry before trusting the browser's topmost target.
  // Explicit keyboard/assistive activation already identifies one focused target.
  const activateObstaclePointer = (event:React.MouseEvent<SVGCircleElement>,action:()=>void) => {
    event.stopPropagation();
    if(event.detail===0){action();return;}
    const group=event.currentTarget.parentElement?.closest('[data-editor-only="obstacles"]');
    const hits=Array.from(group?.querySelectorAll<SVGCircleElement>('.obstacle-map-target')??[]).filter(node=>{
      const matrix=node.getScreenCTM();if(!matrix)return false;
      const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
      return node.isPointInFill(point);
    });
    if(hits.length<=1){action();return;}
    setIsSidePanelCollapsed(false);setHoverObstacleEdge(null);
    if(obstacleDraftRef.current){obstacleReturnFocus.current='edges';}
    else{setAmbiguousObstacleIds(hits.map(node=>Number(node.dataset.obstacleMapId)));obstacleReturnFocus.current='ambiguity';}
    setEditError(language==='ru'?'Здесь несколько рёбер. Выберите нужное в списке.':'Several edges overlap here. Choose the intended one in the list.');
  };
  const obstacleGeometry = (o:Pick<EditableObstacle,'hex'|'edgeKey'>) => getHexEdgesAsVertexPairs(o.hex).find(e=>e.edgeKey===o.edgeKey);
  const obstacleChoices = selectedHex&&obstacleDraft ? [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]].map(([q,r])=>{
    const neighborHex={q:selectedHex.q+q,r:selectedHex.r+r};
    const edit:ObstacleEdit=obstacleDraft.id===null?{type:'add',hex:selectedHex,neighborHex}:{type:'move',id:obstacleDraft.id,hex:selectedHex,neighborHex};
    try{const prepared=prepareObstacleEdit({obstacles,nextObstacleId},edit,obstacleContext());
      const o=prepared.obstacles.find(v=>v.id===(obstacleDraft.id??nextObstacleId));
      return {neighborHex,edit,reason:null,kingdomId:o?.kingdomId};
    }catch(error){return {neighborHex,edit,reason:obstacleMessage(error),kingdomId:undefined};}
  }):[];
  const obstaclePanel = editMode&&!poiDraft&&!regionDraft&&!waterDraft&&(selectedHex||ambiguousObstacleIds.length>0)&&!roadDraft ? <div className="obstacle-editor" data-obstacle-editor>
    {ambiguousObstacleIds.length>0?<div data-obstacle-ambiguity>{ambiguousObstacleIds.map(id=>{const o=obstacles.find(v=>v.id===id);return o?<button type="button" className="secondary" key={id} onClick={()=>chooseObstacle(id)}>{language==='ru'?'Препятствие':'Barrier'} {id}: {hexKey(o.hex)} → {hexKey(o.neighborHex)}</button>:null;})}</div>:!obstacleDraft?<button type="button" className="secondary" data-obstacle-add onClick={()=>startObstacleChoice(null)}>{language==='ru'?'Добавить препятствие':'Add barrier'}</button>:<>
      <p>{obstacleDraft.id===null?(language==='ru'?'Выберите ребро':'Choose an edge'):(language==='ru'?'Выберите новое ребро':'Choose a new edge')}</p>
      {obstacleChoices.map(c=><button type="button" className="secondary" key={hexKey(c.neighborHex)} disabled={!!c.reason}
        aria-label={`${language==='ru'?'Ребро':'Edge'} · ${obstacleDraft.id===null?(language==='ru'?'Добавить препятствие':'Add barrier'):(language==='ru'?'Перенести препятствие':'Move barrier')} ${selectedHexKey} → ${hexKey(c.neighborHex)}`}
        onClick={()=>editObstacleDocument(c.edit,obstacleDraft)}>
        {hexKey(c.neighborHex)} · {c.reason??(c.kingdomId===undefined?(language==='ru'?'без королевства':'no kingdom'):`${language==='ru'?'королевство':'kingdom'} ${c.kingdomId}`)}</button>)}
      <button autoFocus type="button" className="secondary" onClick={cancelObstacleChoice}>{language==='ru'?'Отменить выбор':'Cancel choice'}</button>
    </>}
  </div>:null;
  const draftError = (ru:string,en:string) => {setEditError(language==='ru'?ru:en);return false;};
  const startRiverDraft=(riverId?:number)=>{
    if(!editMode||notesComposingRef.current||!finishInlineName()||mutationBlocked()||obstacleDraftRef.current||!regions.length)return false;
    try{
      const map=checkedRiverMap(captureMap()),context=buildManualRiverGeometryContext(map);
      finishNotesGroup();clearNotesDraft();closeEditors();setSelectedRoadTarget(null);setConfirmRoadRemoval(null);
      if(riverId!==undefined&&!map.rivers.some(r=>r.id===riverId))return false;
      updateRiverDraft({path:[],riverId,revision:documentRevision.current,context,options:{}});return true;
    }catch(error){setEditError(riverCommandError(error));return false;}
  };
  const finishRiverDraft=(expected:RiverDraft|null=riverDraft)=>{
    const draft=riverDraftRef.current;
    if(!draft)return !expected;
    if(draft!==expected||draft.revision!==documentRevision.current||documentBusy())return draftError('Карта изменилась или занята. Сбросьте черновик.','Map changed or busy. Reset the draft.');
    if(draft.path.length<2)return draftError('Выберите начало и соседнюю вершину.','Choose a start and an adjacent vertex.');
    const owner=draft.context.edgeOwners(edgeKey(draft.path[0],draft.path[1]))[0];
    if(owner===undefined)return draftError('Участок вне созданной карты.','The edge is outside the created map.');
    if(riverCommandPreviewRef.current)return false;
    const original=draft.riverId===undefined?undefined:rivers.find(r=>r.id===draft.riverId);
    if(draft.riverId!==undefined&&!original)return false;
    const [fork,mouth]=draft.path;
    const parent=!original&&generationMode==='classic'&&!fineActive&&draft.path.length===2&&draft.context.geometry.seaVertices.has(mouth.key)
      ?rivers.filter(r=>r.deltaParentRiverId===undefined&&r.vertexPath.slice(1,-1).some(v=>v.key===fork.key))
      :[];
    if(parent.length>1)return draftError('В этой вершине сходятся русла. Выберите развилку на одной основной реке.','Several rivers meet here. Choose a fork on one main river.');
    const edit:RiverEdit=original?{type:'replace',riverId:original.id,path:draft.path,regionId:original.regionId}:{type:'create',path:draft.path,regionId:owner};
    if(edit.type==='create'&&parent[0]){
      const fullness=manualDeltaMaximum(parent[0]);
      if(fullness===undefined){setEditError(riverCommandError(new Error('delta_parent_conflict')));return false;}
      edit.deltaParentRiverId=parent[0].id;
      edit.fullness=fullness;
    }
    if(!requestRiverCommand(edit,draft.options,draft))return false;
    updateRiverDraft(null);return true;
  };
  const finishPathDrafts=()=>{if(knaveDraftRef.current)return false;if(poiDraftRef.current){setEditError(language==='ru'?'Завершите перенос кнопкой «Готово» или отмените его клавишей Esc.':'Use Done to finish the move or Esc to discard it.');return false;}if(regionDraftRef.current){setEditError(language==='ru'?'Завершите правку кнопкой «Готово» или сбросьте её клавишей Esc.':'Use Done to finish this edit or Esc to discard it.');return false;}return finishWaterDraft()&&!roadFeatureResolutionRef.current&&!riverCommandPreviewRef.current&&finishRiverDraft()&&finishRoadDraft();};
  const resetRiverDraft=(expected:RiverDraft|null=riverDraft)=>{
    if(riverDraftRef.current!==expected)return false;
    updateRiverPreview(null);updateRiverDraft(null);setEditError(null);
    if(typeof document!=='undefined')setTimeout(()=>document.querySelector<HTMLButtonElement>(expected?.riverId?`[data-river-choice="${expected.riverId}"]`:'[data-add-river]')?.focus(),0);
    return true;
  };
  const appendRiverDraft=(key:string,expected:RiverDraft|null=riverDraft)=>{
    const draft=riverDraftRef.current;
    if(!draft||draft!==expected||draft.revision!==documentRevision.current||riverCommandPreviewRef.current||documentBusy())return false;
    const vertex=draft.context.vertex(key),path=draft.path,last=path[path.length-1];
    if(!vertex||(!last&&draft.context.geometry.seaVertices.has(key)))return draftError('Выберите подлинную вершину; море не может быть истоком.','Choose a real vertex; the sea cannot be a source.');
    if(last?.key===key)return finishRiverDraft(draft);
    if(path.length>1&&path[path.length-2].key===key){updateRiverDraft({...draft,path:path.slice(0,-1)});setEditError(null);return true;}
    if(path.some(v=>v.key===key))return draftError('Нельзя повторять вершину.','A vertex cannot be repeated.');
    if(last){
      const edge=edgeKey(last,vertex);
      if(!draft.context.edgeOwners(edge).length||draft.context.blocked(edge)||rivers.some(r=>r.id!==draft.riverId&&r.vertexPath.slice(1).some((v,i)=>edgeKey(r.vertexPath[i],v)===edge)))return draftError('Выберите соседнюю вершину по свободному ребру.','Choose an adjacent vertex along a free edge.');
      if(path.length>1&&rivers.some(r=>r.id!==draft.riverId&&r.vertexPath.some(v=>v.key===last.key)))return draftError('Завершите реку в точке связи.','Finish the river at the connection.');
    }
    updateRiverDraft({...draft,path:[...path,{...vertex}]});setEditError(null);return true;
  };
  const riverDraftVertices=riverDraft?[...riverDraft.context.geometry.vertices.values()].filter(v=>{
    const path=riverDraft.path,last=path[path.length-1];
    if(!last)return !riverDraft.context.geometry.seaVertices.has(v.key);
    if(v.key===last.key||path.length>1&&v.key===path[path.length-2].key)return true;
    if(path.some(p=>p.key===v.key)||path.length>1&&rivers.some(r=>r.id!==riverDraft.riverId&&r.vertexPath.some(p=>p.key===last.key)))return false;
    const edge=edgeKey(last,v);return riverDraft.context.edgeOwners(edge).length>0&&!riverDraft.context.blocked(edge)&&!rivers.some(r=>r.id!==riverDraft.riverId&&r.vertexPath.slice(1).some((p,i)=>edgeKey(r.vertexPath[i],p)===edge));
  }):[];
  const activateRiverDraftPointer=(event:React.MouseEvent<SVGCircleElement>,key:string,expected:RiverDraft)=>{
    event.stopPropagation();
    if(event.detail===0){appendRiverDraft(key,expected);return;}
    if(riverDraftGesture.current?.moved)return;
    const nodes=event.currentTarget.parentElement?.querySelectorAll<SVGCircleElement>('[data-river-draft-vertex]')??[];
    const hits=Array.from(nodes).filter(node=>{const matrix=node.getScreenCTM();return matrix&&node.isPointInFill(new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()));});
    if(hits.length>1){setRiverDraftAmbiguity(hits.map(n=>n.dataset.riverDraftVertex!));setIsSidePanelCollapsed(false);setEditError(language==='ru'?'Здесь несколько вершин. Выберите нужную в списке.':'Several vertices overlap. Choose the intended vertex in the list.');return;}
    const hit=hits[0]?.dataset.riverDraftVertex;
    if(hit)appendRiverDraft(hit,expected);
  };
  const riverPreviewPlan=(()=>{if(!riverCommandPreview)return null;try{return {plan:prepareRiverMapEdit(captureMap(),riverCommandPreview.edit,riverCommandPreview.options,true),error:null};}catch(error){return {plan:null,error:riverCommandError(error)};}})();
  const changeRiverPreview=(options:RiverEditOptions,expected=riverCommandPreview)=>{
    if(!expected||expected!==riverCommandPreviewRef.current||expected.revision!==documentRevision.current||documentBusy())return;
    updateRiverPreview({...expected,options:{...expected.options,...options}});
  };
  const riverPreviewPanel=riverCommandPreview?<div className="river-command-preview" data-river-preview role="group" aria-label={language==='ru'?'Предпросмотр изменения реки':'River change preview'} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancelRiverCommand(riverCommandPreview);}}}>
    <strong>{language==='ru'?'Предпросмотр':'Preview'} · {riverCommandPreview.edit.type==='create'?(riverCommandPreview.edit.deltaParentRiverId!==undefined?(language==='ru'?'Рукав дельты':'Delta arm'):(language==='ru'?'Новая река':'New river')):riverLabel(riverCommandPreview.edit.riverId)}</strong>
    {riverPreviewPlan?.error&&<p role="alert">{riverPreviewPlan.error}</p>}
    {riverPreviewPlan?.plan&&(()=>{
      const plan=riverPreviewPlan.plan,edit=riverCommandPreview.edit,removed=plan.losses.removedRiverIds;
      const subject=edit.type==='create'?plan.map.rivers.find(r=>r.id===nextRiverId):plan.map.rivers.find(r=>r.id===edit.riverId);
      const affectedCrossings=[...crossings.filter(c=>!plan.map.crossings.some(n=>JSON.stringify(n)===JSON.stringify(c))),...plan.map.crossings.filter(c=>!crossings.some(n=>JSON.stringify(n)===JSON.stringify(c)))];
      const uniqueCrossings=[...new Map(affectedCrossings.map(c=>[c.key,c])).values()];
      const isDelta=edit.type==='create'&&edit.deltaParentRiverId!==undefined;
      const choices=isDelta?[]:plan.map.crossings.filter(c=>!crossings.some(old=>old.key===c.key)||plan.unresolvedCrossings.some(old=>old.key===c.key)||riverCommandPreview.options.crossingKinds?.[c.key]);
      const featureConflicts=[...plan.unresolvedFeatures,...(riverCommandPreview.options.featureEdits??[])];
      const tagsLost=tags.instances.filter(t=>t.owner.kind==='river'&&removed.includes(t.owner.id)).length;
      const arms=rivers.filter(r=>r.deltaParentRiverId!==undefined&&(removed.includes(r.id)||edit.type!=='create'&&(r.id===edit.riverId||r.deltaParentRiverId===edit.riverId)));
      const parent=isDelta?rivers.find(r=>r.id===edit.deltaParentRiverId):undefined;
      const maxDeltaFullness=parent?manualDeltaMaximum(parent):undefined;
      return <>
        {edit.type==='create'&&parent&&maxDeltaFullness!==undefined&&<label className="river-feature-control">
          {language==='ru'?'Полноводность рукава':'Arm fullness'} · {riverLabel(parent.id)}
          <select className="direct-value" data-delta-fullness aria-label={language==='ru'?'Полноводность рукава':'Arm fullness'} value={edit.fullness} onChange={event=>{
            if(riverCommandPreview===riverCommandPreviewRef.current&&riverCommandPreview.revision===documentRevision.current&&!documentBusy())
              updateRiverPreview({...riverCommandPreview,edit:{...edit,fullness:Number(event.target.value) as RiverFullness}});
          }}>{Array.from({length:maxDeltaFullness},(_,i)=><option value={i+1} key={i+1}>{i+1}</option>)}</select>
        </label>}
        {subject&&<p>{riverPlace(subject)}{edit.type==='fullness'?` · ${language==='ru'?'Полноводность':'Fullness'} ${knownRiverEdgeFullness(rivers.find(r=>r.id===edit.riverId)!,edit.edgeKey)??'?'} → ${edit.fullness}`:edit.type==='reverse'?` · ${language==='ru'?'Направление меняется на обратное':'Direction reverses'}`:''}</p>}
        {subject&&edit.type==='replace'&&<p>{language==='ru'?'Владелец русла':'Route owner'}: {nameTargets.find(t=>t.key===`region:${subject.regionId}`)?.[language]??subject.regionId}</p>}
        {edit.type==='remove'&&<p>{removed.map(id=>`${riverLabel(id)} (${riverPlace(rivers.find(r=>r.id===id)!)})`).join('; ')}</p>}
        {!!(plan.losses.rapids+plan.losses.waterfalls)&&<p>{language==='ru'?'Удаляются ручные отметки':'Manual markers removed'}: {plan.losses.rapids+plan.losses.waterfalls}</p>}
        {!!removed.length&&<p>{language==='ru'?'Удаляются имена':'Names removed'}: {removed.length}{tagsLost?` · ${language==='ru'?'теги':'tags'}: ${tagsLost}`:''}</p>}
        {arms.map(arm=><p key={arm.id}>{riverLabel(arm.id)} · {riverPlace(arm)}</p>)}
        {uniqueCrossings.map(c=>{const proposed=plan.map.crossings.find(n=>n.key===c.key),old=crossings.find(n=>n.key===c.key),unresolved=plan.unresolvedCrossings.some(n=>n.key===c.key),choose=choices.some(n=>n.key===c.key);return <label className="river-feature-control" key={c.key}>{riverLabel(c.riverId)} · {c.roadSegmentKey.replace('|',' ↔ ')} · {old?t[old.kind]:(language==='ru'?'Нет переправы':'No crossing')} → {choose&&proposed?<select className="direct-value" data-river-crossing-choice={c.key} aria-label={`${language==='ru'?'Решение для переправы':'Crossing choice'} ${c.roadSegmentKey}`} value={unresolved?'':proposed.kind} onChange={event=>changeRiverPreview({crossingKinds:{...riverCommandPreview.options.crossingKinds,[c.key]:event.target.value as RiverCrossingKind}})}>
          {unresolved&&<option value="">{language==='ru'?'Выберите':'Choose'}</option>}<option value="bridge">{t.bridge}</option><option value="ferry">{t.ferry}</option><option value="ford" disabled={Number(knownRiverEdgeFullness(plan.map.rivers.find(r=>r.id===c.riverId)!,c.riverEdgeKey))>=3}>{t.ford}</option>
        </select>:proposed?t[proposed.kind]:(language==='ru'?'Удаляется':'Removed')}</label>;})}
        {featureConflicts.map((feature,i)=>{const choice=riverCommandPreview.options.featureEdits?.find(e=>e.type===feature.type&&(e.type==='rapid'&&feature.type==='rapid'?e.riverId===feature.riverId&&e.edgeKey===feature.edgeKey:e.type==='waterfall'&&feature.type==='waterfall'&&e.vertexKey===feature.vertexKey));return <label className="river-feature-control" key={i}>{feature.type==='rapid'?`${t.rapids} · ${riverLabel(feature.riverId)}`:waterfallLabel} · {feature.type==='rapid'?riverPlace(plan.map.rivers.find(r=>r.id===feature.riverId)!):(language==='ru'?'вершина реки':'river vertex')} <select className="direct-value" data-river-marker-choice aria-label={`${language==='ru'?'Конфликт отметки':'Marker conflict'} ${i+1}`} value={choice?.state??''} onChange={event=>{const state=event.target.value as 'auto'|'off';changeRiverPreview({featureEdits:[...(riverCommandPreview.options.featureEdits??[]).filter(e=>e!==choice),{...feature,state}]});}}><option value="">{language==='ru'?'«Есть» недопустимо — выберите':'On is invalid — choose'}</option><option value="auto">{language==='ru'?'Авто':'Auto'}</option><option value="off">{language==='ru'?'Нет':'Off'}</option></select></label>;})}
      </>;
    })()}
    <div className="river-command-actions"><button autoFocus type="button" className="direct-value" data-river-confirm disabled={!riverPreviewPlan?.plan||!!riverPreviewPlan.plan.unresolvedCrossings.length||!!riverPreviewPlan.plan.unresolvedFeatures.length} onClick={()=>confirmRiverCommand(riverCommandPreview)}>{riverCommandPreview.edit.type==='remove'?(language==='ru'?`Удалить реку${(riverPreviewPlan?.plan?.losses.removedRiverIds.length??0)>1?` с ${(riverPreviewPlan?.plan?.losses.removedRiverIds.length??1)-1} рукавами`:''}`:`Delete river${(riverPreviewPlan?.plan?.losses.removedRiverIds.length??0)>1?` with ${(riverPreviewPlan?.plan?.losses.removedRiverIds.length??1)-1} arms`:''}`):(language==='ru'?'Подтвердить':'Confirm')}</button>
    <button type="button" className="direct-value" data-river-cancel onClick={()=>cancelRiverCommand(riverCommandPreview)}>{language==='ru'?'Остаться':'Stay'}</button></div>
  </div>:null;
  const roadResolutionPanel=roadFeatureResolution?<div className="river-command-preview" data-road-marker-resolution role="group" aria-label={language==='ru'?'Решение для порогов':'Rapids resolution'} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();updateRoadResolution(null);}}}>
    <p>{language==='ru'?'Переправа конфликтует с ручными порогами. Выберите для каждой отметки «Нет» или «Авто» в этой же операции.':'The crossing conflicts with manual rapids. Choose Off or Auto for each marker in this operation.'}</p>
    {roadFeatureResolution.conflicts.map((conflict,i)=>{const choice=roadFeatureResolution.edits.find(e=>e.type==='rapid'&&conflict.type==='rapid'&&e.riverId===conflict.riverId&&e.edgeKey===conflict.edgeKey);return <label key={i}>{conflict.type==='rapid'?riverLabel(conflict.riverId):waterfallLabel} <select className="direct-value" data-road-marker-choice aria-label={`${language==='ru'?'Пороги у переправы':'Rapids at crossing'} ${i+1}`} value={choice?.state??''} onChange={event=>{if(roadFeatureResolutionRef.current!==roadFeatureResolution)return;updateRoadResolution({...roadFeatureResolution,edits:[...roadFeatureResolution.edits.filter(e=>e!==choice),{...conflict,state:event.target.value as 'off'|'auto'}]});}}><option value="">{language==='ru'?'Выберите':'Choose'}</option><option value="auto">{language==='ru'?'Авто':'Auto'}</option><option value="off">{language==='ru'?'Нет':'Off'}</option></select></label>;})}
    <button type="button" className="direct-value" data-road-marker-confirm disabled={roadFeatureResolution.edits.length<roadFeatureResolution.conflicts.length} onClick={()=>{if(editRoadDocument(roadFeatureResolution.edit,roadFeatureResolution.draft,roadFeatureResolution.edits,roadFeatureResolution))updateRoadResolution(null);}}>{language==='ru'?'Подтвердить переправу и отметки':'Confirm crossing and markers'}</button>
    <button type="button" className="direct-value" onClick={()=>updateRoadResolution(null)}>{language==='ru'?'Отказаться':'Cancel change'}</button>
  </div>:null;
  const riverAmbiguityPanel=riverHitChoices.length||riverRoadHitChoices.length?<div data-river-hit-choices><p>{language==='ru'?'Выберите объект и участок':'Choose object and edge'}</p>{riverHitChoices.map((choice,i)=><button type="button" className="direct-value" key={`${choice.riverId}:${choice.edgeKey}`} data-river-hit-choice={`${choice.riverId}:${choice.edgeKey}`} onFocus={()=>setRiverHitHover(choice)} onBlur={()=>setRiverHitHover(null)} onMouseEnter={()=>setRiverHitHover(choice)} onMouseLeave={()=>setRiverHitHover(null)} onClick={()=>chooseMapRiver(choice)}>{riverLabel(choice.riverId)} · {choice.hexKey} · {language==='ru'?'участок':'edge'} {i+1}</button>)}{riverRoadHitChoices.map(choice=><button type="button" className="direct-value" key={`road:${choice.roadId}:${choice.pair}`} data-river-road-hit-choice={choice.roadId} onClick={()=>chooseRoadPair(choice.pair,choice.roadId)}>{language==='ru'?'Дорога / тропа':'Road / trail'} {choice.roadId} · {choice.pair.replace('|',' ↔ ')}</button>)}<button type="button" className="direct-value" onClick={()=>{setRiverHitChoices([]);setRiverRoadHitChoices([]);setRiverHitHover(null);setEditError(null);}}>{language==='ru'?'Закрыть выбор':'Close choices'}</button></div>:null;
  const riverDraftPanel=editMode&&!poiDraft&&!regionDraft&&!waterDraft&&regions.length>0?<div className="river-draft-editor" data-river-draft>
    {riverDraft?<>
      <p>{riverDraft.riverId===undefined?(language==='ru'?'Новая река':'New river'):`${language==='ru'?'Заменить русло':'Replace route'} · ${riverLabel(riverDraft.riverId)}`}</p>
      <p>{language==='ru'?'Выберите начало и соседние вершины. Enter, повтор конца или Готово — завершить. Escape — сбросить.':'Choose a start and adjacent vertices. Enter, click the end again or Done to finish. Escape to reset.'}</p>
      <p>{language==='ru'?'Участков':'Edges'}: {Math.max(0,riverDraft.path.length-1)}. {language==='ru'?'Черновик не входит в выгрузку.':'The draft is excluded from exports.'}</p>
      {(riverDraftAmbiguity.length?riverDraftVertices.filter(v=>riverDraftAmbiguity.includes(v.key)):riverDraft.path.length?riverDraftVertices:riverDraftVertices.filter(v=>selectedHexVertexKeys.has(v.key))).map((v,i)=><button type="button" className="direct-value" key={v.key} data-river-draft-choice={v.key} onFocus={()=>setRiverDraftHover(v.key)} onBlur={()=>setRiverDraftHover(null)} onMouseEnter={()=>setRiverDraftHover(v.key)} onMouseLeave={()=>setRiverDraftHover(null)} onClick={()=>appendRiverDraft(v.key,riverDraft)}>{v.key===riverDraft.path[riverDraft.path.length-1]?.key?(language==='ru'?'Завершить здесь':'Finish here'):`${language==='ru'?'Вершина':'Vertex'} ${i+1}`}</button>)}
      <button type="button" className="direct-value" data-river-finish disabled={!!riverCommandPreview} onClick={()=>finishRiverDraft(riverDraft)}>{language==='ru'?'Завершить русло':'Finish route'}</button>
      <button type="button" className="direct-value" onClick={()=>resetRiverDraft(riverDraft)}>{language==='ru'?'Сбросить черновик реки':'Reset river draft'}</button>
    </>:<button type="button" className="direct-value" data-add-river onClick={()=>startRiverDraft()} disabled={!!roadDraft||!!obstacleDraft||documentBusy()}>{language==='ru'?'Добавить реку':'Add river'}</button>}
  </div>:null;
  const roadLandRegion = (h:AxialHex) => !isLakeHex(h,hexTerrainByKey)&&!isSeaHex(h,hexTerrainByKey)
    ? regions.find(r=>r.hexes.some(v=>isSameHex(v,h))) : undefined;
  const roadDraftHits = (path:AxialHex[]) => path.slice(1).flatMap((to,i)=>{
    const from=path[i],edge=getSharedHexEdgeVertexKeys(from,to),edgeId=edge?[...edge].sort().join('|'):null;
    return rivers.filter(r=>r.vertexPath.slice(1).some((v,j)=>getRiverEdgeKey(r.vertexPath[j],v)===edgeId))
      .map(r=>({key:getRiverCrossingKey(nextRoadId,normalizeRoadSegmentKey(from,to),r.id),riverId:r.id}));
  });
  const startRoadDraft = () => {
    if(!editMode||roadDraftRef.current||!finishInlineName()||mutationBlocked()||!selectedHex||!roadLandRegion(selectedHex))return false;
    clearNotesDraft();closeEditors();setSelectedRoadPair(null); setSelectedRoadTarget(null);setConfirmRoadRemoval(null);
    updateRoadDraft({path:[{...selectedHex}],kind:'trail',crossingKinds:{},revision:documentRevision.current});return true;
  };
  const finishRoadDraft = () => {
    const draft=roadDraftRef.current;if(!draft)return true;
    if(draft.revision!==documentRevision.current||documentBusy())return draftError('Карта изменилась или занята. Сбросьте черновик.','Map changed or busy. Reset the draft.');
    return editRoadDocument({type:'create',path:draft.path,kind:draft.kind,crossingKinds:draft.crossingKinds},draft);
  };
  const appendRoadDraft = (h:AxialHex) => {
    const draft=roadDraftRef.current;if(!draft||draft.revision!==documentRevision.current||documentBusy())return false;
    const path=draft.path,last=path[path.length-1];
    if(isSameHex(h,last))return finishRoadDraft();
    if(path.length>1&&isSameHex(h,path[path.length-2])){updateRoadDraft({...draft,path:path.slice(0,-1)});setEditError(null);return true;}
    if(!roadLandRegion(h)||!areHexesAdjacent(last,h)||path.some(v=>isSameHex(v,h)))return draftError('Нужен соседний сухопутный гекс без повтора.','Choose an adjacent land hex without repeating a node.');
    const pair=normalizeRoadSegmentKey(last,h);
    if(getRoadSegmentKeys(roads).has(pair)||obstacles.some(o=>pairKey(o.hex,o.neighborHex)===pair))return draftError('Здесь уже есть путь или препятствие.','A path or barrier already occupies this edge.');
    if(path.length>1&&getRoadHexKeys(roads).has(hexKey(last)))return draftError('Завершите путь на узле сети.','Finish the path at the network node.');
    updateRoadDraft({...draft,path:[...path,{...h}]});setEditError(null);return true;
  };
  const resetRoadDraft = () => {updateRoadResolution(null);updateRoadDraft(null);setEditError(null);};
  const roadDraftPanel = editMode && !poiDraft && !regionDraft && !waterDraft && !riverDraft && (roadDraft || selectedHex && roadLandRegion(selectedHex)) ? <div className="road-editor" data-road-draft>
    {roadDraft ? <>
      <label>{language==='ru'?'Черновик пути':'Path draft'} <select className="direct-value" aria-label={language==='ru'?'Тип нового пути':'New path type'} value={roadDraft.kind}
        onChange={e=>{if(roadDraftRef.current===roadDraft&&!documentBusy())updateRoadDraft({...roadDraft,kind:e.target.value as RoadKind});}}><option value="trail">{t.trail}</option><option value="road">{t.road}</option></select></label>
      <p>{language==='ru'?'Участков':'Segments'}: {Math.max(0,roadDraft.path.length-1)}. {language==='ru'?'Нажимайте соседние гексы. Завершить: Enter, повтор конца или Готово.':'Click adjacent hexes. Finish: Enter, click end again or Done.'}</p>
      {roadDraftHits(roadDraft.path).map(hit=><label key={hit.key}>{language==='ru'?'Переправа':'Crossing'} {hit.riverId} <select className="direct-value" aria-label={`${language==='ru'?'Новая переправа':'New crossing'} ${hit.key}`}
        value={roadDraft.crossingKinds[hit.key]??'bridge'} onChange={e=>{if(roadDraftRef.current===roadDraft&&!documentBusy())updateRoadDraft({...roadDraft,crossingKinds:{...roadDraft.crossingKinds,[hit.key]:e.target.value as RiverCrossingKind}});}}>
        {(['bridge','ferry','ford'] as const).map(kind=><option key={kind} value={kind}>{t[kind]}</option>)}</select></label>)}
      <button type="button" className="direct-value" onClick={resetRoadDraft}>{language==='ru'?'Сбросить черновик':'Reset draft'}</button>
    </> : <button type="button" className="direct-value" onClick={startRoadDraft}>{language==='ru'?'Начать путь отсюда':'Start path here'}</button>}
  </div>:null;
  const chooseRoadPair = (pair:string, roadId:number, crossingKey?:string) => {
    if (documentBusy() || !finishPathDrafts() || !finishInlineName()) return;
    finishNotesGroup(); clearNotesDraft(); closeEditors(); setConfirmRoadRemoval(null);
    setSelectedRoadPair(pair); setSelectedRoadTarget({roadId,crossingKey});
    const match = roads.find(r=>r.id===roadId)?.segments.find(s => normalizeRoadSegmentKey(s.from,s.to) === pair);
    if(match) setSelectedHex({...match.from});
  };
  const roadChoices = roads.flatMap(road => road.segments.filter(segment =>
    selectedRoadPair ? normalizeRoadSegmentKey(segment.from,segment.to) === selectedRoadPair
      : selectedHex && (isSameHex(segment.from,selectedHex) || isSameHex(segment.to,selectedHex)))
    .map(segment => ({road,segment,pair:normalizeRoadSegmentKey(segment.from,segment.to)})));
  const roadRemovalNames=(roadId:number,segmentKey?:string)=>{
    const road=roads.find(r=>r.id===roadId);
    const keys=new Set(crossings.filter(c=>c.roadId===roadId&&(!segmentKey||c.roadSegmentKey===segmentKey)).map(c=>`crossing:${c.key}`));
    if(road&&(!segmentKey||road.segments.every(s=>normalizeRoadSegmentKey(s.from,s.to)===segmentKey)))keys.add(`road:${roadId}`);
    return Object.entries(editorNames).filter(([key])=>keys.has(key));
  };
  const requestRoadRemoval = (roadId:number, segmentKey?:string) => {
    if (mutationBlocked()) return;
    setConfirmRoadRemoval({roadId,segmentKey,revision:documentRevision.current});
  };
  const roadErrorText = (code:string) => (language === 'en' ? {
    short_path:'Choose at least two hexes.', invalid_path_end:'The start and end must be a point of interest, network node, or open exit.', non_adjacent:'Hexes must be adjacent.', unknown_or_water_hex:'The path must follow existing land.', duplicate_segment:'This segment is already occupied by a path.', obstacle:'This edge has a barrier.', repeated_hex:'A hex cannot be repeated.', network_must_end_path:'End the path at the network node.', invalid_next_road_id:'Could not assign a path ID.',
    new_internal_dead_end:'This would create a dead end without a point of interest.', removed_open_exit:'An existing map exit cannot be closed.',
    disconnected_destinations:'The path connects points of interest or network nodes.', settled_road_minimum:'The region must retain its minimum number of roads.',
    missing_or_ambiguous_intersection:'The crossing is missing or ambiguous.', invalid_crossing_kind:'This river cannot have a ford.',
    missing_or_ambiguous_road:'The path is missing or ambiguous.', missing_or_ambiguous_segment:'The segment is missing or ambiguous.',
    stale_crossing:'The crossing data changed.', unknown_fullness:'Could not determine river fullness.'
  } as Record<string,string> : {
    short_path:'Нужно хотя бы два гекса.', invalid_path_end:'Начало и конец должны быть точкой интереса, узлом сети или открытым выходом.', non_adjacent:'Гексы должны быть соседними.', unknown_or_water_hex:'Путь должен проходить по существующей суше.', duplicate_segment:'Участок уже занят путём.', obstacle:'На ребре есть препятствие.', repeated_hex:'Повтор гекса недопустим.', network_must_end_path:'На узле сети нужно завершить путь.', invalid_next_road_id:'Невозможно выделить ID пути.',
    new_internal_dead_end:'Получится тупик без точки интереса.', removed_open_exit:'Нельзя закрыть существующий выход с карты.',
    disconnected_destinations:'Путь связывает точки интереса или узлы сети.', settled_road_minimum:'Нельзя уменьшить число дорог ниже минимума региона.',
    missing_or_ambiguous_intersection:'Пересечение не найдено или неоднозначно.', invalid_crossing_kind:'На такой реке брод недопустим.',
    missing_or_ambiguous_road:'Путь не найден или неоднозначен.', missing_or_ambiguous_segment:'Участок не найден или неоднозначен.',
    stale_crossing:'Данные переправы изменились.', unknown_fullness:'Не удалось определить полноводность.'
  } as Record<string,string>)[code] ?? (language === 'ru' ? 'Не удалось подготовить изменение пути.' : 'Could not prepare the path edit.');
  const roadPanel = editMode && !poiDraft && !regionDraft && !waterDraft && !riverDraft && !roadDraft && roadChoices.length ? <div className="road-editor" aria-label={language==='ru'?'Редактирование путей':'Edit paths'}>
    {roadChoices.map(({road,segment,pair},index) => <div className="road-editor__item" key={`${road.id}:${pair}:${index}`}>
      <button type="button" className="direct-value" aria-pressed={selectedRoadPair===pair && selectedRoadTarget?.roadId===road.id && !selectedRoadTarget.crossingKey} onClick={()=>chooseRoadPair(pair,road.id)}>
        {language==='ru'?'Участок':'Segment'} {road.id}: {hexKey(segment.from)} → {hexKey(segment.to)}
      </button>
      {selectedRoadPair===pair && selectedRoadTarget?.roadId===road.id && <>
        <label>{language==='ru'?'Тип участка':'Segment type'} <select className="direct-value" aria-label={`${language==='ru'?'Тип участка':'Segment type'} ${road.id}`}
          value={segment.kind} onChange={e=>editRoadDocument({type:'kind',roadId:road.id,segmentKey:pair,kind:e.target.value as RoadKind})}>
          <option value="road">{t.road}</option><option value="trail">{t.trail}</option>
        </select></label>
        {(() => {
          const edge=getSharedHexEdgeVertexKeys(segment.from,segment.to); const edgeId=edge?[...edge].sort().join('|'):null;
          return rivers.filter(r=>r.vertexPath.slice(1).some((v,i)=>getRiverEdgeKey(r.vertexPath[i],v)===edgeId)).map(r=>{
            const crossing=crossings.find(c=>c.key===getRiverCrossingKey(road.id,pair,r.id));
            return <div key={r.id} className="road-crossing-control"><button type="button" className="direct-value" aria-pressed={selectedRoadTarget?.crossingKey===getRiverCrossingKey(road.id,pair,r.id)} onClick={()=>chooseRoadPair(pair,road.id,getRiverCrossingKey(road.id,pair,r.id))}>{language==='ru'?'Переправа':'Crossing'} {r.id}</button> <select className="direct-value" aria-label={`${language==='ru'?'Переправа':'Crossing'} ${road.id}:${r.id}`}
              value={crossing?.kind??''} onChange={e=>editRoadDocument({type:'crossing',roadId:road.id,segmentKey:pair,riverId:r.id,kind:e.target.value as RiverCrossingKind})}>
              {!crossing&&<option value="" disabled>{language==='ru'?'Не задана':'Not set'}</option>}
              {(['bridge','ferry','ford'] as const).map(kind=><option key={kind} value={kind}>{t[kind]}</option>)}
            </select></div>;
          });
        })()}
        <button type="button" className="direct-value road-editor__danger" onClick={()=>requestRoadRemoval(road.id,pair)}>{language==='ru'?'Удалить участок':'Delete segment'}</button>
        <button type="button" className="direct-value road-editor__danger" onClick={()=>requestRoadRemoval(road.id)}>{language==='ru'?'Удалить весь выделенный путь':'Delete entire selected path'}</button>
      </>}
    </div>)}
    {confirmRoadRemoval && <div className="road-editor__confirmation" role="group" aria-label={language==='ru'?'Подтверждение удаления':'Confirm deletion'}>
      <p>{language==='ru'?'Удалить подсвеченные участки и связанные переправы?':'Delete highlighted segments and dependent crossings?'} ({crossings.filter(c=>c.roadId===confirmRoadRemoval.roadId&&(!confirmRoadRemoval.segmentKey||c.roadSegmentKey===confirmRoadRemoval.segmentKey)).length})</p>
      {roadRemovalNames(confirmRoadRemoval.roadId,confirmRoadRemoval.segmentKey).map(([key,name])=><p key={key}>{language==='ru'?'Будет удалено имя':'Name will be deleted'}: <strong>{name[language]}</strong></p>)}
      <button type="button" onClick={()=>{
        if(confirmRoadRemoval.revision!==documentRevision.current||documentBusy()){setConfirmRoadRemoval(null);return;}
        if(editRoadDocument({type:'remove',roadId:confirmRoadRemoval.roadId,segmentKey:confirmRoadRemoval.segmentKey},undefined,[],undefined,roadRemovalNames(confirmRoadRemoval.roadId,confirmRoadRemoval.segmentKey).map(([key])=>key)))setConfirmRoadRemoval(null);
      }}>{language==='ru'?'Удалить':'Delete'}</button>
      <button type="button" onClick={()=>setConfirmRoadRemoval(null)}>{language==='ru'?'Отмена':'Cancel'}</button>
    </div>}
  </div>:null;
  const fineCells=useMemo(()=>fineDisplay?projectOneMile(oneMileSources(captureMap()),fineDisplay.grid.origin):[],[fineDisplay?.grid.origin,regions,hexTerrainByKey,biomeOverrideByHexKey]);
  const fineCandidates=useMemo(()=>fineDisplay?oneMileCandidates(fineCells,candidateHexes,fineDisplay.grid.origin):[],[fineCells,candidateHexes,fineDisplay?.grid.origin]);
  const fineReadCell=fineDraft?.target??fineHover??fineDisplay?.selectedCell??null;
  const fineRow=fineReadCell?fineCells.find(row=>isSameHex(row.cell,fineReadCell)):undefined;
  const fineValues=fineReadCell?fineDisplay?.fineCellEdits?.[hexKey(fineReadCell)]:undefined;
  const refinedSource=useMemo(()=>fineDisplay?.geometryRefinement?normalizeRefinementRiverSource({rivers,marks:regionMarkKeys(captureMap()),origin:fineDisplay.grid.origin}):null,[fineDisplay,rivers,regions,crossings,riverFeatureOverrides]);
  const fineRoutes=useMemo(()=>fineDisplay?.viewStep===1 && fineDisplay.geometryRefinement && refinedSource?.status==='prepared'
    ? refinedRouteBends(refinedSource,fineDisplay.geometryRefinement,hiddenRiverEdgeKeys,{roads:roadSegments,crossings:renderedCrossings,origin:fineDisplay.grid.origin,offset:riverOffset,waterfalls:riverWaterfalls,roadPins}) : undefined,
    [fineDisplay?.viewStep,fineDisplay?.geometryRefinement,refinedSource,hiddenRiverEdgeKeys,roadSegments,renderedCrossings,riverOffset,riverWaterfalls,roadPins]);
  const summaryRoutes = useMemo(() => {
    if (fineRoutes || fineDisplay?.viewStep !== 1) return fineRoutes;
    const origin = fineDisplay.grid.origin;
    const nativeRoads = new Map<string, {x:number; y:number}[]>();
    for (const segment of roadSegments) {
      const points = roadPaint.get(segment.key);
      if (points) nativeRoads.set(JSON.stringify([segment.roadId, segment.segmentKey]), points.map(p => ({
        x: (p.x - riverOffset.x) / FINE_HEX_WIDTH + origin.x,
        y: (p.y - riverOffset.y) / FINE_HEX_WIDTH + origin.y,
      })));
    }
    return {roadPaint: nativeRoads, riverPaint: new Map()};
  }, [fineRoutes, fineDisplay?.viewStep, fineDisplay?.grid.origin, roadSegments, roadPaint, riverOffset]);
  const fineSummary=useMemo(()=>fineDisplay&&fineReadCell?summarizeDetailCell({...fineDisplay,selectedWorldPoint:undefined},fineReadCell,
    new Map(oneMileSources(captureMap()).map(row=>[hexKey(row.cell),row.water??row.landBiomeId!])),{roads,rivers:detailMapRiverGeometry(captureMap(),fineDisplay.grid.origin),displayRoutes:summaryRoutes}):null,
    [fineDisplay,summaryRoutes,fineReadCell?.q,fineReadCell?.r,regions,hexTerrainByKey,biomeOverrideByHexKey,roads,rivers,crossings,riverFeatureOverrides]);
  const finePoi=(fp:Detail1State['poiFootprints'][number])=>{
    const alias=fp.legacyRef??'',parts=alias.split(':'),water=alias.startsWith('waterPoi:'),key=parts[water?1:2],hex=key?parseWaterHex(key):START_HEX;
    const region=regions.find(r=>r.id===Number(parts[1])),waterKind=waterPoiByKey.get(key),central=region&&hasCentralPoi(region)&&isSameHex(region.centerHex,hex);
    const kind=water?waterKind:central?region.centralPoiKind:region?.pointOfInterestKinds?.[key];
    const named=nameTargets.find(t=>t.poiLocator===alias||t.key===alias);
    const presentation = water ? undefined : crowsPoiPresentation(alias,kind);
    const typeLabel=presentation?.label ?? (waterKind?getWaterPoiLabel(waterKind,language):region?central?getCentralPoiLabel(region,language):getPoiLabelForHex(region,hex,language):t.poi);
    const label=finePoiLabel(typeLabel,named?.[language]);
    return {label,image:getPoiSvgHref(presentation?.icon??kind,water)};
  };
  const focusFine=()=>{const key=(automaticFineSceneRef.current??physicalGridRef.current)?.selectedCell;setTimeout(()=>{if(key)mapSvgRef.current?.querySelector<SVGGElement>(`[data-fine-key="${hexKey(key)}"]`)?.focus();},0);};
  const cancelFineDraft=(expected=fineDraft)=>{if(expected&&fineDraftRef.current!==expected)return false;fineDraftRef.current=null;setFineDraft(null);setFineExit(null);fineComposing.current=false;setEditError(null);focusFine();};
  const changeFineDraft=(fields:Partial<Pick<FineDraft,'name'|'note'|'biome'|'localPlace'|'projected'>>,expected=fineDraft)=>{
    if(!expected||fineDraftRef.current!==expected||expected.revision!==documentRevision.current)return false;
    const next={...expected,...fields};fineDraftRef.current=next;setFineDraft(next);return true;
  };
  const saveFineDraft=(expected=fineDraft)=>{
    const d=fineDraftRef.current;if(!d||d!==expected||fineComposing.current)return false;
    if(d.revision!==documentRevision.current){setEditError(language==='ru'?'Карта изменилась. Отмените черновик и выберите гекс заново.':'The map changed. Cancel this draft and select the cell again.');return false;}
    if(JSON.stringify([d.name,d.note,d.biome,d.localPlace,d.projected])===d.baseline){cancelFineDraft(d);return true;}
    fineDraftRef.current=null;
    const ok=editOneMileCell(d.target,{name:d.name||undefined,note:d.note||undefined,landBiomeId:d.biome||undefined,localPlace:d.localPlace,projected:d.projected},d.revision,d.language);
    if(ok){setFineDraft(null);fineComposing.current=false;focusFine();}else fineDraftRef.current=d;
    return ok;
  };
  const fineGate=(event:{target:EventTarget|null;preventDefault:()=>void;stopPropagation:()=>void;type:string;clientX?:number;clientY?:number})=>{
    const draft=fineDraftRef.current,target=event.target as HTMLElement;
    if(!draft||target.closest('[data-fine-editor],[data-fine-exit]'))return true;
    if(JSON.stringify([draft.name,draft.note,draft.biome,draft.localPlace,draft.projected])===draft.baseline){fineDraftRef.current=null;setFineDraft(null);return true;}
    event.preventDefault();event.stopPropagation();
    const element=target.closest('button,a,select,input,[role="button"]') as HTMLElement|null;
    const value=element instanceof HTMLSelectElement||element instanceof HTMLInputElement&&element.type!=='file'?element.value:null;
    const change=event.type==='change',clientX=event.clientX??0,clientY=event.clientY??0;
    setFineExit({revision:documentRevision.current,draft,action:()=>{
      if(!element?.isConnected)return;
      if(change){if(value!==null){if(element instanceof HTMLInputElement){Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set?.call(element,value);element.dispatchEvent(new Event('input',{bubbles:true}));}else (element as HTMLSelectElement).value=value;}element.dispatchEvent(new Event('change',{bubbles:true}));}
      else element.dispatchEvent(new window.MouseEvent('click',{bubbles:true,cancelable:true,clientX,clientY}));
    }});return false;
  };
  const resolveFineExit=(choice:'finish'|'discard'|'stay')=>{
    const request=fineExit;if(!request)return;
    if(choice==='stay'){setFineExit(null);return;}
    if(request.revision!==documentRevision.current){setFineExit(null);return;}
    if(choice==='finish'){if(!saveFineDraft(request.draft))return;}else{fineDraftRef.current=null;setFineDraft(null);}
    setFineExit(null);const revision=documentRevision.current;setTimeout(()=>{if(documentRevision.current===revision)request.action();},0);
  };
  const showFineScene=(step:1|6,next:Detail1State)=>{
    const state=automaticFineSceneRef.current??physicalGridRef.current;
    setAutomaticFineError(null);
    const svg=mapSvgRef.current,viewport=mapViewportRef.current,layer=svg?.querySelector<SVGGElement>('[data-fine-world],.map-rotation-layer'),matrix=layer?.getScreenCTM();
    if(svg&&viewport&&matrix){const rect=viewport.getBoundingClientRect(),p=svg.createSVGPoint(),factor=Math.sqrt(3)*HEX_SIZE/6;
      const world=state?.selectedWorldPoint??(state?.selectedCell?detailCellCenter(createDetailGrid(1,state.grid.origin),state.selectedCell):null);
      let client={x:rect.left+viewport.clientWidth/2,y:rect.top+viewport.clientHeight/2};
      if(world){p.x=(world.x-next.grid.origin.x)*factor+riverOffset.x;p.y=(world.y-next.grid.origin.y)*factor+riverOffset.y;const selected=p.matrixTransform(matrix);if(selected.x>=rect.left&&selected.x<=rect.right&&selected.y>=rect.top&&selected.y<=rect.bottom)client=selected;}
      p.x=client.x;p.y=client.y;const local=p.matrixTransform(matrix.inverse());fineFocusRef.current={x:local.x,y:local.y,clientX:client.x,clientY:client.y};
    }
    const scale=mapScaleRef.current*(state?.viewStep??6)/step;
    documentRevision.current++;updateAutomaticFineScene({...next,...(state?.selectedCell?{selectedCell:state.selectedCell}:{}),...(state?.selectedWorldPoint?{selectedWorldPoint:state.selectedWorldPoint}:{})});setFineHover(null);setEditMode(false);closeEditors();updateMapScale(scale);return true;
  };
  const switchFineStep=(step:1|6)=>{
    if(smallLakeDraft)return false;
    if(step===6&&automaticFineJob.current){cancelAutomaticFinePreparation();return true;}
    if(mutationBlocked()||fineComposing.current)return false;
    if(automaticFineSceneRef.current?.viewStep===step)return true;
    const fail=(error:unknown)=>{setAutomaticFineError(automaticSceneFailureMessage(error,language));console.error('One-mile scene preparation failed',error);};
    const state=automaticFineSceneRef.current??physicalGridRef.current;
    if(step===1&&rivers.length&&typeof Worker!=='undefined'){
      const map=captureMap(),job={revision:documentRevision.current,cancel:undefined as (()=>void)|undefined};
      automaticFineJob.current=job;setAutomaticFinePreparing(true);setAutomaticFineError(null);
      import('./automaticOneMileJob').then(({startAutomaticSceneJob})=>{
        if(automaticFineJob.current!==job)return;
        if(documentRevision.current!==job.revision){cancelAutomaticFinePreparation();return;}
        checkedRiverMap(map);
        job.cancel=startAutomaticSceneJob({...geometryPlanInput(map),scopePolicy:'automatic_presentation'},next=>{
          if(automaticFineJob.current!==job)return;
          if(documentRevision.current!==job.revision){cancelAutomaticFinePreparation();return;}
          cancelAutomaticFinePreparation();
          try{showFineScene(1,finishAutomaticOneMileScene(map,next));}catch(error){fail(error);}
        },error=>{if(automaticFineJob.current!==job)return;cancelAutomaticFinePreparation();if(documentRevision.current===job.revision)fail(error);});
      }).catch(error=>{if(automaticFineJob.current!==job)return;cancelAutomaticFinePreparation();if(documentRevision.current===job.revision)fail(error);});
      return true;
    }
    try{return showFineScene(step,step===1?prepareAutomaticOneMileScene(captureMap()):{...(state??prepareAutomaticOneMileScene(captureMap())),viewStep:6});}
    catch(error){fail(error);return false;}
  };
  useEffect(()=>{const focus=fineFocusRef.current;if(!focus)return;fineFocusRef.current=null;requestAnimationFrame(()=>{const svg=mapSvgRef.current,viewport=mapViewportRef.current,layer=svg?.querySelector<SVGGElement>('[data-fine-world],.map-rotation-layer'),matrix=layer?.getScreenCTM();if(!svg||!viewport||!matrix)return;const p=svg.createSVGPoint();p.x=focus.x;p.y=focus.y;const at=p.matrixTransform(matrix);viewport.scrollLeft+=at.x-focus.clientX;viewport.scrollTop+=at.y-focus.clientY;});},[fineDisplay?.viewStep]);
  const pickFine=(cell:DetailCell,candidate:boolean,revision:number,event?:MouseEvent<SVGGElement>)=>{
    if(revision!==documentRevision.current||mutationBlocked()||fineBusyRef.current)return false;
    const state=automaticFineSceneRef.current??physicalGridRef.current;if(!state||state.viewStep!==1)return false;
    if(event&&riverDraftGesture.current?.moved)return false;
    let pointer: {x:number;y:number}|undefined;
    const layer=mapSvgRef.current?.querySelector<SVGGElement>('[data-fine-world]'),matrix=layer?.getScreenCTM();
    if(event&&matrix&&mapSvgRef.current){const point=mapSvgRef.current.createSVGPoint();point.x=event.clientX;point.y=event.clientY;const raw=point.matrixTransform(matrix.inverse()),factor=Math.sqrt(3)*HEX_SIZE/6;pointer={x:(raw.x-riverOffset.x)/factor+state.grid.origin.x,y:(raw.y-riverOffset.y)/factor+state.grid.origin.y};}
    if(pointer&&!isSameHex(worldToDetailCell(createDetailGrid(1,state.grid.origin),pointer),cell))pointer=undefined;
    if(smallLakeDraft){
      if(candidate||smallLakeDraft.revision!==revision)return false;
      const cells=smallLakeDraft.cells;
      const next=cells.some(c=>isSameHex(c,cell))?cells.filter(c=>!isSameHex(c,cell)):[...cells,cell];
      setSmallLakeDraft({...smallLakeDraft,cells:next});
      return true;
    }
    if(candidate){
      const row=fineCandidates.find(row=>isSameHex(row.cell,cell));if(!row)return false;
      const anchor=chooseOneMileAnchor(row,pointer,state.grid.origin);if(!anchor)return false;
      fineBusyRef.current=true;fineGenerationTargetRef.current={cell,point:pointer??detailCellCenter(createDetailGrid(1,state.grid.origin),cell)};try{generateAt(anchor);}finally{fineBusyRef.current=false;if(!kingdomInFlight.current)fineGenerationTargetRef.current=null;}return true;
    }
    if(!fineCells.some(row=>isSameHex(row.cell,cell)))return false;
    const center=detailCellCenter(createDetailGrid(1,state.grid.origin),cell);
    const source=oneMileSourceOverlaps(cell,state.grid.origin,new Set(oneMileSources(captureMap()).map(row=>hexKey(row.cell))))[0]?.cell;
    documentRevision.current++;updateAutomaticFineScene({...state,selectedCell:cell,selectedWorldPoint:pointer??center});setFineHover(null);if(source)setSelectedHex(source);return true;
  };
  const finePickRef=useRef(pickFine);finePickRef.current=pickFine;
  const projectedPlaces=(fineSummary?.pois??[]).flatMap(p=>{
    const fp=fineDisplay?.poiFootprints.find(f=>f.poiId===p.poiId);
    return fp?.legacyRef?[{owner:fp.legacyRef,label:finePoi(fp).label}]:[];
  });
  const startFineDraft=()=>{
    const state=automaticFineSceneRef.current??physicalGridRef.current,cell=state?.selectedCell;
    if(!cell||smallLakeDraft||mutationBlocked())return;const value=state.fineCellEdits?.[hexKey(cell)];
    const d:FineDraft={target:cell,revision:documentRevision.current,language,name:value?.name?.[language]??'',note:value?.note??'',biome:value?.landBiomeId??'',localPlace:value?.localPlace??null,projected:Object.fromEntries(summarizeDetailCell({...state,selectedWorldPoint:undefined},cell,new Map()).pois.flatMap(p=>p.legacyRef?[[p.legacyRef,discoveries.current[p.legacyRef]??'passage']]:[])),baseline:''};d.baseline=JSON.stringify([d.name,d.note,d.biome,d.localPlace,d.projected]);fineDraftRef.current=d;setFineDraft(d);setFineHover(null);setEditError(null);
  };
  const acceptedSmallLakes=physicalGrid?.smallLakes;

  const needsSmallLakeProtection=!!smallLakeDraft||!!acceptedSmallLakes?.lakes.length;
  const smallLakeProtection=useMemo(()=>needsSmallLakeProtection&&fineDisplay?.viewStep===1
    ?smallLakeProtectionForMap(captureMap(),fineDisplay):null,
    [needsSmallLakeProtection,fineDisplay,regions,rivers,roads,crossings,riverFeatureOverrides,hexTerrainByKey]);
  const acceptedLakeArtwork=useMemo(()=>prepareAcceptedSmallLakeViews(acceptedSmallLakes?.lakes??[]),[acceptedSmallLakes]);
  const overlapsSmallLake={kind:'small_lake' as const,ref:''};
  const smallLakeConflictText=(conflict:NonNullable<ReturnType<typeof prepareSmallLakeShore>['conflict']>|typeof overlapsSmallLake)=>{
    if(conflict.kind==='road')return language==='ru'?`Берег малого озера пересекает дорогу или тропу №${conflict.ref}.`:`The small lake crosses road or trail #${conflict.ref}.`;
    if(conflict.kind==='crossing')return language==='ru'?'Берег малого озера пересекает действующую переправу.':'The small lake crosses an existing crossing.';
    if(conflict.kind==='anchor')return language==='ru'?'Берег малого озера перекрывает защищённую точку интереса или её привязку.':'The small lake covers a protected point of interest or its attachment.';
    if(conflict.kind==='small_lake')return language==='ru'?'Выбранные гексы заходят на берег другого малого озера.':'The selected hexes overlap the shore of another small lake.';
    return language==='ru'?'На выбранных гексах нет подходящего берега.':'The selected cells do not form a valid shore.';
  };
  const validateAcceptedLakeShores=(map:MapSnapshot)=>{
    const state=map.physicalGrid, lakes=state?.smallLakes?.lakes;
    if(!state||!lakes?.length)return null;
    const path='map.physicalGrid.smallLakes';
    let scene:Detail1State|null=null;
    try{scene=prepareAutomaticOneMileScene(map);}
    catch(error){
      if(!(error instanceof OneMileGeometryConflict&&localLakeGrid(state)))
        throw new SaveValidationError(path,automaticSceneFailureMessage(error,language));
    }
    const geometry=scene??state;
    const protection=smallLakeProtectionForMap(map,geometry);
    for(const [index,lake] of lakes.entries()){
      const {conflict}=prepareSmallLakeShore(lake,geometry.grid.origin,protection);
      if(conflict)throw new SaveValidationError(`${path}.lakes[${index}].cells`,smallLakeConflictText(conflict));
    }
    return scene;
  };
  const lakeSourceError=(error:unknown)=>error instanceof SaveValidationError&&error.path.startsWith('map.physicalGrid.smallLakes')
    ?error.reason:undefined;
  const manualSmallLake=useMemo(()=>{
    if(!smallLakeDraft?.cells.length||!fineDisplay||!smallLakeProtection)return null;
    try{
      const layer=addManualSmallLake(acceptedSmallLakes,smallLakeDraft.cells,fineCells),lake=layer.lakes[layer.lakes.length-1];
      const prepared=prepareSmallLakeShore(lake,fineDisplay.grid.origin,smallLakeProtection);
      return {...prepared,conflict:lake.cells.some(cell=>acceptedLakeArtwork.reserved.has(hexKey(cell)))?overlapsSmallLake:prepared.conflict};
    }catch{return null;}
  },[acceptedSmallLakes,acceptedLakeArtwork,fineCells,smallLakeDraft,fineDisplay,smallLakeProtection]);
  const paintSmallLake=manualSmallLake?.view;
  const startSmallLake=()=>{
    const target=fineDisplay?.selectedCell;
    if(!target||fineDisplay?.viewStep!==1||mutationBlocked()||
       !hasFullDrySupport(fineCells.find(row=>isSameHex(row.cell,target)))||
       acceptedLakeArtwork.reserved.has(hexKey(target)))return;
    setEditError(null);
    setSmallLakeDraft({revision:documentRevision.current,cells:[target]});
  };
  const commitSmallLake=()=>{
    const display=automaticFineSceneRef.current??physicalGridRef.current;
    const state=physicalGridRef.current??display?.geometryRefinement?.sourceState??display;
    if(!state||display?.viewStep!==1||!smallLakeDraft||!smallLakeProtection||smallLakeDraft.revision!==documentRevision.current){
      setEditError(language==='ru'?'Карта изменилась. Отмените черновик и выберите гексы заново.':'The map changed. Cancel the draft and select the hexes again.');
      return;
    }
    if(mutationBlocked()){
      setEditError(language==='ru'?'Завершите текущее действие на карте перед сохранением озера.':'Finish the current map action before saving the lake.');
      return;
    }
    try{
      const before=copyDocument(captureDocument());
      const accepted=projectOneMile(oneMileSources(before.map),state.grid.origin);
      const smallLakes=addManualSmallLake(state.smallLakes,smallLakeDraft.cells,accepted),lake=smallLakes.lakes[smallLakes.lakes.length-1];
      if(lake.cells.some(cell=>acceptedLakeArtwork.reserved.has(hexKey(cell)))){setEditError(smallLakeConflictText(overlapsSmallLake));return;}
      const {conflict}=prepareSmallLakeShore(lake,state.grid.origin,smallLakeProtection);
      if(conflict){setEditError(smallLakeConflictText(conflict));return;}
      const after=copyDocument({...before,map:{...before.map,physicalGrid:{...state,smallLakes}}});
      assertHexcrawlSaveData(createSaveData(after));recordTransaction(before,after);applyPreparedDocument(after);
    }catch(error){
      setEditError(error instanceof Error?error.message:(language==='ru'?'Не удалось сохранить малое озеро.':'Could not save the small lake.'));
    }
  };
  const selectedSmallLake=acceptedSmallLakes?.lakes.find(lake=>lake.cells.some(cell=>fineDisplay?.selectedCell&&isSameHex(cell,fineDisplay.selectedCell)));
  const removeSelectedSmallLake=()=>{
    const state=physicalGridRef.current, layer=state?.smallLakes;
    if(!state||!layer||!selectedSmallLake||smallLakeDraft||mutationBlocked())return;
    try{
      const before=copyDocument(captureDocument());
      const survivors=layer.lakes.filter(lake=>lake.id!==selectedSmallLake.id);
      const smallLakes={...layer,lakes:survivors};
      const after=copyDocument({...before,map:{...before.map,physicalGrid:{...state,smallLakes}}});
      recordTransaction(before,after);applyPreparedDocument(after);
    }catch(error){setEditError(error instanceof Error?error.message:'Could not remove small lake');}
  };
  const smallLakeCanStart=!!fineDisplay?.selectedCell&&hasFullDrySupport(fineCells.find(row=>isSameHex(row.cell,fineDisplay.selectedCell!)))&&
    !acceptedLakeArtwork.reserved.has(hexKey(fineDisplay.selectedCell));
  const refinedArtwork=(state:Detail1State,smallLakeRiverMask?:string)=>state.geometryRefinement&&refinedSource?.status==='prepared'?<RefinedGeographyArtwork displayRoutes={fineRoutes} state={state} source={refinedSource} smallLakeRiverMask={smallLakeRiverMask} hiddenRiverEdgeKeys={hiddenRiverEdgeKeys} offset={riverOffset} mode='tiles' rivers={riverSegments} roads={roadSegments} crossings={renderedCrossings} rapids={riverRapidMarks} waterfalls={riverWaterfalls} rotated={isMapRotated}/>:undefined;
  const fineArtwork=useMemo(()=>fineDisplay?<OneMileArtwork nativeRiverPaint={riverPaint} nativeRoadPaint={roadPaint} state={fineDisplay} smallLakes={acceptedLakeArtwork.views} smallLakeDraft={paintSmallLake} smallLakeDraftCells={smallLakeDraft?.cells} cells={fineCells} candidates={fineCandidates} offset={riverOffset} rotation={mapRotationTransform} rotated={isMapRotated} revision={renderedDocumentRevision} coordinates={showHexCoordinates} busy={isImporting||!!pendingRegen||!!kingdomJob}
    geography={mask=>refinedArtwork(fineDisplay,mask)} poi={finePoi} rapids={riverRapidMarks} waterfalls={riverWaterfalls} crossings={renderedCrossings} roads={roadSegments} rivers={riverSegments}
    onHover={cell=>{if(!fineDraftRef.current)setFineHover(cell);}} onPick={(cell,candidate,revision,event)=>finePickRef.current(cell,candidate,revision,event)}/>:null,
    [crowsActive,crowsSettlements,fineDisplay,fineRoutes,riverPaint,roadPaint,fineCells,fineCandidates,acceptedLakeArtwork,paintSmallLake,smallLakeDraft?.cells,riverOffset,mapRotationTransform,renderedDocumentRevision,showHexCoordinates,isImporting,pendingRegen,kingdomJob,language,roadSegments,riverSegments,riverRapidMarks,riverWaterfalls,renderedCrossings,nameTargets,waterPoiByKey,regions]);
  const fineWaterLabel=(fineSummary?.terrains??[]).filter(row=>row.terrain==='lake'||row.terrain==='sea').map(row=>row.terrain==='lake'?t.lake:t.sea).join('/');
  const infoEditControl = <div className="direct-mode-row"><button type="button" className="secondary direct-mode" aria-pressed={editMode}
                  aria-label={editMode ? (language === 'ru' ? 'Готово' : 'Done') : (language === 'ru' ? 'Редактировать' : 'Edit')}
                  title={editMode ? (language === 'ru' ? 'Готово' : 'Done') : (language === 'ru' ? 'Редактировать' : 'Edit')}
                  disabled={isImporting || !!pendingRegen || !!kingdomJob || !!poiDraft&&!poiPreview?.plan}
                  data-poi-done onClick={() => { if(knaveDraftRef.current){if(finishKnaveDraft())setEditMode(false);return;} if(poiDraftRef.current){if(finishPoiDraft())setEditMode(false);return;}if (!finishRegionDraft() || !finishPathDrafts() || !finishInlineName()) return; finishNotesGroup(); clearNotesDraft(); closeEditors(); setSelectedRoadPair(null); setSelectedRoadTarget(null); setConfirmRoadRemoval(null); setEditMode(!editMode); }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                    {editMode ? <path d="m5 12 4 4L19 6" /> : <><path d="m16 3 5 5-12 12-6 1 1-6Z" /><path d="m14 5 5 5" /></>}
                  </svg>
                </button></div>;
  const finePanel=<OneMilePanel worldInfo={<MapWorldInfo world={world} language={language} onEditField={editWorldField} />} classic={generationMode==='classic'} discoveryLabels={discoveryLabels} localPlace={fineValues?.localPlace} projectedPlaces={projectedPlaces} newPlaceMode={assignDiscovery('none',generationRef.current.masterSeed,'fine:'+ (fineReadCell?hexKey(fineReadCell):''))} language={fineDraft?.language??language} cell={fineReadCell} name={fineValues?.name?.[language]} biome={fineRow?.landBiomeId?getBiomeLabel((fineValues?.landBiomeId??fineRow.landBiomeId) as BiomeId,language):fineRow?.waterArea?fineWaterLabel:undefined} note={fineValues?.note}
    roads={(fineSummary?.routes??[]).map(r=>`${editorNames[`road:${r.id}`]?.[language]??`${r.kinds.map(k=>k==='road'?t.road:t.trail).join('/')} ${r.id}`}${r.boundaryOnly?(language==='ru'?' · у границы':' · at boundary'):''}`)}
    rivers={(fineSummary?.rivers??[]).map(r=>`${editorNames[`river:${r.id}`]?.[language]??toponyms[`river:${r.id}`]?.[language]??`${t.river} ${r.id}`}${r.crossingIds.length?` · ${r.crossingIds.map(id=>crossings.find(c=>`crossing:${c.key}`===id)?.kind).filter(Boolean).map(k=>t[k as 'bridge'|'ferry'|'ford']).join(', ')}`:''}`)}
    pois={(fineSummary?.pois??[]).map(p=>{
      const footprint=fineDisplay!.poiFootprints.find(fp=>fp.poiId===p.poiId)!;
      const label=finePoi(footprint).label;
      return generationMode==='classic' && footprint.legacyRef ? label+' · '+discoveryLabels[discoveries.current[footprint.legacyRef]??'passage'] : label;
    })} draft={fineDraft} canEdit={!!fineDisplay?.selectedCell} water={!!fineRow?.waterArea} busy={isImporting||!!pendingRegen||!!kingdomJob} error={editError}
    biomes={Object.values(BIOMES).map(b=>({id:b.id,label:getBiomeLabel(b.id,language)}))} onEdit={startFineDraft} onChange={fields=>changeFineDraft(fields,fineDraft)} onSave={()=>saveFineDraft(fineDraft)} onCancel={()=>cancelFineDraft(fineDraft)} onComposition={active=>{fineComposing.current=active;}}>
    {!fineDraft&&(smallLakeDraft?<div data-small-lake-editor>
      <strong>{language==='ru'?'Малое озеро':'Small lake'}</strong>
      <p>{language==='ru'?`Выбрано гексов: ${smallLakeDraft.cells.length}`:`Selected hexes: ${smallLakeDraft.cells.length}`}</p>
      {!manualSmallLake&&<p role="alert">{language==='ru'?'Выберите смежные гексы целиком на суше без другого малого озера.':'Select connected hexes entirely on dry land, clear of another small lake.'}</p>}
      {manualSmallLake?.conflict&&<p role="alert" data-small-lake-conflict>{smallLakeConflictText(manualSmallLake.conflict)}</p>}
      {smallLakeDraft.revision!==documentRevision.current&&<p role="alert">{language==='ru'?'Карта изменилась. Начните заново.':'The map changed. Start again.'}</p>}
      <div className="fine-actions">
        <button type="button" disabled={!manualSmallLake||!!manualSmallLake.conflict||smallLakeDraft.revision!==documentRevision.current||documentBusy()} onClick={commitSmallLake}>{language==='ru'?'Сохранить озеро':'Save lake'}</button>
        <button type="button" className="secondary" onClick={()=>{setSmallLakeDraft(null);setEditError(null);}}>{language==='ru'?'Отмена':'Cancel'}</button>
      </div>
    </div>:selectedSmallLake?<div data-small-lake-controls>
      <p>{language==='ru'?'Малое озеро':'Small lake'} №{selectedSmallLake.id}</p>
      <button type="button" className="secondary" disabled={documentBusy()} onClick={removeSelectedSmallLake}>{language==='ru'?'Удалить малое озеро':'Remove small lake'}</button>
    </div>:<button type="button" className="secondary" disabled={!smallLakeCanStart||documentBusy()} onClick={startSmallLake}>{language==='ru'?'Добавить малое озеро':'Add small lake'}</button>)}
  </OneMilePanel>;
  const mapMotionCanvasRef = useRef<HTMLCanvasElement>(null);
  const mapArtwork = useMemo(() => (<>
            <defs>
              <filter id="poi-white-outline" x="-15%" y="-15%" width="130%" height="130%" colorInterpolationFilters="sRGB">
                <feMorphology in="SourceAlpha" operator="dilate" radius="0.65" result="poi-rim"/>
                <feFlood floodColor="#FFFFFF" result="poi-white"/>
                <feComposite in="poi-white" in2="poi-rim" operator="in" result="poi-outline"/>
                <feMerge><feMergeNode in="poi-outline"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
              {([1, 2, 3, 4, 5] as RiverFullness[]).map((fullness) => {
                const markerSize = 5 * getRiverArrowScale(fullness);
                return (
                  <marker key={`river-arrowhead-${fullness}`} id={`river-arrowhead-${fullness}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth={markerSize} markerHeight={markerSize} orient="auto">
                    <path d="M 0 0 L 8 4 L 0 8 z" className="river-arrow-head" />
                  </marker>
                );
              })}
              {positionedHexes.hexes.map((hex) => (
                <clipPath key={`hex-clip-${hex.key}`} id={`hex-clip-${hex.key}`}>
                  <polygon points={hexPoints(hex.x, hex.y, HEX_SIZE)} />
                </clipPath>
              ))}
            </defs>
            <g className="map-rotation-layer" transform={mapRotationTransform}>
            {positionedHexes.hexes.map((hex) => {
              const meta = metadataMap.get(hex.key);
              const isStart = regions.length === 0 && hex.kind === 'candidate' && hex.key === hexKey(START_HEX);
              const isPrompt = regions.length >= 1 && regions.length <= 2 && hex.kind === 'candidate' && hex.key === clickPromptCandidateKey;
              const cls = `hex ${hex.kind === 'sea' ? 'sea' : hex.kind === 'candidate' ? 'candidate' : meta?.isCenter ? 'center' : 'region'}${isStart || isPrompt ? ' click-prompt' : ''}`;
              const radius = isStart ? HEX_SIZE * START_PROMPT_HEX_SCALE : HEX_SIZE;
              const id = coarseTerrain.get(hex.key);
              const art = id && engravingFor(id);
              const texture = coarseTextures.get(hex.key);
              const region = meta?.regionId ? regions.find(item => item.id === meta.regionId) : undefined;
              const occupied = waterPoiByKey.has(hex.key) || !!region &&
                ((meta?.isCenter && hasCentralPoi(region)) || region.pointsOfInterest.some(poi => hexKey(poi) === hex.key));
              const width = getHexWidth(radius);
              return <g key={`${hex.kind}-${hex.key}`} data-editor-only={id ? undefined : 'candidate'}
                onClick={event => mapHexClickRef.current(hex,event)}>
                <polygon data-hex-key={hex.key} points={hexPoints(hex.x, hex.y, radius)} className={cls}
                  style={art ? {fill:art.color, stroke:'none'} : undefined}/>
                {texture && <image className="terrain-blend" href={texture} clipPath={`url(#hex-clip-${hex.key})`}
                  x={hex.x-width/2} y={hex.y-radius} width={width} height={radius*2} preserveAspectRatio="none" pointerEvents="none" />}
                {renderDetails && id && !occupied && <Engraving id={id} x={hex.x} y={hex.y} radius={radius} rotated={isMapRotated}/>}
              </g>;
            })}
            <g className="rivers-layer">
              {renderDetails && riverSegments.map((segment) => (
                <polyline
                  key={segment.key}
                  data-source-edge={segment.edgeKey}
                  data-river-id={segment.riverId}
                  points={svgPoints(riverPaint.get(segment.riverId+':'+segment.edgeKey)!)}
                  className="river-polyline"
                  strokeWidth={segment.width}
                />
              ))}
              {renderDetails && riverDirectionArrows.map((arrow) => (
                <line
                  key={arrow.key}
                  x1={arrow.x1}
                  y1={arrow.y1}
                  x2={arrow.x2}
                  y2={arrow.y2}
                  className="river-direction-arrow" data-river-id={arrow.riverId} data-vtt-river-edge={arrow.edgeKey}
                  data-vtt-arrow-size={5 * getRiverArrowScale(arrow.fullness)}
                  strokeWidth={1.2 * getRiverArrowScale(arrow.fullness)}
                  markerEnd={`url(#river-arrowhead-${arrow.fullness})`}
                />
              ))}
              {renderDetails && riverRapidMarks.map((mark) => (
                <line
                  key={mark.key}
                  x1={mark.x1}
                  y1={mark.y1}
                  x2={mark.x2}
                  y2={mark.y2}
                  className="river-rapid-mark" data-river-id={mark.riverId} data-vtt-river-edge={mark.edgeKey}
                  strokeWidth={1.2 * getRiverArrowScale(mark.fullness)}
                />
              ))}
            </g>
            <g className="roads-layer">
              {renderDetails && roadSegments.map((segment) => {
                const crossing = renderedCrossings.find((item) => item.roadId === segment.roadId && item.roadSegmentKey === segment.segmentKey);
                const lineClass = segment.kind === 'trail' ? 'trail-line' : 'road-line';
                const paintedRoad = <polyline key={segment.key} points={svgPoints(roadPaint.get(segment.key)!)} fill="none" data-road-id={segment.roadId} data-source-segment={segment.segmentKey} className={lineClass} />;
                if (!crossing) return paintedRoad;
                const gap = 7;
                const beforeX = crossing.x - crossing.ux * gap;
                const beforeY = crossing.y - crossing.uy * gap;
                const afterX = crossing.x + crossing.ux * gap;
                const afterY = crossing.y + crossing.uy * gap;
                if (crossing.kind === 'ferry') return (
                  <g key={segment.key} className="river-crossing river-crossing--ferry"
                    data-road-id={segment.roadId} data-vtt-road-segment={segment.segmentKey} data-vtt-crossing-anchor={vttPreview ? `${crossing.x},${crossing.y}` : undefined}>
                    <line x1={segment.x1} y1={segment.y1} x2={beforeX} y2={beforeY} className={lineClass} />
                    <line x1={afterX} y1={afterY} x2={segment.x2} y2={segment.y2} className={lineClass} />
                    {segment.kind === 'trail' && <polyline className="trail-ferry-mark" points={svgPoints(
                      [[-5, 0], [-3, 2.5], [3, 2.5], [5, 0], [-5, 0], [-2, 0], [-1, -2.5], [2, -2.5], [3, 0]]
                        .map(([along, across]) => ({
                          x: crossing.x + crossing.ux * along + crossing.nx * across,
                          y: crossing.y + crossing.uy * along + crossing.ny * across
                        }))
                    )} />}
                  </g>
                );
                if (crossing.kind === 'ford') return (
                  <g key={segment.key} className="river-crossing river-crossing--ford"
                    data-road-id={segment.roadId} data-vtt-road-segment={segment.segmentKey} data-vtt-crossing-anchor={vttPreview ? `${crossing.x},${crossing.y}` : undefined}>
                    {segment.kind === 'trail' ? (
                      <>
                        <line
                          x1={segment.x1}
                          y1={segment.y1}
                          x2={crossing.x - crossing.ux * TRAIL_DASH_LENGTH / 2}
                          y2={crossing.y - crossing.uy * TRAIL_DASH_LENGTH / 2}
                          className="trail-line"
                        />
                        <line
                          x1={crossing.x - crossing.ux * TRAIL_DASH_LENGTH / 2}
                          y1={crossing.y - crossing.uy * TRAIL_DASH_LENGTH / 2}
                          x2={crossing.x + crossing.ux * TRAIL_DASH_LENGTH / 2}
                          y2={crossing.y + crossing.uy * TRAIL_DASH_LENGTH / 2}
                          className="trail-line trail-line--ford"
                        />
                        <line
                          x1={crossing.x + crossing.ux * TRAIL_DASH_LENGTH / 2}
                          y1={crossing.y + crossing.uy * TRAIL_DASH_LENGTH / 2}
                          x2={segment.x2}
                          y2={segment.y2}
                          className="trail-line"
                        />
                      </>
                    ) : <>
                      <line x1={segment.x1} y1={segment.y1} x2={beforeX} y2={beforeY} className="road-line" />
                      <line x1={beforeX} y1={beforeY} x2={afterX} y2={afterY} className="road-line road-line--ford" />
                      <line x1={afterX} y1={afterY} x2={segment.x2} y2={segment.y2} className="road-line" />
                    </>}
                  </g>
                );
                const railOffset = 4;
                const railLength = 11;
                return (
                  <g key={segment.key} className="river-crossing river-crossing--bridge"
                    data-road-id={segment.roadId} data-vtt-road-segment={segment.segmentKey} data-vtt-crossing-anchor={vttPreview ? `${crossing.x},${crossing.y}` : undefined}>
                    {paintedRoad}
                    {[-1, 1].map((side) => {
                      const offset = side * railOffset;
                      const outerOffset = side * (railOffset + 2);
                      const startX = crossing.x - crossing.ux * railLength + crossing.nx * outerOffset;
                      const startY = crossing.y - crossing.uy * railLength + crossing.ny * outerOffset;
                      const endX = crossing.x + crossing.ux * railLength + crossing.nx * outerOffset;
                      const endY = crossing.y + crossing.uy * railLength + crossing.ny * outerOffset;
                      return <polyline key={side} points={`${startX},${startY} ${crossing.x - crossing.ux * (railLength - 3) + crossing.nx * offset},${crossing.y - crossing.uy * (railLength - 3) + crossing.ny * offset} ${crossing.x + crossing.ux * (railLength - 3) + crossing.nx * offset},${crossing.y + crossing.uy * (railLength - 3) + crossing.ny * offset} ${endX},${endY}`} className="bridge-rail" />;
                    })}
                  </g>
                );
              })}
            </g>
            </g>
            <g className="kingdom-boundaries" transform={mapRotationTransform} pointerEvents="none">
              {renderDetails && kingdoms.flatMap(k=>kingdomBoundary(k,getHexEdgesAsVertexPairs).map(e=><line key={`${k.id}:${e.edgeKey}`} x1={e.from.x+riverOffset.x} y1={e.from.y+riverOffset.y} x2={e.to.x+riverOffset.x} y2={e.to.y+riverOffset.y} stroke={k.color} strokeWidth={3} strokeDasharray="6 4" />))}
            </g>
            <g className="obstacles-layer" transform={mapRotationTransform} pointerEvents="none">
              {renderDetails && obstacles.map(o=>{const e=getHexEdgesAsVertexPairs(o.hex).find(e=>e.edgeKey===o.edgeKey);return e?<line key={o.id} x1={e.from.x+riverOffset.x} y1={e.from.y+riverOffset.y} x2={e.to.x+riverOffset.x} y2={e.to.y+riverOffset.y} stroke="#a95650" strokeWidth={3} />:null;})}
            </g>
            <g className="river-waterfalls-layer" pointerEvents="none">
              {renderDetails && riverWaterfalls.map((waterfall) => {
                const position = isMapRotated
                  ? rotateMapPoint(waterfall.x, waterfall.y, positionedHexes.height)
                  : waterfall;
                return (
                  <image
                    key={waterfall.key}
                    className="river-waterfall"
                    href="/waterfall-color.svg"
                    x={position.x - 8}
                    y={position.y - 8}
                    width={16}
                    height={16}
                  />
                );
              })}
            </g>
            {showHexCoordinates ? (
              <g className="hex-coordinate-layer">
                {positionedHexes.hexes.filter((hex) => hex.kind !== 'candidate').map((hex) => {
                  const labelLayout = getHexCoordinateLabelLayout(hex.x, hex.y, positionedHexes.height, isMapRotated);
                  return (
                    <text
                      key={`hex-coordinate-${hex.key}`}
                      x={labelLayout.x}
                      y={labelLayout.y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      className="hex-coordinate-label"
                      transform={labelLayout.angle ? `rotate(${labelLayout.angle} ${labelLayout.x} ${labelLayout.y})` : undefined}
                    >
                      {hex.q}/{hex.r}
                    </text>
                  );
                })}
              </g>
            ) : null}
            <g className="emoji-layer">
              {renderDetails && <>
              {positionedHexes.hexes.map((hex) => {
                const isStartClickPrompt = regions.length === 0 && hex.kind === 'candidate' && hex.key === hexKey(START_HEX);
                const isCandidateClickPrompt = regions.length >= 1 && regions.length <= 2 && hex.kind === 'candidate' && hex.key === clickPromptCandidateKey;
                if (!isStartClickPrompt && !isCandidateClickPrompt) return null;
                const position = isMapRotated ? rotateMapPoint(hex.x, hex.y, positionedHexes.height) : hex;
                return (
                  <text
                    key={`click-prompt-${hex.key}`}
                    x={position.x}
                    y={position.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    className="click-prompt-label"
                  >
                    {CLICK_PROMPT_LABEL}
                  </text>
                );
              })}
              {positionedHexes.hexes.map((hex) => {
                const meta = metadataMap.get(hex.key);
                const id = coarseTerrain.get(hex.key);
                if (!id) return null;
                const waterKind = waterPoiByKey.get(hex.key);
                const region = meta?.regionId ? regions.find(item => item.id === meta.regionId) : undefined;
                const central = region && meta?.isCenter && hasCentralPoi(region);
                const other = region?.pointsOfInterest.some(poi => hexKey(poi) === hex.key);
                const land = region && (central || other);
                if (!land && !waterKind) return null;
                const kind = land ? (central ? region.centralPoiKind : getPoiKindForHex(region, hex)) : waterKind;
                const presentation = land ? crowsPoiPresentation(`poi:${region.id}:${hex.key}`,kind) : undefined;
                const title = presentation?.label ?? (land ? (central ? getCentralPoiLabel(region, language) : getPoiLabelForHex(region, hex, language))
                  : getWaterPoiLabel(waterKind!, language));
                const position = isMapRotated ? rotateMapPoint(hex.x, hex.y, positionedHexes.height) : hex;
                const size = HEX_SIZE * .62;
                const owner = land ? `poi:${region.id}:${hex.key}` : `waterPoi:${hex.key}`;
                const icon = getPoiSvgHref(presentation?.icon ?? kind, !land);
                const target = vttPoiVisibilityKey(owner, icon);
                const visibility = vttObjectVisibility?.[target];
                return <g key={`poi-${hex.key}`} data-engraved-poi={hex.key} pointerEvents="none"
                  data-vtt-poi-owner={vttPreview ? owner : undefined}
                  data-vtt-poi-target={vttPreview ? target : undefined}
                  data-vtt-object={visibility ? target : undefined} data-vtt-object-visibility={visibility}
                  opacity={visibility ? 1 - VTT_FOG_OPACITY[visibility] : undefined}>
                  <circle cx={position.x} cy={position.y} r={HEX_SIZE * .425} fill={engravingFor(id)!.poiColor}
                    stroke="#f4ecd5" strokeOpacity={0.75} strokeWidth={1}/>
                  <image className="poi-marker" href={icon}
                    x={position.x-size/2} y={position.y-size/2} width={size} height={size}
                    role="img" aria-label={title}/>
                </g>;
              })}
              </>}
            </g>
            {debugRivers ? (
              <g className="river-debug-layer" transform={mapRotationTransform}>
                {Array.from(riverGraphsByRegion.values()).flatMap((graph, graphIndex) => Array.from(graph.nodes.values()).map((node) => (
                  <circle key={`dbg-all-${graphIndex}-${node.key}`} cx={node.x + riverOffset.x} cy={node.y + riverOffset.y} r={2} className="dbg-node-all" />
                )))}
                {Array.from(riverGraphsByRegion.values()).flatMap((graph, graphIndex) => Array.from(graph.nodes.values()).filter((node) => node.isRegionBoundaryVertex).map((node) => (
                  <circle key={`dbg-rb-${graphIndex}-${node.key}`} cx={node.x + riverOffset.x} cy={node.y + riverOffset.y} r={2} className="dbg-node-boundary" />
                )))}
                {(selectedRegion
                  ? (candidateBoundaryDebugByRegion.get(selectedRegion.id)?.vertices ?? []).map((vertex) => (
                    <circle key={`dbg-cb-sel-${selectedRegion.id}-${vertex.key}`} cx={vertex.x + riverOffset.x} cy={vertex.y + riverOffset.y} r={2} className="dbg-node-candidate" />
                  ))
                  : regions.flatMap((region) => (candidateBoundaryDebugByRegion.get(region.id)?.vertices ?? []).map((vertex) => (
                    <circle key={`dbg-cb-all-${region.id}-${vertex.key}`} cx={vertex.x + riverOffset.x} cy={vertex.y + riverOffset.y} r={2} className="dbg-node-candidate" />
                  ))))}
                {(selectedRegion
                  ? (debugVerticesByRegion.get(selectedRegion.id) ?? []).map((vertex) => (
                    <circle key={`dbg-vertex-sel-${selectedRegion.id}-${vertex.key}`} cx={vertex.x + riverOffset.x} cy={vertex.y + riverOffset.y} r={1.5} className={vertex.type === 'red' ? 'dbg-node-exterior' : vertex.type === 'orange' ? 'dbg-node-neighbor-region' : 'dbg-node-central'} />
                  ))
                  : regions.flatMap((region) => (debugVerticesByRegion.get(region.id) ?? []).map((vertex) => (
                    <circle key={`dbg-vertex-all-${region.id}-${vertex.key}`} cx={vertex.x + riverOffset.x} cy={vertex.y + riverOffset.y} r={1.5} className={vertex.type === 'red' ? 'dbg-node-exterior' : vertex.type === 'orange' ? 'dbg-node-neighbor-region' : 'dbg-node-central'} />
                  ))))}
                {rivers.map((river) => {
                  if (!river.vertexPath || river.vertexPath.length < 2) return null;
                  const start = river.vertexPath[0];
                  const end = river.vertexPath[river.vertexPath.length - 1];
                  const first = [start, river.vertexPath[1]];
                  const last = [river.vertexPath[river.vertexPath.length - 2], end];
                  const mid = river.vertexPath[Math.floor(river.vertexPath.length / 2)];
                  return (
                    <g key={`dbg-river-${river.id}`}>
                      <line x1={first[0].x + riverOffset.x} y1={first[0].y + riverOffset.y} x2={first[1].x + riverOffset.x} y2={first[1].y + riverOffset.y} className="dbg-first-segment" />
                      <line x1={last[0].x + riverOffset.x} y1={last[0].y + riverOffset.y} x2={last[1].x + riverOffset.x} y2={last[1].y + riverOffset.y} className="dbg-last-segment" />
                      <circle cx={start.x + riverOffset.x} cy={start.y + riverOffset.y} r={5} className="dbg-start" />
                      <circle cx={end.x + riverOffset.x} cy={end.y + riverOffset.y} r={5} className="dbg-end" />
                      <text x={mid.x + riverOffset.x + 4} y={mid.y + riverOffset.y - 4} className="dbg-river-id">{river.id}</text>
                    </g>
                  );
                })}
                {lakeVerticesDebug.map((vertex) => (
                  <circle key={vertex.key} cx={vertex.cx} cy={vertex.cy} r={2.2} className="dbg-lake-vertex" />
                ))}
              </g>
            ) : null}
            <g className="top-hex-grid" transform={mapRotationTransform}><ColorHexGrid cells={positionedHexes.hexes.filter(hex => hex.kind !== 'candidate')} radius={HEX_SIZE} /></g>
  </>), [
    crowsActive, crowsSettlements, biomeOverrideByHexKey, candidateBoundaryDebugByRegion, clickPromptCandidateKey, coarseTerrain, coarseTextures, debugRivers, debugVerticesByRegion, hexTerrainByKey, isMapRotated, kingdoms, lakeVerticesDebug, language, mapHexClickRef, mapRotationTransform, metadataMap, obstacles, positionedHexes, regions, renderDetails, renderedCrossings, riverDirectionArrows, riverGraphsByRegion, riverOffset, riverRapidMarks, riverSegments, riverPaint, roadPaint, riverWaterfalls, rivers, roadSegments, debugRivers ? selectedRegion : undefined, showHexCoordinates, vttObjectVisibility, vttPreview, waterPoiByKey
  ]);

  useEffect(() => {
    const viewport = mapViewportRef.current, svg = mapSvgRef.current, canvas = mapMotionCanvasRef.current;
    if (fineActive || !viewport || !svg || !canvas || !renderDetails || positionedHexes.hexes.length < 600) return;
    if (vttAsPlayer) return;
    return installViewportRasterCache({ viewport, svg, canvas, scale: () => mapScaleRef.current, rotated: isMapRotated, originalHeight: positionedHexes.height, snapshot: source => createExportSvgClone(source, true), onNavigate: beginMapNavigation });
  }, [vttAsPlayer, fineActive, mapArtwork, renderDetails, positionedHexes, isMapRotated, engravingAttempts]);

  useEffect(() => {
    const svg = mapSvgRef.current;
    if (!svg) return;
    let current = true;
    const ids = new Set([...svg.querySelectorAll<SVGImageElement>('image[data-engraving]:not([data-editor-only] *)')]
      .map(node => node.dataset.engraving as TerrainKind));
    setVisibleEngravingFailures(previous => previous.every(id => ids.has(id))
      ? previous : previous.filter(id => ids.has(id)));
    for (const id of ids) {
      const href = engravingUrl(id, engravingAttempts.get(id));
      let check = engravingChecks.current.get(id);
      if (check?.href !== href) {
        // SVG image error events are not reliable across browsers. Decode the
        // same URL once per engraving and retry, using the browser image cache.
        const image = new Image();
        image.src = href;
        check = {href, loaded:image.decode().then(() => true, () => false)};
        engravingChecks.current.set(id,check);
      }
      void check.loaded.then(loaded => {
        if (!current) return;
        const failed = !loaded;
        setVisibleEngravingFailures(previous => {
          if (previous.includes(id) === failed) return previous;
          return failed ? [...previous,id] : previous.filter(candidate => candidate !== id);
        });
      });
    }
    return () => { current = false; };
  }, [fineActive, fineArtwork, busyFineView, mapArtwork, engravingAttempts]);

  function retryEngravings() {
    setEngravingAttempts(previous => {
      const next = new Map(previous);
      for (const id of visibleEngravingFailures) next.set(id, (next.get(id) ?? 0) + 1);
      return next;
    });
  }

  const engravingLoading = useMemo(() => ({attempts:engravingAttempts, failed:visibleEngravingFailures}),
    [engravingAttempts, visibleEngravingFailures]);
  const vttMapOutdated = Boolean(vttView && vttView.mapVersion !== vttCachedRoom.current?.mapVersion);
  const vttReady = vttConnected && !vttMapOutdated;
  const playerProjection = vttReady && vttProjection?.key === vttKey &&
    vttProjection?.view.revision === vttView?.revision ? vttProjection?.view : undefined;
  const projectionRevision = vttView?.revision;
  useEffect(() => {
    if (!vttPlay) {
      setVttPreviewRequested(false);
      setVttProjection(undefined);
      return;
    }
    if (!vttAsPlayer || !vttReady || !vttKey || !vttPreview || projectionRevision === undefined) return;
    const controller = new AbortController();
    const url = new URL('/state?view=player', vttPreview.url);
    setVttProjectionError(false);
    const loadProjection = async () => {
      try {
        const response = await fetch(url, {headers: {authorization: 'Bearer ' + vttKey}, cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(4000)])});
        if (!response.ok) throw new Error('View unavailable');
        const view = await response.json() as PlayerProjection;
        if (!controller.signal.aborted) setVttProjection({key:vttKey, view});
      } catch {
        if (!controller.signal.aborted) setVttProjectionError(true);
      }
    };
    void loadProjection();
    return () => controller.abort();
  }, [vttAsPlayer, vttPlay, vttReady, vttKey, vttPreview, projectionRevision]);
  const toggleVttPlayerView = () => {
    setVttPreviewRequested(!vttPreviewRequested);
    setVttProjection(undefined);
    setVttProjectionError(false);
    setVttRouteMode(false);
    setVttSelectionMode(false);
    clearVttSelection();
  };

  const confirmedVtt = vttMapOutdated ? undefined : vttView ?? vttOffline;
  const vttPartyHex = !fineActive && confirmedVtt && positionedHexes.hexes.find(h =>
    h.kind !== 'candidate' && h.key === hexKey(confirmedVtt.position));
  const vttDirections = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]] as const;
  const vttRoute = vttView?.proposedRoute ?? (vttView?.proposal != null ? [vttView.proposal] : []);
  const vttRouteEnd = vttView ? vttRoute.reduce(({q, r}, direction) => {
    const [dq, dr] = vttDirections[direction];
    return {q: q + dq, r: r + dr};
  }, vttView.position) : undefined;
  const frameVttMap = (focusParty: boolean) => {
    const viewport = mapViewportRef.current;
    const svg = mapSvgRef.current;
    if (!viewport || !svg) return;
    if (vttAsPlayer && !playerProjection) return;
    const artwork = vttAsPlayer
      ? svg.querySelector('[data-room-layer]')
      : svg.querySelector('.map-rotation-layer');
    const target = focusParty
      ? (vttAsPlayer ? svg.querySelector('[data-party]') : vttOverlayRef.current?.querySelector('[data-vtt-party]'))
      : artwork;
    const bounds = target?.getBoundingClientRect();
    if (!bounds?.width || !bounds.height) return;

    const before = svg.getBoundingClientRect();
    const previousScale = mapScaleRef.current;
    const x = (bounds.left + bounds.width / 2 - before.left) / previousScale;
    const y = (bounds.top + bounds.height / 2 - before.top) / previousScale;
    const padding = 24;
    const availableWidth = Math.max(1, viewport.clientWidth - 2 * padding);
    const availableHeight = Math.max(1, viewport.clientHeight - 2 * padding);
    const width = focusParty ? 720 : bounds.width / previousScale;
    const height = focusParty ? 520 : bounds.height / previousScale;
    beginMapNavigation();
    updateMapScale(Math.min(availableWidth / width, availableHeight / height));
    const after = svg.getBoundingClientRect();
    const view = viewport.getBoundingClientRect();
    const scale = mapScaleRef.current;
    viewport.scrollLeft += after.left + x * scale - (view.left + viewport.clientWidth / 2);
    viewport.scrollTop += after.top + y * scale - (view.top + viewport.clientHeight / 2);
  };
  const vttRoutePoints = vttPartyHex ? vttRoute.reduce((points, direction) => {
    const [q, r] = vttDirections[direction];
    const {x, y} = toPixel(q, r), previous = points[points.length - 1];
    points.push({x: previous.x + x, y: previous.y + y});
    return points;
  }, [{x: vttPartyHex.x, y: vttPartyHex.y}]) : [];
  const vttNextHexes = vttPlay && vttRouteMode && vttReady && vttRouteEnd
    ? positionedHexes.hexes.filter(hex => hex.kind !== 'candidate' && vttDirections.some(([dq, dr]) =>
      hex.key === hexKey({q: vttRouteEnd.q + dq, r: vttRouteEnd.r + dr})))
    : [];
  const vttPartyHasPoi = Boolean(vttPartyHex && vttView?.pois?.some(point => hexKey(point) === vttPartyHex.key));
  const extendVttRoute = (event: MouseEvent<HTMLDivElement>) => {
    if (!vttRouteMode || !vttReady || !vttRouteEnd || riverDraftGesture.current?.moved) return;
    const polygon = (event.target as Element).closest('polygon.hex[data-hex-key]') ??
      document.elementsFromPoint(event.clientX, event.clientY).find(element => element.matches('polygon.hex[data-hex-key]'));
    const key = polygon?.getAttribute('data-hex-key');
    if (!key || !vttNextHexes.some(hex => hex.key === key)) return;
    const [q, r] = key.split(',').map(Number);
    const direction = vttDirections.findIndex(([dq, dr]) => q === vttRouteEnd.q + dq && r === vttRouteEnd.r + dr);
    if (direction >= 0) void sendVttAction('propose-route', {route: [...vttRoute, direction]});
  };
  const toggleVttSelection = (key: string) => {
    setVttSelection(current => current.includes(key) ? current.filter(target => target !== key) : [...current, key]);
  };
  const pickVttFeature = (event: MouseEvent<HTMLDivElement>) => {
    if (!vttReady || vttCommandBusy || riverDraftGesture.current?.moved || !vttView) return;
    const hits = document.elementsFromPoint(event.clientX, event.clientY);
    const hex = hits.find(element => element.matches('polygon.hex:not(.candidate)[data-hex-key]'));
    const coord = hex?.getAttribute('data-hex-key');
    const marker = coord && mapSvgRef.current?.querySelector<SVGGElement>(`[data-engraved-poi="${coord}"]`);
    const target = marker ? marker.dataset.vttPoiTarget : undefined;
    const bounds = marker ? marker.querySelector('circle')?.getBoundingClientRect() : undefined;
    if (target && vttView.pois?.some(point => point.visibilityKey === target) && bounds?.width && bounds.height) {
      const dx = (event.clientX - bounds.left) * 2 / bounds.width - 1;
      const dy = (event.clientY - bounds.top) * 2 / bounds.height - 1;
      if (dx * dx + dy * dy <= 1) {
        toggleVttSelection(target);
        return;
      }
    }
    const pointer = new DOMPoint(event.clientX, event.clientY);
    const strokes = vttRouteStrokes();
    let closestTarget: string | undefined;
    let closestDistance = Infinity;
    // SVG filters painted hits. Foreground order breaks only equal-distance ties.
    for (const stroke of Array.from(strokes ?? []).reverse()) {
      const matrix = stroke.getScreenCTM();
      if (!matrix || !stroke.isPointInStroke(pointer.matrixTransform(matrix.inverse()))) continue;
      const key = vttRouteKey(stroke);
      if (!key) continue;
      const legacy = key.split(':', 2).join(':');
      const target = vttView.routes?.some(route => route.visibilityKey === key) ? key
        : vttView.routes?.some(route => route.visibilityKey === legacy) ? legacy
        : undefined;
      if (!target) continue;
      const points = stroke instanceof SVGPolylineElement ? Array.from(stroke.points)
        : [{x: stroke.x1.baseVal.value, y: stroke.y1.baseVal.value},
           {x: stroke.x2.baseVal.value, y: stroke.y2.baseVal.value}];
      if (points.length < 2) continue;
      let start = new DOMPoint(points[0].x, points[0].y).matrixTransform(matrix);
      for (const {x, y} of points.slice(1)) {
        const end = new DOMPoint(x, y).matrixTransform(matrix);
        const dx = end.x - start.x, dy = end.y - start.y;
        const px = pointer.x - start.x, py = pointer.y - start.y;
        const along = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
        const distance = (px - along * dx) ** 2 + (py - along * dy) ** 2;
        // Ignore rounding noise for coincident strokes in screen coordinates.
        if (distance + 1e-8 < closestDistance) {
          closestDistance = distance;
          closestTarget = target;
        }
        start = end;
      }
    }
    if (closestTarget) toggleVttSelection(closestTarget);
    else if (coord) toggleVttSelection('hex:' + coord);
  };
  const vttRouteStrokeStyle = (route: RoomArtwork['routes'][number]) =>
    route.kind === 'trail' && !route.solid
      ? {strokeLinecap: 'butt' as const, strokeDasharray: String(TRAIL_DASH_LENGTH),
        strokeDashoffset: 2.02073}
      : {strokeLinecap: 'round' as const};
  const applyVttSelection = async (visibility: 'show' | 'hide' | 'auto') => {
    if (!vttSelection.length) return;
    if (await sendVttAction('set-object-visibility', {visibility, targets: vttSelection})) clearVttSelection();
  };
  const vttPlayerLink = vttPreview && vttView?.playerPath
    ? vttView.playerUrl ?? new URL(vttView.playerPath, vttPreview.url).href
    : undefined;
  const vttMapChanged = vttCommandError === 'map-changed' || (vttMapOutdated && !vttCommandBusy);
  const vttReloadButton = (vttMapChanged || vttCommandError === 'invalid-edit') && vttKey && (
    <button type="button" className="secondary" disabled={vttCommandBusy} onClick={() => void loadLatestVttMap()}>
      {language === 'ru' ? 'Загрузить карту комнаты' : 'Load room map'}
    </button>
  );
  const vttMapWarning = vttMapChanged ? (language === 'ru'
    ? 'Карта комнаты уже изменилась. Сохраните локальные правки в JSON перед загрузкой карты комнаты.'
    : 'The room map changed. Export your local edits as JSON before loading the room map.')
    : vttCommandError === 'invalid-edit' ? (language === 'ru'
      ? 'Сервис отклонил правку карты. Сохраните её в JSON или вернитесь к карте комнаты.'
      : 'The service rejected the map edit. Export it as JSON or return to the room map.')
    : vttCommandError ? (language === 'ru'
      ? 'Не удалось подтвердить изменение в комнате. Проверьте соединение и повторите.'
      : 'Could not confirm the change in the room. Check your connection and retry.') : undefined;
  const selectedVttPoint = !vttAsPlayer && vttSelection.length === 1
    ? vttView?.pois?.find(point => point.visibilityKey === vttSelection[0])
    : undefined;
  const selectedVttFields = selectedVttPoint?.fields;
  const openVttFields = selectedVttPoint?.openFields ?? [];
  const vttControls = vttPlay && (vttKey || vttOffline) && (
    <section className="control-block vtt-game-controls" aria-label={language === 'ru' ? 'Игра Hexcrawl' : 'Hexcrawl game'}>
      <strong>Hexcrawl</strong>
      {confirmedVtt && <p role="status">{language === 'ru' ? 'Отряд: ' : 'Party: '}<output data-vtt-position>{hexKey(confirmedVtt.position)}</output></p>}
      {!vttConnected && <p role="status">{confirmedVtt
        ? (language === 'ru' ? 'Комната недоступна. Показано последнее сохранённое положение.' : 'Room unavailable. Showing the last saved position.')
        : (language === 'ru' ? 'Подключение к комнате…' : 'Connecting to room…')}</p>}
      {vttMapWarning && <p role="alert">{vttMapWarning}</p>}
      {vttReloadButton}
      {!vttKey && vttOffline && <button type="button" className="secondary"
        disabled={vttLaunchStatus === 'pending'} onClick={() => void openVttPreview()}>
        {language === 'ru' ? 'Повторить подключение' : 'Retry connection'}
      </button>}
      {vttImportIsOlder && <p data-vtt-import-notice role="status">{language === 'ru'
        ? 'Открыто актуальное состояние комнаты. Файл содержит более ранний снимок.'
        : 'The game uses the current room state. The file contains an older snapshot.'}</p>}
      {vttBackupChoice && vttBackupChoice.layer.masterKey === vttKey && <fieldset className="control-block vtt-backup-choice" data-vtt-backup-choice>
        <legend>{language === 'ru' ? 'Применить старое сохранение' : 'Apply older save'}</legend>
        <label><input type="radio" name="vtt-restore-policy" checked={vttRestorePolicy === 'replace-all'}
          disabled={vttCommandBusy} onChange={() => setVttRestorePolicy('replace-all')}/>
          {language === 'ru' ? 'Восстановить всё из JSON' : 'Restore everything from JSON'}</label>
        <label><input type="radio" name="vtt-restore-policy" checked={vttRestorePolicy === 'keep-newer'}
          disabled={vttCommandBusy || !vttBackupChoice.hasLiveDocument} onChange={() => setVttRestorePolicy('keep-newer')}/>
          {language === 'ru' ? 'Сохранить более новые записи' : 'Keep newer notes'}</label>
        <p>{language === 'ru' ? 'Карта и позиция вернутся к снимку. Первый вариант вернёт и записи из файла. Второй сохранит добавленные и изменённые записи мастера.'
          : 'The map and party position return to the backup. The first option also restores the saved notes. The second keeps later master notes.'}</p>
        {!vttBackupChoice.hasLiveDocument && <p>{language === 'ru'
          ? 'Текущие записи комнаты недоступны для переноса.'
          : 'The current room notes are unavailable for transfer.'}</p>}
        {vttRestoreMessage && <p role="status" data-vtt-restore-message>{vttRestoreMessage === 'changed'
          ? (language === 'ru' ? 'Комната обновилась. Проверьте новое состояние и снова выберите способ.' : 'The room changed. Check the current state and choose again.')
          : (language === 'ru' ? 'Не удалось подтвердить восстановление. Сверьте текущее состояние комнаты.' : 'Could not confirm the restore. Check the current room state.')}</p>}
        <div className="controls">
          <button type="button" data-vtt-restore-confirm disabled={vttCommandBusy || !vttRestorePolicy}
            onClick={() => void applyVttBackupChoice()}>{language === 'ru' ? 'Подтвердить' : 'Confirm'}</button>
          <button type="button" className="secondary" data-vtt-restore-cancel disabled={vttCommandBusy}
            onClick={() => {setVttBackupChoice(undefined);setVttRestorePolicy(undefined);setVttRestoreMessage(undefined);}}>
            {language === 'ru' ? 'Отмена' : 'Cancel'}</button>
        </div>
      </fieldset>}
      {!!vttView?.detachedRecords?.length && !vttAsPlayer && <details className="control-block" data-vtt-detached-records>
        <summary>{language === 'ru' ? 'Записи без привязки к карте' : 'Notes without a map location'}</summary>
        <ul>{vttView.detachedRecords.map((record, index) => <li key={JSON.stringify([record.kind, record.pointIds ?? [record.key, index]])}>
          {typeof record.value === 'string' ? record.value : record.value[language]}</li>)}</ul>
      </details>}
      {vttReady && vttPlayerLink && <a className="vtt-game-controls__invite" href={vttPlayerLink} target="_blank" rel="noopener noreferrer">
        {language === 'ru' ? 'Ссылка игроков' : 'Player link'}
      </a>}
      <div className="control-block controls" role="group" aria-label={language === 'ru' ? 'Видимость карты игроков' : 'Player map visibility'}>
        <button type="button" className="secondary" data-vtt-view-mode="current"
          aria-pressed={(confirmedVtt?.visibilityMode ?? 'current') === 'current'} disabled={!vttReady || vttCommandBusy || confirmedVtt?.visibilityMode === 'current'}
          onClick={() => void sendVttAction('set-visibility-mode', {mode: 'current'})}>
          {language === 'ru' ? 'Сейчас' : 'Now'}
        </button>
        <button type="button" className="secondary" data-vtt-view-mode="remembered"
          aria-pressed={confirmedVtt?.visibilityMode === 'remembered'} disabled={!vttReady || vttCommandBusy || confirmedVtt?.visibilityMode === 'remembered'}
          onClick={() => void sendVttAction('set-visibility-mode', {mode: 'remembered'})}>
          {language === 'ru' ? 'Сейчас и ранее' : 'Now and earlier'}
        </button>
      </div>
      <button type="button" className="secondary" data-vtt-player-view aria-pressed={vttAsPlayer}
        disabled={!vttAsPlayer && !vttReady} onClick={toggleVttPlayerView}>
        {vttAsPlayer ? (language === 'ru' ? 'Вернуться к виду мастера' : 'Return to master view')
          : (language === 'ru' ? 'Глазами игроков' : 'Player view')}
      </button>
      {vttAsPlayer && !playerProjection && <p role="status">{vttProjectionError || !vttReady
        ? (language === 'ru' ? 'Вид игроков недоступен.' : 'Player view unavailable.')
        : (language === 'ru' ? 'Загрузка вида игроков…' : 'Loading player view…')}</p>}
      <button type="button" className="secondary" data-vtt-movement aria-pressed={vttRouteMode} disabled={!vttReady || vttAsPlayer}
        onClick={() => {
          setVttRouteMode(active => !active);
          setVttSelectionMode(false);
          clearVttSelection();
        }}>{language === 'ru' ? 'Перемещение' : 'Movement'}</button>
      <button type="button" className="secondary" data-vtt-visibility-select aria-pressed={vttSelectionMode}
        disabled={!vttReady || vttCommandBusy || vttAsPlayer} onClick={() => {
          setVttSelectionMode(active => !active);
          setVttRouteMode(false);
          clearVttSelection();
        }}>{language === 'ru' ? 'Выделить объекты' : 'Select objects'}</button>
      {vttSelectionMode && <div className="control-block">
        <output data-vtt-selection-count aria-live="polite">{language === 'ru' ? 'Выбрано: ' : 'Selected: '}{vttSelection.length}</output>
        <div className="controls">
          <button data-vtt-visibility-show disabled={!vttSelection.length || vttCommandBusy}
            onClick={() => void applyVttSelection('show')}>{language === 'ru' ? 'Показать' : 'Show'}</button>
          <button data-vtt-visibility-hide disabled={!vttSelection.length || vttCommandBusy}
            onClick={() => void applyVttSelection('hide')}>{language === 'ru' ? 'Скрыть' : 'Hide'}</button>
          <button disabled={!vttSelection.length || vttCommandBusy}
            onClick={() => void applyVttSelection('auto')}>{language === 'ru' ? 'Авто' : 'Auto'}</button>
          <button className="secondary" disabled={vttCommandBusy} onClick={clearVttSelection}>{language === 'ru' ? 'Снять выделение' : 'Clear selection'}</button>
        </div>
      </div>}
      {selectedVttPoint?.noteId && selectedVttFields && <section className="control-block" data-vtt-point-fields
        aria-label={language === 'ru' ? 'Карточка точки' : 'Point details'}>
        <strong>{selectedVttPoint.label}</strong>
        {(['name', 'description'] as const).map(field => {
          const text = selectedVttFields[field];
          if (!text) return null;
          const label = language === 'ru' ? (field === 'name' ? 'Название' : 'Описание')
            : (field === 'name' ? 'Name' : 'Description');
          const open = openVttFields.includes(field);
          return <div key={field} className="vtt-point-field">
            <p><strong>{label}</strong> {text}</p>
            <button type="button" className="secondary" data-vtt-point-field={field} aria-pressed={open}
              disabled={!vttReady || vttCommandBusy}
              onClick={() => void sendVttAction('set-poi-fields', {noteId: selectedVttPoint.noteId, fields: [field], open: !open})}>
              {open ? (language === 'ru' ? 'Закрыть поле' : 'Hide field') : (language === 'ru' ? 'Открыть поле' : 'Reveal field')}
            </button>
          </div>;
        })}
        {Object.keys(selectedVttFields).length > 1 && <button type="button" className="secondary"
          disabled={!vttReady || vttCommandBusy}
          onClick={() => void sendVttAction('set-poi-fields', {noteId: selectedVttPoint.noteId, fields: Object.keys(selectedVttFields), open: true})}>
          {language === 'ru' ? 'Открыть все поля' : 'Reveal all fields'}
        </button>}
      </section>}
      <div className="control-block controls">
        <button type="button" data-vtt-confirm disabled={!vttReady || vttCommandBusy || vttAsPlayer || vttView?.proposal == null}
          onClick={() => void sendVttAction('confirm')}>{language === 'ru' ? 'Подтвердить ход' : 'Confirm move'}</button>
        <button type="button" className="secondary" disabled={!vttReady || vttCommandBusy || vttAsPlayer || vttView?.proposal == null}
          onClick={() => void sendVttAction('cancel')}>{language === 'ru' ? 'Отменить ход' : 'Cancel move'}</button>
      </div>
      {vttReady && vttView && <div className="control-block controls">
        <button type="button" className="secondary" disabled={vttCommandBusy}
          onClick={() => void sendVttAction('rotate-player-link', {expectedPlayerPath: vttView.playerPath})}>
          {language === 'ru' ? 'Обновить ссылку' : 'Renew link'}
        </button>
        {vttView.playerPath && <button type="button" className="secondary" disabled={vttCommandBusy}
          onClick={() => void sendVttAction('close-player-access', {expectedPlayerPath: vttView.playerPath})}>
          {language === 'ru' ? 'Закрыть доступ' : 'Close access'}
        </button>}
      </div>}
    </section>
  );
  return (
    <EngravingLoading.Provider value={engravingLoading}>
    {playerArchive && <dialog ref={playerArchiveDialog} className="vtt-player-archive" aria-labelledby="editor-player-archive-title"
      onClose={() => setPlayerArchive(undefined)}>
      <header><strong id="editor-player-archive-title">{language === 'ru' ? 'Сохранённая карта игрока' : 'Saved player map'}</strong>
        <form method="dialog"><button className="secondary" type="submit">{language === 'ru' ? 'Закрыть' : 'Close'}</button></form>
      </header>
      <svg data-player-archive-map role="img" aria-label={language === 'ru' ? 'Сохранённая часть карты' : 'Saved part of the map'}
        viewBox={playerArchiveFrame(playerArchive.map, vttGeometry.toPixel, vttGeometry.HEX_SIZE + 12).join(' ')}>
        <VttPlayerArtwork view={playerArchive.map} transform={playerArchive.map.rotated ? 'rotate(90)' : ''}/>
      </svg>
      <ul data-player-archive-fields>{playerArchive.map.pois.filter(point => point.fields).map((point, index) =>
        <li key={index}>{[point.fields?.name ?? point.label, point.fields?.description].filter(Boolean).join(' · ')}</li>
      )}</ul>
      <ul data-player-archive-notes>{playerArchive.notes.map((note, index) => <li key={index}>{note.text}</li>)}</ul>
    </dialog>}

    <div className="app" onClickCapture={e=>{if(fineGate(e))poiClickGate(e);}} onChangeCapture={e=>{if(fineGate(e))poiSelectGate(e);}} onPointerDownCapture={finishBeforePointer} onKeyDownCapture={e=>{
      if(smallLakeDraft&&e.key==='Escape'){e.preventDefault();e.stopPropagation();setSmallLakeDraft(null);setEditError(null);return;}
      if(fineDraftRef.current&&e.key==='Escape'&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();cancelFineDraft();return;}
      if(fineExit&&e.key==='Tab'){const buttons=[...e.currentTarget.querySelectorAll<HTMLButtonElement>('[data-fine-exit] button')],first=buttons[0],last=buttons[buttons.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}return;}
      if(e.key!=='Tab'&&guardMaterialRead(e))return;
      if(knaveExitRequest&&e.key==='Tab'){const buttons=[...(e.currentTarget.querySelector('[data-knave-exit-dialog]')?.querySelectorAll<HTMLButtonElement>('button')??[])],first=buttons[0],last=buttons[buttons.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}return;}
      if(knaveDraftRef.current&&e.key==='Escape'&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();if(knaveExitRequest)stayInKnaveEditor();else resetKnaveDraft();return;}
      if(poiExitRequest&&e.key==='Tab'){const buttons=[...(e.currentTarget.querySelector('[data-poi-exit-dialog]')?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')??[])];const first=buttons[0],last=buttons[buttons.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}return;}
      if(poiDraftRef.current&&e.key==='Escape'&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();if(poiExitRequest)setPoiExitRequest(null);else resetPoiDraft();return;}
      if(regionDraftRef.current&&!e.nativeEvent.isComposing){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();resetRegionDraft();return;}if(e.key==='Enter'&&(e.target as Element).closest('.map-viewport,[data-region-preview]')&&!(e.target as Element).closest('select,button,input,textarea,summary,[role="button"]')){e.preventDefault();e.stopPropagation();if(finishRegionDraft())setEditMode(false);return;}}
      if(waterDraftRef.current&&!e.nativeEvent.isComposing){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();resetWaterDraft();return;}if(e.key==='Enter'&&!(e.target as Element).matches('select,button,input,textarea')){e.preventDefault();e.stopPropagation();finishWaterDraft();return;}}
      if(riverCommandPreviewRef.current&&e.key==='Escape'&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();cancelRiverCommand();return;}
      if(riverDraftRef.current&&!e.nativeEvent.isComposing){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();resetRiverDraft();return;}if(e.key==='Enter'&&!(e.target as Element).matches('select,button,input,textarea,[data-river-draft-vertex]')){e.preventDefault();e.stopPropagation();finishRiverDraft();return;}}
      if(e.key==='Escape'&&obstacleDraftRef.current){e.preventDefault();e.stopPropagation();cancelObstacleChoice();return;}
      if(!roadDraftRef.current||e.nativeEvent.isComposing)return;
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();resetRoadDraft();}
      else if(e.key==='Enter'&&!(e.target as Element).matches('select,button,input,textarea')){e.preventDefault();e.stopPropagation();finishRoadDraft();}
    }}>
      {fineExit&&<div className="poi-exit-backdrop" data-fine-exit><section role="alertdialog" aria-modal="true" aria-labelledby="fine-exit-title"><h2 id="fine-exit-title">{language==='ru'?'Есть несохранённые правки':'Unsaved changes'}</h2><button type="button" onClick={()=>resolveFineExit('finish')}>{language==='ru'?'Сохранить':'Save'}</button><button type="button" onClick={()=>resolveFineExit('discard')}>{language==='ru'?'Отбросить':'Discard'}</button><button type="button" autoFocus onClick={()=>resolveFineExit('stay')}>{language==='ru'?'Остаться':'Stay'}</button></section></div>}
      {knaveExitRequest&&<div className="poi-exit-backdrop" data-knave-exit-dialog><section role="alertdialog" aria-modal="true" aria-labelledby="knave-exit-title"><h2 id="knave-exit-title">{language==='ru'?'Есть несохранённые свойства':'Unsaved properties'}</h2><p>{language==='ru'?'Сохранить, отбросить или остаться здесь?':'Save, discard, or stay here?'}</p>{knaveError&&<p role="alert">{knaveError}</p>}<button type="button" onClick={()=>resolveKnaveExit('finish')}>{language==='ru'?'Сохранить':'Save'}</button><button type="button" onClick={()=>resolveKnaveExit('discard')}>{language==='ru'?'Отбросить':'Discard'}</button><button type="button" autoFocus onClick={()=>resolveKnaveExit('stay')}>{language==='ru'?'Остаться':'Stay'}</button></section></div>}
      {poiExitRequest&&<div className="poi-exit-backdrop" data-poi-exit-dialog><section role="alertdialog" aria-modal="true" aria-labelledby="poi-exit-title"><h2 id="poi-exit-title">{language==='ru'?'Есть незавершённый перенос':'Point move in progress'}</h2><p>{language==='ru'?'Завершить перенос, отбросить его или остаться здесь?':'Finish the move, discard it,or stay here?'}</p><button type="button" disabled={!poiPreview?.plan} onClick={()=>resolvePoiExit('finish')}>{language==='ru'?'Завершить перенос':'Finish move'}</button><button type="button" onClick={()=>resolvePoiExit('discard')}>{language==='ru'?'Отбросить':'Discard'}</button><button type="button" autoFocus onClick={()=>resolvePoiExit('stay')}>{language==='ru'?'Остаться':'Stay'}</button></section></div>}
      <section className="content">
        <div className={`map-card${isSidePanelCollapsed ? ' is-panel-collapsed' : ''}`} style={mapCardStyle}>
          <button
            type="button"
            className="side-panel-toggle"
            onClick={() => {if(poiDraftRef.current||regionDraftRef.current||finishPathDrafts())setIsSidePanelCollapsed((value) => !value);}}
            aria-expanded={!isSidePanelCollapsed}
            aria-controls="side-panel-controls side-panel-info"
            aria-label={sidePanelToggleLabel}
            title={sidePanelToggleLabel}
          >
            <span className="side-panel-toggle__desktop" aria-hidden="true">{isSidePanelCollapsed ? '›' : '‹'}</span>
            <span className="side-panel-toggle__mobile" aria-hidden="true">{isSidePanelCollapsed ? '⌃' : '⌄'}</span>
            <span className="visually-hidden">{sidePanelToggleLabel}</span>
          </button>
          <div className={`header-links${isHeaderLinksCollapsed ? ' is-collapsed' : ''}`} aria-label="Social links">
            <button
              type="button"
              className="header-links-toggle"
              onClick={toggleHeaderLinks}
              aria-expanded={!isHeaderLinksCollapsed}
              aria-controls="header-links-actions"
              aria-label={headerLinksToggleLabel}
              title={headerLinksToggleLabel}
            >
              <span className="header-links-toggle__desktop" aria-hidden="true">{isHeaderLinksCollapsed ? '‹' : '›'}</span>
              <span className="header-links-toggle__mobile" aria-hidden="true">{isHeaderLinksCollapsed ? '⌄' : '⌃'}</span>
              <span className="visually-hidden">{headerLinksToggleLabel}</span>
            </button>
            <div id="header-links-actions" className="header-links__actions">
              <button
                type="button"
                className="language-toggle"
                onClick={() => {
                  if (!finishPathDrafts() || !finishInlineName()) return;
                  finishNotesGroup(); clearNotesDraft(); closeEditors();
                  trackGoal('lang_switch');
                  setTagAnnouncement('');
                  setLanguage((value) => (value === 'ru' ? 'en' : 'ru'));
                }}
                aria-label={t.switchLanguage}
                title={t.switchLanguage}
              >
                {language === 'ru' ? 'RU' : 'EN'}
              </button>
              <a
                className="social-link social-link--telegram"
                href={TELEGRAM_URL}
                target="_blank"
                rel="noreferrer"
                aria-label={t.telegramLabel}
                title={t.telegramLabel}
              >
                <svg className="social-link__icon" viewBox="0 0 24 24" role="img" aria-hidden="true" focusable="false">
                  <path d="M21.7 4.1c.3-1-.6-1.8-1.5-1.4L2.7 9.5c-1 .4-.9 1.8.1 2.1l4.5 1.4 1.7 5.5c.3.9 1.4 1.1 2 .4l2.5-2.6 4.8 3.5c.8.6 1.9.1 2.1-.9l3.3-14.8ZM8.2 12.2l8.8-5.4c.4-.2.8.3.4.6l-7.3 6.7-.3 3.1-1.6-5Z" />
                </svg>
              </a>
              <a
                className="social-link social-link--youtube"
                href={YOUTUBE_URL}
                target="_blank"
                rel="noreferrer"
                aria-label={t.youtubeLabel}
                title={t.youtubeLabel}
              >
                <svg className="social-link__icon" viewBox="0 0 24 24" role="img" aria-hidden="true" focusable="false">
                  <path d="M21.6 7.2a2.7 2.7 0 0 0-1.9-1.9C18 4.8 12 4.8 12 4.8s-6 0-7.7.5a2.7 2.7 0 0 0-1.9 1.9A28 28 0 0 0 2 12a28 28 0 0 0 .4 4.8 2.7 2.7 0 0 0 1.9 1.9c1.7.5 7.7.5 7.7.5s6 0 7.7-.5a2.7 2.7 0 0 0 1.9-1.9A28 28 0 0 0 22 12a28 28 0 0 0-.4-4.8Z" />
                  <path className="social-link__cutout" d="m10 15.4 5.2-3.4L10 8.6v6.8Z" />
                </svg>
              </a>
            </div>
          </div>
          <div className="side-panel">
          <div id="side-panel-controls" ref={mapToolbarRef} className="map-toolbar" aria-label={t.controlsLabel}>
            {vttControls}
            <div style={{display: vttPlay ? 'none' : 'contents'}}>
            {regions.length === 0 ? (
              <div className="info-block info-block--prompt map-toolbar__prompt" role="status">{t.startPrompt}</div>
            ) : regions.length <= 2 && candidateHexes.length > 0 ? (
              <div className="info-block info-block--prompt map-toolbar__prompt" role="status">{waterDraft?(language==='ru'?'Выберите созданные клетки для изменения воды.':'Choose created cells to change water.'):t.candidatePrompt}</div>
            ) : null}
            <div className="control-block mode-selector"><label>{language === 'ru' ? 'Режим' : 'Mode'}
              <select aria-label={language === 'ru' ? 'Режим' : 'Mode'} value={generationMode} disabled={!!regionDraft || !!waterDraft || !!roadFeatureResolution || !!riverCommandPreview || !!riverDraft || !!roadDraft || isImporting || !!pendingRegen || !!kingdomJob} onChange={e=>{ changeGenerationMode(e.target.value as GenerationMode); }}>
                <option value="classic">{language === 'ru' ? 'Классический режим' : 'Classic mode'}</option>
                <option value="mythic">Mythic Bastionland</option>
              </select></label></div>
            {generationMode==='classic'&&<div className="knave-profile-row"><label><input type="checkbox" aria-label="Knave 2e" checked={knaveEnabled} disabled={mutationBlocked(false)} onChange={e=>chooseKnaveProfile(e.target.checked)}/>Knave 2e</label><label><input type="checkbox" aria-label="Crows (Cornath)" checked={crowsEnabled} disabled={mutationBlocked(false)} onChange={e=>chooseCrowsProfile(e.target.checked)}/>Crows (Cornath)</label></div>}
            {!kingdomJob && !detailedRenderReady ? <p role="status" className="kingdom-progress">{language === 'ru' ? 'Отрисовка карты…' : 'Drawing map…'}</p> : null}
            {kingdomJob ? <p role="status" className="kingdom-progress">{language === 'ru' ? 'Создание королевства…' : 'Building kingdom…'} {kingdomHexes(kingdomJob.origin).filter(h=>metadataMap.has(hexKey(h))).length}/144</p> : null}
            {generationMode === 'classic' ? <div className="control-block gen-params" aria-label={t.genParamsLabel}>
              <label>
                {t.size}
                <select value={genSizeCategory} onChange={(e) => setGenSizeCategory(e.target.value as typeof genSizeCategory)}>
                  <option value="auto">{t.auto}</option>
                  <option value="locality">{SIZE_LABELS[language].locality}</option>
                  <option value="small_region">{SIZE_LABELS[language].small_region}</option>
                  <option value="region">{SIZE_LABELS[language].region}</option>
                  <option value="large_region">{SIZE_LABELS[language].large_region}</option>
                  <option value="land">{SIZE_LABELS[language].land}</option>
                  <option value="vast_land">{SIZE_LABELS[language].vast_land}</option>
                </select>
              </label>
              <label>
                {t.type}
                <select value={genLandType} onChange={(e) => setGenLandType(e.target.value as typeof genLandType)}>
                  <option value="auto">{t.auto}</option>
                  <option value="settled">{t.settled}</option>
                  <option value="wild">{t.wild}</option>
                </select>
              </label>
              <label className="gen-biome-field">
                {t.biome}
                <select value={genBiome} onChange={(e) => setGenBiome(e.target.value as typeof genBiome)}>
                  <option value="auto">{t.auto}</option>
                  {(Object.values(BIOMES)).map((biome) => (
                    <option key={biome.id} value={biome.id}>{getBiomeLabel(biome.id, language)}</option>
                  ))}
                </select>
              </label>
              <label className="gen-coast-field">
                {t.coast}
                <select value={genCoastal} onChange={(e) => setGenCoastal(e.target.value as typeof genCoastal)}>
                  <option value="auto">{t.auto}</option>
                  <option value="coast">{t.coastOption}</option>
                  <option value="mainland">{t.mainland}</option>
                </select>
              </label>
            </div>
            : null}
            {hasResettableMap ? (
              <div className="control-block controls controls--region-management">
                <button type="button" disabled={!!regionDraft || !!waterDraft || !!roadFeatureResolution || !!riverCommandPreview || !!riverDraft || !!roadDraft || isImporting || !!pendingRegen || !!kingdomJob} onClick={resetMap} className="secondary">{t.reset}</button>
                {hasRegions && <>
                  <button type="button" disabled={!!regionDraft || !!waterDraft || !!roadFeatureResolution || !!riverCommandPreview || !!riverDraft || !!roadDraft || isImporting || !!pendingRegen || !!kingdomJob || !history.length} onClick={regenerateLastRegion} className="secondary">
                    {t.regenerateRegion}
                  </button>
                  <button type="button" disabled={!!regionDraft || !!waterDraft || !!roadFeatureResolution || !!riverCommandPreview || !!riverDraft || !!roadDraft || isImporting || !!pendingRegen || !!kingdomJob || !history.length} onClick={deleteLastRegion} className="secondary">
                    {t.deleteLastRegion}
                  </button>
                </>}
              </div>
            ) : null}
            <div className="control-block controls controls--display">
              <button
                type="button"
                className="rotate-map-button" data-poi-navigation
                disabled={isImporting} onClick={() => { if (!importInFlight.current) setIsMapRotated(value => !value); }}
                aria-label={isMapRotated ? t.unrotateMap : t.rotateMap}
                title={isMapRotated ? t.unrotateMap : t.rotateMapTitle}
              >
                <svg className="rotate-map-button__icon" viewBox="0 0 64 48" aria-hidden="true" focusable="false">
                  <polygon
                    points={isMapRotated ? '32,4 56,16 56,32 32,44 8,32 8,16' : '20,4 44,4 56,24 44,44 20,44 8,24'}
                    className="rotate-map-button__hex"
                  />
                  <text x="32" y="25" className="rotate-map-button__sign">{isMapRotated ? '↺' : '↻'}</text>
                </svg>
              </button>

              {automaticFinePreparing&&<p role="status" data-fine-scene-preparing>{language==='ru'?'Подготовка одномильной карты…':'Preparing one-mile map…'} <button type="button" onClick={cancelAutomaticFinePreparation}>{language==='ru'?'Отмена':'Cancel'}</button></p>}
              {automaticFineError&&<p className="direct-error" role="alert" data-fine-scene-error>{automaticFineError}</p>}
              <button
                type="button"
                className={`hex-coordinate-toggle${showHexCoordinates ? ' is-active' : ''}`}
                onClick={() => setShowHexCoordinates((value) => !value)}
                aria-pressed={showHexCoordinates}
                aria-label={t.showHexCoordinates}
                title={t.showHexCoordinatesTitle}
              >
                <span aria-hidden="true">#</span>
                <span>{t.hexCoordinatesMode}</span>
              </button>
              <label className="fine-step">
                <select
                  data-fine-step
                  aria-labelledby="fine-step-label"
                  value={automaticFinePreparing?1:fineDisplay?.viewStep??(busyFineView?1:6)}
                  disabled={isImporting||!!pendingRegen||!!kingdomJob||!regions.length}
                  onChange={e=>switchFineStep(Number(e.target.value) as 1|6)}
                >
                  <option value={1}>{language==='ru'?'1 миля':'1 mile'}</option>
                  <option value={6}>{language==='ru'?'5–6 миль':'5–6 miles'}</option>
                </select>
                <span id="fine-step-label">{language==='ru'?'Размер гекса':'Hex size'}</span>
              </label>
            </div>
            {visibleEngravingFailures.length > 0 && <div className="control-block" data-engraving-failure>
              <span role="alert" className="direct-error">
                {language === 'ru' ? 'Не загрузились гравюры' : 'Engravings failed to load'}{' · '}
                {visibleEngravingFailures.map(id => id === 'lake' ? t.lake : id === 'sea' ? t.sea : getBiomeLabel(id, language)).join(', ')}
              </span>
              <button type="button" className="secondary" onClick={retryEngravings}>
                {language === 'ru' ? 'Повторить загрузку гравюр' : 'Retry loading engravings'}
              </button>
            </div>}
            <div className="control-block controls controls--history">
              <button type="button" className="secondary" disabled={!!regionDraft || !!waterDraft || !!roadFeatureResolution || !!riverCommandPreview || !!riverDraft || !!roadDraft || isImporting || !!pendingRegen || !!kingdomJob || !undoHistory.length} onClick={undoMap}>{language==='ru'?'Отменить':'Undo'}</button>
              <button type="button" className="secondary" disabled={!!regionDraft || !!waterDraft || !!roadFeatureResolution || !!riverCommandPreview || !!riverDraft || !!roadDraft || isImporting || !!pendingRegen || !!kingdomJob || !redoHistory.length} onClick={redoMap}>{language==='ru'?'Повторить':'Redo'}</button>
            </div>
            <div className="control-block controls controls--transfer">
              <details className="export-menu">
                  <summary className="secondary">{t.export}</summary>
                  <div className="export-menu__items">
                    <button type="button" data-poi-export disabled={!renderDetails||automaticFinePreparing} onClick={() => void handleExportPng()} className="secondary">PNG</button>
                    <button type="button" data-poi-export onClick={handleExportJson} className="secondary">JSON</button>
                    {vttAvailable && vttCachedRoom.current && <>
                      <button type="button" className="secondary" disabled={documentBusy() || isImporting}
                        onClick={() => void handleExportVttGame()}>{language === 'ru' ? 'JSON игры мастера' : 'Master game JSON'}</button>
                      <small>{language === 'ru' ? 'Приватный файл. Не передавайте игрокам.' : 'Private file. Do not share with players.'}</small>
                    </>}
                    {vttExportFailed && <small role="alert">{language === 'ru'
                      ? 'Не удалось сохранить игру. Откройте связанную карту и проверьте подключение.'
                      : 'Unable to save the game. Open its map and check your connection.'}</small>}
                    <small>{language==='ru'?`JSON v${physicalGrid?.geometryRefinement?16:physicalGrid?15:10}: старые версии приложения не откроют этот файл.`:`JSON v${physicalGrid?.geometryRefinement?16:physicalGrid?15:10}: older app versions cannot open this file.`}</small>
                  </div>
                </details>
              <button type="button" disabled={!!regionDraft || !!waterDraft || !!roadFeatureResolution || !!riverCommandPreview || !!riverDraft || !!roadDraft || isImporting || !!pendingRegen || !!kingdomJob} onClick={handleImportJsonClick} className="secondary">{t.importJson}</button>
              {(waterDraft||regionDraft||poiDraft)&&<span className="water-export-notice">{poiDraft?(language==='ru'?'Черновик переноса не входит в JSON и PNG.':'The point-move draft is excluded from JSON and PNG.'):regionDraft?(language==='ru'?'Черновик региона не входит в JSON и PNG.':'The region draft is excluded from JSON and PNG.'):(language==='ru'?'Черновик воды не входит в JSON и PNG.':'The water draft is excluded from JSON and PNG.')}</span>}
              <input ref={jsonImportInputRef} className="visually-hidden" type="file" accept="application/json,.json" onChange={(event) => void handleImportJson(event)} />
            </div>
            <div className="control-block world-seed-control">
              <label className="world-seed-control__row">
                <span>{language === 'ru' ? 'Seed мира' : 'World seed'}</span>
                <input aria-label={language === 'ru' ? 'Seed мира' : 'World seed'} inputMode="numeric" value={seedInput}
                  aria-invalid={seedError || undefined} aria-describedby={seedError ? 'world-seed-error' : undefined}
                  readOnly={!!regions.length || !!hexTerrainByKey.size || !!kingdoms.length}
                  disabled={mutationBlocked(false)} onChange={e=>{if(!mutationBlocked(false)){setSeedInput(e.target.value);setSeedError(false);}}} onBlur={applyWorldSeed} />
              </label>
              {seedError ? <p id="world-seed-error" className="world-seed-control__error" role="alert">{language === 'ru' ? 'Seed: целое число от 0 до 4294967295.' : 'Seed: integer from 0 to 4294967295.'}</p> : null}
              {legacyNotice ? <p className="world-seed-control__notice" role="status">{language === 'ru' ? 'Старая карта: seed задан для дальнейшего продолжения' : 'Legacy map: seed assigned for future continuation'}</p> : null}
            </div>
            {generationError && (
              <div className="coast-notice" role="alert">
                <span>{generationError.notesLossHexKeys?.length
                  ? (language === 'ru'
                    ? `Генерация не применена: исчезли бы гексы с заметками (${generationError.notesLossHexKeys.length}): ${generationError.notesLossHexKeys.join('; ')}. Сначала перенесите или очистите заметки. Прежняя карта сохранена.`
                    : `Generation was not applied: hexes with notes would disappear (${generationError.notesLossHexKeys.length}): ${generationError.notesLossHexKeys.join('; ')}. Move or clear the notes first. Your previous map is intact.`)
                  : generationError.kind === 'constraint-rejection'
                  ? (language === 'ru' ? 'Не удалось разместить корректные истоки и устья рек. Прежняя карта сохранена. Попробуйте другой размер или соседний гекс.' : 'Could not place valid river sources and mouths. Your previous map is intact. Try another size or neighboring hex.')
                  : language === 'ru'
                  ? 'Не удалось создать регион из-за ошибки. Прежняя карта сохранена. Можно повторить попытку.'
                  : 'An error prevented region generation. Your previous map is intact. You can try again.'}</span>
                <button type="button" onClick={() => setGenerationError(null)} aria-label={t.closeNotice}>×</button>
              </div>
            )}
            {coastNotice && (
              <div className="coast-notice" role="status">
                <span>{translateCoastNotice(coastNotice, language)}</span>
                <button type="button" onClick={() => setCoastNotice(null)} aria-label={t.closeNotice}>×</button>
              </div>
            )}
          </div>
          </div>

          <aside id="side-panel-info" className="roll-card" hidden={vttPlay} style={vttPlay ? {display: 'none'} : undefined}>
            <div className="info-body">
              {regions.length > 0 || hexTerrainByKey.size > 0 ? <>
              {fineActive&&editError&&!fineDraft&&<p role="alert" className="direct-error">{editError}</p>}
              {fineActive&&fineDisplay?.geometryRefinement&&fineSummary?.pois.some(p=>fineDisplay.geometryRefinement!.pois.pois.some(fp=>fp.poiId===p.poiId))&&<p data-refined-position>{language==='ru'?'Уточнённое положение в пределах исходного гекса 6 миль.':'Detailed position within the original six-mile hex.'}</p>}
              {fineActive?(busyFineView?.panel??finePanel):<section ref={infoFocusRef} tabIndex={-1} className={`info-block info-block--hex${editMode ? ' is-editing' : ''}`} aria-label={t.selectedHexInfo}>
                {infoEditControl}
                <MapWorldInfo world={world} language={language} editing={editMode} onEditField={editWorldField} />
                {selectedKingdom ? <p>{language === 'ru' ? 'Королевство' : 'Kingdom'}: {renderName(`kingdom:${selectedKingdom.id}`)}</p> : null}
                {selectedRegion ? <>
                  <p><strong>{SIZE_LABELS[language][selectedRegion.sizeCategory]}</strong>{selectedRegion.splitNumber && <span data-region-number={regionNumber(selectedRegion)}> №{regionNumber(selectedRegion)}</span>} {renderToponym(`region:${selectedRegion.id}`)}</p>
                  <div className="direct-line">{editMode && editingRegionBiomeId === selectedRegion.id ? <select autoFocus aria-label={language === 'ru' ? 'Местность региона' : 'Region terrain'}
                    value={selectedRegion.biomeId} onChange={e => setSelectedRegionBiome(e.target.value as BiomeId)} onBlur={() => setEditingRegionBiomeId(null)}>
                    {Object.values(BIOMES).filter(b => b.heightLevel === selectedRegion.heightLevel).map(b => {
                      const reason = b.id === selectedRegion.biomeId ? null : regionBiomeReason(selectedRegion, b.id);
                      return <option key={b.id} value={b.id} disabled={!!reason}>{getBiomeLabel(b.id, language)}{reason ? ` — ${reason}` : ''}</option>;
                    })}</select> : editableValue(language === 'ru' ? 'Местность региона' : 'Region terrain',
                      `${BIOMES[selectedRegion.biomeId].primaryEmoji}${BIOMES[selectedRegion.biomeId].secondaryEmojis.join('')} ${getBiomeLabel(selectedRegion.biomeId, language)}`,
                      () => setEditingRegionBiomeId(selectedRegion.id))}{renderTags({kind:'region',id:selectedRegion.id},'region')}</div>
                  {!poiDraft&&regionPanel}
                </> : isSelectedLake ? <p><strong>💧 {t.lake}</strong> {renderToponym(`lake:${selectedTerrain?.lakeId}`)}{selectedTerrain?.lakeId?renderTags({kind:'lake',id:selectedTerrain.lakeId},'lake'):null}</p>
                  : isSelectedSea ? <><p><strong>{SEA_EMOJI} {t.sea}</strong></p><div className="direct-line">{renderWaterPoi()}</div></>
                  : <p><strong>{isSelectedCandidate ? t.candidateForRegion : t.noHexSelected}</strong></p>}
                {selectedHex ? <p><strong>{t.selectedHex}:</strong> {selectedHex.q}/{selectedHex.r}</p> : null}
                {crowsMiasma !== undefined && <p data-crows-miasma={crowsMiasma ? 'present' : 'clear'}>
                  {language === 'ru' ? (crowsMiasma ? 'Миазма' : 'Нет Миазмы') : (crowsMiasma ? 'Miasma' : 'No miasma')}
                </p>}
                {!poiDraft&&waterPanel}{poiPanel}{knavePanel}
                {!isSelectedCandidate && selectedRegion ? (
                  <>
                    {!isSelectedLake&&!isSelectedSea&&selectedEffectiveBiomeId ? <div className="direct-line">
                      {language === 'ru' ? 'Местность: ' : 'Terrain: '}
                      {isEditingSelectedHexBiome && editMode ? <select autoFocus aria-label={t.editHexBiome}
                        value={selectedHexBiomeOverride ?? ''} onChange={e => e.target.value ? setSelectedHexBiomeOverride(e.target.value as BiomeId) : resetSelectedHexBiomeOverride()}
                        onBlur={() => setEditingHexBiomeKey(null)}>
                        <option value="">{language === 'ru' ? 'Как в регионе' : 'Inherit region'}</option>
                        {Object.values(BIOMES).map(b => <option key={b.id} value={b.id}>{getBiomeLabel(b.id, language)}</option>)}
                      </select> : editableValue(t.editHexBiome, selectedHexBiomeOverride
                        ? `${getBiomeLabel(selectedHexBiomeOverride, language)}${selectedHexBiomeOverride === selectedRegion.biomeId ? (language === 'ru' ? ' · локально' : ' · local') : ''}`
                        : (language === 'ru' ? 'как в регионе' : 'inherit region'), () => setEditingHexBiomeKey(selectedHexKey))}
                    </div> : null}
                    {crowsActive && selectedEffectiveBiomeId && !selectedSurfaceIsWater && <div data-crows-environment>
                      <p><strong>{language === 'ru' ? 'Среда' : 'Environment'}</strong>: {visibleEnvironment.length
                        ? visibleEnvironment.map(trait=>CROWS_ENVIRONMENTS[trait][language]).join(' · ') : '—'}</p>
                      {editMode && <fieldset className="crows-environment-options">
                        <legend>{language === 'ru' ? 'Ручные признаки среды' : 'Manual environment traits'}</legend>
                        {CROWS_ENVIRONMENT_ORDER.map(trait=><label key={trait}>
                          <input type="checkbox" checked={visibleEnvironment.includes(trait)}
                            disabled={mutationBlocked(false) || automaticEnvironment.includes(trait) && !manualEnvironment.includes(trait)}
                            onChange={event=>setCrowsEnvironment(trait,event.currentTarget.checked)} />
                          {CROWS_ENVIRONMENTS[trait][language]}{automaticEnvironment.includes(trait) ? (language === 'ru' ? ' (авто)' : ' (auto)') : ''}
                        </label>)}
                      </fieldset>}
                    </div>}
                    <p>{selectedRegion.biomeLandType === 'settled' ? t.settledRegion : t.wildArea}</p>
                    {selectedHasCentralPoi && !editableCapital ? <div className="direct-line">⭐ {isEditingSelectedCentralPoi && editMode ? <select autoFocus aria-label={t.choosePoi}
                      value={selectedRegion.centralPoiKind ?? ''} onChange={e => e.target.value ? setSelectedCentralPoiKind(e.target.value as CentralPoiKind) : deleteSelectedPoi()} onBlur={() => setEditingCentralPoiRegionId(null)}>
                      {Object.entries(CENTRAL_POI_DETAILS).filter(([kind]) => editableCentralKinds.includes(kind as MythicPoi)).map(([kind,details]) => <option key={kind} value={kind}>{details.emoji} {details.label[language]}</option>)}
                    </select> : editableValue(t.editPoi, `${selectedCrowsPoi ? POI_DETAILS[selectedCrowsPoi.icon].emoji : getCentralPoiEmoji(selectedRegion)} ${selectedCrowsPoi?.label ?? getCentralPoiLabel(selectedRegion, language)}`, () => setEditingCentralPoiRegionId(selectedRegion.id))}
                      {' '}{renderToponym(`settlement:${selectedRegion.id}:${hexKey(selectedRegion.centerHex)}`)}{renderTags({kind:'poi',regionId:selectedRegion.id,hexKey:hexKey(selectedRegion.centerHex)},selectedRegion.centralPoiKind??'')}</div> : null}
                    {(canEditSelectedPoi || selectedLandPoi) && selectedHex && (!selectedHasCentralPoi || editableCapital) ? <div className="direct-line">
                      {!canEditSelectedPoi && selectedLandPoi ? <span>{selectedPoiKind?POI_DETAILS[selectedPoiKind].emoji+' ':''}{getPoiLabelForHex(selectedRegion,selectedHex,language)}</span>
                      : isEditingSelectedPoi && editMode ? <select autoFocus aria-label={t.choosePoi} value={selectedPoiKind ?? ''}
                        onChange={e => e.target.value ? setSelectedPoiKind(e.target.value as PoiKind) : deleteSelectedPoi()} onBlur={() => setEditingPoiHexKey(null)}>
                        <option value="">{language === 'ru' ? 'Нет точки' : 'No point'}</option>
                        {editablePoiKinds.map(kind => <option key={kind} value={kind}>{POI_DETAILS[kind].emoji} {POI_DETAILS[kind].label[language]}</option>)}
                      </select> : selectedLandPoi || editMode ? editableValue(t.editPoi, selectedPoiKind
                        ? `${POI_DETAILS[selectedCrowsPoi?.icon ?? selectedPoiKind].emoji} ${selectedCrowsPoi?.label ?? POI_DETAILS[selectedPoiKind].label[language]}` : selectedLandPoi?t.poi:t.addPoi,
                        () => setEditingPoiHexKey(selectedHexKey)) : null}
                      {' '}{selectedLandPoi ? renderToponym(`settlement:${selectedRegion.id}:${selectedHexKey}`) : null}{selectedPoiKind?renderTags({kind:'poi',regionId:selectedRegion.id,hexKey:selectedHexKey!},selectedPoiKind):null}
                    </div> : null}
                    {selectedHasCentralPoi && selectedHasSecondaryPoi && selectedHex ? <div className="direct-line">
                      {selectedPoiKind ? POI_DETAILS[selectedPoiKind].emoji + ' ' : ''}{getPoiLabelForHex(selectedRegion, selectedHex, language)}
                    </div> : null}
                    {selectedCrowsBuilding && <p data-crows-building={selectedCrowsBuilding.type}>
                      {language === 'ru' ? 'Уровень' : 'Level'}: {selectedCrowsBuilding.level}
                    </p>}
                    {crowsVillageOwner && <CrowsVillageInfo village={selectedCrowsVillage} language={language} editing={editMode}
                      disabled={mutationBlocked(false)} onHomeChange={setCrowsHome} onChange={editCrowsVillage} />}
                    {selectedWaterPoiKind || (selectedSurfaceIsWater && !selectedLandPoi) ? <div className="direct-line">{renderWaterPoi()}</div> : null}
                    {selectedHexRoadIds.map((roadId) => <p key={`selected-road-${roadId}`}>▬ {t.road} {roadId} {renderName(`road:${roadId}`,'selected-road')}</p>)}
                    {selectedHexTrailIds.map((trailId) => <p key={`selected-trail-${trailId}`}>⋯ {t.trail} {trailId} {selectedHexRoadIds.includes(trailId)?null:renderName(`road:${trailId}`,'selected-road')}</p>)}
                    {editMode || selectedObstacles.length > 0 || nearbyRivers.length > 0 || selectedHexCrossings.length > 0 || nearbyLakeIds.length > 0 || hasNearbySea ? (
                      <div>
                        <strong tabIndex={-1} data-obstacle-list>{t.nearby}</strong>
                        {nearbyRivers.map((river) => {
                          const hasRapids = river.vertexPath.some((vertex, index) => index > 0
                            && selectedHexEdgeKeys.has(edgeKey(river.vertexPath[index - 1], vertex))
                            && rapidRiverEdgeKeys.has(edgeKey(river.vertexPath[index - 1], vertex)));
                          const hasWaterfall = river.vertexPath.some((vertex) => (
                            selectedHexVertexKeys.has(vertex.key) && waterfallRiverVertexKeys.has(vertex.key)
                          ));
                          const riverFeatures = [hasWaterfall ? waterfallLabel : null, hasRapids ? t.rapids : null].filter((feature): feature is string => feature !== null);
                          return <div className="nearby-river-row" key={`nearby-river-${river.id}`}><p><span className="nearby-river-marker" aria-hidden="true">→</span>{hasRapids ? <span className="nearby-river-marker" aria-hidden="true">|||</span> : null}{hasWaterfall ? <img className="nearby-waterfall-marker" src="/waterfall-color.svg" alt="" aria-hidden="true" /> : null} {editMode?<button type="button" className="direct-value river-choice" data-river-choice={river.id} aria-label={`${language==='ru'?'Выбрать реку':'Select river'} ${nameTargets.find(target=>target.key===`river:${river.id}`)?.[language]??river.id}`} aria-pressed={riverFeatureTarget?.riverId===river.id&&riverFeatureTarget.hexKey===selectedHexKey} onClick={()=>chooseRiverFeatureTarget({riverId:river.id,hexKey:selectedHexKey!})}>{t.river}</button>:t.river} {renderToponym(`river:${river.id}`)}{riverFeatures.length > 0 ? ` (${riverFeatures.join(', ')})` : ''}{renderTags({kind:'river',id:river.id},'river')}</p>{stableNameObjects.filter(o=>(o.type==='rapid'&&o.riverId===river.id&&!!o.edgeKey&&selectedHexEdgeKeys.has(o.edgeKey))||(o.type==='waterfall'&&o.riverId===river.id&&!!o.vertexKey&&selectedHexVertexKeys.has(o.vertexKey))).map(o=><div key={o.key}>{nameTypeLabels[o.type]} {renderName(o.key,'nearby-feature')}</div>)}{riverFeaturePanel(river)}</div>;
                        })}
                        {selectedObstacles.map(o=><div key={o.id} className="obstacle-row" data-obstacle-id={o.id}>
                          {editMode?<button type="button" className="direct-value" aria-label={`${language==='ru'?'Выбрать препятствие':'Select barrier'} ${o.id}: ${hexKey(o.hex)} → ${hexKey(o.neighborHex)}`} aria-pressed={selectedObstacleId===o.id} onClick={()=>chooseObstacle(o.id)}>━ {language==='ru'?'Препятствие':'Barrier'} · {hexKey(o.hex)===selectedHexKey?hexKey(o.neighborHex):hexKey(o.hex)}</button>:<span>━ {language==='ru'?'Препятствие':'Barrier'} ({hexKey(o.hex)===selectedHexKey?hexKey(o.neighborHex):hexKey(o.hex)})</span>}
                          {renderName(`obstacle:${o.id}`)}
                          {editMode&&selectedObstacleId===o.id&&!obstacleDraft&&<><button type="button" className="secondary" onClick={()=>startObstacleChoice(o.id)}>{language==='ru'?'Перенести':'Move'}</button><button type="button" className="secondary" onClick={()=>editObstacleDocument({type:'remove',id:o.id})}>{language==='ru'?'Удалить':'Delete'}</button></>}
                        </div>)}
                        {selectedHexCrossings.map((crossing) => <p key={`selected-crossing-${crossing.key}`}>{crossing.kind === 'bridge' ? '🌉' : crossing.kind === 'ferry' ? '⛴️' : '🌊'} {t[crossing.kind]} {renderName(`crossing:${crossing.key}`)}</p>)}
                        {nearbyLakeIds.map((lakeId) => <p key={`nearby-lake-${lakeId}`}>💧 {t.lake} {renderToponym(`lake:${lakeId}`, 'nearby')}{renderTags({kind:'lake',id:lakeId},'lake')}</p>)}
                        {hasNearbySea ? <p>{t.sea}</p> : null}
                      </div>
                    ) : null}
                  </>
                ) : null}
                <span className="visually-hidden" aria-live="polite">{tagAnnouncement}</span>
                {editMode&&generationMode==='mythic'&&tagOwners(captureMap()).size>0?<button type="button" className="tag-add" onClick={fillMissingTags}>{language==='ru'?'Заполнить недостающие теги':'Fill missing tags'}</button>:null}
                {obstaclePanel}
                {riverAmbiguityPanel}{riverPreviewPanel}{roadResolutionPanel}{riverDraftPanel}
                {roadDraftPanel}
                {roadPanel}
                {editError && !poiDraft && !waterDraft && !regionDraft && <p className="direct-error" role="alert">{editError}</p>}
                {canEditNotes && selectedHexKey && (notesValue || editMode) ? <div className="gm-notes">
                  <strong id="gm-notes-label">{language === 'ru' ? 'Заметки мастера' : 'GM notes'}</strong>
                  {notesOpen && editMode ? <textarea ref={notesTextRef} id="gm-notes-text" aria-labelledby="gm-notes-label" rows={4} value={notesValue}
                    disabled={!!poiDraft || !!regionDraft || !!waterDraft || !!roadFeatureResolution || !!riverCommandPreview || !!riverDraft || !!roadDraft || isImporting || !!pendingRegen || !!kingdomJob}
                    onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape') { finishNotesGroup(); setNotesEditorKey(null); } }}
                    onCompositionStart={() => { notesComposingRef.current = true; if (notesTimerRef.current !== null) clearTimeout(notesTimerRef.current); }}
                    onCompositionEnd={event => { notesComposingRef.current = false; changeNotesText(selectedHexKey, event.currentTarget.value); notesTimerRef.current = setTimeout(finishNotesGroup, 500); }}
                    onBlur={() => { notesComposingRef.current = false; finishNotesGroup(); setNotesEditorKey(null); }}
                    onChange={event => changeNotesText(selectedHexKey, event.target.value)} />
                    : editMode ? <button type="button" className="direct-value gm-notes__text" onClick={() => openNotesEditor(selectedHexKey)}>
                      {notesValue || (language === 'ru' ? 'Добавить заметку' : 'Add note')}</button>
                      : <p className="gm-notes__text">{notesValue}</p>}
                  {notesError && <p role="alert">{language === 'ru' ? 'Не удалось изменить заметку' : 'The note could not be changed'}</p>}
                </div> : null}
              </section>}

              {typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('debug')==='1'&&<details
                className="info-block info-block--debug"
                aria-label={t.debugInfo}
                open={debugRivers}
                onToggle={(event) => setDebugRivers(event.currentTarget.open)}
              >
                <summary className="debug-summary">
                  {t.debug}: {debugRivers ? 'ON' : 'OFF'}
                </summary>
                <div className="debug-panel-body">
                  {regions.length > 0 && lastRegion ? (
                    <>
                      <p>{t.regions}: {regions.length}</p>
                      <p>{t.lastRegion}: {lastRegion.id}</p>
                      <p>{t.regionSize}: {getRegionSizeDisplay(lastRegion, language)}</p>
                      <p>{t.height}: {getRegionHeightLabel(lastRegion.heightLevel ?? getRegionHeightLevelFromBiomeId(lastRegion.biomeId), language)}</p>
                      <p>{t.targetSize}: {lastRegion.targetSize}</p>
                      <p>{t.finalSize}: {lastRegion.finalSize}</p>
                      <p>{t.poiCount}: {lastRegion.pointsOfInterest.length}</p>
                    </>
                  ) : null}
                  {regions.length > 0 ? (
                    <>
                      <hr />
                      <p><strong>{t.type}:</strong> {selectedType}</p>
                      {selectedRegion ? (
                        <>
                          <p><strong>{t.selectedRegionHeight}:</strong> {getRegionHeightLabel(selectedRegion.heightLevel ?? getRegionHeightLevelFromBiomeId(selectedRegion.biomeId), language)}</p>
                          <p><strong>{t.selectedRegionSize}:</strong> {getRegionSizeDisplay(selectedRegion, language)}</p>
                          {selectedRegion.riverSlope ? (
                            <div>
                              <p><strong>River slope before region:</strong> {selectedRegion.riverSlope.direction}, strength {selectedRegion.riverSlope.strength.toFixed(2)}, confidence {(selectedRegion.riverSlope.confidence * 100).toFixed(0)}%</p>
                              <p>riverSlope radius: {selectedRegion.riverSlope.radius}, edges: {selectedRegion.riverSlope.edgeCount}, total: {selectedRegion.riverSlope.totalContribution.toFixed(2)}, vector: {selectedRegion.riverSlope.vector.x.toFixed(2)}/{selectedRegion.riverSlope.vector.y.toFixed(2)}</p>
                              <p>riverSlope directions: E {selectedRegion.riverSlope.directionScores.E.toFixed(2)}; NE {selectedRegion.riverSlope.directionScores.NE.toFixed(2)}; NW {selectedRegion.riverSlope.directionScores.NW.toFixed(2)}; W {selectedRegion.riverSlope.directionScores.W.toFixed(2)}; SW {selectedRegion.riverSlope.directionScores.SW.toFixed(2)}; SE {selectedRegion.riverSlope.directionScores.SE.toFixed(2)}</p>
                            </div>
                          ) : null}
                        </>
                      ) : null}
                      <p><strong>centralHex:</strong> {selectedMeta?.isCenter ? t.yes : t.no}</p>
                      <p><strong>anchorHex:</strong> {selectedMeta?.isAnchor ? t.yes : t.no}</p>
                      <p><strong>{t.roadNumbers}:</strong> {selectedHexRoadIds.length > 0 ? selectedHexRoadIds.map((roadId) => `${roadId}`).join('; ') : '—'}</p>
                      <p><strong>{t.trailNumbers}:</strong> {selectedHexTrailIds.length > 0 ? selectedHexTrailIds.map((trailId) => `${trailId}`).join('; ') : '—'}</p>
                      {!isSelectedCandidate && selectedRegion && !isSelectedLake ? (
                        <>
                          <p><strong>{t.regionPoiCount}:</strong> {selectedRegion.pointsOfInterest.length}</p>
                          <p><strong>{t.regionRoads}:</strong> {selectedRegionRoadStats.road}</p>
                          <p><strong>{t.regionTrails}:</strong> {selectedRegionRoadStats.trail}</p>
                          <p>
                            <strong>{t.regionRivers}:</strong>{' '}
                            {selectedRegionRivers.length > 0
                              ? selectedRegionRivers
                                .map((river) => `${river.id}`)
                                .join('; ')
                              : '—'}
                          </p>
                          <div>
                            <strong>{t.riverSectors}</strong>
                            {selectedRegionRiverSectors.length > 0 ? (
                              <ul>
                                {selectedRegionRiverSectors.map((sector) => (
                                  <li key={sector.id}>{t.river} {sector.riverId}: {t.sector} {sector.sectorIndex}, {t.fullness} {sector.fullness}</li>
                                ))}
                              </ul>
                            ) : ' —'}
                          </div>
                          <div>
                            <strong>{t.confluences}</strong>
                            {selectedRegionConfluences.length > 0 ? (
                              <ul>
                                {selectedRegionConfluences.map((confluence) => (
                                  <li key={confluence.id}>{t.river} {confluence.tributaryRiverId} {t.flowsInto} {t.river} {confluence.mainRiverId}</li>
                                ))}
                              </ul>
                            ) : ' —'}
                          </div>
                          <p>
                            <strong>{t.regionLakes}:</strong>{' '}
                            {selectedRegionLakes.length > 0
                              ? selectedRegionLakes
                                .map((lake) => `${lake.lakeId} — ${lake.size} ${formatHexCount(lake.size, language)}`)
                                .join('; ')
                              : '—'}
                          </p>
                        </>
                      ) : null}
                      <hr />
                      <p><strong>River debug</strong></p>
                      {!selectedRegion ? <p>{t.selectRegionHex}</p> : null}
                      {selectedRegion && !selectedRegionGraph ? <p>no graph</p> : null}
                      {selectedRegion && selectedRegionGraph && !selectedRegionRiver ? <p>{t.noRiverInRegion}</p> : null}
                      {selectedRegion && selectedRegionGraph && selectedRegionRiver ? (() => {
                const fullPath = selectedRegionRiver.vertexPath;
                const path = getRiverPathInRegionGraph(selectedRegionRiver, selectedRegionGraph);
                const start = path?.[0];
                const end = path?.[path.length - 1];
                const startNode = start ? selectedRegionGraph.nodes.get(start.key) : undefined;
                const endNode = end ? selectedRegionGraph.nodes.get(end.key) : undefined;
                const firstEdgeKey = path && path.length >= 2 ? edgeKey(path[0], path[1]) : '—';
                const lastEdgeKey = path && path.length >= 2 ? edgeKey(path[path.length - 2], path[path.length - 1]) : '—';
                const firstEdge = path && path.length >= 2 ? selectedRegionGraph.edges.get(firstEdgeKey) : undefined;
                const lastEdge = path && path.length >= 2 ? selectedRegionGraph.edges.get(lastEdgeKey) : undefined;
                const riverPathEdgeKeys = path ? getRiverPathEdgeKeys(path, selectedRegionGraph) : undefined;
                const riverEdgeCount = riverPathEdgeKeys?.length ?? 0;
                const duplicateRiverEdgeCount = riverPathEdgeKeys
                  ? riverEdgeCount - new Set(riverPathEdgeKeys).size
                  : 0;
                const duplicateRiverVertexCount = path ? path.length - new Set(path.map((vertex) => vertex.key)).size : 0;
                const existingRiverEndpointVerticesInRegion = getExistingRiverEndpointVerticesInRegion(selectedRegion, rivers, selectedRegionGraph);
                const riverHasDuplicateEdges = riverPathEdgeKeys ? hasDuplicateEdgeKeys(riverPathEdgeKeys) : false;
                return (
                  <>
                    <p>regionId: {selectedRegion.id}</p>
                    <p>regionHexes.length: {selectedRegion.hexes.length}</p>
                    <p>redCandidateVertices.length: {selectedRegionRedVertices.length}</p>
                    <p>orangeNeighborRegionVertices.length: {selectedRegionSharedVertices.neighborRegionVertices.length}</p>
                    <p>purpleCentralHexVertices.length: {selectedRegion.centerHex ? getHexCornerPoints(selectedRegion.centerHex).length : 0}</p>
                    <p>centralHex coordinate: {selectedRegion.centerHex ? `${selectedRegion.centerHex.q}/${selectedRegion.centerHex.r}` : '—'}</p>
                    <p>centralHexVertices.length: {selectedRegion.centerHex ? getHexCornerPoints(selectedRegion.centerHex).length : 0}</p>
                    <p>selectedRedVertex key: {selectedRedVertexFromHex?.key ?? '—'}</p>
                    <p>selectedRedVertex currentRegionCount: {selectedRedVertexUsage?.currentRegionCount ?? 0}</p>
                    <p>selectedRedVertex otherRegionCount: {selectedRedVertexUsage?.otherRegionCount ?? 0}</p>
                    <p>selectedRedVertex candidateCount: {selectedRedVertexUsage?.candidateCount ?? 0}</p>
                    <p>riverId: {selectedRegionRiver.id}</p>
                    <p>existingRiverEndpointVerticesInRegion.length: {existingRiverEndpointVerticesInRegion.length ?? 0}</p>
                    <p>selected start mode: {selectedRegionRiver.controlPoints?.startMode ?? 'none'}</p>
                    <p>selected startVertex key: {selectedRegionRiver.controlPoints?.startVertex.key ?? 'none'}</p>
                    <p>selected middlePurpleVertex key: {selectedRegionRiver.controlPoints?.middlePurpleVertex?.key ?? '-'}</p>
                    <p>selected endVertex key: {selectedRegionRiver.controlPoints?.endVertex.key ?? 'none'}</p>
                    <p>startRiverExteriorVertex key: {start?.key ?? "—"}</p>
                    <p>endRiverExteriorVertex key: {end?.key ?? "—"}</p>
                    <p>riverPath.length: {path?.length ?? 0}</p>
                    <p>fullRiverPath.length: {fullPath?.length ?? 0}</p>
                    <p>riverEdgeCount: {riverEdgeCount}</p>
                    <p>duplicateRiverEdgeCount: {duplicateRiverEdgeCount ?? 0}</p>
                    <p>duplicateRiverVertexCount: {duplicateRiverVertexCount ?? 0}</p>
                    <p>riverHasDuplicateEdges: {riverHasDuplicateEdges ? 'true' : 'false'}</p>
                    <p>startVertex key: {start?.key ?? '—'}</p>
                    <p>endVertex key: {end?.key ?? '—'}</p>
                    <p>start isRegionBoundaryVertex: {startNode?.isRegionBoundaryVertex ? 'true' : 'false'}</p>
                    <p>end isRegionBoundaryVertex: {endNode?.isRegionBoundaryVertex ? 'true' : 'false'}</p>
                    <p>start isCandidateBoundaryVertex: {startNode?.isCandidateBoundaryVertex ? 'true' : 'false'}</p>
                    <p>end isCandidateBoundaryVertex: {endNode?.isCandidateBoundaryVertex ? 'true' : 'false'}</p>
                    <p>first edge key: {firstEdgeKey}</p>
                    <p>last edge key: {lastEdgeKey}</p>
                    <p>first edge isRegionBoundaryEdge: {firstEdge?.isRegionBoundaryEdge ? 'true' : 'false'}</p>
                    <p>last edge isRegionBoundaryEdge: {lastEdge?.isRegionBoundaryEdge ? 'true' : 'false'}</p>
                    <p>first edge isCandidateBoundaryEdge: {firstEdge?.isCandidateBoundaryEdge ? 'true' : 'false'}</p>
                    <p>last edge isCandidateBoundaryEdge: {lastEdge?.isCandidateBoundaryEdge ? 'true' : 'false'}</p>
                    <p>issues: {selectedIssues.length > 0 ? selectedIssues.slice(0, 6).join(', ') : 'none'}</p>
                    <p>candidateBoundaryEdges count: {selectedCandidateBoundaryDebug?.edges.length ?? 0}</p>
                    <p>candidateBoundaryVertices count: {selectedCandidateBoundaryDebug?.vertices.length ?? 0}</p>
                    <p>invalidCandidateBoundaryVertices count: {selectedCandidateBoundaryDebug?.invalidVertices.length ?? 0}</p>
                  </>
                );
              })() : null}
                    </>
                  ) : null}
                </div>
              </details>}
              </> : <section className="info-block info-block--hex" aria-label={language === 'ru' ? 'Информация о мире' : 'World information'}>
                {infoEditControl}
                <MapWorldInfo world={world} language={language} editing={editMode} onEditField={editWorldField} />
              </section>}
            <section className="info-block map-names" aria-label={language === 'ru' ? 'Названия карты' : 'Map names'}>
              <button type="button" className="secondary map-names__toggle" aria-expanded={namesOpen} aria-controls="map-names-catalog" onClick={() => {if(finishWaterDraft())namesOpen ? requestNameTarget(null) : setNamesOpen(true);}}>{language === 'ru' ? 'Найти объект' : 'Find object'}</button>
              <p role="status" aria-live="polite">{nameStatus === 'saved' ? (language === 'ru' ? 'Название сохранено' : 'Name saved') : nameStatus === 'stale' ? (language === 'ru' ? 'Карта изменилась. Выберите объект заново.' : 'The map changed. Select the object again.') : ''}</p>
              {namesOpen && <div id="map-names-catalog">
                <label>{language === 'ru' ? 'Поиск по имени' : 'Search names'}<input type="search" value={nameQuery} onChange={e => setNameQuery(e.target.value)} /></label>
                <label>{language === 'ru' ? 'Тип объекта' : 'Object type'}<select value={nameType} onChange={e => setNameType(e.target.value)}><option value="all">{language === 'ru' ? 'Все типы' : 'All types'}</option>{Object.entries(nameTypeLabels).map(([type,label]) => <option key={type} value={type}>{label}</option>)}</select></label>
                <ul className="map-names__list">{nameTargets.filter(target => (nameType === 'all' || target.type === nameType) && `${target.ru} ${target.en} ${target.fallback?.ru??''} ${target.fallback?.en??''}`.toLocaleLowerCase().includes(nameQuery.toLocaleLowerCase())).map(target => <li key={target.key}>
                  <span>{nameTypeLabels[target.type]} · <button type="button" className="direct-find" data-target-key={target.key} disabled={!target.location}
                    aria-label={`${nameTypeLabels[target.type]}: ${target[language]} · ${target.location||'—'}`}
                    onClick={()=>selectNameTarget(target.key)}>{target[language]||target.fallback?.[language]||nameTypeLabels[target.type]}</button></span><small>{target.location||'—'}</small>
                </li>)}</ul>
                {nameCatalog.unavailable ? <p role="alert">{language === 'ru' ? 'Список названий временно недоступен. Карта не изменена.' : 'The name list is temporarily unavailable. Your map is unchanged.'}</p> : !nameTargets.length && <p>{language === 'ru' ? 'На карте пока нет именованных объектов.' : 'There are no named objects on this map yet.'}</p>}
                {!!nameTargets.length && !nameTargets.some(target => (nameType === 'all' || target.type === nameType) && `${target.ru} ${target.en} ${target.fallback?.ru??''} ${target.fallback?.en??''}`.toLocaleLowerCase().includes(nameQuery.toLocaleLowerCase())) && <p>{language === 'ru' ? 'Объекты не найдены.' : 'No matching objects.'}</p>}
              </div>}

            </section>
            </div>
          </aside>
          </div>
          <div
            ref={mapViewportRef}
            className="map-viewport"
            data-vtt-player-active={vttAsPlayer || undefined}
            tabIndex={0}
            aria-label={t.mapAria}
            onClickCapture={event => {
              if (!vttPlay) return;
              event.preventDefault();
              event.stopPropagation();
              if (vttAsPlayer) return;
              if (vttSelectionMode) pickVttFeature(event);
              else extendVttRoute(event);
            }}
            onKeyDownCapture={event => {
              if (vttPlay && event.target !== event.currentTarget && ['Enter', ' '].includes(event.key)) {
                event.preventDefault(); event.stopPropagation();
              }
            }}
            onPointerDownCapture={event=>{const old=riverDraftGesture.current;if(old?.active&&old.pointerId!==event.pointerId)old.moved=true;else riverDraftGesture.current={x:event.clientX,y:event.clientY,pointerId:event.pointerId,active:true,moved:false};}}
            onPointerMoveCapture={event=>{const g=riverDraftGesture.current;if(g?.active&&Math.hypot(event.clientX-g.x,event.clientY-g.y)>4)g.moved=true;}}
            onPointerUpCapture={()=>{if(riverDraftGesture.current)riverDraftGesture.current.active=false;}}
            onPointerCancelCapture={()=>{if(riverDraftGesture.current){riverDraftGesture.current.moved=true;riverDraftGesture.current.active=false;}}}
            onMouseDown={handleMapMouseDown}
            onMouseMove={handleMapMouseMove}
            onMouseUp={handleMapMouseUp}
            onMouseLeave={handleMapMouseUp}
            onContextMenu={(event) => event.preventDefault()}
            onKeyDown={handleMapKeyDown}
          >
            <div ref={mapStageRef} className="map-stage" style={{ width: `${displayMapWidth * mapScaleRef.current}px`, height: `${displayMapHeight * mapScaleRef.current}px` }}>
            <svg
              ref={mapSvgRef}
              data-biome-display="engraved"
              data-render-phase={kingdomJob ? 'generation' : renderDetails ? 'ready' : 'render-pending'}
              viewBox={`0 0 ${displayMapWidth} ${displayMapHeight}`}
              preserveAspectRatio="xMinYMin meet"
              style={{ width: `${displayMapWidth}px`, height: `${displayMapHeight}px`, transform: `translateZ(0) scale(${mapScaleRef.current})`, '--road-hit-width': `${44/mapScaleRef.current}px`, '--crossing-hit-radius': `${22/mapScaleRef.current}px`, '--water-color': WATER_PALETTE.river, '--water-marks': WATER_PALETTE.marks } as CSSProperties}
            >
            {vttAsPlayer ? <VttPlayerArtwork view={playerProjection}
              transform={`${mapRotationTransform ?? ''} translate(${riverOffset.x} ${riverOffset.y})`} /> : <>
            {fineActive?<g data-fine-busy-snapshot={busyFineView?true:undefined} transform="translate(8 8)">{busyFineView?.artwork??fineArtwork}</g>:mapArtwork}
            {fineActive&&fineDisplay?.selectedCell&&<g data-editor-only="fine-selection" transform={`translate(8 8) ${mapRotationTransform??''}`} pointerEvents="none"><polygon data-fine-selected={hexKey(fineDisplay.selectedCell)} points={detailCellPolygon(createDetailGrid(1,fineDisplay.grid.origin),fineDisplay.selectedCell).map(p=>`${(p.x-fineDisplay.grid.origin.x)*Math.sqrt(3)*HEX_SIZE/6+riverOffset.x},${(p.y-fineDisplay.grid.origin.y)*Math.sqrt(3)*HEX_SIZE/6+riverOffset.y}`).join(' ')} fill="none" stroke="#7dd3fc" strokeWidth={2/mapScaleRef.current} vectorEffect="non-scaling-stroke"/></g>}
            {editMode&&riverFeatureTarget&&!riverDraft&&<g data-editor-only="river-selected" transform={mapRotationTransform} pointerEvents="none">
              <defs><marker id="river-selected-arrow" viewBox="0 0 10 10" refX={9} refY={5} markerWidth={4} markerHeight={4} orient="auto"><path d="M0,0 L10,5 L0,10 Z" fill="#7dd3fc" /></marker></defs>
              {rivers.filter(r=>r.id===riverFeatureTarget.riverId).flatMap(r=>r.vertexPath.slice(1).map((v,i)=><polyline key={i} fill="none" points={riverEdgePoints(r.id,r.vertexPath[i],v)} stroke="#7dd3fc" strokeWidth={5} markerEnd="url(#river-selected-arrow)" />))}
            </g>}
            {editMode&&riverFeatureTarget&&riverFeatureTarget.hexKey===selectedHexKey&&!roadDraft&&!obstacleDraft&&<g data-editor-only="river-feature" transform={mapRotationTransform} pointerEvents="none">
              {rivers.filter(r=>r.id===riverFeatureTarget.riverId).flatMap(r=>r.vertexPath.slice(1).map((v,i)=>({a:r.vertexPath[i],b:v}))).filter(e=>riverFeatureTarget.edgeKey?riverReachKeys.has(edgeKey(e.a,e.b)):false).map(e=><polyline fill="none" data-river-reach-edge={edgeKey(e.a,e.b)} key={edgeKey(e.a,e.b)} points={riverEdgePoints(riverFeatureTarget.riverId,e.a,e.b)} stroke="#f7dc6f" strokeWidth={4} strokeDasharray="6 3" />)}
              {selectedRiverVertex && <circle cx={selectedRiverVertex.x} cy={selectedRiverVertex.y} r={6} fill="#f7dc6f" />}
            </g>}
            {(riverCommandPreview||riverDraft?.riverId!==undefined)&&<g data-editor-only="river-preview" transform={mapRotationTransform} pointerEvents="none">
              <defs><marker id="river-preview-arrow" viewBox="0 0 10 10" refX={9} refY={5} markerWidth={4} markerHeight={4} orient="auto"><path d="M0,0 L10,5 L0,10 Z" fill="#f7dc6f" /></marker></defs>
              {rivers.filter(r=>r.id===(riverDraft?.riverId??(riverCommandPreview?.edit.type!=='create'?riverCommandPreview?.edit.riverId:undefined))).flatMap(r=>r.vertexPath.slice(1).map((v,i)=><line key={i} x1={r.vertexPath[i].x+riverOffset.x} y1={r.vertexPath[i].y+riverOffset.y} x2={v.x+riverOffset.x} y2={v.y+riverOffset.y} stroke="#64748b" strokeWidth={5} opacity={0.65} />))}
              {riverCommandPreview&&riverPreviewPlan?.plan?.map.rivers.filter(r=>r.id===(riverCommandPreview.edit.type==='create'?nextRiverId:riverCommandPreview.edit.riverId)).flatMap(r=>r.vertexPath.slice(1).map((v,i)=><line key={i} x1={r.vertexPath[i].x+riverOffset.x} y1={r.vertexPath[i].y+riverOffset.y} x2={v.x+riverOffset.x} y2={v.y+riverOffset.y} stroke="#f7dc6f" strokeWidth={4} strokeDasharray="6 3" markerEnd="url(#river-preview-arrow)" />))}
            </g>}
            {riverDraft&&<g data-editor-only="river-draft" transform={mapRotationTransform}>
              <defs><marker id="river-draft-arrow" viewBox="0 0 10 10" refX={9} refY={5} markerWidth={4} markerHeight={4} orient="auto"><path d="M0,0 L10,5 L0,10 Z" fill="#f7dc6f" /></marker></defs>
              {riverDraft.path.slice(1).map((v,i)=>{const a=riverDraft.path[i];return <line key={i} x1={a.x+riverOffset.x} y1={a.y+riverOffset.y} x2={v.x+riverOffset.x} y2={v.y+riverOffset.y} stroke="#f7dc6f" strokeWidth={4} strokeDasharray="6 3" markerEnd="url(#river-draft-arrow)" pointerEvents="none" />;})}
              {riverDraftVertices.map((v,i)=><circle key={v.key} data-river-draft-vertex={v.key} className="river-draft-map-target" role="button" tabIndex={0} aria-label={`${language==='ru'?'Вершина реки':'River vertex'} ${i+1}`} cx={v.x+riverOffset.x} cy={v.y+riverOffset.y} style={{r:'var(--crossing-hit-radius)'}} fill="transparent" pointerEvents="all" onClick={e=>activateRiverDraftPointer(e,v.key,riverDraft)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();appendRiverDraft(v.key,riverDraft);}}} />)}
              {riverDraftVertices.map(v=><circle key={v.key} cx={v.x+riverOffset.x} cy={v.y+riverOffset.y} r={riverDraftHover===v.key?7:3} fill={riverDraftHover===v.key||v.key===riverDraft.path[riverDraft.path.length-1]?.key?'#f7dc6f':'#7dd3fc'} pointerEvents="none" />)}
            </g>}
            {roadDraft && <g data-editor-only="draft" transform={mapRotationTransform} pointerEvents="none">
              {roadDraft.path.map((h,i)=>{const p=toPixel(h.q,h.r);return <circle key={i} cx={p.x+riverOffset.x} cy={p.y+riverOffset.y} r={i===roadDraft.path.length-1?6:3} fill="#7dd3fc" />;})}
              {roadDraft.path.slice(1).map((h,i)=>{const a=toPixel(roadDraft.path[i].q,roadDraft.path[i].r),b=toPixel(h.q,h.r);return <line key={i} x1={a.x+riverOffset.x} y1={a.y+riverOffset.y} x2={b.x+riverOffset.x} y2={b.y+riverOffset.y} stroke="#7dd3fc" strokeWidth={4} strokeDasharray="6 3" />;})}
            </g>}
            {editMode && !poiDraft && !regionDraft && !waterDraft && !riverDraft && !roadDraft && renderDetails && <g data-editor-only="roads" transform={mapRotationTransform}>
              {roadSegments.map(s=><polyline key={s.key} fill="none" className="road-map-target" role="button" tabIndex={0}
                aria-label={`${language==='ru'?'Участок':'Segment'} ${s.roadId}: ${s.segmentKey}`} aria-pressed={selectedRoadPair===s.segmentKey&&selectedRoadTarget?.roadId===s.roadId&&!selectedRoadTarget.crossingKey}
                points={svgPoints(roadPaint.get(s.key)!)} stroke="transparent" style={{strokeWidth:'var(--road-hit-width)'}} pointerEvents="stroke"
                onClick={e=>{e.stopPropagation();chooseRoadPair(s.segmentKey,s.roadId);}}
                onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();chooseRoadPair(s.segmentKey,s.roadId);}}} />)}
              {renderedCrossings.map(c=><circle key={c.key} className="crossing-map-target" role="button" tabIndex={0}
                aria-label={`${language==='ru'?'Переправа':'Crossing'} ${c.key}`} aria-pressed={selectedRoadTarget?.crossingKey===c.key}
                cx={c.x} cy={c.y} style={{r:'var(--crossing-hit-radius)'}} fill="transparent" pointerEvents="all"
                onClick={e=>{e.stopPropagation();chooseRoadPair(c.roadSegmentKey,c.roadId,c.key);}}
                onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();chooseRoadPair(c.roadSegmentKey,c.roadId,c.key);}}} />)}
              {renderedCrossings.filter(c=>c.key===selectedRoadTarget?.crossingKey).map(c=><circle key={`selected-${c.key}`} cx={c.x} cy={c.y} r={9} fill="none" stroke="#7dd3fc" strokeWidth={3} pointerEvents="none" />)}
              {roadSegments.filter(s=>confirmRoadRemoval ? s.roadId===confirmRoadRemoval.roadId&&(!confirmRoadRemoval.segmentKey||s.segmentKey===confirmRoadRemoval.segmentKey):s.segmentKey===selectedRoadPair&&s.roadId===selectedRoadTarget?.roadId&&!selectedRoadTarget.crossingKey).map(s=><polyline key={s.key} fill="none"
                points={svgPoints(roadPaint.get(s.key)!)} stroke="#7dd3fc" strokeWidth={4} strokeDasharray="6 3" pointerEvents="none" />)}
            </g>}
            {editMode && !poiDraft && !regionDraft && !waterDraft && !riverDraft && !roadDraft && renderDetails && <g data-editor-only="obstacles" transform={mapRotationTransform}>
              {!obstacleDraft && obstacles.map(o=>{const e=obstacleGeometry(o);if(!e)return null;return <circle key={o.id}
                data-obstacle-map-id={o.id} className="obstacle-map-target" role="button" tabIndex={0}
                aria-label={`${language==='ru'?'Выбрать препятствие':'Select barrier'} ${o.id}: ${hexKey(o.hex)} → ${hexKey(o.neighborHex)}`}
                aria-pressed={selectedObstacleId===o.id} cx={(e.from.x+e.to.x)/2+riverOffset.x} cy={(e.from.y+e.to.y)/2+riverOffset.y}
                style={{r:'var(--crossing-hit-radius)'}} fill="transparent" pointerEvents="all"
                onClick={event=>activateObstaclePointer(event,()=>chooseObstacle(o.id))}
                onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();chooseObstacle(o.id);}}} />;})}
              {obstacles.filter(o=>o.id===(obstacleDraft?.id??selectedObstacleId)).map(o=>{const e=obstacleGeometry(o);return e?<g key={o.id}><line x1={e.from.x+riverOffset.x} y1={e.from.y+riverOffset.y} x2={e.to.x+riverOffset.x} y2={e.to.y+riverOffset.y} stroke="#0c1423" strokeWidth={10} pointerEvents="none" /><line
                data-obstacle-highlight={o.id} x1={e.from.x+riverOffset.x} y1={e.from.y+riverOffset.y} x2={e.to.x+riverOffset.x} y2={e.to.y+riverOffset.y}
                stroke="#f7dc6f" strokeWidth={6} pointerEvents="none" /></g>:null;})}
              {obstacleDraft && obstacleChoices.filter(c=>!c.reason).map(c=>{
                const e=obstacleGeometry({hex:c.edit.hex,edgeKey:obstacleContext().edgeKey(c.edit.hex,c.neighborHex)!});if(!e)return null;
                return <g key={e.edgeKey}>
                  <line data-obstacle-preview={e.edgeKey} x1={e.from.x+riverOffset.x} y1={e.from.y+riverOffset.y} x2={e.to.x+riverOffset.x} y2={e.to.y+riverOffset.y}
                    stroke="#7dd3fc" strokeWidth={hoverObstacleEdge===e.edgeKey?5:2} strokeDasharray="5 3" pointerEvents="none" />
                  <circle data-obstacle-edge={e.edgeKey} className="obstacle-map-target" role="button" tabIndex={0}
                    aria-label={`${language==='ru'?'Ребро':'Edge'} · ${obstacleDraft.id===null?(language==='ru'?'Добавить препятствие':'Add barrier'):(language==='ru'?'Перенести препятствие':'Move barrier')} ${selectedHexKey} → ${hexKey(c.neighborHex)}`}
                    cx={(e.from.x+e.to.x)/2+riverOffset.x} cy={(e.from.y+e.to.y)/2+riverOffset.y} style={{r:'var(--crossing-hit-radius)'}} fill="transparent" pointerEvents="all"
                    onFocus={()=>setHoverObstacleEdge(e.edgeKey)} onMouseEnter={()=>setHoverObstacleEdge(e.edgeKey)} onMouseLeave={()=>setHoverObstacleEdge(null)}
                    onClick={event=>activateObstaclePointer(event,()=>editObstacleDocument(c.edit,obstacleDraft))}
                    onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();editObstacleDocument(c.edit,obstacleDraft);}}} />
                </g>;
              })}
            </g>}
            {editMode&&!poiDraft&&!regionDraft&&!waterDraft&&!riverDraft&&!roadDraft&&!obstacleDraft&&!riverCommandPreview&&<g data-editor-only="river-targets" transform={mapRotationTransform}>
              {riverMapTargets.map(target=><polyline fill="none" key={`${target.riverId}:${target.edgeKey}`} data-river-map-edge={`${target.riverId}:${target.edgeKey}`} className="river-map-target" role="button" tabIndex={0} aria-label={`${language==='ru'?'Река':'River'} ${riverLabel(target.riverId)} · ${target.hexKey}`} points={riverEdgePoints(target.riverId,target.a,target.b)} stroke="transparent" style={{strokeWidth:'var(--road-hit-width)'}} pointerEvents="stroke" onClick={event=>activateMapRiver(event,target)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();chooseMapRiver(target);}}} />)}
              {riverHitHover&&riverMapTargets.filter(t=>t.riverId===riverHitHover.riverId&&t.edgeKey===riverHitHover.edgeKey).map(t=><polyline key={t.edgeKey} fill="none" points={riverEdgePoints(t.riverId,t.a,t.b)} stroke="#f7dc6f" strokeWidth={7} pointerEvents="none" />)}
            </g>}
            </>}
            </svg>
            <canvas ref={mapMotionCanvasRef} className="map-motion-buffer" aria-hidden="true" />
            {!vttAsPlayer && vttPartyHex && confirmedVtt && <svg ref={vttOverlayRef} className="selected-hex-overlay"
              aria-hidden="true" viewBox={`0 0 ${displayMapWidth} ${displayMapHeight}`}
              style={{width: `${displayMapWidth}px`, height: `${displayMapHeight}px`, transform: `translateZ(0) scale(${mapScaleRef.current})`}}>
              <g transform={mapRotationTransform} pointerEvents="none">
                {vttPlay && vttReady && vttObjectVisibility && <>
                  {positionedHexes.hexes.filter(hex => hex.kind !== 'candidate').map(hex => {
                    const target = 'hex:' + hex.key;
                    const status = vttObjectVisibility[target] ?? 'unseen';
                    return <polygon key={target} points={hexPoints(hex.x, hex.y, HEX_SIZE)}
                      data-vtt-object={target} data-vtt-object-visibility={status}
                      fill="#192934" fillOpacity={VTT_FOG_OPACITY[status]}
                      stroke={status === 'hidden' ? '#ffb0a9' : 'none'} strokeDasharray="1 5"
                      strokeOpacity={.6} vectorEffect="non-scaling-stroke"/>;
                  })}
                  {vttView?.routes?.map((route, index) => {
                    if (!route.visibilityKey) return null;
                    const status = vttObjectVisibility[route.visibilityKey] ?? 'unseen';
                    return <polyline key={index} data-vtt-object={route.visibilityKey} data-vtt-object-visibility={status}
                      points={route.points.map(([x, y]) => `${x + riverOffset.x},${y + riverOffset.y}`).join(' ')}
                      fill="none" stroke="#192934" strokeLinejoin="round" {...vttRouteStrokeStyle(route)}
                      strokeWidth={route.width} strokeOpacity={VTT_FOG_OPACITY[status]}/>;
                  })}
                </>}
                {vttPlay && vttSelectionMode && vttReady && <>
                  {positionedHexes.hexes.filter(hex => vttSelection.includes('hex:' + hex.key)).map(hex =>
                    <polygon key={hex.key} data-vtt-selected={`hex:${hex.key}`} points={hexPoints(hex.x, hex.y, HEX_SIZE - 2)} fill="none" stroke="#ffdc85" strokeWidth={3}/>)}
                  {vttView?.routes?.filter(route => route.visibilityKey && vttSelection.includes(route.visibilityKey)).map((route, index) =>
                    <polyline key={index} data-vtt-selected={route.visibilityKey}
                      points={route.points.map(([x, y]) => `${x + riverOffset.x},${y + riverOffset.y}`).join(' ')}
                      fill="none" stroke="#ffdc85" strokeOpacity={0.75} strokeWidth={5} {...vttRouteStrokeStyle(route)}/>)}
                  {vttView?.pois?.filter(point => point.visibilityKey && vttSelection.includes(point.visibilityKey)).map(point => {
                    const {x, y} = toPixel(point.q, point.r);
                    return <circle key={point.visibilityKey} data-vtt-selected={point.visibilityKey}
                      cx={x + riverOffset.x} cy={y + riverOffset.y} r={14} fill="none" stroke="#ffdc85" strokeWidth={3}/>;
                  })}
                </>}
                {vttNextHexes.map(hex => <polygon key={hex.key} data-vtt-next-hex={hex.key}
                  points={hexPoints(hex.x, hex.y, HEX_SIZE - 2)} fill="none" stroke="#f7dc6f"
                  strokeWidth={2} vectorEffect="non-scaling-stroke" strokeDasharray="4 3"/>)}
                {vttReady && vttView?.proposal != null && <g data-vtt-proposal={vttView.proposal}>
                  <defs><marker id="vtt-route-tip" viewBox="0 0 10 10" refX={10} refY={5}
                    markerWidth={4} markerHeight={4} orient="auto"><path d="M0 0L10 5L0 10Z" fill="#ffdc85"/></marker></defs>
                  <polyline points={vttRoutePoints.map(({x, y}) => `${x},${y}`).join(' ')}
                    fill="none" stroke="#ffdc85" strokeWidth={3} markerEnd="url(#vtt-route-tip)"/>
                </g>}
                <circle data-vtt-party={vttPartyHex.key} cx={vttPartyHex.x} cy={vttPartyHex.y}
                  r={vttPartyHasPoi ? HEX_SIZE * .65 : 9} fill={vttPartyHasPoi ? 'none' : '#ffdc85'}
                  stroke={vttPartyHasPoi ? '#ffdc85' : '#654918'} strokeWidth={vttPartyHasPoi ? 2.5 : 2}/>
              </g>
            </svg>}
            {!vttAsPlayer&&poiDraft&&<svg ref={waterDraftOverlayRef} className="selected-hex-overlay" data-editor-only="poi-draft" aria-hidden="true" viewBox={`0 0 ${displayMapWidth} ${displayMapHeight}`} style={{width:`${displayMapWidth}px`,height:`${displayMapHeight}px`,transform:`translateZ(0) scale(${mapScaleRef.current})`}}><g transform={mapRotationTransform}>{positionedHexes.hexes.filter(h=>h.kind!=='candidate'&&(h.key===poiDraft.source.hexKey||h.key===`${poiDraft.q},${poiDraft.r}`)).map(h=><polygon key={h.key} data-poi-draft-cell={h.key} points={hexPoints(h.x,h.y,HEX_SIZE)} fill="none" stroke={h.key===poiDraft.source.hexKey?'#7dd3fc':'#facc15'} strokeWidth={3/mapScaleRef.current} strokeDasharray={h.key===poiDraft.source.hexKey?'5 4':undefined}/>)}</g></svg>}
            {!vttAsPlayer&&waterDraft&&<svg ref={waterDraftOverlayRef} className="selected-hex-overlay" data-editor-only="water-draft" aria-hidden="true" viewBox={`0 0 ${displayMapWidth} ${displayMapHeight}`} style={{width:`${displayMapWidth}px`,height:`${displayMapHeight}px`,transform:`translateZ(0) scale(${mapScaleRef.current})`}}>
              <g transform={mapRotationTransform}>{positionedHexes.hexes.filter(h=>h.kind!=='candidate'&&waterDraft.edit.hexKeys.includes(h.key)).map(h=><polygon key={h.key} data-water-draft-cell={h.key} points={hexPoints(h.x,h.y,HEX_SIZE)} fill={waterDraft.edit.target==='land'?'#f7dc6f':'#159dac'} fillOpacity={0.45} stroke="#a5f3fc" strokeWidth={2/mapScaleRef.current}/>)}</g>
            </svg>}
            {!vttAsPlayer&&regionDraft&&<svg ref={waterDraftOverlayRef} className="selected-hex-overlay" data-editor-only="region-draft" role="group" aria-label={language==='ru'?'Черновик региона на карте':'Region draft on map'} viewBox={`0 0 ${displayMapWidth} ${displayMapHeight}`} style={{width:`${displayMapWidth}px`,height:`${displayMapHeight}px`,transform:`translateZ(0) scale(${mapScaleRef.current})`}}>
              <g transform={mapRotationTransform}>{positionedHexes.hexes.filter(h=>h.kind!=='candidate'&&(regionDraft.edit.type==='region_height'
                ?metadataMap.get(h.key)?.regionId===regionDraft.edit.regionId:h.key===regionDraft.edit.hexKey)).map(h=><polygon key={h.key} data-region-draft-cell={h.key}
                  points={hexPoints(h.x,h.y,HEX_SIZE)} fill="#f7dc6f" fillOpacity={0.25} stroke="#f7dc6f" strokeWidth={2/mapScaleRef.current} aria-hidden="true"/>)}
                {regionTargetOutline.map(edge=><line key={edge.edgeKey} data-region-target-contour={edge.edgeKey} x1={edge.from.x+riverOffset.x} y1={edge.from.y+riverOffset.y} x2={edge.to.x+riverOffset.x} y2={edge.to.y+riverOffset.y} stroke="#34d399" strokeWidth={2/mapScaleRef.current} strokeDasharray="5 3" aria-hidden="true"/>)}
                {regionMapTargets.map(target=><circle key={target.id} data-region-map-target={target.id} cx={target.x} cy={target.y} r={22/mapScaleRef.current} fill="transparent" stroke={regionTargetHoverId===target.id?'#34d399':'transparent'} strokeWidth={2} vectorEffect="non-scaling-stroke" role="button" tabIndex={0}
                  aria-label={`${language==='ru'?'Передать гекс':'Transfer hex'} ${regionDraft.originKey} → ${regionLabel(target.id)}`} aria-pressed={regionDraft.edit.type==='transfer_hex'&&regionDraft.edit.toRegionId===target.id} style={{pointerEvents:'all',cursor:'pointer'}}
                  onMouseEnter={()=>{if(regionDraftRef.current===regionDraft)setRegionTargetHoverId(target.id);}} onMouseLeave={()=>{if(regionDraftRef.current===regionDraft)setRegionTargetHoverId(null);}} onFocus={()=>{if(regionDraftRef.current===regionDraft)setRegionTargetHoverId(target.id);}} onBlur={()=>{if(regionDraftRef.current===regionDraft)setRegionTargetHoverId(null);}} onClick={event=>activateRegionTarget(event,target.id)}
                  onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();selectRegionTarget(target.id);}}}/>)}</g>
            </svg>}
            {!vttAsPlayer&&!fineActive&&selectedHex&&positionedHexes.hexes.some(h=>h.kind!=='candidate'&&h.key===hexKey(selectedHex))&&<svg
              ref={selectedHexOverlayRef} className="selected-hex-overlay" data-editor-only="selection" aria-hidden="true" viewBox={`0 0 ${displayMapWidth} ${displayMapHeight}`}
              style={{width:`${displayMapWidth}px`,height:`${displayMapHeight}px`,transform:`translateZ(0) scale(${mapScaleRef.current})`}}>
              <g transform={mapRotationTransform}>{(()=>{const h=positionedHexes.hexes.find(h=>h.kind!=='candidate'&&h.key===hexKey(selectedHex))!;
                return <polygon data-selected-hex={h.key} points={hexPoints(h.x,h.y,HEX_SIZE)} fill="none" stroke="#7dd3fc" strokeWidth={2/mapScaleRef.current} style={{filter:`drop-shadow(0 0 ${1/mapScaleRef.current}px #0c1423)`}}/>;})()}</g>
            </svg>}

            </div>
          </div>
          {vttPlay && <div className="vtt-camera-tools" role="group"
            aria-label={language === 'ru' ? 'Управление картой' : 'Map navigation'}>
            <button type="button" className="secondary vtt-camera-frame" data-vtt-map-fit
              disabled={!vttReady || (vttAsPlayer && !playerProjection)}
              onClick={() => frameVttMap(false)}>{language === 'ru' ? 'Вся карта' : 'Whole map'}</button>
            <button type="button" className="secondary vtt-camera-frame" data-vtt-map-focus
              disabled={!vttReady || (vttAsPlayer ? !playerProjection : !vttPartyHex)}
              onClick={() => frameVttMap(true)}>{language === 'ru' ? 'К отряду' : 'Focus party'}</button>
            <button type="button" className="secondary"
              aria-label={language === 'ru' ? 'Приблизить карту' : 'Zoom in'}
              onClick={() => zoomMapAtPoint(mapScaleRef.current * 1.25)}>+</button>
            <button type="button" className="secondary"
              aria-label={language === 'ru' ? 'Отдалить карту' : 'Zoom out'}
              onClick={() => zoomMapAtPoint(mapScaleRef.current * .8)}>−</button>
          </div>}
          {vttAvailable && <div className="vtt-preview-entry">
            <div className="vtt-preview-entry__actions">
              {vttPlay ? <button type="button" data-vtt-map-edit onClick={() => setVttPlay(false)}>
                {language === 'ru' ? 'Создание карты' : 'Map tools'}
              </button> : <button type="button" disabled={(!vttKey && !vttStartHex) || !renderDetails || documentBusy() || isImporting || vttCommandBusy || vttLaunchStatus === 'pending' || !!vttPendingImport.current}
                title={!vttStartHex ? (language === 'ru' ? 'Выберите стартовый гекс' : 'Select a starting hex') : undefined}
                onClick={() => vttKey ? void returnToVtt() : void openVttPreview()}>
                {language === 'ru' ? 'Гекскроул' : 'Hexcrawl'}
              </button>}
              {vttCachedRoom.current && <button type="button" className="secondary" disabled={vttCommandBusy || !vttStartHex || !renderDetails || documentBusy() || isImporting || vttLaunchStatus === 'pending'}
                onClick={() => void openVttPreview(true)}>{language === 'ru' ? 'Новая игра' : 'New game'}</button>}
            </div>
            {vttCacheStatus === 'restored' && <p role="status">{language === 'ru'
              ? 'Карта игры восстановлена.' : 'Game map restored.'}</p>}
            {vttCacheStatus === 'restore-error' && <p role="alert">{language === 'ru'
              ? 'Не удалось восстановить карту игры из браузера.' : 'Unable to restore the game map from this browser.'}</p>}
            {vttCacheStatus === 'write-error' && <p role="alert">{language === 'ru'
              ? 'Не удалось сохранить карту игры в браузере.' : 'Unable to save the game map in this browser.'}</p>}
            {vttLaunchStatus === 'different-map' && <p role="alert">{language === 'ru'
              ? 'В тестовой комнате уже открыта другая версия карты.' : 'The preview room already contains a different version of the map.'}</p>}
            {vttLaunchStatus === 'room-changed' && <p role="alert">{language === 'ru'
              ? 'Комната обновляется. Нажмите «Гекскроул» ещё раз.'
              : 'The room is updating. Click Hexcrawl again.'}</p>}
            {vttLaunchStatus === 'room-check-unavailable' && <p role="alert">{language === 'ru'
              ? 'Не удалось проверить комнату. Нажмите «Гекскроул», чтобы повторить подключение.'
              : 'Unable to check the room. Click Hexcrawl to retry.'}</p>}
            {vttLaunchStatus === 'invalid-save' && <p role="alert">{language === 'ru'
              ? 'Сохранение не даёт доступа к комнате. Карта открыта в редакторе.'
              : 'This save does not grant access to the room. The map is open in the editor.'}</p>}
            {vttLaunchStatus === 'restore-unavailable' && <p role="alert">{language === 'ru'
              ? 'Живая комната недоступна. Карта открыта в редакторе.'
              : 'The live room is unavailable. The map is open in the editor.'}</p>}
            {vttPendingImport.current && vttLaunchStatus === 'restore-unavailable' && <button type="button" onClick={() => {
              const pending = vttPendingImport.current;
              if (!pending || importInFlight.current) return;
              importInFlight.current = true;
              setIsImporting(true);
              void resumeImportedVtt().finally(() => {
                importInFlight.current = false;
                setIsImporting(false);
              });
            }}>{language === 'ru' ? 'Повторить подключение' : 'Reconnect'}</button>}
            {vttLaunchStatus === 'error' && <p role="alert">{language === 'ru'
              ? 'Не удалось подключиться к тестовой комнате.' : 'Unable to connect to the preview room.'}</p>}
            {!vttPlay && vttMapWarning && <p role="alert">{vttMapWarning}</p>}
            {!vttPlay && vttReloadButton}
          </div>}

        </div>
      </section>

    </div>
    </EngravingLoading.Provider>
  );
}
