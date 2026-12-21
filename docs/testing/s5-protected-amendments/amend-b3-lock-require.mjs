#!/usr/bin/env node
// Amendment to ONE PROTECTED test (qa-lead, 21 Dec 2026), #92 (S5-B3), after the security job found `E2E_BACKGROUND_LOCK_MS` in the production Hermes bundle: the ternary drops the dead branch, but a top-level import of
// lock-timeout.ts still ships the module and its export name. The call site must use the pattern AppRoot already uses for E2E-only code (the crash link, the engines self-test): the require is INSIDE the flag branch, so Metro's
// constant folding removes it before the dependencies are collected:
//   backgroundMs: process.env.EXPO_PUBLIC_E2E_STANDIN === '1' ? (require('./lock-timeout.ts') as typeof import('./lock-timeout.ts')).E2E_BACKGROUND_LOCK_MS : undefined
// R7.2 of apps/mobile/test/STORY-051.lock-timeout-override.test.ts now requires that form (replacing the plain ternary of amend-b3-lock-ternary.mjs), and, over EVERY file under apps/mobile/src (security): fails if any file
// imports lock-timeout.ts statically, and fails if any file other than the one that makes the lock requires it, or requires it more than once there. Only the in-branch require form is allowed.
// Kept: the constant is 5000, the helper cases, the single createAppLock call, no other module sets backgroundMs, and no call of backgroundLockMs at the call site.
//
//   node docs/testing/s5-protected-amendments/amend-b3-lock-require.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b3-lock-require.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'apps/mobile/test/STORY-051.lock-timeout-override.test.ts';
const edits = [
  ["// The app passes `process.env.EXPO_PUBLIC_E2E_STANDIN === '1' ? E2E_BACKGROUND_LOCK_MS : undefined` (the literal ternary, no function call: a call keeps the constant in the bundle and minification renames it) as `backgroundMs`",
   "// The app passes `process.env.EXPO_PUBLIC_E2E_STANDIN === '1' ? (require('./lock-timeout.ts') as typeof import('./lock-timeout.ts')).E2E_BACKGROUND_LOCK_MS : undefined` (the literal ternary with the require INSIDE the flag branch, and no static import of lock-timeout.ts anywhere: a top-level import ships the module and the name) as `backgroundMs`"],
  ["    expect(text).toMatch(/backgroundMs\\s*:\\s*process\\.env\\.EXPO_PUBLIC_E2E_STANDIN\\s*===\\s*'1'\\s*\\?\\s*E2E_BACKGROUND_LOCK_MS\\s*:\\s*undefined/); expect(text).toMatch(/createAppLock\\(/);\n",
   "    expect(text).toMatch(/backgroundMs\\s*:\\s*process\\.env\\.EXPO_PUBLIC_E2E_STANDIN\\s*===\\s*'1'\\s*\\?\\s*\\(\\s*require\\(\\s*'\\.\\/lock-timeout\\.ts'\\s*\\)\\s*as\\s+typeof\\s+import\\(\\s*'\\.\\/lock-timeout\\.ts'\\s*\\)\\s*\\)\\s*\\.E2E_BACKGROUND_LOCK_MS\\s*:\\s*undefined/); expect(text).toMatch(/createAppLock\\(/);\n"
   + "    expect(text.match(/require\\(\\s*['\"][^'\"]*lock-timeout/g) ?? [], 'one require of lock-timeout.ts at the call site').toHaveLength(1);\n"
   + "    for (const f of files(src).filter((x) => !x.endsWith('lock-timeout.ts'))) {\n"
   + "      const t = strip(readFileSync(f, 'utf8'));\n"
   + "      expect(t, `${f} must not import lock-timeout.ts statically`).not.toMatch(/\\bfrom\\s*['\"][^'\"]*lock-timeout(\\.ts)?['\"]|^\\s*import\\s*['\"][^'\"]*lock-timeout/m);\n"
   + "      if (f !== join(src, maker)) expect(t, `${f} must not require lock-timeout.ts`).not.toMatch(/require\\(\\s*['\"][^'\"]*lock-timeout/);\n"
   + "    }\n"],
];

const text = readFileSync(resolve(root, file), 'utf8');
const problems = edits.filter(([old]) => text.split(old).length - 1 !== 1).map(([old]) => `${file}: expected the old text exactly once: ${old.slice(0, 70)}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), edits.reduce((t, [old, neu]) => t.replace(old, () => neu), text));
process.stdout.write(`amended ${file}\n`);
