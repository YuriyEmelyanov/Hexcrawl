export const maxSnapshotBytes = 1024 * 1024;
const compressionThreshold = 64 * 1024;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', {fatal: true});

function toBase64(bytes) {
  let binary = '';
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(binary);
}

async function transform(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

// Keep the identity and retired-link index in ordinary JSON. Large observations
// and the author's original document each compress independently.
const packedFields = ['mapMemory', 'authorSave'];

async function pack(snapshot) {
  const row = {...snapshot};
  for (const field of packedFields) {
    if (row[field] === undefined) continue;
    const bytes = encoder.encode(JSON.stringify(row[field]));
    if (bytes.byteLength < compressionThreshold && encoder.encode(JSON.stringify(row)).byteLength <= maxSnapshotBytes) continue;
    const packed = toBase64(await transform(bytes, new CompressionStream('gzip')));
    if (packed.length >= bytes.byteLength) continue;
    row[field + 'Gzip'] = packed;
    delete row[field];
  }
  return JSON.stringify(row);
}

export async function encodeRoomSnapshot(snapshot) {
  const packed = await pack(snapshot);
  if (encoder.encode(packed).byteLength <= maxSnapshotBytes) return packed;
  // Oversize reference copies shouldn't prevent existing games from saving a
  // move or their map. The editor still has its original save; the API omits
  // this reference copy when the room cannot store it.
  if (snapshot.authorSave !== undefined) {
    const {authorSave, ...room} = snapshot;
    const existing = await pack(room);
    if (encoder.encode(existing).byteLength <= maxSnapshotBytes) return existing;
  }
  throw new Error('Room exceeds pilot capacity');
}

export async function decodeRoomSnapshot(contents) {
  const room = JSON.parse(contents);
  for (const field of packedFields) {
    const key = field + 'Gzip';
    if (room[key] === undefined) continue;
    if (typeof room[key] !== 'string' || room[field] !== undefined) {
      throw new Error('Invalid packed VTT room field: ' + field);
    }
    const zip = Uint8Array.from(atob(room[key]), letter => letter.charCodeAt(0));
    room[field] = JSON.parse(decoder.decode(await transform(zip, new DecompressionStream('gzip'))));
    delete room[key];
  }
  return room;
}
