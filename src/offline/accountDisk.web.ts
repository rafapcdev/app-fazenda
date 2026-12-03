import { AccountDisk, AccountState } from './accountStore';

let opening: Promise<IDBDatabase> | undefined;
function database(): Promise<IDBDatabase> {
  if (!opening) opening = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('Armazenamento offline indisponível neste navegador.')); return; }
    const request = indexedDB.open('farmcare_accounts', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('accounts');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  }).catch(error => { opening = undefined; throw error; });
  return opening;
}
export const accountDisk: AccountDisk = {
  async read(uid) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const request = db.transaction('accounts').objectStore('accounts').get(uid);
      request.onsuccess = () => resolve(request.result as AccountState || null);
      request.onerror = () => reject(request.error);
    });
  },
  async save(uid, state, expectedRevision) {
    const db = await database();
    return new Promise<void>((resolve, reject) => {
      const txn = db.transaction('accounts', 'readwrite');
      const store = txn.objectStore('accounts');
      const request = store.get(uid);
      request.onsuccess = () => {
        if ((request.result?.revision || 0) !== expectedRevision) { txn.abort(); return; }
        store.put(state, uid);
      };
      txn.oncomplete = () => resolve();
      txn.onabort = txn.onerror = () => reject(txn.error || new Error('Outra aba alterou os dados. Reabra a tela.'));
    });
  },
  async remove(uid) {
    const db = await database();
    return new Promise<void>((resolve, reject) => {
      const txn = db.transaction('accounts', 'readwrite');
      txn.objectStore('accounts').delete(uid);
      txn.oncomplete = () => resolve();
      txn.onerror = txn.onabort = () => reject(txn.error);
    });
  },
};
