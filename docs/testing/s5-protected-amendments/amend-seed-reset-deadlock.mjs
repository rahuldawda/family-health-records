#!/usr/bin/env node
// Amendment to ONE PROTECTED helper (team lead, 31 Dec 2026, fast path: test set-up only, no assertion changes): psqlDb in e2e/support/seed.ts.
// Job 163675110082 (nightly of 31 Dec): the reset before the STORY-117 flow ended with "ERROR: deadlock detected". The reset empties the family tables; the app of the flow before was still open.
// run-maestro.sh now closes the app before every reset it starts itself, but the driver scripts (STORY-009, 010, 011) reset between their own flows, and a request can still be under way when the app closes.
// So the reset, and only the reset (the statement that truncates the family tables), runs again when Postgres answers exactly "deadlock detected": at most 3 runs in all, 1 s and 2 s apart, each one with a
// ::warning in the log. It is one `psql -c` string without begin or commit, so Postgres has undone all of it. Every other error and every other statement fails at once, as before.
//   node docs/testing/s5-protected-amendments/amend-seed-reset-deadlock.mjs --check
//   node docs/testing/s5-protected-amendments/amend-seed-reset-deadlock.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const F = 'e2e/support/seed.ts';
const OLD = [
  "    const r = spawnSync('psql', [url, '-X', '-q', '-t', '-A', '-F', '\\t', '-v', 'ON_ERROR_STOP=1', '-c', sql], { encoding: 'utf8' });",
  '',
].join('\n');
const NEW = [
  "    const psql = () => spawnSync('psql', [url, '-X', '-q', '-t', '-A', '-F', '\\t', '-v', 'ON_ERROR_STOP=1', '-c', sql], { encoding: 'utf8' });",
  '    let r = psql();',
  '    // Only the reset, and only this error: a request of the app that is still under way and the TRUNCATE can lock each other out. Postgres has undone the whole reset, so it can run again.',
  "    for (let n = 1; n < 3 && r.status !== 0 && /^\\s*truncate public\\./m.test(sql) && /^ERROR:\\s+deadlock detected$/m.test(r.stderr ?? ''); n += 1) {",
  "      console.error(`::warning title=Test reset ran again::the reset and a request that was still under way locked each other out (deadlock detected); run ${n + 1} of 3`);",
  '      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, n * 1000);',
  '      r = psql();',
  '    }',
  '',
].join('\n');
const text = readFileSync(resolve(root, F), 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${F}: expected the old text exactly once, found ${n} (already amended?). Nothing was changed.\n`); process.exit(1); }
if (process.argv.includes('--check')) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, F), text.replace(OLD, () => NEW));
process.stdout.write(`amended ${F}\n`);
