import { compactArchive, readArchive, writeArchive } from './archiveStorage.mjs';

const DATABASE_NAME = 'veyra-chess-archive-v1';
const DATABASE_VERSION = 1;
const GAMES_STORE = 'games';
const META_STORE = 'meta';
const MIGRATION_KEY = 'legacy-localstorage-migrated';
const MAX_ENTRIES = 5000;
const MAX_CHARACTERS = 25_000_000;

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB isteği başarısız.'));
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB işlemi başarısız.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB işlemi iptal edildi.'));
  });
}

function openDatabase(factory) {
  return new Promise((resolve, reject) => {
    let request;
    try { request = factory.open(DATABASE_NAME, DATABASE_VERSION); }
    catch (error) { reject(error); return; }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(GAMES_STORE)) {
        const store = db.createObjectStore(GAMES_STORE, { keyPath: 'id' });
        store.createIndex('date', 'date', { unique: false });
        store.createIndex('provider', 'provider', { unique: false });
      }
      if (!db.objectStoreNames.contains(META_STORE)) db.createObjectStore(META_STORE, { keyPath: 'key' });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error('IndexedDB açılamadı.'));
    request.onblocked = () => reject(new Error('IndexedDB başka bir sekmede güncelleniyor. Sekmeyi yenileyip tekrar dene.'));
  });
}

async function getAllGames(db) {
  const transaction = db.transaction(GAMES_STORE, 'readonly');
  const done = transactionDone(transaction);
  const rows = await requestResult(transaction.objectStore(GAMES_STORE).getAll());
  await done;
  return rows;
}

async function getMeta(db, key) {
  const transaction = db.transaction(META_STORE, 'readonly');
  const done = transactionDone(transaction);
  const value = await requestResult(transaction.objectStore(META_STORE).get(key));
  await done;
  return value;
}

async function writeBatch(db, putRows, deleteIds = [], meta = null) {
  const transaction = db.transaction([GAMES_STORE, META_STORE], 'readwrite');
  const done = transactionDone(transaction);
  const games = transaction.objectStore(GAMES_STORE);
  for (const row of putRows) games.put(row);
  for (const id of deleteIds) games.delete(id);
  if (meta) transaction.objectStore(META_STORE).put(meta);
  await done;
}

function sortNewest(entries) {
  return [...entries].sort((left, right) => right.id - left.id);
}

/**
 * IndexedDB-first local archive repository with one-time localStorage migration.
 * If IndexedDB is unavailable (e.g. private mode), the existing bounded localStorage
 * archive remains a functional fallback.
 */
export function createArchiveRepository({
  indexedDBFactory = globalThis.indexedDB,
  storage = globalThis.localStorage,
  key = 'checkmate-arena-archive-v1',
} = {}) {
  let dbPromise = null;
  let initializationPromise = null;
  let mode = 'indexedDB';
  let snapshot = null;

  const getDatabase = () => {
    if (!indexedDBFactory?.open) {
      mode = 'localStorage';
      return Promise.resolve(null);
    }
    if (!dbPromise) {
      dbPromise = openDatabase(indexedDBFactory).catch(() => {
        mode = 'localStorage';
        return null;
      });
    }
    return dbPromise;
  };

  const initialize = async () => {
    if (!initializationPromise) {
      initializationPromise = (async () => {
        const db = await getDatabase();
        if (!db) return null;
        const marker = await getMeta(db, MIGRATION_KEY);
        let existing = await getAllGames(db);
        if (!marker) {
          const legacy = readArchive(storage, key);
          if (existing.length === 0 && legacy.length) {
            const migrated = compactArchive(legacy, MAX_ENTRIES, MAX_CHARACTERS);
            await writeBatch(db, migrated, [], { key: MIGRATION_KEY, value: true, migratedCount: migrated.length, migratedAt: new Date().toISOString() });
            existing = migrated;
          } else {
            await writeBatch(db, [], [], { key: MIGRATION_KEY, value: true, migratedCount: 0, migratedAt: new Date().toISOString() });
          }
        }
        snapshot = new Map(existing.map(entry => [entry.id, JSON.stringify(entry)]));
        return db;
      })().catch(() => {
        mode = 'localStorage';
        initializationPromise = null;
        return null;
      });
    }
    return initializationPromise;
  };

  async function load() {
    const db = await initialize();
    if (!db) return { entries: readArchive(storage, key), mode: 'localStorage' };
    try {
      const entries = sortNewest(await getAllGames(db));
      snapshot = new Map(entries.map(entry => [entry.id, JSON.stringify(entry)]));
      return { entries: compactArchive(entries, MAX_ENTRIES, MAX_CHARACTERS), mode: 'indexedDB' };
    } catch {
      mode = 'localStorage';
      return { entries: readArchive(storage, key), mode: 'localStorage' };
    }
  }

  async function save(entries) {
    const db = await initialize();
    if (!db) {
      const saved = writeArchive(storage, key, entries);
      return { ...saved, mode: 'localStorage' };
    }
    const unbounded = compactArchive(entries, MAX_ENTRIES + 1, MAX_CHARACTERS);
    const safe = compactArchive(unbounded, MAX_ENTRIES, MAX_CHARACTERS);
    try {
      if (!snapshot) snapshot = new Map((await getAllGames(db)).map(entry => [entry.id, JSON.stringify(entry)]));
      const next = new Map(safe.map(entry => [entry.id, JSON.stringify(entry)]));
      const puts = safe.filter(entry => snapshot.get(entry.id) !== next.get(entry.id));
      const deletes = [...snapshot.keys()].filter(id => !next.has(id));
      if (puts.length || deletes.length) await writeBatch(db, puts, deletes);
      snapshot = next;
      const fallback = writeArchive(storage, key, safe.slice(0, 1000));
      return {
        entries: safe,
        persisted: true,
        truncated: safe.length < unbounded.length,
        mode: 'indexedDB',
        fallbackPersisted: fallback.persisted,
      };
    } catch {
      mode = 'localStorage';
      const saved = writeArchive(storage, key, safe);
      return { ...saved, mode: 'localStorage' };
    }
  }

  return { load, save, getMode: () => mode };
}
