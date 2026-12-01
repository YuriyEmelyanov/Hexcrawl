import {applyAction, directions, isProposedRoute, mapCells, routePositions, viewOf, visibleAt} from './room.mjs';
import {readRoutes, routesAt, readMarks, marksAt, readMasterLines, isVisibilityKey} from './routes.mjs';

const key = ({q, r}) => `${q},${r}`;

export function candidateRoom({save, position, routes, marks, pois, crossingArtworkVersion, masterLines}, poiPaths) {
  const mapMode = readMapMode(save);
  const viewStep = save?.map?.physicalGrid?.viewStep ?? 6;
  if (!mapMode || viewStep !== 6 || !Number.isSafeInteger(position?.q) || !Number.isSafeInteger(position?.r)) {
    throw new TypeError('Select a 5–6 mile map and starting hex');
  }
  const cells = mapCells(save);
  const state = {
    position: {q: position.q, r: position.r},
    proposal: null,
    revision: 0,
    mapMode,
    rotated: save.ui.isMapRotated === true
  };
  return {
    cells, state, routes: readRoutes(routes), marks: readMarks(marks), pois: readPois(pois, cells, poiPaths),
    masterLines: readMasterLines(masterLines), history: visibleAt(cells, state.position).map(key),
    crossingArtworkVersion: readCrossingArtworkVersion(crossingArtworkVersion)
  };
}

export function hasStartingHex({cells, state}) {
  return cells.has(key(state.position));
}

export const roomMapVersion = room => `${room.mapDigest}:${Number(room.state.rotated)}`;
export const isRoomMapVersion = value => typeof value === 'string' && /^[0-9a-f]{64}:[01]$/.test(value);
export const isEditId = value => typeof value === 'string' && /^[0-9a-f-]{36}$/.test(value);

export function editedRoom(room, candidate, revision, editId) {
  if (revision !== room.state.revision || candidate.state.mapMode !== room.state.mapMode ||
      !candidate.cells.has(key(room.state.position))) return null;
  const current = visibleAt(candidate.cells, room.state.position).map(key);
  const history = [...new Set([...room.history.filter(cell => candidate.cells.has(cell)), ...current])];
  const allowed = visibilityTargets(candidate);
  const visibilityOverrides = room.visibilityOverrides &&
    Object.fromEntries(Object.entries(room.visibilityOverrides).filter(([key]) => allowed.has(key)));
  return {...room, ...(visibilityOverrides && {visibilityOverrides}), cells: candidate.cells, routes: candidate.routes, marks: candidate.marks,
    pois: candidate.pois, masterLines: candidate.masterLines, mapDigest: candidate.mapDigest,
    crossingArtworkVersion: candidate.crossingArtworkVersion, history, lastEditId: editId,
    state: {...room.state, rotated: candidate.state.rotated, revision: revision + 1}};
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
  const pois = upgradeArtwork ? candidate.pois : refreshPoiLabels(room.pois, candidate.pois);
  if (!upgradeArtwork && !upgradeMasterLines && pois === room.pois) return room;

  const state = {...room.state, revision: room.state.revision + 1};
  const artwork = upgradeArtwork ? {
    cells: candidate.cells, routes: candidate.routes, marks: candidate.marks,
    mapDigest: candidate.mapDigest, crossingArtworkVersion: candidate.crossingArtworkVersion
  } : {};
  const lastEditId = legacyMatch ? undefined : room.lastEditId;
  return {...room, ...artwork, state, pois, lastEditId, masterLines: upgradeMasterLines ? candidate.masterLines : room.masterLines};
}

function visibilityTargets(room) {
  return new Set([
    ...Array.from(room.cells.keys(), coord => 'hex:' + coord),
    ...[...room.pois.values()].flat().map(point => point.visibilityKey),
    ...room.routes.map(route => route.visibilityKey)
  ]);
}

const stripVisibilityKey = ({visibilityKey, ...publicArtwork}) => publicArtwork;

function refreshPoiLabels(previous, candidate) {
  let updated;
  for (const [cell, points] of previous) {
    const incoming = candidate.get(cell);
    if (!incoming?.length) continue;
    const relabelled = points.map(point => {
      const label = incoming.find(p => p.icon === point.icon && p.discovery === point.discovery)?.label;
      return label && label !== point.label ? {...point, label} : point;
    });
    if (relabelled.some((point, index) => point !== points[index])) {
      updated ??= new Map(previous);
      updated.set(cell, relabelled);
    }
  }
  return updated ?? previous;
}

export function roomView(room, master, linkOrigin) {
  const {state, cells, pois, history, playerPath} = room;
  const points = master ? [...pois.values()].flat()
    : (pois.get(key(state.position)) ?? []).filter(point => point.discovery === 'passage');
  const overrides = room.visibilityOverrides ?? {};
  const shown = key => overrides[key] === 'show';
  const hidden = key => overrides[key] === 'hide';
  const playerPoints = master ? points : [...pois.values()].flat().filter(point =>
    !hidden(point.visibilityKey) && (shown(point.visibilityKey) || points.includes(point)));
  const drawings = playerPoints.map(({q, r, icon, fill, label, visibilityKey}) => ({
    q, r, icon, fill, ...(label && {label}), ...(master && visibilityKey && {visibilityKey})
  }));
  const openMarks = master ? room.marks : room.marks.filter(mark => !hidden(mark.visibilityKey));
  const marksHere = master ? openMarks : marksAt(openMarks, state.position);
  const openRoutes = master ? room.routes : room.routes.filter(route => !hidden(route.visibilityKey));
  const routesHere = master ? openRoutes : routesAt(openRoutes.filter(route => !shown(route.visibilityKey)), state.position, marksHere);
  const view = {...viewOf(cells, state, master), pois: drawings,
    marks: master ? marksHere : [...new Set([...marksHere, ...openMarks.filter(mark => shown(mark.visibilityKey))])].map(stripVisibilityKey),
    routes: master ? routesHere : [...routesHere, ...openRoutes.filter(route => shown(route.visibilityKey))].map(stripVisibilityKey)};
  if (!master && room.visibilityOverrides) {
    const visible = new Map(view.cells.map(cell => [key(cell), cell]));
    for (const [visibilityKey, mode] of Object.entries(room.visibilityOverrides)) {
      if (!visibilityKey.startsWith('hex:')) continue;
      const coord = visibilityKey.slice(4), cell = cells.get(coord);
      if (mode === 'hide') visible.delete(coord);
      if (mode === 'show' && cell) {
        const {q, r, height, water} = cell;
        visible.set(coord, water ? {q, r, height, water} : cell);
      }
    }
    view.cells = [...visible.values()];
  }
  const playerUrl = playerPath && linkOrigin ? new URL(playerPath, linkOrigin).href : undefined;
  return master ? {...view, playerPath, playerUrl, history, mapVersion:roomMapVersion(room), masterLines: room.masterLines ?? []} : view;
}

// The private editor export contains confirmed gameplay only. The map is
// exported by the editor and proposals stay in the live room.
export function confirmedRoomSnapshot(room) {
  const {position, revision, rotated, mapMode} = room.state;
  return {schema: 1, position, revision, rotated, mapMode, history: room.history, mapVersion:roomMapVersion(room)};
}

export function confirmedMasterView(room) {
  const {position, revision, rotated, mapMode, history, cells, currentKeys, routes, marks, pois, masterLines, mapVersion} = roomView(room, true);
  return {schema: 1, position, revision, rotated, mapMode, history, cells, currentKeys, routes, marks, pois, masterLines, mapVersion};
}

export const maxRoomActionBytes = 64 * 1024;
export const roomLaunchLifetimeMs = 5 * 60 * 1000;

export function serialiseRoom(room) {
  return {...room, cells: [...room.cells.values()], pois: [...room.pois.values()].flat()};
}

export async function nextRoom(room, action, master, {newPlayerPath, digestMap}) {
  if (action.kind === 'close-player-access' || action.kind === 'rotate-player-link') {
    if (!master || action.expectedPlayerPath !== room.playerPath) return null;
    const playerPath = action.kind === 'rotate-player-link' ? newPlayerPath() : null;
    const retiredPlayerKeys = room.playerPath === null ? room.retiredPlayerKeys : [...room.retiredPlayerKeys, await digestMap(room.playerPath)];
    return {...room, playerPath, retiredPlayerKeys, state: {...room.state, revision: room.state.revision + 1}};
  }
  if (action.kind === 'set-object-visibility') {
    if (!master || action.revision !== room.state.revision ||
        !['show', 'hide', 'auto'].includes(action.visibility) ||
        !Array.isArray(action.targets) || !action.targets.length) return null;
    const allowed = visibilityTargets(room);
    if (action.targets.some(key => !isVisibilityKey(key) || !allowed.has(key))) return null;
    const visibilityOverrides = {...room.visibilityOverrides};
    for (const key of action.targets) {
      if (action.visibility === 'auto') delete visibilityOverrides[key];
      else visibilityOverrides[key] = action.visibility;
    }
    return {...room, visibilityOverrides, state: {...room.state, revision: room.state.revision + 1}};
  }
  const state = applyAction(room.cells, room.state, action, master);
  if (!state) return null;
  const history = action.kind === 'confirm'
    ? [...new Set([...room.history, ...routePositions(room.state.position, room.state.proposedRoute ?? [room.state.proposal])
      .flatMap(position => visibleAt(room.cells, position).map(key))])]
    : room.history;
  return {...room, state, history};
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
      !/^[0-9a-f]{64}$/.test(mapDigest) || !cells.has(key(state.position)) ||
      !Array.isArray(retiredPlayerKeys) || !retiredPlayerKeys.every(key => typeof key === 'string' && /^[0-9a-f]{64}$/.test(key)) ||
      !['classic', 'knave', 'crows', 'mythic'].includes(state.mapMode) || typeof state.rotated !== 'boolean' ||
      !Number.isSafeInteger(state.revision) || state.revision < 0 || (lastEditId !== undefined && !isEditId(lastEditId)) ||
      (activationExpiresAt !== undefined && (!Number.isSafeInteger(activationExpiresAt) || activationExpiresAt <= 0)) ||
      (state.proposal !== null && (!Number.isInteger(state.proposal) || !directions[state.proposal])) ||
      (state.proposedRoute !== undefined && (!isProposedRoute(state.proposedRoute) || state.proposedRoute[0] !== state.proposal)) ||
      !Array.isArray(history) || !history.every(coord => cells.has(coord))) {
    throw new Error('Invalid saved VTT room');
  }
  const crossingArtworkVersion = readCrossingArtworkVersion(snapshot.crossingArtworkVersion);
  const marks = readMarks(snapshot.marks);
  const legacyFordMarks = crossingArtworkVersion < 4 ? marks : undefined;
  const visibilityOverrides = Object.fromEntries(Object.entries(snapshot.visibilityOverrides ?? {})
    .filter(([key, value]) => isVisibilityKey(key) && ['show', 'hide'].includes(value)));
  return {state, cells, history, masterKey, playerPath, mapDigest, retiredPlayerKeys, activationExpiresAt, lastEditId, visibilityOverrides,
    masterLines: readMasterLines(snapshot.masterLines),
    crossingArtworkVersion,
    routes: readRoutes(snapshot.routes, {legacyFordMarks}), marks,
    pois: readPois(snapshot.pois, cells, poiPaths)};
}

function readCrossingArtworkVersion(value) {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5 ? value : 0;
}

function readPois(supplied, cells, paths) {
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
    atHex.push({q, r, icon, fill, ...(isVisibilityKey(visibilityKey) && {visibilityKey}), discovery: discovery === 'passage' ? 'passage' : null, ...(label && {label})});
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

