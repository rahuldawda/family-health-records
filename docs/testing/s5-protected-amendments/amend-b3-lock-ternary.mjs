#!/usr/bin/env node
// Amendment to ONE PROTECTED test (qa-lead, 21 Dec 2026), #92 (S5-B3), security requirement: the call site of createAppLock must be the literal ternary
//   backgroundMs: process.env.EXPO_PUBLIC_E2E_STANDIN === '1' ? E2E_BACKGROUND_LOCK_MS : undefined
// so Metro removes the constant from every build that is not the E2E build. A function call keeps it in the bundle and minification renames it, which hides it from the artefact guard. The R7.2 case of
// apps/mobile/test/STORY-051.lock-timeout-override.test.ts pinned the call `backgroundLockMs(process.env.EXPO_PUBLIC_E2E_STANDIN)`; it now pins the ternary, and asserts the call site does not call the helper.
// Kept: the constant is 5000, backgroundLockMs stays a tested helper (only '1' gives 5000; undefined, '', '0', 'true', ' 1' and the rest give undefined), the clamp cases of STORY-078.lock-timer-override.test.ts, the
// single call of createAppLock, and the rule that no other module sets backgroundMs.
//
//   node docs/testing/s5-protected-amendments/amend-b3-lock-ternary.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b3-lock-ternary.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'apps/mobile/test/STORY-051.lock-timeout-override.test.ts';
const edits = [
  ["// The app passes `backgroundLockMs(process.env.EXPO_PUBLIC_E2E_STANDIN)` as `backgroundMs` to createAppLock, in the one place the lock is made,",
   "// The app passes `process.env.EXPO_PUBLIC_E2E_STANDIN === '1' ? E2E_BACKGROUND_LOCK_MS : undefined` (the literal ternary, no function call: a call keeps the constant in the bundle and minification renames it) as `backgroundMs` to createAppLock, in the one place the lock is made,"],
  ["    expect(text).toMatch(/backgroundMs\\s*:\\s*backgroundLockMs\\(\\s*process\\.env\\.EXPO_PUBLIC_E2E_STANDIN\\s*\\)/); expect(text).toMatch(/createAppLock\\(/);\n",
   "    expect(text).toMatch(/backgroundMs\\s*:\\s*process\\.env\\.EXPO_PUBLIC_E2E_STANDIN\\s*===\\s*'1'\\s*\\?\\s*E2E_BACKGROUND_LOCK_MS\\s*:\\s*undefined/); expect(text).toMatch(/createAppLock\\(/);\n"
   + "    expect(text, 'the call site holds the ternary, not a call of the helper').not.toMatch(/backgroundLockMs\\s*\\(/);\n"],
];

const text = readFileSync(resolve(root, file), 'utf8');
const problems = edits.filter(([old]) => text.split(old).length - 1 !== 1).map(([old]) => `${file}: expected the old text exactly once: ${old.slice(0, 70)}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), edits.reduce((t, [old, neu]) => t.replace(old, () => neu), text));
process.stdout.write(`amended ${file}\n`);
