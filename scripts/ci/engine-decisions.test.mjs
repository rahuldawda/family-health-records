// S5-A5 gate 3 (D4a H2): "same decisions as the web". The CI job writes what the WEB code (the SR-40 strip of @fhr/core, in Node, PDF.js as the engine) decides for the fixtures the emulator self-test also runs;
// check-engines-report compares the emulator's answers to this file. Module under test: scripts/ci/engine-decisions.mjs
//   node scripts/ci/engine-decisions.mjs [--out <file>]     writes (or prints) { fixtures: { <name>: { decision: 'accept' | 'refuse', reason, pageCount, pageKeys } } }, exit 0
//   `pageKeys` of an accepted file: the sorted union of the keys of the kept page dictionaries of the output (read with pdf-lib); [] for a refusal.
// The fixtures come from fixtures/hostile/hostile-pdfs.mjs and the report fixtures; the names below are fixed (the Android self-test uses the same names), more may be added.
// Contract: docs/testing/s5/S5-A5.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const ALLOW = ['Contents', 'CropBox', 'MediaBox', 'Parent', 'Resources', 'Rotate', 'Type', 'UserUnit'];
const run = () => { const out = join(mkdtempSync(join(tmpdir(), 'dec-')), 'd.json'); const r = spawnSync('node', ['scripts/ci/engine-decisions.mjs', '--out', out], { cwd: ROOT, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr); return JSON.parse(readFileSync(out, 'utf8')).fixtures; };

test('the decisions of the web code for the fixed fixture names', () => {
  const d = run();
  assert.deepEqual({ decision: d['clean-3'].decision, pageCount: d['clean-3'].pageCount }, { decision: 'accept', pageCount: 3 });
  assert.deepEqual({ decision: d['hostile-e1'].decision, pageCount: d['hostile-e1'].pageCount }, { decision: 'accept', pageCount: 2 }, 'the hostile fixture, pages 1 and 3 kept');
  for (const [name, reason] of [['encrypted', 'encrypted'], ['not-pdf', 'unreadable'], ['truncated', 'unreadable'], ['flate-bomb', 'too_large'], ['many-pages-201', 'too_many_pages'], ['names-in-stream', 'verification_failed'], ['names-in-flate-stream', 'verification_failed']]) {
    assert.deepEqual({ decision: d[name]?.decision, reason: d[name]?.reason }, { decision: 'refuse', reason }, name);
  }
});

test('an accepted file lists the page keys of its output, inside the allow-list and with at least Type and Contents; a refusal lists none', () => {
  const d = run();
  for (const [name, x] of Object.entries(d)) {
    if (x.decision === 'accept') { assert.ok(x.pageKeys.length >= 2, name); assert.ok(x.pageKeys.every((k) => ALLOW.includes(k)), `${name}: ${x.pageKeys}`); assert.ok(x.pageKeys.includes('Type') && x.pageKeys.includes('Contents'), name); assert.deepEqual([...x.pageKeys].sort(), x.pageKeys, `${name} sorted`); }
    else { assert.deepEqual(x.pageKeys, [], name); assert.equal(x.pageCount, 0, name); assert.match(x.reason, /^[a-z_]+$/); }
  }
});

test('every fixture has a name, a decision, and nothing of its text: only codes and numbers', () => {
  const d = run(); assert.ok(Object.keys(d).length >= 10);
  for (const x of Object.values(d)) assert.deepEqual(Object.keys(x).sort(), ['decision', 'pageCount', 'pageKeys', 'reason']);
  assert.doesNotMatch(JSON.stringify(d), /CANARY|Hemoglobin|EMBEDDED|Fixture Author/);
});

test('the same run twice gives the same file (no clock, no randomness)', () => { assert.deepEqual(run(), run()); });
