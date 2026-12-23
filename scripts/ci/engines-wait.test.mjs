// Self-test for scripts/ci/engines-wait.sh and engines-report-finished.mjs (docs/CI.md, "Engine self-test: what ended the driver"). Run: node --test scripts/ci/engines-wait.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { isFinished, SECTIONS } from './engines-report-finished.mjs';

const script = join(import.meta.dirname, 'engines-wait.sh').replaceAll('\\', '/');
const whole = { runtime: {}, smoke: [], h1: {}, fixtures: [], timing: {}, memory: {}, caps: [] };
const finished = JSON.stringify(whole);
const halfway = '{"stage":"memory","atMs":93187}';

/** engines_wait against a made-up device: what `pidof` and `cat` of the report answer. */
function wait(pidof, cat, limit = 2) {
  const dir = mkdtempSync(join(tmpdir(), 'fhr-wait-'));
  try {
    writeFileSync(join(dir, 'adb'), `#!/bin/sh\ncase "$*" in *pidof*) ${pidof} ;; *engines-report.json*) ${cat} ;; esac\n`);
    chmodSync(join(dir, 'adb'), 0o755);
    return spawnSync('bash', ['-c', `set -euo pipefail; source '${script}'; engines_wait dev.fhr.app ${limit} 1`], { encoding: 'utf8', timeout: 60_000, env: { ...process.env, PATH: `${dir}:${process.env.PATH}` } });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const says = (text) => `printf '%s' '${text}'`;

test('the finished report with the app alive passes', () => {
  const r = wait('echo 4001', says(finished));
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('a half-way, partly written, empty or incomplete report never passes', () => {
  for (const text of [halfway, finished.slice(0, -1), '', '{}', 'null', JSON.stringify({ ...whole, stage: 'memory' })]) assert.equal(isFinished(text), false, text);
  for (const s of SECTIONS) assert.equal(isFinished(JSON.stringify({ ...whole, [s]: undefined })), false, `without ${s}`);
  const r = wait('echo 4001', says(halfway));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /no finished report within 2 s.*"stage":"memory"/);
});

test('the app gone is a failure, at once, whatever the report says', () => {
  for (const text of [halfway, finished]) {
    const r = wait('echo gone', says(text), 30);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /the app process is gone/);
  }
});

test('a device that does not answer is not a pass, also with a finished report', () => {
  assert.equal(wait('exit 1', says(finished)).status, 1);
  assert.equal(wait('echo 4001', 'exit 1').status, 1);
});

test('run-engines-selftest.sh takes root before the flow, waits after it with the 600 s limit, and pulls only after that', () => {
  const sh = readFileSync(join(import.meta.dirname, 'run-engines-selftest.sh'), 'utf8');
  const at = ['\nadb root', '\nrun_flow ||', 'engines_wait "${APP_ID}" 600 || rc=$?', '\nadb pull'].map((s) => sh.indexOf(s));
  assert.ok(at.every((v, i) => v > (i ? at[i - 1] : 0)), String(at));
});
