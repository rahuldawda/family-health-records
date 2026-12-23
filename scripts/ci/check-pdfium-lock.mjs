// THROWAWAY REFERENCE
import { readFileSync } from 'node:fs';
const HEX64 = /^[0-9a-f]{64}$/; const HEX40 = /^[0-9a-f]{40}$/;
const ARCH = { 'arm64-v8a': 'pdfium-android-arm64.tgz', 'armeabi-v7a': 'pdfium-android-arm.tgz', x86_64: 'pdfium-android-x64.tgz', x86: 'pdfium-android-x86.tgz' };
const REQUIRED_PATCHES = ['shared_library.patch', 'public_headers.patch', 'clang_rt.patch', 'patches/android/build.patch'];
export function checkLock(l) {
  const e = []; const need = (c, m) => { if (!c) e.push(m); };
  need(/^chromium\/\d+$/.test(l.tag ?? ''), 'tag must look like chromium/NNNN');
  need(HEX40.test(l.pdfiumCommit ?? ''), 'pdfiumCommit must be 40 hex'); need(HEX40.test(l.wrapperCommit ?? ''), 'patches: wrapperCommit must be 40 hex');
  need(l.release?.repo === 'bblanchon/pdfium-binaries', 'release.repo must be bblanchon/pdfium-binaries'); need(!!l.release?.attestation, 'release.attestation missing');
  for (const [abi, archive] of Object.entries(ARCH)) {
    const a = l.abis?.[abi]; if (!a) { e.push(`abis.${abi} missing`); continue; }
    need(a.archive === archive, `abis.${abi} archive must be ${archive}`); need(HEX64.test(a.tgzSha256 ?? ''), `abis.${abi} tgzSha256`); need(HEX64.test(a.soSha256 ?? ''), `abis.${abi} soSha256`);
    need(a.soSha256AfterAgp === null || a.soSha256AfterAgp === undefined || HEX64.test(a.soSha256AfterAgp), `abis.${abi} soSha256AfterAgp`);
    if (abi === 'arm64-v8a' || abi === 'x86_64') need(a.loadAlign >= 16384, `abis.${abi} loadAlign must be 16384 (16 KB)`);
    need(HEX64.test(l.aarSoSha256?.[abi] ?? ''), `aarSoSha256.${abi} missing`);
    if (HEX64.test(l.aarSoSha256?.[abi] ?? '') && l.aarSoSha256[abi] === a.soSha256) e.push(`aarSoSha256.${abi} (aar) equals ours`);
  }
  need(/pdf_enable_v8\s*=\s*false/.test(l.argsGn ?? '') && /pdf_enable_xfa\s*=\s*false/.test(l.argsGn ?? ''), 'argsGn must say pdf_enable_v8 and pdf_enable_xfa are false (V8 and XFA off)');
  if (!Array.isArray(l.patches) || l.patches.length === 0) e.push('patches: the release patch list is missing');
  else {
    for (const [i, p] of l.patches.entries()) { need(typeof p.path === 'string' && p.path !== '', `patches[${i}].path`); need(HEX64.test(p.sha256 ?? ''), `patches[${i}].sha256`); }
    for (const r of REQUIRED_PATCHES) need(l.patches.some((p) => p.path === r), `patches: ${r} is not listed`);
  }
  const rv = l.patchReview;
  need(!!rv && typeof rv.by === 'string' && rv.by.trim() !== '' && /^\d{4}-\d{2}-\d{2}$/.test(rv.on ?? '') && typeof rv.result === 'string' && rv.result.trim() !== '', 'patches: patchReview needs by, on (YYYY-MM-DD) and result');
  if (!Array.isArray(l.forbiddenSymbolPatterns) || l.forbiddenSymbolPatterns.length === 0) e.push('forbiddenSymbolPatterns must be a non-empty list');
  else for (const p of l.forbiddenSymbolPatterns) { try { new RegExp(p); } catch { e.push(`forbiddenSymbolPatterns: invalid pattern ${p}`); } }
  return e;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const path = process.argv[2] ?? new URL('../../apps/mobile/modules/fhr-pdf/pdfium.lock.json', import.meta.url).pathname;
  let lock; try { lock = JSON.parse(readFileSync(path, 'utf8')); } catch (x) { console.error(`cannot read the lock: ${x.code ?? 'not json'}`); process.exit(1); }
  const errors = checkLock(lock); for (const m of errors) console.log(m); process.exit(errors.length ? 1 : 0);
}
