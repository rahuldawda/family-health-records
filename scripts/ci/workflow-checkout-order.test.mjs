// A step that runs a file of the repository, or a local action, needs the checkout step before it in the same job. android-flows.yml broke this from its first
// version: `bash scripts/ci/e2e-env.sh` ran before the checkout, so every manual run stopped with exit code 127 (run 51265969988, 23 Dec 2026). The same workflow
// also started Supabase without installing its CLI (run 51266296590), so a job that runs start-supabase.sh needs supabase/setup-cli before it.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const dir = resolve(import.meta.dirname, '../../.github/workflows');
const USES_REPO_FILE = /\b(?:bash|sh|node|source)\s+(?:-\S+\s+)*(?:\.\/)?(?:scripts|ops|e2e|docs|backend|apps|packages)\/|^\s*-?\s*uses:\s*\.\//;

/** Lines that start Supabase in a job that has not installed the CLI, as "job line: text". */
export function supabaseWithoutCli(yaml) {
  const bad = []; let job = ''; let cli = false;
  yaml.split('\n').forEach((line, i) => {
    const start = /^ {2}([\w-]+):\s*(?:#.*)?$/.exec(line);
    if (start) { job = start[1]; cli = false; return; }
    if (/^\s*#/.test(line)) return;
    if (/uses:\s*supabase\/setup-cli@/.test(line)) cli = true;
    else if (!cli && /scripts\/ci\/start-supabase\.sh/.test(line)) bad.push(`${job} ${i + 1}: ${line.trim()}`);
  });
  return bad;
}

/** Lines that use a repository file before the job's checkout, as "job line: text". */
export function usesBeforeCheckout(yaml) {
  const bad = []; let inJobs = false; let job = ''; let checkedOut = false;
  yaml.split('\n').forEach((line, i) => {
    if (/^\S/.test(line)) inJobs = /^jobs:/.test(line);
    const start = inJobs ? /^ {2}([\w-]+):\s*(?:#.*)?$/.exec(line) : null;
    if (start) { job = start[1]; checkedOut = false; return; }
    if (!job || /^\s*#/.test(line) || /^\s*-?\s*name:/.test(line)) return;
    if (/uses:\s*actions\/checkout@/.test(line)) checkedOut = true;
    else if (!checkedOut && USES_REPO_FILE.test(line)) bad.push(`${job} ${i + 1}: ${line.trim()}`);
  });
  return bad;
}

test('the check sees a script and a local action that run before the checkout, and forgets the checkout of the job before', () => {
  const wf = (a, b) => `on: push\njobs:\n  one:\n    steps:\n      - uses: actions/checkout@abc\n      - run: bash scripts/ci/a.sh\n  two:\n    steps:\n${a}\n${b}\n`;
  const co = '      - uses: actions/checkout@abc';
  assert.equal(usesBeforeCheckout(wf('      - run: bash scripts/ci/a.sh', co)).length, 1);
  assert.equal(usesBeforeCheckout(wf('      - uses: ./.github/actions/setup', co)).length, 1);
  assert.deepEqual(usesBeforeCheckout(wf(co, '      - run: bash scripts/ci/a.sh')), []);
  assert.equal(usesBeforeCheckout(wf('      - run: node --test --test-reporter=spec scripts/ci/a.mjs', co)).length, 1);
  // options in a row are read once each: a long line of them may not hang the check (CodeQL js/redos)
  assert.equal(usesBeforeCheckout(wf(`      - run: bash ${'-- -'.repeat(5000)}`, co)).length, 0);
});

test('the check sees a job that starts Supabase without the CLI', () => {
  const run = '      - run: bash scripts/ci/start-supabase.sh --workdir backend';
  assert.equal(supabaseWithoutCli(`jobs:\n  one:\n    steps:\n      - uses: supabase/setup-cli@abc\n${run}\n  two:\n    steps:\n${run}`).length, 1);
});

for (const file of readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))) {
  const yaml = readFileSync(join(dir, file), 'utf8');
  test(`${file}: no job uses a repository file before its checkout`, () => assert.deepEqual(usesBeforeCheckout(yaml), []));
  test(`${file}: no job starts Supabase before installing its CLI`, () => assert.deepEqual(supabaseWithoutCli(yaml), []));
}
