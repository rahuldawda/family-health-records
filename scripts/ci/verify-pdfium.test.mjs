// S5-A5 merge gate 1 (ADR-010 status line): `gh attestation verify` passes in CI for ALL FOUR PDFium archives, and what is in them is what the lock says. Module under test: scripts/ci/verify-pdfium.mjs
//   node scripts/ci/verify-pdfium.mjs --lock <pdfium.lock.json> --dir <folder holding the four .tgz> [--out <folder to extract into>]
//   For every ABI of the lock (arm64-v8a, armeabi-v7a, x86_64 and x86, shipped or not): the archive exists; its SHA-256 is the lock's tgzSha256; `gh attestation verify <archive> --repo <lock.release.repo>` exits 0;
//   it is extracted to <out>/<abi>/; lib/libpdfium.so has the lock's soSha256; args.gn equals the lock's argsGn (line ends and trailing space ignored) and says V8 and XFA are off; revinfo.json names the lock's pdfiumCommit.
//   Every failure is printed with the archive named, all four are always checked (one failure does not hide another), and the exit code is 1 when there is any. No archive is skipped and gh is never optional.
// The tests use a fake `gh` on PATH that records its arguments and fails for the archives named in FAKE_GH_FAIL. Contract: docs/testing/s5/S5-A5.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const ABIS = { 'arm64-v8a': 'pdfium-android-arm64.tgz', 'armeabi-v7a': 'pdfium-android-arm.tgz', x86_64: 'pdfium-android-x64.tgz', x86: 'pdfium-android-x86.tgz' };
const COMMIT = '5eeb6e4bd09f3bc1823edf9e27b3ef61bfb31025';
const ARGS = 'is_debug=false\npdf_enable_v8=false\npdf_enable_xfa=false\ntarget_os="android"\n';

/** Four archives with lib/libpdfium.so, args.gn, revinfo.json and VERSION, and the lock that describes them. `tweak(abi, files)` may change an archive's files after the lock was written. */
function world(tweak = () => {}) {
  const dir = mkdtempSync(join(tmpdir(), 'pdfium-')); const dl = join(dir, 'dl'); mkdirSync(dl);
  const lock = { release: { repo: 'bblanchon/pdfium-binaries', attestation: 'pdfium-attestation.json' }, pdfiumCommit: COMMIT, argsGn: ARGS, abis: {} };
  for (const [abi, archive] of Object.entries(ABIS)) {
    const so = Buffer.from(`fake-so-${abi}`); const files = { 'lib/libpdfium.so': so, 'args.gn': Buffer.from(ARGS), 'revinfo.json': Buffer.from(JSON.stringify({ pdfium: { rev: COMMIT } })), VERSION: Buffer.from('MAJOR=161\n') };
    lock.abis[abi] = { archive, soSha256: sha(so) };
    const root = join(dir, `src-${abi}`); mkdirSync(join(root, 'lib'), { recursive: true });
    const real = { ...files }; tweak(abi, real);
    for (const [f, b] of Object.entries(real)) writeFileSync(join(root, f), b);
    assert.equal(spawnSync('tar', ['-czf', join(dl, archive), '-C', root, '.'], { encoding: 'utf8' }).status, 0);
    lock.abis[abi].tgzSha256 = sha(readFileSync(join(dl, archive)));
  }
  const bin = join(dir, 'bin'); mkdirSync(bin); const log = join(dir, 'gh.log');
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\necho "$@" >> "${log}"\nfor f in $FAKE_GH_FAIL; do case "$*" in *"$f"*) echo "attestation failed for $f" >&2; exit 1;; esac; done\nexit 0\n`); chmodSync(join(bin, 'gh'), 0o755);
  const lockPath = join(dir, 'lock.json'); writeFileSync(lockPath, JSON.stringify(lock));
  return { dir, dl, lock, lockPath, log, bin, out: join(dir, 'out') };
}
const run = (w, env = {}, extra = []) => spawnSync('node', ['scripts/ci/verify-pdfium.mjs', '--lock', w.lockPath, '--dir', w.dl, '--out', w.out, ...extra], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, PATH: `${w.bin}:${process.env.PATH}`, ...env } });
const calls = (w) => (existsSync(w.log) ? readFileSync(w.log, 'utf8').trim().split('\n').filter(Boolean) : []);

test('all four archives pass: gh attestation verify runs once for each, against the upstream repo, and the files are extracted per ABI', () => {
  const w = world(); const r = run(w);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const c = calls(w); assert.equal(c.length, 4);
  for (const archive of Object.values(ABIS)) assert.ok(c.some((l) => /^attestation verify /.test(l) && l.includes(archive) && l.includes('--repo bblanchon/pdfium-binaries')), archive);
  for (const abi of Object.keys(ABIS)) assert.ok(existsSync(join(w.out, abi, 'lib/libpdfium.so')), abi);
});

test('gate 1: one archive failing the attestation fails the run, names that archive, and the other three are still checked', () => {
  const w = world(); const r = run(w, { FAKE_GH_FAIL: 'pdfium-android-x86.tgz' });
  assert.equal(r.status, 1); assert.match(r.stdout + r.stderr, /pdfium-android-x86\.tgz/);
  assert.equal(calls(w).length, 4);
});

test('gate 1: the x86 archive counts even though it is not shipped (all four are verified)', () => {
  const w = world(); w.lock.abis.x86.shipped = false; writeFileSync(w.lockPath, JSON.stringify(w.lock));
  assert.equal(run(w).status, 0); assert.equal(calls(w).length, 4);
});

test('an archive whose hash is not the lock\'s fails before it is trusted, and the failure names it', () => {
  const w = world(); const l = w.lock; l.abis.x86_64.tgzSha256 = 'a'.repeat(64); writeFileSync(w.lockPath, JSON.stringify(l));
  const r = run(w); assert.equal(r.status, 1); assert.match(r.stdout + r.stderr, /pdfium-android-x64\.tgz/);
});

test('a missing archive fails (nothing is skipped)', () => {
  const w = world(); spawnSync('rm', [join(w.dl, 'pdfium-android-arm.tgz')]);
  const r = run(w); assert.equal(r.status, 1); assert.match(r.stdout + r.stderr, /pdfium-android-arm\.tgz/);
});

test('a library that is not the one in the lock fails (a good archive hash with another .so cannot happen, so the lock is wrong or the archive was rebuilt)', () => {
  const w = world(); w.lock.abis['arm64-v8a'].soSha256 = 'b'.repeat(64); writeFileSync(w.lockPath, JSON.stringify(w.lock));
  const r = run(w); assert.equal(r.status, 1); assert.match(r.stdout + r.stderr, /arm64/);
});

test('the build arguments of the archive must equal the lock\'s and keep V8 and XFA off; the revision must be the locked PDFium commit', () => {
  for (const [tweak, what] of [
    [(abi, f) => { if (abi === 'x86_64') f['args.gn'] = Buffer.from('is_debug=false\npdf_enable_v8=true\npdf_enable_xfa=false\n'); }, 'args.gn'],
    [(abi, f) => { if (abi === 'armeabi-v7a') f['args.gn'] = Buffer.from(`${ARGS}extra_flag=1\n`); }, 'args.gn'],
    [(abi, f) => { if (abi === 'x86') f['revinfo.json'] = Buffer.from(JSON.stringify({ pdfium: { rev: 'f'.repeat(40) } })); }, 'revinfo'],
  ]) {
    const w = world(tweak); const r = run(w); assert.equal(r.status, 1, what); assert.match(r.stdout + r.stderr, new RegExp(what));
  }
});

test('line ends and trailing spaces in args.gn do not matter', () => {
  const w = world((abi, f) => { f['args.gn'] = Buffer.from(ARGS.replace(/\n/g, '  \r\n')); });
  assert.equal(run(w).status, 0);
});

test('without gh on PATH the run fails (the attestation is never optional)', () => {
  const w = world(); const r = spawnSync(process.execPath, ['scripts/ci/verify-pdfium.mjs', '--lock', w.lockPath, '--dir', w.dl, '--out', w.out], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, PATH: '/usr/bin:/bin' } });
  const hasRealGh = spawnSync('sh', ['-c', 'PATH=/usr/bin:/bin command -v gh']).status === 0;
  if (!hasRealGh) assert.equal(r.status, 1);
  else assert.notEqual(r.status, 0, 'a real gh cannot verify the fake archives either');
});

test('bad arguments: no lock, no dir, an unreadable lock all exit 1 with a message', () => {
  assert.equal(spawnSync('node', ['scripts/ci/verify-pdfium.mjs'], { cwd: ROOT }).status, 1);
  const w = world(); writeFileSync(w.lockPath, 'nope'); assert.equal(run(w).status, 1);
});
