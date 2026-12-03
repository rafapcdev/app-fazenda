import { collection, deleteField, doc, Firestore, getDocFromServer, getDocsFromServer, runTransaction } from 'firebase/firestore';
import { AccountTransport, Data, Documents, equal, flattenAccount, mergeChange } from './accountStore';

function normalizeValue(value: any): any {
  if (value?.toDate) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(normalizeValue);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, normalizeValue(v)]));
  return value;
}

function identity(data: Data): Data {
  const { fazendas, animais, dataSchemaVersion, ...rest } = data;
  return normalizeValue(rest);
}
function decode(raw: Data): Data | null {
  if (raw.deletedAt) return null;
  if (raw.schemaVersion === 3) return raw.data;
  const { schemaVersion, version, lastMutationId, updatedAt, deletedAt, ownerId, legacyData, ...data } = raw;
  return legacyData || data;
}
function envelope(uid: string, path: string, data: Data | null, version: number, mutation: string) {
  const parts = path.split('/');
  const payload = data === null ? {} : { ...data, id: parts[parts.length - 1],
    ...(parts.length >= 4 ? { farmId: parts[1] } : {}),
    ...(parts.length === 6 ? { animalId: parts[3] } : {}) };
  return { id: path.split('/').pop(), ownerId: uid, schemaVersion: 3, version, lastMutationId: mutation,
    updatedAt: new Date().toISOString(), deletedAt: data === null ? new Date().toISOString() : null, data: payload };
}
export function accountTransport(db: Firestore, assertUser: (uid: string) => void): AccountTransport {
  return {
    async pull(uid) {
      assertUser(uid);
      const root = doc(db, 'users', uid);
      const profile = await getDocFromServer(root);
      if (!profile.exists()) throw new Error('Perfil ainda não criado. Conclua o cadastro conectado à internet.');
      const raw = profile.data();
      const result: Documents = { profile: identity(raw) };
      const canonical = new Set<string>();
      const oldRecords: [string, Data | null][] = [];
      const farms = await getDocsFromServer(collection(root, 'farms'));
      for (const farm of farms.docs) {
        const path = `farms/${farm.id}`;
        result[path] = decode(farm.data());
        if (farm.data().schemaVersion === 3 || farm.data().deletedAt) canonical.add(path);
        if (farm.data().schemaVersion !== 3) oldRecords.push([path, result[path]]);
        const animals = await getDocsFromServer(collection(farm.ref, 'animals'));
        for (const animal of animals.docs) {
          const animalPath = `${path}/animals/${animal.id}`;
          const value = decode(animal.data());
          const { inseminacao = [], ...body } = value || {};
          result[animalPath] = value === null ? null : body;
          if (animal.data().schemaVersion === 3 || animal.data().deletedAt) canonical.add(animalPath);
          if (animal.data().schemaVersion !== 3) oldRecords.push([animalPath, result[animalPath]]);
          for (const item of inseminacao) {
            const child = `${animalPath}/inseminations/${item.id}`;
            result[child] = item; oldRecords.push([child, item]);
          }
          const records = await getDocsFromServer(collection(animal.ref, 'inseminations'));
          for (const record of records.docs) {
            const child = `${animalPath}/inseminations/${record.id}`;
            result[child] = decode(record.data());
            if (record.data().schemaVersion === 3 || record.data().deletedAt) canonical.add(child);
            if (record.data().schemaVersion !== 3) oldRecords.push([child, result[child]]);
          }
        }
      }
      if (raw.dataSchemaVersion !== 3) {
        const legacy = flattenAccount({
          ...identity(raw),
          fazendas: normalizeValue(raw.fazendas || []),
          animais: normalizeValue(raw.animais || []),
        });
        for (const [path, data] of Object.entries(legacy)) {
          if (path !== 'profile' && !canonical.has(path)) { result[path] = data; oldRecords.push([path, data]); }
        }
      }
      for (const path of Object.keys(result).filter(key => key.startsWith('farms/') && key.split('/').length === 2)) {
        const id = path.split('/')[1];
        const store = await getDocFromServer(doc(db, 'publicStores', id));
        result[`publicStores/${id}`] = store.exists() && store.data().ownerId === uid ? store.data() : null;
      }
      // Resumable migration: each document is create/convert-only. Tombstones win.
      for (const [path] of new Map(oldRecords)) {
        const data = result[path];
        assertUser(uid);
        const ref = doc(root, path);
        await runTransaction(db, async txn => {
          const current = await txn.get(ref);
          if (current.data()?.schemaVersion === 3) { result[path] = decode(current.data()!); return; }
          txn.set(ref, envelope(uid, path, data, (current.data()?.version || 0) + 1, 'migration-v3'));
        });
      }
      if (raw.dataSchemaVersion !== 3) {
        assertUser(uid);
        await runTransaction(db, async txn => {
          const current = await txn.get(root);
          if (current.data()?.dataSchemaVersion === 3) return;
          const sameFarms = equal(
            normalizeValue(current.data()?.fazendas || []),
            normalizeValue(raw.fazendas || [])
          );
          const sameAnimals = equal(
            normalizeValue(current.data()?.animais || []),
            normalizeValue(raw.animais || [])
          );
          if (!sameFarms || !sameAnimals) {
            throw new Error('Dados legados mudaram durante a migração. Feche clientes antigos e tente novamente.');
          }
          txn.update(root, {
            dataSchemaVersion: 3,
            atualizadoEm: current.data()?.atualizadoEm || new Date().toISOString(),
            fazendas: deleteField(),
            animais: deleteField(),
          });
        });
      }
      return result;
    },
    async push(uid, mutation) {
      assertUser(uid);
      if (mutation.changes.length > 400) throw new Error('Operação muito grande. Divida a alteração em grupos menores; os dados locais permanecem salvos.');
      const root = doc(db, 'users', uid);
      const receipt = doc(root, 'syncReceipts', mutation.id);
      await runTransaction(db, async txn => {
        assertUser(uid);
        if ((await txn.get(receipt)).exists()) return;
        const rows = [];
        for (const change of mutation.changes) {
          const isPublic = change.path.startsWith('publicStores/');
          const ref = change.path === 'profile' ? root : isPublic ? doc(db, change.path) : doc(root, change.path);
          const snapshot = await txn.get(ref);
          const current = snapshot.exists() ? (change.path === 'profile' ? identity(snapshot.data()) : isPublic ? snapshot.data() : decode(snapshot.data())) : null;
          rows.push({ change, ref, snapshot, value: mergeChange(change.before, change.after, current) });
        }
        for (const row of rows) {
          if (row.change.path.startsWith('publicStores/')) {
            if (row.value === null) { if (row.snapshot.exists()) txn.delete(row.ref); }
            else txn.set(row.ref, row.value);
            continue;
          }
          txn.set(row.ref, row.change.path === 'profile'
            ? { ...row.value, criadoEm: row.snapshot.data()?.criadoEm || row.value.criadoEm, dataSchemaVersion: 3 }
            : envelope(uid, row.change.path, row.value, (row.snapshot.data()?.version || 0) + 1, mutation.id));
        }
        txn.set(receipt, { ownerId: uid, createdAt: new Date().toISOString() });
      });
    },
  };
}
