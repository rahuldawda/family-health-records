// STORY-051 R3 (S5-B3, security plan): the JS wrapper of the no-backup-folder module. Module under test: apps/mobile/modules/fhr-no-backup/index.ts. The native side (Context.getNoBackupFilesDir) runs only on a device.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({ noBackupDir: vi.fn<() => Promise<string>>() }));
const require_ = vi.hoisted(() => vi.fn((_name: string) => native));
vi.mock('expo', () => ({ requireNativeModule: require_ }));

import { noBackupDir as noBackupDirJs } from '../modules/fhr-no-backup/index.ts';

describe('STORY-051 R3 the no-backup folder path', () => {
  beforeEach(() => { native.noBackupDir.mockReset(); require_.mockClear(); });
  it('STORY-051 R3 it asks the FhrNoBackup module and returns the absolute path without a trailing slash', async () => {
    native.noBackupDir.mockResolvedValue('/data/user/0/dev.fhr.app/no_backup/');
    expect(await noBackupDirJs()).toBe('/data/user/0/dev.fhr.app/no_backup');
    expect(require_).toHaveBeenCalledWith('FhrNoBackup');
  });
  it('STORY-051 R3 a path that is not absolute, empty or not text is refused (the caller then keeps no offline copy)', async () => {
    for (const bad of ['', 'no_backup', 'files/x', '/data/\0x']) { native.noBackupDir.mockResolvedValue(bad); await expect(noBackupDirJs()).rejects.toThrow('no_backup_dir_invalid'); }
    native.noBackupDir.mockResolvedValue(undefined as unknown as string); await expect(noBackupDirJs()).rejects.toThrow('no_backup_dir_invalid');
  });
  it('STORY-051 R3 a missing native module rejects instead of returning a made-up path', async () => {
    require_.mockImplementationOnce(() => { throw new Error('module not found'); });
    await expect(noBackupDirJs()).rejects.toThrow('module not found');
  });
  it('STORY-051 R3 the module declares no permission and no component, and exposes only the folder path and four file operations by bare name', async () => {
    const { readFileSync } = await import('node:fs');
    const dir = new URL('../modules/fhr-no-backup/android/src/main/', import.meta.url);
    const manifest = readFileSync(new URL('AndroidManifest.xml', dir), 'utf8');
    expect(manifest).not.toMatch(/<uses-permission|<permission|<activity|<service|<receiver|<provider/);
    const kt = readFileSync(new URL('java/dev/fhr/nobackup/FhrNoBackupModule.kt', dir), 'utf8');
    const files = readFileSync(new URL('java/dev/fhr/nobackup/NoBackupFiles.kt', dir), 'utf8');
    expect([...kt.matchAll(/AsyncFunction\("(\w+)"\)/g)].map((m) => m[1])).toEqual(['noBackupDir', 'writeText', 'remove', 'list', 'exists']); expect(kt).toContain('getNoBackupFilesDir()');
    expect(kt + files).not.toMatch(/FileInputStream|FileOutputStream|java\.net|SharedPreferences|Log\./);
  });
});
