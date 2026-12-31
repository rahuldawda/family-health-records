// A test reset empties the family tables. When the app of the flow before is still open, its reads and the TRUNCATE can lock each other out ("deadlock detected", jobs 159848706723 and 163675110082).
// So the Android scripts close the app before every reset, and the reset runs again on exactly that error. Run: node --test scripts/ci/test-reset.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url);

// A call that starts a reset: a seed script with a `seed...` command, or with a command that comes in as an argument. The steps that only read or change one row are not resets.
const RESET = /\bnode (scripts\/ci\/maestro-seed\.ts|e2e\/support\/seed-[a-z0-9-]+\.ts)(?! (db-now|check-ack|"\$@"))/;
// These run the seed command they are given; each closes the app first (checked below).
const WRAPPERS = ['s114_world', 's015_seed'];
const openResets = (text) => {
  const lines = text.split('\n');
  return lines.map((line, i) => ({ line: line.trim(), n: i + 1, before: lines.slice(Math.max(0, i - 5), i + 1) }))
    .filter(({ line }) => !line.startsWith('#') && RESET.test(line.replace(/\s#.*/, '')) && !WRAPPERS.some((w) => line.startsWith(`${w} `)))
    .filter(({ before }) => !before.some((l) => /(^|[\s{;)])stop_app(;|$|\s)/.test(l.replace(/#.*/, ''))))
    .map(({ line, n }) => `${n}: ${line}`);
};
for (const file of ['run-maestro.sh', 's5a7-checks.sh']) {
  test(`${file} closes the app before every reset`, () => {
    const text = readFileSync(new URL(`scripts/ci/${file}`, root), 'utf8');
    assert.ok(text.split('\n').some((l) => RESET.test(l)), 'no reset found: the pattern no longer fits');
    assert.deepEqual(openResets(text), []);
  });
}
test('the check finds a reset with the app open', () => {
  assert.equal(openResets('a() {\n  node scripts/ci/maestro-seed.ts seed-joined\n}').length, 1);
  assert.equal(openResets('# stop_app\nnode e2e/support/seed-disclaimer.ts seed-x').length, 1);
  assert.equal(openResets('stop_app\nnode e2e/support/seed-disclaimer.ts seed-x').length, 0);
  assert.equal(openResets('since="$(node e2e/support/seed-unrun-flows.ts db-now)"').length, 0);
});
test('the wrappers close the app themselves', () => {
  const text = readFileSync(new URL('scripts/ci/run-maestro.sh', root), 'utf8');
  for (const w of WRAPPERS) assert.match(text, new RegExp(`^${w}\\(\\) \\{[^\\n]*\\n(  local [^\\n]*\\n)?  stop_app\\n`, 'm'), w);
});

// The reset with a stand-in for psql that answers `error` on its first `failures` runs.
const reset = ({ failures, error, sql = 'resetSql()' }) => {
  const dir = mkdtempSync(join(tmpdir(), 'reset-'));
  try {
    writeFileSync(join(dir, 'psql'), `#!/bin/sh\necho run >> '${dir}/runs'\n[ "$(wc -l < '${dir}/runs')" -gt ${failures} ] && exit 0\nprintf '%s\\n' 'NOTICE:  truncate cascades' '${error}' >&2\nexit 1\n`);
    chmodSync(join(dir, 'psql'), 0o755);
    const js = `import { psqlDb, resetSql } from './e2e/support/seed.ts';
Atomics.wait = (a, i, v, ms) => { console.log('pause ' + ms); return 'timed-out'; };
await psqlDb('postgresql://postgres:postgres@127.0.0.1:54322/postgres').exec(${sql}).then(() => console.log('done'), (e) => console.log(e.message));`;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', js], { encoding: 'utf8', cwd: root, env: { ...process.env, PATH: `${dir}:${process.env.PATH}` } });
    return { out: r.stdout, err: r.stderr, runs: existsSync(join(dir, 'runs')) ? readFileSync(join(dir, 'runs'), 'utf8').trim().split('\n').length : 0 };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
const DEADLOCK = 'ERROR:  deadlock detected';
test('a reset that was locked out runs again, and says so', () => {
  const r = reset({ failures: 1, error: DEADLOCK });
  assert.equal(r.out, 'pause 1000\ndone\n', r.err);
  assert.equal(r.runs, 2);
  assert.match(r.err, /::warning title=Test reset ran again::.*run 2 of 3/);
});
test('a reset that is locked out every time fails after 3 runs', () => {
  const r = reset({ failures: 9, error: DEADLOCK });
  assert.equal(r.out, 'pause 1000\npause 2000\npsql failed: ERROR:  deadlock detected\n', r.err);
  assert.equal(r.runs, 3);
});
test('a reset with any other error fails at once', () => {
  const r = reset({ failures: 1, error: 'ERROR:  reset refused: this database holds accounts that are not test accounts' });
  assert.match(r.out, /^psql failed: ERROR: {2}reset refused/, r.err);
  assert.equal(r.runs, 1);
});
test('a statement that is not the reset fails at once, also on a deadlock', () => {
  const r = reset({ failures: 1, error: DEADLOCK, sql: `"update public.accounts set ui_mode = 'calm'"` });
  assert.equal(r.out, 'psql failed: ERROR:  deadlock detected\n', r.err);
  assert.equal(r.runs, 1);
});
