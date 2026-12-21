// S5-A5 merge gate 4 (ADR-010 D3.1): checks apps/mobile/modules/fhr-pdf/pdfium.lock.json. The lock must be complete (tag, both commits, four ABIs
// with archive and hashes, the AAR hashes, the build arguments with V8 and XFA off, the wrapper's patch list with a hash for each, who read the
// patches and when) and well formed. It does not decide WHICH release is pinned: the test on the real file does (it holds the values security approved).
//   checkLock(lock): string[]                       the problems, empty when the lock is complete
//   node scripts/ci/check-pdfium-lock.mjs [path]     exit 1 and print each problem when there is one
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_LOCK = 'apps/mobile/modules/fhr-pdf/pdfium.lock.json';
const ABIS = { 'arm64-v8a': 'pdfium-android-arm64.tgz', 'armeabi-v7a': 'pdfium-android-arm.tgz', x86_64: 'pdfium-android-x64.tgz', x86: 'pdfium-android-x86.tgz' };
const BIT64 = new Set(['arm64-v8a', 'x86_64']);
// The patches the pinned release applies (steps/03-patch.sh of the wrapper, shared build, V8 off, Android). A later release that adds one lists it too.
export const REQUIRED_PATCHES = ['shared_library.patch', 'public_headers.patch', 'clang_rt.patch', 'patches/android/build.patch'];
const HEX64 = /^[0-9a-f]{64}$/;
const HEX40 = /^[0-9a-f]{40}$/;
const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const blank = (s) => typeof s !== 'string' || s.trim() === '';

export function checkLock(lock) {
  const p = [];
  if (!isObj(lock)) return ['the lock is not an object'];
  if (typeof lock.tag !== 'string' || !/^chromium\/\d+$/.test(lock.tag)) p.push('tag must look like chromium/<number>');
  if (!HEX40.test(lock.pdfiumCommit ?? '')) p.push('pdfiumCommit must be 40 lower-case hex characters');
  if (!HEX40.test(lock.wrapperCommit ?? '')) p.push('wrapperCommit must be 40 lower-case hex characters (the pdfium-binaries commit the patch list was read at; the patch list depends on it)');
  if (!isObj(lock.release) || lock.release.repo !== 'bblanchon/pdfium-binaries') p.push('release.repo must be bblanchon/pdfium-binaries');
  if (!isObj(lock.release) || lock.release.attestation !== 'pdfium-attestation.json') p.push('release.attestation must be pdfium-attestation.json');

  if (!isObj(lock.abis)) p.push('abis is missing');
  for (const [abi, archive] of Object.entries(ABIS)) {
    const a = isObj(lock.abis) ? lock.abis[abi] : undefined;
    if (!isObj(a)) { p.push(`abis.${abi} is missing (all four archives are locked and verified, x86 too)`); continue; }
    if (a.archive !== archive) p.push(`abis.${abi}.archive must be ${archive}`);
    if (!HEX64.test(a.tgzSha256 ?? '')) p.push(`abis.${abi}.tgzSha256 must be 64 lower-case hex characters`);
    if (!HEX64.test(a.soSha256 ?? '')) p.push(`abis.${abi}.soSha256 must be 64 lower-case hex characters`);
    if (a.soSha256AfterAgp !== null && a.soSha256AfterAgp !== undefined && !HEX64.test(a.soSha256AfterAgp)) p.push(`abis.${abi}.soSha256AfterAgp must be null or 64 lower-case hex characters`);
    if (!Number.isInteger(a.loadAlign)) p.push(`abis.${abi}.loadAlign must be a number`);
    else if (BIT64.has(abi) && a.loadAlign % 16384 !== 0) p.push(`abis.${abi}.loadAlign must be a multiple of 16384 (16 KB) for a 64-bit library`);
    if (typeof a.shipped !== 'boolean') p.push(`abis.${abi}.shipped must be true or false`);
  }

  const args = typeof lock.argsGn === 'string' ? lock.argsGn : '';
  if (!/^\s*pdf_enable_v8\s*=\s*false\s*$/m.test(args)) p.push('argsGn must contain pdf_enable_v8 = false (V8 off)');
  if (!/^\s*pdf_enable_xfa\s*=\s*false\s*$/m.test(args)) p.push('argsGn must contain pdf_enable_xfa = false (XFA off)');

  const aar = lock.aarSoSha256;
  for (const abi of Object.keys(ABIS)) {
    if (!isObj(aar) || !HEX64.test(aar[abi] ?? '')) p.push(`aarSoSha256.${abi} must be 64 lower-case hex characters (the binding's own libpdfium.so, which the APK must not contain)`);
    else if (isObj(lock.abis) && isObj(lock.abis[abi]) && aar[abi] === lock.abis[abi].soSha256) p.push(`aarSoSha256.${abi} equals our soSha256: the AAR hash must differ from the pinned library`);
  }

  if (!Array.isArray(lock.patches) || lock.patches.length === 0) p.push('patches: the release patch list is missing or empty');
  else {
    lock.patches.forEach((x, i) => {
      if (!isObj(x) || blank(x.path)) p.push(`patches[${i}].path is missing`);
      if (!isObj(x) || !HEX64.test(x.sha256 ?? '')) p.push(`patches[${i}].sha256 must be 64 lower-case hex characters`);
    });
    for (const need of REQUIRED_PATCHES) if (!lock.patches.some((x) => isObj(x) && x.path === need)) p.push(`patches: ${need} is not listed`);
  }
  const r = lock.patchReview;
  if (!isObj(r)) p.push('patchReview is missing (who read the patches, when, and what they found)');
  else {
    if (blank(r.by)) p.push('patchReview.by is empty');
    if (typeof r.on !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.on) || Number.isNaN(Date.parse(r.on))) p.push('patchReview.on must be a date, YYYY-MM-DD');
    if (blank(r.result)) p.push('patchReview.result is empty');
  }

  const f = lock.forbiddenSymbolPatterns;
  if (!Array.isArray(f) || f.length === 0) p.push('forbiddenSymbolPatterns must be a non-empty list of regular expressions (no V8 and no XFA code)');
  else for (const s of f) { try { new RegExp(s); } catch { p.push(`forbiddenSymbolPatterns holds an invalid regular expression: ${JSON.stringify(s)}`); } }
  return p;
}

function main(argv) {
  const path = resolve(argv[0] ?? DEFAULT_LOCK);
  let lock;
  try { lock = JSON.parse(readFileSync(path, 'utf8')); } catch (e) { console.error(`pdfium lock: cannot read ${argv[0] ?? DEFAULT_LOCK} (${e.code ?? 'not JSON'})`); return 1; }
  const problems = checkLock(lock);
  for (const m of problems) console.log(`pdfium lock: ${m}`);
  if (problems.length === 0) console.log('pdfium lock: complete');
  return problems.length === 0 ? 0 : 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
