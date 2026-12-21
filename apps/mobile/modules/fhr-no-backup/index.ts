// JS side of the no-backup-folder module (S5-B3, docs/security/S5-B3-plan.md R3): `noBackupDir()` resolves to the absolute path of the app's no-backup folder, where the encrypted emergency-card database lives.
// The native module is looked up on first call, so a missing module cannot break startup; the call then rejects and the caller keeps no offline copy (fail closed). A path that is not absolute is refused.
import { requireNativeModule } from 'expo';
import { createNoBackupFiles, type RawFiles } from './files.ts';

export { fileNameIn, isBareName, sameFolder } from './files.ts';

interface Native extends RawFiles { noBackupDir(): Promise<string> }

export async function noBackupDir(): Promise<string> {
  const path = await requireNativeModule<Native>('FhrNoBackup').noBackupDir();
  if (typeof path !== 'string' || !path.startsWith('/') || path.includes('\0')) throw new Error('no_backup_dir_invalid');
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

/** writeText, remove, list and exists inside the no-backup folder, by bare file name (see files.ts). */
export const noBackupFiles = createNoBackupFiles(() => requireNativeModule<Native>('FhrNoBackup'));
