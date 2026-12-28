// Self-test for scripts/ci/check-licenses.mjs. Run: node --test scripts/ci/check-licenses.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { allowed, review } from './check-licenses.mjs';

const script = join(import.meta.dirname, 'check-licenses.mjs');

/** Runs the real script with a made-up `pnpm` that notes its arguments and prints `answer`. */
function run(answer) {
  const dir = mkdtempSync(join(tmpdir(), 'licences-'));
  try {
    writeFileSync(join(dir, 'pnpm'), `#!${process.execPath}\nprocess.stderr.write('ARGS ' + process.argv.slice(2).join(' ') + '\\n'); process.stdout.write(${JSON.stringify(JSON.stringify(answer))});\n`);
    chmodSync(join(dir, 'pnpm'), 0o755);
    const r = spawnSync(process.execPath, [script], { encoding: 'utf8', env: { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}` } });
    return { code: r.status, out: r.stdout + r.stderr };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('it asks for every workspace package (-r), production only', () => {
  const r = run({ MIT: [{ name: 'a', versions: ['1.0.0'] }] });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /ARGS -r licenses list --prod --json/);
  assert.match(r.out, /ok \(1 production packages, 1 licences\)/);
});

test('an empty list fails: nothing was checked', () => {
  const r = run({});
  assert.equal(r.code, 1);
  assert.match(r.out, /nothing was checked/);
});

test('a licence outside the allowlist fails and names the package', () => {
  const r = run({ MIT: [{ name: 'a', versions: ['1.0.0'] }], 'GPL-3.0': [{ name: 'copyleft-thing', versions: ['2.0.0'] }] });
  assert.equal(r.code, 1);
  assert.match(r.out, /copyleft-thing@2\.0\.0: GPL-3\.0/);
});

test('a reviewed exception is by package name, not by licence', () => {
  assert.deepEqual(review({ 'MPL-2.0': [{ name: 'lightningcss', versions: ['1.33.0'] }] }), { bad: [], total: 1 });
  assert.deepEqual(review({ 'MPL-2.0': [{ name: 'other', versions: ['1.0.0'] }] }).bad, ['other@1.0.0: MPL-2.0']);
});

test('SPDX expressions: OR needs one side, AND needs both', () => {
  assert.equal(allowed('(MIT OR GPL-3.0)'), true);
  assert.equal(allowed('MIT AND GPL-3.0'), false);
  assert.equal(allowed('Unknown'), false);
});
