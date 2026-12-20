// S5-A5 gate 2 input: a copy of pdfium.lock.json in which only the ABIs this CI run built are marked as shipped, so check-apk-pdfium.mjs checks exactly what the APK can hold (the other ABIs must have NO libpdfium.so).
//   node scripts/ci/lock-for-abis.mjs --lock <pdfium.lock.json> --abis <arm64-v8a,x86_64,...> --out <folder>     writes <folder>/pdfium.lock.json
// The pull request build makes x86_64 only and main makes x86_64 and arm64-v8a (owner decision, ADR-008 update), so armeabi-v7a is gated only when a run builds it.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function restrict(lock, abis) {
  const copy = JSON.parse(JSON.stringify(lock));
  for (const [abi, spec] of Object.entries(copy.abis)) spec.shipped = spec.shipped === true && abis.includes(abi);
  return copy;
}
function main(argv) {
  const o = {}; for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { o[argv[i].slice(2)] = argv[i + 1]; i++; }
  if (!o.lock || !o.abis || !o.out) { console.error('usage: node scripts/ci/lock-for-abis.mjs --lock <file> --abis <a,b> --out <folder>'); return 1; }
  let lock; try { lock = JSON.parse(readFileSync(o.lock, 'utf8')); if (!lock?.abis) throw new Error('shape'); } catch { console.error('lock-for-abis: the lock cannot be read'); return 1; }
  const abis = o.abis.split(',').map((s) => s.trim()).filter(Boolean);
  const unknown = abis.filter((a) => !(a in lock.abis));
  if (unknown.length) { console.error(`lock-for-abis: unknown ABI ${unknown.join(', ')}`); return 1; }
  mkdirSync(resolve(o.out), { recursive: true }); writeFileSync(join(resolve(o.out), 'pdfium.lock.json'), JSON.stringify(restrict(lock, abis), null, 2));
  return 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
