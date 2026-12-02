// Banco de dados local (IndexedDB). Tudo fica guardado no próprio aparelho.
const DB_NAME = 'ar-em-dia';
const DB_VERSION = 1;
export const STORES = ['clients', 'equipments', 'orders', 'photos'];
let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('Este navegador não permite salvar dados. Use o Google Chrome.')); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('clients')) db.createObjectStore('clients', { keyPath: 'id', autoIncrement: true });
      if (!db.objectStoreNames.contains('equipments')) db.createObjectStore('equipments', { keyPath: 'id', autoIncrement: true }).createIndex('clientId', 'clientId');
      if (!db.objectStoreNames.contains('orders')) db.createObjectStore('orders', { keyPath: 'id', autoIncrement: true }).createIndex('clientId', 'clientId');
      if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'id', autoIncrement: true }).createIndex('orderId', 'orderId');
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); location.reload(); };
      resolve(db);
    };
    req.onerror = () => { dbPromise = null; reject(req.error || new Error('Não foi possível abrir o banco de dados.')); };
    req.onblocked = () => reject(new Error('Feche outras abas do app e tente de novo.'));
  });
  return dbPromise;
}

function reqP(req) {
  return new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
}

/** Executa operações de escrita numa transação e resolve quando ela termina. */
async function write(stores, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite');
    let out;
    try { out = fn(tx); } catch (e) { try { tx.abort(); } catch { /* já abortada */ } reject(e); return; }
    tx.oncomplete = () => resolve(out && 'result' in out && out instanceof IDBRequest ? out.result : out);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Operação cancelada.'));
  });
}

export async function get(store, key) {
  const db = await openDB();
  return reqP(db.transaction(store).objectStore(store).get(key));
}
export async function all(store) {
  const db = await openDB();
  return reqP(db.transaction(store).objectStore(store).getAll());
}
export async function byIndex(store, index, value) {
  const db = await openDB();
  return reqP(db.transaction(store).objectStore(store).index(index).getAll(value));
}
export async function count(store) {
  const db = await openDB();
  return reqP(db.transaction(store).objectStore(store).count());
}
/** Grava (insere ou atualiza) e devolve a chave. */
export function put(store, value) {
  return write([store], tx => tx.objectStore(store).put(value));
}
export function del(store, key) {
  return write([store], tx => { tx.objectStore(store).delete(key); });
}
export function delMany(store, keys) {
  return write([store], tx => { const s = tx.objectStore(store); for (const k of keys) s.delete(k); });
}
export async function kvGet(key) {
  const db = await openDB();
  return reqP(db.transaction('kv').objectStore('kv').get(key));
}
export function kvSet(key, value) {
  return write(['kv'], tx => { tx.objectStore('kv').put(value, key); });
}

/** Exclui uma OS junto com as fotos dela. */
export async function deleteOrder(orderId) {
  const photos = await byIndex('photos', 'orderId', orderId);
  return write(['orders', 'photos'], tx => {
    tx.objectStore('orders').delete(orderId);
    const ps = tx.objectStore('photos');
    for (const p of photos) ps.delete(p.id);
  });
}

/** Substitui todos os dados (restauração de backup) numa única transação. */
export function replaceAll(data) {
  return write([...STORES, 'kv'], tx => {
    for (const s of STORES) {
      const os = tx.objectStore(s);
      os.clear();
      for (const rec of data[s] || []) os.put(rec);
    }
    const kv = tx.objectStore('kv');
    kv.clear();
    for (const [k, v] of Object.entries(data.kv || {})) kv.put(v, k);
  });
}
