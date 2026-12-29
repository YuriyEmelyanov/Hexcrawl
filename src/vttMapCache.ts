import type {VttCalendar} from './vttCalendar';
import type {VttTimedEffect} from './vttTimedEffects';
import type {VttWeatherState} from './vttWeather';

const databaseName = 'hexcrawl-vtt';
const mapStore = 'master-maps';
const roomStore = 'confirmed-rooms';
const roomHandoff = 'hexcrawl-vtt-confirmed-room-handoff';
type ConfirmedSnapshot = {schema: 1; revision: number};
type VttLaunchDraft = {save: unknown; vttLaunch: {masterKey: string; activationExpiresAt: number}};
type VttMapEdit = {
  id: string;
  hasReceipt?: true;
  save: unknown;
  before: ConfirmedSnapshot & {position: {q: number; r: number} | null; rotated: boolean; mapMode: string;
    history: string[]; visibilityMode?: 'current' | 'remembered'; calendar?: VttCalendar;
    timedEffects?: VttTimedEffect[]; weather?: VttWeatherState};
};

export async function vttDigest(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function readVttRoomHandoff(key: string): ConfirmedSnapshot | undefined {
  try {
    const entry = JSON.parse(sessionStorage.getItem(roomHandoff) ?? 'null');
    const snapshot = entry?.snapshot;
    if (entry?.key === key && snapshot?.schema === 1 && Number.isSafeInteger(snapshot.revision)) return snapshot;
  } catch {
    // A malformed or blocked local handoff does not affect the live room.
  }
}

export function writeVttRoomHandoff(key: string, snapshot: ConfirmedSnapshot): void {
  const previous = readVttRoomHandoff(key);
  if (previous && previous.revision > snapshot.revision) return;
  sessionStorage.setItem(roomHandoff, JSON.stringify({key, snapshot}));
}

export function clearVttRoomHandoff(key: string, revision: number): void {
  const previous = readVttRoomHandoff(key);
  if (previous && previous.revision <= revision) {
    try {
      sessionStorage.removeItem(roomHandoff);
    } catch {
      // The durable snapshot remains authoritative if the handoff cannot be cleared.
    }
  }
}

export class VttStorageBusyError extends Error {
  constructor() {super('Game storage is blocked or timed out');this.name='VttStorageBusyError';}
}
const storageWaitMs = 8000;
const storageTransactionMs = 30000;
function openMapCache(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 2);
    request.onupgradeneeded = event => {
      if (event.oldVersion === 0) request.result.createObjectStore(mapStore);
      request.result.createObjectStore(roomStore);
    };
    let abandoned = false;
    const fail = (error: unknown) => {clearTimeout(timer); abandoned = true; reject(error);};
    const timer = setTimeout(()=>fail(new VttStorageBusyError()),storageWaitMs);
    request.onblocked = () => fail(new VttStorageBusyError());
    request.onerror = () => fail(request.error);
    request.onsuccess = () => {
      clearTimeout(timer);
      if (abandoned) {request.result.close();return;}
      request.result.onversionchange=()=>request.result.close();
      resolve(request.result);
    };
  });
}

async function cacheTransaction<T>(name: string, mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openMapCache();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(name, mode);
      const request = operation(transaction.objectStore(name));
      const timer=setTimeout(()=>{
        try{transaction.abort();}catch{/* Already finished. */}
        reject(new VttStorageBusyError());
      },storageTransactionMs);
      transaction.oncomplete = () => {clearTimeout(timer);resolve(request.result);};
      transaction.onabort = () => {clearTimeout(timer);reject(transaction.error ?? new Error('VTT map cache transaction aborted'));};
    });
  } finally {
    database.close();
  }
}

const tabRoomKey = (roomOrigin: string) => `hexcrawl-vtt-editor-room:${roomOrigin}`;
const roomMapKey = (origin: string, key: string) => [origin, 'room', key];
const editKey = (origin: string, key: string) => [origin, 'pending-edit', key];

type GameBinding = {save: unknown; masterKey: string; revision?: number; gameName?: string; lastOpenedAt?: number; deleted?: boolean};
export type VttSavedGame = {masterKey: string; labelId: string; name?: string; world?: string; mode: 'classic' | 'crows' | 'knave' | 'mythic'; lastOpenedAt?: number};
const validGameKey = (key: unknown): key is string => typeof key === 'string' && /^[A-Za-z0-9_-]{32}$/.test(key);
const gameBinding = (value: unknown): value is GameBinding =>
  !!value && typeof value === 'object' && validGameKey((value as GameBinding).masterKey);

export async function listVttSavedGames(origin: string): Promise<VttSavedGame[]> {
  const [rooms, legacy] = await Promise.all([
    cacheTransaction(mapStore, 'readonly', store => store.getAll(IDBKeyRange.bound([origin,'room'], [origin,'room',[]]))),
    cacheTransaction(mapStore, 'readonly', store => store.get(origin))
  ]);
  const bindings = new Map<string, GameBinding>();
  if (gameBinding(legacy)) bindings.set(legacy.masterKey, legacy);
  for (const room of rooms) if (gameBinding(room)) bindings.set(room.masterKey, room);
  const games = await Promise.all([...bindings.values()].filter(room => !room.deleted && room.save && typeof room.save === 'object').map(async room => {
    const save = room.save as {savedAt?:unknown; map?: {world?: {name?: unknown}}; ui?: {generationMode?: unknown; crowsEnabled?: unknown; knaveEnabled?: unknown}};
    const mode: VttSavedGame['mode'] = save.ui?.generationMode === 'mythic' ? 'mythic' : save.ui?.crowsEnabled ? 'crows' : save.ui?.knaveEnabled ? 'knave' : 'classic';
    const world = typeof save.map?.world?.name === 'string' ? save.map.world.name.trim().slice(0,120) : undefined;
    const savedAt=typeof save.savedAt==='string'?Date.parse(save.savedAt):NaN;
    return {masterKey:room.masterKey, labelId:(await vttDigest(room.masterKey)).slice(0,8), name:room.gameName, world, mode, lastOpenedAt:room.lastOpenedAt??(Number.isFinite(savedAt)?savedAt:undefined)};
  }));
  return games.sort((a,b) => (b.lastOpenedAt??0)-(a.lastOpenedAt??0) || a.labelId.localeCompare(b.labelId));
}

// Backfill an already existing authoritative room if its map cache was lost.
// This neither selects that room nor overwrites a newer binding/tombstone.
export async function indexExistingVttGame(origin:string,key:string,save:unknown,revision:number):Promise<boolean>{
  if(!validGameKey(key))return false;
  let indexed=false;
  await cacheTransaction(mapStore,'readwrite',store=>{
    const current=store.get(roomMapKey(origin,key));
    current.onsuccess=()=>{
      if(current.result?.deleted)return;
      if(current.result===undefined)store.put({save,masterKey:key,revision},roomMapKey(origin,key));
      indexed=true;
    };
    return current;
  });
  return indexed;
}

export async function renameVttSavedGame(origin:string,key:string,value:string):Promise<boolean> {
  const name = value.trim();
  if (!validGameKey(key) || !name || name.length>120) return false;
  let renamed = false;
  await cacheTransaction(mapStore,'readwrite',store => {
    const current = store.get(roomMapKey(origin,key));
    const put = (binding:unknown) => {
      if (!gameBinding(binding) || binding.masterKey!==key || binding.deleted || !binding.save) return;
      store.put({...binding,gameName:name},roomMapKey(origin,key));renamed=true;
    };
    current.onsuccess = () => {
      if (current.result !== undefined) put(current.result);
      else {
        const legacy = store.get(origin);
        legacy.onsuccess = () => put(legacy.result);
      }
    };
    return current;
  });
  return renamed;
}

/** Call only after the authoritative room confirmed removal. The tombstone
 * prevents delayed writes from another master tab making the game reappear. */
export async function removeVttSavedGame(origin:string,key:string):Promise<void> {
  if (!validGameKey(key)) throw new Error('Invalid game key');
  await cacheTransaction(mapStore,'readwrite',store => {
    const latest = store.get(origin);
    latest.onsuccess = () => {
      if (latest.result===key || gameBinding(latest.result)&&latest.result.masterKey===key) store.delete(origin);
      store.put({masterKey:key,deleted:true},roomMapKey(origin,key));
      store.delete(editKey(origin,key));
      store.delete(draftKey(origin,key));
      const launches=store.get(launchIndex(origin));
      launches.onsuccess=()=>{if(Array.isArray(launches.result))store.put(launches.result.filter((id:string)=>id!==key),launchIndex(origin));};
    };
    return latest;
  });
  try {
    if (sessionStorage.getItem(tabRoomKey(origin))===key) forgetVttMap(origin);
    if (draftId(origin)===key) sessionStorage.removeItem(draftSlot(origin));
  } catch { /* Remains removed in storage. */ }
  const id=await vttRoomCacheKey(key);
  await cacheTransaction(roomStore,'readwrite',store=>{
    store.put({deleted:true},routeBackupKey(id));
    return store.put({deleted:true},id);
  });
}


export function rememberVttMap(roomOrigin: string, masterKey: string): void {
  // A new tab may inherit the initial session storage. Later writes are
  // local to that tab, unlike a shared IndexedDB tab-id entry.
  try {
    sessionStorage.setItem(tabRoomKey(roomOrigin), masterKey);
  } catch {
    // The latest saved map remains available when tab storage is disabled.
  }
}

export function forgetVttMap(roomOrigin: string): void {
  try {
    // An ordinary import in this tab must not use another tab's latest room.
    sessionStorage.setItem(tabRoomKey(roomOrigin), '');
  } catch {
    // The current editor document is still independent of the other room.
  }
}

export async function readVttMap(roomOrigin: string, profileOnly = false): Promise<unknown> {
  let remembered: string | null = null;
  let legacySession: string | null = null;
  try {
    if (!profileOnly) {
      remembered = sessionStorage.getItem(tabRoomKey(roomOrigin));
      if (!remembered) legacySession = sessionStorage.getItem('hexcrawl-vtt-editor-session');
    }
  } catch {
    // Fall back to the durable latest entry.
  }
  if (remembered === '') return undefined;
  if (remembered) return readVttRoomMap(roomOrigin, remembered);
  const current = legacySession
    ? await cacheTransaction(mapStore, 'readonly', store => store.get([roomOrigin, 'tab', legacySession]))
    : undefined;
  const entry = current ?? await cacheTransaction(mapStore, 'readonly', store => store.get(roomOrigin));
  if (typeof entry !== 'string') return entry; // Older browsers stored the map at the origin key.
  return readVttRoomMap(roomOrigin, entry);
}

export async function readVttRoomMap(origin: string, key: string): Promise<unknown> {
  const entry = await cacheTransaction(mapStore, 'readonly', store => store.get(roomMapKey(origin, key)));
  if (entry !== undefined) return entry?.deleted ? undefined : entry;
  const legacy=await cacheTransaction(mapStore,'readonly',store=>store.get(origin));
  return gameBinding(legacy)&&legacy.masterKey===key&&!legacy.deleted?legacy:undefined;
}

export async function writeVttMap(roomOrigin: string, save: unknown, masterKey: string, isCurrent: () => boolean,
  selection: 'launch' | 'explicit' = 'launch', revision?: number): Promise<void> {
  let remembered = false;
  await cacheTransaction(mapStore, 'readwrite', store => {
    const launches = store.get(launchIndex(roomOrigin));
    launches.onsuccess = () => {
      if (!isCurrent()) return;
      const keys: string[] = launches.result ?? [];
      const index = keys.indexOf(masterKey);
      const current = store.get(roomMapKey(roomOrigin, masterKey));
      current.onsuccess = () => {
        if (!isCurrent() || current.result?.deleted) return;
        // A verified private import selects a game explicitly. A deferred
        // launch only outranks the launches that preceded it.
        if (selection === 'explicit') {
          store.delete(launchIndex(roomOrigin));
          store.put(masterKey, roomOrigin);
        } else if (index >= 0) {
          store.put(keys.slice(0, index), launchIndex(roomOrigin));
          store.put(masterKey, roomOrigin);
        }
        const previous = current.result;
        // An older reopen response cannot replace a map promoted by an edit.
        if (previous?.revision === undefined || (revision !== undefined && previous.revision <= revision)) {
          store.put({...previous,save,masterKey,revision,lastOpenedAt:Date.now()},roomMapKey(roomOrigin,masterKey));
        }
        remembered=true;
      };
    };
    return launches;
  });
  if (isCurrent() && remembered) rememberVttMap(roomOrigin, masterKey);
  if (isCurrent() && !remembered) throw new Error('Game has been removed');
}

export function readVttMapEdit(origin: string, key: string): Promise<VttMapEdit | undefined> {
  return cacheTransaction(mapStore, 'readonly', store => store.get(editKey(origin, key)));
}

export class VttMapEditLockTimeout extends Error {
  constructor() {super('Another tab still holds the room edit lock');this.name='VttMapEditLockTimeout';}
}
export async function withVttMapEditLock<T>(origin: string, key: string, work: () => Promise<T>): Promise<T> {
  // Never steal the other tab's lock, and never leave the entry button
  // disabled forever while waiting for it. Abort only the *wait* for a lock;
  // once granted, let the original edit/recovery finish atomically.
  if (!navigator.locks) return work();
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),8000);
  let granted=false;
  try {
    return await navigator.locks.request(`hexcrawl-vtt-edit:${origin}:${key}`,{signal:controller.signal},async()=>{
      granted=true;clearTimeout(timer);return work();
    });
  } catch(error) {
    if(!granted&&controller.signal.aborted)throw new VttMapEditLockTimeout();
    throw error;
  } finally {clearTimeout(timer);}
}

export async function stageVttMapEdit(origin: string, key: string, edit: VttMapEdit): Promise<boolean> {
  const previous = await cacheTransaction(mapStore, 'readwrite', store => {
    const request = store.get(editKey(origin, key));
    request.onsuccess = () => {
      if (!request.result) store.put(edit, editKey(origin, key));
    };
    return request;
  });
  return !previous;
}

export async function finishVttMapEdit(origin: string, key: string, id: string, revision?: number): Promise<boolean> {
  const previous = await cacheTransaction(mapStore, 'readwrite', store => {
    const request = store.get(editKey(origin, key));
    request.onsuccess = () => {
      if (request.result?.id !== id) return;
      if (revision !== undefined) {
        const save = request.result.save;
        const current = store.get(roomMapKey(origin, key));
        current.onsuccess = () => {
          if (!current.result?.deleted && (current.result?.revision === undefined || current.result.revision <= revision)) {
            store.put({...current.result,save, masterKey: key, revision}, roomMapKey(origin, key));
          }
        };
      }
      store.delete(editKey(origin, key));
    };
    return request;
  });
  return previous?.id === id;
}

// Preserve the storage key used by builds that cached a draft before sign-in.
const draftSlot = (roomOrigin: string) => `hexcrawl-vtt-sign-in-draft:${roomOrigin}`;
const launchIndex = (roomOrigin: string) => [roomOrigin, 'deferred-launches'];
const expiredMap = (roomOrigin: string) => [roomOrigin, 'expired-launch-map'];
const draftKey = (roomOrigin: string, id: string) => [roomOrigin, 'sign-in', id];
const isLaunchKey = (id: string) => /^[A-Za-z0-9_-]{32}$/.test(id);
const profileLaunchPrefix = 'profile:';

function draftPointer(roomOrigin: string): string | null {
  try {
    return sessionStorage.getItem(draftSlot(roomOrigin));
  } catch {
    return null;
  }
}

function draftId(roomOrigin: string): string | undefined {
  const pointer = draftPointer(roomOrigin);
  return pointer?.startsWith(profileLaunchPrefix) ? pointer.slice(profileLaunchPrefix.length) : pointer ?? undefined;
}

export function isVttProfileLaunch(roomOrigin: string, masterKey: string): boolean {
  return draftPointer(roomOrigin) === profileLaunchPrefix + masterKey;
}

export async function writeVttMapDraft(roomOrigin: string, save: unknown, isCurrent = () => true): Promise<void> {
  // An opener can copy the previous draft pointer. Replace it in this
  // tab only, keeping that other tab's snapshot available for its retry.
  const id = crypto.randomUUID();
  await cacheTransaction(mapStore, 'readwrite', store => store.put(save, draftKey(roomOrigin, id)));
  if (isCurrent()) sessionStorage.setItem(draftSlot(roomOrigin), id);
}

export function rememberVttLaunchDraft(roomOrigin: string, masterKey: string, forProfile = false): void {
  try {
    sessionStorage.setItem(draftSlot(roomOrigin), (forProfile ? profileLaunchPrefix : '') + masterKey);
  } catch {
    // The launch remains discoverable in IndexedDB in a fresh tab.
  }
}

export async function writeVttLaunchDraft(roomOrigin: string, draft: VttLaunchDraft, isCurrent: () => boolean): Promise<void> {
  const id = draft.vttLaunch.masterKey;
  await cacheTransaction(mapStore, 'readwrite', store => {
    const launches = store.get(launchIndex(roomOrigin));
    launches.onsuccess = () => {
      if (!isCurrent()) return;
      const keys: string[] = launches.result ?? [];
      store.put(draft, draftKey(roomOrigin, id));
      store.put([id, ...keys.filter(key => key !== id)], launchIndex(roomOrigin));
    };
    return launches;
  });
  if (isCurrent()) rememberVttLaunchDraft(roomOrigin, id);
}

function hasVttTabSelection(roomOrigin: string): boolean {
  try {
    // A previously used tab stays with its own map, including after an
    // ordinary JSON import explicitly removed that tab's room binding.
    return sessionStorage.getItem(tabRoomKey(roomOrigin)) !== null ||
      Boolean(sessionStorage.getItem('hexcrawl-vtt-editor-session') || draftId(roomOrigin));
  } catch {
    // When tab storage is unavailable, use the durable recovery history.
    return false;
  }
}

export async function readVttLaunchDrafts(roomOrigin: string, profileRetry = false): Promise<unknown[]> {
  if (!profileRetry && hasVttTabSelection(roomOrigin)) return [];
  const ids: string[] = await cacheTransaction(mapStore, 'readonly', store => store.get(launchIndex(roomOrigin))) ?? [];
  return Promise.all(ids.map(id => readDraft(roomOrigin, id)));
}

export async function findVttExpiredMap(roomOrigin: string): Promise<unknown> {
  if (hasVttTabSelection(roomOrigin)) return;
  const expired = await cacheTransaction(mapStore, 'readonly', store => store.get(expiredMap(roomOrigin)));
  if (!expired) return;
  const draft = await readDraft(roomOrigin, expired.masterKey);
  if (draft && typeof draft === 'object' && 'save' in draft) return draft.save;
}

export async function discardVttLaunchDraft(roomOrigin: string, masterKey: string, expiredAt?: number): Promise<void> {
  await cacheTransaction(mapStore, 'readwrite', store => {
    const launches = store.get(launchIndex(roomOrigin));
    launches.onsuccess = () => {
      const ids: string[] = launches.result ?? [];
      if (!ids.includes(masterKey)) return;
      store.put(ids.filter(id => id !== masterKey), launchIndex(roomOrigin));
      if (expiredAt === undefined) return;
      // The room can expire while the uploaded map is still worth recovering.
      const previous = store.get(expiredMap(roomOrigin));
      previous.onsuccess = () => {
        if (!previous.result || previous.result.expiredAt <= expiredAt) {
          store.put({masterKey, expiredAt}, expiredMap(roomOrigin));
        }
      };
    };
    return launches;
  });
}

async function readDraft(roomOrigin: string, id: string): Promise<unknown> {
  const draft = await cacheTransaction(mapStore, 'readonly', store => store.get(draftKey(roomOrigin, id)));
  if (draft !== undefined || !isLaunchKey(id)) return draft;
  // Another tab may have confirmed a draft we were also restoring.
  const record = await cacheTransaction(mapStore, 'readonly', store => store.get([roomOrigin, 'room', id]));
  if (record && !record.deleted) return {save: record.save, vttLaunch: {masterKey: id, activationExpiresAt: 0}};
}

export async function readVttMapDraft(roomOrigin: string): Promise<unknown> {
  const id = draftId(roomOrigin);
  if (id) return readDraft(roomOrigin, id);
}

export async function clearVttMapDraft(roomOrigin: string): Promise<void> {
  const id = draftId(roomOrigin);
  if (!id) return;
  sessionStorage.removeItem(draftSlot(roomOrigin));
  if (!isLaunchKey(id)) return;
  await cacheTransaction(mapStore, 'readwrite', store => {
    // A duplicate tab may still point to this launch after the shared
    // history moves on. Keep the draft until there is a confirmed map.
    const confirmed = store.get([roomOrigin, 'room', id]);
    confirmed.onsuccess = () => {
      if (confirmed.result) store.delete(draftKey(roomOrigin, id));
    };
    return confirmed;
  });
}

export async function vttRoomCacheKey(masterKey: string): Promise<string> {
  return vttDigest(masterKey);
}

export async function readVttRoom(cacheKey: string): Promise<unknown> {
  const entry=await cacheTransaction(roomStore, 'readonly', store => store.get(cacheKey));
  return entry?.deleted ? undefined : entry;
}

export function writeVttRoom(cacheKey: string, snapshot: {revision: number}): Promise<unknown> {
  return cacheTransaction(roomStore, 'readwrite', store => {
    const current = store.get(cacheKey);
    current.onsuccess = () => {
      if (!current.result?.deleted && (!current.result || current.result.revision <= snapshot.revision)) store.put(snapshot, cacheKey);
    };
    return current;
  });
}

const routeBackupKey = (cacheKey: string) => 'route-backup:' + cacheKey;

export function readVttRouteBackup(cacheKey: string): Promise<unknown> {
  return readVttRoom(routeBackupKey(cacheKey));
}

export function writeVttRouteBackup(cacheKey: string, entry: {revision:number; save:unknown; snapshot:unknown}): Promise<unknown> {
  return writeVttRoom(routeBackupKey(cacheKey), entry);
}
