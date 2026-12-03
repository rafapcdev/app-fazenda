import { accountTransport } from '../src/offline/accountTransport';
import { copy, flattenAccount } from '../src/offline/accountStore';
import type { Firestore } from 'firebase/firestore';

const mockCloud = new Map<string, any>();
let mockFailAfter = Infinity;
jest.mock('firebase/firestore', () => {
  const ref = (base: any, ...parts: string[]) => ({ path: [base?.path, ...parts].filter(Boolean).join('/') });
  const snapshot = (reference: any) => ({ ref: reference, id: reference.path.split('/').pop(),
    exists: () => mockCloud.has(reference.path), data: () => mockCloud.get(reference.path) });
  return {
    doc: ref, collection: ref, deleteField: () => '__DELETE_FIELD__',
    getDocFromServer: async (reference: any) => snapshot(reference),
    getDocsFromServer: async (reference: any) => ({ docs: [...mockCloud.keys()]
      .filter(path => path.startsWith(reference.path + '/') && path.split('/').length === reference.path.split('/').length + 1)
      .map(path => snapshot({ path })) }),
    runTransaction: async (_db: any, fn: (txn: any) => Promise<void>) => {
      if (--mockFailAfter < 0) throw new Error('interrupted');
      const writes: (() => void)[] = [];
      await fn({
        get: async (reference: any) => snapshot(reference),
        set: (reference: any, data: any) => writes.push(() => mockCloud.set(reference.path, data)),
        update: (reference: any, data: any) => writes.push(() => {
          const next = { ...mockCloud.get(reference.path), ...data };
          Object.keys(next).filter(key => next[key] === '__DELETE_FIELD__').forEach(key => delete next[key]);
          mockCloud.set(reference.path, next);
        }),
        delete: (reference: any) => writes.push(() => mockCloud.delete(reference.path)),
      });
      writes.forEach(write => write());
    },
  };
});
const legacy = { nome: 'Teste', email: 'test@test.com', criadoEm: '2026-01-01', atualizadoEm: '2026-01-01',
  fazendas: [{ id: 'f', nome: 'Sítio', estoque: [{ quantidade: 4 }], areaHa: 12 }],
  animais: [{ id: 'a', farmId: 'f', peso: 42, dataNacimento: '2025-01-01', doencas: [{ nome: 'Histórico' }], inseminacao: [{ id: 'i', resultado: 'positiva' }] }] };
beforeEach(() => { mockCloud.clear(); mockFailAfter = Infinity; });
const transport = () => accountTransport({} as Firestore, uid => { if (uid !== 'u') throw new Error('wrong user'); });

it('converte os arrays integralmente e só os remove depois da migração confirmada', async () => {
  mockCloud.set('users/u', copy(legacy));
  const result = await transport().pull('u');
  expect(result).toEqual({ ...flattenAccount(legacy), 'publicStores/f': null });
  expect(mockCloud.get('users/u')).not.toHaveProperty('animais');
  expect(mockCloud.get('users/u').dataSchemaVersion).toBe(3);
  expect(mockCloud.get('users/u/farms/f/animals/a').data.peso).toBe(42);
  expect(mockCloud.get('users/u/farms/f/animals/a/inseminations/i').data.animalId).toBe('a');
  expect(await transport().pull('u')).toEqual(result);
});

it('retoma migração interrompida sem perder a origem ou sobrescrever documentos já convertidos', async () => {
  mockCloud.set('users/u', copy(legacy));
  mockFailAfter = 1;
  await expect(transport().pull('u')).rejects.toThrow('interrupted');
  expect(mockCloud.get('users/u').fazendas).toHaveLength(1);
  mockCloud.get('users/u/farms/f').data.nome = 'Edição preservada';
  mockFailAfter = Infinity;
  const result = await transport().pull('u');
  expect(result['farms/f']?.nome).toBe('Edição preservada');
  expect(result['farms/f/animals/a/inseminations/i']?.resultado).toBe('positiva');
  expect(mockCloud.get('users/u')).not.toHaveProperty('fazendas');
});

it('usa recibos imutáveis para não reaplicar mutações já confirmadas', async () => {
  const tx = transport();
  const mutation = { id: 'm', changes: [{ path: 'farms/f', before: null, after: { id: 'f', nome: 'Primeiro' } }] };
  await tx.push('u', mutation);
  mockCloud.get('users/u/farms/f').data.nome = 'Depois';
  await tx.push('u', mutation);
  expect(mockCloud.get('users/u/farms/f').data.nome).toBe('Depois');
  expect(mockCloud.get('users/u/farms/f').version).toBe(1);
});

it('recusa sessão de outra conta antes de consultar ou gravar dados', async () => {
  await expect(transport().pull('other')).rejects.toThrow('wrong user');
  await expect(transport().push('other', { id: 'x', changes: [] })).rejects.toThrow('wrong user');
  expect(mockCloud.size).toBe(0);
});

it('ignora ordem diferente de chaves e Timestamps na checagem da migração v3', async () => {
  const ts = { toDate: () => new Date('2026-05-10T12:00:00.000Z') };
  const initialDoc = {
    nome: 'Rafael',
    email: 'rafa@test.com',
    criadoEm: ts,
    atualizadoEm: ts,
    fazendas: [{ id: 'f1', nome: 'Canil', estoque: [{ nome: 'Ração', quantidade: 2 }], criadoEm: ts }],
    animais: [{ id: 'a1', farmId: 'f1', nome: 'Rex', peso: 20 }],
  };
  const reorderedDoc = {
    nome: 'Rafael',
    email: 'rafa@test.com',
    criadoEm: ts,
    atualizadoEm: ts,
    fazendas: [{ criadoEm: ts, estoque: [{ quantidade: 2, nome: 'Ração' }], nome: 'Canil', id: 'f1' }],
    animais: [{ peso: 20, nome: 'Rex', farmId: 'f1', id: 'a1' }],
  };
  mockCloud.set('users/u', initialDoc);

  // Simula getDocFromServer devolvendo initialDoc e txn.get devolvendo reorderedDoc
  const fs = require('firebase/firestore');
  const origGetDoc = fs.getDocFromServer;
  let swapped = false;
  fs.getDocFromServer = async (ref: any) => {
    const res = await origGetDoc(ref);
    if (ref.path === 'users/u' && !swapped) {
      swapped = true;
      mockCloud.set('users/u', reorderedDoc);
    }
    return res;
  };
  try {
    const result = await transport().pull('u');
    expect(result['farms/f1']?.nome).toBe('Canil');
    expect(mockCloud.get('users/u').dataSchemaVersion).toBe(3);
    expect(mockCloud.get('users/u')).not.toHaveProperty('fazendas');
  } finally {
    fs.getDocFromServer = origGetDoc;
  }
});

it('conclui normalmente se outra aba finalizar dataSchemaVersion === 3 antes da transação final', async () => {
  mockCloud.set('users/u', copy(legacy));
  const fs = require('firebase/firestore');
  const origGetDocs = fs.getDocsFromServer;
  fs.getDocsFromServer = async (ref: any) => {
    const res = await origGetDocs(ref);
    // Simula outra aba concluindo a migração v3 durante o pull
    if (ref.path === 'users/u/farms') {
      mockCloud.set('users/u', { nome: 'Teste', email: 'test@test.com', criadoEm: '2026-01-01', atualizadoEm: '2026-01-01', dataSchemaVersion: 3 });
    }
    return res;
  };
  try {
    const result = await transport().pull('u');
    expect(result['farms/f']?.nome).toBe('Sítio');
    expect(mockCloud.get('users/u').dataSchemaVersion).toBe(3);
  } finally {
    fs.getDocsFromServer = origGetDocs;
  }
});
