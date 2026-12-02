import assert from 'node:assert/strict';
import test from 'node:test';
import {decodeRoomSnapshot, encodeRoomSnapshot, maxSnapshotBytes} from '../scripts/vtt-sites/room-snapshot.mjs';

test('packing room memory preserves the exact snapshots and the retired-link index', async () => {
  const snapshot = {
    state: {position: {q: -12, r: 3}, revision: 87},
    playerPath: '/play/example',
    retiredPlayerKeys: ['old-link-digest'],
    visibilityOverrides: {'poi:ruins': 'hide'},
    authorSave: {map: {examples: Array.from({length: 1500}, () => 'Master records with the original map and editor data')}},
    mapMemory: {areas: Object.fromEntries(Array.from({length: 700}, (_, q) => [
      `${q},3`, {pois: [{q, r: 3, label: 'Маяк на северном берегу', visibilityKey: 'poi:lighthouse'}],
        routes: [{kind: 'river', points: [[q + 0.12345, -234.875], [q + 0.48358762, -216.99]], width: 3, visibilityKey: 'river:9'}],
        marks: []}
    ]))}
  };
  const legacy = JSON.stringify(snapshot);
  assert.deepEqual(await decodeRoomSnapshot(legacy), snapshot);
  const packed = await encodeRoomSnapshot(snapshot);
  const row = JSON.parse(packed);
  assert.equal(typeof row.mapMemoryGzip, 'string');
  assert.equal(row.mapMemory, undefined);
  assert.equal(typeof row.authorSaveGzip, 'string');
  assert.equal(row.authorSave, undefined);
  assert.deepEqual(row.retiredPlayerKeys, snapshot.retiredPlayerKeys);
  assert.ok(Buffer.byteLength(packed) < Buffer.byteLength(legacy));
  assert.deepEqual(await decodeRoomSnapshot(packed), snapshot);
});

test('small and already stored rooms stay readable and oversize rows are rejected', async () => {
  const legacy = {state: {revision: 4}, retiredPlayerKeys: []};
  const small = {...legacy, mapMemory: {areas: {}}};
  assert.deepEqual(await decodeRoomSnapshot(JSON.stringify(legacy)), legacy);
  assert.deepEqual(JSON.parse(await encodeRoomSnapshot(small)), small);
  const tooLarge = {...small, playerPath: 'x'.repeat(maxSnapshotBytes)};
  await assert.rejects(encodeRoomSnapshot(tooLarge), /Room exceeds pilot capacity/);
});
