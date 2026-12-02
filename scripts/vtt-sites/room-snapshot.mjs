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

// Only map memory changes its on-disk representation. The room identity and
// retired-link index are still in the ordinary JSON columns/fields.
export async function encodeRoomSnapshot(snapshot) {
  const plain = JSON.stringify(snapshot);
  const plainSize = encoder.encode(plain).byteLength;
  if (snapshot.mapMemory && plainSize >= compressionThreshold) {
    const {mapMemory, ...room} = snapshot;
    const memory = encoder.encode(JSON.stringify(mapMemory));
    if (memory.byteLength >= compressionThreshold || plainSize > maxSnapshotBytes) {
      const zip = await transform(memory, new CompressionStream('gzip'));
      const packed = JSON.stringify({...room, mapMemoryGzip: toBase64(zip)});
      const packedSize = encoder.encode(packed).byteLength;
      if (packedSize <= maxSnapshotBytes && packedSize < plainSize) return packed;
    }
  }
  if (plainSize > maxSnapshotBytes) throw new Error('Room exceeds pilot capacity');
  return plain;
}

export async function decodeRoomSnapshot(contents) {
  const snapshot = JSON.parse(contents);
  if (snapshot.mapMemoryGzip === undefined) return snapshot;
  const {mapMemoryGzip, ...room} = snapshot;
  if (typeof mapMemoryGzip !== 'string' || room.mapMemory !== undefined) {
    throw new Error('Invalid packed map memory');
  }
  const zip = Uint8Array.from(atob(mapMemoryGzip), letter => letter.charCodeAt(0));
  const memory = await transform(zip, new DecompressionStream('gzip'));
  return {...room, mapMemory: JSON.parse(decoder.decode(memory))};
}
