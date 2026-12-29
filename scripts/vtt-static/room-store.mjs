import {decodeBattleImage,encodeBattleImage} from '../vtt-preview/battle-image.mjs';
const databaseName = 'hexcrawl-vtt-rooms';
const headersName = 'roomHeaders';
const snapshotsName = 'roomSnapshots';
const assetsName = 'roomBattleAssets';
const storageWaitMs = 8000;
const storageTransactionMs = 30000;
const storageBusy = message => Object.assign(new Error(message), {code:'storage-busy'});

// Asset UUIDs are immutable on replacement. Persist only references in the
// room snapshot; keep image bytes in the same atomic IndexedDB transaction.
function battleScenes(snapshot) {
  return [snapshot?.battleScene,...Object.values(snapshot?.battleSceneArchive??{})].filter(Boolean);
}
function mapScenes(snapshot, map) {
  return {...snapshot,...(snapshot.battleScene&&{battleScene:map(snapshot.battleScene)}),
    ...(snapshot.battleSceneArchive&&{battleSceneArchive:Object.fromEntries(Object.entries(snapshot.battleSceneArchive).map(([id,scene])=>[id,map(scene)]))})};
}
function stripAssets(snapshot) {
  return mapScenes(snapshot,scene=>{
    const {data,...mapAsset}=scene.mapAsset;
    return {...scene,mapAsset};
  });
}
const assetsFor=snapshot=>new Map(battleScenes(snapshot).filter(scene=>scene.mapAsset.kind!=='blank').map(scene=>[scene.mapAsset.id,scene.mapAsset.data]));
const keyRange=key=>IDBKeyRange.bound([key],[key,[]]);

export function createLocalVttRoomStore() {
  let connection;
  let cached;

  async function database() {
    if (!connection) {
      connection = new Promise((resolve, reject) => {
        const request = indexedDB.open(databaseName, 2);
        request.onupgradeneeded = event => {
          const db = request.result;
          if(event.oldVersion===0) {
          const headers = db.createObjectStore(headersName, {keyPath: 'masterKey'});
          headers.createIndex('byPlayerPath', 'playerPath', {unique: true});
          headers.createIndex('byRetiredKey', 'retiredPlayerKeys', {multiEntry: true});
          headers.createIndex('byExpiry', 'activationExpiresAt');
          db.createObjectStore(snapshotsName);
          }
          db.createObjectStore(assetsName);
        };
        let abandoned = false;
        const fail = error => {
          clearTimeout(timer);
          abandoned = true;
          reject(error);
        };
        const timer = setTimeout(()=>fail(storageBusy('Room storage open timed out')),storageWaitMs);
        request.onblocked = () => fail(storageBusy('Room storage upgrade blocked'));
        request.onerror = () => fail(request.error);
        request.onsuccess = () => {
          clearTimeout(timer);
          const db = request.result;
          // An IDB open request cannot be cancelled. A late successful open
          // after a blocked/expired attempt must not leave a ghost connection.
          if (abandoned) { db.close(); return; }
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
      const tx = db.transaction([headersName, snapshotsName,assetsName], mode);
      let result;
      const timer = setTimeout(() => {
        // Abort the transaction rather than just racing the result: an
        // apparently failed write must not execute later behind another tab.
        try { tx.abort(); } catch { /* It has already finished. */ }
        reject(storageBusy('Room storage transaction timed out'));
      }, storageTransactionMs);
      tx.oncomplete = () => {clearTimeout(timer); resolve(result);};
      tx.onabort = () => {clearTimeout(timer); reject(tx.error ?? new Error('Room storage was interrupted'));};
      try {
        run(tx.objectStore(headersName), tx.objectStore(snapshotsName), value => { result = value; },tx.objectStore(assetsName));
      } catch (error) {
        clearTimeout(timer);
        tx.abort();
        reject(error);
      }
    });
  }

  function lookup(key, index, loadSnapshot) {
    return transact('readonly', (headers, snapshots, done,assets) => {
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
          const raw=snapshot.result;
          // Prior v1 rows still contain image data; migrate atomically on
          // their next successful write, so an upgrade cannot lose a map.
          const pending=battleScenes(raw).filter(scene=>scene.mapAsset.kind!=='blank'&&scene.mapAsset.data===undefined);
          const dataById=new Map();
          const complete=()=>{
            const hydrated=mapScenes(raw,scene=>{
              if(scene.mapAsset.kind==='blank'||scene.mapAsset.data!==undefined)return scene;
              return {...scene,mapAsset:{...scene.mapAsset,data:dataById.get(scene.mapAsset.id)}};
            });
            cached={...header,snapshot:hydrated};
            done(cached);
          };
          if(!pending.length)return complete();
          let remaining=pending.length, missing=false;
          for(const scene of pending) {
            const id=scene.mapAsset.id, get=assets.get([header.masterKey,id]);
            get.onsuccess=()=>{
              if(!(get.result instanceof Uint8Array)||!get.result.length)missing=true;
              else dataById.set(id,encodeBattleImage(get.result));
              if(--remaining===0&&!missing)complete();
            };
          }
        };
      };
    }).then(result => {
      if (result === undefined) return null;
      if (loadSnapshot && !result.snapshot) throw new Error('Room snapshot unavailable');
      return result;
    });
  }

  function entry(snapshot) {
    const {masterKey, playerPath, retiredPlayerKeys, activationExpiresAt,deleted} = snapshot;
    return {masterKey, playerPath, retiredPlayerKeys, activationExpiresAt,...(deleted&&{deleted:true}), writeId: crypto.randomUUID(),battleAssetIds:[...assetsFor(snapshot).keys()]};
  }

  async function create(snapshot) {
    const header = entry(snapshot);
    await transact('readwrite', (headers, snapshots,done,assets) => {
      const expired = headers.index('byExpiry').openKeyCursor(IDBKeyRange.upperBound(Date.now()));
      expired.onsuccess = () => {
        const cursor = expired.result;
        if (!cursor) return;
        headers.delete(cursor.primaryKey);
        snapshots.delete(cursor.primaryKey);
        assets.delete(keyRange(cursor.primaryKey));
        cursor.continue();
      };
      headers.add(header);
      for(const [id,data] of assetsFor(snapshot))assets.add(decodeBattleImage(data),[header.masterKey,id]);
      snapshots.add(stripAssets(snapshot), header.masterKey);
    });
    cached = {...header, snapshot};
  }

  async function update(previous, snapshot) {
    const header = snapshot && entry(snapshot);
    const key = previous.masterKey;
    const written = await transact('readwrite', (headers, snapshots, done,assets) => {
      const current = headers.get(key);
      current.onsuccess = () => {
        if (current.result?.writeId !== previous.writeId) return done(false);
        if (header) {
          headers.put(header);
          const previousIds=new Set(current.result.battleAssetIds??[]);
          const previousData=assetsFor(previous.snapshot);
          const nextData=assetsFor(snapshot);
          for(const [id,data] of nextData) {
            if(!previousIds.has(id)||previousData.get(id)!==data)
              assets.put(decodeBattleImage(data),[key,id]);
          }
          for(const id of previousIds)if(!nextData.has(id))assets.delete([key,id]);
          snapshots.put(stripAssets(snapshot), key);
        } else {
          headers.delete(key);
          snapshots.delete(key);
          assets.delete(keyRange(key));
        }
        done(true);
      };
    });
    if (written) cached = header && {...header, snapshot};
    return written;
  }

  return {
    listHeaders:()=>transact('readonly',(headers,_snapshots,done)=>{
      const request=headers.getAll();request.onsuccess=()=>done(request.result);
    }),
    header: masterKey => lookup(masterKey, undefined, false),
    master: masterKey => lookup(masterKey, undefined, true),
    guest: playerPath => lookup(playerPath, 'byPlayerPath', true),
    revoked: retiredKey => lookup(retiredKey, 'byRetiredKey', false),
    create,
    update
  };
}
