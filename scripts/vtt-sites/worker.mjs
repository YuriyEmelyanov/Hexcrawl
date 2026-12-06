import {chatTransaction, sweepExpiredChat} from './chat-storage.mjs';
import {applyMasterBackup, authorForProposal, currentMasterDocument, candidateRoom, chatMovement, isRouteProposal, confirmedMasterBackup, confirmedMasterView, confirmedRoomSnapshot, editedRoom, guestTravelReplay, canOpenRoom, hydratePointDescriptions, needsPointDescriptions, isEditId, isEditRecovery, isRoomMapVersion, nextRoom, maxRoomActionBytes, reopenedRoom, resolveRoomEdit, restoreRoom, roomLaunchLifetimeMs, roomMapVersion, roomView, serialiseRoom, travelFrameView, withNotesRoomId}
  from '../vtt-preview/room-model.mjs';
import {poiPaths} from 'vtt-sites-artwork';
import {travelResponse} from '../vtt-preview/room-playback.mjs';
import {decodeRoomSnapshot} from './room-snapshot.mjs';
import {hydrateMasterStorage, masterPartStatements, packMasterStorage} from './master-storage.mjs';

const maxWriteAttempts = 3;
const maxMapBytes = 4 * 1024 * 1024;
const encoder = new TextEncoder();
const playerPathPattern = /^\/play\/[\w-]{22}$/;

const token = size => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(size))))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const newPlayerPath = () => '/play/' + token(16);

async function digestMap(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function readJson(request, limit) {
  const reader = request.body?.getReader();
  if (!reader) throw new TypeError('Missing body');
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new TypeError('Request too large');
      }
      text += decoder.decode(value, {stream: true});
    }
  } finally {
    reader.releaseLock();
  }
}

function json(status, data) {
  return Response.json(data, {status, headers: {'cache-control': 'no-store'}});
}

const masterKeyFrom = request => request.headers.get('authorization')?.match(/^Bearer ([\w-]{32})$/)?.[1];
const emptyReply = () => new Response(null, {status: 204, headers: {'cache-control': 'no-store'}});

async function storedRoom(row) {
  const snapshot = await decodeRoomSnapshot(row.snapshot);
  const room = await withNotesRoomId(restoreRoom(snapshot, poiPaths), digestMap);
  return snapshot.masterParts ? {...room, masterParts:snapshot.masterParts} : room;
}

async function access(request, db, masterOnly = false, masterFields = []) {
  const masterKey = masterKeyFrom(request);
  if (masterKey) {
    for (let attempt = 0; attempt < maxWriteAttempts; attempt++) {
      const master = await db.prepare('SELECT snapshot FROM vtt_rooms WHERE master_key = ?').bind(masterKey).first();
      if (!master) break;
      const room = await storedRoom(master);
      const descriptions = masterFields.includes('pointDescriptions') && needsPointDescriptions(room);
      const fields = descriptions ? [...new Set([...masterFields, 'authorSave'])] : masterFields;
      const hydrated = fields.some(field => room.masterParts?.[field])
        ? await hydrateMasterStorage(db, room, fields) : room;
      if (hydrated) return {room:descriptions ? hydratePointDescriptions(hydrated) : hydrated, master:true};
      // A replacement can remove the parts between the two reads. Re-read the
      // authoritative row instead of pairing parts from two document versions.
      if (attempt + 1 === maxWriteAttempts) throw new Error('Master document unavailable');
    }
  }
  const path = request.headers.get('x-preview-room');
  if (masterOnly || !playerPathPattern.test(path ?? '')) return null;
  const player = await db.prepare('SELECT snapshot FROM vtt_rooms WHERE player_path = ?').bind(path).first();
  return player ? {room:await storedRoom(player), master:false} : null;
}

async function roomUnavailable(request, db) {
  const path = request.headers.get('x-preview-room');
  if (!playerPathPattern.test(path ?? '')) return json(404, {error: 'Room unavailable'});
  const revoked = await db.prepare(
    "SELECT 1 FROM vtt_rooms, json_each(vtt_rooms.snapshot, '$.retiredPlayerKeys') WHERE json_each.value = ? LIMIT 1"
  ).bind(await digestMap(path)).first();
  return json(404, {error: 'Room unavailable', ...(revoked ? {revoked: true} : {})});
}

async function updateRoom(db, previous, next) {
  // A database revision prevents duplicate writes across Worker instances.
  const pack = await packMasterStorage(serialiseRoom(next), previous);
  const update = db.prepare(
    'UPDATE vtt_rooms SET player_path = ?, revision = ?, snapshot = ? WHERE master_key = ? AND revision = ?'
  ).bind(next.playerPath, next.state.revision, pack.snapshot, previous.masterKey, previous.state.revision);
  const statements = masterPartStatements(db, previous.masterKey, pack);
  const [result] = statements.length ? await db.batch([update, ...statements]) : [await update.run()];
  return result.meta.changes === 1;
}

async function openRoom(request, env, url) {
  const origin = request.headers.get('origin');
  const db = env.DB;
  if (request.method === 'GET' && (!origin || origin === url.origin)) {
    const backup = url.searchParams.get('backup') === '1';
    const document = url.searchParams.get('document') === '1';
    const fields = backup ? ['detachedMasterRecords'] : document ? ['authorSave', 'detachedMasterRecords'] : [];
    const current = await access(request, db, true, fields);
    return current ? json(200, backup ? await confirmedMasterBackup(current.room, digestMap)
      : document ? currentMasterDocument(current.room) : confirmedRoomSnapshot(current.room)) : json(404, {error: 'Room unavailable'});
  }
  if (request.method === 'HEAD' && (!origin || origin === url.origin)) {
    const key = masterKeyFrom(request);
    const room = key && await db.prepare(
      'SELECT 204 AS status FROM vtt_rooms WHERE master_key = ? ' +
      'UNION ALL SELECT 202 AS status FROM vtt_room_launches WHERE master_key = ? AND expires_at > ? LIMIT 1'
    ).bind(key, key, Date.now()).first();
    return new Response(null, {status: room?.status ?? 404, headers: {'cache-control':'no-store'}});
  }
  if (origin !== url.origin) return json(404, {error: 'Unavailable'});
  if (request.method === 'DELETE') {
    const masterKey = masterKeyFrom(request);
    if (!masterKey) return json(404, {error: 'Room unavailable'});
    await db.prepare('DELETE FROM vtt_room_launches WHERE master_key = ?').bind(masterKey).run();
    return emptyReply();
  }
  if (request.method !== 'POST') return json(404, {error: 'Unavailable'});
  let input, candidate;
  try {
    input = await readJson(request, maxMapBytes);
    if (Object.hasOwn(input, 'restoreBackup')) {
      const current = await access(request, db, true, ['authorSave', 'detachedMasterRecords']);
      if (!current) return json(404, {error:'Room unavailable'});
      const applied = await applyMasterBackup(current.room, input.restoreBackup, digestMap, poiPaths);
      if (!applied.room) return json(applied.status, {code:applied.code});
      try {
        return await updateRoom(db, current.room, applied.room)
          ? json(200, currentMasterDocument(applied.room)) : json(409, {code:'room-changed'});
      } catch {
        return json(503, {error:'Room could not be saved'});
      }
    }

    if (input.resolveEdit !== undefined) {
      if (!isEditRecovery(input.resolveEdit)) return json(400, {error: 'Invalid edit recovery'});
    } else {
      if (input.editRevision !== undefined && (!Number.isSafeInteger(input.editRevision) ||
          input.resume !== true || input.verifyOnly === true || !isEditId(input.editId) ||
          !isRoomMapVersion(input.editBase))) return json(400, {error: 'Invalid map revision'});
      if (input.verifyOnly === true && input.resume !== true) return json(400, {error: 'A room is required'});
      candidate = candidateRoom(input, poiPaths);
      candidate.mapDigest = await digestMap([candidate.state.mapMode, input.save.map]);
    }
  } catch {
    return json(400, {error: 'Invalid map'});
  }

  if (input.resume === true || input.resolveEdit !== undefined) {
    for (let attempt = 0; attempt < maxWriteAttempts; attempt++) {
      const reopen = input.resolveEdit === undefined && input.editRevision === undefined && input.verifyOnly !== true;
      const current = await access(request, db, true, reopen ? ['authorSave', 'pointDescriptions'] : ['detachedMasterRecords', 'pointDescriptions']);
      if (!current) return json(404, {error: 'Room unavailable'});
      const {room} = current;
      if (input.resolveEdit !== undefined) {
        const resolved = resolveRoomEdit(room, input.resolveEdit);
        if (!resolved) return json(409, {code: 'room-changed', error: 'Room changed'});
        if (resolved.room !== room && !await updateRoom(db, room, resolved.room)) continue;
        return json(200, {masterPath: '/master#' + room.masterKey,
          applied: resolved.applied, view: roomView(resolved.room, true, url.origin)});
      }
      if (input.editRevision !== undefined) {
        if (input.editBase !== roomMapVersion(room)) return json(409, {code: 'map-changed', error: 'Room map changed'});
        const edited = editedRoom(room, candidate, input.editRevision, input.editId);
        if (edited && await updateRoom(db, room, edited)) {
          return json(200, {masterPath: '/master#' + room.masterKey, view: roomView(edited, true, url.origin)});
        }
        return json(409, {code: 'room-changed', error: 'Map edit not applied'});
      }
      const legacyMatch = room.mapDigest !== candidate.mapDigest &&
        room.mapDigest === await digestMap([candidate.state.mapMode, room.state.rotated, input.save.map]);
      if (room.mapDigest !== candidate.mapDigest && !legacyMatch) {
        return json(409, {code: 'different-map', error: 'The room belongs to another map'});
      }
      if (input.verifyOnly === true) {
        return json(200, {masterPath: '/master#' + room.masterKey, snapshot: confirmedMasterView(room),
          artworkUpgradeNeeded: legacyMatch || candidate.crossingArtworkVersion > room.crossingArtworkVersion});
      }
      // An intervening proposal may have changed the revision. Rebuild the
      // artwork update from the latest room so the pending move survives.
      const updated = reopenedRoom(room, candidate, legacyMatch);
      if (updated === room || await updateRoom(db, room, updated)) {
        return json(200, {masterPath: '/master#' + room.masterKey, revision: updated.state.revision, mapVersion:roomMapVersion(updated)});
      }
    }
    return json(409, {code: 'room-changed', error: 'Room changed'});
  }

  if (!canOpenRoom(candidate)) return json(400, {error: 'Select an existing hex'});
  const room = await withNotesRoomId({...candidate, masterKey: token(24), playerPath: newPlayerPath(), retiredPlayerKeys: []}, digestMap);
  const now = Date.now();
  const pack = await packMasterStorage(serialiseRoom(room));
  const deferred = input.deferActivation === true;
  const insert = deferred
    ? db.prepare('INSERT INTO vtt_room_launches (master_key, player_path, snapshot, expires_at) VALUES (?, ?, ?, ?)')
      .bind(room.masterKey, room.playerPath, pack.snapshot, now + roomLaunchLifetimeMs)
    : db.prepare('INSERT INTO vtt_rooms (master_key, player_path, revision, snapshot) VALUES (?, ?, 0, ?)')
      .bind(room.masterKey, room.playerPath, pack.snapshot);
  const [, result] = await db.batch([
    db.prepare('DELETE FROM vtt_room_launches WHERE expires_at <= ?').bind(now),
    insert,
    ...masterPartStatements(db, room.masterKey, pack, deferred)
  ]);
  if (result.meta.changes !== 1) return json(503, {error: 'Room storage unavailable'});
  return json(200, {masterPath: '/master#' + room.masterKey, mapVersion:roomMapVersion(room),
    ...(input.deferActivation === true ? {activationExpiresAt: now + roomLaunchLifetimeMs} : {})});
}

async function activateRoom(request, db, origin) {
  const key = masterKeyFrom(request);
  if (request.method !== 'POST' || request.headers.get('origin') !== origin || !key) {
    return json(404, {error: 'Room unavailable'});
  }
  const checkActive = db.prepare('SELECT 1 FROM vtt_rooms WHERE master_key = ?').bind(key);
  if (await checkActive.first()) return emptyReply();
  // Promotion and cancellation compete for the same temporary entry.
  const [promotion] = await db.batch([
    db.prepare('INSERT INTO vtt_rooms (master_key, player_path, revision, snapshot) ' +
      'SELECT master_key, player_path, 0, snapshot FROM vtt_room_launches WHERE master_key = ? AND expires_at > ?')
      .bind(key, Date.now()),
    db.prepare('DELETE FROM vtt_room_launches WHERE master_key = ?').bind(key)
  ]);
  return promotion.meta.changes === 1 || await checkActive.first() ? emptyReply()
    : json(404, {error: 'Room unavailable'});
}

async function guestView(db, room, origin) {
  const view = roomView(room, false, origin);
  if (!needsPointDescriptions(room, view)) return view;
  const hydrated = room.authorSave ? room : await hydrateMasterStorage(db, room, ['authorSave']);
  return hydrated && roomView(hydratePointDescriptions(hydrated), false, origin);
}

async function roomChat(request, db, url) {
  const current = await access(request, db);
  if (!current) return roomUnavailable(request, db);
  const {room, master} = current;
  const role = master ? 'master' : 'player';
  const client = request.headers.get('x-vtt-chat-client');
  const key = room.notesRoomId;
  const tab = request.headers.get('x-vtt-chat-tab');
  const guestPath = master ? undefined : room.playerPath;
  const authority = master ? 'master' : await digestMap(guestPath);
  if (request.method === 'GET') {
    const result = await chatTransaction(db, key, (relay, proposalAuthor) => {
      if (tab && !relay.presence(key, tab, authority)) return null;
      const feed = relay.view(key, url.searchParams.get('after'), role);
      const profile = relay.profile(key, role, client);
      return {value:{...feed, profile, attributedProposal:proposalAuthor}, proposalAuthor};
    }, guestPath);
    const latest = await access(request, db);
    if (!latest) return roomUnavailable(request, db);
    if (!result) return json(409, {error:'Chat connection unavailable'});
    const {attributedProposal, ...feed} = result;
    return json(200, {...feed, proposalAuthor:authorForProposal(latest.room, attributedProposal)});
  }
  if (request.method !== 'POST') return json(405, {error:'Method unavailable'});
  if (request.headers.get('origin') !== url.origin) return json(403, {error:'Origin unavailable'});
  let input;
  try { input = await readJson(request, 8192); } catch { return json(400, {error:'Invalid chat event'}); }
  if (!(await access(request, db))) return roomUnavailable(request, db);
  const result = await chatTransaction(db, key, (relay, proposalAuthor) => {
    if (input?.kind === 'presence' || input?.kind === 'leave') {
      return relay.presence(key, tab, authority, input.kind === 'leave') ? {value:{ok:true}} : null;
    }
    if (tab && !relay.presence(key, tab, authority)) return null;
    const profile = relay.profile(key, role, client, input?.kind === 'profile' ? input : undefined);
    if (!profile) return null;
    const value = input?.kind === 'profile' ? {profile} : {event:relay.accept(key, role, input, profile)};
    return 'event' in value && !value.event ? null : {value, proposalAuthor};
  }, guestPath);
  return result ? json(200, result) : json(400, {error:'Invalid chat event'});
}

async function roomState(request, db, origin) {
  if (request.method === 'GET') {
    const playerView = new URL(request.url).searchParams.get('view') === 'player';
    for (let attempt = 0; attempt < maxWriteAttempts; attempt++) {
      const current = await access(request, db, false, playerView ? [] : ['detachedMasterRecords', 'pointDescriptions']);
      if (!current) return roomUnavailable(request, db);
      const after = request.headers.get('x-vtt-travel-after');
      const replay = !current.master && guestTravelReplay(current.room, after);
      if (replay) {
        const {routeId, frames} = replay;
        const latest = async () => {
          const row = await db.prepare("SELECT revision, json_extract(snapshot, '$.visibilityMode') AS mode, " +
            "json_extract(snapshot, '$.visibilityOverrides') AS visibilityOverrides, " +
            "json_extract(snapshot, '$.fieldPermissions') AS fieldPermissions, " +
            "json_extract(snapshot, '$.state.confirmedTravel.revision') AS routeId, " +
            "json_extract(snapshot, '$.state.confirmedTravel.throughRevision') AS throughRevision, " +
            "(SELECT json_extract(value, '$.throughRevision') " +
            "FROM json_each(snapshot, '$.state.confirmedTravel.previousRevisions') " +
            "WHERE json_extract(value, '$.revision') = ?) AS replayThroughRevision " +
            'FROM vtt_rooms WHERE player_path = ?').bind(routeId, current.room.playerPath).first();
          return row && (row.routeId === routeId || row.replayThroughRevision !== null) &&
            (row.throughRevision ?? row.routeId) === row.revision ? row : null;
        };
        const project = async (frame, final, current) => {
          const isCurrentRoute = current.routeId === routeId;
          if (final && isCurrentRoute) {
            // Include any proposal received during replay in the settled view.
            const settled = (await access(request, db, false))?.room;
            return settled?.state.revision === current.revision ? guestView(db, settled, origin) : null;
          }
          const permissions = {
            visibilityMode:current.mode,
            visibilityOverrides:JSON.parse(current.visibilityOverrides ?? 'null'),
            fieldPermissions:JSON.parse(current.fieldPermissions ?? 'null')
          };
          const revision = isCurrentRoute ? current.revision : current.replayThroughRevision;
          return guestView(db, travelFrameView(frame, isCurrentRoute, permissions, revision), origin);
        };
        return travelResponse(frames, project, latest);
      }
      const view = current.master && !playerView ? roomView(current.room, true, origin)
        : await guestView(db, current.room, origin);
      if (view) return json(200, view);
    }
    return json(503, {error:'Room state unavailable'});
  }
  if (request.method !== 'POST') return json(405, {error: 'Method unavailable'});
  let action;
  try {
    action = await readJson(request, maxRoomActionBytes);
    if (!action || typeof action !== 'object') return json(400, {error: 'Invalid action'});
  } catch {
    return json(400, {error: 'Invalid action'});
  }
  for (let attempt = 0; attempt < maxWriteAttempts; attempt++) {
    const current = await access(request, db, false, ['detachedMasterRecords', 'pointDescriptions']);
    if (!current) return roomUnavailable(request, db);
    const {room, master} = current;
    const next = await nextRoom(room, action, master, {newPlayerPath, digestMap});
    if (!next) return json(409, {error: 'Action not applied'});
    const view = master ? roomView(next, true, origin) : await guestView(db, next, origin);
    if (view && await updateRoom(db, room, next)) {
      try {
        const key = room.notesRoomId;
        if (room.playerPath && room.playerPath !== next.playerPath) {
          const authority = await digestMap(room.playerPath);
          await chatTransaction(db, key, relay => {
            relay.revokePresence(key, authority);
            return {value:true};
          });
        }
        if (action.kind === 'confirm') {
          const withMap = room.masterParts?.authorSave ? await hydrateMasterStorage(db, next, ['authorSave']) : room;
          const movement = chatMovement({...room, authorSave:withMap?.authorSave}, next);
          await chatTransaction(db, key, relay => ({value:relay.movement(key, movement.master, movement.guest)}));
        } else if (isRouteProposal(action.kind)) {
          await chatTransaction(db, key, (relay, previous) => {
            const revision = next.state.proposalRevision;
            if (previous?.revision > revision) return {value:true};
            const profile = relay.profile(key, master ? 'master' : 'player', request.headers.get('x-vtt-chat-client'));
            return {value:true, proposalAuthor:{revision, profile}};
          });
        }
      } catch {
        // Chat delivery does not invalidate a committed room action.
      }
      return json(200, {ok: true, view});
    }
  }
  return json(409, {error: 'Room changed'});
}

async function roomPage(env, url) {
  if (!env.ASSETS) return json(503, {error: 'Room assets unavailable'});
  const room = await env.ASSETS.fetch(new URL('/vtt-room.page', url));
  if (!room.ok) return json(503, {error: 'Room assets unavailable'});
  const headers = new Headers(room.headers);
  headers.set('cache-control', 'no-store');
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('referrer-policy', 'no-referrer');
  const active = url.pathname === '/master' || playerPathPattern.test(url.pathname) &&
    await env.DB.prepare('SELECT 1 FROM vtt_rooms WHERE player_path = ?').bind(url.pathname).first();
  return new Response(room.body, {headers, status: active ? 200 : 404});
}

export default {
  async scheduled(_controller, env) {
    await sweepExpiredChat(env.DB);
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/chat') return await roomChat(request, env.DB, url);
      if (url.pathname === '/open') return await openRoom(request, env, url);
      if (url.pathname === '/activate') return await activateRoom(request, env.DB, url.origin);
      if (url.pathname === '/state') return await roomState(request, env.DB, url.origin);
      if (request.method === 'GET' && (url.pathname === '/master' || url.pathname.startsWith('/play/'))) {
        return await roomPage(env, url);
      }
      return env.ASSETS ? await env.ASSETS.fetch(request) : json(404, {error: 'Unavailable'});
    } catch {
      return json(503, {error: 'Room storage unavailable'});
    }
  }
};
