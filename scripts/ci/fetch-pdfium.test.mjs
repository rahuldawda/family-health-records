// S5-A5 (ADR-010 D3.1): scripts/ci/fetch-pdfium.mjs puts the pinned libraries where the Gradle build picks them up, and refuses anything that is not the locked bytes. Contract: docs/testing/s5/S5-A5.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const ABIS = { 'arm64-v8a': 'pdfium-android-arm64.tgz', 'armeabi-v7a': 'pdfium-android-arm.tgz', x86_64: 'pdfium-android-x64.tgz', x86: 'pdfium-android-x86.tgz' };

function world() {
  const dir = mkdtempSync(join(tmpdir(), 'fetch-')); const dl = join(dir, 'dl'); mkdirSync(dl);
  const lock = { tag: 'chromium/8218', release: { repo: 'bblanchon/pdfium-binaries' }, abis: {} };
  for (const [abi, archive] of Object.entries(ABIS)) {
    const so = Buffer.from(`so-${abi}`); const root = join(dir, `src-${abi}`); mkdirSync(join(root, 'lib'), { recursive: true }); mkdirSync(join(root, 'licenses'));
    writeFileSync(join(root, 'lib/libpdfium.so'), so); writeFileSync(join(root, 'LICENSE'), 'MIT'); writeFileSync(join(root, 'licenses/pdfium.txt'), 'BSD');
    assert.equal(spawnSync('tar', ['-czf', join(dl, archive), '-C', root, '.']).status, 0);
    lock.abis[abi] = { archive, soSha256: sha(so), tgzSha256: sha(readFileSync(join(dl, archive))), shipped: abi !== 'x86' };
  }
  const lockPath = join(dir, 'lock.json'); writeFileSync(lockPath, JSON.stringify(lock));
  return { dir, dl, lock, lockPath, out: join(dir, 'out') };
}
const run = (w) => spawnSync('node', ['scripts/ci/fetch-pdfium.mjs', '--lock', w.lockPath, '--out', w.out, '--archives', w.dl], { cwd: ROOT, encoding: 'utf8' });

test('the three shipped ABIs get their locked library, x86 gets none, and the licences are copied for the app notices', () => {
  const w = world(); const r = run(w); assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const abi of ['arm64-v8a', 'armeabi-v7a', 'x86_64']) assert.equal(sha(readFileSync(join(w.out, 'jniLibs', abi, 'libpdfium.so'))), w.lock.abis[abi].soSha256, abi);
  assert.ok(!existsSync(join(w.out, 'jniLibs/x86')));
  assert.ok(existsSync(join(w.out, 'assets/pdfium-licenses/licenses/pdfium.txt'))); assert.ok(existsSync(join(w.out, 'assets/pdfium-licenses/LICENSE')));
  assert.equal(run(w).status, 0, 'a second run changes nothing and passes');
});

test('an archive that is not the locked one is refused and nothing is extracted from it', () => {
  const w = world(); writeFileSync(join(w.dl, ABIS['x86_64']), 'tampered');
  const r = run(w); assert.equal(r.status, 1); assert.match(r.stdout + r.stderr, /x86_64/); assert.ok(!existsSync(join(w.out, 'jniLibs/x86_64/libpdfium.so')));
});

test('a library that differs from the locked soSha256 is refused', () => {
  const w = world(); w.lock.abis['arm64-v8a'].soSha256 = 'a'.repeat(64); writeFileSync(w.lockPath, JSON.stringify(w.lock));
  const r = run(w); assert.equal(r.status, 1); assert.match(r.stdout + r.stderr, /arm64-v8a/);
});

test('bad arguments exit 1', () => { assert.equal(spawnSync('node', ['scripts/ci/fetch-pdfium.mjs'], { cwd: ROOT }).status, 1); });
