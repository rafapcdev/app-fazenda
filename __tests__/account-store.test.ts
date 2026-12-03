import { AccountStore, AccountTransport, copy, Documents, flattenAccount, mergeChange, projectAccount } from '../src/offline/accountStore';
import { accountDisk } from '../src/offline/accountDisk';

// Exercise the actual native disk adapter against SQLite, including rollback.
jest.mock('expo-sqlite', () => {
  const { DatabaseSync } = require('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const sql = {
    execAsync: async (text: string) => raw.exec(text),
    runAsync: async (text: string, ...args: any[]) => raw.prepare(text).run(...args),
    getFirstAsync: async (text: string, ...args: any[]) => raw.prepare(text).get(...args) || null,
    getAllAsync: async (text: string, ...args: any[]) => raw.prepare(text).all(...args),
    withExclusiveTransactionAsync: async (fn: (txn: any) => Promise<void>) => {
      raw.exec('BEGIN');
      try { await fn(sql); raw.exec('COMMIT'); }
      catch (error) { raw.exec('ROLLBACK'); throw error; }
    },
  };
  return { openDatabaseAsync: async () => sql };
});

let seq = 0;
const uuid = () => `mutation-${++seq}`;
function network() {
  const remote: Record<string, Documents> = {};
  const receipts = new Set<string>();
  let online = true, loseAck = false;
  const transport: AccountTransport = {
    async pull(uid) { if (!online) throw new Error('offline'); return copy(remote[uid] || {}); },
    async push(uid, mutation) {
      if (!online) throw new Error('offline');
      if (receipts.has(`${uid}/${mutation.id}`)) return;
      const next = copy(remote[uid] || {});
      for (const change of mutation.changes) next[change.path] = mergeChange(change.before, change.after, next[change.path] || null);
      remote[uid] = next;
      receipts.add(`${uid}/${mutation.id}`);
      if (loseAck) { loseAck = false; throw new Error('ack lost'); }
    },
  };
  return { remote, transport, setOnline: (v: boolean) => { online = v; }, loseAck: () => { loseAck = true; } };
}
const profile = () => ({ nome: 'Criador', email: 'a@test.com', criadoEm: '2026-12-02T00:00:00Z', atualizadoEm: '2026-12-02T00:00:00Z',
  fazendas: [{ id: 'f', nome: 'Canil', estoque: [{ id: 's', quantidade: 4 }], custos: [{ valor: 50 }] }],
  animais: [{ id: 'a', farmId: 'f', peso: 12, dataNacimento: '2025-01-01', medicamentos: [{ nome: 'Vacina' }],
    inseminacao: [{ id: 'i', dataInseminacao: '2026-11-01', reprodutorUsado: 'Rex' }] }] });

it('persiste offline, reabre SQLite sem rede e envia entidades separadas preservando todos os campos', async () => {
  const net = network(), uid = 'restart';
  const first = new AccountStore(accountDisk, net.transport, uuid);
  await first.create(uid, profile());
  net.setOnline(false);
  await expect(first.sync(uid)).rejects.toThrow('offline');
  const reopened = new AccountStore(accountDisk, net.transport, uuid);
  const saved = await reopened.read(uid);
  expect(saved.animais[0].peso).toBe(12);
  expect(saved.fazendas[0].estoque[0].quantidade).toBe(4);
  expect(saved.animais[0].inseminacao[0].id).toBe('i');
  expect(await reopened.count(uid)).toBe(1);
  net.setOnline(true);
  await reopened.sync(uid);
  expect(net.remote[uid].profile).not.toHaveProperty('animais');
  expect(net.remote[uid].profile).not.toHaveProperty('fazendas');
  expect(net.remote[uid]['farms/f/animals/a']).not.toHaveProperty('inseminacao');
  expect(net.remote[uid]['farms/f/animals/a/inseminations/i']?.animalId).toBe('a');
  expect(await reopened.count(uid)).toBe(0);
});

it('preserva pendências ao perder confirmação e não repete uma gravação já aceita', async () => {
  const net = network(), uid = 'ack';
  const store = new AccountStore(accountDisk, net.transport, uuid);
  await store.create(uid, profile());
  net.loseAck();
  await expect(store.sync(uid)).rejects.toThrow('ack lost');
  const afterCommit = copy(net.remote[uid]);
  expect(await store.count(uid)).toBe(1);
  await store.sync(uid);
  expect(net.remote[uid]).toEqual(afterCommit);
  expect(await store.count(uid)).toBe(0);
});

it('isola contas com IDs iguais e apaga apenas a conta solicitada', async () => {
  const net = network();
  const store = new AccountStore(accountDisk, net.transport, uuid);
  await store.create('tenant-a', profile());
  await store.create('tenant-b', { ...profile(), nome: 'Outro' });
  await store.remove('tenant-a');
  expect(await accountDisk.read('tenant-a')).toBeNull();
  expect((await store.read('tenant-b')).nome).toBe('Outro');
  expect(await store.count('tenant-b')).toBe(1);
});

it('não substitui um primeiro carregamento falho por uma conta vazia', async () => {
  const net = network(); net.setOnline(false);
  const store = new AccountStore(accountDisk, net.transport, uuid);
  await expect(store.read('first-offline')).rejects.toThrow('offline');
  expect(await accountDisk.read('first-offline')).toBeNull();
});

it('mescla campos independentes e preserva o conflito de edição na fila', async () => {
  const net = network(), uid = 'conflict';
  const store = new AccountStore(accountDisk, net.transport, uuid);
  await store.create(uid, profile()); await store.sync(uid);
  const before = await store.read(uid), after = copy(before);
  after.animais[0].peso = 15;
  await store.write(uid, before, after);
  net.remote[uid]['farms/f/animals/a']!.nome = 'Nome em outro aparelho';
  await store.sync(uid);
  expect((await store.read(uid)).animais[0].nome).toBe('Nome em outro aparelho');
  const base = await store.read(uid), edited = copy(base);
  edited.animais[0].peso = 18;
  await store.write(uid, base, edited);
  net.remote[uid]['farms/f/animals/a']!.peso = 19;
  await expect(store.sync(uid)).rejects.toThrow('Conflito');
  expect((await store.read(uid)).animais[0].peso).toBe(18);
  expect(await store.count(uid)).toBe(1);
});

it('remove fazenda e descendentes com tombstones, sem ressuscitar após o pull', async () => {
  const net = network(), uid = 'delete';
  const store = new AccountStore(accountDisk, net.transport, uuid);
  await store.create(uid, profile()); await store.sync(uid);
  const before = await store.read(uid);
  await store.write(uid, before, { ...before, fazendas: [], animais: [] });
  await store.sync(uid);
  expect(net.remote[uid]['farms/f/animals/a/inseminations/i']).toBeNull();
  expect((await store.read(uid)).animais).toEqual([]);
});

it('impede que um formulário antigo apague alterações locais mais recentes', async () => {
  const net = network(), uid = 'stale';
  const store = new AccountStore(accountDisk, net.transport, uuid);
  await store.create(uid, profile());
  const before = await store.read(uid);
  const first = copy(before); first.animais[0].peso = 20;
  await store.write(uid, before, first);
  const stale = copy(before); stale.animais[0].peso = 30;
  await expect(store.write(uid, before, stale)).rejects.toThrow('Conflito');
  expect((await store.read(uid)).animais[0].peso).toBe(20);
});

it('rollback local não deixa dados alterados sem a fila correspondente', async () => {
  const net = network(), uid = 'rollback';
  const store = new AccountStore(accountDisk, net.transport, uuid);
  await store.create(uid, profile());
  const state = (await accountDisk.read(uid))!;
  const invalid = copy(state); invalid.documents.profile = { nome: 'Corrompido' };
  invalid.revision++;
  await expect(accountDisk.save(uid, invalid, 999)).rejects.toThrow('outra sessão');
  expect(await accountDisk.read(uid)).toEqual(state);
});

it('a projeção conserva dados de manejo e separa a reprodução', () => {
  const docs = flattenAccount(profile());
  expect(projectAccount(docs).animais[0].dataNacimento).toBe('2025-01-01');
  expect(projectAccount(docs).animais[0].medicamentos).toEqual([{ nome: 'Vacina' }]);
});

it('um pull em andamento não sobrescreve uma alteração recém-salva', async () => {
  const net = network(), uid = 'pull-race';
  const store = new AccountStore(accountDisk, net.transport, uuid);
  await store.create(uid, profile()); await store.sync(uid);
  const originalPull = net.transport.pull;
  net.transport.pull = async user => {
    const snapshot = await originalPull(user);
    const before = await store.read(user), after = copy(before);
    after.animais[0].peso = 90;
    await store.write(user, before, after);
    return snapshot;
  };
  await store.sync(uid);
  expect((await store.read(uid)).animais[0].peso).toBe(90);
  expect(await store.count(uid)).toBe(1);
});
