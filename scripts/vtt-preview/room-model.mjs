import {trackReturnXp,returnXpView,confirmReturnXp} from './crow-return-xp.mjs';
import {templeExchangeItems} from './crow-treasure-room.mjs';
import {changeVillageEmployment,villageNpcHired} from './crow-village-employment.mjs';
import {readVillageNpcs,syncVillageNpcs,projectVillageNpcs,villageNpcLocationKnown,villageNpcHeroProjection,changeVillageNpc} from './crow-village-npcs.mjs';
import {dungeonEntryChoices,projectDungeon,readDungeon,validDungeonContext,dungeonBlocks,changeDungeon,dungeonRestActive,readDungeonHistory,dungeonHistoryOnRestore,playerDungeonLights} from './dungeon-exploration.mjs';
import {DUNGEON_TURN_MINUTES,readDungeonTurnMinutes,readDungeonClock,changeDungeonClock,dungeonClockDisplay} from './dungeon-clock.mjs';
import {activeCrowVillage,villageVisitChoices,reconcileVillageVisit,enterStartingCrowVillage,crowHeroAtInstitution} from './crow-institution-visits.mjs';
import {crowsServiceOptions,requestCrowVillageService} from './crow-village-services.mjs';
import {buyCrowInstitutionItem,sellCrowInstitutionItem,crowPurchaseGold,crowPurchaseOutcome,crowPurchaseForeign,projectCrowMerchandise,projectCrowSales} from './crow-institution-purchase.mjs';
import {isCrowRestTimeAttestation,isDungeonRestSetting,isCrowPace,isRouteCommand,isCrowTravelAdjustment,isCrowRoleCommand,isCrowTrackCommand,isCrowRestRequest,isCrowRestDraftChoice,isCrowTreasureRoll,isCrowRoleRoll,isCrowRestConfirm,isRelocateCommand,isLocalStashCreate,isCrowRestCancel} from './command-retry.mjs';
import {navigationFor,materializeNavigation,navigationForBackup,planNavigation,currentNavigationPlan,clearNavigationPlan,actualRouteValid,finishNavigationDay} from './crow-navigation.mjs';
import {isCrowDayAction,changeCrowDay,clearLocalMiasma,prepareCrowTravelDay,pendingCrowRoleChoice,safeGuidePreflight} from './crow-day-procedure.mjs';
import {procedureEffects} from '../../src/crowsProcedure.ts';
import {interiorWaterArtwork} from './routes.mjs';
import overviewColors from '../../src/rendering/engravingCatalog.json' with {type:'json'};
import {getClassicCreature} from './creature-catalog.mjs';
import {hirelingProfile,hirelingProfiles,hirelingKit,hirelingGuardSpec} from './crow-hirelings.mjs';
import {announceCrowReference} from './crow-play-reference-room.mjs';
import {activateCrowCombat} from './crow-basic-combat-room.mjs';
import {activateBattleOpponentAction} from './battle-opponent-actions.mjs';
import {getHeroAvatarId} from './hero-identity.mjs';
import {applyClassicInventory, classicHolders, classicInventoryProjection, classicItemAnnouncement, classicSlotView, isClassicInventoryAction} from './classic-inventory.mjs';
import {crowEquipment} from './crow-equipment.mjs';
import {activateCrowItem,rechargeCrowCarriedSpellbooks} from './crow-item-activation-room.mjs';
import {dateOfHistory, historyEntryForBackup, readHistoryContext} from './game-history.mjs';
import {emptyExpedition,expeditionView,guestTravelEdges,guestClassicTravelSegments,readExpedition,changeExpedition,withCrowHomes,withNewCrowAtBase,crowActualRangeExhausted} from './expedition.mjs';
import {accessibleStashes,stashHere,localStashes,locateLegacyStashes,MAX_SHARED_STASHES,occupiedSharedStashCount} from './stash-access.mjs';
import {pace} from '../../src/expedition.ts';
import {liveGmNoteOwners, validGmNoteLayers} from '../../src/gmEntityNotes.ts';
import {poiNameLocators} from '../../src/manualPois.ts';
import {getRiverEdgeKey, getSharedHexEdgeVertexKeys, normalizeRoadSegmentKey} from '../../src/regionDocument.ts';
import {battleHeroActionVisibility,changeBattleScene,isBattleSceneWrite,projectBattleScene,projectBattleSceneIndex,readBattleWorkspace,reconcileBattlePetRoster,syncVillageNpcBattles} from "./battle-scene.mjs";
import {applyAction, confirmedTravelFor, directions, isProposedRoute, mapCells, nextPlaybackRevision, routePositions, viewOf, visibleAt} from './room.mjs';
import {readRoutes, routesAt, readMarks, marksAt, readMasterLines, isVisibilityKey, artworkAtCells} from './routes.mjs';
import {overlandVisible} from './overland-sight.mjs';
import {lakeCellsForShore} from './overview-artwork.mjs';
import {startOverview,readOverview,observeOverview,overviewNow,contextualShown,filterOverviewMemory,rememberOverviewArtwork,publicOverviewProjection,overviewOrigin,overviewRelativePosition,overviewWorldPosition,overviewCanSeeWorld,shoreRoutes} from './connected-overview-room.mjs';
import {bindLegacyMemory, forgetHiddenTargets, mergeMemory, updateMemory} from './map-memory.mjs';
import {assignedHeroView, changeHeroAccess, controlsHero, crowTradeRecipients, findHeroPlayer, inventoryRecipients, grantHeroControl, masterHeroAccess, readStoredHeroAccess,
  registerHeroPlayer} from './hero-access.mjs';
import {travelStepMs} from './room-playback.mjs';
import {projectCrowStock,publicCoinLots,importCoinLots} from './crow-gold-lots.mjs';
import {publicDungeonFind,applyCrowStock, applyInventoryAction, autoEquipCrowArmor, canChangeCrowEquipment, crowCarriedInventory, inventoryRows, isInventoryAction, packCrowCards, projectCrowCarriedInventory, readStoredInventory, reconcileCrowCargo, retainCrowEquipment} from './inventory.mjs';
import {activeHeroCards,inactiveHeroHolders,isCrowLifecycle,changeCrowLifecycle} from './crow-lifecycle.mjs';
import {readCrowPortable,remapCrowPortable} from './crow-portable.mjs';
import {crowProgressionChange} from './crow-advancement.mjs';
import {crowCarryField,crowPlacement,fitCrowStock,starterGear,starterCatalogueKey,crowAvailablePlaces,setCrowPlace} from './crow-packing.mjs';
import {crowsPetCatalog,defaultPassengerSlots} from '../../src/crowsTransport.ts';
import {applyRosterAction, isRosterAction, readStoredRoster, rosterView} from './roster.mjs';
import {transferCrowStashCargo,transferCrowPetCargo,moveCrowPetWithCargo} from './crow-stash-cargo.mjs';
import {appendConfirmedRoute, finishRouteExpedition, finishRouteOnHomeArrival, isRouteLineage, lastKnownRouteOrder, masterRouteSummary,
  readConfirmedRouteJournal, readConfirmedRoutePrefix, routeHistoryForBackup} from './confirmed-route.mjs';
import {readRollHistory,lastCrowItemActivations} from './roll-history.mjs';
import {crowProgressionFields,crowStarterKit, readCrow, rollCrow} from '../../src/crowsHero.ts';
import {isCrowsSettlementKind} from '../../src/crowsSettlements.ts';
import {applyHeroCardAction, changeCrowSheet, readStoredHeroCards, readClassicCompanion, recordManualHeroUndo, removeStaleManualHeroUndo, undoManualHeroEdit} from '../../src/vttHeroCards.ts';
import {advanceVttCalendar, initialVttCalendar, projectVttCalendar, readVttCalendar, vttCalendarMinute, anchorVttVillageCycle, preserveVttVillageCycle, adjustVttVillageCycle, completeVttVillageCycle} from '../../src/vttCalendar.ts';
import {crowVillageCycleHome,resolveCrowVillageCycle} from './crow-village-cycle.mjs';
import {syncVttEffects, projectVttEffects, readVttTimedEffects, updateVttEffect} from '../../src/vttTimedEffects.ts';
import {isVttWeatherFormat, isVttWeatherId, isVttWeatherState, rollVttWeather, weatherChoices, crowsWeatherAdjustment, weatherAt} from '../../src/vttWeather.ts';
import {canReadReferencePart,emptyReferenceLibrary, importReferenceTables, projectReferenceReading, readReferenceLibrary,
  readReferenceTablesFile} from '../vtt-static/reference-library.mjs';

const key = ({q, r}) => `${q},${r}`;
const pointFields = ['name', 'description'];
const maxPlaceDescriptionLength = 4000;

function retainPersonalFields(points, grants, heroAccess) {
  const players = new Set((heroAccess?.players ?? []).map(player => player.id));
  const result = {};
  for (const point of [...points.values()].flat()) {
    const id = noteIdOf(point);
    if (!id) continue;
    const fields = {};
    for (const field of pointFields) {
      const recipients = grants?.[id]?.[field];
      if (!Array.isArray(recipients)) continue;
      const valid = [...new Set(recipients.filter(player => players.has(player)))];
      if (valid.length) fields[field] = valid;
    }
    if (Object.keys(fields).length) result[id] = fields;
  }
  return result;
}

function readPointFields(source) {
  const fields = {};
  for (const field of pointFields) {
    const value = source?.[field];
    if (typeof value === 'string' && value.trim()) fields[field] = value;
  }
  return fields;
}

const pointDiscoveryModes = ['passage','exploration','interaction','landmark'];
const validPointDiscovery = value => pointDiscoveryModes.includes(value);
const authoredPointDiscovery = (point, map) => {
  const mode=map?.poiDiscovery?.[pointSourceLocator(point.visibilityKey)];
  return validPointDiscovery(mode)?mode:null;
};
const effectivePointDiscovery = (point,map) => point?.discovery ??
  (point ? authoredPointDiscovery(point,map) : null);
function keepPointDiscoveryEdit(point,prior) {
  // A live GM change survives re-opening and unrelated map edits, but an
  // explicit authored change in the map editor supersedes it.
  if(prior?.discoveryEdited && (prior.discoveryBase??null)===(point.discovery??null))
    return {...point,discovery:prior.discovery,discoveryEdited:true,discoveryBase:prior.discoveryBase??null};
  return point;
}

function identifyPoints(points, previous = new Map()) {
  const previousBySource = new Map([...previous.values()].flat().map(point => [point.sourceId ?? noteIdOf(point), point]));
  return new Map([...points].map(([hex, list]) => [hex, list.map(point => {
    if (!point.visibilityKey) return point;
    const prior = point.sourceId ? previousBySource.get(point.sourceId)
      : previous.get(hex)?.find(old => old.visibilityKey === point.visibilityKey);
    const sourceId = point.sourceId ?? prior?.sourceId;
    return {...keepPointDiscoveryEdit(point,prior), ...(sourceId && {sourceId}), noteId: prior ? noteIdOf(prior) : crypto.randomUUID()};
  })]));
}

const noteIdOf = point => point.noteId ?? (point.visibilityKey ? 'legacy:' + point.visibilityKey : undefined);
const pointSourceLocator = key => key?.startsWith('poi:') ? key.slice(4, key.lastIndexOf(':')) : undefined;
const pointSourceIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function placeDescription(map, sourceId) {
  const description = sourceId && map?.vttPoiDescriptionsById?.[sourceId];
  return typeof description === 'string' ? description : undefined;
}

function pointDescription(map, point) {
  return placeDescription(map, point.sourceId) ?? map?.gmNotesByHexKey?.[key(point)];
}

function retainPlaceDescriptionEdits(points, edits) {
  return Object.fromEntries([...points.values()].flat().flatMap(point => {
    const id = noteIdOf(point);
    const text = id && edits?.[id];
    return typeof text === 'string' && text.length <= maxPlaceDescriptionLength ? [[id,text]] : [];
  }));
}

function retainPlaceReferences(points, links) {
  return Object.fromEntries([...points.values()].flat().flatMap(point => {
    const id = noteIdOf(point);
    const cardId = id && links?.[id];
    return typeof cardId === 'string' && pointSourceIdPattern.test(cardId) ? [[id,cardId]] : [];
  }));
}

function pointAuthorFields(point, edits = {}) {
  if (!point) return {};
  const description = edits[noteIdOf(point)];
  return description === undefined ? point.authorFields ?? {} :
    readPointFields({...point.authorFields, description});
}

export function candidateRoom({save, position, routes, marks, pois, crossingArtworkVersion, masterLines, connectedOverview=false}, poiPaths) {
  const mapMode = readMapMode(save);
  const viewStep = save?.map?.physicalGrid?.viewStep ?? 6;
  if (!mapMode || viewStep !== 6 || (position !== null && (!Number.isSafeInteger(position?.q) || !Number.isSafeInteger(position?.r)))) {
    throw new TypeError('Select a 5–6 mile map and a valid party position');
  }
  if (!validAuthorNoteLayers(save.map)) throw new TypeError('Invalid private author notes');
  const cells = mapCells(save);
  const state = {
    position: position === null ? null : {q: position.q, r: position.r},
    proposal: null,
    revision: 0,
    mapMode,
    rotated: save.ui.isMapRotated === true
  };
  const referenceTables = save.referenceTables === undefined ? undefined : readReferenceTablesFile(save.referenceTables);
  if (referenceTables?.cards.length) throw new TypeError('Map files carry table definitions only');
  const referenceLibrary = referenceTables && importReferenceTables(emptyReferenceLibrary(), referenceTables);
  const room={
    cells, state, ...(mapMode==='crows'&&{dungeonHistory:{complete:true,visited:[]}}), authorSave: canonicalMasterMap(save), ...(referenceLibrary && {referenceLibrary}), routes: readRoutes(routes), marks: readMarks(marks), pois: identifyPoints(readPois(pois, cells, poiPaths, save.map)),
    masterLines: readMasterLines(masterLines), history: connectedOverview?[]:visibleAt(cells, state.position).map(key),
    weather:{enabled:true, current:null},
    crossingArtworkVersion: readCrossingArtworkVersion(crossingArtworkVersion)
  };
  return syncVillageNpcs(remember(connectedOverview?{...room,routes:[...room.routes,...shoreRoutes(room.cells)],overview:startOverview(room)}:room));
}

// A separate, stable namespace for browser-local notes. Never use the room's
// master credential or a rotating invitation as a client storage key.
export async function withNotesRoomId(room, digestMap) {
  if (room.notesRoomId && room.routeLineageId) return room;
  return {...room, notesRoomId:room.notesRoomId ?? await digestMap(['vtt-notes', room.masterKey]),
    routeLineageId:room.routeLineageId ?? await digestMap(['vtt-route-lineage', room.masterKey])};
}

export function initialiseRoomWidgets(room) {
  const calendar=initialVttCalendar();
  return syncVillageNpcs(enterStartingCrowVillage({...room, ...(room.state.mapMode==='crows'&&{expedition:{...emptyExpedition(),clock:true}}), calendar:room.state.mapMode==='crows'&&room.state.position?anchorVttVillageCycle(calendar):calendar, weather:{enabled:true, current:rollVttWeather(), format:'icon'}}));
}

export function canOpenRoom({cells, state}) {
  return cells.size > 0 && (state.position === null || cells.has(key(state.position)));
}

export const roomMapVersion = room => `${room.mapDigest}:${Number(room.state.rotated)}`;
export const isRoomMapVersion = value => typeof value === 'string' && /^[0-9a-f]{64}:[01]$/.test(value);
export const isEditId = value => typeof value === 'string' && /^[0-9a-f-]{36}$/.test(value);

const upgradesRouteSections = (room, candidate) =>
  room.crossingArtworkVersion < 6 && candidate.crossingArtworkVersion >= 6||room.crossingArtworkVersion < 7 && candidate.crossingArtworkVersion >=7;

function inheritRouteOverrides(previous, candidate) {
  const overrides = {...previous};
  for (const {visibilityKey} of [...candidate.routes,...candidate.marks]) {
    if (!visibilityKey) continue;
    const parentKey = visibilityKey.split(':', 2).join(':');
    const featureParent=visibilityKey.replace(/:(waterfall|rapid|bridge|ford|ferry)(?::.*)?$/,'');
    if(featureParent!==visibilityKey&&previous?.[featureParent])overrides[visibilityKey]??=previous[featureParent];
    if (parentKey !== visibilityKey && previous?.[parentKey]) {
      overrides[visibilityKey] ??= previous[parentKey];
    }
  }
  return overrides;
}

export function editedRoom(room, candidate, revision, editId) {
  if (revision !== room.state.revision || candidate.state.mapMode !== room.state.mapMode ||
      (room.state.position !== null && !candidate.cells.has(key(room.state.position)))) return null;
  const state = {...room.state, rotated: candidate.state.rotated, revision: revision + 1};
  if (candidate.crossingArtworkVersion < room.crossingArtworkVersion) {
    // The editor from an earlier release can still change the orientation of
    // an identical map. Its artwork cannot replace the newer room's objects.
    return candidate.mapDigest === room.mapDigest ? {...room, state, routeInputRevision:state.revision,lastEditId: editId} : null;
  }
  const current = room.overview?[]:visibleAt(candidate.cells, room.state.position).map(key);
  const history = [...new Set([...room.history.filter(cell => candidate.cells.has(cell)), ...current])];
  const candidatePois = identifyPoints(candidate.pois, room.pois);
  if(room.dungeon&&!validDungeonContext({...room,pois:candidatePois}))return null;
  const livePointIds = new Set([...candidatePois.values()].flat().map(noteIdOf));
  const fieldPermissions = Object.fromEntries(Object.entries(room.fieldPermissions ?? {})
    .filter(([id]) => livePointIds.has(id)));
  const personalPointFields = retainPersonalFields(candidatePois, room.personalPointFields, room.heroAccess);
  const placeDescriptionEdits = retainPlaceDescriptionEdits(candidatePois, room.placeDescriptionEdits);
  const placeReferences = retainPlaceReferences(candidatePois, room.placeReferences);
  const allowed = visibilityTargets(candidate);
  const previousPoints = new Map([...room.pois.values()].flat().map(p => [p.visibilityKey, noteIdOf(p)]));
  const replacedPoints = new Set([...candidatePois.values()].flat().filter(p =>
    p.visibilityKey && previousPoints.has(p.visibilityKey) && previousPoints.get(p.visibilityKey) !== noteIdOf(p))
    .map(p => p.visibilityKey));
  const remapRoutes = upgradesRouteSections(room, candidate);
  const oldOverrides = remapRoutes ? inheritRouteOverrides(room.visibilityOverrides, candidate) : room.visibilityOverrides;
  const visibilityOverrides = oldOverrides &&
    Object.fromEntries(Object.entries(oldOverrides).filter(([key]) => allowed.has(key) && !replacedPoints.has(key)));
  const removedHidden = new Set([...replacedPoints, ...Object.entries(oldOverrides ?? {})
    .filter(([target, mode]) => mode === 'hide' && !allowed.has(target)).map(([target]) => target)]);
  const memory = remapRoutes
    ? bindLegacyMemory(room.mapMemory, candidate, {remapRoutes, bindUnkeyed: false})
    : room.mapMemory;
  const mapMemory = forgetHiddenTargets(memory, removedHidden);
  const edited = {...room, ...(candidate.authorSave && {authorSave:candidate.authorSave}), mapMemory, ...(visibilityOverrides && {visibilityOverrides}), cells: candidate.cells,
    routes: candidate.routes, marks: candidate.marks, pois: candidatePois, fieldPermissions, personalPointFields,
    placeDescriptionEdits, placeReferences,
    masterLines: candidate.masterLines,
    mapDigest: candidate.mapDigest, crossingArtworkVersion: candidate.crossingArtworkVersion, history, lastEditId: editId, state,routeInputRevision:state.revision};
  return syncVillageNpcs(reconcileVillageVisit(remember(edited, room.state.position, new Set([...shownTargets(room), ...shownTargets(edited)]))));
}

export function isEditRecovery(recovery) {
  return recovery && Number.isSafeInteger(recovery.revision) && recovery.revision >= 0 &&
    (recovery.id === undefined ? isRoomMapVersion(recovery.legacyMapVersion) : isEditId(recovery.id));
}

export function resolveRoomEdit(room, recovery) {
  const {revision} = room.state;
  if (revision < recovery.revision) return null;
  if (revision > recovery.revision) {
    return {room, applied: recovery.id !== undefined
      ? recovery.id === room.lastEditId
      : recovery.legacyMapVersion === roomMapVersion(room)};
  }
  // The missing request may still arrive. Close its revision without
  // changing the position, proposal, map or invitation.
  return {room: {...room, state: {...room.state, revision: revision + 1}}, applied: false};
}

export function reopenedRoom(room, candidate, legacyMatch) {
  const upgradeArtwork = legacyMatch || candidate.crossingArtworkVersion > room.crossingArtworkVersion;
  const upgradeMasterLines = room.masterLines === undefined && candidate.masterLines !== undefined;
  const pois = upgradeArtwork ? identifyPoints(candidate.pois, room.pois) : refreshPoiDetails(room.pois, candidate.pois);
  const authorSave = room.authorSave ?? candidate.authorSave;
  const upgradeOverview=Boolean(candidate.overview&&!room.overview);
  if (!upgradeArtwork && !upgradeMasterLines && !upgradeOverview && pois === room.pois && authorSave === room.authorSave) return syncVillageNpcs(room);

  const state = {...room.state, revision: room.state.revision + 1};
  const remapRoutes = upgradesRouteSections(room, candidate);
  const artwork = upgradeArtwork ? {
    cells: candidate.cells, routes: candidate.routes, marks: candidate.marks,
    mapDigest: candidate.mapDigest, crossingArtworkVersion: candidate.crossingArtworkVersion,
    mapMemory: bindLegacyMemory(room.mapMemory, candidate, {remapRoutes}),
    ...(remapRoutes && {visibilityOverrides: inheritRouteOverrides(room.visibilityOverrides, candidate)})
  } : {};
  const lastEditId = legacyMatch ? undefined : room.lastEditId;
  const reopened = {...room, ...artwork, state, routeInputRevision:state.revision,pois, authorSave, lastEditId, ...(upgradeOverview&&{overview:startOverview({...room,...artwork}),routes:upgradeArtwork?candidate.routes:[...room.routes.filter(r=>r.kind!=='shore'),...shoreRoutes(room.cells)],visibilityOverrides:Object.fromEntries(Object.entries(artwork.visibilityOverrides??room.visibilityOverrides??{}).map(([k,v])=>[k,v==='show'?'pin':v]))}),
    masterLines: upgradeMasterLines ? candidate.masterLines : room.masterLines};
  return syncVillageNpcs(remember(reopened, state.position, shownTargets(reopened)));
}

function visibilityTargets(room) {
  return new Set([
    ...Array.from(room.cells.keys(), coord => 'hex:' + coord),
    ...[...room.pois.values()].flat().map(point => point.visibilityKey),
    ...room.routes.map(route => route.visibilityKey),...room.marks.map(mark=>mark.visibilityKey)
  ]);
}

const stripVisibilityKey = ({visibilityKey, ...publicArtwork}) => publicArtwork;

// A river name belongs to the geographic object, but may be projected only
// on a stroke that has already passed the guest artwork visibility filter.
// Never publish river IDs, the toponym registry, or names of other rivers.
function guestRouteArtwork(route, room) {
  const artwork=stripVisibilityKey(route);
  if(route.kind!=='river')return artwork;
  const root=route.visibilityKey?.match(/^river:\d+(?=:|$)/)?.[0];
  const names=root&&room.authorSave?.map?.toponyms?.names?.[root];
  if(!names)return artwork;
  const riverName=Object.fromEntries(['ru','en'].flatMap(lang=>
    typeof names[lang]==='string'&&names[lang].trim()&&names[lang].length<=80?[[lang,names[lang]]]:[]));
  return Object.keys(riverName).length?{...artwork,riverName}:artwork;
}

function refreshPoiDetails(previous, candidate) {
  let updated;
  for (const [cell, points] of previous) {
    const incoming = candidate.get(cell);
    if (!incoming?.length) continue;
    const relabelled = points.map(point => {
      const next = incoming.find(p => p.visibilityKey === point.visibilityKey && p.icon === point.icon);
      if (!next) return point;
      const label = next.label ?? point.label;
      const authorFields = next.authorFields ?? point.authorFields;
      const fieldsChanged = pointFields.some(field => authorFields?.[field] !== point.authorFields?.[field]);
      const discovery=point.discoveryEdited?point.discovery:next.discovery??point.discovery;
      return label !== point.label || fieldsChanged || discovery!==point.discovery
        ? {...point, label, authorFields,discovery} : point;
    });
    if (relabelled.some((point, index) => point !== points[index])) {
      updated ??= new Map(previous);
      updated.set(cell, relabelled);
    }
  }
  return updated ?? previous;
}

function pointArtwork(point) {
  const {q, r, icon, fill, label, visibilityKey} = point;
  const noteId = noteIdOf(point);
  return {q, r, icon, fill, ...(label && {label}), ...(visibilityKey && {visibilityKey}), ...(noteId && {noteId})};
}

function canReadPointField(open, personal, field, playerId) {
  return open?.includes(field) || Boolean(playerId && personal?.[field]?.includes(playerId));
}

function projectPoint(point, source, room, {master = false, playerId, visit} = {}) {
  const noteId = source ? noteIdOf(source) : point.noteId;
  const open = (noteId && room.fieldPermissions?.[noteId]) || [];
  const personal = noteId && room.personalPointFields?.[noteId];
  const fields = Object.fromEntries(Object.entries(pointAuthorFields(source,room.placeDescriptionEdits))
    .filter(([field]) => master || canReadPointField(open, personal, field, playerId)));
  // The reference library currently grants guests a chat label, not a right
  // to read the card. Place disclosure cannot widen that separate policy.
  const card = master && noteId && room.referenceLibrary?.cards.find(entry => entry.id === room.placeReferences?.[noteId]);
  const site=visit?.noteId===noteId?visit?.site:undefined;
  return {...point, ...(noteId && {noteId}), ...(site&&{buildings:site.buildings,institutionSite:site.kind,...(site.kind==='village'&&!room.dungeon&&{villageProsperity:site.prosperity}),villageVisitBasis:visit.id,villageServiceOptions:crowsServiceOptions(site),merchandise:projectCrowMerchandise(room,visit)}), ...(Object.keys(fields).length && {fields}),
    ...(master && {discovery:effectivePointDiscovery(source,room.authorSave?.map)}), ...(master && open.length && {openFields: open}), ...(master && personal && {personalFields:personal}),
    ...(card && {referenceCard:{id:card.id,title:card.title}})};
}

function crowHomeRoutePosition(room) {
  if(room.state.mapMode!=='crows')return undefined;
  const homes=Object.entries(room.authorSave?.map?.crowsSettlements?.byPoi??{}).filter(([,v])=>v?.home===true);
  if(homes.length!==1)return undefined;
  const m=/^poi:(\d+):(-?\d+),(-?\d+)$/.exec(homes[0][0]);
  if(!m)return undefined;
  const id=Number(m[1]),q=Number(m[2]),r=Number(m[3]),coord=q+','+r;
  if(!Number.isSafeInteger(q)||!Number.isSafeInteger(r)||!room.cells.has(coord))return undefined;
  // Verify the live authored settlement rather than a stale orphaned layer
  // key or currently visible artwork. Hidden homes remain master-known.
  const region=room.authorSave.map.regions?.find(region=>region.id===id);
  if(!region?.hexes.some(h=>h.q===q&&h.r===r))return undefined;
  const central=region.centerHex?.q===q&&region.centerHex?.r===r&&!region.isTract&&!region.suppressCentralPoi;
  const type=central&&region.centralPoiKind?region.centralPoiKind:region.pointsOfInterest?.some(p=>p.q===q&&p.r===r)?region.pointOfInterestKinds?.[coord]:undefined;
  return isCrowsSettlementKind(type)?{q,r}:undefined;
}

function crowVillages(room) {
  if (room.state.mapMode !== 'crows') return [];
  const villages = room.authorSave?.map?.crowsSettlements?.byPoi;
  return [...(room.pois?.values() ?? [])].flat().filter(point => {
    const locator = pointSourceLocator(point.visibilityKey);
    if (!locator?.startsWith('poi:') || !noteIdOf(point)) return false;
    const kind = point.icon.match(/^\/poi\/v2\/land\/(\w+)\.svg$/)?.[1];
    return isCrowsSettlementKind(kind) || (villages && Object.hasOwn(villages, locator));
  });
}

function mapPlaceNames(room,point) {
  const locator=pointSourceLocator(point?.visibilityKey);
  const map=room.authorSave?.map;
  if(!locator||!map)return undefined;
  return map.editorNames?.[locator]??(locator.startsWith('poi:')
    ? map.toponyms?.names?.['settlement:'+locator.slice(4)]:undefined);
}

function linkedVillageNames(room,point) {
  const names=mapPlaceNames(room,point);
  if(!names)return undefined;
  const ru=readPointFields({name:names.ru}).name,en=readPointFields({name:names.en}).name;
  return ru||en?{ru,en}:undefined;
}

function visibleCrowVillages(room,playerId) {
  const sources=new Map(crowVillages(room).map(point=>[noteIdOf(point),point]));
  const visible=new Map();
  if(!sources.size)return visible;
  for(const point of roomView(room,false,undefined,playerId).pois){
    const source=sources.get(point.noteId);
    // Geometry alone does not disclose the name; do not make a hidden name
    // or the ID of an undisclosed selection available through the sheet.
    if(!source||!point.fields?.name)continue;
    const names=linkedVillageNames(room,source);
    visible.set(point.noteId,{id:point.noteId,name:point.fields.name,q:point.q,r:point.r,
      ...(names&&{names})});
  }
  return visible;
}

function defaultCrowVillage(room,playerId){
  const origin=room.state.position?overviewRelativePosition(room,room.state.position):null;
  const distance=point=>origin?Math.max(Math.abs(point.q-origin.q),Math.abs(point.r-origin.r),
    Math.abs(point.q-origin.q+point.r-origin.r)):0;
  return [...visibleCrowVillages(room,playerId).values()].sort((a,b)=>
    distance(a)-distance(b)||a.q-b.q||a.r-b.r||(a.id<b.id?-1:a.id>b.id?1:0))[0]?.id;
}

function manualCrowCard(room,card,id,playerId){
  if(room.state.mapMode!=='crows'||!card)return card;
  const crow=card.crow===undefined?{version:1,edition:'PT3'}:card.crow;
  // Only an unset home gets a default. Explicit choices and legacy names win.
  if(!crow||crow.version!==1||crow.edition!=='PT3'||crow.villageId!==undefined||crow.village) return card;
  const existing=room.heroCards?.find(entry=>entry.id===id);
  const villageId=existing?existing.crow?.villageId:defaultCrowVillage(room,playerId);
  return {...card,crow:{...crow,...(villageId&&{villageId})}};
}

export async function roomHeroView(room, token, digestToken, sharedControl = false) {
  let cells;
  const publicEdges=['classic','crows'].includes(room.state.mapMode)&&(room.state.proposedRoute?.length||room.state.proposal!=null)&&room.cells&&room.state.position
    ?(room.state.mapMode==='classic'?guestClassicTravelSegments:guestTravelEdges)(room,guestMapArtwork(room)):null;
  const view=await assignedHeroView(room,token,digestToken,sharedControl,
    playerId=>visibleCrowVillages(room,playerId),
    hex=> (cells??=new Set(visibleCells(room,room.state.position).map(key))).has(key(hex))||Boolean(room.overview&&overviewCanSeeWorld(room,hex)),publicEdges);
  if(room.overview&&view.expedition)view.expedition={...view.expedition,stores:view.expedition.stores.map(s=>s.location?{...s,location:overviewRelativePosition(room,s.location)}:s)};
  if(sharedControl&&view.authorized){const namedPoints=new Set((view.heroVillages??[]).map(v=>v.id));view.cards=view.cards.map(card=>{const projected=villageNpcHeroProjection(room,card);if(projected.villageNpcContact&&!namedPoints.has(projected.villageNpcContact.pointId)&&!villageNpcLocationKnown(room,projected.villageNpcContact.id,view.player?.id)){const {pointId:_privatePoint,...contact}=projected.villageNpcContact;return {...projected,villageNpcContact:contact};}return projected;});const lights=playerDungeonLights(room,new Set(view.cards.map(card=>card.id)));if(lights)view.dungeonLights=lights;}
  return view;
}

function localizedPlaceName(room, point, snapshotName) {
  const pair = mapPlaceNames(room,point);
  if (!pair?.ru || !pair.en || (pair.ru !== snapshotName && pair.en !== snapshotName)) return undefined;
  return {ru:pair.ru,en:pair.en};
}

export function captureHistoryContext(room, actor, positions, seenByGuests = positions) {
  const seen = new Set(seenByGuests.map(key));
  const places = [...new Map(positions.filter(Boolean).map(position => [key(position),position])).values()].map(({q,r}) => {
    const position = {q,r};
    const names = (room.pois.get(key(position)) ?? []).flatMap(point => {
      const id = noteIdOf(point);
      const name = pointAuthorFields(point,room.placeDescriptionEdits).name;
      return id && name ? [{id,name,localized:localizedPlaceName(room,point,name)}] : [];
    });
    return {...position,guest:seen.has(key(position)) && !hiddenTravelHex(room,position),names};
  });
  return readHistoryContext({actor,calendar:room.calendar,places});
}

export function projectHistoryContext(room, context, master, playerId, canSee, language) {
  const date = dateOfHistory(context?.calendar,master,room.calendar);
  const places = (context?.places ?? []).flatMap(({q,r,guest,names}) => {
    if (!master && (!guest || !canSee({q,r}))) return [];
    const sources = room.pois.get(key({q,r})) ?? [];
    const visible = names.flatMap(({id,name,localized}) => {
      const point = sources.find(item => noteIdOf(item) === id);
      if (!master && (!point || room.visibilityOverrides?.[point.visibilityKey] === 'hide' ||
        !canReadPointField(room.fieldPermissions?.[id],room.personalPointFields?.[id],'name',playerId))) return [];
      // Old backups only carry one name. Use today's translations only when
      // the original name still matches, so a rename never rewrites history.
      const translations = localized ?? (language && localizedPlaceName(room,point,name));
      return [{display:translations?.[language] ?? name,aliases:translations ? [translations.ru,translations.en] : []}];
    });
    return [{...(!master&&room.overview?overviewRelativePosition(room,{q,r}):{q,r}),names:visible.map(item => item.display),aliases:visible.flatMap(item => item.aliases)}];
  });
  return {date,places,actor:context?.actor};
}

function localArtwork(room, position) {
  if (!position) return {pois:[], marks:[], routes:[]};
  const automatic = item => !room.visibilityOverrides?.[item.visibilityKey];
  const pois = (room.pois.get(key(position)) ?? [])
    .filter(point => automatic(point) && (point.discovery === 'passage'||point.discovery==='landmark')).map(pointArtwork);
  const marks = marksAt(room.marks.filter(automatic), position);
  const routes = routesAt(room.routes.filter(automatic), position, marks);
  return {pois, marks, routes};
}

export function chatMovement(before, after) {
  const result=describeMovement(before,after,true);
  return after.overview?{...result,guest:result.guest.map(s=>({...s,from:overviewRelativePosition(after,s.from),to:overviewRelativePosition(after,s.to)}))}:result;
}

function describeMovement(before, after, includeGuest) {
  const stepsTaken = before.state.proposedRoute ?? [before.state.proposal];
  const positions = [before.state.position, ...routePositions(before.state.position, stepsTaken)];
  const map = before.authorSave?.map;
  const sectionKey = (object, id, section) => object + ':' + id + ':' + section.replace(/\./g, 'd').replace(/\|/g, '_');
  const roadsBySegment = new Map();
  for (const road of map?.roads ?? []) {
    for (const part of road.segments) {
      const segment = normalizeRoadSegmentKey(part.from, part.to);
      if (!roadsBySegment.has(segment)) roadsBySegment.set(segment, []);
      roadsBySegment.get(segment).push({kind:part.kind, id:road.id, visibility:sectionKey('road', road.id, segment)});
    }
  }
  const riversByEdge = new Map();
  for (const river of map?.rivers ?? []) {
    for (let i = 1; i < river.vertexPath.length; i++) {
      const edge = getRiverEdgeKey(river.vertexPath[i - 1], river.vertexPath[i]);
      if (!riversByEdge.has(edge)) riversByEdge.set(edge, []);
      riversByEdge.get(edge).push({id:river.id, visibility:sectionKey('river', river.id, edge)});
    }
  }
  const shown = includeGuest ? shownTargets(after) : undefined;
  const steps = stepsTaken.map((direction, index) => {
    const from = positions[index], to = positions[index+1];
    const segment = normalizeRoadSegmentKey(from, to);
    const edge = getSharedHexEdgeVertexKeys(from, to)?.sort().join('|');
    const roads = roadsBySegment.get(segment) ?? [];
    const rivers = riversByEdge.get(edge) ?? [];
    const showGuest = includeGuest && ![from,to].some(position => hiddenTravelHex(after, position));
    const visible = showGuest && new Set([from,to].flatMap(position => {
      const {routes, marks} = localArtwork(after, position);
      return [...routes,...marks].map(item => item.visibilityKey);
    }));
    const allowed = item => shown.has(item.visibility) || visible.has(item.visibility);
    const describe = guest => {
      const road = roads.find(item => !guest || allowed(item));
      const river = rivers.find(item => !guest || allowed(item));
      const crossing = road && river && (map?.crossings ?? []).find(item =>
        item.roadId === road.id && item.roadSegmentKey === segment &&
        item.riverId === river.id && item.riverEdgeKey === edge);
      return {from,to,direction,...(road && {road:road.kind}),...(river && {river:true}),...(crossing && {crossing:crossing.kind})};
    };
    return [describe(false), ...(showGuest ? [describe(true)] : [])];
  });
  return {master:steps.map(([step]) => step), ...(includeGuest && {guest:steps.flatMap(pair => pair.slice(1))})};
}

const hiddenTravelHex = (room, position) => position && room.visibilityOverrides?.['hex:' + key(position)] === 'hide';

function shownTargets(room) {
  return new Set(Object.entries(room.visibilityOverrides ?? {})
    .filter(([target, value]) => !target.startsWith('hex:') && (value === 'show'||value==='pin')).map(([target]) => target));
}

function visibleCells(room, position) {
  const overrides = room.visibilityOverrides ?? {};
  const visible = new Map((room.overview?overviewNow(room,position).cells:visibleAt(room.cells, position)).map(cell => [key(cell), cell]));
  for (const [target, mode] of Object.entries(overrides)) {
    if (!target.startsWith('hex:')) continue;
    const coord = target.slice(4);
    if (mode === 'hide') visible.delete(coord);
    if ((mode === 'show'||mode==='pin') && room.cells.has(coord) && contextualShown(room,target)) visible.set(coord, room.cells.get(coord));
  }
  if(room.overview){
    const disclosed=room.routes.filter(route=>['show','pin'].includes(overrides[route.visibilityKey])&&contextualShown(room,route.visibilityKey));
    for(const cell of lakeCellsForShore(room,disclosed))visible.set(key(cell),cell);
  }
  return [...visible.values()].map(cell => {
    const {q, r, height, water} = cell;
    const visibleCell=water ? {q, r, height, water} : cell;
    if(!room.overview)return visibleCell;
    // Same clockwise colour order as terrainBlend.ts. This is intentionally a
    // visual clue, not the adjacent hex, its terrain ID, height, or POIs.
    const edgeColors=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]].map(([dq,dr])=>{
      const coord=key({q:q+dq,r:r+dr});if(overrides['hex:'+coord]==='hide')return null;
      const neighbour=room.cells.get(coord);
      // A subtle land-biome transition is a clue; a water-coloured fringe
      // would reveal a shoreline at the very boundary the owner hid.
      if(cell.water||neighbour?.water)return null;
      return neighbour?overviewColors[neighbour.biome]?.color??null:null;
    });
    return {...visibleCell,edgeColors};
  });
}

function remember(room, position = room.state.position, refresh = new Set(), retain = new Set(),manual=new Set()) {
  if(room.overview){room={...room,overview:observeOverview(room,position,{manual})};}
  const previous = room.mapMemory;
  const cells = visibleCells(room, position);
  // A deleted hex is only forgotten after the party sees its location again.
  // Use the last observed target height and current intervening terrain.
  const removed = Object.values(previous?.cells ?? {}).filter(cell => !room.cells.has(key(cell)));
  const missing = (room.overview?overlandVisible(room.cells,position,removed,{observerBoost:room.overview.high?1:0}):visibleAt(room.cells, position, removed)).map(key);
  const artwork = room.overview?(overviewNow(room,position).areas.find(([coord])=>position&&coord===key(position))?.[1]??{pois:[],marks:[],routes:[]}):localArtwork(room, position);
  if(room.overview)artwork.pois=artwork.pois.map(pointArtwork);
  if(room.overview&&position){
    // Reclassifying discovery does not cause players to forget a known
    // place. Keep only the actual previous observation of a still-existing
    // point; fresh visibility, explicit Hide and changed identities remain
    // independent. A deleted site is still discarded on revisiting it.
    const current=new Set(artwork.pois.map(point=>point.visibilityKey));
    const existing=new Set((room.pois.get(key(position))??[]).map(point=>point.visibilityKey));
    const kept=(previous?.areas?.[key(position)]?.pois??[]).filter(point=>existing.has(point.visibilityKey)&&!current.has(point.visibilityKey));
    retain=new Set([...retain,...kept.map(point=>point.visibilityKey)]);
  }
  const shown = shownTargets(room);
  const selected = item => shown.has(item.visibilityKey) && refresh.has(item.visibilityKey);
  const pieces = refresh.size ? artworkAtCells(room.cells, {
    pois: [...room.pois.values()].flat().filter(selected).map(pointArtwork),
    marks: room.marks.filter(selected),
    routes: room.routes.filter(selected)
  }) : [];
  let mapMemory = updateMemory(previous, cells, missing, position, artwork,
    room.visibilityOverrides ?? {}, refresh, pieces, retain, Boolean(room.overview));
  if(room.overview){
    const art=overviewNow(room,position);
    room={...room,history:[...new Set([...room.history,...art.cells.map(key)])]};
    mapMemory=rememberOverviewArtwork(mapMemory,{...art,areas:art.areas.map(([coord,a])=>[coord,{...a,pois:a.pois.map(pointArtwork)}])},room.visibilityOverrides??{});
  }
  return {...room, mapMemory};
}

function masterVisibility(room) {
  const overrides = room.visibilityOverrides ?? {};
  const local = room.overview?overviewNow(room):localArtwork(room, room.state.position);
  const now = new Set([
    ...visibleCells(room, room.state.position).map(cell => 'hex:' + key(cell)),
    ...[...local.pois, ...local.marks, ...local.routes].map(item => item.visibilityKey)
  ]);
  // Legacy sightings tell the master where the party has seen the map.
  // Only an actual snapshot can supply terrain to the guest projection.
  const earlier = new Set([...room.history, ...Object.keys(room.mapMemory?.cells ?? {})].map(coord => 'hex:' + coord));
  for (const area of Object.values(room.mapMemory?.areas ?? {})) {
    for (const item of [...area.pois, ...area.marks, ...area.routes]) earlier.add(item.visibilityKey);
  }
  return Object.fromEntries([...visibilityTargets(room)].filter(Boolean).map(target => [target,
    overrides[target] === 'hide' ? 'hidden'
      : overrides[target] === 'pin'||overrides[target] === 'show'&&contextualShown(room,target)||now.has(target) ? 'current'
      : earlier.has(target) ? 'earlier' : 'unseen'
  ]));
}

// Scout for Places is resolved before travel. Only actual confirmed route
// destinations on that day are candidates. Never give the list to a guest;
// neither secret locations nor deliberate Hide are part of this discovery.
// A previous fragment may be disconnected by off-road travel. Disclose only
// into the current geographic frame (current sight or connected memory).
function scoutFindings(room,visibility=masterVisibility(room)) {
  const p=room.expedition?.procedure;
  if(room.state.mapMode!=='crows'||!p||!procedureEffects(p,room.expedition?.day?.mode??2).places)return [];
  const found=[];
  for(const coord of p.scoutedHexes??[]){
    for(const point of room.pois.get(coord)??[]){
      const target=point.visibilityKey;
      const discovery=effectivePointDiscovery(point,room.authorSave?.map);
      if(!target||!isVisibilityKey(target)||visibility[target]!=='unseen'||room.visibilityOverrides?.[target]||
        (discovery!==null&&discovery!=='exploration')||!room.cells.has(coord)||
        room.visibilityOverrides?.['hex:'+coord]==='hide'||
        (room.overview&&!overviewCanSeeWorld(room,point)))continue;
      const name=pointAuthorFields(point,room.placeDescriptionEdits).name;
      found.push({visibilityKey:target,q:point.q,r:point.r,icon:point.icon,...(point.label&&{label:point.label}),...(name&&{name})});
    }
  }
  return found;
}

// World prose is player-facing; private author notes and geography are not.
// The existing world-level Hide action hides every hex. Nothing else in the
// visibility projection (including lack of an orientation anchor) hides prose.
function publicWorldText(room) {
  const world=room.authorSave?.map?.world;
  if(!world || (room.cells.size>0&&[...room.cells.keys()].every(k=>room.visibilityOverrides?.['hex:'+k]==='hide')))return undefined;
  const result={};
  if(typeof world.name==='string'&&world.name.length<=200)result.name=world.name;
  if(typeof world.description==='string'&&world.description.length<=20000)result.description=world.description;
  return Object.keys(result).length?result:undefined;
}

// Share the identical authorized artwork between room projection, hero view,
 // and validation; no canonical road state participates in a guest forecast.
function guestMapArtwork(room){
 const {state,pois}=room;
 const visibilityMode=room.overview?'remembered':room.visibilityMode??'current';
 const view={};
  const shown = shownTargets(room);
  const selected = item => shown.has(item.visibilityKey)&&contextualShown(room,item.visibilityKey);
  const art=room.overview?overviewNow(room):undefined;
  const local=art?{...art,pois:art.pois.map(pointArtwork)}:localArtwork(room,state.position);
  Object.assign(view, {
    cells: visibleCells(room, state.position),
    pois: [...local.pois, ...[...pois.values()].flat().filter(selected).map(pointArtwork)],
    marks: [...local.marks, ...room.marks.filter(selected)],
    routes: [...local.routes, ...room.routes.filter(selected)]
  });
  const rememberedArtwork=visibilityMode==='remembered'?(room.overview?filterOverviewMemory(room):room.mapMemory):undefined;
  if (visibilityMode === 'remembered') {
    view.rememberedKeys = mergeMemory(view, rememberedArtwork, room.visibilityOverrides ?? {});
  }
  if(room.overview){
    // Old saved sightings can still carry the v134 water-colour hint. Strip
    // frontier-specific watery blends without removing the known wet terrain.
    const displayed=new Set(view.cells.map(key));
    const waterColors=new Set(['lake','sea'].map(id=>overviewColors[id]?.color?.toLowerCase()));
    const edgeVectors=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
    view.cells=view.cells.map(cell=>cell.edgeColors?{...cell,edgeColors:cell.edgeColors.map((color,i)=>{
      const [dq,dr]=edgeVectors[i];
      return !displayed.has(key({q:cell.q+dq,r:cell.r+dr}))&&(cell.water||waterColors.has(color?.toLowerCase()))?null:color;
    })}:cell);
    const rememberedWater=new Set(Object.values(rememberedArtwork?.areas??{}).flatMap(area=>[...area.routes,...area.marks]).map(item=>item.visibilityKey));
    view.routes=interiorWaterArtwork(view.cells,view.routes,room.visibilityOverrides,state.position,rememberedWater);
    view.marks=interiorWaterArtwork(view.cells,view.marks,room.visibilityOverrides,state.position,rememberedWater);
    // The marker's original fill encodes the terrain palette. A distant or
    // manually disclosed point must not send the hidden biome's real colour.
    view.pois=view.pois.map(point=>displayed.has(key(point))?point:{...point,fill:'#b7af93'});
  }
 return view;
}
function guestCrowDay(room,artwork,route){
 const edges=guestTravelEdges(room,artwork,route);
 if(!edges)return null;
 const state={...room.state,proposal:route[0]??null,proposedRoute:route};
 return pace(expeditionView({...room,state},[],()=>false,edges)).day;
}
function guestCrowRange(room,artwork){
 const route=room.state.proposedRoute??(room.state.proposal!=null?[room.state.proposal]:[]);
 const exhausted=crowActualRangeExhausted(room);
 const day=guestCrowDay(room,artwork,route);
 if(!day)return {known:false,...(exhausted&&{exhausted:true})};
 if(!day.ready)return {known:true};
 const blocked=[],eligible=[];
 for(let d=0;d<6;d++){
   const forecast=guestCrowDay(room,artwork,[...route,d]);
   if(forecast?.ready)(exhausted?blocked:eligible).push(d);
 }
 return {known:true,remaining:exhausted?0:day.remaining,blocked,eligible,...(exhausted&&{exhausted:true,plannedRemaining:day.remaining})};
}
export function roomView(room, master, linkOrigin, playerId) {
  const {state, cells, pois, history, playerPath} = room;
  const displayWeather=weatherAt(room.weather,vttCalendarMinute(room.calendar),state.mapMode==='crows'?room.calendar?.climate:undefined);
  const visibilityMode = room.overview?'remembered':room.visibilityMode ?? 'current';
  const calendarDisplay = master ? undefined : projectVttCalendar(room.calendar);
  const clockDisplay=dungeonClockDisplay(room.dungeonClock,master);
  const timedEffects = master ? room.timedEffects : projectVttEffects(room.timedEffects ?? []);
  const battleScene=projectBattleScene(room,master,playerId);
  const visit=activeCrowVillage(room);
  const villageNpcs=projectVillageNpcs(room,master,playerId);
  const view = {...viewOf(cells, state, master), ...(villageNpcs.length&&{villageNpcs}), ...(visit&&{villageVisitBasis:visit.id,villageServiceOptions:crowsServiceOptions(visit.site),villageVisitNoteId:visit.noteId,...(!master&&playerId&&{villageServiceHeroes:activeHeroCards(room).filter(c=>crowHeroAtInstitution(room,c,visit)&&controlsHero(room.heroAccess,c.id,playerId)).map(c=>({id:c.id,name:c.name,gold:crowPurchaseGold(room,c.id),lastPurchase:crowPurchaseOutcome(room,c.id),foreign:crowPurchaseForeign(c,visit),sales:projectCrowSales(room,visit,c),...(visit.site.buildings.some(b=>b.type==='temple')&&{exchangeItems:templeExchangeItems(room,c)})}))})}), ...(master&&state.mapMode==='crows'&&{villageVisitChoices:villageVisitChoices(room).map(c=>({noteId:c.noteId,label:c.point.authorFields?.name??c.point.label??'',buildings:c.site.buildings}))}), visibilityMode,routeBasis:room.routeInputRevision??0,
    ...(battleScene && {battleScene}),
    ...(master && {battleSceneIndex:projectBattleSceneIndex(room)}),
    ...(master && room.calendar && {calendar:room.calendar}),
    ...(master&&room.dungeonClock&&{dungeonClock:room.dungeonClock}),
    ...(master&&state.mapMode==='crows'&&{dungeonEntryChoices:dungeonEntryChoices(room)}),
    ...(master&&room.dungeon&&{dungeon:projectDungeon(room)}),
    ...(room.dungeon&&{dungeonInside:true,...(dungeonRestActive(room)&&{dungeonResting:true})}),
    ...(master&&room.state.mapMode==='crows'&&{dungeonTurnMinutes:room.dungeonTurnMinutes??DUNGEON_TURN_MINUTES}),
    ...(clockDisplay&&{dungeonClockDisplay:clockDisplay}),
    ...(calendarDisplay && {calendarDisplay}),
    ...(timedEffects?.length && {timedEffects})};
  if (master) {
    if(room.overview)view.currentKeys=visibleCells(room,state.position).map(key);
    const playerUrl = playerPath && linkOrigin ? new URL(playerPath, linkOrigin).href : undefined;
    const travel = activeTravel(room);
    const visibility = masterVisibility(room);
    const confirmWaitMs = pendingTravelMs(room);
    const confirmedTravel = travel?.steps.length > 1 && {from:travel.from, steps:travel.steps, revision:travel.revision,
      ...(room.travelMemory && Date.now() - room.travelMemory.startedAt <= travelReplayMs && {
        visibilityFrames: [...travelFrames(room, travel)].map(frame => Object.fromEntries(
          Object.entries(masterVisibility(frame.room)).filter(([k, status]) => status !== visibility[k])))
      })};
    const active=activeHeroCards(room), inactive=inactiveHeroHolders(room), expedition=expeditionView(room);
    if(state.mapMode==='crows')expedition.scoutFindings=scoutFindings(room,visibility);
    const visibleHolders=localStashes(room)?new Set(state.mapMode==='classic'
      ?classicHolders(active,room.expedition,()=>true,expedition.stores).map(h=>h.id)
      :[...active.map(h=>h.id),...expedition.stores.map(s=>s.id)]):undefined;
    const inventory=room.inventory&&{...room.inventory,entries:room.inventory.entries.filter(row=>!inactive.has(row.holder)&&(!visibleHolders||visibleHolders.has(row.holder)))};
    const roster=room.roster&&{...room.roster,pets:(room.roster.pets??[]).filter(row=>!inactive.has(row.heroId))};
    const homeCycle=crowVillageCycleHome(room);
    return {...view, ...(state.mapMode==='crows'&&{returnXp:returnXpView(room)}), ...(homeCycle&&{villageCycleHome:homeCycle.owner}), ...masterRouteSummary(room.routeJournal), ...(room.routeLineageId && {routeLineageId:room.routeLineageId}),
      ...(room.routeHistoryPartial && {
      routeHistoryPartial:true, routeKnownThrough:lastKnownRouteOrder(room.routeJournal)
    }),
      expedition,heroCards:active.map(({manualUndo:_undo,...card})=>villageNpcHeroProjection(room,card)), ...(['classic','crows'].includes(state.mapMode)&&{
        archivedHeroCards:(room.heroCards??[]).filter(card=>card.archived&&!villageNpcHired(room,card.id)).map(({id,name})=>({id,name})),
      }), ...(state.mapMode === 'crows' && {
        crowItemActivations:lastCrowItemActivations(room.rollHistory,active,true,room.expedition?.procedure?.last?.serial??0),
        inventoryTradeRecipients:crowTradeRecipients(room),
        roster:rosterView(roster, active, true, inventory, expedition.stores,expedition.heroes.filter(h=>!h.away).map(h=>h.id)),
        heroVillages:crowVillages(room).map(point => {
          const names=linkedVillageNames(room,point);
          return {id:noteIdOf(point),name:point.authorFields?.name||point.label||`${point.q}, ${point.r}`,q:point.q,r:point.r,
            ...(names&&{names})};
        })
      }),
      ...(state.mapMode==='classic'&&{classicInventory:classicInventoryProjection(room,active,inventoryRows(inventory,undefined,room.referenceLibrary),expedition.stores)}),
      ...(room.inventory && {inventory:inventoryRows(state.mapMode === 'crows' ? projectCrowCarriedInventory(inventory,room.roster) : inventory, undefined, room.referenceLibrary)}), ...(room.referenceLibrary && {referenceLibrary:room.referenceLibrary}), ...masterHeroAccess(room.heroAccess), ...(displayWeather && {weather:displayWeather}), ...(confirmedTravel && {confirmedTravel}), ...(confirmWaitMs && {confirmWaitMs}),
      pois: [...pois.values()].flat().map(point =>
      projectPoint(pointArtwork(point), point, room, {master:true,visit})), marks: room.marks, routes: room.routes,
      playerPath, playerUrl, history, ...(room.detachedMasterRecords?.length && {detachedRecords:room.detachedMasterRecords}), visibility, visibilityOverrides:room.visibilityOverrides??{}, ...(room.overview&&{overview:{connected:true,high:room.overview.high}}), mapVersion:roomMapVersion(room), masterLines: room.masterLines ?? []};
  }
  const artwork=guestMapArtwork(room);
  Object.assign(view,artwork);
  if(state.mapMode==='crows'&&state.position)view.crowRange=guestCrowRange(room,artwork);
  for (const group of ['pois', 'marks', 'routes']) {
    const pointsById = group === 'pois' ? new Map([...pois.values()].flat().map(point => [noteIdOf(point), point])) : null;
    const items = view[group].map(item => {
      if (!pointsById) return group==='routes'?guestRouteArtwork(item,room):stripVisibilityKey(item);
      return stripVisibilityKey(projectPoint(item, item.noteId && pointsById.get(item.noteId),room,{playerId,visit}));
    });
    view[group] = visibilityMode === 'remembered' ? [...new Map(items.map(item => [JSON.stringify(item), item])).values()] : items;
  }
  if(view.villageNpcs){const namedPoints=new Set(view.pois.filter(p=>p.fields?.name).map(p=>p.noteId));if(view.villageVisitNoteId)namedPoints.add(view.villageVisitNoteId);view.villageNpcs=view.villageNpcs.map(row=>{if(namedPoints.has(row.pointId)||villageNpcLocationKnown(room,row.id,playerId))return row;const {pointId:_privatePoint,...known}=row;return known;});if(!view.villageNpcs.length)delete view.villageNpcs;}
  const weather = displayWeather?.enabled ? displayWeather.current : null;
  const referenceReading = projectReferenceReading(room.referenceLibrary, playerId);
  // The public map only needs to know whether travel is blocked by a
  // requested/active camp, not which private GM decision paused the rest.
  const worldText=publicWorldText(room);
  return {...(room.overview?publicOverviewProjection(room,view):view), ...(worldText&&{world:worldText}), ...(state.mapMode==='crows'&&room.expedition?.procedure?.rest&&{crowCampPhase:true}), ...(state.proposal!==null&&playerId&&state.proposalOwner===playerId&&{canCancelProposal:true}), ...(referenceReading.length && {referenceReading}),
    ...(room.notesRoomId && {notesRoomId: room.notesRoomId}), ...(weather && {weather, ...(room.weather?.format && {weatherFormat:room.weather.format}),...(['crows','classic'].includes(state.mapMode)&&room.calendar?.climate&&{weatherClimate:room.calendar.climate})})};
}

// The private editor export contains confirmed gameplay only. The map is
// exported by the editor and proposals stay in the live room.
export function confirmedRoomSnapshot(room) {
  const {position, revision, rotated, mapMode} = room.state;
  return {schema: 1, position, revision, rotated, mapMode, history: room.history, mapVersion:roomMapVersion(room),
    visibilityMode:room.overview?'remembered':room.visibilityMode ?? 'current', ...(room.calendar && {calendar:room.calendar}),
    ...(room.timedEffects && {timedEffects:room.timedEffects}), ...(room.weather && {weather:room.weather}),...(room.dungeonClock&&{dungeonClock:room.dungeonClock}),...(room.dungeon&&{dungeon:room.dungeon}),...(room.dungeonTurnMinutes!==undefined&&{dungeonTurnMinutes:room.dungeonTurnMinutes})};
}

// Full backup is opt-in on the authenticated master endpoint. Keep
// credentials and the in-flight move out of the recoverable state.
function canonicalMasterMap({schema, version, generation, map, counters, ui, oneMileDraft, oneMileDraftHistory}) {
  return {schema, version, ...(generation !== undefined && {generation}), map, counters, ui,
    ...(oneMileDraft && {oneMileDraft}), ...(oneMileDraftHistory && {oneMileDraftHistory})};
}

// Private notes are retained in the author save only. Adapt serialized
// geography to the same owner validator the map editor uses.
function noteOwnersMap(map) {
  return {...map, hexTerrainByKey:new Map(Object.entries(map.terrainByHexKey ?? {})),
    waterPoiByKey:new Map(Object.entries(map.waterPoiByHexKey ?? {})), gmNotesByHexKey:map.gmNotesByHexKey ?? {}};
}

function validAuthorNoteLayers(map) {
  if (map.gmEntityNotes === undefined && map.gmEntityNotePoiIds === undefined) return true;
  return validGmNoteLayers(noteOwnersMap(map));
}

// The master document is already stored and exported. Refer to its exact text
// for matching point descriptions, which can be much larger than the artwork.
export function compactPointDescriptions(points, save) {
  return points.map(point => {
    const {description, ...authorFields} = point.authorFields ?? {};
    if (description === undefined || pointDescription(save?.map, point) !== description) return point;
    return {...point, descriptionFromSave:true, authorFields:Object.keys(authorFields).length ? authorFields : undefined};
  });
}

export function needsPointDescriptions(room, guestView, playerId) {
  const visible = guestView && new Set(guestView.pois.map(point => point.noteId));
  return [...room.pois.values()].some(points => points.some(point => {
    if (!point.descriptionFromSave || point.authorFields?.description) return false;
    const id = noteIdOf(point);
    return !visible || (visible.has(id) && (room.fieldPermissions?.[id]?.includes('description') ||
      (playerId && room.personalPointFields?.[id]?.description?.includes(playerId))));
  }));
}

export function hydratePointDescriptions(room, save = room.authorSave) {
  if (!needsPointDescriptions(room)) return room;
  return {...room, pois:new Map([...room.pois].map(([hex, points]) => [hex, points.map(point => {
    if (!point.descriptionFromSave || point.authorFields?.description) return point;
    const description = pointDescription(save?.map, point);
    if (typeof description !== 'string' || !description.trim()) throw new Error('Saved point description unavailable');
    return {...point, authorFields:{...point.authorFields, description}};
  })]))};
}

export async function confirmedMasterBackup(room, digestMap) {
  const snapshot = {
    ...confirmedRoomSnapshot(room),
    timedEffects:room.timedEffects ?? [],
    recovery: {
      version: 1,
      mapDigest: room.mapDigest,
      ...(room.dungeonHistory&&{dungeonHistory:room.dungeonHistory}),
      ...(room.villageVisit&&{villageVisit:room.villageVisit}),
      ...(room.villageNpcs&&{villageNpcs:room.villageNpcs}),
      ...(room.battleScene && {battleScene:room.battleScene}),
      ...(room.battleSceneArchive && {battleSceneArchive:room.battleSceneArchive}),
      mapMemory: room.mapMemory ?? {cells: {}, areas: {}},
      ...(room.overview&&{overview:room.overview}),
      visibilityOverrides: room.visibilityOverrides ?? {},
      fieldPermissions: room.fieldPermissions ?? {},
      ...(Object.keys(room.personalPointFields ?? {}).length && {personalPointFields:room.personalPointFields}),
      ...(Object.keys(room.placeDescriptionEdits ?? {}).length && {placeDescriptionEdits:room.placeDescriptionEdits}),
      ...(Object.keys(room.placeReferences ?? {}).length && {placeReferences:room.placeReferences}),
      pointIdentities: Object.fromEntries([...room.pois.values()].flat()
        .filter(point => point.visibilityKey).map(point => [point.visibilityKey, noteIdOf(point)])),
      artwork: {cells: [...room.cells.values()], pois: compactPointDescriptions([...room.pois.values()].flat(), room.authorSave),
        routes: room.routes, marks: room.marks, masterLines: room.masterLines,
        crossingArtworkVersion: room.crossingArtworkVersion},
      detachedRecords: room.detachedMasterRecords ?? [],
      routeHistory: {
        journal:routeHistoryForBackup(room.routeJournal),
        boundary:{revision:room.state.revision, position:room.state.position,
          lineageId:room.routeLineageId ?? await digestMap(['vtt-route-lineage', room.masterKey])},
        partial:room.routeHistoryPartial === true
      },
      ...(room.rollHistory?.length && {rollHistory:room.rollHistory.map(historyEntryForBackup)}),
      ...(room.referenceLibrary && {referenceLibrary:room.referenceLibrary}),
      ...(room.inventory && {inventory:room.inventory}),
      ...(room.expedition && {expedition:navigationForBackup(room.expedition)}), ...(room.roster && {roster:room.roster}),
      heroes: {
        version:1,
        cards:room.heroCards ?? [],
        players:(room.heroAccess?.players ?? []).map(({id, name}) => ({id, name})),
        assignments:room.heroAccess?.assignments ?? {}
      }
    }
  };
  return {...snapshot, backupSeal: await backupSeal(room, snapshot, digestMap)};
}

// Binds the confirmed state to its room and protects against accidental
// truncation or edits to a backup. Access still requires current master authority.
const backupSeal = (room, snapshot, digestMap) => digestMap(['vtt-master-backup-v1', room.masterKey, snapshot]);

async function readMasterBackup(masterKey, request, digestMap) {
  const {snapshot, save} = request ?? {};
  if (!/^[\w-]{32}$/.test(masterKey) || snapshot?.schema !== 1 || snapshot.recovery?.version !== 1 ||
      save?.schema !== 'hexcrawl-map' || !save.map || readMapMode(save) !== snapshot.mapMode ||
      !Number.isSafeInteger(snapshot.revision) || snapshot.revision < 0) return;
  const {backupSeal:seal, ...confirmed} = snapshot;
  if (typeof seal !== 'string' || seal !== await backupSeal({masterKey}, confirmed, digestMap) ||
      confirmed.recovery.mapDigest !== await digestMap([confirmed.mapMode, save.map])) return;
  try {
    if (!validAuthorNoteLayers(save.map)) return;
    if(confirmed.recovery.villageNpcs!==undefined&&(confirmed.mapMode!=='crows'||!readVillageNpcs(confirmed.recovery.villageNpcs)))return;
    if(confirmed.recovery.dungeonHistory!==undefined&&(confirmed.mapMode!=='crows'||!readDungeonHistory(confirmed.recovery.dungeonHistory)))return;
    if(confirmed.dungeon!==undefined&&(!readDungeon(confirmed.dungeon)||confirmed.mapMode!=='crows'||!confirmed.dungeonClock))return;
    if(confirmed.dungeonClock!==undefined&&(!readDungeonClock(confirmed.dungeonClock)||confirmed.mapMode!=='crows'))return;
    if(confirmed.dungeonTurnMinutes!==undefined&&(!readDungeonTurnMinutes(confirmed.dungeonTurnMinutes)||confirmed.mapMode!=='crows'))return;
    readBattleWorkspace(confirmed.recovery.battleScene,confirmed.recovery.battleSceneArchive,confirmed.position);
    if(confirmed.recovery.overview!==undefined&&!readOverview(confirmed.recovery.overview))return;
    if (confirmed.recovery.referenceLibrary !== undefined) readReferenceLibrary(confirmed.recovery.referenceLibrary);
    const route = confirmed.recovery.routeHistory;
    if (route !== undefined && (typeof route?.partial !== 'boolean' ||
        !isRouteLineage(route.boundary?.lineageId) ||
        route.boundary?.revision !== confirmed.revision ||
        (confirmed.position === null ? route.boundary.position !== null
          : route.boundary.position?.q !== confirmed.position?.q || route.boundary.position?.r !== confirmed.position?.r))) return;
  } catch {
    return;
  }
  return confirmed;
}

function recoveredReferenceLibrary(recovery) {
  if (recovery.referenceLibrary === undefined) return;
  const library = readReferenceLibrary(recovery.referenceLibrary);
  // A file restores acceptance receipts, not an expired delivery queue.
  return {...library, results:library.results.map(result => result.publication
    ? {...result, publication:{...result.publication, delivered:true}}
    : result)};
}

function recoveredRouteHistory(recovery) {
  const route = recovery.routeHistory;
  if (!route || route.journal === null) return {routeHistoryPartial:route?.partial ?? true};
  const {journal, complete} = readConfirmedRoutePrefix(route.journal, route.boundary);
  return {routeJournal:journal ?? undefined, routeHistoryPartial:route.partial || !complete};
}

function recoveryHeroState(heroes) {
  if (heroes === undefined) return {};
  if (heroes?.version !== 1 || !Array.isArray(heroes.players) || heroes.players.some(player =>
    !player || typeof player !== 'object' || Object.hasOwn(player, 'digest'))) throw new Error('Invalid saved hero access');
  const heroCards = readStoredHeroCards(heroes.cards);
  if (!heroCards) throw new Error('Invalid saved hero cards');
  const heroAccess = readStoredHeroAccess({revision:0,
    players:heroes.players.map(({id, name}) => ({id, name, digest:null})), assignments:heroes.assignments}, heroCards);
  if (!heroAccess) throw new Error('Invalid saved hero assignments');
  return {heroCards, heroAccess};
}

export async function recoverMasterBackup(masterKey, request, digestMap, poiPaths) {
  const confirmed = await readMasterBackup(masterKey, request, digestMap);
  if (!confirmed) throw new Error('Invalid master backup');
  const {recovery} = confirmed;
  if (recovery.detachedRecords !== undefined && !Array.isArray(recovery.detachedRecords)) throw new Error('Invalid saved master records');
  const heroState = recoveryHeroState(recovery.heroes);
  const {position, rotated, mapMode} = confirmed;
  const state = {position, rotated, mapMode, revision:0, proposal:null};
  const save = canonicalMasterMap({...request.save, ui:{...request.save.ui, isMapRotated:rotated}});
  const {cells, pois, routes, marks, masterLines, crossingArtworkVersion} = recovery.artwork;
  // The opening path allocates new room and invitation keys before storing this room.
  return hydratePointDescriptions(restoreRoom({
    cells, pois, routes, marks, masterLines, crossingArtworkVersion, ...heroState, referenceLibrary:recoveredReferenceLibrary(recovery),
    inventory:recovery.inventory, expedition:recovery.expedition, roster:recovery.roster, battleScene:recovery.battleScene, battleSceneArchive:recovery.battleSceneArchive,
    ...recoveredRouteHistory(recovery), rollHistory:recovery.rollHistory, routeLineageId:crypto.randomUUID(),
    state, history:confirmed.history, masterKey, playerPath:null,
    mapDigest:recovery.mapDigest, calendar:confirmed.calendar, timedEffects:confirmed.timedEffects, weather:confirmed.weather,dungeonClock:confirmed.dungeonClock,dungeon:confirmed.dungeon,dungeonTurnMinutes:confirmed.dungeonTurnMinutes,dungeonHistory:recovery.dungeonHistory,villageVisit:recovery.villageVisit,villageNpcs:recovery.villageNpcs,
    visibilityMode:confirmed.visibilityMode,
    mapMemory:recovery.mapMemory, overview:recovery.overview, visibilityOverrides:recovery.visibilityOverrides, fieldPermissions:recovery.fieldPermissions,
    personalPointFields:recovery.personalPointFields, placeDescriptionEdits:recovery.placeDescriptionEdits,
    placeReferences:recovery.placeReferences,
    authorSave:save, detachedMasterRecords:recovery.detachedRecords ?? []
  }, poiPaths), save);
}

export function currentMasterDocument(room) {
  return {
    snapshot: confirmedRoomSnapshot(room),
    ...(room.authorSave && {save: {...room.authorSave, ui: {...room.authorSave.ui, isMapRotated:room.state.rotated}}}),
    detachedRecords: room.detachedMasterRecords ?? []
  };
}

function mapObjectNameKeys(map, room) {
  const keys = new Set(Object.keys(map.editorNames ?? {}).filter(name =>
    name.startsWith('rapid:') || name.startsWith('waterfall:')));
  for (const road of map.roads ?? []) {
    if (road.segments?.length) keys.add('road:' + road.id);
  }
  for (const sea of map.seas ?? []) keys.add('sea:' + sea.id);
  for (const obstacle of map.obstacles ?? []) keys.add('obstacle:' + obstacle.id);
  for (const crossing of map.crossings ?? []) keys.add('crossing:' + crossing.key);
  for (const route of room.routes) {
    if (route.kind !== 'rapid' || !route.visibilityKey) continue;
    const [, riverId, edge] = route.visibilityKey.split(':');
    if (edge) keys.add('rapid:' + riverId + ':' + edge.replace(/d/g,'.').replace(/_/g,'|'));
  }
  const waterfalls = room.marks.filter(mark => mark.kind === 'waterfall');
  for (const river of map.rivers ?? []) {
    for (const vertex of river.vertexPath ?? []) {
      if (waterfalls.some(mark => Math.hypot(mark.x - vertex.x, mark.y - vertex.y) < 1e-7)) {
        keys.add('waterfall:' + vertex.key);
      }
    }
  }
  return keys;
}

function pointsByLocator(room) {
  return new Map([...room.pois.values()].flat().filter(point => point.visibilityKey)
    .map(point => [pointSourceLocator(point.visibilityKey), point]));
}

function samePointBindings(atLiveHex = [], atRestoredHex = []) {
  const liveIds = new Set(atLiveHex.map(noteIdOf));
  const restoredIds = new Set(atRestoredHex.map(noteIdOf));
  return liveIds.size === restoredIds.size && [...liveIds].every(id => restoredIds.has(id));
}

function detachedRecordKey({kind, key, value, pointIds}) {
  if (pointIds?.length) return JSON.stringify([kind, 'points', pointIds]);
  // Older backups have no point identity. Match identical records while
  // preserving distinct texts at the same former location.
  const contents = typeof value === 'string' ? value : [value?.ru, value?.en];
  return JSON.stringify([kind, 'contents', key, contents]);
}

const sameAddress = (a, b) => !!a && !!b && a.q === b.q && a.r === b.r;

function mergePrivateAuthorNotes(saved, destination, live, restoredRoom, liveRoom, detached) {
  const values = {...saved.map.gmEntityNotes};
  const aliases = {...destination.gmEntityNotePoiIds};
  if (!live.map.gmEntityNotes) return {values, aliases};
  const destinationOwners = noteOwnersMap(destination);
  const restoredOwners = liveGmNoteOwners(destinationOwners);
  const restoredLocators = poiNameLocators(destinationOwners);
  const liveOwners = liveGmNoteOwners(noteOwnersMap(live.map));
  const oldPhysicalPoints = new Map([...pointsByLocator(restoredRoom)]
    .flatMap(([locator, point]) => {
      const identity = noteIdOf(point);
      return identity && pointSourceIdPattern.test(identity) ? [[identity, locator]] : [];
    }));
  const livePoints = pointsByLocator(liveRoom);
  const liveAliases = new Map(Object.entries(live.map.gmEntityNotePoiIds ?? {})
    .map(([locator, id]) => [id, locator]));
  const usedIds = new Set([...Object.values(aliases), ...Object.values(destination.vttPoiSourceIds ?? {})]);
  const oldRegions = new Map(saved.map.regions.map(region => [region.id, region]));
  const liveRegions = new Map(live.map.regions.map(region => [region.id, region]));
  const oldRealms = new Map((saved.map.kingdoms ?? []).map(realm => [realm.id, realm]));
  const liveRealms = new Map((live.map.kingdoms ?? []).map(realm => [realm.id, realm]));
  const sameRegion = id => sameAddress(oldRegions.get(id)?.anchorHex, liveRegions.get(id)?.anchorHex);
  // Numbered map owners (unlike Point UUIDs) are scoped to a world. A recovery
  // has already been checked against this room; require geographic continuity
  // as well before preserving notes across two snapshots of its author map.
  const regionContinuity = [...oldRegions.keys()].some(sameRegion);
  const oldSeed = saved.generation?.masterSeed;
  const liveSeed = live.generation?.masterSeed;
  const waterContinuity = oldRegions.size === 0 && liveRegions.size === 0 &&
    [...restoredRoom.cells.keys()].some(coord => liveRoom.cells.has(coord));
  const sameWorld = oldSeed === liveSeed && (regionContinuity || waterContinuity);
  for (const [owner, value] of Object.entries(live.map.gmEntityNotes)) {
    if (!liveOwners.has(owner)) continue;
    const [kind, suffix] = owner.split(':');
    const id = Number(suffix);
    let present = restoredOwners.has(owner);
    if (!present && kind === 'poi' && liveAliases.has(suffix) && !usedIds.has(suffix)) {
      // The old file can predate the first note (and private alias). Carry the
      // alias back only when both sides have the same actual server point ID,
      // not merely a matching hex, locator, or synthetic legacy identity.
      const current = livePoints.get(liveAliases.get(suffix));
      const target = current && oldPhysicalPoints.get(noteIdOf(current));
      if (target && restoredLocators.has(target) && !Object.hasOwn(aliases,target) &&
          !destination.vttPoiSourceIds?.[target]) {
        aliases[target] = suffix;
        usedIds.add(suffix);
        present = true;
      }
    }
    const matches = present && (kind === 'poi' || sameWorld && (
      kind === 'world' || kind === 'hex' || kind === 'region' && sameRegion(id) ||
      kind === 'realm' && sameAddress(oldRealms.get(id)?.origin, liveRealms.get(id)?.origin) &&
        sameAddress(oldRealms.get(id)?.anchor, liveRealms.get(id)?.anchor)
    ));
    if (matches) {
      // The empty string is intentional; replacing it with the older text
      // would resurrect a note that the GM cleared.
      values[owner] = value;
      continue;
    }
    if (value) {
      const record = {kind:'gmEntityNotes', key:owner, value, ...(kind === 'poi' && {pointIds:[suffix]})};
      detached.set(detachedRecordKey(record), record);
    }
  }
  return {values, aliases};
}

function mergeNewerMasterRecords(saved, liveRoom, restoredRoom, firstDetached) {
  const savedMap = saved.map;
  const next = {...savedMap};
  const latest = liveRoom.authorSave.map;
  const detached = new Map(firstDetached.map(record => [detachedRecordKey(record), record]));
  const restoredPointLocators = new Map([...pointsByLocator(restoredRoom)]
    .map(([locator, point]) => [noteIdOf(point), locator]));
  const livePoints = pointsByLocator(liveRoom);
  const oldObjects = mapObjectNameKeys(savedMap, restoredRoom);
  const liveObjects = mapObjectNameKeys(latest, liveRoom);
  const namesTransferred = new Set();
  const placeDescriptions = {...savedMap.vttPoiDescriptionsById};
  const placeSources = {...savedMap.vttPoiSourceIds};
  const placesTransferred = new Map();
  for (const [locator, point] of livePoints) {
    const description = placeDescription(latest, point.sourceId);
    if (description === undefined) continue;
    const target = restoredPointLocators.get(noteIdOf(point));
    if (target !== undefined) {
      placeSources[target] = point.sourceId;
      placeDescriptions[point.sourceId] = description;
      placesTransferred.set(target, point.sourceId);
    } else {
      const record = {kind:'vttPoiDescriptionsById', key:locator, value:description, pointIds:[point.sourceId]};
      detached.set(detachedRecordKey(record), record);
    }
  }
  if (placesTransferred.size) {
    next.vttPoiSourceIds = placeSources;
    next.vttPoiDescriptionsById = placeDescriptions;
  }
  for (const kind of ['gmNotesByHexKey', 'editorNames']) {
    const values = {...savedMap[kind]};
    for (const [locator, value] of Object.entries(latest[kind] ?? {})) {
      const hexNote = kind === 'gmNotesByHexKey';
      const point = locator.startsWith('poi:') || locator.startsWith('waterPoi:');
      const livePoint = !hexNote && point ? livePoints.get(locator) : undefined;
      // A hex note also supplies the author description of its points. Keep a
      // newer note separate if restoring different points with their old grants.
      const sameLocation = hexNote ? restoredRoom.cells.has(locator) &&
        samePointBindings(liveRoom.pois.get(locator), restoredRoom.pois.get(locator))
        : !point && oldObjects.has(locator) && liveObjects.has(locator);
      const target = sameLocation ? locator :
        livePoint ? restoredPointLocators.get(noteIdOf(livePoint)) : undefined;
      if (target !== undefined) {
        if (JSON.stringify(value) === JSON.stringify(values[target])) continue;
        values[target] = value;
        if (kind === 'editorNames') namesTransferred.add(target);
      } else {
        const points = hexNote ? liveRoom.pois.get(locator) ?? [] : livePoint ? [livePoint] : [];
        const pointIds = [...new Set(points.map(point => point.sourceId ?? noteIdOf(point)).filter(Boolean))].sort();
        const record = {kind, key:locator, value, ...(pointIds.length && {pointIds})};
        detached.set(detachedRecordKey(record), record);
      }
    }
    if (Object.keys(values).length) next[kind] = values;
  }
  if (savedMap.gmEntityNotes || latest.gmEntityNotes) {
    const {values, aliases} = mergePrivateAuthorNotes(saved, next, liveRoom.authorSave, restoredRoom, liveRoom, detached);
    if (Object.keys(values).length) next.gmEntityNotes = values;
    if (Object.keys(aliases).length) next.gmEntityNotePoiIds = aliases;
  }
  return {map:next, detachedMasterRecords:[...detached.values()], namesTransferred, placesTransferred};
}

export async function applyMasterBackup(room, request, digestMap, poiPaths) {
  const {snapshot, save, expectedRevision, policy} = request ?? {};
  if (expectedRevision !== room.state.revision) return {status:409, code:'room-changed'};
  if (!['replace-all', 'keep-newer'].includes(policy) || snapshot?.revision >= expectedRevision ||
      snapshot?.mapMode !== room.state.mapMode) return {status:400, code:'invalid-backup'};
  const confirmed = await readMasterBackup(room.masterKey, request, digestMap);
  if (!confirmed) return {status:400, code:'invalid-backup'};
  const {recovery} = confirmed;
  const calendar = confirmed.calendar === undefined ? room.calendar : readVttCalendar(confirmed.calendar);
  if (confirmed.calendar !== undefined && !calendar) return {status:400, code:'invalid-backup'};
  const timedEffects = confirmed.timedEffects === undefined
    ? room.timedEffects
    : readVttTimedEffects(confirmed.timedEffects);
  if (confirmed.timedEffects !== undefined && !timedEffects) return {status:400, code:'invalid-backup'};
  if (policy === 'keep-newer' && !room.authorSave) return {status:409, code:'master-document-unavailable'};

  const state = {position:confirmed.position, revision:room.state.revision + 1, rotated:confirmed.rotated,
    mapMode:confirmed.mapMode, proposal:null};
  const restored = hydratePointDescriptions(restoreRoom({...recovery.artwork, state,routeInputRevision:state.revision, history:confirmed.history, masterKey:room.masterKey,
    playerPath:room.playerPath, retiredPlayerKeys:room.retiredPlayerKeys, mapDigest:recovery.mapDigest,
    notesRoomId:room.notesRoomId, visibilityMode:confirmed.visibilityMode, calendar, timedEffects, mapMemory:recovery.mapMemory, overview:recovery.overview,
    weather:confirmed.weather ?? room.weather, dungeonClock:confirmed.dungeonClock,dungeon:confirmed.dungeon,dungeonTurnMinutes:confirmed.dungeonTurnMinutes,villageVisit:recovery.villageVisit,
    villageNpcs:policy==='keep-newer'?(room.villageNpcs??recovery.villageNpcs):recovery.villageNpcs,
    dungeonHistory:policy==='keep-newer'&&room.dungeonHistory?{
      complete:room.dungeonHistory.complete&&recovery.dungeonHistory?.complete===true,
      visited:[...new Set([...room.dungeonHistory.visited,...(recovery.dungeonHistory?.visited??[])])]}:recovery.dungeonHistory, heroCards:room.heroCards, heroAccess:room.heroAccess, inventory:room.inventory,
    ...(policy==='keep-newer'&&(room.battleScene||room.battleSceneArchive)
      ? {battleScene:room.battleScene,battleSceneArchive:room.battleSceneArchive}
      : {battleScene:recovery.battleScene,battleSceneArchive:recovery.battleSceneArchive}),
    expedition:policy === 'keep-newer' ? room.expedition : recovery.expedition, roster:policy === 'keep-newer' ? room.roster : recovery.roster,
    ...recoveredRouteHistory(recovery),
    rollHistory:policy === 'keep-newer' ? room.rollHistory ?? recovery.rollHistory : recovery.rollHistory,
    routeLineageId:crypto.randomUUID(),
    referenceLibrary:policy === 'keep-newer' ? room.referenceLibrary ?? recoveredReferenceLibrary(recovery)
      : recoveredReferenceLibrary(recovery) ?? room.referenceLibrary,
    visibilityOverrides:recovery.visibilityOverrides, fieldPermissions:recovery.fieldPermissions,
    personalPointFields:recovery.personalPointFields, placeDescriptionEdits:recovery.placeDescriptionEdits,
    placeReferences:recovery.placeReferences,authorSave:save}, poiPaths), save);
  let map = save.map;
  let detachedMasterRecords = recovery.detachedRecords ?? [];
  if (policy === 'keep-newer') {
    const merged = mergeNewerMasterRecords(save, room, restored, [...detachedMasterRecords, ...(room.detachedMasterRecords ?? [])]);
    ({map, detachedMasterRecords} = merged);
    const currentPoints = new Map([...room.pois.values()].flat().map(point => [noteIdOf(point), point]));
    // A live record carries its live disclosure, even when only the grant
    // changed. A detached record never grants access to the snapshot's text.
    const permissions = {...restored.fieldPermissions};
    const personalFields = {...restored.personalPointFields};
    const descriptionEdits = {...restored.placeDescriptionEdits};
    restored.pois = new Map([...restored.pois].map(([hex, points]) => [hex, points.map(({descriptionFromSave: _previousDescription, ...point}) => {
      const locator = pointSourceLocator(point.visibilityKey);
      const current = currentPoints.get(noteIdOf(point));
      const useCurrentName = current && merged.namesTransferred.has(locator);
      const name = useCurrentName ? current.authorFields?.name : point.authorFields?.name;
      const id = noteIdOf(point);
      const migratedSource = merged.placesTransferred.get(locator);
      const boundPoint = migratedSource ? {...point, sourceId:migratedSource} : point;
      if (current && id) {
        const currentEdit = room.placeDescriptionEdits?.[id];
        if (currentEdit !== undefined) descriptionEdits[id] = currentEdit;
        const useCurrentDescription = currentEdit !== undefined || migratedSource !== undefined ||
          (placeDescription(map, boundPoint.sourceId) === undefined &&
            samePointBindings(room.pois.get(hex), restored.pois.get(hex)) &&
            typeof room.authorSave.map.gmNotesByHexKey?.[hex] === 'string');
        const sourceFor = field => {
          const currentField = field === 'description' ? useCurrentDescription : useCurrentName || (
            current.authorFields?.name !== undefined && current.authorFields.name === name);
          return currentField ? room : restored;
        };
        const fields = pointFields.filter(field => sourceFor(field).fieldPermissions?.[id]?.includes(field));
        if (fields.length) permissions[id] = fields;
        else delete permissions[id];
        personalFields[id] = Object.fromEntries(pointFields.flatMap(field => {
          const recipients = sourceFor(field).personalPointFields?.[id]?.[field];
          return recipients ? [[field, recipients]] : [];
        }));
      }
      const authorFields = readPointFields({name, description:pointDescription(map, boundPoint)});
      return {...boundPoint, ...(current?.discoveryEdited&&{discovery:current.discovery,discoveryEdited:true,discoveryBase:current.discoveryBase??null}), authorFields};
    })]));
    restored.fieldPermissions = permissions;
    restored.personalPointFields = retainPersonalFields(restored.pois, personalFields, restored.heroAccess);
    restored.placeDescriptionEdits = retainPlaceDescriptionEdits(restored.pois, descriptionEdits);
    const links = {...restored.placeReferences};
    for (const id of currentPoints.keys()) {
      if (room.placeReferences?.[id]) links[id] = room.placeReferences[id];
      else delete links[id];
    }
    restored.placeReferences = retainPlaceReferences(restored.pois, links);
    for (const [locator, point] of pointsByLocator(room)) {
      const id = noteIdOf(point);
      const text = room.placeDescriptionEdits?.[id];
      if (!text || Object.hasOwn(restored.placeDescriptionEdits,id)) continue;
      const record = {kind:'placeDescriptionEdits',key:locator,value:text,pointIds:[id]};
      const prior = detachedMasterRecords.findIndex(entry => entry.kind === record.kind && entry.pointIds?.includes(id));
      if (prior === -1) detachedMasterRecords.push(record);
      else detachedMasterRecords[prior] = record;
    }
    restored.mapDigest = await digestMap([state.mapMode, map]);
  }
  const restoredSave = canonicalMasterMap({...save, map, ui:{...save.ui, isMapRotated:state.rotated}});
  return {room:syncVillageNpcs(reconcileVillageVisit({...restored, authorSave:restoredSave, detachedMasterRecords}))};
}

export function confirmedMasterView(room) {
  const {position, revision, rotated, mapMode, history, cells, currentKeys, routes, marks, pois, masterLines, mapVersion, visibilityMode, calendar, timedEffects, weather,dungeonClock,dungeonTurnMinutes} = roomView(room, true);
  return {schema: 1, position, revision, rotated, mapMode, history, cells, currentKeys, routes, marks, pois, masterLines, mapVersion, visibilityMode,
    ...(calendar && {calendar}), ...(timedEffects && {timedEffects}), ...(weather && {weather}),...(dungeonClock&&{dungeonClock}),...(room.dungeon&&{dungeon:room.dungeon}),...(dungeonTurnMinutes!==undefined&&{dungeonTurnMinutes})};
}

export const maxRoomActionBytes = 64 * 1024;
export const roomLaunchLifetimeMs = 5 * 60 * 1000;

export function serialiseRoom(room) {
  const {travelMemory, ...stored} = room;
  const replayable = travelMemory && activeTravel(room);
  return {...stored, ...(replayable && {travelMemory}),
    cells: [...room.cells.values()], pois: [...room.pois.values()].flat()};
}

const memoryGroups = ['cells', 'areas'];
const travelReplayMs = 10_000;
const maxPreviousTravels = 4;

function travelMemoryUndo(before, after) {
  return Object.fromEntries(memoryGroups.map(group => {
    const oldItems = before?.[group] ?? {};
    const newItems = after[group];
    const keys = new Set([...Object.keys(oldItems), ...Object.keys(newItems)]);
    return [group, Object.fromEntries([...keys].filter(k =>
      oldItems[k] !== newItems[k] && JSON.stringify(oldItems[k]) !== JSON.stringify(newItems[k]))
      .map(k => [k, oldItems[k] ?? null]))];
  }));
}

export function activeTravel(room) {
  return confirmedTravelFor(room.state);
}

function pendingTravelMs(room) {
  const travel = activeTravel(room);
  const startedAt = room.travelMemory?.startedAt;
  if (!travel || travel.steps.length < 2 || startedAt === undefined) return 0;
  // Allow a connected guest to pick up the stream and display its last transition.
  const presentationEnd = startedAt + (travel.steps.length + 2) * travelStepMs;
  return Math.max(0, presentationEnd - Date.now());
}

// Replay only while guest coordinates belong to the same observation frame.
 // An entirely pinned world deliberately exposes absolute geography.
function sameOverviewFrame(frame,authority) {
  if(!authority.overview)return !frame.overview;
  if(!frame.overview)return false;
  const pinned=[...authority.cells.keys()].every(coord=>authority.visibilityOverrides?.['hex:'+coord]==='pin');
  if(pinned)return true;
  const a=frame.overview.knowledge,b=authority.overview.knowledge;
  const from=overviewOrigin(frame),to=overviewOrigin(authority);
  return a.local===b.local&&a.active===b.active&&from.q===to.q&&from.r===to.r;
}
export function guestTravelReplay(room, after, now = Date.now()) {
  if (typeof after !== 'string' || !/^\d{1,16}$/.test(after) || !Number.isSafeInteger(Number(after))) return null;
  const travel = activeTravel(room);
  const retained = room.travelMemory;
  if (!travel || !retained || Number(after) >= travel.revision || now - retained.startedAt > travelReplayMs) return null;

  let replayRoom = room;
  let replayTravel = travel;
  for (const {travel:previous, throughRevision, memory} of retained.previous ?? []) {
    if (Number(after) >= previous.revision || now - memory.startedAt > travelReplayMs) break;
    // Rewind newer routes first so their sightings cannot leak into an earlier arrival.
    replayRoom = rewindTravel(replayRoom, replayTravel, replayRoom.travelMemory);
    replayRoom.state.revision = throughRevision;
    replayRoom.travelMemory = memory;
    replayTravel = previous;
  }
  if ([replayTravel.from, ...routePositions(replayTravel.from, replayTravel.steps)]
    .some(position => hiddenTravelHex(room, position))) return null;
  if(room.overview){
    if(!readOverview(replayRoom.travelMemory?.overviewBefore))return null;
    // Bound eager validation; unlike the legacy streaming path, a connected
    // stream must not emit a first frame until the entire coordinate frame is safe.
    if(replayTravel.steps.length>128)return null;
    const frames=[...travelFrames(replayRoom,replayTravel)];
    if(!frames.every(frame=>sameOverviewFrame(frame.room,room)))return null;
    return {routeId:replayTravel.revision,frames:frames.values()};
  }
  return {routeId:replayTravel.revision, frames:travelFrames(replayRoom, replayTravel)};
}

function rewindTravel(room, travel, retained) {
  const mapMemory = Object.fromEntries(memoryGroups.map(group => {
    const items = {...room.mapMemory[group]};
    for (const [key, value] of Object.entries(retained.undo[group])) {
      if (value === null) delete items[key];
      else items[key] = value;
    }
    return [group, items];
  }));
  const added = new Set(retained.newSight ?? []);
  return {...room, state:{...room.state, position:travel.from, proposal:null, proposedRoute:undefined},
    history:room.history.filter(coord => !added.has(coord)), mapMemory,...(retained.overviewBefore&&{overview:retained.overviewBefore})};
}

export function travelFrameView(frame, current, authority, revision) {
  if(authority.overview&&!sameOverviewFrame(frame,authority))return null;
  const {visibilityMode, visibilityOverrides, fieldPermissions, personalPointFields,
    referenceLibrary, placeDescriptionEdits, calendar, timedEffects,dungeonClock,dungeonTurnMinutes,dungeon}=authority;
  if (hiddenTravelHex({visibilityOverrides}, frame.state.position)) return null;
  return {...frame, authorSave:authority.authorSave, weather:authority.weather, referenceLibrary, visibilityMode, visibilityOverrides, fieldPermissions, personalPointFields, placeDescriptionEdits, calendar, timedEffects,dungeonClock,dungeonTurnMinutes,dungeon, routeInputRevision:authority.routeInputRevision, state:{...frame.state, revision,
    ...(!current && {proposal:null, proposedRoute:undefined})}};
}

function* travelFrames(room, travel) {
  const positions = routePositions(travel.from, travel.steps);
  let frame = rewindTravel(room, travel, room.travelMemory);
  yield {room:frame, step:0, final:false};
  const seen = new Set(frame.history);
  for (const [index, position] of positions.entries()) {
    const final = index === positions.length - 1;
    if (!final) {
      if(!room.overview)for (const cell of visibleAt(room.cells, position)) seen.add(key(cell));
      frame = remember({...frame, state:{...frame.state, position}, history:room.overview?frame.history:[...seen]}, position);
    }
    yield {room:final ? room : frame, step:index+1, final};
  }
}

function nextWeather(previous, action, crows, classic=false) {
  const current = previous ?? {enabled:false, current:null};
  if (action.operation === 'enable') {
    return typeof action.enabled === 'boolean' && action.enabled !== current.enabled
      ? {...current, enabled:action.enabled} : null;
  }
  if (action.operation === 'format') {
    if (action.format === null) return {...current, enabled:false};
    return isVttWeatherFormat(action.format) ? {...current, enabled:true, format:action.format} : null;
  }
  if (!current.enabled) return null;
  const {startsAt:_startsAt,expiresAt:_expiresAt,...manual}=current;
  if (action.operation === 'choose' && weatherChoices(crows||classic).includes(action.weather)) return {...manual, current:action.weather};
  if (action.operation === 'roll') return {...manual, current:rollVttWeather(Math.random,crows)};
  return null;
}

function saveHeroAccess(room, access, heroCards = room.heroCards) {
  if (!access) return null;
  if (access === room.heroAccess && heroCards === room.heroCards) return room;
  const revision = room.heroAccess?.revision ?? 0;
  if (revision >= Number.MAX_SAFE_INTEGER) return null;
  return {...room, heroCards, heroAccess:{...access, revision:revision + 1}, state:nextPlaybackRevision(room.state)};
}

function crowPlaceInvariant(crow, previous, id, inventory) {
  const stock=(inventory?.entries??[]).filter(row=>row.holder===id&&row.quantity>0&&!row.containedIn);
  const unplaced=profile=>{
    const {anchors}=crowPlacement(profile,stock);
    return stock.filter(row=>!anchors.has(row.id)&&(profile?.wornItems?.[row.id]??0)<row.quantity).length;
  };
  return unplaced(crow)<=unplaced(previous);
}

const portableCopyKind='import-crow-hero';
const portableId=x=>typeof x==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);

export async function exportCrowHero(room,id,master,token,digestMap){
  if(room.state.mapMode!=='crows'||typeof id!=='string')return null;
  const player=master?undefined:await findHeroPlayer(room.heroAccess,token,digestMap);
  if(!master&&(!player||!controlsHero(room.heroAccess,id,player.id)))return null;
  const card=room.heroCards?.find(row=>row.id===id&&row.crow&&!row.archived);
  if(!card||card.crow.hirelingProfile)return null;
  const crow={...card.crow};
  if(crow.villageId){
    if(!master){
      const visible=(await roomHeroView(room,token,digestMap,true)).cards.find(row=>row.id===id)?.villageName;
      if(visible)crow.village=visible;else delete crow.village;
    }
    delete crow.villageId;
  }
  const vehicles=(room.roster?.vehicles??[]).filter(v=>v.ownerId===id&&!v.stashId).map(({ownerId,...v})=>v);
  const ownVehicles=new Set(vehicles.map(v=>v.id));
  const pets=(room.roster?.pets??[]).filter(row=>row.heroId===id&&!row.stashId).map(({id,type,label,stamina,vehicleId})=>({id,type,label,stamina,...(ownVehicles.has(vehicleId)&&{vehicleId})}));
  const activePets=new Set(pets.map(pet=>pet.id));
  const owned=(room.inventory?.entries??[]).filter(row=>row.holder===id&&row.quantity>0);
  const ownIds=new Set(owned.map(row=>row.id));
  const cargo=[];
  const excluded=new Map();
  for(const load of room.roster?.cargo??[]){
    if(!ownIds.has(load.entryId))continue;
    if(activePets.has(load.petId)||ownVehicles.has(load.vehicleId))cargo.push(load);else excluded.set(load.entryId,load.quantity);
  }
  const items=owned.flatMap(row=>{
    const amount=row.quantity-(excluded.get(row.id)??0);
    if(amount<=0)return [];
    const {id,name,gear,containedIn,cardId,dungeonFind,treasureFind,coinLots,rationUnits}=projectCrowStock(row,amount);
    const reference=room.referenceLibrary?.cards.find(row=>row.id===cardId&&row.type==='item');
    const equipment=(crow.armorEntry===id||crow.wornItems?.[id])&&!crowEquipment(gear)&&reference?.crowsEquipment;
    return [{id,name,quantity:amount,...(gear&&{gear}),...(containedIn&&{containedIn}),...(dungeonFind&&{dungeonFind:publicDungeonFind(dungeonFind)}),...(treasureFind&&{treasureFind}),...(coinLots&&{coinLots:publicCoinLots(coinLots)}),...(rationUnits&&{rationUnits}),...(equipment&&{equipment})}];
  });
  const retained=new Set(items.map(item=>item.id));
  for(const key of Object.keys(crow))if(crowCarryField.test(key)&&!retained.has(crow[key]))delete crow[key];
  const companions=[];
  for(const pet of room.expedition?.assets??[]){
    if(pet.holder!==id||pet.kind!=='pet')continue;
    if(!['Dog','Goat'].includes(pet.catalogue)||pet.seats!==0||pet.speed!==0)return null;
    companions.push({id:pet.id,type:pet.catalogue,name:pet.name});
  }
  const physical=items.filter(row=>!row.containedIn);
  const loaded=new Map(cargo.map(load=>[load.entryId,load.quantity]));
  const usable=physical.map(row=>({...row,quantity:row.quantity-(loaded.get(row.id)??0)-(crow.wornItems?.[row.id]??0)}));
  const used=crowPlacement(crow,usable).anchors;
  if(physical.some(row=>!used.has(row.id)&&(crow.wornItems?.[row.id]??0)+
      (loaded.get(row.id)??0)<row.quantity))return null;
  return remapCrowPortable({schema:'hexcrawl-crows-hero',version:1,edition:'PT3',
    hero:{name:card.name,description:card.description,crow,avatarId:getHeroAvatarId(card)},items,pets,cargo,...(vehicles.length&&{vehicles}),...(companions.length&&{companions})});
}

export function importedCrowHeroId(room,requestId){
  const receipt=room.inventory?.receipts.find(row=>row.id===requestId);
  return receipt?.change.startsWith(portableCopyKind+':')?receipt.source:undefined;
}

async function importCrowHero(room,action,master,{sharedHeroControl,heroAccessToken,digestMap}){
  if(!sharedHeroControl||room.state.mapMode!=='crows'||!portableId(action.requestId)||
      Object.keys(action).some(k=>!['kind','bundle','requestId'].includes(k)))return null;
  const player=master?undefined:await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
  if(!master&&!player)return null;
  const actor=master?'master':player.id;
  const portable=readCrowPortable(action.bundle);
  if(!portable||portable.hero?.crow?.hirelingProfile||!master&&portable.hero?.crow?.miasmaPermanent===1)return null;
  const change=portableCopyKind+':'+await digestMap(portable);
  const receipt=room.inventory?.receipts.find(row=>row.id===action.requestId);
  const old=room.heroCards??[];
  if(receipt)return receipt.actor===actor&&receipt.change===change&&
     old.some(card=>card.id===receipt.source&&card.crow&&!card.archived)&&
     (master||controlsHero(room.heroAccess,receipt.source,actor))?room:null;
  const bundle=remapCrowPortable(portable);
  if(!bundle)return null;
  // A copied guest sheet cannot authorize a different duration in this game.
  // Master imports retain the record; a guest's new copy uses the default.
  if(!master)delete bundle.hero.crow.blessedManual;
  const id=crypto.randomUUID();
  const base=bundle.hero.name;
  let name=base;
  for(let n=2;old.some(card=>card.name===name);n++){
    const suffix=' · '+n;
    name=base.slice(0,80-suffix.length)+suffix;
  }
  let cards=applyHeroCardAction(old,{kind:'create-hero',id,card:{...bundle.hero,name}});
  if(!cards||cards===old)return null;
  const entries=[];
  for(const {equipment,...item} of bundle.items){
    let cardId;
    if(equipment){
      const eligible=(room.referenceLibrary?.cards??[]).filter(row=>row.type==='item'&&row.crowsEquipment===equipment&&
         row.title.trim().toLowerCase()===item.name.trim().toLowerCase()&&(master||canReadReferencePart(row,actor)));
      if(eligible.length!==1)return null;
      cardId=eligible[0].id;
    }
    // A portable bundle is an explicitly copied character, not a confirmed
    // transaction in this room. Keep its recorded finding turn/visit, but
    // treat eligibility as unverified, never a fresh or repeat award.
    entries.push({...item,holder:id,...(item.dungeonFind&&{dungeonFind:{...publicDungeonFind(item.dungeonFind),greedEligibility:'unknown'}}),...(item.coinLots&&{coinLots:importCoinLots(item.coinLots)}),...(cardId&&{cardId})});
  }
  const inventory=readStoredInventory({version:1,...(room.inventory?.spentCoinLots&&{spentCoinLots:room.inventory.spentCoinLots}),entries:[...(room.inventory?.entries??[]),...entries],
    receipts:[...(room.inventory?.receipts??[]),{id:action.requestId,actor,source:id,change}]},cards);
  let roster=room.roster;
  if(bundle.pets.length||bundle.cargo.length||bundle.vehicles?.length) roster=readStoredRoster({
    ...(roster??{version:1,passengerSlots:defaultPassengerSlots,vehicles:[],members:[],receipts:[]}),
    vehicles:[...(roster?.vehicles??[]),...(bundle.vehicles??[]).map(v=>({...v,ownerId:id}))],
    pets:[...(roster?.pets??[]),...bundle.pets.map(pet=>({...pet,heroId:id}))],
    cargo:[...(roster?.cargo??[]),...bundle.cargo]},cards);
  const carried=crowCarriedInventory(inventory,roster);
  if(!canChangeCrowEquipment(bundle.hero.crow,undefined,id,carried,room.referenceLibrary,player?.id))return null;
  cards=cards.map(card=>card.id===id?{...card,crow:autoEquipCrowArmor(card.crow,
    carried.entries.filter(row=>row.holder===id),room.referenceLibrary,player?.id)}:card);
  let expedition=withNewCrowAtBase(room.expedition,cards,id);
  if(bundle.companions?.length)expedition={...expedition,assets:[...expedition.assets,...bundle.companions.map(pet=>({
    id:pet.id,holder:id,kind:'pet',seats:0,speed:0,name:pet.name,catalogue:pet.type}))]};
  const next={...room,inventory,expedition,...(roster&&{roster})};
  return master?{...next,heroCards:cards,state:nextPlaybackRevision(room.state)}:
    saveHeroAccess(next,grantHeroControl(room.heroAccess,id,actor),cards);
}

export async function nextRoom(room,action,master,options={}) {
  let normalized=syncVillageNpcs(locateLegacyStashes(room));
  if(normalized.state.mapMode==='crows'&&normalized.state.position&&normalized.calendar&&normalized.calendar.villageCycleAnchor===undefined)
    normalized={...normalized,calendar:anchorVttVillageCycle(normalized.calendar)};
  let next=await nextRoomAction(normalized,action,master,options);
  // Every custody path (including a stale hidden generated holder ID) must
  // obey the same physical capacity without discarding history or items.
  if(next&&(next.expedition!==normalized.expedition||next.inventory!==normalized.inventory||next.roster!==normalized.roster)&&
    occupiedSharedStashCount(next.expedition,next.inventory,next.roster)>MAX_SHARED_STASHES)return null;
  if(next?.dungeon&&!validDungeonContext(next)){options.rejected?.('dungeon-douse-first');return null;}
  if(next?.state.mapMode==='crows'&&next.state.position&&next.calendar&&next.calendar.villageCycleAnchor===undefined)
    next={...next,calendar:anchorVttVillageCycle(next.calendar)};
  if(!next)return next;
  if(next.heroCards&&next.heroCards!==normalized.heroCards){
    let cards=removeStaleManualHeroUndo(next.heroCards);
    if(!master&&options.sharedHeroControl&&action.kind==='edit-assigned-hero'&&action.manualHeroEdit===true&&
      ['classic','crows'].includes(normalized.state.mapMode)){
      const player=await findHeroPlayer(normalized.heroAccess,options.heroAccessToken,options.digestMap);
      if(player&&controlsHero(normalized.heroAccess,action.id,player.id))
        cards=recordManualHeroUndo(normalized.heroCards??[],cards,action.id,player.id);
    }
    if(cards!==next.heroCards)next={...next,heroCards:cards};
  }
  next=trackReturnXp(normalized,next,action);
  const moved=['confirm','relocate-party','place-party'].includes(action.kind);
  next=reconcileVillageVisit(locateLegacyStashes(moved?{...next,villageVisit:undefined}:next));
  return syncVillageNpcBattles(syncVillageNpcs(action.kind==='place-party'&&normalized.state.position===null?enterStartingCrowVillage(next):next),normalized);
}

async function nextRoomAction(room, action, master, {newPlayerPath, digestMap, heroAccessToken, sharedHeroControl = false, historyActor, rejected, now=Date.now, random=Math.random,villageNpcInternal=false}) {
  if(!villageNpcInternal&&['create-hero','create-player-hero'].includes(action.kind)&&room.villageNpcs?.people.some(n=>n.id===action.id))return null;
  if(action.kind==='crow-return-xp')return room.state.mapMode==='crows'?confirmReturnXp(room,action,master):null;
  if(action.kind==='village-npc'){
    if(['hire','dismiss'].includes(action.op))return changeVillageEmployment(room,action,master,c=>nextRoomAction(room,c,true,{newPlayerPath,digestMap,heroAccessToken,sharedHeroControl,historyActor,rejected,now,random,villageNpcInternal:true}),saveHeroAccess,rejected);
    return changeVillageNpc(room,action,master);
  }
  // A started rest fixes the party's actual position, elapsed time and
  // participants. Encounter combat and inventory edits remain available.
  const activeRest=room.state.mapMode==='crows'&&room.expedition?.procedure?.rest&&room.expedition.procedure.rest.phase!=='draft';
  if(activeRest&&(['place-party','relocate-party','confirm','set-calendar','advance-calendar','finish-route-expedition','archive-hero','delete-hero','delete-crow-hero','archive-crow-hero'].includes(action.kind)||
    action.kind==='expedition'&&(['hero','day','rest','settings'].includes(action.op))))return null;
  if(dungeonBlocks(room,action)){rejected?.('dungeon-exit-first');return null;}
  if(action.kind==='undo-manual-hero-edit'){
    if(master||!sharedHeroControl||!['classic','crows'].includes(room.state.mapMode)||
      Object.keys(action).some(k=>!['kind','id','cardRevision','revision'].includes(k)))return null;
    const player=await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
    if(!player||!controlsHero(room.heroAccess,action.id,player.id))return null;
    const cards=undoManualHeroEdit(room.heroCards??[],action.id,player.id,action.cardRevision);
    return cards?{...room,heroCards:cards,state:nextPlaybackRevision(room.state)}:null;
  }
  if(action.kind==='dungeon'){
    if(master)return changeDungeon(room,action,true,{now,random,rejected});
    // Reuse the master transition only after exact guest custody checks.
    if(!sharedHeroControl||!['light','douse','refuel'].includes(action.op))return null;
    const player=await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);if(!player)return null;
    const own=new Set(activeHeroCards(room).filter(card=>controlsHero(room.heroAccess,card.id,player.id)).map(card=>card.id));
    const lights=playerDungeonLights(room,own);
    if(!lights||lights.dungeonId!==action.dungeonId||!lights.rows.some(row=>row.id===action.entryId))return null;
    return changeDungeon(room,action,true,{now,random,rejected});
  }
  if(action.kind==='adjust-village-cycle'){
    if(!master||room.state.mapMode!=='crows'||!room.state.position||![-1,1].includes(action.delta))return null;
    if(action.revision!==room.state.revision){
      // A stale relative correction cannot be applied by the authority.
      // Let the client rebase once only if its exact calendar basis still
      // matches. Invalid/future requests remain ordinary rejections.
      if(Number.isSafeInteger(action.revision)&&action.revision<room.state.revision)rejected?.('room-changed');
      return null;
    }
    const calendar=adjustVttVillageCycle(room.calendar,action.delta);if(!calendar)return null;
    return {...room,calendar,state:nextPlaybackRevision(room.state)};
  }
  if(action.kind==='complete-village-cycle'){
    if(!master||room.state.mapMode!=='crows'||!room.state.position||activeRest||action.revision!==room.state.revision)return null;
    const calendar=completeVttVillageCycle(room.calendar);if(!calendar)return null;
    const resolved=resolveCrowVillageCycle(room,action.growth,calendar.villageCycleAnchor,random);if(!resolved){rejected?.('village-cycle-no-home-or-invalid-growth');return null;}
    const changed=resolved.room.authorSave!==room.authorSave;
    // Settlement prosperity is a map attribute: never leave a stale map hash.
    if(changed&&!digestMap)return null;
    const state=nextPlaybackRevision(room.state);
    const next={...resolved.room,calendar:{...calendar,villageCycleLast:resolved.result},state,...(changed&&{mapDigest:await digestMap([state.mapMode,resolved.room.authorSave.map]),routeInputRevision:state.revision})};
    return next;
  }
  if(action.kind==='dungeon-clock'){
    if(!master||room.state.mapMode!=='crows')return null;
    if(action.revision!==room.state.revision){
      if(action.op==='duration'&&readDungeonTurnMinutes(action.minutes)&&Number.isSafeInteger(action.revision)&&action.revision<room.state.revision)rejected?.('room-changed');
      return null;
    }
    if(action.op==='duration'){
      const dungeonTurnMinutes=readDungeonTurnMinutes(action.minutes);
      if(!dungeonTurnMinutes)return null;
      if(dungeonTurnMinutes===(room.dungeonTurnMinutes??DUNGEON_TURN_MINUTES))return room;
      return {...room,dungeonTurnMinutes,state:nextPlaybackRevision(room.state)};
    }
    if(!room.state.position||room.dungeon&&(['start','next','end'].includes(action.op)||activeRest&&['pause','resume'].includes(action.op)))return null;
    const dungeonClock=changeDungeonClock(room.dungeonClock,action.op,now(),room.dungeonTurnMinutes??DUNGEON_TURN_MINUTES);
    return dungeonClock===null?null:{...room,dungeonClock,state:nextPlaybackRevision(room.state)};
  }
  if(action.kind==='enter-village'||action.kind==='leave-village'){
    if(!master||activeRest)return null;
    if(action.revision!==room.state.revision){if(Number.isSafeInteger(action.revision)&&action.revision<room.state.revision)rejected?.('room-changed');return null;}
    if(action.kind==='leave-village')return room.villageVisit?{...room,villageVisit:undefined,state:nextPlaybackRevision(room.state)}:null;
    const choice=villageVisitChoices(room).find(c=>c.noteId===action.noteId);
    if(!choice)return null;
    if(activeCrowVillage(room)?.noteId===action.noteId)return room;
    return {...room,villageVisit:{id:crypto.randomUUID(),locator:choice.locator,noteId:choice.noteId,position:{...room.state.position}},state:nextPlaybackRevision(room.state)};
  }
  if(['crow-institution-purchase','crow-institution-sale'].includes(action.kind)){
    if(!sharedHeroControl&&!master)return null;
    const player=master?undefined:await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
    if(!master&&!player)return null;
    const controlled=master?[]:(room.heroCards??[]).filter(c=>controlsHero(room.heroAccess,c.id,player.id));
    return (action.kind==='crow-institution-sale'?sellCrowInstitutionItem:buyCrowInstitutionItem)(room,action,master?'master':player.id,controlled,{random,rejected});
  }
  if(action.kind==='crow-village-service-request'){
    if(action.revision!==room.state.revision)return null;
    const player=master?undefined:await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
    if(!master&&!player)return null;
    const controlled=master?[]:(room.heroCards??[]).filter(c=>controlsHero(room.heroAccess,c.id,player.id));
    return requestCrowVillageService(room,action,master,controlled,{random});
  }
  if(room.overview&&!master&&action.kind==='expedition'&&action.location&&Number.isSafeInteger(action.location.q)&&Number.isSafeInteger(action.location.r))action={...action,location:overviewWorldPosition(room,action.location)};
  if(action.kind==='battle-opponent-action')return activateBattleOpponentAction(room,action,master,{digestMap,heroAccessToken,now,rejected});
  if(isBattleSceneWrite(action.kind)) return changeBattleScene(room,action,master,{digestMap,heroAccessToken,rejected});
  if(isCrowLifecycle(action.kind)){
    if(villageNpcHired(room,action.id))return null;
    if(!sharedHeroControl)return null;
    if(!master){
      if(action.kind==='delete-crow-hero')return null;
      const player=await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
      if(!player||!controlsHero(room.heroAccess,action.id,player.id))return null;
    }
    const result=changeCrowLifecycle(room,action);
    if(result.reason)rejected?.(result.reason);
    return result.room&&result.room!==room?reconcileBattlePetRoster(result.room):result.room??null;
  }
  const inactive=inactiveHeroHolders(room);
  if(inactive.size&&(inactive.has(action.id)||inactive.has(action.holder)||inactive.has(action.heroId)||inactive.has(action.hero)||
      room.roster?.pets?.some(pet=>pet.id===action.petId&&inactive.has(pet.heroId))))return null;
  if(action.kind==='crow-combat-action')return sharedHeroControl?activateCrowCombat(room,action,master,{digestMap,heroAccessToken,now}):null;
  if(action.kind==='crow-play-reference')return sharedHeroControl?announceCrowReference(room,action,master,{digestMap,heroAccessToken,now}):null;
  if(action.kind==='crow-activate-item')return sharedHeroControl?activateCrowItem(room,action,master,{digestMap,heroAccessToken}):null;
  if(action.kind===portableCopyKind) return importCrowHero(room,action,master,{digestMap,heroAccessToken,sharedHeroControl});
  if(action.kind==='crow-progression'){
    if(!sharedHeroControl||room.state.mapMode!=='crows'||action.card!==undefined||action.crowChange!==undefined)return null;
    const player=master?undefined:await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
    if(!master&&(!player||!controlsHero(room.heroAccess,action.id,player.id)))return null;
    const actor=master?'master':player.id;
    const card=activeHeroCards(room).find(entry=>entry.id===action.id);
    if(!card?.crow||card.crow.hirelingProfile)return null;
    if(action.op==='record-rest'&&room.expedition?.procedure&&(room.expedition.procedure.roles.length||room.expedition.procedure.checks.length)&&!room.expedition.profiles?.find(p=>p.id===card.id)?.away){rejected?.('crow-use-camp');return null;}
    const receipt=card.crowEdit?.accepted.find(row=>row.id===action.requestId);
    if(receipt)return receipt.actor===actor?room:null;
    if(action.cardRevision!==card.revision)return null;
    const change=crowProgressionChange(card.crow,action);
    if(!change)return null;
    const cards=changeCrowSheet(room.heroCards, {...action,crowChange:change},actor,()=>true,true);
    return cards?{...room,heroCards:cards,
      ...(action.op==='record-rest'&&cards!==room.heroCards&&{inventory:rechargeCrowCarriedSpellbooks(room.inventory,card,room.roster)}),
      state:nextPlaybackRevision(room.state)}:null;
  }
  if (action.crowChange !== undefined) {
    if (!sharedHeroControl || room.state.mapMode !== 'crows' ||
        action.kind !== (master ? 'edit-hero' : 'edit-assigned-hero') || action.card !== undefined) return null;
    const player = master ? undefined : await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
    if (!master && (!player || !controlsHero(room.heroAccess,action.id,player.id))) return null;
    const cards = changeCrowSheet(room.heroCards ?? [],action,master ? 'master' : player.id,(crow, previous, changed) => {
      if(!master&&previous?.villageId&&Object.hasOwn(changed,'crow.village'))return false;
      if(crow.villageId!==previous?.villageId){
        if(master){
          if(crow.villageId!==undefined&&!crowVillages(room).some(point=>noteIdOf(point)===crow.villageId))return false;
        }else{
          const visible=visibleCrowVillages(room,player.id);
          // "No map link" cannot erase an association the player cannot see.
          if(crow.villageId===undefined?!visible.has(previous?.villageId):!visible.has(crow.villageId))return false;
        }
      }
      const carried=crowCarriedInventory(room.inventory,room.roster);
      return canChangeCrowEquipment(crow,previous,action.id,carried,room.referenceLibrary,player?.id)&&
        crowPlaceInvariant(crow,previous,action.id,carried);
    });
    if (!cards) return null;
    return cards === room.heroCards ? room : {...room,heroCards:cards,state:nextPlaybackRevision(room.state)};
  }
  if(action.card?.crow?.hirelingProfile!==undefined&&action.card.crow.hirelingProfile!==room.heroCards?.find(row=>row.id===action.id)?.crow?.hirelingProfile)return null;
  if (action.card?.crow !== undefined) {
    if (!sharedHeroControl || room.state.mapMode !== 'crows') return null;
    const crow = readCrow(action.card.crow);
    const owner = master ? undefined : await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
    if (!crow || (!master && (!owner||crow.miasmaPermanent===1))) return null;
    const previous = room.heroCards?.find(card => card.id === action.id)?.crow;
    if(!master&&crow.Blessed===1&&crow.blessedManual!==previous?.blessedManual)return null;
    if(crow.restEffort!==previous?.restEffort||crowProgressionFields.some(field=>JSON.stringify(crow[field])!==JSON.stringify(previous?.[field])))return null;
    if(previous?.restedXP!==undefined&&Number(crow.xp??0)<previous.restedXP)return null;
    const carried=crowCarriedInventory(room.inventory,room.roster);
    if (!canChangeCrowEquipment(crow,previous,action.id,carried,room.referenceLibrary,owner?.id)||
        !crowPlaceInvariant(crow,previous,action.id,carried)) return null;
  }
  if(action.classicCompanion!==undefined){
    if(!master||!sharedHeroControl||room.state.mapMode!=='classic'||action.kind!=='create-hero'||action.card||action.generateCrow||!portableId(action.id))return null;
    const companion=readClassicCompanion(action.classicCompanion);
    const playerId=action.companionPlayerId, name=action.companionName, specialty=action.companionSpecialty;
    if(!companion||playerId!==undefined&&!room.heroAccess?.players.some(p=>p.id===playerId)||
      name!==undefined&&(typeof name!=='string'||name.trim().length>80)||
      specialty!==undefined&&(typeof specialty!=='string'||specialty.trim().length>400))return null;
    const profile=getClassicCreature(companion.templateId),lang=action.ru!==false?'ru':'en';
    const old=room.heroCards??[],known=old.find(c=>c.id===action.id);
    if(known)return JSON.stringify(known.classicCompanion)===JSON.stringify(companion)&&(!playerId||controlsHero(room.heroAccess,known.id,playerId))?room:null;
    const cardName=name?.trim()||profile.name[lang],specialtyText=specialty?.trim()||profile.name[lang];
    const fields=[{id:crypto.randomUUID(),kind:'text',name:lang==='ru'?'Специальность':'Specialty',value:specialtyText}];
    const added=applyHeroCardAction(old,{kind:'create-hero',id:action.id,card:{name:cardName,description:profile.description[lang],classicFields:fields}});
    if(!added||added===old)return null;
    const cards=added.map(card=>card.id===action.id?{...card,avatarId:undefined,classicCompanion:companion}:card);
    if(!playerId)return {...room,heroCards:cards,state:nextPlaybackRevision(room.state)};
    return saveHeroAccess(room,changeHeroAccess(room.heroAccess,cards,{kind:'assign-hero',id:action.id,playerId}),cards);
  }
  if(action.hirelingProfile!==undefined){
    if(!master||!sharedHeroControl||room.state.mapMode!=='crows'||action.kind!=='create-hero'||action.card||action.generateCrow||!portableId(action.id))return null;
    const playerId=action.hirelingPlayerId,cap=action.hirelingMaxPower??10;
    if((playerId!==undefined&&(typeof playerId!=='string'||!room.heroAccess?.players.some(p=>p.id===playerId)))||!Number.isInteger(cap)||cap<0||cap>10||
       (action.hirelingName!==undefined&&(typeof action.hirelingName!=='string'||action.hirelingName.trim().length>80))||
       (action.hirelingFamily!==undefined&&typeof action.hirelingFamily!=='string'))return null;
    const eligible=hirelingProfiles.filter(p=>p.power<=cap&&(!action.hirelingFamily||p.family===action.hirelingFamily)&&
      (action.hirelingProfile==='random'||p.id===action.hirelingProfile));
    if(!eligible.length)return null;
    const old=room.heroCards??[],known=old.find(c=>c.id===action.id);
    if(known)return eligible.some(p=>p.id===known.crow?.hirelingProfile)&&(playerId===undefined||controlsHero(room.heroAccess,known.id,playerId))&&
      (!action.hirelingName?.trim()||known.name===action.hirelingName.trim())?room:null;
    const profile=eligible[Math.floor(Math.random()*eligible.length)];
    const names=action.ru!==false?['Рен','Ива','Лис','Мира','Тала','Гарт','Нор','Орин','Кира','Вир','Ада','Род']:
      ['Ren','Iva','Lis','Mira','Tala','Gart','Nor','Orin','Kira','Vir','Ada','Rod'];
    const free=names.filter(name=>!old.some(c=>c.name===name));
    const pool=free.length?free:names;
    const generated=pool[Math.floor(Math.random()*pool.length)];
    let name=action.hirelingName?.trim()||generated;if(!action.hirelingName?.trim())for(let n=2;old.some(c=>c.name===name);n++)name=generated+' · '+n;
    let crow={version:1,edition:'PT3',hirelingProfile:profile.id,
      ...profile.stats,stamina:profile.stamina,maxStamina:profile.stamina,speed:profile.speed.walk,effort:2,maxEffort:2};
    const guard=hirelingGuardSpec(profile.id);if(guard){crow.ad=guard.max;crow.maxAd=guard.max;}
    const specialty={alchemist:'Alchemy',blacksmith:'Blacksmithing',enchanter:'Enchanting'}[profile.id];if(specialty)crow.skills=specialty;
    const villageId=defaultCrowVillage(room);if(villageId)crow.villageId=villageId;
    const added=applyHeroCardAction(old,{kind:'create-hero',id:action.id,card:{name,description:'',crow}});
    if(!added||added===old)return null;
    let inventory=room.inventory;
    for(const {item,quantity} of hirelingKit(profile.id)){
      if(!item?.stack||!item?.slots)return null;
      for(let left=quantity;left>0;left-=item.stack){
        const rowId=crypto.randomUUID();
        inventory=applyInventoryAction(inventory,{kind:'inventory-add',requestId:rowId,
          revision:room.state.revision,holder:action.id,name:item.en,quantity:Math.min(left,item.stack),itemId:item.id},
          'master',added,holder=>holder===action.id,room.state.revision,room.referenceLibrary,true);
        if(!inventory)return null;
      }
    }
    const stock=inventory?.entries.filter(row=>row.holder===action.id)??[];
    // Start holding the primary stat-block weapon when there is one. Gear
    // remains ordinary physical inventory (giving it away removes the action).
    const main=profile.actions.find(a=>!['unarmed-strike','fire-bomb'].includes(a.id)&&stock.some(row=>['crow-pt3-item-'+a.id,'crow-pt3-item-spellbook-'+a.id].includes(row.gear?.itemId)));
    const weapon=stock.find(row=>['crow-pt3-item-'+main?.id,'crow-pt3-item-spellbook-'+main?.id].includes(row.gear?.itemId));
    if(weapon&&crowAvailablePlaces(crow,stock,weapon).includes('hand:1'))crow=setCrowPlace(crow,weapon.id,'hand:1');
    const shield=stock.find(row=>row.gear?.itemId==='crow-pt3-item-shield');
    if(shield&&crowAvailablePlaces(crow,stock,shield).includes('hand:2'))crow=setCrowPlace(crow,shield.id,'hand:2');
    const ammo=stock.find(row=>row.gear?.itemId==='crow-pt3-item-quiver-of-arrows');
    if(ammo&&crowAvailablePlaces(crow,stock,ammo).includes('belt:1'))crow=setCrowPlace(crow,ammo.id,'belt:1');
    const packed=fitCrowStock(crow,stock);if(!packed)return null;
    crow=autoEquipCrowArmor(packed,stock,room.referenceLibrary);
    const cards=added.map(card=>card.id===action.id?{...card,crow}:card);
    let expedition=withNewCrowAtBase(room.expedition,cards,action.id);
    if(playerId===undefined)return {...room,inventory,expedition,heroCards:cards,state:nextPlaybackRevision(room.state)};
    expedition={...expedition,profiles:expedition.profiles.map(p=>p.id===action.id?{...p,away:false}:p)};
    const access=changeHeroAccess(room.heroAccess,cards,{kind:'assign-hero',id:action.id,playerId});
    if(!access)return null;
    return saveHeroAccess({...room,inventory,expedition},access,cards);
  }
  if (action.generateCrow === true) {
    if (!sharedHeroControl || room.state.mapMode !== 'crows' ||
        action.kind !== (master ? 'create-hero' : 'create-player-hero')) return null;
    const player = master ? undefined : await findHeroPlayer(room.heroAccess, heroAccessToken, digestMap);
    if (!master && !player) return null;
    const previous = room.heroCards ?? [];
    const existing = previous.find(c => c.id === action.id);
    if (existing) return existing.crow?.rolls && (master || controlsHero(room.heroAccess, action.id, player.id)) ? room : null;
    const {card,kit} = rollCrow(action.ru !== false,Math.random,new Set(previous.map(entry=>entry.name)));
    const villageId=defaultCrowVillage(room,player?.id);
    if(villageId&&!card.crow.villageId)card.crow.villageId=villageId;
    if(previous.some(c=>c.name===card.name)){
      const base=card.name;let suffix=previous.length+1;
      do {card.name=base+' · '+suffix++;} while(previous.some(c=>c.name===card.name));
    }
    const added = applyHeroCardAction(previous, {kind:'create-hero',id:action.id,card});
    if (!added || added === previous) return null;
    const newCard=added.find(entry=>entry.id===action.id);
    let inventory = room.inventory;
    const rosterPets=[];
    let purse;
    function give(name,quantity,gear,containedIn) {
      const rowId=crypto.randomUUID();
      inventory=applyInventoryAction(inventory,{kind:'inventory-add',requestId:rowId,
        revision:room.state.revision,holder:action.id,name,quantity},master?'master':player.id,added,
        holder=>holder===action.id,room.state.revision,room.referenceLibrary);
      if(!inventory)return false;
      const row=inventory.entries.at(-1);
      if(gear)row.gear=gear;
      if(containedIn)row.containedIn=containedIn;
      if(gear?.coinPurse)purse=rowId;
      return true;
    }
    for (const item of kit) {
      if (/^(Dog|Goat|Riding horse) \(pet\)$/i.test(item.name)) {
        const name=item.name.replace(/ \(pet\)$/i,'');
        for(let i=0;i<item.quantity;i++){
          const id=crypto.randomUUID();
          const type={'Riding horse':'riding-horse',Dog:'dog',Goat:'goat'}[name];
          // Starter companions and manually added pets use the same canonical
          // battle-capable entity. Old untyped campaign assets remain intact.
          rosterPets.push({id,heroId:action.id,type,label:'',stamina:crowsPetCatalog[type].stamina});
        }
        continue;
      }
      if(item.name==='gc'){
        if(!purse||item.quantity>500||!give(item.name,item.quantity,undefined,purse))return null;
        continue;
      }
      const gear={...starterGear(item.name),catalogue:starterCatalogueKey(item.name)};
      for(let left=item.quantity;left>0;left-=gear.stack)
        if(!give(item.name,Math.min(left,gear.stack),gear))return null;
    }
    const stock=inventory.entries.filter(row=>row.holder===action.id);
    const packed=fitCrowStock(newCard.crow,stock);
    if(!packed)return null;
    const crow=autoEquipCrowArmor(packed,stock,room.referenceLibrary,player?.id);
    const cards=added.map(entry=>entry.id===action.id?{...entry,crow}:entry);
    let expedition=withNewCrowAtBase(room.expedition,cards,action.id);
    const roster=rosterPets.length?{...(room.roster??{version:1,passengerSlots:defaultPassengerSlots,vehicles:[],members:[],cargo:[],receipts:[]}),pets:[...(room.roster?.pets??[]),...rosterPets]}:room.roster;
    // Commit the physical places, house, pet, sheet and ownership together.
    const next={...room,inventory,expedition,...(roster&&{roster})};
    if (master) return {...next,heroCards:cards,state:nextPlaybackRevision(room.state)};
    return saveHeroAccess(next,grantHeroControl(room.heroAccess,action.id,player.id),cards);
  }
  if ((action.kind === 'create-hero' || action.kind === 'create-player-hero') && action.card?.crow?.rolls !== undefined) return null;
  if(action.kind==='crow-resolve-pack'){
    if(!sharedHeroControl||room.state.mapMode!=='crows'||!(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(action.requestId))||
      !Array.isArray(action.entryIds)||new Set(action.entryIds).size!==action.entryIds.length)return null;
    const player=master?undefined:await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
    if(!master&&(!player||!controlsHero(room.heroAccess,action.holder,player.id)))return null;
    const card=room.heroCards?.find(row=>row.id===action.holder&&row.crow);
    const home=room.expedition?.stores.find(row=>row.owner===card?.id&&row.home);
    if(!card||!home||!room.inventory||!accessibleStashes(room,master?undefined:[card]).some(s=>s.id===home.id))return null;
    const actor=master?'master':player.id;
    const change=JSON.stringify(['crow-resolve-pack',card.id,...action.entryIds]);
    const receipt=room.inventory.receipts.find(row=>row.id===action.requestId);
    if(receipt)return receipt.actor===actor&&receipt.change===change?room:null;
    if(action.revision!==room.state.revision)return null;
    const carried=crowCarriedInventory(room.inventory,room.roster);
    const stock=carried.entries.filter(row=>row.holder===card.id&&row.quantity>0);
    const {anchors}=crowPlacement(card.crow,stock);
    const missing=stock.filter(row=>!row.containedIn&&!anchors.has(row.id));
    if(!missing.length||action.entryIds.some(id=>!missing.some(row=>row.id===id)||room.roster?.cargo?.some(row=>row.entryId===id)))return null;
    const chosen=new Set(action.entryIds);
    const entries=room.inventory.entries.map(row=>chosen.has(row.id)||chosen.has(row.containedIn)?{...row,holder:home.id}:row);
    const crow=fitCrowStock(card.crow,crowCarriedInventory({...room.inventory,entries},room.roster).entries.filter(row=>row.holder===card.id));
    if(!crow)return null;
    const inventory={...room.inventory,entries,receipts:[...room.inventory.receipts,{id:action.requestId,actor,source:card.id,change}]};
    return {...room,inventory,heroCards:room.heroCards.map(hero=>hero===card?{...hero,crow,revision:hero.revision+1}:hero),state:nextPlaybackRevision(room.state)};
  }
  if(action.kind==='expedition'){
    if(!sharedHeroControl)return null;
    const player=master?undefined:await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
    if(!master&&!player)return null;
    const controlled=master?undefined:activeHeroCards(room).filter(h=>controlsHero(room.heroAccess,h.id,player.id));
    if(action.op==='crow-navigation-plan'){
      if(!master||room.state.mapMode!=='crows'||room.dungeon||room.expedition?.procedure?.rest||action.revision!==room.state.revision||
        action.serial!==(room.expedition?.procedure?.serial??1)||action.routeBasis!==(room.routeInputRevision??0))return null;
      const previous=navigationFor(room);if(!previous?.lost)return null;
      if(currentNavigationPlan(room,previous))return room;
      const prepared=prepareCrowTravelDay(materializeNavigation(room),{random});if(!prepared)return null;
      if(pendingCrowRoleChoice(prepared))return prepared;
      if(!navigationFor(prepared)?.lost)return prepared;
      const next=planNavigation({...prepared,state:room.state},random);
      return next?{...next,state:nextPlaybackRevision(room.state)}:null;
    }
    if(action.op==='crow-scout-reveal'){
      if(!master||action.revision!==room.state.revision||action.serial!==room.expedition?.procedure?.serial||
        !scoutFindings(room).some(point=>point.visibilityKey===action.target))return null;
      return nextRoom(room,{kind:'set-object-visibility',revision:action.revision,visibility:'show',targets:[action.target]},true,{sharedHeroControl});
    }
    if(isCrowDayAction(action)){
      // Report a definitive stale revision only for the specific authorized
      // interactive commands the clients know how to rebase. No other errors
      // (including invalid role targets, locked day or a replay) are retried.
      const restChoice=!master&&isCrowRestDraftChoice(action);
      const sameDraft=restChoice&&room.expedition?.procedure?.rest?.phase==='draft'&&
        typeof action.draftId==='string'&&action.draftId===room.expedition.procedure.rest.draftId&&
        action.serial===room.expedition.procedure.serial&&Number.isSafeInteger(action.restBasis)&&action.restBasis===(room.routeInputRevision??0)&&
        controlled.some(card=>card.id===action.hero&&!room.expedition?.profiles.find(x=>x.id===card.id)?.away);
      // Older draft documents have no identity and can still be edited at
      // their exact revision, but cannot take the automatic rebase path.
      if(restChoice&&(action.draftId!==undefined||action.restBasis!==undefined)&&!sameDraft)return null;
      const procedure=room.expedition?.procedure,routeBasis=room.routeInputRevision??0;
      const dungeonRestBound=isDungeonRestSetting(action)&&(action.dungeonId!==undefined||action.draftId!==undefined||action.restBasis!==undefined);
      const sameDungeonRest=dungeonRestBound&&master&&room.dungeon?.id===action.dungeonId&&typeof action.dungeonId==='string'&&procedure?.rest?.phase==='draft'&&procedure.rest.draftId===action.draftId&&typeof action.draftId==='string'&&procedure.serial===action.serial&&routeBasis===action.restBasis;
      if(dungeonRestBound&&!sameDungeonRest)return null;
      const attestationBound=isCrowRestTimeAttestation(action)&&(action.draftId!==undefined||action.restBasis!==undefined);
      const sameAttestation=attestationBound&&master&&procedure?.rest?.phase==='draft'&&typeof action.draftId==='string'&&procedure.rest.draftId===action.draftId&&procedure.serial===action.serial&&Number.isSafeInteger(action.restBasis)&&action.restBasis===routeBasis;
      if(attestationBound&&!sameAttestation)return null;
      const cancelBound=isCrowRestCancel(action)&&(action.draftId!==undefined||action.restBasis!==undefined||action.restRequester!==undefined);
      const sameCancel=cancelBound&&procedure?.rest?.phase==='draft'&&action.draftId===procedure.rest.draftId&&
        typeof action.draftId==='string'&&action.serial===procedure.serial&&Number.isSafeInteger(action.restBasis)&&action.restBasis===routeBasis&&
        action.restRequester===procedure.rest.requester&&(master||controlled.some(card=>card.id===action.restRequester&&!room.expedition?.profiles.find(x=>x.id===card.id)?.away));
      if(cancelBound&&!sameCancel)return null;
      if(isCrowRestRequest(action)&&action.restRequester!==undefined&&
        (master||!controlled.some(card=>card.id===action.restRequester&&card.crow&&!room.expedition?.profiles.find(x=>x.id===card.id)?.away)))return null;
      // Bind camp to the visible location or the one exact proposal the
      // guest saw before its confirmation. No stale request follows a new
      // proposal, cancelled route, relocation or changed map.
      if(isCrowRestRequest(action)&&(action.restBasis!==undefined||action.restAfterProposal!==undefined)){
        const validBasis=Number.isSafeInteger(action.restBasis)&&(action.restAfterProposal===true
          ? room.state.lastArrival?.fromBasis===action.restBasis&&room.state.lastArrival.toBasis===routeBasis&&room.state.lastArrival.serial===action.serial&&room.state.proposal===null
          : action.restAfterProposal===undefined&&action.restBasis===routeBasis);
        if(!validBasis)return null;
      }
      const treasureRoll=master&&isCrowTreasureRoll(action)&&action.serial===(procedure?.serial??1)&&
        (!action.recipient||activeHeroCards(room).some(card=>card.id===action.recipient&&card.crow&&!room.expedition?.profiles.find(x=>x.id===card.id)?.away&&(!room.dungeon||room.dungeon.party.includes(card.id))));
      const roll=isCrowRoleRoll(action)&&action.serial===(procedure?.serial??1)&&procedure?.roles.some(r=>r.hero===action.hero&&r.tier===undefined)&&
        (master||controlled.some(card=>card.id===action.hero&&!room.expedition?.profiles.find(x=>x.id===card.id)?.away));
      const confirm=isCrowRestConfirm(action)&&master&&procedure?.rest?.phase==='draft'&&
        action.serial===procedure.serial&&typeof action.draftId==='string'&&action.draftId===procedure.rest.draftId&&
        Number.isSafeInteger(action.restBasis)&&action.restBasis===routeBasis;

      const paceChange=isCrowPace(action)&&[1,2,3].includes(action.mode)&&[1,2,3].includes(action.pacePrevious)&&
        action.serial===(procedure?.serial??1)&&(master||controlled.some(card=>card.id===action.paceRequester&&card.crow&&card.crow.miasmaPermanent!==1&&!room.expedition?.profiles.find(x=>x.id===card.id)?.away));
      const travelAdjustment=master&&isCrowTravelAdjustment(action)&&action.serial===(procedure?.serial??1)&&
        !procedure?.checks.some(c=>c.kind==='travel')&&!room.dungeon&&(!procedure?.rest||procedure.rest.phase==='draft');
      if((sameDungeonRest||sameAttestation||travelAdjustment||paceChange||roll||treasureRoll||confirm||sameCancel||isCrowRoleCommand(action)&&(master||controlled.some(card=>card.id===action.hero))||master&&isCrowTrackCommand(action)||master&&action.op==='crow-roles-all'||isCrowRestRequest(action)&&(master||controlled.some(card=>!room.expedition?.profiles.find(x=>x.id===card.id)?.away))||sameDraft)&&
        Number.isSafeInteger(action.revision)&&action.revision<room.state.revision){rejected?.('room-changed');return null;}
      let next=changeCrowDay(room,action,master,controlled,{random,now});
      if(room.dungeon&&next?.dungeonClock?.turn===room.dungeonClock.turn+1)next={...next,dungeonClock:{...next.dungeonClock,runningSince:now()}};
      if(!next||next===room)return next;
      const penalty=r=>{const w=weatherAt(r.weather,vttCalendarMinute(r.calendar));return crowsWeatherAdjustment(w?.enabled?w.current:null);};
      return reconcileBattlePetRoster(penalty(next)!==penalty(room)?{...next,routeInputRevision:next.state.revision}:next);
    }
    const typedPet=room.state.mapMode==='crows'&&action.op==='move'&&room.roster?.pets?.find(row=>row.id===action.asset);
    if(typedPet){
      const cards=controlled??activeHeroCards(room);
      const stores=accessibleStashes(room,master?undefined:cards);
      const changed=moveCrowPetWithCargo(room,action,master?'master':player.id,typedPet,cards,stores);
      return !changed||changed===room?changed:reconcileBattlePetRoster({...changed,state:nextPlaybackRevision(room.state)});
    }
    if(action.op==='move'&&room.inventory?.entries.some(row=>row.id===action.asset)) {
      const view=expeditionView(room,controlled);
      const allowed=id=>view.heroes.some(h=>h.id===id&&h.editable)||view.stores.some(s=>s.id===id);
      const item=view.assets.find(a=>a.id===action.asset&&a.quantity&&!a.legacy);
      if(!item||action.revision!==room.state.revision||!allowed(item.holder)||!allowed(action.holder)||action.holder===item.holder)return null;
      if(room.state.mapMode==='crows') {
        const result=applyCrowStock(room.inventory,room.heroCards??[],view.stores,
          {kind:'inventory-transfer',requestId:action.requestId??crypto.randomUUID(),entryId:item.id,
            holder:action.holder,quantity:item.quantity,place:action.place,revision:action.revision},
          master?'master':player.id,allowed,room.state.revision,room.referenceLibrary,room.roster);
        return result?{...room,...result,state:nextPlaybackRevision(room.state)}:null;
      }
      if(room.state.mapMode==='classic'){
        const allowedHolders=classicHolders(controlled??activeHeroCards(room),room.expedition,()=>true,view.stores);
        const {assigned,count}=classicSlotView(room.inventory,action.holder);
        const slot=Array.from({length:Math.min(count,2000)},(_,i)=>i).find(i=>!assigned.has(i));
        const inventory=applyClassicInventory(room.inventory,{kind:'classic-inventory-move',requestId:action.requestId??crypto.randomUUID(),
          entryId:item.id,holder:action.holder,slot,revision:action.revision},master?'master':player.id,allowedHolders,room.state.revision);
        return inventory?{...room,inventory,state:nextPlaybackRevision(room.state)}:null;
      }
      const entries=room.inventory.entries.map(row=>row.id===item.id?{...row,holder:action.holder}:row);
      return {...room,inventory:{...room.inventory,entries},state:nextPlaybackRevision(room.state)};
    }
    const deletingClassicPet=room.state.mapMode==='classic'&&action.op==='remove'&&
      room.expedition?.assets.some(asset=>asset.kind==='pet'&&asset.id===action.asset);
    if(deletingClassicPet&&room.inventory?.entries.some(row=>row.holder===action.asset&&row.quantity>0))return null;
    if(isLocalStashCreate(action)&&localStashes(room)&&action.stashBasis!==undefined){
      if(!Number.isSafeInteger(action.stashBasis)||action.stashBasis!==(room.routeInputRevision??0)||!room.state.position||
       (!master&&(!action.hero||!controlled.some(card=>card.id===action.hero)))||
       (action.hero&&!(controlled??activeHeroCards(room)).some(card=>card.id===action.hero))||
       typeof action.storeId!=='string'||room.expedition?.stores.some(s=>s.id===action.storeId)||room.heroCards?.some(c=>c.id===action.storeId))return null;
      if(Number.isSafeInteger(action.revision)&&action.revision<room.state.revision){rejected?.('room-changed');return null;}
    }
    let guestStashCells;
    const expedition=changeExpedition(room,action,controlled,hex=>master
      ? room.cells.has(key(hex))
      : (guestStashCells??=new Set(visibleCells(room,room.state.position).map(key))).has(key(hex)));
    if(!expedition)return null;
    const updated={...room,expedition,state:nextPlaybackRevision(room.state)};
    if(deletingClassicPet&&room.inventory){
      const slots={...room.inventory.slots};
      delete slots[action.asset];
      updated.inventory={...room.inventory,slots,entries:room.inventory.entries.filter(row=>row.holder!==action.asset)};
    }
    if(action.op==='rest'&&expedition.clock&&room.calendar&&room.calendar.mode!=='off'){
      const after=advanceVttCalendar(room.calendar,1,'days');
      if(!after)return null;
      updated.calendar=after;
      if(room.timedEffects)updated.timedEffects=syncVttEffects(room.timedEffects,after);
    }
    return room.state.mapMode==='classic'?reconcileBattlePetRoster(updated):updated;
  }
  if(action.kind==='roster-transfer-stash-cargo'||action.kind==='roster-transfer-pet-cargo') {
    if(!sharedHeroControl||room.state.mapMode!=='crows')return null;
    const player=master?undefined:await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
    if(!master&&!player)return null;
    const cards=activeHeroCards(room).filter(card=>master||controlsHero(room.heroAccess,card.id,player.id));
    const stores=accessibleStashes(room,master?undefined:cards);
    const transfer=action.kind==='roster-transfer-pet-cargo'?transferCrowPetCargo:transferCrowStashCargo;
    const changed=transfer(room,action,master?'master':player.id,cards,stores);
    return !changed||changed===room?changed:reconcileBattlePetRoster({...changed,state:nextPlaybackRevision(room.state)});
  }
  if (isRosterAction(action)) {
    if (!sharedHeroControl || room.state.mapMode !== 'crows') return null;
    const player = master ? undefined : await findHeroPlayer(room.heroAccess, heroAccessToken, digestMap);
    if (!master && !player) return null;
    const cargoPet=action.kind==='roster-set-cargo'&&room.roster?.pets?.find(pet=>
      pet.id===(action.petId??room.roster?.cargo?.find(load=>load.entryId===action.entryId)?.petId));
    const controlled=(!master&&cargoPet?.stashId)?activeHeroCards(room).filter(h=>controlsHero(room.heroAccess,h.id,player.id)):undefined;
    const allowedCargoStash=controlled&&expeditionView(room,controlled).stores.some(s=>s.id===cargoPet.stashId)
      ?cargoPet.stashId:undefined;
    if(action.kind==='roster-set-cargo'&&cargoPet&&action.vehicleId!==null){
      const entry=room.inventory?.entries.find(row=>row.id===action.entryId);
      const sourceIsStash=room.expedition?.stores.some(s=>s.id===entry?.holder);
      if((cargoPet.stashId||sourceIsStash)&&(!entry||entry.holder!==cargoPet.stashId||
          action.stackSize!==(entry.gear?.stack??1)||action.slotsPerStack!==(entry.gear?.width??1)))return null;
    }
    const stashAccess=accessibleStashes(room,master?undefined:activeHeroCards(room).filter(h=>controlsHero(room.heroAccess,h.id,player.id)));
    const stashIds=new Set(['shared',...(room.expedition?.stores??[]).map(s=>s.id)]);
    if(localStashes(room)&&action.kind==='roster-set-cargo'&&action.vehicleId!==null){
      const entry=room.inventory?.entries.find(row=>row.id===action.entryId);
      if(stashIds.has(entry?.holder)&&cargoPet?.stashId!==entry.holder)return null;
    }
    const reachable=id=>!stashIds.has(id)||stashAccess.some(s=>s.id===id);
    const referencedPet=room.roster?.pets?.find(pet=>pet.id===action.petId||pet.id===action.target||pet.id===action.id);
    const existingCargoPet=action.kind==='roster-set-cargo'&&room.roster?.pets?.find(p=>p.id===room.roster?.cargo?.find(load=>load.entryId===action.entryId)?.petId);
    if([cargoPet,referencedPet,existingCargoPet].some(p=>p?.stashId&&!reachable(p.stashId)))return null;
    const roster = applyRosterAction(room.roster, action, master ? 'master' : player.id, room.heroCards ?? [],
      holder => !inactive.has(holder)&&reachable(holder)&&(master || (action.kind === 'roster-set-cargo' && (holder === 'shared'||holder===allowedCargoStash)) ||
        controlsHero(room.heroAccess, holder, player.id)), room.state.revision, room.inventory,expeditionView(room).heroes.filter(h=>!h.away).map(h=>h.id),stashAccess.filter(stash=>stashHere(room,stash)).map(s=>s.id),!localStashes(room));
    if (!roster) return null;
    if (roster===room.roster) return room;
    if(action.kind==='roster-set-cargo'&&action.vehicleId!==null){
      const entry=room.inventory?.entries.find(row=>row.id===action.entryId);
      const crow=room.heroCards?.find(row=>row.id===entry?.holder)?.crow;
      const previous=room.roster?.cargo?.find(row=>row.entryId===entry?.id);
      if(entry?.containedIn||entry?.gear?.coinPurse){
        rejected?.('crow-cargo-purse-bound');
        return null;
      }
      if(action.quantity>(previous?.quantity??0)&&(crow?.armorEntry===entry?.id||crow?.wornItems?.[entry?.id])){
        rejected?.('crow-cargo-equipped');
        return null;
      }
    }
    const returnPlace=action.kind==='roster-set-cargo'&&action.vehicleId===null&&action.place!==undefined?{entryId:action.entryId,place:action.place}:undefined;
    if(returnPlace){
      const entry=room.inventory?.entries.find(row=>row.id===action.entryId);
      if(!cargoPet||cargoPet.stashId||entry?.holder!==cargoPet.heroId||
          !room.roster?.cargo?.some(load=>load.entryId===entry?.id&&load.petId===cargoPet.id))return null;
    }
    const heroCards=reconcileCrowCargo(room.heroCards??[],room.inventory,room.roster,roster,room.referenceLibrary,returnPlace);
    if(!heroCards){rejected?.('crow-cargo-no-space');return null;}
    return reconcileBattlePetRoster({...room,roster,...(heroCards!==room.heroCards&&{heroCards}),state:nextPlaybackRevision(room.state)});
  }
  if(action.kind==='classic-use-item'){
    if(!sharedHeroControl||room.state.mapMode!=='classic')return null;
    const player=master?undefined:await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
    if(!master&&!player)return null;
    const cards=activeHeroCards(room).filter(card=>master||controlsHero(room.heroAccess,card.id,player.id));
    const inventory=classicItemAnnouncement(room.inventory,action,master?'master':player.id,cards,room.state.revision,now,heroId=>battleHeroActionVisibility(room,action,master,heroId));
    return !inventory?null:inventory===room.inventory?room:{...room,inventory,state:nextPlaybackRevision(room.state)};
  }
  if(isClassicInventoryAction(action)){
    if(!sharedHeroControl||room.state.mapMode!=='classic')return null;
    const player=master?undefined:await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
    if(!master&&!player)return null;
    const holders=classicHolders(activeHeroCards(room),room.expedition,id=>master||controlsHero(room.heroAccess,id,player.id),accessibleStashes(room,master?undefined:activeHeroCards(room).filter(h=>controlsHero(room.heroAccess,h.id,player.id))));
    const recipients=master?holders:inventoryRecipients(room,player.id);
    const inventory=applyClassicInventory(room.inventory,action,master?'master':player.id,holders,room.state.revision,recipients);
    return !inventory?null:inventory===room.inventory?room:{...room,inventory,state:nextPlaybackRevision(room.state)};
  }
  if (isInventoryAction(action)) {
    if (!sharedHeroControl) return null;
    const player = master ? undefined : await findHeroPlayer(room.heroAccess, heroAccessToken, digestMap);
    if (!master && !player) return null;
    const stores=accessibleStashes(room,master?undefined:activeHeroCards(room).filter(h=>controlsHero(room.heroAccess,h.id,player.id)));
    const allStashIds=new Set(['shared',...(room.expedition?.stores??[]).map(s=>s.id)]);
    const classicH=room.state.mapMode==='classic'?classicHolders(activeHeroCards(room),room.expedition,id=>master||controlsHero(room.heroAccess,id,player.id),stores):undefined;
    const canManage = holder => !inactive.has(holder)&&(allStashIds.has(holder)
      ?stores.some(s=>s.id===holder):classicH?classicH.some(h=>h.id===holder):master || controlsHero(room.heroAccess, holder, player.id));
    if(room.state.mapMode==='crows'){
      if(action.kind==='inventory-replenish'&&room.dungeon&&!room.inventory?.receipts.some(r=>r.id===action.requestId))return null;
      if(action.kind==='inventory-transfer'&&action.stashBasis!==undefined){
        const receipt=room.inventory?.receipts.find(r=>r.id===action.requestId);
        const source=receipt?.source??room.inventory?.entries.find(row=>row.id===action.entryId)?.holder;
        const stashTargets=[source,action.holder].filter(id=>allStashIds.has(id));
        if(!localStashes(room)||!room.state.position||action.stashBasis!==(room.routeInputRevision??0)||
          !Number.isSafeInteger(action.stashBasis)||!stashTargets.length||stashTargets.some(id=>!canManage(id)))return null;
        // A receipt still takes the existing idempotent path. Only an
        // uncommitted command is eligible for definitive stale rebase.
        if(!receipt&&canManage(source)&&canManage(action.holder)&&
          Number.isSafeInteger(action.revision)&&action.revision<room.state.revision){rejected?.('room-changed');return null;}
      }
      const trading=action.recipientPlayerId!==undefined;
      const canReceive=holder=>!inactive.has(holder)&&holder===action.holder&&
        crowTradeRecipients(room,player?.id).some(target=>target.id===holder&&target.playerId===action.recipientPlayerId);
      if(trading&&!canReceive(action.holder)){
        rejected?.('crow-trade-recipient-unavailable');
        return null;
      }
      const updated=applyCrowStock(room.inventory,room.heroCards??[],stores,action,master?'master':player.id,
        canManage,room.state.revision,room.referenceLibrary,room.roster,trading?canReceive:canManage,rejected);
      if(!updated)return null;
      if(updated.inventory===room.inventory)return room;
      // A new physical lot added to a party member while a dungeon turn is
      // active is recorded as a find, not a transfer. The host fixes the turn
      // and visit identity at commit. A paused discussion or battle is still
      // inside that DT; actual rest is not. Do not mark starter kits, imported
      // items, or existing rows reallocated to a new slot/holder.
      if(action.kind==='inventory-add'&&room.dungeon?.party.includes(action.holder)&&
        room.dungeonClock&&!dungeonRestActive(room)){
        const dungeonFind={dungeonId:room.dungeon.id,pointId:room.dungeon.pointId,turn:room.dungeonClock.turn,
          greedEligibility:room.dungeon.greedEligibility??'unknown'};
        updated.inventory={...updated.inventory,entries:updated.inventory.entries.map(row=>
          row.id===action.requestId?{...row,dungeonFind}:row)};
        updated.dungeon={...room.dungeon,greedLocked:true};
      }
      return {...room,...updated,state:nextPlaybackRevision(room.state)};
    }
    if(room.state.mapMode==='classic'){
      const entry=room.inventory?.entries.find(row=>row.id===action.entryId);
      const configured=id=>Object.hasOwn(room.inventory?.slots??{},id);
      // Old clients may spend or link, but must not bypass Classic slot policy.
      if(action.kind==='inventory-add'&&configured(action.holder))return null;
      if(action.kind==='inventory-transfer'&&(configured(action.holder)||configured(entry?.holder)||
        (!master&&!canManage(action.holder)&&!inventoryRecipients(room,player.id).some(target=>target.id===action.holder))))return null;
    }
    const inventory = applyInventoryAction(room.inventory, action, master ? 'master' : player.id,
      classicH?[...(room.heroCards??[]),...classicH.filter(h=>h.kind!=='pack')]:room.heroCards??[], canManage, room.state.revision, room.referenceLibrary);
    if (!inventory) return null;
    return inventory===room.inventory?room:{...room,inventory,state:nextPlaybackRevision(room.state)};
  }
  if (action.kind === 'finish-route-expedition') {
    if (!master) return null;
    const routeJournal = finishRouteExpedition(room.routeJournal, action.expeditionId);
    if (routeJournal && routeJournal === room.routeJournal) return room;
    return routeJournal && action.revision === room.state.revision
      ? {...room, routeJournal, state:nextPlaybackRevision(room.state)} : null;
  }
  if (['add-hero-player', 'assign-hero', 'set-hero-access'].includes(action.kind)) {
    if(action.kind==='assign-hero'&&villageNpcHired(room,action.id))return null;
    const revision = room.heroAccess?.revision ?? 0;
    // Older clients still send the room revision. Current clients compare
    // assignment and invitation changes independently of map and card edits.
    const matches = action.accessRevision === undefined ? action.revision === room.state.revision
      : action.accessRevision === revision;
    if (!master || !matches || (!sharedHeroControl && action.playerIds !== undefined)) return null;
    return saveHeroAccess(room, changeHeroAccess(room.heroAccess, room.heroCards ?? [], action));
  }
  if (action.kind === 'register-hero-player') {
    if (master || !sharedHeroControl) return null;
    return saveHeroAccess(room, await registerHeroPlayer(room.heroAccess, heroAccessToken, digestMap));
  }
  if (room.state.mapMode !== 'classic' && (
    action.card?.classicFields !== undefined ||
    action.kind === 'import-heroes' && Array.isArray(action.bundle?.cards) &&
      action.bundle.cards.some(card => card?.classicFields !== undefined)
  )) return null;
  if (['edit-assigned-hero', 'create-player-hero', 'grant-hero-control'].includes(action.kind)) {
    if (master || (!sharedHeroControl && action.kind !== 'edit-assigned-hero')) return null;
    const player = await findHeroPlayer(room.heroAccess, heroAccessToken, digestMap);
    if (!player) return null;
    const canControl = controlsHero(room.heroAccess, action.id, player.id);
    if (action.kind === 'create-player-hero') {
      if (action.card?.crow?.villageId !== undefined &&
          !visibleCrowVillages(room,player.id).has(action.card.crow.villageId)) return null;
      const current = room.heroCards ?? [];
      const card=manualCrowCard(room,action.card,action.id,player.id);
      const cards = applyHeroCardAction(current, {...action, card, kind:'create-hero'});
      if (!cards) return null;
      // The card ID makes a retried creation safe without granting access to an existing card.
      if (cards === current) return canControl ? room : null;
      const expedition=room.state.mapMode==='crows'?withNewCrowAtBase(room.expedition,cards,action.id):room.expedition;
      return saveHeroAccess(expedition===room.expedition?room:{...room,expedition}, grantHeroControl(room.heroAccess, action.id, player.id), cards);
    }
    if (!canControl) return null;
    if (action.kind === 'grant-hero-control') {
      if(room.heroCards?.find(c=>c.id===action.id)?.crow?.miasmaPermanent===1||room.heroCards?.find(c=>c.id===action.id)?.crow?.hirelingProfile||room.heroCards?.find(c=>c.id===action.id)?.classicCompanion)return null;
      return saveHeroAccess(room, grantHeroControl(room.heroAccess, action.id, action.playerId));
    }
    if (action.card?.crow?.villageId !== undefined) return null;
    const previous = room.heroCards?.find(card => card.id === action.id)?.crow;
    // Older clients may still submit text for a field they cannot edit.
    // Reject the whole edit so they keep their draft instead of reporting a partial save.
    if (previous?.villageId && action.card?.crow?.village !== undefined) return null;
    const card = action.card?.crow && previous?.villageId ? {...action.card, crow:{
      ...action.card.crow, villageId:previous.villageId,
      ...(previous.village === undefined ? {} : {village:previous.village})
    }} : action.card;
    const cards = applyHeroCardAction(room.heroCards ?? [], {...action, card, kind:'edit-hero'});
    if (!cards) return null;
    return cards === room.heroCards ? room : {...room, heroCards:cards, state:nextPlaybackRevision(room.state)};
  }
  if (['create-hero', 'edit-hero', 'import-heroes'].includes(action.kind)) {
    if (!master || action.revision !== room.state.revision) return null;
    const villageId = action.card?.crow?.villageId;
    if (villageId !== undefined && villageId !== room.heroCards?.find(card => card.id === action.id)?.crow?.villageId &&
        !crowVillages(room).some(point => noteIdOf(point) === villageId)) return null;
    const card=action.kind==='create-hero'?manualCrowCard(room,action.card,action.id):action.card;
    const heroCards = applyHeroCardAction(room.heroCards ?? [], {...action,card});
    if (!heroCards) return null;
    return heroCards === room.heroCards ? room : {...room, heroCards,
      ...(room.state.mapMode==='crows'&&{expedition:action.kind==='create-hero'
        ? withNewCrowAtBase(room.expedition,heroCards,action.id)
        : withCrowHomes(room.expedition,heroCards)}),
      state:nextPlaybackRevision(room.state)};
  }
  if (action.kind === 'set-weather') {
    if (!master || action.revision !== room.state.revision) return null;
    const crows=room.state.mapMode==='crows';
    const weather = nextWeather(room.weather, action,crows,room.state.mapMode==='classic');
    const changedRange=crows&&weather&&crowsWeatherAdjustment(weather.enabled?weather.current:null)!==crowsWeatherAdjustment(room.weather?.enabled?weatherAt(room.weather,vttCalendarMinute(room.calendar))?.current:null);
    return weather ? {...room, weather, state:nextPlaybackRevision(room.state), ...(changedRange&&{routeInputRevision:room.state.revision+1})} : null;
  }
  if (action.kind === 'close-player-access' || action.kind === 'rotate-player-link') {
    if (!master || action.expectedPlayerPath !== room.playerPath) return null;
    const playerPath = action.kind === 'rotate-player-link' ? newPlayerPath() : null;
    const retiredPlayerKeys = room.playerPath === null ? room.retiredPlayerKeys : [...room.retiredPlayerKeys, await digestMap(room.playerPath)];
    return {...room, playerPath, retiredPlayerKeys, state: {...room.state, revision: room.state.revision + 1}};
  }
  if (action.kind === 'set-calendar' || action.kind === 'advance-calendar') {
    if (!master || (!room.state.position && !room.calendar)) return null;
    if(action.revision!==room.state.revision){
      if(action.kind==='set-calendar'&&Number.isSafeInteger(action.revision)&&action.revision<room.state.revision)rejected?.('room-changed');
      return null;
    }
    let calendar = action.kind === 'advance-calendar'
      ? advanceVttCalendar(room.calendar, action.amount, action.unit) : readVttCalendar(action.calendar);
    if (!calendar) return null;
    if (calendar.mode === 'off' && room.state.position && room.calendar && room.calendar.mode !== 'off') {
      calendar = {...room.calendar, climate:calendar.climate, parts:[], hidden:undefined};
    } else if (calendar.mode === 'date' && room.calendar?.mode === 'date-time') {
      calendar = {...calendar, keptTime:room.calendar.time, parts:calendar.parts?.filter(part => part !== 'time')};
    } else if (calendar.mode === 'date' && room.calendar?.mode === 'date') {
      calendar = {...calendar, keptTime:room.calendar.keptTime};
    }
    const crows=room.state.mapMode==='crows';
    calendar=preserveVttVillageCycle(calendar,crows?room.calendar:undefined);
    const timedEffects = room.timedEffects && syncVttEffects(room.timedEffects, calendar);
    const climateChanged=crows&&calendar.climate!==room.calendar?.climate;
    const weather=climateChanged&&calendar.climate&&room.weather&&!room.weather.expiresAt?{...room.weather,current:'clear'}:room.weather;
    const prior=weatherAt(room.weather,vttCalendarMinute(room.calendar),crows?room.calendar?.climate:undefined),after=weatherAt(weather,vttCalendarMinute(calendar),crows?calendar.climate:undefined);
    const rangeChanged=room.state.mapMode==='crows'&&prior?.enabled&&crowsWeatherAdjustment(prior.current)!==crowsWeatherAdjustment(after?.current);
    return {...room, calendar, ...(weather&&{weather}),...(timedEffects && {timedEffects}), state:nextPlaybackRevision(room.state),...(rangeChanged&&{routeInputRevision:room.state.revision+1})};
  }
  if (action.kind === 'set-time-effect') {
    if (!master || !room.state.position || action.revision !== room.state.revision) return null;
    const timedEffects = updateVttEffect(room.timedEffects ?? [], room.calendar, action);
    return timedEffects ? {...room, timedEffects, state:nextPlaybackRevision(room.state)} : null;
  }
  if(action.kind==='set-overview-mode'){
    if(!master||action.revision!==room.state.revision)return null;
    if(room.overview)return room;
    const overrides=Object.fromEntries(Object.entries(room.visibilityOverrides??{}).map(([k,v])=>[k,v==='show'?'pin':v]));
    return remember({...room,routes:[...room.routes.filter(r=>r.kind!=='shore'),...shoreRoutes(room.cells)],visibilityOverrides:overrides,overview:startOverview(room),state:nextPlaybackRevision(room.state),routeInputRevision:room.state.revision+1},room.state.position);
  }
  if(action.kind==='set-overview-height'){
    if(!master||!room.overview||action.revision!==room.state.revision||typeof action.high!=='boolean'||!room.state.position)return null;
    return remember({...room,overview:{...room.overview,high:action.high},state:nextPlaybackRevision(room.state),routeInputRevision:room.state.revision+1},room.state.position);
  }
  if (action.kind === 'set-visibility-mode') {
    if(room.overview)return null;
    if (!master || action.revision !== room.state.revision ||
        !['current', 'remembered'].includes(action.mode)) return null;
    return {...room, visibilityMode: action.mode, state:nextPlaybackRevision(room.state),routeInputRevision:room.state.revision+1};
  }
  if (action.kind === 'link-poi-reference') {
    if (!master || !sharedHeroControl || action.revision !== room.state.revision || typeof action.noteId !== 'string' ||
        (action.cardId !== null && !room.referenceLibrary?.cards.some(card => card.id === action.cardId)) ||
        ![...room.pois.values()].some(points => points.some(point => noteIdOf(point) === action.noteId))) return null;
    const placeReferences = {...room.placeReferences};
    if (action.cardId === null) delete placeReferences[action.noteId];
    else placeReferences[action.noteId] = action.cardId;
    return {...room, placeReferences, state:nextPlaybackRevision(room.state)};
  }
  if (action.kind === 'set-poi-discovery') {
    if (!master || action.revision !== room.state.revision || typeof action.noteId !== 'string' ||
      !validPointDiscovery(action.discovery)) return null;
    const point=[...room.pois.values()].flat().find(p=>noteIdOf(p)===action.noteId);
    if(!point)return null;
    if(effectivePointDiscovery(point,room.authorSave?.map)===action.discovery)return room;
    const pois=new Map(room.pois);
    pois.set(key(point),pois.get(key(point)).map(p=>p===point?{...p,discovery:action.discovery,
      discoveryEdited:true,discoveryBase:p.discoveryEdited?p.discoveryBase??null:effectivePointDiscovery(p,room.authorSave?.map)}:p));
    return remember({...room,pois,state:nextPlaybackRevision(room.state)},room.state.position);
  }
  if (action.kind === 'edit-poi-description') {
    if (!master || action.revision !== room.state.revision || typeof action.noteId !== 'string' || typeof action.description !== 'string' ||
        action.description.length > maxPlaceDescriptionLength) return null;
    const point = [...room.pois.values()].flat().find(point => noteIdOf(point) === action.noteId);
    if (!point) return null;
    if ((pointAuthorFields(point,room.placeDescriptionEdits).description ?? '') === action.description) return room;
    const placeDescriptionEdits = {...room.placeDescriptionEdits,[action.noteId]:action.description};
    return {...room, placeDescriptionEdits, state:nextPlaybackRevision(room.state)};
  }
  if (action.kind === 'set-poi-fields') {
    if (!master || action.revision !== room.state.revision || typeof action.noteId !== 'string' || !Array.isArray(action.fields) ||
        action.fields.some(field => !pointFields.includes(field)) || typeof action.open !== 'boolean') return null;
    const point = [...room.pois.values()].flat().find(point => noteIdOf(point) === action.noteId);
    const currentFields = pointAuthorFields(point,room.placeDescriptionEdits);
    if (!point || !action.fields.length || action.fields.some(field => !currentFields[field])) return null;
    if (action.playerId !== undefined) {
      if (action.fields.some(field => room.fieldPermissions?.[action.noteId]?.includes(field))) return null;
      const player = room.heroAccess?.players.find(candidate => candidate.id === action.playerId);
      if (!sharedHeroControl || !player || (action.open && player.digest === null)) return null;
      const grants = {...room.personalPointFields};
      const fields = {...grants[action.noteId]};
      for (const field of action.fields) {
        const recipients = new Set(fields[field] ?? []);
        if (action.open) recipients.add(player.id);
        else recipients.delete(player.id);
        if (recipients.size) fields[field] = [...recipients];
        else delete fields[field];
      }
      if (Object.keys(fields).length) grants[action.noteId] = fields;
      else delete grants[action.noteId];
      return {...room, personalPointFields:grants, state:nextPlaybackRevision(room.state)};
    }
    // A global change replaces the audience for these fields, including legacy overlapping grants.
    const personalPointFields = {...room.personalPointFields};
    const personal = {...personalPointFields[action.noteId]};
    for (const field of action.fields) delete personal[field];
    if (Object.keys(personal).length) personalPointFields[action.noteId] = personal;
    else delete personalPointFields[action.noteId];
    const fieldPermissions = {...room.fieldPermissions};
    const fields = new Set(fieldPermissions[action.noteId] ?? []);
    for (const field of action.fields) {
      if (action.open) fields.add(field);
      else fields.delete(field);
    }
    if (fields.size) fieldPermissions[action.noteId] = [...fields];
    else delete fieldPermissions[action.noteId];
    return {...room, fieldPermissions, personalPointFields, state:nextPlaybackRevision(room.state)};
  }
  if (action.kind === 'set-object-visibility'||action.kind==='set-area-visibility') {
    if (!master || action.revision !== room.state.revision ||
        !['show', 'hide', 'auto', ...(room.overview?['pin']:[])].includes(action.visibility)) return null;
    if(action.kind==='set-area-visibility'){
      if(!room.overview)return null;
      if(action.scope==='world')action={...action,targets:[...room.cells.keys()].map(k=>'hex:'+k)};
      else if(action.scope==='region'){
        const region=room.authorSave?.map?.regions?.find(r=>r.id===action.regionId);
        if(!region)return null;
        action={...action,targets:region.hexes.filter(p=>room.cells.has(key(p))).map(p=>'hex:'+key(p))};
      }else if(action.scope==='route'){
        if(typeof action.routeKey!=='string'||!/^(road|river):[a-z0-9_-]+$/i.test(action.routeKey))return null;
        action={...action,targets:[...new Set(room.routes.filter(r=>['river','road','trail','river-arrow'].includes(r.kind)&&!r.crossing&&(r.visibilityKey===action.routeKey||r.visibilityKey?.startsWith(action.routeKey+':'))).map(r=>r.visibilityKey))]};
      }else return null;
    }
    if(!Array.isArray(action.targets)||!action.targets.length)return null;
    const allowed = visibilityTargets(room);
    if (action.targets.some(key => !isVisibilityKey(key) || !allowed.has(key))) return null;
    const visibilityOverrides = {...room.visibilityOverrides};
    for (const key of action.targets) {
      if (action.visibility === 'auto') delete visibilityOverrides[key];
      else visibilityOverrides[key] = action.visibility;
    }
    const refresh = new Set(['show','pin'].includes(action.visibility)
      ? action.targets.filter(target => !target.startsWith('hex:')) : []);
    const retain = new Set(action.visibility === 'auto'
      ? action.targets.filter(target => ['show','pin'].includes(room.visibilityOverrides?.[target])) : []);
    // Auto returns terrain to natural sight, not to an accidental manual
    // disclosure. Preserve real observations, including previously visited
    // hexes, but withdraw terrain that was never naturally seen by the party.
    const naturalHistory = room.overview && action.visibility === 'auto' ? new Set(room.history) : null;
    const forget = new Set(naturalHistory ? action.targets.filter(target =>
      target.startsWith('hex:') && !naturalHistory.has(target.slice(4))) : []);
    const knowledge = room.overview?.knowledge;
    const overview = forget.size ? {...room.overview, knowledge:{...knowledge,
      elements:Object.fromEntries(Object.entries(knowledge.elements).filter(([id])=>!forget.has(id)))}} : room.overview;
    return remember({...room, visibilityOverrides, ...(forget.size&&{overview,mapMemory:forgetHiddenTargets(room.mapMemory,forget)}), state:nextPlaybackRevision(room.state),routeInputRevision:room.state.revision+1},
      room.state.position, refresh, retain, ['show','pin'].includes(action.visibility)?new Set(action.targets):new Set());
  }
  if (action.kind === 'confirm' && pendingTravelMs(room) > 0) return null;
  const proposes=action.kind==='propose'||action.kind==='propose-route';
  const proposalActor=!master&&sharedHeroControl&&(proposes||action.kind==='cancel')
    ?await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap):undefined;
  const ownCancel=action.kind==='cancel'&&!master&&Boolean(proposalActor&&room.state.proposalOwner===proposalActor.id);
  // Only the authenticated author of the still-pending proposal may cancel
  // it; revision and position checks in applyAction prevent undoing a move.
  // Relocation is absolute and master-only. Modern clients attest the
  // original selected origin and map/route basis. A stale revision can be
  // classified as recoverable only when every semantic input is still valid.
  // Legacy exact-revision commands remain supported and never get this rebase.
  if(isRelocateCommand(action)&&(action.routeBasis!==undefined||action.mapVersion!==undefined||action.origin!==undefined)){
    if(!master||!room.state.position)return null;
    const target=action.position,origin=action.origin;
    if(!Number.isSafeInteger(action.routeBasis)||action.routeBasis!==(room.routeInputRevision??0)||
      typeof action.mapVersion!=='string'||action.mapVersion!==roomMapVersion(room)||
      !Number.isSafeInteger(origin?.q)||!Number.isSafeInteger(origin?.r)||key(origin)!==key(room.state.position)){
      rejected?.('route-changed');return null;
    }
    if(!Number.isSafeInteger(target?.q)||!Number.isSafeInteger(target?.r)||!room.cells.has(key(target)))return null;
    if(Number.isSafeInteger(action.revision)&&action.revision<room.state.revision){rejected?.('room-changed');return null;}
  }
  if(isRouteCommand(action)&&action.routeBasis!==undefined){
    if(action.routeBasis!==(room.routeInputRevision??0)){rejected?.('route-changed');return null;}
    if((action.kind==='propose-route'||master||ownCancel)&&Number.isSafeInteger(action.revision)&&action.revision<room.state.revision){rejected?.('room-changed');return null;}
  }
  // A Lost Ref confirmation is bound to the player's original proposal;
  // never publish a substituted route as a proposal. The actual route is
  // validated after the day's checks (which may restore orientation).
  const secretConfirmation=action.kind==='confirm'&&master&&navigationFor(room)?.lost&&
    action.revision===room.state.revision&&room.state.proposal!==null;
  let changedState = applyAction(room.cells, room.state, action, master||ownCancel);
  if (!changedState&&!secretConfirmation) return null;

  if(!master&&proposes&&room.state.mapMode==='crows'&&room.expedition?.clock){
    if(crowActualRangeExhausted(room))return null;
  }
  // Confirm is the natural start-of-movement decision. Validate the original
  // request before consuming dice; resolve the day's pending roles once in
  // the same authority write. Never alter the accepted destination silently.
  if(action.kind==='confirm'&&room.state.mapMode==='crows'&&room.expedition&&(navigationFor(room)?.lost||room.heroCards?.some(c=>c.crow&&!c.archived&&!room.expedition.profiles.find(h=>h.id===c.id)?.away))){
    const beforeLost=!!navigationFor(room)?.lost;
    // The GM may explicitly confirm past the day's range. Roles still resolve normally.
    const deferSafeGuide=safeGuidePreflight(room);
    const prepared=prepareCrowTravelDay(materializeNavigation(room),{random,deferSafeGuide});if(!prepared)return null;
    if(deferSafeGuide||pendingCrowRoleChoice(prepared)){if(prepared===room)return null;const state=nextPlaybackRevision(room.state);return {...prepared,state};}
    const afterLost=!!navigationFor(prepared)?.lost;
    if(afterLost&&!beforeLost&&prepared!==room){
      // Persist actual dice and private plans, but not motion. Stale
      // confirmation cannot replay against the changed route basis.
      const state=nextPlaybackRevision(room.state);
      return {...prepared,state,routeInputRevision:state.revision};
    }
    room={...prepared,state:room.state};
    if(afterLost){
      // A private recovery or an ordinary guide check can change the
      // authoritative state. Review the real, privately rolled path before
      // committing it. A duplicate confirm cannot roll another direction.
      if(action.crowLostMode===undefined){
        const staged=planNavigation(room,random);if(!staged)return null;
        if(staged===room)return {...room,state:nextPlaybackRevision(room.state)};
        return {...staged,state:nextPlaybackRevision(room.state)};
      }
      const pending=currentNavigationPlan(room);
      const requested=room.state.proposedRoute??[room.state.proposal];
      const route=action.crowLostMode==='rolled'?pending?.route:action.crowLostMode==='override'?action.actualRoute:undefined;
      if(!actualRouteValid(room,route)||route.length>requested.length)return null;
      // The Ref can stop at an actually recognized place or override an
      // impossible frontier result; this is a private adjudication, not a
      // re-roll or a new guest proposal.
      room=clearNavigationPlan(room);
      const actualState={...room.state,proposal:route[0],proposedRoute:route.length===1?undefined:route};
      changedState=applyAction(room.cells,actualState,action,true);
      if(!changedState)return null;
      room={...room,state:actualState};

    }else if(action.crowLostMode!==undefined){
      // Orientation restored at journey start. The private rolled path is no
      // longer applicable: preserve the original proposal and ask the Ref to
      // confirm ordinary travel; do not silently commit a different path.
      return {...clearNavigationPlan(room),state:nextPlaybackRevision(room.state)};
    }
  }
  if(!changedState)return null;
  const state = {...changedState, ...(action.kind==='confirm'&&room.state.mapMode==='crows'&&{lastArrival:{fromBasis:room.routeInputRevision??0,toBasis:changedState.revision,serial:room.expedition?.procedure?.serial??1}}),proposalRevision: changedState.proposal === null ? undefined
    : proposes ? changedState.revision : room.state.proposalRevision,
    proposalOwner:changedState.proposal===null?undefined:proposes?proposalActor?.id:room.state.proposalOwner};
  if (!['confirm', 'relocate-party', 'place-party'].includes(action.kind)) return {...(proposes||action.kind==='cancel'?clearNavigationPlan(room):room), state,routeInputRevision:state.revision};
  const selectedCalendar = action.kind === 'place-party' && action.calendar !== undefined ? readVttCalendar(action.calendar) : undefined;
  const calendar=selectedCalendar&&preserveVttVillageCycle(selectedCalendar,undefined);
  if (action.kind === 'place-party' && action.calendar !== undefined && !calendar) return null;
  const positions = action.kind === 'confirm'
    ? routePositions(room.state.position, room.state.proposedRoute ?? [room.state.proposal])
    : [state.position];
  const history = room.overview?room.history:[...new Set([...room.history, ...positions.flatMap(position => visibleAt(room.cells, position).map(key))])];
  const updated = clearLocalMiasma(positions.reduce((observed, position) => remember(observed, position), {...clearNavigationPlan(room), state, history,routeInputRevision:state.revision, ...(calendar && {calendar})}),positions);
  if (action.kind !== 'confirm') return updated;
  if(room.state.mapMode==='crows'&&(room.expedition||room.heroCards?.length)){
    const {day}=pace(expeditionView(room));
    updated.expedition={...(room.expedition??{manual:0,km:8.04672,visible:true,clock:false,stores:[],assets:[],profiles:[]}),day:day.after};
    const p=updated.expedition.procedure;
    if(p&&day.ready&&day.remaining===0)updated.expedition=finishNavigationDay(updated,p).expedition;
    if(p&&procedureEffects(p,room.expedition?.day?.mode??2).places){
      const traversed=positions.filter(pos=>room.cells.has(key(pos))&&!hiddenTravelHex(room,pos)).map(key);
      updated.expedition.procedure={...p,scoutedHexes:[...new Set([...(p.scoutedHexes??[]),...traversed])].slice(-4096)};
    }
  }else if(room.expedition?.clock && room.calendar?.mode==='date-time'){
    const {mins}=pace(expeditionView(room));
    if(!mins)return null;
    const after=advanceVttCalendar(room.calendar,mins,'minutes');
    if(!after)return null;
    updated.calendar=after;
    if(room.timedEffects)updated.timedEffects=syncVttEffects(room.timedEffects,after);
  }
  const {master:steps,guest:observedSteps} = describeMovement(room, updated, true);
  // A change of connected observation frame is not a known path between
  // those frames. Apply the same rule to every Crows journey regardless
  // of private Lost, so absence of precise history is not a spoiler.
  const guestSteps=room.state.mapMode==='crows'&&room.overview&&!sameOverviewFrame(room,updated)?[]:observedSteps;
  const routeLineageId = room.routeLineageId ?? crypto.randomUUID();
  const routeJournal=appendConfirmedRoute(room.routeJournal, routeLineageId, state.revision, steps, guestSteps,
    captureHistoryContext(updated, historyActor ?? {role:'system'}, [room.state.position,...positions],
      guestSteps.flatMap(({from,to}) => [from,to])));
  const accepted = {...updated, routeLineageId, routeJournal:finishRouteOnHomeArrival(routeJournal,crowHomeRoutePosition(updated),steps)};
  const startedAt = Date.now();
  const priorTravel = activeTravel(room);
  const priorMemory = room.travelMemory;
  const previous = [];
  if (priorTravel && priorMemory && startedAt - priorMemory.startedAt <= travelReplayMs) {
    const {from, steps, revision} = priorTravel;
    const {undo, newSight} = priorMemory;
    previous.push({travel:{from,steps,revision}, throughRevision:room.state.revision,
      memory:{startedAt:priorMemory.startedAt,undo,newSight,...(priorMemory.overviewBefore&&{overviewBefore:priorMemory.overviewBefore})}});
    previous.push(...(priorMemory.previous ?? []).filter(entry => startedAt - entry.memory.startedAt <= travelReplayMs)
      .slice(0,maxPreviousTravels - 1));
  }
  if (!state.confirmedTravel && !previous.length) return accepted;
  const receipt = state.confirmedTravel ?? {from:room.state.position, steps:room.state.proposedRoute ?? [room.state.proposal],
    revision:state.revision, throughRevision:state.revision};
  const confirmedTravel = previous.length ? {...receipt, previousRevisions:previous.map(({travel,throughRevision}) =>
    ({revision:travel.revision, throughRevision}))} : receipt;
  const previousHistory = new Set(room.history);
  return {...accepted, state:{...state, confirmedTravel}, travelMemory:{
    startedAt, undo:travelMemoryUndo(room.mapMemory, updated.mapMemory), ...(room.overview&&{overviewBefore:room.overview}),
    newSight:updated.history.filter(coord => !previousHistory.has(coord)),
    ...(previous.length && {previous})
  }};
}

// Before carry was introduced, generation issued a complete ordered run of
// inventory-add receipts. Identify only that exact genesis, not arbitrary
// stock that happens to have a Crows card name.
export function restoreLegacyCrowStock(inventory,heroCards,expedition,roster) {
  if(!inventory)return {inventory,expedition,roster};
  let entries=inventory.entries.map(row=>({...row}));
  const receipts=inventory.receipts;
  for(const card of heroCards.filter(h=>h.crow?.rolls)){
    const first=receipts.findIndex(receipt=>receipt.source===card.id);
    if(first<0)continue;
    const wants=crowStarterKit(card.crow.rolls,true).map(item=>({...item,ru:true}));
    const kits=[wants,crowStarterKit(card.crow.rolls,false).map(item=>({...item,ru:false}))];
    const kit=kits.find(kit=>kit.length>0&&kit.every((item,i)=>{
      const receipt=receipts[first+i];
      return receipt?.actor===receipts[first].actor&&receipt.source===card.id&&
        receipt.change===JSON.stringify(['inventory-add',card.id,item.name,item.quantity]);
    }));
    if(!kit)continue;
    const initial=kit.map((item,i)=>({item,row:entries.find(row=>row.id===receipts[first+i].id)}));
    const purse=initial.find(({item})=>starterGear(item.name).coinPurse)?.row;
    const money=initial.find(({item})=>item.name==='gc')?.row;
    if(purse&&money&&!money.containedIn&&purse.holder===money.holder&&purse.quantity===1&&money.quantity<=500) {
      purse.gear=starterGear(purse.name);
      money.containedIn=purse.id;
    }
    for(const {item,row} of initial){
      if(!row||row.quantity===0||row.containedIn||row.gear)continue;
      const pet=item.name.match(/^(Dog|Goat|Riding horse) \(pet\)$/)?.[1];
      if(pet) {
        if(row.quantity!==1||row.cardId||roster?.cargo?.some(c=>c.entryId===row.id)||
            expedition.assets.some(asset=>asset.id===row.id) || roster?.pets?.some(asset=>asset.id===row.id))continue;
        if(pet==='Riding horse'){
          const owner=heroCards.some(hero=>hero.id===row.holder)?row.holder:card.id;
          roster={...(roster??{version:1,passengerSlots:defaultPassengerSlots,vehicles:[],members:[],cargo:[],receipts:[]}),
            pets:[...(roster?.pets??[]),{id:row.id,heroId:owner,type:'riding-horse',label:'',
              stamina:crowsPetCatalog['riding-horse'].stamina,...(owner!==row.holder&&{stashId:row.holder})}]};
        }else{
          expedition={...expedition,assets:[...expedition.assets,{id:row.id,holder:row.holder,
            name:item.ru?{Dog:'Собака',Goat:'Коза'}[pet]:pet,kind:'pet',seats:0,speed:0}]};
        }
        entries=entries.filter(entry=>entry!==row);
        continue;
      }
      if(item.name==='gc')continue;
      const gear=starterGear(item.name);
      const carrier=heroCards.find(hero=>hero.id===row.holder);
      const owned=entries.filter(entry=>entry.holder===row.holder);
      const original=carrier?crowPlacement(carrier.crow,owned).anchors:new Map();
      row.gear=gear;
      if(original.has(row.id)) {
        const after=crowPlacement(carrier.crow,owned).anchors;
        // Preserve old positions when official width would cause an overlap
        // with another previously valid, named position.
        if([...original].some(([id,where])=>after.get(id)!==where))delete row.gear;
      }
    }
  }
  return {inventory:{...inventory,entries},expedition,roster};
}

export function restoreRoom(snapshot, poiPaths) {
  const {state, history, masterKey, playerPath, mapDigest, retiredPlayerKeys = [], activationExpiresAt, lastEditId} = snapshot;
  const cells = new Map(snapshot.cells.map(({q, r, biome, height, water}) => {
    if (!Number.isSafeInteger(q) || !Number.isSafeInteger(r) ||
        (biome !== null && typeof biome !== 'string') || ![1, 2, 3].includes(height) ||
        ![null, 'sea', 'lake'].includes(water)) throw new Error('Invalid saved VTT cell');
    return [key({q, r}), {q, r, biome, height, water}];
  }));
  if (!/^[\w-]{32}$/.test(masterKey) || (playerPath !== null && !/^\/play\/[\w-]{22}$/.test(playerPath)) ||
      !/^[0-9a-f]{64}$/.test(mapDigest) || !cells.size ||
      (state.position === null
        ? state.proposal !== null || state.proposedRoute !== undefined || state.confirmedTravel !== undefined
        : !Number.isSafeInteger(state.position?.q) || !Number.isSafeInteger(state.position?.r) || !cells.has(key(state.position))) ||
      (snapshot.weather !== undefined && !isVttWeatherState(snapshot.weather)) ||
      !Array.isArray(retiredPlayerKeys) || !retiredPlayerKeys.every(key => typeof key === 'string' && /^[0-9a-f]{64}$/.test(key)) ||
      !['classic', 'knave', 'crows', 'mythic'].includes(state.mapMode) || typeof state.rotated !== 'boolean' ||
      !Number.isSafeInteger(state.revision) || state.revision < 0 || (state.lastArrival!==undefined&&(!Number.isSafeInteger(state.lastArrival.serial)||state.lastArrival.serial<1||!Number.isSafeInteger(state.lastArrival.fromBasis)||!Number.isSafeInteger(state.lastArrival.toBasis)||state.lastArrival.fromBasis<0||state.lastArrival.fromBasis>=state.lastArrival.toBasis||state.lastArrival.toBasis>state.revision)) || (snapshot.routeInputRevision!==undefined&&(!Number.isSafeInteger(snapshot.routeInputRevision)||snapshot.routeInputRevision<0||snapshot.routeInputRevision>state.revision)) || (lastEditId !== undefined && !isEditId(lastEditId)) ||
      (activationExpiresAt !== undefined && (!Number.isSafeInteger(activationExpiresAt) || activationExpiresAt <= 0)) ||
      (state.proposal !== null && (!Number.isInteger(state.proposal) || !directions[state.proposal])) ||
      (state.proposalOwner!==undefined&&(state.proposal===null||typeof state.proposalOwner!=='string'||!/^[-0-9a-f]{36}$/i.test(state.proposalOwner))) ||
      (state.proposedRoute !== undefined && (!isProposedRoute(state.proposedRoute) || state.proposedRoute[0] !== state.proposal)) ||
      !Array.isArray(history) || !history.every(coord => cells.has(coord))) {
    throw new Error('Invalid saved VTT room');
  }
  const crossingArtworkVersion = readCrossingArtworkVersion(snapshot.crossingArtworkVersion);
  const marks = readMarks(snapshot.marks);
  const legacyFordMarks = crossingArtworkVersion < 4 ? marks : undefined;
  const visibilityOverrides = Object.fromEntries(Object.entries(snapshot.visibilityOverrides ?? {})
    .filter(([key, value]) => isVisibilityKey(key) && ['show', 'hide', 'pin'].includes(value)));
  const notesRoomId = typeof snapshot.notesRoomId === 'string' && /^[0-9a-f]{64}$/.test(snapshot.notesRoomId) ? snapshot.notesRoomId : undefined;
  const fieldPermissions = Object.fromEntries(Object.entries(snapshot.fieldPermissions ?? {})
    .filter(([, fields]) => Array.isArray(fields) && fields.every(field => pointFields.includes(field))));
  const replay = snapshot.travelMemory;
  const travelMemory = replay && Number.isSafeInteger(replay.startedAt) && replay.undo?.cells && replay.undo?.areas
    ? {...replay, previous:Array.isArray(replay.previous) ? replay.previous : undefined} : undefined;
  let heroCards = snapshot.heroCards === undefined ? [] : readStoredHeroCards(snapshot.heroCards);
  if (!heroCards) throw new Error('Invalid saved VTT hero cards');
  let expedition=readExpedition(snapshot.expedition,heroCards);
  if(state.mapMode==='crows')expedition=withCrowHomes(expedition,heroCards);
  const classic=state.mapMode==='classic';
  const pets=classic?(expedition?.assets??[]).filter(asset=>asset.kind==='pet'):[];
  let inventory = readStoredInventory(snapshot.inventory,[...heroCards,...(expedition?.stores??[]),...pets],classic);
  let roster = state.mapMode === 'crows' ? readStoredRoster(snapshot.roster, heroCards) : undefined;
  if(occupiedSharedStashCount(expedition,inventory,roster)>MAX_SHARED_STASHES)throw Error('Invalid expedition');
  if([...(roster?.pets??[]),...(roster?.vehicles??[])].some(p=>p.stashId&&p.stashId!=='shared'&&!expedition?.stores.some(s=>s.id===p.stashId)))
    throw Error('Invalid saved Crows pet location');
  const heroAccess = readStoredHeroAccess(snapshot.heroAccess, heroCards);
  if (heroAccess === null) throw new Error('Invalid saved VTT hero assignments');
  const referenceLibrary = snapshot.referenceLibrary === undefined ? undefined : readReferenceLibrary(snapshot.referenceLibrary);
  if (state.mapMode === 'crows') {
    ({inventory,expedition,roster}=restoreLegacyCrowStock(inventory,heroCards,expedition,roster));
    heroCards = packCrowCards(heroCards,inventory,referenceLibrary,roster);
  }
  const routeLineageId = isRouteLineage(snapshot.routeLineageId) ? snapshot.routeLineageId : undefined;
  const routeJournal = snapshot.routeJournal === undefined ? undefined :
    readConfirmedRouteJournal(snapshot.routeJournal, {lineageId:routeLineageId, revision:state.revision});
  if (snapshot.routeJournal !== undefined && !routeJournal) throw new Error('Invalid saved VTT route journal');
  const rollHistory = snapshot.rollHistory === undefined ? undefined : readRollHistory(snapshot.rollHistory);
  if (rollHistory === null) throw new Error('Invalid saved VTT roll history');
  const dungeon=readDungeon(snapshot.dungeon);
  if(snapshot.dungeon!==undefined&&!dungeon)throw new Error('Invalid saved dungeon');
  if(snapshot.dungeonHistory!==undefined&&state.mapMode!=='crows')throw new Error('Dungeon history outside Crows');
  const dungeonHistory=dungeonHistoryOnRestore(snapshot.dungeonHistory,dungeon);
  const dungeonClock=readDungeonClock(snapshot.dungeonClock);
  const dungeonTurnMinutes=readDungeonTurnMinutes(snapshot.dungeonTurnMinutes);
  if(snapshot.dungeonTurnMinutes!==undefined&&(!dungeonTurnMinutes||state.mapMode!=='crows'))throw new Error('Invalid saved dungeon turn duration');
  if(snapshot.dungeonClock!==undefined&&(!dungeonClock||state.mapMode!=='crows'))throw new Error('Invalid saved dungeon clock');
  const parsedCalendar = readVttCalendar(snapshot.calendar);
  if (snapshot.calendar !== undefined && !parsedCalendar) throw new Error('Invalid saved VTT calendar');
  const calendar=state.mapMode==='crows'&&state.position?anchorVttVillageCycle(parsedCalendar):parsedCalendar;
  const storedEffects = readVttTimedEffects(snapshot.timedEffects);
  const timedEffects = storedEffects && syncVttEffects(storedEffects, calendar);
  if (snapshot.timedEffects !== undefined && !timedEffects) throw new Error('Invalid saved VTT effects');
  const pois = readPois(snapshot.pois, cells, poiPaths);
  const personalPointFields = retainPersonalFields(pois, snapshot.personalPointFields, heroAccess);
  const placeDescriptionEdits = retainPlaceDescriptionEdits(pois, snapshot.placeDescriptionEdits);
  const placeReferences = retainPlaceReferences(pois, snapshot.placeReferences);
  const battleWorkspace=readBattleWorkspace(snapshot.battleScene,snapshot.battleSceneArchive,state.position);
  if(snapshot.villageNpcs!==undefined&&state.mapMode!=='crows')throw Error('NPCs outside Crows');
  const villageNpcs=readVillageNpcs(snapshot.villageNpcs);
  const room = {state,...(villageNpcs&&{villageNpcs}), ...(snapshot.villageVisit&&{villageVisit:snapshot.villageVisit}), ...(Array.isArray(snapshot.villageServiceRequests)&&{villageServiceRequests:snapshot.villageServiceRequests.filter(x=>typeof x==='string').slice(-256)}), ...(snapshot.routeInputRevision!==undefined&&{routeInputRevision:snapshot.routeInputRevision}),cells, history, notesRoomId, fieldPermissions, ...battleWorkspace, ...(Object.keys(personalPointFields).length && {personalPointFields}),
    ...(Object.keys(placeDescriptionEdits).length && {placeDescriptionEdits}), ...(Object.keys(placeReferences).length && {placeReferences}),
    ...(referenceLibrary && {referenceLibrary}), ...(expedition && {expedition}), ...(heroCards.length && {heroCards}), ...(heroAccess && {heroAccess}), ...(inventory && {inventory}), ...(roster && {roster}), ...(calendar && {calendar}), ...(dungeonClock&&{dungeonClock}), ...(dungeonHistory&&{dungeonHistory}), ...(dungeonTurnMinutes!==undefined&&{dungeonTurnMinutes}), ...(travelMemory && {travelMemory}), authorSave:snapshot.authorSave, detachedMasterRecords:snapshot.detachedMasterRecords, masterKey, playerPath, mapDigest, retiredPlayerKeys, activationExpiresAt, lastEditId, visibilityOverrides,
    ...(routeJournal && {routeJournal}), ...(routeLineageId && {routeLineageId}),
    ...(rollHistory?.length && {rollHistory}),
    ...(snapshot.routeHistoryPartial === true && {routeHistoryPartial:true}),
    ...(timedEffects && {timedEffects}),
    ...(snapshot.weather && {weather:snapshot.weather}),
    visibilityMode: snapshot.visibilityMode === 'remembered' ? 'remembered' : 'current',
    masterLines: readMasterLines(snapshot.masterLines),
    crossingArtworkVersion,
    routes: readRoutes(snapshot.routes, {legacyFordMarks}), marks,
    pois};
  if(dungeon){room.dungeon=dungeon;if(!validDungeonContext(room))throw new Error('Invalid saved dungeon context');}
  const reconciled=reconcileBattlePetRoster(locateLegacyStashes({...room,...(readOverview(snapshot.overview)&&{overview:readOverview(snapshot.overview)})}));
  return syncVillageNpcBattles(syncVillageNpcs(reconcileVillageVisit(snapshot.mapMemory ? {...reconciled, mapMemory: snapshot.mapMemory} : remember(reconciled, state.position, shownTargets(reconciled)))));
}

function readCrossingArtworkVersion(value) {
  return Number.isInteger(value) && value >= 1 && value <= 7 ? value : 0;
}

function readPois(supplied, cells, paths, map) {
  const points = new Map();
  if (!Array.isArray(supplied)) return points;
  for (const point of supplied) {
    if (!point || !Number.isSafeInteger(point.q) || !Number.isSafeInteger(point.r)) continue;
    const {q, r, icon, fill, discovery, visibilityKey} = point;
    const key = `${q},${r}`;
    if (!cells.has(key) || typeof icon !== 'string' || !paths.has(icon) ||
        typeof fill !== 'string' || !/^#[0-9a-f]{6}$/i.test(fill)) continue;
    const atHex = points.get(key) ?? [];
    const label = typeof point.label === 'string' && point.label.length <= 160 ? point.label.trim() : '';
    const descriptionFromSave = map === undefined && point.descriptionFromSave === true;
    const source = map === undefined ? point.sourceId : map.vttPoiSourceIds?.[pointSourceLocator(visibilityKey)];
    const sourceId = typeof source === 'string' && pointSourceIdPattern.test(source) ? source : undefined;
    const authorFields = readPointFields(map === undefined ? point.authorFields
      : {name:point.authorFields?.name, description:pointDescription(map, {q, r, sourceId})});
    const noteId = typeof point.noteId === 'string' && (/^[\da-f-]{36}$/i.test(point.noteId) || point.noteId === 'legacy:' + visibilityKey)
      ? point.noteId : undefined;
    atHex.push({q, r, icon, fill, ...(descriptionFromSave && {descriptionFromSave}), ...(sourceId && {sourceId}), ...(noteId && {noteId}), ...((map !== undefined || Object.keys(authorFields).length) && {authorFields}), ...(isVisibilityKey(visibilityKey) && {visibilityKey}), discovery: validPointDiscovery(discovery) ? discovery : authoredPointDiscovery(point,map), ...(map===undefined&&point.discoveryEdited===true&&validPointDiscovery(discovery)&&{discoveryEdited:true,discoveryBase:validPointDiscovery(point.discoveryBase)?point.discoveryBase:null}), ...(label && {label})});
    points.set(key, atHex);
  }
  return points;
}

function readMapMode(save) {
  if (save?.schema !== 'hexcrawl-map') return null;
  if (save.ui?.generationMode === 'mythic') return 'mythic';
  if (save.ui?.generationMode !== 'classic') return null;
  if (save.ui.crowsEnabled === true) return 'crows';
  if (save.ui.knaveEnabled === true) return 'knave';
  return 'classic';
}

