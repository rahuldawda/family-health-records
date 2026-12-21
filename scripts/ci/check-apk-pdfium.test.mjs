// S5-A5 merge gate 2 (ADR-010 status line, D3.1 "Gate, whichever way"): the APK hash gate, on every ABI. Module under test: scripts/ci/check-apk-pdfium.mjs
//   node scripts/ci/check-apk-pdfium.mjs --apk <app.apk> --lock <pdfium.lock.json>      exit 0 or 1; every problem printed with its ABI and path
//   Rules, for each ABI of the lock that ships (arm64-v8a, armeabi-v7a, x86_64; `shipped: false` ABIs, x86, must have NO libpdfium.so in the APK):
//     lib/<abi>/libpdfium.so is there and its SHA-256 is the lock's soSha256, or the lock's soSha256AfterAgp when that is set (AGP may strip the library; CI records the hash it gets);
//     lib/<abi>/libpdfiumandroid.so (the binding's JNI glue, which we keep) is there;
//     NO entry anywhere in the APK has the SHA-256 of the AAR's own libpdfium.so (lock.aarSoSha256, any ABI): our .so ships, the AAR's does not;
//     the 64-bit libraries (loadAlign 16384 in the lock) have every PT_LOAD aligned to 16 KB (readelf -lW);
//     no exported symbol of libpdfium.so matches a lock.forbiddenSymbolPatterns regular expression (nm -D --defined-only): no V8 and no XFA code.
// The tests build real shared libraries with gcc (host architecture: readelf and nm read any ELF) and real APK-shaped zips with zip. Contract: docs/testing/s5/S5-A5.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const ABIS = ['arm64-v8a', 'armeabi-v7a', 'x86_64'];
const BIT64 = new Set(['arm64-v8a', 'x86_64']);

function lib(dir, name, symbol, pageSize) {
  const c = join(dir, `${name}.c`); writeFileSync(c, `int ${symbol}(void) { return ${symbol.length}; }\n`);
  const so = join(dir, `${name}.so`);
  const r = spawnSync('gcc', ['-shared', '-fPIC', `-Wl,-z,max-page-size=${pageSize}`, '-o', so, c], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return so;
}
/** An APK-shaped zip and the lock for it. `o.pdfium(abi) -> { symbol, page }`, `o.omit(path)`, `o.extra(root)` adjust what is in the zip after the lock was written. */
function world(o = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'apk-')); const root = join(dir, 'apk'); const aars = {}; const lock = { abis: {}, aarSoSha256: {}, forbiddenSymbolPatterns: ['^_ZN2v8', '^v8', 'XFA'] };
  for (const abi of [...ABIS, 'x86']) {
    const shipped = abi !== 'x86'; const spec = { symbol: `FPDF_InitLibrary_${abi.replace(/\W/g, '_')}`, page: BIT64.has(abi) ? 16384 : 4096, ...(o.pdfium?.(abi) ?? {}) };
    const work = join(dir, `w-${abi}`); mkdirSync(work);
    const ours = lib(work, 'libpdfium', spec.symbol, spec.page);
    lock.abis[abi] = { soSha256: sha(ours), soSha256AfterAgp: null, loadAlign: BIT64.has(abi) ? 16384 : 4096, shipped };
    const aarWork = join(dir, `aar-${abi}`); mkdirSync(aarWork); const aar = lib(aarWork, 'libpdfium', `AarPdfium_${abi.replace(/\W/g, '_')}`, 4096);
    lock.aarSoSha256[abi] = sha(aar); aars[abi] = aar;
    if (shipped) {
      mkdirSync(join(root, 'lib', abi), { recursive: true });
      copyFileSync(o.shipAar?.(abi) ? aar : ours, join(root, 'lib', abi, 'libpdfium.so'));
      copyFileSync(lib(work, 'libpdfiumandroid', `Java_pdfium_${abi.replace(/\W/g, '_')}`, spec.page), join(root, 'lib', abi, 'libpdfiumandroid.so'));
    }
  }
  writeFileSync(join(root, 'classes.dex'), 'dex'); o.extra?.(root, lock, aars);
  for (const p of o.omit ?? []) spawnSync('rm', ['-f', join(root, p)]);
  const apk = join(dir, 'app.apk'); assert.equal(spawnSync('zip', ['-qr', apk, '.'], { cwd: root }).status, 0);
  const lockPath = join(dir, 'lock.json'); writeFileSync(lockPath, JSON.stringify(lock));
  return { dir, root, apk, lock, lockPath };
}
const check = (w) => spawnSync('node', ['scripts/ci/check-apk-pdfium.mjs', '--apk', w.apk, '--lock', w.lockPath], { cwd: ROOT, encoding: 'utf8' });
const out = (r) => r.stdout + r.stderr;

test('a correct APK passes: our library on every shipped ABI with the locked hash, the glue library, 16 KB on the 64-bit ones, no V8 or XFA symbol, no x86', () => {
  const r = check(world()); assert.equal(r.status, 0, out(r));
});

test('gate 2: the AAR\'s own libpdfium.so in the place of ours fails, on whichever ABI, and the message names the ABI', () => {
  for (const abi of ABIS) { const r = check(world({ shipAar: (a) => a === abi })); assert.equal(r.status, 1, abi); assert.ok(out(r).includes(abi), `${abi}: ${out(r)}`); }
});

test('gate 2: the AAR\'s library anywhere else in the APK fails too (another path, another name), so it cannot ride along unused', () => {
  for (const abi of ABIS) {
    const w = world({ extra: (root, _lock, aars) => { mkdirSync(join(root, 'assets'), { recursive: true }); copyFileSync(aars[abi], join(root, 'assets/old-engine.bin')); } });
    const r = check(w); assert.equal(r.status, 1, abi); assert.match(out(r), /old-engine\.bin/);
  }
  assert.equal(check(world({ extra: (root) => { mkdirSync(join(root, 'assets'), { recursive: true }); writeFileSync(join(root, 'assets/other.bin'), 'unrelated'); } })).status, 0);
});

test('a library that is neither the locked one nor the post-AGP one fails; the post-AGP hash is accepted once the lock records it', () => {
  const w = world(); const f = join(w.root, 'lib/arm64-v8a/libpdfium.so'); writeFileSync(f, Buffer.concat([readFileSync(f), Buffer.from('x')]));
  assert.equal(spawnSync('zip', ['-qr', w.apk, 'lib'], { cwd: w.root }).status, 0);
  assert.equal(check(w).status, 1);
  w.lock.abis['arm64-v8a'].soSha256AfterAgp = sha(f); writeFileSync(w.lockPath, JSON.stringify(w.lock));
  assert.equal(check(w).status, 0, 'the recorded post-AGP hash is accepted');
  w.lock.abis['arm64-v8a'].soSha256AfterAgp = 'c'.repeat(64); writeFileSync(w.lockPath, JSON.stringify(w.lock));
  assert.equal(check(w).status, 1);
});

test('a missing library fails: ours, or the binding\'s glue, on any ABI', () => {
  for (const p of ['lib/armeabi-v7a/libpdfium.so', 'lib/x86_64/libpdfiumandroid.so']) { const r = check(world({ omit: [p] })); assert.equal(r.status, 1, p); assert.ok(out(r).includes(p.split('/')[1]), p); }
});

test('an ABI that does not ship (x86) must have no libpdfium.so in the APK', () => {
  const w = world({ extra: (root) => { mkdirSync(join(root, 'lib/x86'), { recursive: true }); writeFileSync(join(root, 'lib/x86/libpdfium.so'), 'x'); } });
  const r = check(w); assert.equal(r.status, 1); assert.match(out(r), /x86/);
});

test('16 KB: a 64-bit library linked for 4 KB pages fails, a 32-bit one linked for 4 KB passes', () => {
  const bad = world({ pdfium: (abi) => (abi === 'arm64-v8a' ? { page: 4096 } : {}) });
  const r = check(bad); assert.equal(r.status, 1); assert.match(out(r), /arm64-v8a/); assert.match(out(r), /16/);
  const ok = world({ pdfium: (abi) => (abi === 'armeabi-v7a' ? { page: 4096 } : {}) }); assert.equal(check(ok).status, 0);
});

test('no V8 and no XFA: an exported symbol that matches a forbidden pattern fails, whichever ABI', () => {
  for (const symbol of ['v8_Isolate_New', '_ZN2v8Isolate3NewE', 'FPDF_XFA_Init']) {
    const r = check(world({ pdfium: (abi) => (abi === 'x86_64' ? { symbol } : {}) })); assert.equal(r.status, 1, symbol); assert.match(out(r), /x86_64/);
  }
});

test('the forbidden patterns come from the lock: an empty or invalid list is itself an error, and a pattern added to the lock is enforced', () => {
  const w = world(); w.lock.forbiddenSymbolPatterns = []; writeFileSync(w.lockPath, JSON.stringify(w.lock)); assert.equal(check(w).status, 1);
  const x = world(); x.lock.forbiddenSymbolPatterns = ['FPDF_InitLibrary']; writeFileSync(x.lockPath, JSON.stringify(x.lock)); assert.equal(check(x).status, 1);
});

test('bad input: no arguments, a file that is not a zip, an unreadable lock all exit 1', () => {
  assert.equal(spawnSync('node', ['scripts/ci/check-apk-pdfium.mjs'], { cwd: ROOT }).status, 1);
  const w = world(); writeFileSync(w.apk, 'not a zip'); assert.equal(check(w).status, 1);
  const v = world(); writeFileSync(v.lockPath, 'x'); assert.equal(check(v).status, 1);
});
