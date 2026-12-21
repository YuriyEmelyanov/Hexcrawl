const databaseName = 'hexcrawl-vtt-rooms';
const headersName = 'roomHeaders';
const snapshotsName = 'roomSnapshots';

export function createLocalVttRoomStore() {
  let connection;
  let cached;

  async function database() {
    if (!connection) {
      connection = new Promise((resolve, reject) => {
        const request = indexedDB.open(databaseName, 1);
        let blocked = false;
        request.onblocked = () => {
          blocked = true;
          reject(new Error('Room storage upgrade blocked'));
        };
        request.onupgradeneeded = () => {
          const db = request.result;
          const headers = db.createObjectStore(headersName, {keyPath: 'masterKey'});
          headers.createIndex('byPlayerPath', 'playerPath', {unique: true});
          headers.createIndex('byRetiredKey', 'retiredPlayerKeys', {multiEntry: true});
          headers.createIndex('byExpiry', 'activationExpiresAt');
          db.createObjectStore(snapshotsName);
        };
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          if (blocked) {db.close(); return;}
          db.onclose = () => { connection = undefined; };
          db.onversionchange = () => { connection = undefined; db.close(); };
          resolve(db);
        };
      }).catch(error => {
        connection = undefined;
        throw error;
      });
    }
    return connection;
  }

  async function transact(mode, run) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([headersName, snapshotsName], mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error ?? new Error('Room storage was interrupted'));
      try {
        run(tx.objectStore(headersName), tx.objectStore(snapshotsName), value => { result = value; });
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  }

  function lookup(key, index, loadSnapshot) {
    return transact('readonly', (headers, snapshots, done) => {
      const row = (index ? headers.index(index) : headers).get(key);
      row.onsuccess = () => {
        const header = row.result;
        if (!header || !loadSnapshot) {
          done(header);
          return;
        }
        if (cached?.writeId === header.writeId) {
          done(cached);
          return;
        }
        done(header);
        const snapshot = snapshots.get(header.masterKey);
        snapshot.onsuccess = () => {
          // A missing snapshot is a storage fault. Surface it as such so the
          // editor cannot mistake storage failure for an absent room.
          if (!snapshot.result) return;
          cached = {...header, snapshot: snapshot.result};
          done(cached);
        };
      };
    }).then(result => {
      if (result === undefined) return null;
      if (loadSnapshot && !result.snapshot) throw new Error('Room snapshot unavailable');
      return result;
    });
  }

  function entry(snapshot) {
    const {masterKey, playerPath, retiredPlayerKeys, activationExpiresAt} = snapshot;
    return {masterKey, playerPath, retiredPlayerKeys, activationExpiresAt, writeId: crypto.randomUUID()};
  }

  async function create(snapshot) {
    const header = entry(snapshot);
    await transact('readwrite', (headers, snapshots) => {
      const expired = headers.index('byExpiry').openKeyCursor(IDBKeyRange.upperBound(Date.now()));
      expired.onsuccess = () => {
        const cursor = expired.result;
        if (!cursor) return;
        headers.delete(cursor.primaryKey);
        snapshots.delete(cursor.primaryKey);
        cursor.continue();
      };
      headers.add(header);
      snapshots.add(snapshot, header.masterKey);
    });
    cached = {...header, snapshot};
  }

  async function update(previous, snapshot) {
    const header = snapshot && entry(snapshot);
    const key = previous.masterKey;
    const written = await transact('readwrite', (headers, snapshots, done) => {
      const current = headers.get(key);
      current.onsuccess = () => {
        if (current.result?.writeId !== previous.writeId) return done(false);
        if (header) {
          headers.put(header);
          snapshots.put(snapshot, key);
        } else {
          headers.delete(key);
          snapshots.delete(key);
        }
        done(true);
      };
    });
    if (written) cached = header && {...header, snapshot};
    return written;
  }

  return {
    header: masterKey => lookup(masterKey, undefined, false),
    master: masterKey => lookup(masterKey, undefined, true),
    guest: playerPath => lookup(playerPath, 'byPlayerPath', true),
    revoked: retiredKey => lookup(retiredKey, 'byRetiredKey', false),
    create,
    update
  };
}
