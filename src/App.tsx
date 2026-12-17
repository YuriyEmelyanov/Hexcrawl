Y��x-���jם��i��+��j[h��ܢ��߾u�9�]�o+^����םimport {Party,PartySettings,openParty,Trip,hexes} from './Party';
import {reachablePrefix,travelDay} from './crowsDay';
import {pace as partyPace,type Journey} from './expedition';
import {VttWeatherWidget} from './VttWeatherWidget';
import {VttCalendarWidget} from './VttCalendarWidget';
import {VttEffectWidget} from './VttTimeControls';
import {bindWorkspacePanel, readWorkspacePanel, workspacePanelLabels} from './workspacePanel';
import {mountStandardMapWidgets} from './vttStandardWidgets.mjs';
import {readVttTimedEffects, type PublicVttEffect, type VttTimedEffect} from './vttTimedEffects';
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
import { chooseRegionCenter, getRegionSizeCategory, regionCenterCandidates } from './regionFootprint';
export { chooseRegionCenter, getRegionSizeCategory } from './regionFootprint';
import { createRegionTrialProgress } from './regionTrials';
import { createClassicRegionCommand } from './classicRegionCommand';
import { createRegionCommand, type CoastalPreference, type GenerationOptions, type RegionAttemptRules, type RegionConstructionProposal } from './regionConstruction';
import { createClassicRegionRules } from './classicRegionRules';
import { actualHexKeys, assignWaterPoiLayer, getRegionByHexKey, missingNoteHexKeys,
  type RiverSlopeDirection, type RiverSlopeInfo, type BiomeLandType, type CentralPoiKind,
  type PoiKind, type WaterPoiKind,
  type RegionHeightLevel, type AutomaticBiomeId, type BiomeId, type Region,
  type RiverStartMode, type RiverSector, type River, type RoadKind, type RoadSegment,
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
  growFallbackTract, getGrowthCandidate, weightedPickCandidate, hexDistance, hexKey, isSameHex, NEIGHBOR_DIRECTIONS, parseHexKey, START_HEX, type AxialHex
} from './regionGrowth';
export { getGrowthCandidate, getHexNeighbors, weightedPickCandidate } from './regionGrowth';
import { automaticCrowsEnvironment, CROWS_ENVIRONMENTS, CROWS_ENVIRONMENT_ORDER, validCrowsEnvironmentByHex, type CrowsEnvironment, type CrowsEnvironmentByHex } from './crowsEnvironment';
import { CROWS_BUILDINGS, CROWS_SETTLEMENTS, EMPTY_CROWS_SETTLEMENTS, isCrowsSettlementKind, isCrowsStructureSite, rebindCrowsSettlements, rollCrowsPoint, starterCrowsSettlement, validCrowsSettlements, villageBeaconRadius, type CrowsSettlement, type CrowsSettlements } from './crowsSettlements';
import { CrowsVillageInfo } from './CrowsVillageInfo';
import { fillCornathWorld, type MapWorld } from './crowsWorld';
import { MapWorldInfo } from './MapWorldInfo';
import {canToggleVttCalendarPart, readVttCalendar, VTT_CALENDAR_LABELS, VTT_CALENDAR_PARTS, visibleVttCalendarParts, toggleVttCalendarPart, type VttCalendar, type VttCalendarDisplay} from './vttCalendar';
import {clearVttMapDraft, discardVttLaunchDraft, findVttExpiredMap, finishVttMapEdit, forgetVttMap, isVttProfileLaunch, readVttLaunchDrafts, readVttMap, readVttMapDraft, readVttMapEdit, readVttRoom, readVttRoomMap, rememberVttLaunchDraft, rememberVttMap, stageVttMapEdit, vttDigest, vttRoomCacheKey, withVttMapEditLock, writeVttRoom, writeVttLaunchDraft, writeVttMap, writeVttMapDraft} from './vttMapCache';
import {fetchVttRoom, listenForVttGuests, retainVttChat, staticVtt} from './vttStaticRoom';
import {readVttRouteBackup, writeVttRouteBackup} from './vttMapCache';
import {preferCachedRouteRecovery} from './vttRouteRecovery';
import {chatClientIdentity, mountVttChat} from './vttChat';
import {navigateVttTabs, VTT_DICE_ICON_PATH, VTT_TAB_ICON_PATHS, VTT_TAB_LABELS, VTT_TABS, type VttTab} from './vttTabs';
import {isVttWeatherId, isVttWeatherState, VTT_WEATHER_PARTS, visibleVttWeatherParts, toggleVttWeatherPart, type VttWeatherId, type VttWeatherFormat, type VttWeatherState} from './vttWeather';
import {assignDiscovery, reconcilePoiMetadata, type DiscoveryMap} from './poiDiscovery';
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
import {oneMileEnabled,detachOneMile,type OneMileArchive} from './drafts/oneMile';
import {parseDetail1StateV11,validateDetail1Document,detailAuthoredState,type Detail1State} from './detailModel';
import {buildDetailGeographyPreview,reconcileDetailGeography,validateDetailGeographyFootprints,detailSourcePixelToWorld,detailCrossingPoint,DetailRouteOutsideFootprint,type DetailRouteReplacement} from './detailGeography';
import {projectOneMile,oneMileCandidates,oneMileSourceOverlaps,chooseOneMileAnchor,parseFineCellEdits,prepareFineCellEdit,prepareFineCellLoss,type OneMileSource} from './oneMile';
import knaveCatalogData from './tags/knaveCatalogData';
import {emptyKnaveContent,fillKnaveContent,rerollKnaveContent,validateKnaveCatalog,knaveResultText,type KnaveCatalog,type KnaveFacts} from './tags/knave';
import {knaveLossValue,dropKnaveLoss,newKnaveLayer,setKnaveDifficulty,type Difficulty,type Discovery,validateKnaveLayer,remapKnavePois,knaveLosses,type KnaveLayer,type KnaveContext} from './knaveClassic';
import {detachCapital,hasCentralPoi,preparePoiMove,poiLocatorKey,type PoiLocator,assertPoiEditorNames,poiNameLocators,renamePoiEditorName,PoiMoveError,type EditorNames} from './manualPois';
import {coastalSeaSource,extendCoastalSea,migrateSeas,prepareSeaIdentity,withLegacySeas,type SeaRecord,type SeaChoices} from './seaIdentity';
import {parseWaterHex,prepareWaterGeometry,connectedWaterBody,waterKindAt,WaterEditError,compareWaterHexes,type WaterEdit,type WaterKind} from './manualWater';
import {prepareRegionGeometry,prepareRegionPoiIdentity,RegionEditError,type RegionEdit} from './manualRegions';
import { nextRegionId, prepareRegionSplits, regionNumber, type SplitRegionNumber } from './regionSplit';
import {prepareEditedRiverCrossings,validateEditedRiverDeltas,knownRiverEdgeFullness,manualDeltaMaximum} from './manualRiverDependencies';
import {buildManualRiverNetwork,solveManualRiverPath, type RiverEditingGeometry} from './manualRiverGeometry';
import {reserveGeneratedRiverIds,prepareRiverEdit,validateEditedRiverNetwork,rebuildRiverWaterSectors,rebuildRiverRegionSectors,validateRegionRiverHeights,resolveRiverFeatureEdits,type RiverEdit,type FeatureEdit,emptyRiverFeatures, migrateRiverEditing, validateRiverCounter, validateRiverFeatures, type RiverFeatures, type FeatureEligibility, type RiverEditContext, type EditableRiver} from './manualRivers';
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
import {VttHeroCardFiles, VttHeroCardPanel} from './VttHeroCards';
import {createRosterPanel, type RosterView} from './vttRosterPanel.mjs';
import type {InventoryRow} from '../scripts/vtt-preview/inventory-ui.mjs';
import {VttReferenceLibrary} from './VttReferenceLibrary';
import {FieldAccess,CardSearch,cardMime} from './VttPlaceFields';
import VttPlaceDescription from './VttPlaceDescription';
import {VttRouteJournal, type RouteTurn} from './VttRouteJournal';
import {emptyReferenceLibrary, exportReferenceTables, readReferenceTablesFile,
  type ReferenceLibrary, type ReferenceTablesFile} from '../scripts/vtt-static/reference-library.mjs';
import type {HeroCard} from './vttHeroCards';
import type {HeroAssignments, HeroPlayer} from './vttHeroAccess';
import {isPlayerArchive, playerArchiveFrame, readPlayerArchive, type PlayerArchive} from './vttPlayerArchive';
import {createRoomArtwork, type RoomArtwork} from './rendering/vttMapArtwork';
import {ColorHexGrid} from './rendering/ColorHexGrid';
import {forestFamily} from './rendering/forestStyle';
import { MANUAL_BIOMES, manualBiome, type ManualBiomeId } from './rendering/manualBiomes';
import {terrainNames} from './rendering/terrainNames';
import { createMapPng, prepareRasterSnapshot, PngExportError, type PngExportFailure } from './rendering/mapPng';
import { WATER_PALETTE } from './rendering/terrainStyle';
import { validateKingdomLayers } from './modes/persistence';
import { findKingdomOrigin, kingdomHexes, kingdomKeys, connectionPath, distance, type Kingdom, type GenerationMode } from './modes/kingdoms';
import { modeRegionSize, REGION_SIZE_CATEGORY_RANGES, rollRegionSizeInCategory } from './modes/regionSize';
import { MYTHIC_POI, mythicPoiChoices, allocateKingdomPoi, type MythicPoi } from './modes/pointsOfInterest';
import { createObstacles, pairKey, type Obstacle } from './modes/obstacles';
import {prepareObstacleEdit,migrateLegacyObstacles,normalizeObstacleCounter,type ObstacleEdit,type EditableObstacle} from './manualObstacles';
import { kingdomBoundary } from './modes/kingdomBoundaries';
import { createGenerationLogger, type GenerationEvent } from './generationDiagnostics';
import { solveRiverNetwork, validateRiverNetwork, minimumLakeHexes, isFullness } from './riverModel/core';
import { buildRegionRiverNetwork } from './riverModel/generation';
import { completeRegionRiverEnds } from './riverModel/regionCompletion';
import { type ReactNode, type ChangeEvent, type CSSProperties, type KeyboardEvent, type MouseEvent, type WheelEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  getOutgoingConnectorFullnessFromEndpoint,
  type RiverFullness
} from './riverFullness';
import { chooseRiverCrossingKind, type RiverCrossingKind } from './riverCrossings';
import { hasRiverRapids } from './riverRapids';
import { hasRiverWaterfall } from './riverWaterfalls';
import { getOnlyOutgoingRiversPreferredHeight } from './biomeHeight';
import { DEFAULT_TOPONYM_MODEL, isToponymRegistry, synchronizeToponyms, renameToponym, rerollToponym, type ToponymEntity, type ToponymRegistry, type ToponymModelId, type ToponymKind } from './toponyms';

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
type VttRoomSnapshot = {calendar?: VttCalendar; timedEffects?: VttTimedEffect[]; weather?: VttWeatherState; visibilityMode?: VttVisibilityMode; schema: 1; position: AxialHex | null; revision: number; rotated: boolean; mapMode: string; history: string[]; mapVersion?: string; recovery?: Record<string, unknown>; backupSeal?: string};
type VttRestorePolicy = 'replace-all' | 'keep-newer';
type VttDetachedRecord = {kind: string; key: string; value: string | {ru: string; en: string}; pointIds?: string[]};
type VttMasterDocument = {snapshot: VttRoomSnapshot; save?: HexcrawlSaveData; detachedRecords?: VttDetachedRecord[]};
type VttMasterSave = {version: 1; masterKey: string; snapshot: VttRoomSnapshot};

function confirmedVttSnapshot({position, revision, rotated, mapMode, history, visibilityMode, calendar, timedEffects, weather}: Omit<VttRoomSnapshot, 'schema'>): VttRoomSnapshot {
  return {schema:1, position, revision, rotated, mapMode, history, visibilityMode, ...(calendar && {calendar}),
    ...(timedEffects && {timedEffects}), ...(weather && {weather})};
}

function isVttSnapshot(value: unknown): value is VttRoomSnapshot {
  return isRecord(value) && value.schema === 1 &&
    (value.position === null || (isRecord(value.position) &&
      Number.isSafeInteger(value.position.q) && Number.isSafeInteger(value.position.r))) &&
    typeof value.revision === 'number' && Number.isSafeInteger(value.revision) && value.revision >= 0 &&
    typeof value.rotated === 'boolean' && typeof value.mapMode === 'string' &&
    ['classic', 'knave', 'crows', 'mythic'].includes(value.mapMode) &&
    (value.visibilityMode === undefined || value.visibilityMode === 'current' || value.visibilityMode === 'remembered') &&
    (value.calendar === undefined || Boolean(readVttCalendar(value.calendar))) &&
    (value.timedEffects === undefined || Boolean(readVttTimedEffects(value.timedEffects))) &&
    (value.weather === undefined || isVttWeatherState(value.weather)) &&
    Array.isArray(value.history) && value.history.every(key => typeof key === 'string');
}

function isVttMasterSave(value: unknown): value is VttMasterSave {
  return isRecord(value) && value.version === 1 && typeof value.masterKey === 'string' &&
    /^[A-Za-z0-9_-]{32}$/.test(value.masterKey) && isVttSnapshot(value.snapshot) &&
    (value.snapshot.recovery === undefined || (isRecord(value.snapshot.recovery) && value.snapshot.recovery.version === 1 &&
      typeof value.snapshot.backupSeal === 'string' && /^[0-9a-f]{64}$/.test(value.snapshot.backupSeal)));
}

type HexcrawlSaveData = OneMileArchive & {
  schema: 'hexcrawl-map';
  version: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 15 | 16;
  generation?: GenerationState;
  referenceTables?: ReferenceTablesFile;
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
    vttPoiDescriptionsById?: Record<string, string>;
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
const EXPORT_FILE_PREFIX = 'hexcrawl-map';

const SVG_EXPORT_STYLES = `
  svg { --water-color: #3ea2ff; background: #0c1423; }
  .hex { stroke:#617187; stroke-width:1; }
  .hex.center { stroke:#707f96; }
  .hex.candidate { fill:#4f5f72; stroke:#7f8ea3; cursor:pointer; stroke-dasharray:2 2; }
  .click-prompt-label { fill:#fff7bf; stroke:#0c1423; stroke-width:3px; paint-order:stroke; font-size:12px; font-weight:800; pointer-events:none; }
  .hex.start-candidate { stroke:#f7dc6f; stroke-width:2; }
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

function getBiomeLabel(biomeId: BiomeId, language: Language): string {
  return terrainNames[biomeId][language];
}

function getPoiSvgHref(kind?: CentralPoiKind | PoiKind | WaterPoiKind, water = false): string {
  if (kind && kind in MYTHIC_POI) kind = MYTHIC_POI[kind as MythicPoi].icon as PoiKind;
  return kind ? `/poi/v2/${water ? 'water' : 'land'}/${kind}.svg` : '/poi/v2/unknown.svg';
}

function translateCoastNotice(message: string, language: Language): string {
  return message;
}

const AUTOMATIC_BIOMES: Record<AutomaticBiomeId, Biome> = {
  plain_deciduous_forest: { id: 'plain_deciduous_forest', label: terrainNames.plain_deciduous_forest.ru, color: '#7AAD43', primaryEmoji: '🌳', secondaryEmojis: [], wildWeight: 20, settledWeight: 11, heightLevel: 1 },
  plain_mixed_forest: { id: 'plain_mixed_forest', label: terrainNames.plain_mixed_forest.ru, color: '#4F8A3B', primaryEmoji: '🌳', secondaryEmojis: ['🌲'], wildWeight: 12, settledWeight: 5, heightLevel: 1 },
  plain_coniferous_forest: { id: 'plain_coniferous_forest', label: terrainNames.plain_coniferous_forest.ru, color: '#2F7621', primaryEmoji: '🌲', secondaryEmojis: [], wildWeight: 6, settledWeight: 1, heightLevel: 1 },
  deciduous_forested_hills: { id: 'deciduous_forested_hills', label: terrainNames.deciduous_forested_hills.ru, color: '#8EBD52', primaryEmoji: '〰️', secondaryEmojis: ['🌳'], wildWeight: 7, settledWeight: 10, heightLevel: 2 },
  mixed_forested_hills: { id: 'mixed_forested_hills', label: terrainNames.mixed_forested_hills.ru, color: '#74A33A', primaryEmoji: '〰️', secondaryEmojis: ['🌳', '🌲'], wildWeight: 5, settledWeight: 2, heightLevel: 2 },
  coniferous_forested_hills: { id: 'coniferous_forested_hills', label: terrainNames.coniferous_forested_hills.ru, color: '#488A21', primaryEmoji: '〰️', secondaryEmojis: ['🌲'], wildWeight: 4, settledWeight: 1, heightLevel: 2 },
  open_hills: { id: 'open_hills', label: terrainNames.open_hills.ru, color: '#C3D263', primaryEmoji: '〰️', secondaryEmojis: [], wildWeight: 6, settledWeight: 9, heightLevel: 2 },
  coniferous_mountain_forest: { id: 'coniferous_mountain_forest', label: terrainNames.coniferous_mountain_forest.ru, color: '#667621', primaryEmoji: '⛰', secondaryEmojis: ['🌲'], wildWeight: 4, settledWeight: 0, heightLevel: 3 },
  mixed_mountain_forest: { id: 'mixed_mountain_forest', label: terrainNames.mixed_mountain_forest.ru, color: '#74852B', primaryEmoji: '⛰', secondaryEmojis: ['🌳', '🌲'], wildWeight: 3, settledWeight: 0, heightLevel: 3 },
  deciduous_mountain_forest: { id: 'deciduous_mountain_forest', label: terrainNames.deciduous_mountain_forest.ru, color: '#879233', primaryEmoji: '⛰', secondaryEmojis: ['🌳'], wildWeight: 1, settledWeight: 0, heightLevel: 3 },
  mountains: { id: 'mountains', label: terrainNames.mountains.ru, color: '#B28000', primaryEmoji: '⛰', secondaryEmojis: [], wildWeight: 2, settledWeight: 0, heightLevel: 3 },
  open_plains: { id: 'open_plains', label: terrainNames.open_plains.ru, color: '#C8EE8C', primaryEmoji: '🌱', secondaryEmojis: [], wildWeight: 14, settledWeight: 32, heightLevel: 1 },
  swamp_forest: { id: 'swamp_forest', label: terrainNames.swamp_forest.ru, color: '#ADDEA5', primaryEmoji: '💧', secondaryEmojis: ['🌳'], wildWeight: 3, settledWeight: 0, heightLevel: 1 },
  swamp: { id: 'swamp', label: terrainNames.swamp.ru, color: '#84CE94', primaryEmoji: '💧', secondaryEmojis: ['🌱'], wildWeight: 4, settledWeight: 0, heightLevel: 1 },
  hilly_woodland: { id: 'hilly_woodland', label: terrainNames.hilly_woodland.ru, color: '#D7F796', primaryEmoji: '〰️', secondaryEmojis: ['🌱', '🌳'], wildWeight: 2, settledWeight: 2, heightLevel: 2 },
  mountain_woodland: { id: 'mountain_woodland', label: terrainNames.mountain_woodland.ru, color: '#577621', primaryEmoji: '⛰', secondaryEmojis: ['🌱', '🌲'], wildWeight: 1, settledWeight: 0, heightLevel: 3 },
  deciduous_woodland: { id: 'deciduous_woodland', label: terrainNames.deciduous_woodland.ru, color: '#879253', primaryEmoji: '🌱', secondaryEmojis: ['🌳'], wildWeight: 3, settledWeight: 19, heightLevel: 1 },
  mixed_woodland: { id: 'mixed_woodland', label: terrainNames.mixed_woodland.ru, color: '#4F9E45', primaryEmoji: '🌱', secondaryEmojis: ['🌳', '🌲'], wildWeight: 1, settledWeight: 7, heightLevel: 1 },
  coniferous_woodland: { id: 'coniferous_woodland', label: terrainNames.coniferous_woodland.ru, color: '#488A40', primaryEmoji: '🌱', secondaryEmojis: ['🌲'], wildWeight: 1, settledWeight: 1, heightLevel: 1 },
  semi_desert: { id: 'semi_desert', label: terrainNames.semi_desert.ru, color: '#E7F79C', primaryEmoji: '🪨', secondaryEmojis: ['🌱'], wildWeight: 1, settledWeight: 0, heightLevel: 1 },
  dead_forest: { id: 'dead_forest', label: terrainNames.dead_forest.ru, color: '#8D8D8D', primaryEmoji: '🪾', secondaryEmojis: [], wildWeight: 1, settledWeight: 0, heightLevel: 1 },
  dead_woodland: { id: 'dead_woodland', label: terrainNames.dead_woodland.ru, color: '#999999', primaryEmoji: '🌾', secondaryEmojis: ['🪾'], wildWeight: 1, settledWeight: 0, heightLevel: 1 },
  dead_forested_hills: { id: 'dead_forested_hills', label: terrainNames.dead_forested_hills.ru, color: '#919191', primaryEmoji: '〰️', secondaryEmojis: ['🪾'], wildWeight: 1, settledWeight: 0, heightLevel: 2 },
  dead_mountain_forest: { id: 'dead_mountain_forest', label: terrainNames.dead_mountain_forest.ru, color: '#828282', primaryEmoji: '⛰', secondaryEmojis: ['🪾'], wildWeight: 1, settledWeight: 0, heightLevel: 3 }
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
const CLICK_PROMPT_INTERVAL_MS = 5000;
const START_PROMPT_HEX_SCALE = 1.45;
const START_PROMPT_HEX_PADDING = HEX_SIZE * (START_PROMPT_HEX_SCALE - 1);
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
  if (data.referenceTables !== undefined) {
    try {
      if (readReferenceTablesFile(data.referenceTables).cards.length) throw Error('Cards belong to a separate file');
    } catch {
      throw new SaveValidationError('referenceTables', 'invalid reference tables');
    }
  }
  if (data.map.vttPoiSourceIds !== undefined) {
    const ids = data.map.vttPoiSourceIds;
    const live = poiNameLocators({regions:data.map.regions, waterPoiByKey:new Map(Object.entries(data.map.waterPoiByHexKey??{}))});
    if (!isRecord(ids) || Array.isArray(ids) || Object.entries(ids).some(([key, id]) =>
      !live.has(key) || typeof id !== 'string' || !vttPoiSourceIdPattern.test(id)) ||
      new Set(Object.values(ids)).size !== Object.keys(ids).length) {
      throw new SaveValidationError('map.vttPoiSourceIds', 'invalid or missing point identity');
    }
  }
  if (data.map.vttPoiDescriptionsById !== undefined) {
    const descriptions = data.map.vttPoiDescriptionsById;
    const sourceIds = new Set(Object.values(data.map.vttPoiSourceIds ?? {}));
    if (!isRecord(descriptions) || Array.isArray(descriptions) || Object.entries(descriptions).some(([id, text]) =>
      !sourceIds.has(id) || typeof text !== 'string')) {
      throw new SaveValidationError('map.vttPoiDescriptionsById', 'invalid place description or missing point identity');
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
  if(oneMileEnabled)try{validateImportedOneMile(data);}catch(error){throw new SaveValidationError('map.physicalGrid',error instanceof Error?error.message:'invalid physical grid');}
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
function withoutDeletedExteriorRivers(checkpoint: GenerationCheckpoint, current: MapSnapshot): GenerationCheckpoint {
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
  // A previously confirmed deletion still applies when a later generated
  // reach uses the old vertices. Otherwise, an absent ID can indicate a merge.
  const confirmedDeleted = new Set(checkpoint.deletedExteriorRiverIds);
  const removed = deleted.filter(river => river.vertexPath.every(vertex =>
    (confirmedDeleted.has(river.id) || !liveVertices.has(vertex.key)) && checkpointOwners.get(vertex.key)?.size === 1));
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
    deletedExteriorRiverIds: [...new Set([...confirmedDeleted, ...ids])],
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
 const usedEdges = new Set(edges.map(edge => edge.id));
 for (const arm of arms) {
  const path = arm.vertexPath;
  if (!nodes.has(path[0].key)) throw Error('GEO2 invalid_delta_terminal');
  for (let index = 1; index < path.length; index += 1) {
   const from = path[index - 1], to = path[index], key = edgeKey(from, to);
   const fullness = knownRiverEdgeFullness(arm, key);
   const owner = arm.sectors.find(sector => sector.edgeKeys.includes(key))?.assignedRegionId ?? arm.regionId;
   const region = map.regions.find(candidate => candidate.id === owner);
   if (!region || !fullness || usedEdges.has(key)) throw Error('GEO2 invalid_delta_terminal');
   const kind = index === path.length - 1 ? 'sea' : 'continuation';
   const prior = nodes.get(to.key);
   if (prior && prior.kind !== kind) throw Error('GEO2 conflicting_delta_terminal');
   nodes.set(to.key, {id: to.key, kind});
   usedEdges.add(key);
   edges.push({id: key, from: from.key, to: to.key, regionId: owner, height: region.heightLevel, fullness: fullness as RiverFullness});
  }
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

// A path may be drawn over an existing lake. New lakes still avoid paths.
function retainedLakeProtection(protection:SmallLakeProtection):SmallLakeProtection{
 return {...protection,roads:[]};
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
 const retainedProtection=retainedLakeProtection(protection);
 const retained=existing.filter(lake=>{
  const {conflict}=prepareSmallLakeShore(lake,origin,retainedProtection);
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
  verifyRiverRule((׭��kh��춻�q�^u={position.y - 8}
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
              {!vttPlay && clickPromptPosition && <text x={clickPromptPosition.x} y={clickPromptPosition.y}
                textAnchor="middle" dominantBaseline="central" className="click-prompt-label"
                data-hex-key={clickPromptHex?.key} data-editor-only="candidate">Click Me!</text>}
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
                return <g key={`poi-${hex.key}`} data-engraved-poi={hex.key} data-legend-label={title} pointerEvents="none"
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
    crowsActive, crowsSettlements, biomeOverrideByHexKey, candidateBoundaryDebugByRegion, clickPromptHex, clickPromptPosition, coarseTerrain, coarseTextures, coastalGrowthEnabled, seaFrontier, debugRivers, debugVerticesByRegion, hexTerrainByKey, isMapRotated, kingdoms, lakeVerticesDebug, language, mapHexClickRef, mapRotationTransform, metadataMap, obstacles, positionedHexes, regions, renderDetails, renderedCrossings, riverDirectionArrows, riverGraphsByRegion, riverOffset, riverRapidMarks, riverSegments, riverPaint, roadPaint, riverWaterfalls, rivers, roadSegments, debugRivers ? selectedRegion : undefined, showHexCoordinates, vttObjectVisibility, vttPlay, vttPreview, waterPoiByKey
  ]);

  useEffect(() => {
    const viewport = mapViewportRef.current, svg = mapSvgRef.current, canvas = mapMotionCanvasRef.current;
    if (fineActive || !viewport || !svg || !canvas || !renderDetails || positionedHexes.hexes.length < 600) return;
    if (vttAsPlayer) return;
    return installViewportRasterCache({ viewport, svg, canvas, scale: () => mapScaleRef.current, rotated: isMapRotated, originalHeight: positionedHexes.height, snapshot: source => prepareRasterSnapshot(source, SVG_EXPORT_STYLES), onNavigate: beginMapNavigation });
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
  const vttNeedsStart = vttPlay && vttReady && !vttAsPlayer && vttView?.position === null;
  const vttStartRequest = vttNeedsStart && !vttStartDeferred && vttTab === 'hexcrawl';
  useEffect(() => {
    if (vttNeedsStart) setIsSidePanelCollapsed(false);
  }, [vttNeedsStart]);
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
        const response = await fetchVttRoom(url, {headers: {authorization: 'Bearer ' + vttKey}, cache: 'no-store',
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
    clearVttStart();
    setVttPreviewRequested(!vttPreviewRequested);
    setVttProjection(undefined);
    setVttProjectionError(false);
    setVttRouteMode(false);
    setVttRelocation(undefined);
    setVttSelectionMode(false);
    clearVttSelection();
  };

  const confirmedVtt = vttMapOutdated ? undefined : vttView ?? vttOffline;
  const vttParty = confirmedVtt?.position;
  const rosterToggleHost = useRef<HTMLSpanElement>(null);
  const rosterHost = useRef<HTMLDivElement>(null);
  const rosterPanel = useRef<ReturnType<typeof createRosterPanel>>();
  const rosterSend = useRef(sendVttAction);
  rosterSend.current = sendVttAction;
  const showRoster = Boolean(staticVtt && !vttAsPlayer && vttReady && vttParty && vttView?.roster);
  useEffect(() => {
    if (!showRoster || !rosterToggleHost.current || !rosterHost.current) return;
    const panel = createRosterPanel(rosterToggleHost.current, rosterHost.current,
      ({kind,...action}) => rosterSend.current(kind, action), language);
    rosterPanel.current = panel;
    return () => {panel.dispose(); rosterPanel.current = undefined;};
  }, [showRoster, language, vttKey]);
  useEffect(() => {
    if (showRoster && vttView?.roster) rosterPanel.current?.update({
      roster:vttView.roster, cards:vttView.heroCards ?? [], disabled:vttCommandBusy
    });
  }, [showRoster, vttView?.roster, vttView?.heroCards, vttCommandBusy, language, vttKey]);
  const vttPartyHex = !fineActive && vttParty && positionedHexes.hexes.find(h =>
    h.kind !== 'candidate' && h.key === hexKey(vttParty));
  const vttDirections = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]] as const;
  useEffect(()=>{
    if(!bridgeJourney||!vttPlay||!vttPartyHex)return;
    // Keep the example's two route endpoints visible on rotation. Leave normal campaigns and vertical keyboard resizes alone.
    let width=window.innerWidth;
    const center=()=>{
      const vp=mapViewportRef.current;
      const marker=vp?.querySelector('[data-vtt-party]')?.getBoundingClientRect();
      if(!vp||!marker)return;
      const rect=vp.getBoundingClientRect();
      const mobile=width<=900;
      const tabTop=vp.parentElement?.querySelector('.vtt-panel-header')?.getBoundingClientRect().top;
      const bottom=mobile&&tabTop&&tabTop>rect.top?Math.min(tabTop,rect.bottom):rect.bottom;
      const targetX=rect.left+rect.width*(width < 480 ? .40 : .46);
      const targetY=rect.top+(bottom-rect.top)*(mobile ? .73 : .61);
      vp.scrollLeft+=marker.left+marker.width/2-targetX;
      vp.scrollTop+=marker.top+marker.height/2-targetY;
    };
    let frame=requestAnimationFrame(center);
    const rotate=()=>{
      if(width===window.innerWidth)return;
      width=window.innerWidth;
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(center);
    };
    window.addEventListener('resize',rotate);
    return ()=>{window.removeEventListener('resize',rotate);cancelAnimationFrame(frame)};
  },[vttKey,vttPlay,!!vttPartyHex]);
  const observedParty = useRef<{key: string; position: AxialHex; revision: number}>();
  const confirmedPosition = vttView?.position && hexKey(vttView.position);
  const latestTravel = useRef({travel, confirmedRevision:vttView?.revision});
  latestTravel.current = {travel, confirmedRevision:vttView?.revision};
  useLayoutEffect(() => {
    const {travel, confirmedRevision} = latestTravel.current;
    if (!vttPlay || !vttReady || vttAsPlayer || !vttKey || !confirmedPosition || confirmedRevision === undefined) {
      observedParty.current = undefined;
      setVttPlayback(undefined);
      return;
    }
    const previous = observedParty.current;
    const [q, r] = confirmedPosition.split(',').map(Number);
    observedParty.current = {key:vttKey, position:{q,r}, revision:confirmedRevision};
    if (!previous || previous.key !== vttKey || !travel ||
        previous.revision >= travel.revision || hexKey(previous.position) !== hexKey(travel.from) ||
        travel.steps.length < 2 || !travel.steps.every(direction => vttDirections[direction])) {
      setVttPlayback(undefined);
      return;
    }
    const {revision, steps, visibilityFrames} = travel;
    let position = travel.from;
    let step = 0;
    let timer: ReturnType<typeof setTimeout>;
    setVttPlayback({position, revision, step, visibilityFrames});
    const advance = () => {
      const direction = steps[step];
      if (direction === undefined) {
        setVttPlayback(undefined);
        return;
      }
      const [dq, dr] = vttDirections[direction];
      position = {q:position.q + dq, r:position.r + dr};
      setVttPlayback({position, revision, step, visibilityFrames});
      timer = setTimeout(() => {
        setVttPlayback({position, revision, step:++step, visibilityFrames});
        timer = setTimeout(advance, 40);
      }, 270);
    };
    timer = setTimeout(advance, 40);
    return () => clearTimeout(timer);
  }, [vttPlay, vttReady, vttAsPlayer, vttKey, confirmedPosition, travelId]);
  const playbackHex = playingFrame
    ? positionedHexes.hexes.find(hex => hex.kind !== 'candidate' && hex.key === hexKey(playingFrame.position))
    : undefined;
  const displayedPartyHex = playbackHex || vttPartyHex;
  const vttRoute = vttView?.proposedRoute ?? (vttView?.proposal != null ? [vttView.proposal] : []);
  const plan = vttPlay && !vttAsPlayer && vttView?.expedition?.day && vttRoute.length ? vttView.expedition : undefined;
  const forecast = plan && partyPace(plan);
  const cutoff = plan && forecast?.day?.excess ? reachablePrefix(plan,forecast.auto) : vttRoute.length;
  const canHurry = plan && forecast?.day?.excess && plan.day?.manualRange===null && !travelDay(plan,forecast.auto,3).excess;
  const vttRouteEnd = vttView?.position ? vttRoute.reduce(({q, r}, direction) => {
    const [dq, dr] = vttDirections[direction];
    return {q: q + dq, r: r + dr};
  }, vttView.position) : undefined;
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
  const vttPartyHasPoi = Boolean(displayedPartyHex && vttView?.pois?.some(point => hexKey(point) === displayedPartyHex.key));
  const relocationHex = vttRelocation && positionedHexes.hexes.find(hex =>
    hex.kind !== 'candidate' && hex.key === hexKey(vttRelocation.position));
  const pickExistingVttHex = (event: MouseEvent<HTMLDivElement>): AxialHex | undefined => {
    if (riverDraftGesture.current?.moved) return;
    const hits = document.elementsFromPoint(event.clientX, event.clientY);
    const polygon = hits.find(element => element.matches('polygon.hex:not(.candidate)[data-hex-key]'));
    const target = polygon?.getAttribute('data-hex-key');
    const hex = positionedHexes.hexes.find(cell => cell.kind !== 'candidate' && cell.key === target);
    return hex && {q: hex.q, r: hex.r};
  };
  const selectVttRelocation = (event: MouseEvent<HTMLDivElement>) => {
    if (!vttView || !vttReady || vttCommandBusy) return;
    const position = pickExistingVttHex(event);
    if (position) setVttRelocation({position, revision: vttView.revision});
  };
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
  const baseVttPlayerLink = vttPreview && vttView?.playerPath
    ? vttView.playerUrl ?? new URL(vttView.playerPath, vttPreview.url).href
    : undefined;
  const vttPlayerLink = (() => {
    if (!baseVttPlayerLink || !staticVtt || vttView?.mapMode !== 'crows' || language !== 'en') return baseVttPlayerLink;
    const url = new URL(baseVttPlayerLink);
    url.searchParams.set('lang','en');
    return url.href;
  })();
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
  const selectedVttFields = selectedVttPoint?.fields ?? {};
  const [vttPointReference, setVttPointReference] = useState<{key: string; id: string}>();
  const pointPlayers = staticVtt ? vttView?.heroPlayers ?? [] : [];
  const pointLocked = !vttReady || vttCommandBusy;
  const pointRu = language === 'ru';
  const dropPoint = (event: React.DragEvent) => {
    if (!staticVtt || !vttPlay || vttAsPlayer || pointLocked || vttTab!=='reference' ||
      !event.dataTransfer.types.includes(cardMime)) return;
    const hex = document.elementsFromPoint(event.clientX,event.clientY)
      .find(node=>node.matches('polygon.hex:not(.candidate)[data-hex-key]'));
    const coord = hex?.getAttribute('data-hex-key');
    if (!coord) return;
    const marker = mapSvgRef.current?.querySelector<SVGGElement>(`[data-engraved-poi="${coord}"]`);
    const key = marker?.dataset.vttPoiTarget;
    const point = key && vttView?.pois?.find(p=>p.visibilityKey===key);
    if (!point || !point.noteId || !marker) return;
    event.preventDefault();
    event.dataTransfer.dropEffect='link';
    return {key,marker,noteId:point.noteId};
  };
  const dropMarker = useRef<SVGGElement>();
  const clearDrop = () => {
    dropMarker.current?.classList.remove('place-drop');
    dropMarker.current=undefined;
  };
  const standardWidgetsHost = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = standardWidgetsHost.current, map = mapViewportRef.current;
    if (!vttPlay || !host || !map) return;
    const settings = workspaceRoot.current?.querySelector<HTMLElement>('[data-vtt-section="widgets"]');
    const widgets = mountStandardMapWidgets(host,map,language,settings,vttAsPlayer ? [] : ['effects']);
    widgets.useProfile(vttAsPlayer ? 'preview' : 'author');
    return () => widgets.dispose();
  }, [vttPlay,vttAsPlayer,vttReady,language]);
  const shownVttCalendar = !vttAsPlayer && pendingCalendar && pendingCalendar.key === vttKey
    ? pendingCalendar.calendar : readVttCalendar(vttAsPlayer ? playerProjection?.calendar : confirmedVtt?.calendar);
  const calendarLabels = VTT_CALENDAR_LABELS[language];
  const vttWeather = confirmedVtt?.weather;
  const projectedWeather = playerProjection?.weather;
  const weatherLabel = language === 'ru' ? 'Погода' : 'Weather';
  const weatherBusy = !vttReady || vttCommandBusy;
  const calendarParts = visibleVttCalendarParts(shownVttCalendar);
  const weatherParts = visibleVttWeatherParts(vttWeather);
  const weatherOnMap = vttAsPlayer ? projectedWeather : vttWeather?.enabled ? vttWeather.current : undefined;
  const vttTabs = staticVtt && !vttAsPlayer;
  const showVttPanelTabs = vttTabs && vttPlay && Boolean(vttKey || vttOffline);
  const sidePanelToggle = (
    <button
      type="button"
      className="side-panel-toggle"
      data-workspace-controls
      onClick={() => {
        restorePanelAnchor.current = workspacePanel.current?.anchor();
        setIsSidePanelCollapsed(value => !value);
      }}
      aria-expanded={!isSidePanelCollapsed}
      aria-controls="side-panel-controls side-panel-info"
      aria-label={sidePanelToggleLabel}
      title={isSidePanelCollapsed ? sidePanelToggleLabel : sidePanelToggleLabel + ' · ' + panelLabels.drag}
    >
      <span className="side-panel-toggle__desktop" aria-hidden="true">{isSidePanelCollapsed === (workspaceSide === 'left') ? '›' : '‹'}</span>
      <span className="side-panel-toggle__mobile" aria-hidden="true">{isSidePanelCollapsed ? '⌃' : '⌄'}</span>
      <span className="visually-hidden">{sidePanelToggleLabel}</span>
    </button>
  );
  const vttTabPanel = (tab: VttTab) => ({
    className: 'vtt-tab-panel',
    id: 'vtt-panel-' + tab,
    ...(vttTabs && {role: 'tabpanel', 'aria-labelledby': 'vtt-tab-' + tab, hidden: vttTab !== tab}),
  });
  const vttControls = vttPlay && (vttKey || vttOffline) && (
    <section className="control-block vtt-game-controls" aria-label={language === 'ru' ? 'Игра Hexcrawl' : 'Hexcrawl game'}>
      {confirmedVtt && <output hidden data-vtt-position>{vttParty ? hexKey(vttParty) : '—'}</output>}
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
      <div {...vttTabPanel('hexcrawl')}>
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
      {vttReady && !vttAsPlayer && <section className="vtt-panel-section" data-vtt-section="movement">
        <h3>{language === 'ru' ? 'Перемещение' : 'Movement'}</h3>
      {vttView?.position === null && !vttAsPlayer && <div className="control-block" data-vtt-start>
        {!vttStartDeferred ? <>
          <p role="status">{vttStartHex
            ? (language === 'ru' ? 'Стартовый гекс: ' : 'Starting hex: ') + hexKey(vttStartHex)
            : (language === 'ru' ? 'Выберите стартовый гекс на карте.' : 'Select a starting hex on the map.')}</p>
          <div className="controls">
            <button type="button" data-vtt-start-confirm hidden={!vttStartHex} disabled={!vttReady || !vttStartHex || vttCommandBusy}
              onClick={async () => {
                if (vttStartHex && await sendVttAction('place-party', {position:vttStartHex})) clearVttStart();
              }}>{language === 'ru' ? 'Начать здесь' : 'Start here'}</button>
            <button type="button" className="secondary" data-vtt-start-cancel disabled={vttCommandBusy} onClick={() => {
              setVttStartChoice(undefined);
              setVttStartDeferred(true);
            }}>
              {calendarLabels.defer}
            </button>
          </div>
        </> : <button type="button" data-vtt-start-pick disabled={!vttReady || vttCommandBusy} onClick={() => {
          setVttSelectionMode(false);
          clearVttSelection();
          setVttStartDeferred(false);
        }}>{language === 'ru' ? 'Выбрать стартовый гекс' : 'Choose starting hex'}</button>}
      </div>}
      {vttParty && <><div className="controls"><button type="button" className="secondary" data-vtt-movement aria-pressed={vttRouteMode} disabled={!vttReady || !vttParty || vttAsPlayer}
        onClick={() => {
          setVttRouteMode(active => !active);
          setVttRelocation(undefined);
          setVttSelectionMode(false);
          clearVttSelection();
        }}>{language === 'ru' ? 'Маршрут' : 'Route'}</button>
      <button type="button" className="secondary" data-vtt-relocate aria-pressed={vttRelocation !== undefined}
        disabled={!vttReady || !vttParty || vttCommandBusy || vttAsPlayer} onClick={() => {
          setVttRelocation(vttRelocation === undefined ? null : undefined);
          setVttRouteMode(false);
          setVttSelectionMode(false);
          clearVttSelection();
        }}>{language === 'ru' ? 'Перенести отряд' : 'Relocate party'}</button>
        {!vttAsPlayer && vttView?.expedition && <button type="button" className="secondary" data-party-open onClick={()=>openParty()}>{language==='ru'?'Отряд':'Party'} · {vttView.expedition.heroes.filter(h=>!h.away).length}</button>}</div>
      {!vttAsPlayer && vttView?.expedition && vttView.proposal!=null && <Trip j={vttView.expedition} ru={language==='ru'}/>}
      {cutoff<vttRoute.length && plan && <div className="controls" data-today-options>
        {cutoff>0&&<button className="secondary" disabled={vttCommandBusy} onClick={()=>void sendVttAction('propose-route',{route:vttRoute.slice(0,cutoff)})}>
          {language==='ru'?'Оставить ':'Keep first '}{hexes(cutoff,language==='ru')}</button>}
        {canHurry&&<button className="secondary" disabled={vttCommandBusy} onClick={()=>void sendVttAction('expedition',{op:'day',mode:3})}>
          {language==='ru'?'Быстро · EN 6':'Fast · EN 6'}</button>}
      </div>}
      {showRoster && <><span ref={rosterToggleHost}/><div ref={rosterHost}/></>}
      {vttRelocation !== undefined && <div className="control-block" data-vtt-relocation>
        <p role="status">{vttRelocation
          ? vttRelocation.revision === vttView?.revision
            ? (language === 'ru' ? 'Цель: ' : 'Destination: ') + hexKey(vttRelocation.position)
            : (language === 'ru' ? 'Комната изменилась. Выберите гекс заново.' : 'The room changed. Select the hex again.')
          : (language === 'ru' ? 'Выберите гекс на карте.' : 'Select a hex on the map.')}</p>
        <div className="controls">
          <button type="button" data-vtt-relocate-confirm hidden={!relocationHex || vttRelocation?.revision !== vttView?.revision}
            disabled={!vttReady || !relocationHex || !vttRelocation || vttRelocation.revision !== vttView?.revision || vttCommandBusy}
            onClick={async () => {
              if (vttRelocation && await sendVttAction('relocate-party', vttRelocation)) setVttRelocation(undefined);
            }}>{language === 'ru' ? 'Перенести сюда' : 'Relocate here'}</button>
          <button type="button" className="secondary" data-vtt-relocate-cancel disabled={vttCommandBusy}
            onClick={() => setVttRelocation(undefined)}>{language === 'ru' ? 'Отмена' : 'Cancel'}</button>
        </div>
      </div>}
      </>}
      {vttView?.proposal != null && <div className="control-block controls">
        <button type="button" data-vtt-confirm disabled={!!(vttView.expedition?.clock && (vttView.expedition.day ? partyPace(vttView.expedition).day?.excess : vttView.expedition.time && !partyPace(vttView.expedition).speed)) || !vttReady || vttCommandBusy || vttAsPlayer || vttWaitingToConfirm || vttView?.proposal == null}
          onClick={() => void sendVttAction('confirm')}>{language === 'ru' ? 'Подтвердить ход' : 'Confirm move'}</button>
        <button type="button" className="secondary" disabled={!vttReady || vttCommandBusy || vttAsPlayer || vttView?.proposal == null}
          onClick={() => void sendVttAction('cancel')}>{language === 'ru' ? 'Отменить ход' : 'Cancel move'}</button>
      </div>}
      {!vttAsPlayer && vttView?.proposal != null && vttWaitingToConfirm && <p role="status">
        {language === 'ru' ? 'Дождитесь завершения перемещения' : 'Wait for the party to finish moving'}
      </p>}
      {staticVtt && vttPreview && vttKey && vttParty && <VttRouteJournal key={vttKey} language={language}
        origin={vttPreview.url} roomKey={vttKey} lastTurn={vttView?.lastRouteTurn}
        expeditionId={vttView?.routeExpeditionId} archiveCount={vttView?.routeArchiveCount ?? 0}
        partial={vttView?.routeHistoryPartial} knownThrough={vttView?.routeKnownThrough} busy={vttCommandBusy}
        finish={expeditionId => void sendVttAction('finish-route-expedition', {expeditionId})}/>}
      </section>}
      {(vttReady || vttAsPlayer) && <details open className="vtt-panel-section" data-vtt-section="visibility">
        <summary>{language === 'ru' ? 'Видимость' : 'Visibility'}</summary>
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
      <div className="controls">
      <button type="button" className="secondary" data-vtt-player-view aria-pressed={vttAsPlayer}
        disabled={!vttAsPlayer && !vttReady} onClick={toggleVttPlayerView}>
        {vttAsPlayer ? (language === 'ru' ? 'Вернуться к виду мастера' : 'Return to master view')
          : (language === 'ru' ? 'Глазами игроков' : 'Player view')}
      </button>
      {!vttAsPlayer && <button type="button" className="secondary" data-vtt-visibility-select aria-pressed={vttSelectionMode}
        disabled={!vttReady || vttCommandBusy || vttAsPlayer} onClick={() => {
          if (vttNeedsStart) {
            setVttStartChoice(undefined);
            setVttStartDeferred(true);
          }
          setVttSelectionMode(active => !active);
          setVttRelocation(undefined);
          setVttRouteMode(false);
          clearVttSelection();
        }}>{language === 'ru' ? 'Выделить объекты' : 'Select objects'}</button>}
      </div>
      {vttAsPlayer && !playerProjection && <p role="status">{vttProjectionError || !vttReady
        ? (language === 'ru' ? 'Вид игроков недоступен.' : 'Player view unavailable.')
        : (language === 'ru' ? 'Загрузка вида игроков…' : 'Loading player view…')}</p>}
      {vttSelectionMode && <div className="control-block">
        <output data-vtt-selection-count aria-live="polite">{language === 'ru' ? 'Выбрано: ' : 'Selected: '}{vttSelection.length}</output>
        {!!vttSelection.length && <div className="controls">
          <button data-vtt-visibility-show disabled={!vttSelection.length || vttCommandBusy}
            onClick={() => void applyVttSelection('show')}>{language === 'ru' ? 'Показать' : 'Show'}</button>
          <button data-vtt-visibility-hide disabled={!vttSelection.length || vttCommandBusy}
            onClick={() => void applyVttSelection('hide')}>{language === 'ru' ? 'Скрыть' : 'Hide'}</button>
          <button disabled={!vttSelection.length || vttCommandBusy}
            onClick={() => void applyVttSelection('auto')}>{language === 'ru' ? 'Авто' : 'Auto'}</button>
          <button className="secondary" disabled={vttCommandBusy} onClick={clearVttSelection}>{language === 'ru' ? 'Снять выделение' : 'Clear selection'}</button>
        </div>}
      </div>}
      {selectedVttPoint?.noteId && <section key={selectedVttPoint.noteId} className="place-card" data-vtt-point-fields
        aria-label={pointRu ? 'Карточка точки' : 'Point details'}>
        <h3>{selectedVttPoint.label}</h3>
        {(['name','description'] as const).map(field=>{
          const text=selectedVttFields[field];
          if (!text && field==='name') return null;
          return <div key={field}>
            {text && <FieldAccess field={field} ru={pointRu} disabled={pointLocked}
              label={field==='name' ? (pointRu?'Название':'Name') : (pointRu?'Описание':'Description')}
              players={pointPlayers} ids={selectedVttPoint.personalFields?.[field] ?? []}
              all={!!selectedVttPoint.openFields?.includes(field)}
              change={(open,playerId)=>void sendVttAction('set-poi-fields',{
                noteId:selectedVttPoint.noteId,fields:[field],open,...(playerId && {playerId})
              })}/>}
            {field==='name' ? <p>{text}</p> : <VttPlaceDescription description={text}
              language={language} disabled={pointLocked}
              save={description=>sendVttAction('edit-poi-description',{noteId:selectedVttPoint.noteId,description})}/>}
          </div>;
        })}
        {selectedVttPoint.referenceCard && vttKey && <div className="place-link">
          <button type="button" className="secondary" data-vtt-place-open-reference onClick={()=>{
            setVttPointReference({key:vttKey,id:selectedVttPoint.referenceCard!.id});
            setVttTab('reference');
          }}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M3 13L13 3M4 3H13V12"/>
            </svg>
            {selectedVttPoint.referenceCard.title}
          </button>
          <button type="button" className="secondary" disabled={pointLocked} data-place-unlink
            aria-label={pointRu?'Отвязать карточку':'Unlink card'}
            onClick={()=>void sendVttAction('link-poi-reference',{noteId:selectedVttPoint.noteId,cardId:null})}>×</button>
        </div>}
        {staticVtt && !!vttView?.referenceLibrary?.cards.length &&
          <details data-vtt-place-reference key={selectedVttPoint.referenceCard?.id ?? ''}>
            <summary>{selectedVttPoint.referenceCard ? (pointRu?'Сменить карточку':'Change card')
              : (pointRu?'Связать со справочником':'Link reference card')}</summary>
            <CardSearch cards={vttView.referenceLibrary.cards} ru={pointRu} disabled={pointLocked}
              choose={cardId=>void sendVttAction('link-poi-reference',{noteId:selectedVttPoint.noteId,cardId})}/>
          </details>}
      </section>}
      </details>}
      </div>
      {vttTabs && <div {...vttTabPanel('chat')}><div ref={vttChatHost} className="vtt-chat-host"/></div>}
      <div {...vttTabPanel('characters')}>
      {!vttAsPlayer && vttView && <VttHeroCardPanel key={vttKey} cards={vttView.heroCards ?? []} language={language}
        players={vttView.heroPlayers ?? []} assignments={vttView.heroAssignments ?? {}} playerUrl={vttView.playerUrl}
        accessRevision={vttView.heroAccessRevision} sharedControl={staticVtt} journey={vttView.expedition}
        inventory={staticVtt ? {rows:vttView.inventory ?? [], revision:vttView.revision,
          links:(vttView.referenceLibrary?.cards ?? []).filter(card => card.type === 'item')} : undefined}
        inventoryAction={({kind, ...action}) => sendVttAction(kind, action)}
        disabled={!vttReady || vttCommandBusy} action={sendVttAction}/>}
      </div>
      {vttTabs && <div {...vttTabPanel('reference')}>
        {vttView && <VttReferenceLibrary players={pointPlayers} key={vttKey} language={language}
          library={vttView.referenceLibrary ?? emptyReferenceLibrary()}
          requestedCard={vttPointReference?.key === vttKey ? vttPointReference : undefined}
          disabled={!vttReady || vttCommandBusy}
          onAction={({kind, ...action}) => sendVttAction(kind, action)} download={downloadBlob}/>}
      </div>}
      <div {...vttTabPanel('settings')}>
      {vttReady && !vttAsPlayer && <details open className="vtt-panel-section" data-vtt-section="access">
        <summary>{language === 'ru' ? 'Доступ игроков' : 'Player access'}</summary>
        {vttPlayerLink && <a className="vtt-game-controls__invite" href={vttPlayerLink} target="_blank" rel="noopener noreferrer">
          {language === 'ru' ? 'Ссылка игроков' : 'Player link'}
        </a>}
        {vttView && <div className="control-block controls">
          <button type="button" className="secondary" disabled={vttCommandBusy}
            onClick={() => void sendVttAction('rotate-player-link', {expectedPlayerPath: vttView.playerPath})}>
            {language === 'ru' ? (vttView.playerPath ? 'Обновить ссылку' : 'Открыть доступ') : (vttView.playerPath ? 'Renew link' : 'Open access')}
          </button>
          {vttView.playerPath && <button type="button" className="secondary" disabled={vttCommandBusy}
            onClick={() => void sendVttAction('close-player-access', {expectedPlayerPath: vttView.playerPath})}>
            {language === 'ru' ? 'Закрыть доступ' : 'Close access'}
          </button>}
        </div>}
      </details>}
      {vttReady && !vttAsPlayer && <details open className="vtt-panel-section" data-vtt-section="widgets">
        <summary>{language === 'ru' ? 'Виджеты' : 'Widgets'}</summary>
        {vttView?.expedition && <PartySettings j={vttView.expedition} ru={language==='ru'} disabled={vttCommandBusy} send={a=>sendVttAction('expedition',a)}/>}
        <fieldset className="vtt-calendar-settings vtt-widget-settings-row">
          <legend>{calendarLabels.calendar}</legend>
          {VTT_CALENDAR_PARTS.map(part => <label key={part}>
            <input type="checkbox" checked={calendarParts.includes(part)}
              disabled={vttCommandBusy || !canToggleVttCalendarPart(shownVttCalendar, part)}
              onChange={() => {
                const calendar = toggleVttCalendarPart(shownVttCalendar, part);
                if (!calendar || vttCommand.current) return;
                setPendingCalendar({key:vttKey, calendar});
                void sendVttAction('set-calendar', {calendar}).finally(() => setPendingCalendar(undefined));
              }}/>
            {part === 'date' ? (language === 'ru' ? 'Дата' : 'Date') : calendarLabels[part]}
          </label>)}
        </fieldset>
        <fieldset className="vtt-weather-controls vtt-widget-settings-row">
          <legend>{weatherLabel}</legend>
          {VTT_WEATHER_PARTS.map(part => <label key={part}>
            <input type="checkbox" data-vtt-weather-part={part} checked={weatherParts.includes(part)} disabled={weatherBusy}
              onChange={() => void sendVttAction('set-weather', {operation:'format', format:toggleVttWeatherPart(vttWeather, part)})}/>
            {part === 'icon' ? (language === 'ru' ? 'Иконка' : 'Icon') : (language === 'ru' ? 'Текст' : 'Text')}
          </label>)}
        </fieldset>
      </details>}
      {!vttAsPlayer && vttView && <VttHeroCardFiles key={'files-' + vttKey} cards={vttView.heroCards ?? []} language={language}
          disabled={!vttReady || vttCommandBusy} action={sendVttAction} download={downloadBlob}>
          <div className="controls">
            {!!vttView.referenceLibrary?.tables.length && <button type="button" className="secondary"
              disabled={vttCommandBusy || documentBusy() || isImporting}
              onClick={handleExportJson}>{language === 'ru' ? 'JSON карты с таблицами' : 'Map JSON with tables'}</button>}
            <button type="button" className="secondary" disabled={vttCommandBusy || documentBusy() || isImporting}
              onClick={() => void handleExportVttGame()}>{language === 'ru' ? 'JSON игры мастера' : 'Master game JSON'}</button>
            <button type="button" className="secondary" disabled={vttCommandBusy || documentBusy() || isImporting}
              onClick={handleImportJsonClick}>{t.importJson}</button>
          </div>
        </VttHeroCardFiles>}
      </div>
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
        <div ref={workspaceRoot} className={`map-card${isSidePanelCollapsed ? ' is-panel-collapsed' : ''}${showVttPanelTabs ? ' vtt-has-panel-header' : ''}`} data-vtt-panel-root={showVttPanelTabs || undefined} style={mapCardStyle}>
          <div ref={workspaceGrip} className="workspace-panel-grip" data-workspace-controls role="separator" aria-controls="side-panel-controls"
            aria-label={panelLabels.size} tabIndex={isSidePanelCollapsed ? -1 : 0}/>
          {showVttPanelTabs ? <div className="vtt-panel-header">
            {sidePanelToggle}
            <div role="tablist" className="vtt-tab-bar" aria-label={language === 'ru' ? 'Панель игры' : 'Game panel'}
              onKeyDown={event => navigateVttTabs(event.currentTarget, event)}>
              {VTT_TABS.map(tab => <button key={tab} type="button" role="tab" id={'vtt-tab-' + tab} data-vtt-tab={tab}
                aria-controls={'vtt-panel-' + tab} aria-selected={vttTab === tab} tabIndex={vttTab === tab ? 0 : -1}
                aria-label={VTT_TAB_LABELS[language][tab]} title={VTT_TAB_LABELS[language][tab]}
                onClick={() => {setVttTab(tab); setIsSidePanelCollapsed(false);}}>
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={VTT_TAB_ICON_PATHS[tab]}/></svg>
              </button>)}
            </div>
            <button type="button" data-vtt-dice-toggle aria-expanded="false" aria-controls="vtt-dice-panel"
              aria-label={language === 'ru' ? 'Кубики' : 'Dice'} title={language === 'ru' ? 'Кубики' : 'Dice'}
              onClick={() => setIsSidePanelCollapsed(false)}>
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={VTT_DICE_ICON_PATH}/></svg>
            </button>
          </div> : sidePanelToggle}
          <div className="workspace-map-overlay">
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
          {vttAvailable && <div className="vtt-preview-entry">
            <div className="vtt-preview-entry__actions">
              {vttPlay ? <button type="button" data-vtt-map-edit onClick={() => {
                setVttRelocation(undefined);
                clearVttStart();
                setVttPlay(false);
              }}>
                {language === 'ru' ? 'Создание карты' : 'Map tools'}
              </button> : <button type="button" disabled={(!vttKey && !firstVttHex) || !renderDetails || documentBusy() || isImporting || vttCommandBusy || vttLaunchStatus === 'pending' || !!vttPendingImport.current}
                onClick={() => vttKey ? void returnToVtt() : void openVttPreview()}>
                {language === 'ru' ? 'Гекскроул' : 'Hexcrawl'}
              </button>}
              {vttCachedRoom.current && <button type="button" className="secondary"
                disabled={vttCommandBusy || !renderDetails || documentBusy() || isImporting || vttLaunchStatus === 'pending'}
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
            {vttLaunchStatus === 'backup-not-applied' && <p role="alert">{language === 'ru'
              ? 'Не удалось загрузить резерв игры. Текущая игра сохранена.'
              : 'The game backup could not be loaded. Your current game is intact.'}</p>}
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
          {vttPlay && <div ref={standardWidgetsHost} className="vtt-map-widgets">
            {!vttAsPlayer && vttReady && vttView?.expedition && vttParty && <Party key={'party-'+vttKey} j={vttView.expedition} ru={language==='ru'} disabled={vttCommandBusy} send={a=>sendVttAction('expedition',a)} create={name=>sendVttAction('create-hero',{id:crypto.randomUUID(),card:{name,description:''}})}/>}
            {confirmedVtt?.position &&
              <div data-map-widget="effects"><button type="button" className="vtt-standard-widget-grip">⠿</button>
              <VttEffectWidget key={'effects:' + vttKey} calendar={shownVttCalendar}
                effects={vttAsPlayer ? playerProjection?.timedEffects : confirmedVtt.timedEffects} language={language} revision={confirmedVtt.revision}
                disabled={!vttConnected || vttCommandBusy} send={vttAsPlayer ? undefined : sendVttAction}/></div>}
            {confirmedVtt && <div data-map-widget="calendar"><button type="button" className="vtt-standard-widget-grip">⠿</button>
            <VttCalendarWidget key={'calendar:' + vttKey} calendar={shownVttCalendar}
            display={vttAsPlayer ? playerProjection?.calendarDisplay : undefined} language={language}
            revision={confirmedVtt.revision}
            disabled={!vttConnected || vttCommandBusy}
            save={vttAsPlayer ? undefined : (calendar, revision) => sendVttAction('set-calendar', {calendar, revision})}/></div>}
            {(isVttWeatherId(weatherOnMap) || (!vttAsPlayer && vttWeather?.enabled)) &&
              <div data-map-widget="weather"><button type="button" className="vtt-standard-widget-grip">⠿</button>
                <VttWeatherWidget weather={isVttWeatherId(weatherOnMap) ? weatherOnMap : undefined}
                format={(vttAsPlayer ? playerProjection?.weatherFormat : vttWeather?.format) ?? 'both'}
                language={language} disabled={weatherBusy}
                edit={vttAsPlayer ? undefined : options => sendVttAction('set-weather', options)}/></div>}

          </div>}
          </div>
          <div className="side-panel">
          <div id="side-panel-controls" ref={mapToolbarRef} className="map-toolbar" aria-label={t.controlsLabel}>
            {showVttPanelTabs && <div data-vtt-dice-host id="vtt-dice-panel" hidden/>}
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
                {greatLakeMode ? (language === 'ru' ? 'Размер озера' : 'Lake size') : t.size}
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
                <select value={genBiome === 'great_lake' && !greatLakeAvailable ? 'auto' : genBiome} onChange={(e) => setGenBiome(e.target.value as typeof genBiome)}>
                  <option value="auto">{t.auto}</option>
                  {(Object.values(BIOMES)).map((biome) => (
                    <option key={biome.id} value={biome.id}>{getBiomeLabel(biome.id, language)}</option>
                  ))}
                  {greatLakeAvailable && <option value="great_lake">{language === 'ru' ? 'Великое озеро' : 'Great Lake'}</option>}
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
                  <button type="button" disabled={!!regionDraft || !!waterDraft || !!roadFeatureResolution || !!riverCommandPreview || !!riverDraft || !!roadDraft || isImporting || !!pendingRegen || !!kingdomJob} onClick={regenerateLastRegion} className="secondary">
                    {t.regenerateRegion}
                  </button>
                  <button type="button" disabled={!!regionDraft || !!waterDraft || !!roadFeatureResolution || !!riverCommandPreview || !!riverDraft || !!roadDraft || isImporting || !!pendingRegen || !!kingdomJob} onClick={deleteLastRegion} className="secondary">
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
              {oneMileEnabled&&<label className="fine-step">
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
              </label>}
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
                    <button type="button" data-poi-export data-export="map" onClick={handleExportJson} className="secondary">
                      {language === 'ru' ? 'Только карта (JSON)' : 'Map only (JSON)'}
                    </button>
                    <button type="button" data-poi-export data-export="game" className="secondary"
                      disabled={!vttAvailable || !vttCachedRoom.current || vttCommandBusy || documentBusy() || isImporting}
                      onClick={() => void handleExportVttGame()}>
                      {language === 'ru' ? 'Карта + игра (JSON)' : 'Map + game (JSON)'}
                    </button>
                    {vttAvailable && vttCachedRoom.current &&
                      <small>{language === 'ru' ? 'Приватный файл. Не передавайте игрокам.' : 'Private file. Do not share with players.'}</small>}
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
                  : generationError.reason.startsWith('invalid_generated_ids:')
                  ? (language === 'ru' ? 'Не удалось присвоить идентификаторы новым объектам. Прежняя карта сохранена.' : 'Could not assign IDs to the new objects. Your previous map is intact.')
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
                {selectedRegion && !isSelectedGreatLake ? <>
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
                </> : isSelectedLake ? <p><strong>💧 {isSelectedGreatLake ? language === 'ru' ? 'Великое озеро' : 'Great Lake' : t.lake}</strong> {renderToponym(`lake:${selectedTerrain?.lakeId}`)}{selectedTerrain?.lakeId?renderTags({kind:'lake',id:selectedTerrain.lakeId},'lake'):null}</p>
                  : isSelectedSea ? <><p><strong>{SEA_EMOJI} {t.sea}</strong></p><div className="direct-line">{renderWaterPoi()}</div></>
                  : <p><strong>{isSelectedCandidate ? t.candidateForRegion : t.noHexSelected}</strong></p>}
                {selectedHex ? <p><strong>{t.selectedHex}:</strong> {selectedHex.q}/{selectedHex.r}</p> : null}
                {crowsMiasma !== undefined && <p data-crows-miasma={crowsMiasma ? 'present' : 'clear'}>
                  {language === 'ru' ? (crowsMiasma ? 'Миазма' : 'Нет Миазмы') : (crowsMiasma ? 'Miasma' : 'No miasma')}
                </p>}
                {!poiDraft&&waterPanel}{poiPanel}{knavePanel}
                {!isSelectedCandidate && selectedRegion && !isSelectedGreatLake ? (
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
              if (vttStartRequest) {
                const start = pickExistingVttHex(event);
                if (start) {
                  setVttStartChoice(start);
                  setSelectedHex(start);
                }
                return;
              }
              if (vttAsPlayer) return;
              if (vttRelocation !== undefined) selectVttRelocation(event);
              else if (vttSelectionMode) pickVttFeature(event);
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
              onDragOver={event=>{
                const target=dropPoint(event);
                if (dropMarker.current!==target?.marker) {
                  clearDrop();
                  dropMarker.current=target?.marker;
                  target?.marker.classList.add('place-drop');
                }
              }}
              onDragLeave={clearDrop}
              onDrop={event=>{
                clearDrop();
                const target=dropPoint(event);
                const cardId=event.dataTransfer.getData(cardMime);
                if (!target || !vttView?.referenceLibrary?.cards.some(c=>c.id===cardId)) return;
                void sendVttAction('link-poi-reference',{noteId:target.noteId,cardId}).then(ok=>{
                  if (!ok || activeVttKey.current!==vttKey) return;
                  setVttRouteMode(false);
                  setVttRelocation(undefined);
                  setVttSelectionMode(true);
                  setVttSelection([target.key!]);
                  setVttTab('hexcrawl');
                  requestAnimationFrame(()=>{
                    const section=document.querySelector<HTMLDetailsElement>('[data-vtt-section="visibility"]');
                    if(section) section.open=true;
                    section?.querySelector('[data-vtt-place-open-reference]')?.scrollIntoView({block:'nearest'});
                  });
                });
              }}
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
            {!vttAsPlayer && confirmedVtt && (vttPlay || vttPartyHex) && <svg ref={vttOverlayRef} className="selected-hex-overlay"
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
                {vttPlay && relocationHex && <polygon data-vtt-relocation-target={relocationHex.key}
                  points={hexPoints(relocationHex.x, relocationHex.y, HEX_SIZE - 2)}
                  fill="none" stroke="#7dd3fc" strokeWidth={3} vectorEffect="non-scaling-stroke"/>}
                {vttNextHexes.map(hex => <polygon key={hex.key} data-vtt-next-hex={hex.key}
                  points={hexPoints(hex.x, hex.y, HEX_SIZE - 2)} fill="none" stroke="#f7dc6f"
                  strokeWidth={2} vectorEffect="non-scaling-stroke" strokeDasharray="4 3"/>)}
                {vttReady && vttView?.proposal != null && <g data-vtt-proposal={vttView.proposal}>
                  <defs><marker id="vtt-route-tip" viewBox="0 0 10 10" refX={10} refY={5}
                    markerWidth={4} markerHeight={4} orient="auto"><path d="M0 0L10 5L0 10Z" fill="#ffdc85"/></marker></defs>
                  <polyline points={vttRoutePoints.slice(0,cutoff+1).map(({x,y})=>x+','+y).join(' ')}
                    fill="none" stroke="#ffdc85" strokeWidth={3} markerEnd={cutoff===vttRoute.length?'url(#vtt-route-tip)':undefined}/>
                  {cutoff<vttRoute.length&&vttRoutePoints[cutoff]&&<g data-today-limit={cutoff}>
                    <polyline points={vttRoutePoints.slice(cutoff).map(({x,y})=>x+','+y).join(' ')}
                      fill="none" stroke="#702e20" strokeWidth={4} strokeDasharray="6 4"/>
                    <polyline points={vttRoutePoints.slice(cutoff).map(({x,y})=>x+','+y).join(' ')}
                      fill="none" stroke="#ffb5a2" strokeWidth={2} strokeDasharray="6 4"/>
                    <circle cx={vttRoutePoints[cutoff].x} cy={vttRoutePoints[cutoff].y} r={13} stroke="#ffdc85" strokeWidth={2} fill="none"/>
                  </g>}
                </g>}
                {displayedPartyHex && <circle data-vtt-party={displayedPartyHex.key}
                  data-vtt-party-moving={playbackHex ? '' : undefined} cx={displayedPartyHex.x} cy={displayedPartyHex.y}
                  r={vttPartyHasPoi ? HEX_SIZE * .65 : 9} fill={vttPartyHasPoi ? 'none' : '#ffdc85'}
                  stroke={vttPartyHasPoi ? '#ffdc85' : '#654918'} strokeWidth={vttPartyHasPoi ? 2.5 : 2}/>}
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

        </div>
      </section>

    </div>
    </EngravingLoading.Provider>
  );
}
