const databaseName = 'hexcrawl-vtt';
const mapStore = 'master-maps';
const roomStore = 'confirmed-rooms';
const roomHandoff = 'hexcrawl-vtt-confirmed-room-handoff';
type ConfirmedSnapshot = {schema: 1; revision: number};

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
    if (!isCurrent()) return store.get([roomOrigin, 'room', masterKey]);
    const record = {save, masterKey};
    store.put(masterKey, roomOrigin);
    return store.put(record, [roomOrigin, 'room', masterKey]);
  });
  if (isCurrent()) rememberVttMap(roomOrigin, masterKey);
}

// Preserve the storage key used by builds that cached a draft before sign-in.
const draftSlot = (roomOrigin: string) => `hexcrawl-vtt-sign-in-draft:${roomOrigin}`;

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
  await cacheTransaction(mapStore, 'readwrite', store => store.put(save, [roomOrigin, 'sign-in', id]));
}

export async function readVttMapDraft(roomOrigin: string): Promise<unknown> {
  const id = draftId(roomOrigin);
  if (id) return cacheTransaction(mapStore, 'readonly', store => store.get([roomOrigin, 'sign-in', id]));
}

export async function clearVttMapDraft(roomOrigin: string): Promise<void> {
  const id = draftId(roomOrigin);
  if (!id) return;
  sessionStorage.removeItem(draftSlot(roomOrigin));
  await cacheTransaction(mapStore, 'readwrite', store => store.delete([roomOrigin, 'sign-in', id]));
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
