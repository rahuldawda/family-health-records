// STORY-089 (qa-lead): the switch that points the update check at the local mock exists only in the test build.
// The proof on a real build is the existing dist scan (`security` job on every PR, and release.yml on the signed APK): the mock address holds `__fhr_e2e`, one of its markers.
// This test keeps that true: the address is written once, behind the literal E2E flag that Metro removes, and the scan finds it if it ever reaches a build.
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { scanFolders } from '../../scripts/ci/check-no-standin-in-artefacts.ts';

const root = resolve(import.meta.dirname, '../..');
const MOCK = 'http://10.0.2.2:54992/__fhr_e2e/update/releases/latest';
const files = (dir: string): string[] => readdirSync(join(root, dir)).flatMap((n) => (statSync(join(root, dir, n)).isDirectory() ? files(`${dir}/${n}`) : /\.tsx?$/.test(n) ? [`${dir}/${n}`] : []));

describe('STORY-089 the mock endpoint is only in the test build', () => {
  it('STORY-089 AC3 the app names the mock once, on the same line as the literal E2E flag', () => {
    const lines = files('apps/mobile/src').flatMap((f) => readFileSync(join(root, f), 'utf8').split('\n').filter((l) => l.includes('54992')).map((l) => ({ f, l })));
    expect(lines.map((x) => x.f)).toHaveLength(1);
    expect(lines[0]!.l).toContain("process.env.EXPO_PUBLIC_E2E_STANDIN === '1'");
    expect(lines[0]!.l).toContain(MOCK);
  });
  it('STORY-089 AC3 the shared code and the app config do not name it', () => {
    for (const f of [...files('packages/core/src'), 'apps/mobile/app.config.ts']) expect(readFileSync(join(root, f), 'utf8'), f).not.toMatch(/54992|__fhr_e2e\/update/);
  });
  it('STORY-089 AC3 the release dist scan refuses a build that holds it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fhr-089-'));
    try {
      writeFileSync(join(dir, 'bundle.hbc'), `x${MOCK}x`);
      expect(scanFolders([dir]).map((f) => f.marker)).toContain('__fhr_e2e');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
