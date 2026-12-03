/** @jest-environment node */
import 'fake-indexeddb/auto';
import { accountDisk } from '../src/offline/accountDisk.web';
import { AccountState, copy } from '../src/offline/accountStore';

it('persiste no IndexedDB e rejeita sobrescrita de outra aba pela revisão', async () => {
  const state: AccountState = { revision: 1, initialized: true, documents: { profile: { nome: 'Web' } }, pending: [] };
  await accountDisk.save('web', state, 0);
  expect(await accountDisk.read('web')).toEqual(state);
  const changed = copy(state); changed.revision = 2;
  changed.documents.profile = { nome: 'Outra aba' };
  await accountDisk.save('web', changed, 1);
  await expect(accountDisk.save('web', state, 1)).rejects.toThrow();
  expect(await accountDisk.read('web')).toEqual(changed);
  await accountDisk.remove('web');
  expect(await accountDisk.read('web')).toBeNull();
});
