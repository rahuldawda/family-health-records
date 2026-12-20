// S5-A5 merge gate 4 (ADR-010 status line): `pdfium.lock.json` records the release's patch list, and the pin is the one security approved. Module under test: scripts/ci/check-pdfium-lock.mjs
//   checkLock(lock: object): string[]            the list of problems, empty when the lock is complete and well formed
//   CLI: node scripts/ci/check-pdfium-lock.mjs [path]    default apps/mobile/modules/fhr-pdf/pdfium.lock.json; prints each problem; exit 1 when there is one (and when the file is missing or not JSON)
// The values of PINNED are the ones of ADR-010 D3.1 (tag chromium/8218, read 20 Dec 2026). They change only in a `chore/pdfium-<NNNN>` PR with the security review (the update path), which amends this file.
// Contract: docs/testing/s5/S5-A5.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { checkLock } from './check-pdfium-lock.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const LOCK_PATH = join(ROOT, 'apps/mobile/modules/fhr-pdf/pdfium.lock.json');
const h = (c) => c.repeat(64);
const PINNED = {
  tag: 'chromium/8218', pdfiumCommit: '5eeb6e4bd09f3bc1823edf9e27b3ef61bfb31025', wrapperCommit: '018c58ea758f39421fddb5cde54adc22e3645a1b',
  tgz: { 'arm64-v8a': 'a6c7d074a41e049d61b6ca748fa87baed9da92db2e70f66e84cfd371db425aa3', 'armeabi-v7a': '36aa19abd66cdb79d13bb3f4f836a761c97fde44868840e77b5f2ada3785dbb3', x86_64: '938d8a941e280c494900a64c81e9b3bb184a71774c02db9973d0040ac38c03b2', x86: 'cbd620f108854678d309d062837eb0b8114bfb0376971573f1b935f921cfd037' },
  so: { 'arm64-v8a': '42c0c8a165aa161ced8e867f2c3c61a3280c311fee64afee546f90deb4ad353d', 'armeabi-v7a': '7f563010ae104edd619d16c7ddd63e8b775631b239cd1df48c71cc91c74228b3', x86_64: '540b3a1f633766efb8ca2a59b5e842101ea6c9a7b319f07b3b99a7440fd9a020', x86: '466a855cb50861d5446efb7725225970c59c2ae14c5b7939a38a574605f6b392' },
  aarSo: { 'arm64-v8a': 'ebbc6aaa2c37c3d54041bf2e14c2bb21946d212ed38bf2c860bb09fcf79d91b9', 'armeabi-v7a': 'dbe87889b12b861585edd505c45eb91c67a70aa941a8b2d98eef0c46ece3b024', x86: '828960dda5e6e9a118d19e7e0861ea23e08f7861870e122ef2bf47cfe4492f1a', x86_64: '5f98a1b298d0c1d6558aa656cf92ee11f4f0f8df0371f871948af1c003ce1784' },
  archive: { 'arm64-v8a': 'pdfium-android-arm64.tgz', 'armeabi-v7a': 'pdfium-android-arm.tgz', x86_64: 'pdfium-android-x64.tgz', x86: 'pdfium-android-x86.tgz' },
  patches: ['shared_library.patch', 'public_headers.patch', 'clang_rt.patch', 'patches/android/build.patch'],
};
const good = () => ({
  tag: PINNED.tag, pdfiumCommit: PINNED.pdfiumCommit, wrapperCommit: PINNED.wrapperCommit, release: { repo: 'bblanchon/pdfium-binaries', attestation: 'pdfium-attestation.json' },
  abis: Object.fromEntries(Object.keys(PINNED.tgz).map((a) => [a, { archive: PINNED.archive[a], tgzSha256: PINNED.tgz[a], soSha256: PINNED.so[a], soSha256AfterAgp: null, loadAlign: a === 'arm64-v8a' || a === 'x86_64' ? 16384 : 4096, shipped: a !== 'x86' }])),
  aarSoSha256: { ...PINNED.aarSo },
  argsGn: 'is_debug=false\npdf_is_standalone=true\npdf_enable_v8=false\npdf_enable_xfa=false\nis_component_build=false\ntarget_os="android"\n',
  patches: PINNED.patches.map((path, i) => ({ path, sha256: h('abcdef'[i % 6]) })),
  patchReview: { by: 'security-engineer', on: '2026-12-21', result: 'read in full; no parsing code changed' },
  forbiddenSymbolPatterns: ['^_ZN2v8', '^v8', 'XFA'],
});
const without = (path, lock = good()) => { const keys = path.split('.'); let o = lock; for (const k of keys.slice(0, -1)) o = o[k]; delete o[keys.at(-1)]; return lock; };

test('a complete lock has no problem', () => { assert.deepEqual(checkLock(good()), []); });

test('the shape: tag, both commits, every hash 64 hex lower case, the three shipped ABIs and the fourth archive', () => {
  for (const [mut, what] of [
    [(l) => { l.tag = 'latest'; }, 'tag'], [(l) => { l.pdfiumCommit = '5eeb6e4'; }, 'pdfiumCommit'], [(l) => { l.wrapperCommit = 'x'.repeat(40); }, 'wrapperCommit'],
    [(l) => { l.abis['arm64-v8a'].tgzSha256 = 'ABC'; }, 'tgzSha256'], [(l) => { l.abis.x86_64.soSha256 = h('G'); }, 'soSha256'], [(l) => { delete l.abis['armeabi-v7a']; }, 'armeabi-v7a'],
    [(l) => { delete l.abis.x86; }, 'x86'], [(l) => { l.abis['arm64-v8a'].archive = 'pdfium-v8-android-arm64.tgz'; }, 'archive'],
  ]) { const l = good(); mut(l); const e = checkLock(l); assert.ok(e.length > 0, what); assert.ok(e.some((m) => m.includes(what)), `${what}: ${e.join('; ')}`); }
});

test('the 64-bit libraries must be 16 KB aligned in the lock, the 32-bit ones may be 4 KB', () => {
  const l = good(); l.abis['arm64-v8a'].loadAlign = 4096; assert.ok(checkLock(l).some((m) => m.includes('arm64-v8a') && m.includes('16')));
  const m = good(); m.abis.x86_64.loadAlign = 4096; assert.ok(checkLock(m).some((e) => e.includes('x86_64')));
  const ok = good(); ok.abis['armeabi-v7a'].loadAlign = 4096; assert.deepEqual(checkLock(ok), []);
});

test('the build arguments must say V8 and XFA are off', () => {
  for (const bad of ['is_debug=false\npdf_enable_v8=true\npdf_enable_xfa=false\n', 'pdf_enable_v8=false\n', 'pdf_enable_v8 = false\npdf_enable_xfa = true', '']) {
    const l = good(); l.argsGn = bad; assert.ok(checkLock(l).some((e) => /argsGn|v8|xfa/i.test(e)), JSON.stringify(bad));
  }
  const spaced = good(); spaced.argsGn = 'pdf_enable_v8 = false\npdf_enable_xfa = false\n'; assert.deepEqual(checkLock(spaced), []);
});

test('gate 4: the lock records the release patch list, each patch with its hash, the wrapper commit they come from, and who read them and when', () => {
  for (const mut of [
    (l) => delete l.patches, (l) => { l.patches = []; }, (l) => { l.patches = l.patches.slice(1); }, (l) => { l.patches[0].sha256 = 'zz'; }, (l) => { delete l.patches[1].path; },
    (l) => delete l.patchReview, (l) => { l.patchReview.by = ''; }, (l) => { l.patchReview.on = 'yesterday'; }, (l) => { l.patchReview.result = ' '; }, (l) => delete l.wrapperCommit,
  ]) { const l = good(); mut(l); assert.ok(checkLock(l).some((e) => /patch/i.test(e)), mut.toString()); }
});

test('the four patches of the pinned release are the ones listed (a new patch in a later release must be listed too, with this file amended)', () => {
  const l = good(); l.patches.push({ path: 'patches/android/extra.patch', sha256: h('1') });
  assert.deepEqual(checkLock(l), []); // extra patches are recorded, never refused
  const m = good(); m.patches = m.patches.filter((p) => p.path !== 'clang_rt.patch'); assert.ok(checkLock(m).some((e) => e.includes('clang_rt.patch')));
});

test('the AAR copies are recorded so the APK gate can refuse them: four hashes, none equal to ours', () => {
  const l = good(); delete l.aarSoSha256.x86; assert.ok(checkLock(l).some((e) => e.includes('aarSoSha256')));
  const m = good(); m.aarSoSha256.x86_64 = m.abis.x86_64.soSha256; assert.ok(checkLock(m).some((e) => /aar/i.test(e) && e.includes('x86_64')));
});

test('the release the lock names is the upstream project, with its attestation file, and forbidden symbol patterns are listed', () => {
  const l = good(); l.release.repo = 'someone/pdfium-fork'; assert.ok(checkLock(l).some((e) => e.includes('release.repo')));
  const m = good(); m.forbiddenSymbolPatterns = []; assert.ok(checkLock(m).some((e) => e.includes('forbiddenSymbolPatterns')));
  const n = good(); n.forbiddenSymbolPatterns = ['('] ; assert.ok(checkLock(n).some((e) => e.includes('forbiddenSymbolPatterns')), 'an invalid pattern is a problem');
});

test('the CLI: exit 0 on a good file, 1 with the problems named on a bad one, 1 on a missing or unreadable file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lock-')); const p = join(dir, 'lock.json');
  writeFileSync(p, JSON.stringify(good())); const first = spawnSync('node', ['scripts/ci/check-pdfium-lock.mjs', p], { cwd: ROOT, encoding: 'utf8' }); assert.equal(first.status, 0, first.stdout + first.stderr);
  const bad = good(); delete bad.patches; writeFileSync(p, JSON.stringify(bad));
  const r = spawnSync('node', ['scripts/ci/check-pdfium-lock.mjs', p], { cwd: ROOT, encoding: 'utf8' }); assert.equal(r.status, 1); assert.match(r.stdout + r.stderr, /patches/);
  assert.equal(spawnSync('node', ['scripts/ci/check-pdfium-lock.mjs', join(dir, 'nope.json')], { cwd: ROOT }).status, 1);
  writeFileSync(p, '{ not json'); assert.equal(spawnSync('node', ['scripts/ci/check-pdfium-lock.mjs', p], { cwd: ROOT }).status, 1);
});

test('THE REPO: apps/mobile/modules/fhr-pdf/pdfium.lock.json exists, passes the check, and pins exactly the release security approved (chromium/8218, PDFium 5eeb6e4b, the eight hashes of ADR-010 D3.1)', () => {
  assert.ok(existsSync(LOCK_PATH), 'pdfium.lock.json is missing');
  const lock = JSON.parse(readFileSync(LOCK_PATH, 'utf8'));
  assert.deepEqual(checkLock(lock), []);
  assert.equal(lock.tag, PINNED.tag); assert.equal(lock.pdfiumCommit, PINNED.pdfiumCommit);
  for (const a of Object.keys(PINNED.tgz)) { assert.equal(lock.abis[a].tgzSha256, PINNED.tgz[a], `${a} tgz`); assert.equal(lock.abis[a].soSha256, PINNED.so[a], `${a} so`); assert.equal(lock.aarSoSha256[a], PINNED.aarSo[a], `${a} aar`); }
  for (const p of PINNED.patches) assert.ok(lock.patches.some((x) => x.path === p), p);
  assert.equal(spawnSync('node', ['scripts/ci/check-pdfium-lock.mjs'], { cwd: ROOT }).status, 0);
});
