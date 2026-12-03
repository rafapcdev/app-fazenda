// Pure data layer: all changes are durably saved before notifying the UI.
export type Data = Record<string, any>;
export type Documents = Record<string, Data | null>;
export interface Change { path: string; before: Data | null; after: Data | null }
export interface Mutation { id: string; changes: Change[] }
export interface AccountState {
  revision: number;
  initialized: boolean;
  documents: Documents;
  pending: Mutation[];
}
export interface AccountDisk {
  read(uid: string): Promise<AccountState | null>;
  save(uid: string, state: AccountState, expectedRevision: number): Promise<void>;
  remove(uid: string): Promise<void>;
}
export interface AccountTransport {
  pull(uid: string): Promise<Documents>;
  push(uid: string, mutation: Mutation): Promise<void>;
}
export const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
export function equal(a: any, b: any): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => equal(a[k], b[k]));
}
export function mergeChange(before: any, after: any, current: any): any {
  if (equal(current, before) || equal(current, after)) return copy(after);
  if (equal(before, after)) return copy(current);
  // Merge independent fields; competing edits to the same field remain pending.
  if (before && after && current && ![before, after, current].some(Array.isArray)) {
    const result = { ...current };
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (equal(before[key], after[key])) continue;
      if (key === 'atualizadoEm') { result[key] = after[key]; continue; }
      if (!equal(current[key], before[key]) && !equal(current[key], after[key])) {
        throw new Error(`Conflito no campo ${key}. A alteração local foi preservada; exporte os dados antes de resolver.`);
      }
      if (after[key] === undefined) delete result[key];
      else result[key] = copy(after[key]);
    }
    return result;
  }
  throw new Error('Conflito entre dispositivos. A alteração local continua salva.');
}
function validId(id: unknown): string {
  if (typeof id !== 'string' || !id || id.includes('/') || id === '.' || id === '..') throw new Error('Identificador inválido.');
  return id;
}
export function flattenAccount(profile: Data): Documents {
  const { fazendas = [], animais = [], ...identity } = profile;
  const docs: Documents = { profile: identity };
  for (const farm of fazendas) docs[`farms/${validId(farm.id)}`] = copy(farm);
  for (const animal of animais) {
    const { inseminacao = [], ...body } = animal;
    const path = `farms/${validId(animal.farmId)}/animals/${validId(animal.id)}`;
    if (!docs[`farms/${animal.farmId}`]) throw new Error('Animal sem criadouro válido.');
    docs[path] = copy(body);
    for (const item of inseminacao) docs[`${path}/inseminations/${validId(item.id)}`] = copy({ ...item, farmId: animal.farmId, animalId: animal.id });
  }
  return docs;
}
export function projectAccount(documents: Documents): Data {
  const farms: Data[] = [], animals: Data[] = [];
  for (const [path, data] of Object.entries(documents)) {
    if (!data) continue;
    const parts = path.split('/');
    if (parts[0] === 'farms' && parts.length === 2) farms.push(copy(data));
    if (parts.length === 4 && documents[`farms/${parts[1]}`]) {
      const inseminacao = Object.entries(documents)
        .filter(([p, d]) => d && p.startsWith(`${path}/inseminations/`))
        .map(([, d]) => copy(d));
      animals.push({ ...copy(data), inseminacao });
    }
  }
  return { ...(documents.profile || {}), fazendas: farms, animais: animals };
}

export class AccountStore {
  private queue: Promise<unknown> = Promise.resolve();
  private syncing = new Map<string, Promise<void>>();
  constructor(private disk: AccountDisk, private transport: AccountTransport, private uuid: () => string) {}
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const task = this.queue.then(fn);
    this.queue = task.catch(() => undefined);
    return task;
  }
  private async state(uid: string): Promise<AccountState> {
    return await this.disk.read(uid) || { revision: 0, initialized: false, documents: {}, pending: [] };
  }
  private async save(uid: string, state: AccountState) {
    const previous = state.revision;
    state.revision++;
    await this.disk.save(uid, state, previous);
  }
  async read(uid: string): Promise<Data> {
    const state = await this.state(uid);
    if (!state.initialized) {
      // Never invent an empty account on failed first load.
      await this.sync(uid);
    }
    return projectAccount((await this.state(uid)).documents);
  }
  async create(uid: string, profile: Data): Promise<void> {
    await this.serial(async () => {
      const state = await this.state(uid);
      if (state.initialized) return;
      const docs = flattenAccount(profile);
      state.documents = docs;
      state.initialized = true;
      state.pending.push({ id: this.uuid(), changes: Object.entries(docs).map(([path, after]) => ({ path, before: null, after })) });
      await this.save(uid, state);
    });
  }
  async write(uid: string, before: Data, after: Data, publicStore?: Data): Promise<void> {
    const base = flattenAccount(before), next = flattenAccount(after);
    await this.serial(async () => {
      const state = await this.state(uid);
      if (!state.initialized) throw new Error('Carregue a conta antes de editar.');
      if (publicStore) {
        const path = `publicStores/${validId(publicStore.id)}`;
        base[path] = state.documents[path] || null;
        next[path] = copy(publicStore);
      }
      for (const farm of before.fazendas || []) {
        if (!(after.fazendas || []).some((f: Data) => f.id === farm.id)) {
          const path = `publicStores/${farm.id}`;
          if (state.documents[path]) { base[path] = state.documents[path]; next[path] = null; }
        }
      }
      const changes: Change[] = [];
      for (const path of new Set([...Object.keys(base), ...Object.keys(next)])) {
        const old = base[path] || null, value = next[path] || null;
        if (equal(old, value)) continue;
        const current = state.documents[path] || null;
        const after = mergeChange(old, value, current);
        changes.push({ path, before: copy(current), after });
        state.documents[path] = after;
      }
      if (!changes.length) return;
      if (changes.length > 400) throw new Error('Altere até 400 registros por operação. Nenhuma alteração desta operação foi aplicada.');
      state.pending.push({ id: this.uuid(), changes });
      await this.save(uid, state);
    });
  }
  async count(uid: string) { return (await this.state(uid)).pending.length; }
  async remove(uid: string) { await this.serial(() => this.disk.remove(uid)); }
  sync(uid: string): Promise<void> {
    const running = this.syncing.get(uid);
    if (running) return running;
    const task = this.performSync(uid).finally(() => this.syncing.delete(uid));
    this.syncing.set(uid, task);
    return task;
  }
  private async performSync(uid: string) {
    while (true) {
      const mutation = (await this.state(uid)).pending[0];
      if (!mutation) break;
      await this.transport.push(uid, mutation);
      await this.serial(async () => {
        const state = await this.state(uid);
        state.pending = state.pending.filter(item => item.id !== mutation.id);
        await this.save(uid, state);
      });
    }
    // Full scan intentionally avoids device-clock cursors dropping delayed writes.
    const remote = await this.transport.pull(uid);
    await this.serial(async () => {
      const state = await this.state(uid);
      const protectedPaths = new Set(state.pending.flatMap(m => m.changes.map(c => c.path)));
      for (const [path, value] of Object.entries(remote)) {
        if (!protectedPaths.has(path)) state.documents[path] = value;
      }
      state.initialized = true;
      await this.save(uid, state);
    });
  }
}
