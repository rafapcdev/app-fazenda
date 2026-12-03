import { AppState, Platform } from 'react-native';
import 'react-native-get-random-values';
import { v4 } from 'uuid';
import { auth, db } from '../../firebase/firebaseConfig';
import { AccountStore, copy, Data } from './accountStore';
import { accountDisk } from './accountDisk';
import { accountTransport } from './accountTransport';

function assertUser(uid: string) {
  if (!uid || auth.currentUser?.uid !== uid) throw new Error('Sessão alterada. Entre novamente para acessar estes dados.');
}
export const accountStore = new AccountStore(accountDisk, accountTransport(db, assertUser), v4);
const listeners = new Set<() => void>();
export const subscribeAccountChanges = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
function notify() { listeners.forEach(listener => listener()); }
export interface AccountRef { uid: string; baseline?: Data; displayed?: Data }
export function accountRef(uid: string, displayed?: Data): AccountRef { assertUser(uid); return { uid, displayed }; }
export async function readAccount(ref: AccountRef) {
  assertUser(ref.uid);
  const data = await accountStore.read(ref.uid);
  assertUser(ref.uid);
  ref.baseline = copy(data);
  return { exists: () => true, data: () => copy(data) };
}
export function appendEntities(item: Data) { return { append: [item] }; }
export async function updateAccount(ref: AccountRef, patch: Data, publicStore?: Data) {
  assertUser(ref.uid);
  const before = { ...(ref.baseline || await accountStore.read(ref.uid)), ...ref.displayed };
  const after = { ...copy(before), ...patch };
  for (const key of ['fazendas', 'animais']) {
    if (patch[key]?.append) after[key] = [...(before[key] || []), ...patch[key].append];
  }
  assertUser(ref.uid);
  await accountStore.write(ref.uid, before, copy(after), publicStore);
  ref.baseline = copy(after);
  notify();
}
export async function createAccount(ref: AccountRef, profile: Data) {
  assertUser(ref.uid);
  await accountStore.create(ref.uid, copy(profile));
  notify();
}
export const countPendingForUser = (uid: string) => accountStore.count(uid);
export async function syncAuthenticatedUser(_firestore: unknown, uid: string) {
  assertUser(uid);
  await accountStore.sync(uid);
  return { status: 'synced', remainingPendingCount: await accountStore.count(uid) };
}
export function subscribeToForegroundSync(onForeground: () => void): () => void {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return () => undefined;
    window.addEventListener('online', onForeground);
    window.addEventListener('focus', onForeground);
    return () => { window.removeEventListener('online', onForeground); window.removeEventListener('focus', onForeground); };
  }
  const subscription = AppState.addEventListener('change', state => { if (state === 'active') onForeground(); });
  return () => subscription.remove();
}
