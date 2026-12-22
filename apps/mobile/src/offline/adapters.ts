// S5-B3: the phone-side adapters of the offline store's ports: secure storage (the key), the file system (the no-backup folder only) and the folder itself. The encrypted database adapter is in sqlite-adapter.ts.
// Nothing here logs, and no path, key or card text is put in an error.
import * as SecureStore from 'expo-secure-store';
import { fileNameIn, noBackupDir, noBackupFiles, sameFolder } from '../../modules/fhr-no-backup/index.ts';
import type { StorePorts } from './emergency-store.ts';

/** The key lives under a fixed name in its own service, not bound to biometrics (ADR-006: the app lock gates the screen). */
const SECURE_OPTIONS: SecureStore.SecureStoreOptions = { keychainService: 'fhr.offline', requireAuthentication: false };

export const secureStorePort: StorePorts['secure'] = {
  get: (name) => SecureStore.getItemAsync(name, SECURE_OPTIONS),
  set: (name, value) => SecureStore.setItemAsync(name, value, SECURE_OPTIONS),
  delete: (name) => SecureStore.deleteItemAsync(name, SECURE_OPTIONS),
};

/** The no-backup folder, asked once. The store passes full paths; each is mapped to a bare name inside it and anything outside is refused. */
let root: Promise<string> | undefined;
const folder = (): Promise<string> => (root ??= noBackupDir());

/**
 * The file system of the offline store: the no-backup folder only, through our own native functions (plain java.io). expo-file-system is NOT used here: it gives read and write only under the files and cache folders, so
 * creating the wipe marker in the no-backup folder threw and the sign-out wipe never ran (device logs, 21 Dec 2026). Nothing here logs, and no path is put in an error.
 */
export const fileSystemPort: StorePorts['fs'] = {
  async list(dir) {
    if (!sameFolder(await folder(), dir)) throw new Error('outside_no_backup');
    return noBackupFiles.list();
  },
  async exists(path) { return noBackupFiles.exists(fileNameIn(await folder(), path)); },
  async write(path, text) { await noBackupFiles.writeText(fileNameIn(await folder(), path), text); },
  async remove(path) { await noBackupFiles.remove(fileNameIn(await folder(), path)); },
};

/** The no-backup folder of the app (docs/security/S5-B3-plan.md R3), where the database lives. Rejects when the native module is missing: the caller then keeps no offline copy. */
export const offlineDir = (): Promise<string> => noBackupDir();
