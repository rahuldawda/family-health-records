import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const script = join(import.meta.dirname, 'assert-export-corrections.mjs');
const entry = { at: '2026-12-21T06:00:00Z', before: { value: '182' }, after: { value: '128' }, reason: 'made up', changed_by: 'A' };
const run = (want, got) => {
  const dir = mkdtempSync(join(tmpdir(), 'corr-'));
  try {
    writeFileSync(join(dir, 'w.json'), JSON.stringify(want));
    writeFileSync(join(dir, 'g.json'), typeof got === 'string' ? got : JSON.stringify(got));
    return spawnSync(process.execPath, [script, join(dir, 'w.json'), join(dir, 'g.json')], { encoding: 'utf8' });
  } finally { rmSync(dir, { recursive: true, force: true }); }
};

test('STORY-087 AC10 the same entries pass, with the time written another way', () => {
  assert.equal(run([entry], [{ ...entry, at: '2026-12-21T06:00:00+00:00' }]).status, 0);
  assert.equal(run([], []).status, 0);
});
test('STORY-087 AC10 a missing, extra or changed entry fails, and no value is printed', () => {
  for (const got of [[], [entry, entry], [{ ...entry, before: { value: '999' } }], [{ ...entry, reason: undefined }], [{ ...entry, note: 'x' }], 'not json', '{}']) {
    const r = run([entry], got);
    assert.equal(r.status, 1);
    assert.doesNotMatch(r.stdout + r.stderr, /182|128|999|made up/);
  }
  assert.equal(run([], [entry]).status, 1);
});
