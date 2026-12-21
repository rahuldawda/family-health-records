// S5-B3: the phone-side adapters of the offline store's ports: secure storage (the key), the file system (the no-backup folder only) and the folder itself. The encrypted database adapter is in sqlite-adapter.ts.
// Nothing here logs, and no path, key or card text is put in an error.
import { Directory, File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { noBackupDir } from '../../modules/fhr-no-backup/index.ts';
import type { StorePorts } from './emergency-store.ts';

/** The key lives under a fixed name in its own service, not bound to biometrics (ADR-006: the app lock gates the screen). */
const SECURE_OPTIONS: SecureStore.SecureStoreOptions = { keychainService: 'fhr.offline', requireAuthentication: false };

export const secureStorePort: StorePorts['secure'] = {
  get: (name) => SecureStore.getItemAsync(name, SECURE_OPTIONS),
  set: (name, value) => SecureStore.setItemAsync(name, value, SECURE_OPTIONS),
  delete: (name) => SecureStore.deleteItemAsync(name, SECURE_OPTIONS),
};

const uri = (path: string) => (path.startsWith('file://') ? path : `file://${path}`);

/** Only paths inside the no-backup folder are ever handed to it (the store builds them from `dir`). */
export const fileSystemPort: StorePorts['fs'] = {
  async list(dir) {
    const d = new Directory(uri(dir));
    return d.exists ? d.list().map((x) => x.name) : [];
  },
  async exists(path) { return new File(uri(path)).exists; },
  async write(path, text) {
    const f = new File(uri(path));
    if (!f.exists) f.create();
    f.write(text);
  },
  async remove(path) {
    const f = new File(uri(path));
    if (f.exists) f.delete();
  },
};

/** The no-backup folder of the app (docs/security/S5-B3-plan.md R3), where the database lives. Rejects when the native module is missing: the caller then keeps no offline copy. */
export const offlineDir = (): Promise<string> => noBackupDir();
