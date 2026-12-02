import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import {decodeRoomSnapshot, maxSnapshotBytes} from '../scripts/vtt-sites/room-snapshot.mjs';
import {hydrateMasterStorage, masterPartStatements, packMasterStorage} from '../scripts/vtt-sites/master-storage.mjs';

const masterKey = 'm'.repeat(32);
const playerPath = '/play/' + 'p'.repeat(22);
const originalNote = 'Примечание 🗺️ ' + randomBytes(1_100_000).toString('base64');
const snapshot = {masterKey, playerPath, state:{revision:0}, authorSave:{map:{note:originalNote}}};

function database(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const migrations = new URL('../drizzle/',import.meta.url);
  for (const name of readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(new URL(name,migrations),'utf8'));
  }
  return {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      return {bind(...parameters) {
        return {first:() => statement.get(...parameters), all:() => ({results:statement.all(...parameters)}),
          run:() => ({meta:{changes:statement.run(...parameters).changes}})};
      }};
    },
    batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(s => s.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
  };
}

function get(db, query, ...params) {
  return db.prepare(query).bind(...params).first();
}

function activeRow(db) {
  return get(db, 'SELECT snapshot FROM vtt_rooms WHERE master_key = ?', masterKey);
}

const partsCount = db => get(db, 'SELECT count(*) AS n FROM vtt_master_document_parts WHERE master_key = ?', masterKey).n;

function writeRevision(db, pack, expected) {
  const update = db.prepare('UPDATE vtt_rooms SET snapshot = ?, revision = ? WHERE master_key = ? AND revision = ?')
    .bind(pack.snapshot, expected+1, masterKey, expected);
  return db.batch([update, ...masterPartStatements(db, masterKey, pack)])[0].meta.changes;
}

test('stores overflow master data atomically and keeps the winning document on a stale write', async t => {
  const db = database(t);
  const activated = await packMasterStorage(snapshot);
  assert.ok(Buffer.byteLength(activated.snapshot) <= maxSnapshotBytes);
  assert.ok(activated.parts.get('authorSave').length > 1);
  const start = db.prepare('INSERT INTO vtt_rooms VALUES (?, ?, 0, ?)').bind(masterKey, playerPath, activated.snapshot);
  db.batch([start, ...masterPartStatements(db, masterKey, activated)]);
  const initial = await decodeRoomSnapshot(activeRow(db).snapshot);
  assert.equal(initial.authorSave, undefined);
  const original = await hydrateMasterStorage(db, initial, ['authorSave']);
  assert.equal(original.authorSave.map.note, originalNote);

  const advance = await packMasterStorage({...original, state:{revision:1}}, original);
  assert.deepEqual(advance.changed, [], 'a turn reuses the existing document');
  assert.equal(writeRevision(db, advance, 0), 1);
  const winnerRecord = {kind:'gmNotesByHexKey', key:'0,1', value:originalNote};
  const winner = await packMasterStorage({...original, state:{revision:2}, authorSave:{map:{}}, detachedMasterRecords:[winnerRecord]}, original);
  const loser = await packMasterStorage({...original, state:{revision:2}, authorSave:{map:{note:'different '+originalNote}}}, original);
  assert.equal(writeRevision(db, winner, 1), 1);
  assert.equal(writeRevision(db, loser, 1), 0);
  assert.equal(await hydrateMasterStorage(db, initial, ['authorSave']), null, 'old parts are removed after replacement');
  const winningRow = await decodeRoomSnapshot(activeRow(db).snapshot);
  const winning = await hydrateMasterStorage(db, winningRow, ['authorSave', 'detachedMasterRecords']);
  assert.deepEqual(winning.detachedMasterRecords, [winnerRecord]);
  assert.deepEqual(winning.authorSave, {map:{}});
  assert.equal(partsCount(db), winningRow.masterParts.detachedMasterRecords.count);
});

test('activation keeps deferred parts and cancellation removes abandoned parts', async t => {
  const db = database(t);
  async function reserve() {
    const pack = await packMasterStorage(snapshot);
    const insert = db.prepare('INSERT INTO vtt_room_launches VALUES (?, ?, ?, ?)').bind(masterKey,playerPath,pack.snapshot,Date.now()+60000);
    db.batch([insert, ...masterPartStatements(db, masterKey, pack, true)]);
  }
  const cancel = () => db.prepare('DELETE FROM vtt_room_launches WHERE master_key = ?').bind(masterKey);
  await reserve();
  assert.ok(partsCount(db) > 0);
  cancel().run();
  assert.equal(partsCount(db), 0);
  await reserve();
  const promote = db.prepare('INSERT INTO vtt_rooms SELECT master_key, player_path, 0, snapshot FROM vtt_room_launches WHERE master_key = ?').bind(masterKey);
  db.batch([promote, cancel()]);
  const live = await decodeRoomSnapshot(activeRow(db).snapshot);
  assert.equal((await hydrateMasterStorage(db, live, ['authorSave'])).authorSave.map.note, originalNote);
});
