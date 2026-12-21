// S5-A5 gate 2 input: the lock restricted to the ABIs a CI run built. Contract: docs/testing/s5/S5-A5.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const LOCK = 'apps/mobile/modules/fhr-pdf/pdfium.lock.json';
const run = (abis) => { const out = mkdtempSync(join(tmpdir(), 'lfa-')); const r = spawnSync('node', ['scripts/ci/lock-for-abis.mjs', '--lock', LOCK, '--abis', abis, '--out', out], { cwd: ROOT, encoding: 'utf8' }); return { r, lock: r.status === 0 ? JSON.parse(readFileSync(join(out, 'pdfium.lock.json'), 'utf8')) : null }; };

test('a pull request build (x86_64) ships x86_64 only; main (x86_64 and arm64-v8a) ships those two; x86 never ships', () => {
  const pr = run('x86_64').lock; assert.deepEqual(Object.entries(pr.abis).filter(([, a]) => a.shipped).map(([k]) => k), ['x86_64']);
  const main = run('x86_64,arm64-v8a').lock; assert.deepEqual(Object.entries(main.abis).filter(([, a]) => a.shipped).map(([k]) => k).sort(), ['arm64-v8a', 'x86_64']);
  assert.equal(run('x86,x86_64').lock.abis.x86.shipped, false);
  assert.equal(pr.abis.x86_64.soSha256, JSON.parse(readFileSync(join(ROOT, LOCK), 'utf8')).abis.x86_64.soSha256, 'everything else is kept');
});
test('an unknown ABI or missing arguments exit 1', () => { assert.equal(run('mips').r.status, 1); assert.equal(spawnSync('node', ['scripts/ci/lock-for-abis.mjs'], { cwd: ROOT }).status, 1); });
