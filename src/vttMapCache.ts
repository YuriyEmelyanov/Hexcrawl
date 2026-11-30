const databaseName = 'hexcrawl-vtt';
const mapStore = 'master-maps';
const roomStore = 'confirmed-rooms';
const roomHandoff = 'hexcrawl-vtt-confirmed-room-handoff';
type ConfirmedSnapshot = {schema: 1; revision: number};
type VttLaunchDraft = {save: unknown; vttLaunch: {masterKey: string; activationExpiresAt: number}};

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

function openMapCache(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 2);
    request.onupgradeneeded = event => {
      if (event.oldVersion === 0) request.result.createObjectStore(mapStore);
      request.result.createObjectStore(roomStore);
    };
    request.onblocked = () => reject(new Error('VTT storage upgrade blocked'));
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function cacheTransaction<T>(name: string, mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openMapCache();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(name, mode);
      const request = operation(transaction.objectStore(name));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? new Error('VTT map cache transaction aborted'));
    });
  } finally {
    database.close();
  }
}

const tabRoomKey = (roomOrigin: string) => `hexcrawl-vtt-editor-room:${roomOrigin}`;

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

export async function readVttMap(roomOrigin: string): Promise<unknown> {
  let remembered: string | null = null;
  let legacySession: string | null = null;
  try {
    remembered = sessionStorage.getItem(tabRoomKey(roomOrigin));
    if (!remembered) legacySession = sessionStorage.getItem('hexcrawl-vtt-editor-session');
  } catch {
    // Fall back to the durable latest entry.
  }
  if (remembered === '') return undefined;
  if (remembered) return cacheTransaction(mapStore, 'readonly', store => store.get([roomOrigin, 'room', remembered]));
  const current = legacySession
    ? await cacheTransaction(mapStore, 'readonly', store => store.get([roomOrigin, 'tab', legacySession]))
    : undefined;
  const entry = current ?? await cacheTransaction(mapStore, 'readonly', store => store.get(roomOrigin));
  if (typeof entry !== 'string') return entry; // Older browsers stored the map at the origin key.
  return cacheTransaction(mapStore, 'readonly', store => store.get([roomOrigin, 'room', entry]));
}

export async function writeVttMap(roomOrigin: string, save: unknown, masterKey: string, isCurrent: () => boolean): Promise<void> {
  await cacheTransaction(mapStore, 'readwrite', store => {
    const launches = store.get(launchIndex(roomOrigin));
    launches.onsuccess = () => {
      if (!isCurrent()) return;
      const keys: string[] = launches.result ?? [];
      const index = keys.indexOf(masterKey);
      // Promoting a staged game supersedes earlier candidates for fresh
      // tabs. Existing tabs retain their own drafts and confirmed bindings.
      if (index >= 0) store.put(keys.slice(0, index), launchIndex(roomOrigin));
      store.put(masterKey, roomOrigin);
      store.put({save, masterKey}, [roomOrigin, 'room', masterKey]);
    };
    return launches;
  });
  if (isCurrent()) rememberVttMap(roomOrigin, masterKey);
}

// Preserve the storage key used by builds that cached a draft before sign-in.
const draftSlot = (roomOrigin: string) => `hexcrawl-vtt-sign-in-draft:${roomOrigin}`;
const launchIndex = (roomOrigin: string) => [roomOrigin, 'deferred-launches'];
const draftKey = (roomOrigin: string, id: string) => [roomOrigin, 'sign-in', id];
const isLaunchKey = (id: string) => /^[A-Za-z0-9_-]{32}$/.test(id);

function draftId(roomOrigin: string): string | null {
  try {
    return sessionStorage.getItem(draftSlot(roomOrigin));
  } catch {
    return null;
  }
}

export async function writeVttMapDraft(roomOrigin: string, save: unknown): Promise<void> {
  const id = draftId(roomOrigin) ?? crypto.randomUUID();
  // Keep the per-tab draft separate from confirmed maps.
  sessionStorage.setItem(draftSlot(roomOrigin), id);
  await cacheTransaction(mapStore, 'readwrite', store => store.put(save, draftKey(roomOrigin, id)));
}

export function rememberVttLaunchDraft(roomOrigin: string, masterKey: string): void {
  try {
    sessionStorage.setItem(draftSlot(roomOrigin), masterKey);
  } catch {
    // The launch remains discoverable in IndexedDB in a fresh tab.
  }
}

export async function writeVttLaunchDraft(roomOrigin: string, draft: VttLaunchDraft, isCurrent: () => boolean): Promise<void> {
  const id = draft.vttLaunch.masterKey;
  const previous = draftId(roomOrigin);
  await cacheTransaction(mapStore, 'readwrite', store => {
    const launches = store.get(launchIndex(roomOrigin));
    launches.onsuccess = () => {
      if (!isCurrent()) return;
      const keys: string[] = launches.result ?? [];
      if (previous && !isLaunchKey(previous)) store.delete(draftKey(roomOrigin, previous));
      store.put(draft, draftKey(roomOrigin, id));
      store.put([id, ...keys.filter(key => key !== id)], launchIndex(roomOrigin));
    };
    return launches;
  });
  if (isCurrent()) rememberVttLaunchDraft(roomOrigin, id);
}

export async function readVttLaunchDrafts(roomOrigin: string): Promise<unknown[]> {
  try {
    // A previously used tab stays with its own map, including after an
    // ordinary JSON import explicitly removed that tab's room binding.
    if (sessionStorage.getItem(tabRoomKey(roomOrigin)) !== null ||
        sessionStorage.getItem('hexcrawl-vtt-editor-session') || draftId(roomOrigin)) return [];
  } catch {
    // When tab storage is unavailable, use the durable recovery history.
  }
  const ids: string[] = await cacheTransaction(mapStore, 'readonly', store => store.get(launchIndex(roomOrigin))) ?? [];
  return Promise.all(ids.map(id => readDraft(roomOrigin, id)));
}

export async function discardVttLaunchDraft(roomOrigin: string, masterKey: string): Promise<void> {
  await cacheTransaction(mapStore, 'readwrite', store => {
    const launches = store.get(launchIndex(roomOrigin));
    launches.onsuccess = () => {
      const ids: string[] = launches.result ?? [];
      if (ids.includes(masterKey)) store.put(ids.filter(id => id !== masterKey), launchIndex(roomOrigin));
    };
    return launches;
  });
}

async function readDraft(roomOrigin: string, id: string): Promise<unknown> {
  const draft = await cacheTransaction(mapStore, 'readonly', store => store.get(draftKey(roomOrigin, id)));
  if (draft !== undefined || !isLaunchKey(id)) return draft;
  // Another tab may have confirmed a draft we were also restoring.
  const record = await cacheTransaction(mapStore, 'readonly', store => store.get([roomOrigin, 'room', id]));
  if (record) return {save: record.save, vttLaunch: {masterKey: id, activationExpiresAt: 0}};
}

export async function readVttMapDraft(roomOrigin: string): Promise<unknown> {
  const id = draftId(roomOrigin);
  if (id) return readDraft(roomOrigin, id);
}

export async function clearVttMapDraft(roomOrigin: string): Promise<void> {
  const id = draftId(roomOrigin);
  if (!id) return;
  sessionStorage.removeItem(draftSlot(roomOrigin));
  await cacheTransaction(mapStore, 'readwrite', store => {
    if (!isLaunchKey(id)) return store.delete(draftKey(roomOrigin, id));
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
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(masterKey));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function readVttRoom(cacheKey: string): Promise<unknown> {
  return cacheTransaction(roomStore, 'readonly', store => store.get(cacheKey));
}

export function writeVttRoom(cacheKey: string, snapshot: {revision: number}): Promise<unknown> {
  return cacheTransaction(roomStore, 'readwrite', store => {
    const current = store.get(cacheKey);
    current.onsuccess = () => {
      if (!current.result || current.result.revision <= snapshot.revision) store.put(snapshot, cacheKey);
    };
    return current;
  });
}
