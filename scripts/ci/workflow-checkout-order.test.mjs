// A step that runs a file of the repository, or a local action, needs the checkout step before it in the same job. android-flows.yml broke this from its first
// version: `bash scripts/ci/e2e-env.sh` ran before the checkout, so every manual run stopped with exit code 127 (run 51265969988, 23 Dec 2026).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const dir = resolve(import.meta.dirname, '../../.github/workflows');
const USES_REPO_FILE = /\b(?:bash|sh|node|source)\s+(?:--?[\w=-]+\s+)*(?:\.\/)?(?:scripts|ops|e2e|docs|backend|apps|packages)\/|^\s*-?\s*uses:\s*\.\//;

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
});

for (const file of readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))) {
  test(`${file}: no job uses a repository file before its checkout`, () => {
    assert.deepEqual(usesBeforeCheckout(readFileSync(join(dir, file), 'utf8')), []);
  });
}
