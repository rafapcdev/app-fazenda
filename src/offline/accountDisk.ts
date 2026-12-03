import { openDatabaseAsync, SQLiteDatabase } from 'expo-sqlite';
import { AccountDisk, AccountState, Data, Mutation } from './accountStore';

let opening: Promise<SQLiteDatabase> | undefined;
function database() {
  if (!opening) opening = (async () => {
    const db = await openDatabaseAsync('farmcare_accounts.db');
    await db.execAsync(`
      PRAGMA journal_mode=WAL;
      PRAGMA synchronous=FULL;
      CREATE TABLE IF NOT EXISTS account_meta (uid TEXT PRIMARY KEY NOT NULL, revision INTEGER NOT NULL, initialized INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS account_documents (uid TEXT NOT NULL, path TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(uid,path));
      CREATE TABLE IF NOT EXISTS account_queue (uid TEXT NOT NULL, position INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(uid,position));
    `);
    return db;
  })().catch(error => { opening = undefined; throw error; });
  return opening;
}
const disk: AccountDisk = {
  async read(uid) {
    const db = await database();
    // Use one transaction so reads cannot observe half of a local commit.
    let result: AccountState | null = null;
    await db.withExclusiveTransactionAsync(async txn => {
      const meta = await txn.getFirstAsync<{ revision: number; initialized: number }>('SELECT revision, initialized FROM account_meta WHERE uid = ?', uid);
      if (!meta) return;
      const docs = await txn.getAllAsync<{ path: string; payload: string }>('SELECT path, payload FROM account_documents WHERE uid = ?', uid);
      const pending = await txn.getAllAsync<{ payload: string }>('SELECT payload FROM account_queue WHERE uid = ? ORDER BY position', uid);
      result = { revision: meta.revision, initialized: Boolean(meta.initialized),
        documents: Object.fromEntries(docs.map(row => [row.path, JSON.parse(row.payload) as Data | null])),
        pending: pending.map(row => JSON.parse(row.payload) as Mutation) };
    });
    return result;
  },
  async save(uid, state, expectedRevision) {
    const db = await database();
    await db.withExclusiveTransactionAsync(async txn => {
      const row = await txn.getFirstAsync<{ revision: number }>('SELECT revision FROM account_meta WHERE uid = ?', uid);
      if ((row?.revision || 0) !== expectedRevision) throw new Error('Dados alterados em outra sessão. Reabra a tela antes de salvar.');
      await txn.runAsync('INSERT INTO account_meta(uid, revision, initialized) VALUES(?, ?, ?) ON CONFLICT(uid) DO UPDATE SET revision=excluded.revision, initialized=excluded.initialized', uid, state.revision, Number(state.initialized));
      for (const [path, data] of Object.entries(state.documents)) {
        await txn.runAsync('INSERT INTO account_documents(uid, path, payload) VALUES(?, ?, ?) ON CONFLICT(uid,path) DO UPDATE SET payload=excluded.payload', uid, path, JSON.stringify(data));
      }
      await txn.runAsync('DELETE FROM account_queue WHERE uid = ?', uid);
      for (let position = 0; position < state.pending.length; position++) {
        await txn.runAsync('INSERT INTO account_queue(uid, position, payload) VALUES(?, ?, ?)', uid, position, JSON.stringify(state.pending[position]));
      }
    });
  },
  async remove(uid) {
    const db = await database();
    await db.withExclusiveTransactionAsync(async txn => {
      await txn.runAsync('DELETE FROM account_documents WHERE uid = ?', uid);
      await txn.runAsync('DELETE FROM account_queue WHERE uid = ?', uid);
      await txn.runAsync('DELETE FROM account_meta WHERE uid = ?', uid);
    });
  },
};

// Expo exclusive transactions use their own connection; serialize local access
// to avoid SQLITE_BUSY when a foreground refresh races with a form save.
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(action: () => Promise<T>): Promise<T> {
  const result = queue.then(action);
  queue = result.catch(() => undefined);
  return result;
}
export const accountDisk: AccountDisk = {
  read: uid => serial(() => disk.read(uid)),
  save: (uid, state, expected) => serial(() => disk.save(uid, state, expected)),
  remove: uid => serial(() => disk.remove(uid)),
};
