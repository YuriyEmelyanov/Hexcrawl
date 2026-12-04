import {encodeRoomSnapshot, SnapshotCapacityError} from './room-snapshot.mjs';
import {compactPointDescriptions} from '../vtt-preview/room-model.mjs';

const masterFields = ['authorSave', 'detachedMasterRecords'];
// Base64 keeps each part below the row limit and bounds the statements needed
// to save a document at the Worker request limit.
const chunkSize = 512 * 1024;
const encoder = new TextEncoder();

function encodeParts(value) {
  const bytes = encoder.encode(JSON.stringify(value));
  const parts = [];
  for (let start = 0; start < bytes.length; start += chunkSize) {
    let text = '';
    const part = bytes.subarray(start, start + chunkSize);
    for (let offset = 0; offset < part.length; offset += 0x8000) {
      text += String.fromCharCode(...part.subarray(offset, offset + 0x8000));
    }
    parts.push(btoa(text));
  }
  return parts;
}

export async function packMasterStorage(snapshot, previous) {
  const {masterParts: _old, ...room} = snapshot;
  if (room.pois && room.authorSave) room.pois = compactPointDescriptions(room.pois, room.authorSave);
  const prior = previous?.masterParts ?? {};
  const refs = {...prior};
  const parts = new Map();
  let receipt;
  for (const field of masterFields) {
    if (prior[field] && room[field] === previous[field]) delete room[field];
    else delete refs[field];
  }
  for (;;) {
    const changed = masterFields.filter(field => refs[field] !== prior[field]);
    if (changed.length) receipt ??= crypto.randomUUID();
    const storage = {...room,
      ...(Object.keys(refs).length && {masterParts:refs}),
      ...(changed.length && {masterWriteId:receipt})};
    try {
      return {snapshot:await encodeRoomSnapshot(storage), changed, parts, receipt};
    } catch (error) {
      if (!(error instanceof SnapshotCapacityError)) throw error;
      const [field] = masterFields.filter(name => room[name] !== undefined)
        .sort((a,b) => JSON.stringify(room[b]).length - JSON.stringify(room[a]).length);
      if (!field && room.travelMemory?.previous) {
        const {previous, ...currentTravel} = room.travelMemory;
        room.travelMemory = currentTravel;
        continue;
      }
      if (!field && room.travelMemory) {
        // Playback must never block the authoritative movement write.
        delete room.travelMemory;
        continue;
      }
      if (!field) throw error;
      const body = encodeParts(room[field]);
      receipt ??= crypto.randomUUID();
      refs[field] = {id:receipt, count:body.length};
      parts.set(field, body);
      delete room[field];
    }
  }
}

export function masterPartStatements(db, key, pack, deferred = false) {
  const table = deferred ? 'vtt_room_launches' : 'vtt_rooms';
  // Every part mutation is conditional on our own primary write. D1 batches
  // commit together, and a compare-and-swap loser must leave the winner's data intact.
  const guard = "EXISTS (SELECT 1 FROM " + table +
    " WHERE master_key = ? AND json_extract(snapshot, '$.masterWriteId') = ?)";
  return pack.changed.flatMap(field => [
    db.prepare('DELETE FROM vtt_master_document_parts WHERE master_key = ? AND field = ? AND ' + guard)
      .bind(key, field, key, pack.receipt),
    ...(pack.parts.get(field) ?? []).map((body, index) => db.prepare(
      'INSERT INTO vtt_master_document_parts (master_key, field, document_id, part_index, body)' +
      ' SELECT ?, ?, ?, ?, ? WHERE ' + guard
    ).bind(key, field, pack.receipt, index, body, key, pack.receipt))
  ]);
}

export async function hydrateMasterStorage(db, room, fields) {
  const restored = {...room};
  for (const field of fields) {
    const ref = room.masterParts?.[field];
    if (!ref) continue;
    const {results} = await db.prepare(
      'SELECT part_index, body FROM vtt_master_document_parts' +
      ' WHERE master_key = ? AND field = ? AND document_id = ? ORDER BY part_index'
    ).bind(room.masterKey, field, ref.id).all();
    if (results.length !== ref.count || results.some(({part_index}, i) => part_index !== i)) return null;
    const decoder = new TextDecoder('utf-8', {fatal:true});
    let text = '';
    for (const {body} of results) text += decoder.decode(Uint8Array.from(atob(body), ch => ch.charCodeAt(0)), {stream:true});
    restored[field] = JSON.parse(text + decoder.decode());
  }
  return restored;
}
