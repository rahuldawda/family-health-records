// S5-A5 (D4a): the self-test fixtures module is generated from the same fixtures as the web decisions (same names), and carries only synthetic bytes. Contract: docs/testing/s5/S5-A5.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { FIXTURES } from './engine-fixtures.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
test('every decision fixture except many-objects is in the generated module, plus the two timing files and the three pictures of STORY-126', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'fx-')), 'f.ts');
  const r = spawnSync('node', ['scripts/ci/write-engine-fixtures.mjs', '--out', out], { cwd: ROOT, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr);
  const text = readFileSync(out, 'utf8');
  for (const name of Object.keys(FIXTURES)) if (name !== 'many-objects') assert.ok(text.includes(JSON.stringify(name)), name);
  for (const name of ['timing-5', 'timing-200']) assert.ok(text.includes(JSON.stringify(name)), name);
  assert.ok(!text.includes('"many-objects"'));
  for (const name of ['picture-good', 'picture-damaged', 'picture-slow']) { assert.ok(text.includes(JSON.stringify(name)), name); assert.ok(!(name in FIXTURES), `${name} is not a fixture of the web decisions`); } // STORY-126
  assert.ok(text.includes("FIXTURES_MARKER = 'engines-selftest'"), 'the artefact guard marker is inside the module');
  assert.ok(text.includes('keepPages: [1,3]'), 'hostile-e1 keeps pages 1 and 3');
});
