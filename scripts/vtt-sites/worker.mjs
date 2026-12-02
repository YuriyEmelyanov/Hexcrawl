import {applyMasterBackup, currentMasterDocument, candidateRoom, confirmedMasterBackup, confirmedMasterView, confirmedRoomSnapshot, editedRoom, hasStartingHex, isEditId, isEditRecovery, isRoomMapVersion, nextRoom, maxRoomActionBytes, reopenedRoom, resolveRoomEdit, restoreRoom, roomLaunchLifetimeMs, roomMapVersion, roomView, serialiseRoom, withNotesRoomId}
  from '../vtt-preview/room-model.mjs';
import {poiPaths} from 'vtt-sites-artwork';
import {decodeRoomSnapshot, encodeRoomSnapshot} from './room-snapshot.mjs';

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

async function access(request, db, masterOnly = false) {
  const masterKey = masterKeyFrom(request);
  if (masterKey) {
    const master = await db.prepare('SELECT snapshot FROM vtt_rooms WHERE master_key = ?').bind(masterKey).first();
    if (master) return {room: await withNotesRoomId(restoreRoom(await decodeRoomSnapshot(master.snapshot), poiPaths), digestMap), master: true};
  }
  const path = request.headers.get('x-preview-room');
  if (masterOnly || !playerPathPattern.test(path ?? '')) return null;
  const player = await db.prepare('SELECT snapshot FROM vtt_rooms WHERE player_path = ?').bind(path).first();
  return player ? {room: await withNotesRoomId(restoreRoom(await decodeRoomSnapshot(player.snapshot), poiPaths), digestMap), master: false} : null;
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
  const result = await db.prepare(
    'UPDATE vtt_rooms SET player_path = ?, revision = ?, snapshot = ? WHERE master_key = ? AND revision = ?'
  ).bind(next.playerPath, next.state.revision, await encodeRoomSnapshot(serialiseRoom(next)), previous.masterKey, previous.state.revision).run();
  return result.meta.changes === 1;
}

async function openRoom(request, env, url) {
  const origin = request.headers.get('origin');
  const db = env.DB;
  if (request.method === 'GET' && (!origin || origin === url.origin)) {
    const current = await access(request, db, true);
    return current ? json(200, url.searchParams.get('backup') === '1'
      ? await confirmedMasterBackup(current.room, digestMap) : url.searchParams.get('document') === '1'
        ? currentMasterDocument(current.room) : confirmedRoomSnapshot(current.room)) : json(404, {error: 'Room unavailable'});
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
      const current = await access(request, db, true);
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
      const current = await access(request, db, true);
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

  if (!hasStartingHex(candidate)) return json(400, {error: 'Select an existing hex'});
  const room = await withNotesRoomId({...candidate, masterKey: token(24), playerPath: newPlayerPath(), retiredPlayerKeys: []}, digestMap);
  const now = Date.now();
  const save = await encodeRoomSnapshot(serialiseRoom(room));
  const insert = input.deferActivation === true
    ? db.prepare('INSERT INTO vtt_room_launches (master_key, player_path, snapshot, expires_at) VALUES (?, ?, ?, ?)')
      .bind(room.masterKey, room.playerPath, save, now + roomLaunchLifetimeMs)
    : db.prepare('INSERT INTO vtt_rooms (master_key, player_path, revision, snapshot) VALUES (?, ?, 0, ?)')
      .bind(room.masterKey, room.playerPath, save);
  const [, result] = await db.batch([db.prepare('DELETE FROM vtt_room_launches WHERE expires_at <= ?').bind(now), insert]);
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

async function roomState(request, db, origin) {
  if (request.method === 'GET') {
    const current = await access(request, db);
    return current ? json(200, roomView(current.room, current.master && new URL(request.url).searchParams.get('view') !== 'player', origin)) : roomUnavailable(request, db);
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
    const current = await access(request, db);
    if (!current) return roomUnavailable(request, db);
    const {room, master} = current;
    const next = await nextRoom(room, action, master, {newPlayerPath, digestMap});
    if (!next) return json(409, {error: 'Action not applied'});
    if (await updateRoom(db, room, next)) {
      return json(200, {ok: true, view: roomView(next, master, origin)});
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
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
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
