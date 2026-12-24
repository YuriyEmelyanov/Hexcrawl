import {maxBattleBackupDocumentBytes} from './battle-image.mjs';
// Development fixture only. Explicitly bound to loopback, outside the Pages build.
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {stripTypeScriptTypes} from 'node:module';
import {createHash, randomBytes} from 'node:crypto';
import {readdir, readFile} from 'node:fs/promises';
import {battleSceneAsset,isBattleSceneWrite,isGuestBattleSceneWrite,maxBattleUploadBytes} from "./battle-scene.mjs";
import {getCrowOpponent} from './crow-opponents-catalog.mjs';
import {isCrowRasterArtId} from './crow-item-catalogue.mjs';
import {findHeroPlayer} from "./hero-access.mjs";
import {applyMasterBackup, currentMasterDocument, candidateRoom, confirmedMasterBackup, confirmedMasterView, confirmedRoomSnapshot, initialiseRoomWidgets, activeTravel, editedRoom, guestTravelReplay, canOpenRoom, isEditId, isEditRecovery, isRoomMapVersion, nextRoom, maxRoomActionBytes, recoverMasterBackup, reopenedRoom, resolveRoomEdit, restoreRoom, roomLaunchLifetimeMs, roomMapVersion, roomHeroView, roomView, travelFrameView, withNotesRoomId} from './room-model.mjs';
import {roomStorage} from './room-storage.mjs';
import {travelResponse} from './room-playback.mjs';

const newPlayerPath = () => '/play/' + randomBytes(16).toString('base64url');
const masterKeyFrom = headers => headers.authorization?.match(/^Bearer ([\w-]{32})$/)?.[1];
const activeRoom = room => room && room.activationExpiresAt === undefined;

function roomAccess(rooms, headers, playerOnly) {
  if (!playerOnly) {
    const room = rooms.get(masterKeyFrom(headers));
    if (activeRoom(room)) return {room, role: 'master'};
  }
  const playerPath = headers['x-preview-room'];
  if (typeof playerPath !== 'string') return null;
  for (const room of rooms.values()) {
    if (activeRoom(room) && room.playerPath === playerPath) return {room, role: 'player'};
  }
  return null;
}

function playerLinkOrigin(value) {
  const url = new URL(value);
  const loopback = ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback))) {
    throw new Error('Use an HTTPS origin for player links outside loopback');
  }
  return url.origin;
}

export async function startPreview({port = 0, playerPort, playerOrigin, editorOrigin, storagePath, maxRooms} = {}) {
  if (playerOrigin !== undefined && playerPort === undefined) throw new Error('Configure a separate player port');
  if (maxRooms !== undefined && (!Number.isSafeInteger(maxRooms) || maxRooms < 1 || maxRooms > 10000)) {
    throw new Error('Use a bounded room capacity');
  }
  let linkOrigin = playerOrigin === undefined ? undefined : playerLinkOrigin(playerOrigin);
  const storage = storagePath ? await roomStorage(storagePath) : null;
  const assets = new Map(await Promise.all([
    ['/hero-player-ui.mjs', 'text/javascript; charset=utf-8', './hero-player-ui.mjs'],
    ['/hero-identity.mjs', 'text/javascript; charset=utf-8', './hero-identity.mjs'],
    ['/crow-pt3-base-items.mjs', 'text/javascript; charset=utf-8', './crow-pt3-base-items.mjs'],
    ['/crow-reference-catalog.mjs', 'text/javascript; charset=utf-8', './crow-reference-catalog.mjs'],
    ['/crow-pt3-reference-view.mjs', 'text/javascript; charset=utf-8', './crow-pt3-reference-view.mjs'],
    ['/crow-pt3-trait-effects.mjs', 'text/javascript; charset=utf-8', './crow-pt3-trait-effects.mjs'],
    ['/crow-pt3-page-bounds.mjs', 'text/javascript; charset=utf-8', './crow-pt3-page-bounds.mjs'],
    ['/crow-item-activation-text.mjs', 'text/javascript; charset=utf-8', './crow-item-activation-text.mjs'],
    ['/crow-item-catalogue.mjs', 'text/javascript; charset=utf-8', './crow-item-catalogue.mjs'],
    ['/compendium-item.mjs', 'text/javascript; charset=utf-8', './compendium-item.mjs'],
    ['/crow-pt3-item-notes.mjs', 'text/javascript; charset=utf-8', './crow-pt3-item-notes.mjs'],
    ['/crow-equipment.mjs', 'text/javascript; charset=utf-8', './crow-equipment.mjs'],
    ['/crow-trade-ui.mjs', 'text/javascript; charset=utf-8', './crow-trade-ui.mjs'],
    ['/crow-item-activation.mjs', 'text/javascript; charset=utf-8', './crow-item-activation.mjs'],
    ['/crow-activation-retry.mjs', 'text/javascript; charset=utf-8', './crow-activation-retry.mjs'],
    ['/crow-weapon-recipes.mjs', 'text/javascript; charset=utf-8', './crow-weapon-recipes.mjs'],
    ['/crow-item-icons.mjs', 'text/javascript; charset=utf-8', './crow-item-icons.mjs'],
    ['/crow-osr-item-art.mjs', 'text/javascript; charset=utf-8', './crow-osr-item-art.mjs'],
    ['/crow-osr-spell-art.mjs', 'text/javascript; charset=utf-8', './crow-osr-spell-art.mjs'],
    ['/crow-osr-gear-art.mjs', 'text/javascript; charset=utf-8', './crow-osr-gear-art.mjs'],
    ['/crow-osr-combat-art.mjs', 'text/javascript; charset=utf-8', './crow-osr-combat-art.mjs'],
    ['/crow-pdf.min.mjs', 'text/javascript; charset=utf-8', '../../node_modules/pdfjs-dist/legacy/build/pdf.min.mjs'],
    ['/crow-pdf.worker.min.mjs', 'text/javascript; charset=utf-8', '../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'],
    ['/crow-profile-locale.mjs', 'text/javascript; charset=utf-8', './crow-profile-locale.mjs'],
    ['/crow-pt3.mjs', 'text/javascript; charset=utf-8', './crow-pt3.mjs'],
    ['/crow-advancement.mjs', 'text/javascript; charset=utf-8', './crow-advancement.mjs'],
    ['/crow-pet-catalog.mjs', 'text/javascript; charset=utf-8', '../../src/crowsTransport.ts'],
    ['/crow-sheet.mjs', 'text/javascript; charset=utf-8', './crow-sheet.mjs'],
    ['/crow-trait-ui.mjs', 'text/javascript; charset=utf-8', './crow-trait-ui.mjs'],
    ['/crow-traits.mjs', 'text/javascript; charset=utf-8', './crow-traits.mjs'],
    ['/crow-trait-catalog.json', 'application/json; charset=utf-8', './crow-trait-catalog.json'],
    ['/crow-play-reference.mjs', 'text/javascript; charset=utf-8', './crow-play-reference.mjs'],
    ['/crow-hirelings.mjs', 'text/javascript; charset=utf-8', './crow-hirelings.mjs'],
    ['/crow-opponents-humans.mjs', 'text/javascript; charset=utf-8', './crow-opponents-humans.mjs'],
    ['/crow-play-reference-ui.mjs', 'text/javascript; charset=utf-8', './crow-play-reference-ui.mjs'],
    ['/crow-test-modifiers.mjs', 'text/javascript; charset=utf-8', './crow-test-modifiers.mjs'],
    ['/crow-vitals.mjs', 'text/javascript; charset=utf-8', './crow-vitals.mjs'],
    ['/item-position.mjs', 'text/javascript; charset=utf-8', './item-position.mjs'],
    ['/crow-packing.mjs', 'text/javascript; charset=utf-8', './crow-packing.mjs'],
    ['/crow-sheet-edit.mjs', 'text/javascript; charset=utf-8', './crow-sheet-edit.mjs'],
    ['/crow-mobile-edit.mjs', 'text/javascript; charset=utf-8', './crow-mobile-edit.mjs'],
    ['/crow-walking.mjs', 'text/javascript; charset=utf-8', './crow-walking.mjs'],
    ['/crow-wearables.mjs', 'text/javascript; charset=utf-8', './crow-wearables.mjs'],
    ['/inventory-ui.mjs', 'text/javascript; charset=utf-8', './inventory-ui.mjs'],
    ['/ui.mjs', 'text/javascript; charset=utf-8', './ui.mjs'],
    ['/room-view.mjs', 'text/javascript; charset=utf-8', './room-view.mjs'],
    ['/map-png.mjs', 'text/javascript; charset=utf-8', '../../src/rendering/mapPng.ts'],
    ['/terrain-names.mjs', 'text/javascript; charset=utf-8', '../../src/rendering/terrainNames.ts'],
    ['/poi/v2/manifest.json', 'application/json; charset=utf-8', '../../public/poi/v2/manifest.json'],
    ['/vtt-player-archive.mjs', 'text/javascript; charset=utf-8', '../../src/vttPlayerArchive.ts'],
    ['/vtt-map-cache.mjs', 'text/javascript; charset=utf-8', '../../src/vttMapCache.ts'],
    ['/vtt-effect-resize.mjs', 'text/javascript; charset=utf-8', '../../src/vttEffectResize.ts'],
    ['/vtt-calendar.mjs', 'text/javascript; charset=utf-8', '../../src/vttCalendar.ts'],
    ['/vtt-hero-access.mjs', 'text/javascript; charset=utf-8', '../../src/vttHeroAccess.ts'],
    ['/vtt-weather.mjs', 'text/javascript; charset=utf-8', '../../src/vttWeather.ts'],
    ['/style.css', 'text/css; charset=utf-8', './style.css'],
    ['/vtt-app.css', 'text/css; charset=utf-8', '../../src/styles.css'],
    ['/vtt-dice-tray.css', 'text/css; charset=utf-8', '../../src/vtt-dice-tray.css'],
    ['/workspace-panel.css', 'text/css; charset=utf-8', '../../src/workspace-panel.css'],
    ['/base-hex-artwork.mjs', 'text/javascript; charset=utf-8', '../../src/rendering/baseHexArtwork.ts'],
    ['/vtt-map-artwork.mjs', 'text/javascript; charset=utf-8', '../../src/rendering/vttMapArtwork.ts'],
    ['/terrain-blend.mjs', 'text/javascript; charset=utf-8', '../../src/rendering/terrainBlend.ts'],
    ['/engraving-catalog.json', 'application/json; charset=utf-8', '../../src/rendering/engravingCatalog.json']
  ].map(async ([path, type, file]) => {
    const source = await readFile(new URL(file, import.meta.url), 'utf8');
    return [path, {type, body: file.endsWith('.ts') ? stripTypeScriptTypes(source) : source}];
  })));
  // The preview origin only serves built-in art. It never serves editor saves or arbitrary files.
  const catalog = JSON.parse(assets.get('/engraving-catalog.json').body);
  const engravingPaths = new Set(Object.keys(catalog).map(id => '/terrain/engravings/' + id + '.png'));
  const poiPaths = new Set(['/poi/v2/unknown.svg']);
  for (const layer of ['land', 'water']) {
    const prefix = `/poi/v2/${layer}/`;
    for (const file of await readdir(new URL('../../public' + prefix, import.meta.url), {withFileTypes: true})) {
      if (file.isFile() && file.name.endsWith('.svg')) poiPaths.add(prefix + file.name);
    }
  }
  assets.set('/waterfall-color.svg', {type: 'image/svg+xml',
    body: await readFile(new URL('../../public/waterfall-color.svg', import.meta.url))});
  const page = await readFile(new URL('./index.html', import.meta.url));
  const rooms = new Map();
  const snapshot = await storage?.load();
  if (snapshot) {
    const savedRooms = snapshot.version === 2 ? snapshot.rooms : [snapshot];
    if (!Array.isArray(savedRooms) || (maxRooms !== undefined && savedRooms.length > maxRooms)) {
      throw new Error('Invalid VTT room registry');
    }
    for (const saved of savedRooms) {
      const restored = await withNotesRoomId(restoreRoom(saved, poiPaths), digestMap);
      if (rooms.has(restored.masterKey)) throw new Error('Duplicate VTT room authority');
      rooms.set(restored.masterKey, restored);
    }
  }

  // Check revisions and publish changes in the same order as durable writes.
  let lastMutation = Promise.resolve();
  let stopping;
  function mutate(change) {
    if (stopping) return;
    const completion = lastMutation.then(change);
    lastMutation = completion.catch(() => {});
    return completion;
  }
  async function saveRooms(saved) {
    await storage?.saveMany([...saved.values()]);
    rooms.clear();
    for (const [masterKey, room] of saved) rooms.set(masterKey, room);
  }
  const saveRoom = next => saveRooms(new Map(rooms).set(next.masterKey, next));

  const send = (res, status, type, body) => {
    res.writeHead(status, {'content-type': type, 'cache-control': 'no-store'});
    res.end(body);
  };
  const json = (res, status, body) => send(res, status, 'application/json; charset=utf-8', JSON.stringify(body));
  function denyRoom(req, res) {
    const playerPath = req.headers['x-preview-room'];
    const retiredKey = typeof playerPath === 'string' && /^\/play\/[\w-]{22}$/.test(playerPath)
      ? digestMap(playerPath) : null;
    const revoked = retiredKey !== null && [...rooms.values()].some(room => room.retiredPlayerKeys.includes(retiredKey));
    return json(res, 404, {error: 'Room unavailable', ...(revoked ? {revoked: true} : {})});
  }
  async function handle(req, res, playerOnly) {
    const url = new URL(req.url, 'http://localhost');
    const {pathname: path} = url;
    if (playerOnly && (path === '/open' || path === '/master' || path === '/activate')) return json(res, 404, {error: 'Room unavailable'});
    if (!playerOnly && (path === '/activate' || path === '/state') && req.headers.origin &&
        req.headers.origin === editorOrigin?.()) {
      res.setHeader('access-control-allow-origin', req.headers.origin);
      res.setHeader('vary', 'Origin');
      if (req.method === 'OPTIONS') {
        res.setHeader('access-control-allow-headers', 'authorization, content-type');
        res.setHeader('access-control-allow-methods', 'GET, POST');
        return send(res, 204, 'text/plain', '');
      }
    }
    if (path === '/activate') {
      const key = masterKeyFrom(req.headers);
      if (req.method !== 'POST' || !key) return json(res, 404, {error: 'Room unavailable'});
      return mutate(async () => {
        const room = rooms.get(key);
        if (!room || (room.activationExpiresAt !== undefined && room.activationExpiresAt <= Date.now())) {
          return json(res, 404, {error: 'Room unavailable'});
        }
        try {
          if (!activeRoom(room)) await saveRoom({...room, activationExpiresAt: undefined});
          return send(res, 204, 'text/plain', '');
        } catch {
          return json(res, 503, {error: 'Room could not be saved'});
        }
      });
    }
    if (path === '/open') {
      if (!editorOrigin?.() || req.headers.origin !== editorOrigin()) return json(res, 404, {error: 'Unavailable'});
      res.setHeader('access-control-allow-origin', req.headers.origin);
      res.setHeader('vary', 'Origin');
      if (req.method === 'OPTIONS') {
        res.setHeader('access-control-allow-headers', 'authorization, content-type');
        res.setHeader('access-control-allow-methods', 'GET, HEAD, POST, DELETE');
        return send(res, 204, 'text/plain', '');
      }
      if (req.method === 'GET') {
        const authority = roomAccess(rooms, req.headers, false);
        return authority?.role === 'master' ? json(res, 200, url.searchParams.get('backup') === '1'
          ? await confirmedMasterBackup(authority.room, digestMap) : url.searchParams.get('document') === '1'
            ? currentMasterDocument(authority.room) : confirmedRoomSnapshot(authority.room))
          : json(res, 404, {error: 'Room unavailable'});
      }
      if (req.method === 'HEAD') {
        const room = rooms.get(masterKeyFrom(req.headers));
        const status = activeRoom(room) ? 204 : room?.activationExpiresAt > Date.now() ? 202 : 404;
        return send(res, status, 'text/plain', '');
      }
      if (req.method === 'DELETE') {
        const key = masterKeyFrom(req.headers);
        if (!key) return json(res, 404, {error: 'Room unavailable'});
        return mutate(async () => {
          const room = rooms.get(key);
          try {
            if (room && !activeRoom(room)) {
              const remaining = new Map(rooms);
              remaining.delete(key);
              await saveRooms(remaining);
            }
            return send(res, 204, 'text/plain', '');
          } catch {
            return json(res, 503, {error: 'Room could not be saved'});
          }
        });
      }
      if (req.method !== 'POST') return json(res, 404, {error: 'Unavailable'});
      const recovering = url.searchParams.get('recover') === '1';
      const sourceKey = recovering ? masterKeyFrom(req.headers) : undefined;
      let input, candidate;
      try {
        const portableBackup=Boolean(sourceKey||url.searchParams.get('restore')==='1'&&
          roomAccess(rooms, req.headers, false)?.role==='master');
        input = await readJson(req, portableBackup ? maxBattleBackupDocumentBytes : 16 * 1024 * 1024);
        if (recovering) {
          if (!sourceKey || input.deferActivation !== true) return json(res, 400, {code:'invalid-backup'});
          candidate = await recoverMasterBackup(sourceKey, input, digestMap, poiPaths);
        } else if (Object.hasOwn(input, 'restoreBackup')) {
          return mutate(async () => {
            const authority = roomAccess(rooms, req.headers, false);
            if (authority?.role !== 'master') return json(res, 404, {error:'Room unavailable'});
            try {
              const applied = await applyMasterBackup(authority.room, input.restoreBackup, digestMap, poiPaths);
              if (!applied.room) return json(res, applied.status, {code:applied.code});
              await saveRoom(applied.room);
              return json(res, 200, currentMasterDocument(applied.room));
            } catch {
              return json(res, 503, {error:'Room could not be saved'});
            }
          });
        }

        const {save, resume, verifyOnly, editRevision, editId, editBase, resolveEdit} = input;
        if (!recovering && resolveEdit !== undefined) {
          if (!isEditRecovery(resolveEdit)) return json(res, 400, {error: 'Invalid edit recovery'});
        } else if (!recovering) {
          if (editRevision !== undefined && (!Number.isSafeInteger(editRevision) || resume !== true ||
              verifyOnly === true || !isEditId(editId) || !isRoomMapVersion(editBase))) {
            return json(res, 400, {error: 'Invalid map revision'});
          }
          if (verifyOnly === true && resume !== true) return json(res, 400, {error: 'A room is required'});
          candidate = candidateRoom(input, poiPaths);
          candidate.mapDigest = digestMap([candidate.state.mapMode, save.map]);
        }
      } catch (error) {
        if (recovering) return json(res, 400, {code:'invalid-backup'});
        const message = error.message === 'Select a 5–6 mile map and starting hex' ? error.message : 'Invalid map';
        return json(res, 400, {error: message});
      }
      return mutate(async () => {
        const {resume, verifyOnly, editRevision, editId, editBase, resolveEdit, deferActivation} = input;
        let room;
        let legacyMatch = false;
        if (recovering && activeRoom(rooms.get(sourceKey))) return json(res, 200, {roomExists:true});
        if (!recovering && (resume === true || resolveEdit !== undefined)) {
          const authority = roomAccess(rooms, req.headers, false);
          if (authority?.role !== 'master') return json(res, 404, {error: 'Room unavailable'});
          room = authority.room;
          if (resolveEdit !== undefined) {
            const resolved = resolveRoomEdit(room, resolveEdit);
            if (!resolved) return json(res, 409, {code: 'room-changed', error: 'Room changed'});
            try {
              if (resolved.room !== room) await saveRoom(resolved.room);
              return json(res, 200, {masterPath: '/master#' + room.masterKey,
                applied: resolved.applied, view: roomView(resolved.room, true, linkOrigin)});
            } catch {
              return json(res, 503, {error: 'Room could not be saved'});
            }
          }
          if (editRevision !== undefined) {
            if (editBase !== roomMapVersion(room)) return json(res, 409, {code: 'map-changed', error: 'Room map changed'});
            const edited = editedRoom(room, candidate, editRevision, editId);
            if (!edited) return json(res, 409, {code: 'room-changed', error: 'Map edit not applied'});
            try {
              await saveRoom(edited);
            } catch {
              return json(res, 503, {error: 'Room could not be saved'});
            }
            return json(res, 200, {masterPath: '/master#' + room.masterKey, view: roomView(edited, true, linkOrigin)});
          }
          // Earlier snapshots included the original orientation in their digest.
          legacyMatch = room.mapDigest !== candidate.mapDigest &&
            room.mapDigest === digestMap([candidate.state.mapMode, room.state.rotated, input.save.map]);
          if (room.mapDigest !== candidate.mapDigest && !legacyMatch) {
            return json(res, 409, {error: 'The room belongs to another map'});
          }
        }
        if (room && verifyOnly === true) {
          return json(res, 200, {masterPath: '/master#' + room.masterKey, snapshot: confirmedMasterView(room),
            artworkUpgradeNeeded: legacyMatch || candidate.crossingArtworkVersion > room.crossingArtworkVersion});
        }
        try {
          if (!room) {
            if (!canOpenRoom(candidate)) return json(res, 400, {error: 'Select an existing hex'});
            const now = Date.now();
            const remaining = new Map([...rooms].filter(([, value]) => activeRoom(value) || value.activationExpiresAt > now));
            if (maxRooms !== undefined && remaining.size >= maxRooms) return json(res, 503, {error: 'Room capacity reached'});
            room = await withNotesRoomId({...(recovering ? candidate : initialiseRoomWidgets(candidate)), masterKey: randomBytes(24).toString('base64url'), playerPath: newPlayerPath(), retiredPlayerKeys: [],
              activationExpiresAt: deferActivation === true ? now + roomLaunchLifetimeMs : undefined}, digestMap);
            await saveRooms(remaining.set(room.masterKey, room));
          } else {
            const updated = reopenedRoom(room, candidate, legacyMatch);
            if (updated !== room) {
              await saveRoom(updated);
              room = updated;
            }
          }
        } catch {
          return json(res, 503, {error: 'Room could not be saved'});
        }
        // A saved editor map can exist before the master window finishes connecting.
        return json(res, 200, {masterPath: '/master#' + room.masterKey,
          revision: room.state.revision, mapVersion:roomMapVersion(room), activationExpiresAt: room.activationExpiresAt,
          ...(recovering && {snapshot:confirmedRoomSnapshot(room)})});
      });
    }
    if (req.method === 'GET') {
      if (path === '/master' || [...rooms.values()].some(room => activeRoom(room) && path === room.playerPath)) {
        return send(res, 200, 'text/html; charset=utf-8', page);
      }
      if (path.startsWith('/play/')) return send(res, 404, 'text/html; charset=utf-8', page);
      const asset = assets.get(path);
      if (asset) return send(res, 200, asset.type, asset.body);
      const heroPortrait = /^\/tokens\/heroes\/hero-(?:0[1-9]|[1-3][0-9]|40)\.webp$/.test(path);
      const opponentPortrait=path.match(/^\/crows\/opponents\/([a-z0-9-]+)\.webp$/)?.[1];
      const validOpponent=opponentPortrait&&getCrowOpponent(opponentPortrait);
      const itemArt=path.match(/^\/crows\/items\/([a-z0-9-]+)\.webp$/)?.[1];
      const validItemArt=isCrowRasterArtId(itemArt);
      if (engravingPaths.has(path) || poiPaths.has(path) || heroPortrait || validOpponent || validItemArt) {
        try {
          const body = await readFile(new URL('../../public' + path, import.meta.url));
          return send(res, 200, (heroPortrait || validOpponent || validItemArt) ? 'image/webp' : poiPaths.has(path) ? 'image/svg+xml' : 'image/png', body);
        } catch {
          return json(res, 404, {error: 'Artwork unavailable'});
        }
      }
    }
    const access = roomAccess(rooms, req.headers, playerOnly);
    if (path !== '/state') return json(res, 404, {error: 'Room unavailable'});
    if (!access) return denyRoom(req, res);
    const {room, role} = access;
    const mode=url.searchParams.get('view');
    const checkingHeroes=role==='player' && mode==='heroes';
    const checkingBattle=mode==='battle-scene';
    const uploadingBattle=mode==='battle-scene-upload';
    if (mode==='battle-scene-asset') {
      const asset=req.method==='GET' && battleSceneAsset(room,role==='master',url.searchParams.get('asset'));
      if (!asset) return json(res,404,{error:'Room asset unavailable'});
      res.writeHead(200,{'content-type':asset.mime,'content-length':asset.bytes.length,'cache-control':'private, no-store','x-content-type-options':'nosniff'});
      return res.end(asset.bytes);
    }
    if (uploadingBattle && (role!=='master' || req.method!=='POST')) return denyRoom(req,res);
    const heroAccessToken=role==='player'&&typeof req.headers['x-vtt-hero-access']==='string' ? req.headers['x-vtt-hero-access'] : undefined;
    if (req.method === 'GET') {
      if (checkingHeroes) return json(res, 200, await roomHeroView(room, heroAccessToken, digestMap));
      const replay = role === 'player' && !checkingBattle && guestTravelReplay(room, req.headers['x-vtt-travel-after']);
      if (replay) {
        const {routeId, frames} = replay;
        const latest = () => {
          const active = roomAccess(rooms, req.headers, playerOnly)?.room;
          const travel = active && activeTravel(active);
          return travel && (travel.revision === routeId || travel.previousRevisions?.some(entry => entry.revision === routeId))
            ? {room:active, revision:active.state.revision} : null;
        };
        const project = (frame, final, {room:active}) => {
          const travel = activeTravel(active);
          const current = travel.revision === routeId;
          const revision = current ? active.state.revision
            : travel.previousRevisions.find(entry => entry.revision === routeId).throughRevision;
          const projected = final && current ? active : travelFrameView(frame, current, active, revision);
          return projected && roomView(projected, false, linkOrigin);
        };
        const response = travelResponse(frames, project, latest);
        res.writeHead(response.status, Object.fromEntries(response.headers));
        const body = Readable.fromWeb(response.body);
        res.once('close', () => body.destroy());
        body.on('error', () => res.destroy());
        return body.pipe(res);
      }
      const player=role==='player' ? await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap) : undefined;
      return json(res,200,roomView(room,role==='master'&&mode!=='player',linkOrigin,player?.id));
    }
    if (req.method !== 'POST') return json(res, 405, {error: 'Method unavailable'});
    let action;
    try {
      action = await readJson(req, uploadingBattle ? maxBattleUploadBytes : maxRoomActionBytes);
      if (!action || typeof action !== 'object') return json(res, 400, {error: 'Invalid action'});
    } catch {
      return json(res, 400, {error: 'Invalid action'});
    }
    if (uploadingBattle ? action.kind!=='battle-create'
      : isBattleSceneWrite(action.kind) ? !checkingBattle || action.kind==='battle-create' || (role!=='master' && !isGuestBattleSceneWrite(action.kind))
      : checkingBattle) return json(res,404,{error:'Room unavailable'});
    return mutate(async () => {
      // The link may have been revoked while this request was waiting to write.
      const current = roomAccess(rooms, req.headers, playerOnly);
      if (!current || current.room.masterKey !== room.masterKey) return denyRoom(req, res);
      let rejectedCode;
      const next = await nextRoom(current.room, action, current.role === 'master', {newPlayerPath,digestMap,heroAccessToken:checkingHeroes||checkingBattle ? heroAccessToken : undefined,rejected:code=>{rejectedCode=code;}});
      if (!next) return json(res, 409, {error: 'Action not applied',...(rejectedCode&&{code:rejectedCode})});
      try {
        await saveRoom(next);
      } catch {
        return json(res, 503, {error: 'Room could not be saved'});
      }
      const view = checkingHeroes ? await roomHeroView(next, heroAccessToken, digestMap)
        : roomView(next,current.role==='master',linkOrigin,
          current.role==='player'?(await findHeroPlayer(next.heroAccess,heroAccessToken,digestMap))?.id:undefined);
      return json(res, 200, {ok:true, view});
    });
  }
  const server = createServer((req, res) => handle(req, res, false));
  const playerServer = playerPort === undefined ? null : createServer((req, res) => handle(req, res, true));
  const listen = (listener, port) => new Promise((resolve, reject) =>
    listener.listen(port, '127.0.0.1', pipeError(resolve, reject, listener)));
  await listen(server, port);
  const base = 'http://127.0.0.1:' + server.address().port;
  let playerBase;
  if (playerServer) {
    try {
      await listen(playerServer, playerPort);
      playerBase = 'http://127.0.0.1:' + playerServer.address().port;
      linkOrigin ??= playerBase;
    } catch (error) {
      await close();
      throw error;
    }
  }
  function close() {
    if (!stopping) {
      const listeners = [server, playerServer].filter(listener => listener?.listening);
      const closed = listeners.map(listener => new Promise(resolve => listener.close(resolve)));
      // Polling sockets must release the port before a restart. Finish accepted
      // mutations before another service instance opens the snapshot.
      stopping = Promise.all([...closed, lastMutation]);
      for (const listener of listeners) listener.closeAllConnections();
    }
    return stopping;
  }
  return {server, base, playerBase, close};
}

function digestMap(identity) {
  return createHash('sha256').update(JSON.stringify(identity)).digest('hex');
}

async function readJson(req, maxBytes) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req.iterator({destroyOnReturn: false})) {
    bytes += chunk.length;
    if (bytes > maxBytes) {
      req.resume();
      throw new Error('Request too large');
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function pipeError(resolve, reject, server) {
  server.once('error', reject);
  return () => {
    server.off('error', reject);
    resolve();
  };
}
