// STORY-095 and STORY-001 R2 (OD-022, OD-043): the release build holds the real package id, the test build the test id, each written in one place, and the app's own id is read from the running app,
// never assumed. The Kotlin side is checked as source: it compiles only in CI (scripts/ci/check-release-id.sh).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { IntakeNative } from '../modules/fhr-intake/port.ts';
import { E2E_PACKAGE_ID, RELEASE_PACKAGE_ID } from '../package-id.ts';
import { createIntake } from '../src/upload/intake.ts';

const root = resolve(import.meta.dirname, '..');
const source = (p: string) => readFileSync(join(root, p), 'utf8');

const native = vi.hoisted(() => ({ module: null as unknown }));
vi.mock('expo', () => ({ requireNativeModule: () => { if (!native.module) throw new Error('not in this build'); return native.module; } }));

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); native.module = null; });

const config = async (e2e: string) => {
  vi.stubEnv('EXPO_PUBLIC_E2E_STANDIN', e2e);
  vi.resetModules();
  return (await import('../app.config.ts')).default;
};
/** Shipped sources under `dir`: no tests, no generated folders. */
const files = (dir: string): string[] => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((f) => {
  const p = `${dir}/${f.name}`;
  if (f.isDirectory()) return ['node_modules', 'build', 'test', 'androidTest'].includes(f.name) ? [] : files(p);
  return /\.(ts|tsx|kt|xml|gradle|json|pro)$/.test(f.name) ? [p] : [];
});

describe('STORY-095 AC1 the package id of each build', () => {
  it('STORY-095 AC1 the release build, Android and iOS, holds the real id', async () => {
    const c = await config('');
    expect([RELEASE_PACKAGE_ID, c.android?.package, c.ios?.bundleIdentifier]).toEqual(['in.rahuldawda.familyhealth', 'in.rahuldawda.familyhealth', 'in.rahuldawda.familyhealth']);
    expect(c.name).toBe('Family Health Records');
  });
  it('STORY-095 AC1 the test build holds the test id, so it can never block the install of the real app', async () => {
    expect((await config('1')).android?.package).toBe(E2E_PACKAGE_ID);
    expect(E2E_PACKAGE_ID).toBe('dev.fhr.app');
  });
  it('STORY-095 AC1 the real id is written in package-id.ts and in no other shipped file of the app', () => {
    const shipped = ['app.config.ts', 'app-link.ts', 'package-id.ts', ...['src', 'plugins', 'scripts', 'app', 'modules'].flatMap(files)];
    expect(shipped.filter((f) => statSync(join(root, f)).isFile() && source(f).includes(RELEASE_PACKAGE_ID))).toEqual(['package-id.ts']);
  });
});

describe('STORY-001 R2 the app\'s own id comes from the running app', () => {
  const copier = () => ({ copyIntake: vi.fn(async () => ({ ok: true as const, path: '/inbox/a', size: 1, kind: 'pdf' as const })) });
  it.each([RELEASE_PACKAGE_ID, E2E_PACKAGE_ID])('STORY-001 R2 the module answers the installed package, %s', async (id) => {
    native.module = { packageName: () => id };
    const { appInfo } = await import('../modules/fhr-app-info/index.ts');
    expect(appInfo.packageName()).toBe(id);
  });
  it('STORY-001 R2 no module: the id is unknown, and then nothing is copied', async () => {
    const { appInfo } = await import('../modules/fhr-app-info/index.ts');
    expect(appInfo.packageName()).toBeNull();
    const n = copier();
    const intake = createIntake({ native: n as unknown as IntakeNative, packageName: null, maxInputBytes: 10 });
    expect(await intake.copy('content://other.app/x', null)).toEqual({ ok: false, code: 'unreadable' });
    expect(n.copyIntake).not.toHaveBeenCalled();
  });
  it('STORY-001 R2 the upload wiring asks the module, and Kotlin answers with its own context', () => {
    expect(source('src/upload/nativeUpload.ts')).toContain('packageName: appInfo.packageName()');
    expect(source('modules/fhr-app-info/android/src/main/java/dev/fhr/appinfo/FhrAppInfoModule.kt')).toMatch(/Function\("packageName"\) \{\s+appContext\.reactContext\?\.packageName/);
  });
});
