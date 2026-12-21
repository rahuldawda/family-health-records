// STORY-051 R7.2 and STORY-078 (S5-B3, Android): the E2E-only shortening of the background lock time, and proof that a release build cannot have it. Module under test: apps/mobile/src/lock-timeout.ts
//   E2E_BACKGROUND_LOCK_MS = 5000
//   backgroundLockMs(flag: string | undefined): number | undefined      '1' (the value of EXPO_PUBLIC_E2E_STANDIN in the E2E build) gives E2E_BACKGROUND_LOCK_MS; anything else gives undefined (the 5-minute default)
// The app passes `process.env.EXPO_PUBLIC_E2E_STANDIN === '1' ? (require('./lock-timeout.ts') as typeof import('./lock-timeout.ts')).E2E_BACKGROUND_LOCK_MS : undefined` (the literal ternary with the require INSIDE the flag branch, and no static import of lock-timeout.ts anywhere: a top-level import ships the module and the name) as `backgroundMs` to createAppLock, in the one place the lock is made, and `E2E_BACKGROUND_LOCK_MS` is named in the artefact guard (amend-b3-lock-timeout.mjs), so a
// release build that holds it fails the dist scan. The literal flag test `process.env.EXPO_PUBLIC_E2E_STANDIN === '1'` is how Metro drops the branch from every other build, so it must stand in the source as that literal text.
// Contract: docs/testing/s5/S5-B3.md.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { E2E_BACKGROUND_LOCK_MS, backgroundLockMs } from '../src/lock-timeout.ts';

const src = resolve(import.meta.dirname, '../src');
const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(d, e.name)] : []));
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('STORY-051 the E2E lock time', () => {
  it('STORY-051 it is 5 seconds, and only the E2E flag "1" turns it on', () => {
    expect(E2E_BACKGROUND_LOCK_MS).toBe(5000); expect(backgroundLockMs('1')).toBe(5000);
    for (const f of [undefined, '', '0', 'true', 'yes', '11', ' 1', '1 ']) expect(backgroundLockMs(f), JSON.stringify(f)).toBeUndefined();
  });
  it('STORY-051 R7.2 the constant is used in one place only, the module that holds it and the one that makes the lock, behind the literal flag test', () => {
    const users = files(src).filter((f) => /E2E_BACKGROUND_LOCK_MS|backgroundLockMs/.test(strip(readFileSync(f, 'utf8')))).map((f) => f.slice(src.length + 1)).sort();
    expect(users.length).toBeGreaterThanOrEqual(2); expect(users.length).toBeLessThanOrEqual(3); expect(users).toContain('lock-timeout.ts');
    const maker = users.find((u) => u !== 'lock-timeout.ts')!; const text = strip(readFileSync(join(src, maker), 'utf8'));
    expect(text).toMatch(/backgroundMs\s*:\s*process\.env\.EXPO_PUBLIC_E2E_STANDIN\s*===\s*'1'\s*\?\s*\(\s*require\(\s*'\.\/lock-timeout\.ts'\s*\)\s*as\s+typeof\s+import\(\s*'\.\/lock-timeout\.ts'\s*\)\s*\)\s*\.E2E_BACKGROUND_LOCK_MS\s*:\s*undefined/); expect(text).toMatch(/createAppLock\(/);
    expect(text.match(/require\(\s*['"][^'"]*lock-timeout/g) ?? [], 'one require of lock-timeout.ts at the call site').toHaveLength(1);
    for (const f of files(src).filter((x) => !x.endsWith('lock-timeout.ts'))) {
      const t = strip(readFileSync(f, 'utf8'));
      expect(t, `${f} must not import lock-timeout.ts statically`).not.toMatch(/\bfrom\s*['"][^'"]*lock-timeout(\.ts)?['"]|^\s*import\s*['"][^'"]*lock-timeout/m);
      if (f !== join(src, maker)) expect(t, `${f} must not require lock-timeout.ts`).not.toMatch(/require\(\s*['"][^'"]*lock-timeout/);
    }
    expect(text, 'the call site holds the ternary, not a call of the helper').not.toMatch(/backgroundLockMs\s*\(/);
  });
  it('STORY-051 R7.2 no other module changes how long the app may stay in the background: no second timer of that kind, no other call of createAppLock', () => {
    const calls = files(src).filter((f) => /createAppLock\(/.test(strip(readFileSync(f, 'utf8')))); expect(calls).toHaveLength(1);
    for (const f of files(src)) expect(strip(readFileSync(f, 'utf8')), f).not.toMatch(/backgroundMs\s*:\s*\d/);
  });
});
