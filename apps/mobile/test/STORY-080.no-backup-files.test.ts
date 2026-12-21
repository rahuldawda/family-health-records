// STORY-080 (sign-out wipe) on the device: the offline store's file operations run natively inside the no-backup folder (plain java.io), because expo-file-system gave no write permission there, the wipe marker could not be created
// and the wipe never ran. Modules under test: apps/mobile/modules/fhr-no-backup/files.ts (name guard, port), the Kotlin source of the module, apps/mobile/src/offline/adapters.ts, and the failure code of offline-session.ts.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createNoBackupFiles, fileNameIn, isBareName, sameFolder } from '../modules/fhr-no-backup/files.ts';
import { createOfflineSession } from '../src/offline/offline-session.ts';
import codes from '../../../packages/core/src/log-codes.json' with { type: 'json' };

const DIR = '/data/user/0/dev.fhr.app/no_backup';
const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('STORY-080 the name guard', () => {
  it.each(['emergency-cards.db', 'emergency-cards.db-wal', 'emergency-wipe-pending', 'a', 'x.y.z'])('STORY-080 %s is a bare name', (n) => { expect(isBareName(n)).toBe(true); });
  it.each(['', '.', '..', 'a/b', '../x', '/etc/passwd', 'a\\b', 'a\0b', 'x'.repeat(256), 5, null, undefined])('STORY-080 %j is not', (n) => { expect(isBareName(n)).toBe(false); });
  it('STORY-080 a path becomes its bare name only when it is directly inside the no-backup folder', () => {
    expect(fileNameIn(DIR, `${DIR}/emergency-wipe-pending`)).toBe('emergency-wipe-pending');
    expect(fileNameIn(`${DIR}/`, `file://${DIR}/emergency-cards.db`)).toBe('emergency-cards.db');
    for (const bad of [`${DIR}/sub/x`, `${DIR}/../files/x`, `${DIR}`, `${DIR}/`, `${DIR}-evil/x`, '/data/user/0/dev.fhr.app/files/x', 'emergency-wipe-pending', `${DIR}/..`]) expect(() => fileNameIn(DIR, bad), bad).toThrow('outside_no_backup');
    try { fileNameIn(DIR, '/data/secret/CANARY'); } catch (e) { expect(String(e)).not.toContain('CANARY'); }
  });
  it('STORY-080 the same folder is recognised with a file:// prefix and slashes, and nothing else is', () => {
    expect(sameFolder(DIR, `${DIR}/`)).toBe(true); expect(sameFolder(DIR, `file://${DIR}`)).toBe(true);
    expect(sameFolder(DIR, '/data/user/0/dev.fhr.app/files')).toBe(false); expect(sameFolder('', '')).toBe(false);
  });
  it('STORY-080 the port refuses a bad name before asking the native side, and passes a good one through', async () => {
    const raw = { writeText: vi.fn(async () => {}), remove: vi.fn(async () => {}), list: vi.fn(async () => ['a']), exists: vi.fn(async () => true) };
    const port = createNoBackupFiles(() => raw);
    await expect(port.writeText('../x', 'y')).rejects.toThrow('bad_name'); await expect(port.remove('a/b')).rejects.toThrow('bad_name'); await expect(port.exists('')).rejects.toThrow('bad_name');
    expect(raw.writeText).not.toHaveBeenCalled(); expect(raw.remove).not.toHaveBeenCalled();
    await port.writeText('emergency-wipe-pending', '1'); expect(raw.writeText).toHaveBeenCalledWith('emergency-wipe-pending', '1');
    expect(await port.list()).toEqual(['a']);
  });
});

describe('STORY-080 the adapter and the native module', () => {
  it('STORY-080 the offline adapters never use expo-file-system, and the file port goes through the native functions', () => {
    const adapters = read('../src/offline/adapters.ts');
    expect(adapters).not.toMatch(/from 'expo-file-system'|require\('expo-file-system'\)|new File\(|new Directory\(/);
    for (const s of ['noBackupFiles.writeText', 'noBackupFiles.remove', 'noBackupFiles.exists', 'noBackupFiles.list', 'fileNameIn(']) expect(adapters, s).toContain(s);
    expect(read('../src/offline/db-selfcheck-device.ts')).not.toMatch(/from 'expo-file-system'/);
  });
  it('STORY-080 the Kotlin works inside the no-backup folder with java.io, accepts bare names only, and logs and says nothing of names or paths', () => {
    const files = read('../modules/fhr-no-backup/android/src/main/java/dev/fhr/nobackup/NoBackupFiles.kt'); const mod = read('../modules/fhr-no-backup/android/src/main/java/dev/fhr/nobackup/FhrNoBackupModule.kt');
    expect(files).toContain("'/'"); expect(files).toContain("'\\\\'"); expect(files).toContain('name == ".."'); expect(files).toContain("'\\u0000'"); expect(files).toContain('File(dir, name)');
    expect(mod).toContain('getNoBackupFilesDir()'); expect(mod).not.toMatch(/Log\.|println\(|printStackTrace|\.message|expo-file-system/);
    expect([...mod.matchAll(/AsyncFunction\("(\w+)"\)/g)].map((m) => m[1])).toEqual(['noBackupDir', 'writeText', 'remove', 'list', 'exists']);
    expect(files).not.toMatch(/Log\.|println\(|\.message/);
    for (const code of ['bad_name', 'io_failed']) expect(mod).toContain(`"${code}"`);
    expect(read('../modules/fhr-no-backup/android/src/main/AndroidManifest.xml')).not.toMatch(/<uses-permission|<permission|<activity|<service|<receiver|<provider/);
  });
});

describe('STORY-080 a failed wipe is logged as one registered code and the sign-out goes on', () => {
  it('STORY-080 session.end logs offline_wipe_failed (code only, never the error), still clears the local copy and draws the next screen', async () => {
    const log = vi.fn(); const next = vi.fn(); const clear = vi.fn(async () => {});
    const session = createOfflineSession({ store: { open: vi.fn(), remove: vi.fn(), wipe: vi.fn(async () => { throw new Error('EACCES /data/CANARY/no_backup'); }) } as never, local: { clear }, log });
    await session.end('sign_out', next);
    expect(log).toHaveBeenCalledTimes(1); expect(log).toHaveBeenCalledWith('offline_wipe_failed'); expect(JSON.stringify(log.mock.calls)).not.toMatch(/CANARY|EACCES/);
    expect(clear).toHaveBeenCalled(); expect(next).toHaveBeenCalledTimes(1);
  });
  it('STORY-080 a logger that throws does not stop the sign-out, and a wipe that works logs nothing', async () => {
    const next = vi.fn();
    await createOfflineSession({ store: { open: vi.fn(), remove: vi.fn(), wipe: vi.fn(async () => { throw new Error('x'); }) } as never, log: () => { throw new Error('logger'); } }).end('sign_out', next);
    expect(next).toHaveBeenCalledTimes(1);
    const ok = vi.fn(); await createOfflineSession({ store: { open: vi.fn(), remove: vi.fn(), wipe: vi.fn(async () => {}) } as never, log: ok }).end('sign_out', () => {}); expect(ok).not.toHaveBeenCalled();
  });
  it('STORY-080 offline_wipe_failed is a registered event and the offline logger writes it with no field', () => {
    expect(codes.events).toContain('offline_wipe_failed');
    expect(read('../../../packages/core/src/offline-log.ts')).toContain("case 'offline_wipe_failed': log('offline_wipe_failed'); return;");
    expect(read('../src/services.ts')).toContain("log: (e) => offlineLog(e)");
  });
});
