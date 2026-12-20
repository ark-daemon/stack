const DB_NAME = 'stakd_receipts';
const DB_VERSION = 2;
const STORE_NAME = 'blobs';
const META_STORE_NAME = 'meta';

export type LocalBlobKind = 'receipt' | 'wallet_qr';

export interface LocalBlobMeta {
  path: string;
  bytes: number;
  kind: LocalBlobKind;
  /** True when already backed up in Supabase Storage and safe to evict/re-fetch if needed. */
  synced: boolean;
  createdAt: number;
  lastAccessedAt: number;
}

export interface PutLocalReceiptMeta {
  synced?: boolean;
  kind?: LocalBlobKind;
  nowMs?: number;
}

export function inferLocalBlobKind(path: string): LocalBlobKind {
  return path.includes('/wallet-qr/') ? 'wallet_qr' : 'receipt';
}

// Graceful fallback when IndexedDB is unavailable (e.g. private/restricted sandboxes or tests)
const memoryFallback = new Map<string, Blob>();
const memoryMetaFallback = new Map<string, LocalBlobMeta>();

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openReceiptDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
        if (!db.objectStoreNames.contains(META_STORE_NAME)) {
          db.createObjectStore(META_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function buildMetaEntry(path: string, blob: Blob, meta?: PutLocalReceiptMeta): LocalBlobMeta {
  const now = meta?.nowMs ?? Date.now();
  return {
    path,
    bytes: typeof blob.size === 'number' && Number.isFinite(blob.size) ? blob.size : 0,
    kind: meta?.kind ?? inferLocalBlobKind(path),
    synced: Boolean(meta?.synced),
    createdAt: now,
    lastAccessedAt: now,
  };
}

function touchLocalBlobAccess(db: IDBDatabase, path: string, blobSize: number): void {
  const now = Date.now();
  if (!db.objectStoreNames.contains(META_STORE_NAME)) return;
  try {
    const tx = db.transaction(META_STORE_NAME, 'readwrite');
    const store = tx.objectStore(META_STORE_NAME);
    const getReq = store.get(path);
    getReq.onsuccess = () => {
      const prev = getReq.result as Partial<LocalBlobMeta> | undefined;
      const updated: LocalBlobMeta = {
        path,
        bytes: typeof prev?.bytes === 'number' ? prev.bytes : blobSize,
        kind: prev?.kind ?? inferLocalBlobKind(path),
        synced: Boolean(prev?.synced),
        createdAt: typeof prev?.createdAt === 'number' ? prev.createdAt : now,
        lastAccessedAt: now,
      };
      try {
        store.put(updated, path);
      } catch {
        // best-effort touch
      }
    };
  } catch {
    // ignore touch errors
  }
}

export async function putLocalReceiptBlob(
  path: string,
  blob: Blob,
  meta?: PutLocalReceiptMeta
): Promise<void> {
  const entry = buildMetaEntry(path, blob, meta);
  const db = await openReceiptDb();
  if (!db) {
    // Only use in-memory fallback when IndexedDB is unavailable
    memoryFallback.set(path, blob);
    memoryMetaFallback.set(path, entry);
    return;
  }

  const persisted = await new Promise<boolean>((resolve) => {
    try {
      const storeNames = db.objectStoreNames.contains(META_STORE_NAME)
        ? [STORE_NAME, META_STORE_NAME]
        : [STORE_NAME];
      const tx = db.transaction(storeNames, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, path);
      if (storeNames.includes(META_STORE_NAME)) {
        tx.objectStore(META_STORE_NAME).put(entry, path);
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });

  if (!persisted) {
    memoryFallback.set(path, blob);
    memoryMetaFallback.set(path, entry);
  }
}

export async function getLocalReceiptBlob(path: string): Promise<Blob | null> {
  const db = await openReceiptDb();
  if (!db) {
    const mem = memoryFallback.get(path);
    if (!mem) return null;
    const prevMeta = memoryMetaFallback.get(path);
    if (prevMeta) {
      memoryMetaFallback.set(path, {...prevMeta, lastAccessedAt: Date.now()});
    }
    return mem;
  }

  const fromDb = await new Promise<Blob | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(path);
      req.onsuccess = () => {
        const val = req.result;
        if (val instanceof Blob) {
          touchLocalBlobAccess(db, path, val.size);
          resolve(val);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  if (fromDb) return fromDb;
  return memoryFallback.get(path) ?? null;
}

/** Internal test helper to verify memoryFallback stays empty when IndexedDB is available. */
export function __getLocalReceiptFallbackSize(): number {
  return memoryFallback.size;
}

/** Internal test helper to reset cached DB handle and in-memory fallback between tests. */
export function __resetLocalReceiptStateForTest(): void {
  dbPromise = null;
  memoryFallback.clear();
  memoryMetaFallback.clear();
}

export async function listLocalReceiptEntries(): Promise<LocalBlobMeta[]> {
  const db = await openReceiptDb();
  if (!db) {
    const out: LocalBlobMeta[] = [];
    for (const [path, blob] of memoryFallback.entries()) {
      const meta = memoryMetaFallback.get(path);
      out.push(
        meta ?? {
          path,
          bytes: blob.size ?? 0,
          kind: inferLocalBlobKind(path),
          synced: false,
          createdAt: 0,
          lastAccessedAt: 0,
        }
      );
    }
    return out;
  }

  return new Promise<LocalBlobMeta[]>((resolve) => {
    try {
      const hasMeta = db.objectStoreNames.contains(META_STORE_NAME);
      const storeNames = hasMeta ? [STORE_NAME, META_STORE_NAME] : [STORE_NAME];
      const tx = db.transaction(storeNames, 'readonly');
      const blobStore = tx.objectStore(STORE_NAME);
      const metaMap = new Map<string, LocalBlobMeta>();
      const entries: LocalBlobMeta[] = [];

      const readBlobs = () => {
        const cursorReq = blobStore.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) {
            resolve(entries);
            return;
          }
          const path = String(cursor.key);
          const val = cursor.value;
          const bytes = val instanceof Blob ? val.size : 0;
          const meta = metaMap.get(path);
          entries.push(
            meta
              ? {
                  ...meta,
                  path,
                  bytes: meta.bytes > 0 ? meta.bytes : bytes,
                }
              : {
                  path,
                  bytes,
                  kind: inferLocalBlobKind(path),
                  // Conservatively treat legacy v1 blobs without metadata as unsynced/local-only
                  synced: false,
                  createdAt: 0,
                  lastAccessedAt: 0,
                }
          );
          cursor.continue();
        };
        cursorReq.onerror = () => resolve(entries);
      };

      if (hasMeta) {
        const metaCursorReq = tx.objectStore(META_STORE_NAME).openCursor();
        metaCursorReq.onsuccess = () => {
          const cursor = metaCursorReq.result;
          if (!cursor) {
            readBlobs();
            return;
          }
          const path = String(cursor.key);
          const val = cursor.value as Partial<LocalBlobMeta> | undefined;
          if (val) {
            metaMap.set(path, {
              path,
              bytes: typeof val.bytes === 'number' ? val.bytes : 0,
              kind: val.kind ?? inferLocalBlobKind(path),
              synced: Boolean(val.synced),
              createdAt: typeof val.createdAt === 'number' ? val.createdAt : 0,
              lastAccessedAt: typeof val.lastAccessedAt === 'number' ? val.lastAccessedAt : 0,
            });
          }
          cursor.continue();
        };
        metaCursorReq.onerror = () => readBlobs();
      } else {
        readBlobs();
      }
    } catch {
      resolve([]);
    }
  });
}

export async function deleteLocalReceiptBlob(path: string): Promise<void> {
  await deleteLocalReceiptBlobs([path]);
}

export async function deleteLocalReceiptBlobs(paths: string[]): Promise<void> {
  if (!paths.length) return;
  for (const p of paths) {
    memoryFallback.delete(p);
    memoryMetaFallback.delete(p);
  }
  const db = await openReceiptDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const hasMeta = db.objectStoreNames.contains(META_STORE_NAME);
      const storeNames = hasMeta ? [STORE_NAME, META_STORE_NAME] : [STORE_NAME];
      const tx = db.transaction(storeNames, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const metaStore = hasMeta ? tx.objectStore(META_STORE_NAME) : null;
      for (const p of paths) {
        store.delete(p);
        metaStore?.delete(p);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearAllLocalReceipts(): Promise<void> {
  memoryFallback.clear();
  memoryMetaFallback.clear();
  const db = await openReceiptDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const hasMeta = db.objectStoreNames.contains(META_STORE_NAME);
        const storeNames = hasMeta ? [STORE_NAME, META_STORE_NAME] : [STORE_NAME];
        const tx = db.transaction(storeNames, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        if (hasMeta) tx.objectStore(META_STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    try {
      db.close();
    } catch {
      // ignore close errors
    }
    dbPromise = null;
  }

  if (typeof indexedDB !== 'undefined' && typeof indexedDB.deleteDatabase === 'function') {
    await new Promise<void>((resolve) => {
      try {
        const req = indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}
