// THROWAWAY REFERENCE
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const apk = arg('--apk'); const lockPath = arg('--lock');
if (!apk || !lockPath) { console.error('usage'); process.exit(1); }
let lock; try { lock = JSON.parse(readFileSync(lockPath, 'utf8')); } catch { console.error('cannot read the lock'); process.exit(1); }
const dir = mkdtempSync(join(tmpdir(), 'apkx-')); if (spawnSync('unzip', ['-q', apk, '-d', dir]).status !== 0) { console.error('not an APK'); process.exit(1); }
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const all = walk(dir); const errs = [];
const pats = lock.forbiddenSymbolPatterns ?? []; if (pats.length === 0) errs.push('forbiddenSymbolPatterns is empty'); const res = []; for (const p of pats) { try { res.push(new RegExp(p)); } catch { errs.push(`invalid pattern ${p}`); } }
const aar = new Set(Object.values(lock.aarSoSha256 ?? {}));
for (const f of all) if (aar.has(sha(f))) errs.push(`${relative(dir, f)} is the AAR's own libpdfium.so`);
for (const [abi, a] of Object.entries(lock.abis)) {
  const so = join(dir, 'lib', abi, 'libpdfium.so'); const glue = join(dir, 'lib', abi, 'libpdfiumandroid.so');
  if (a.shipped === false) { if (existsSync(so)) errs.push(`lib/${abi}/libpdfium.so ships but ${abi} is not shipped`); continue; }
  if (!existsSync(so)) { errs.push(`lib/${abi}/libpdfium.so is missing`); continue; }
  if (!existsSync(glue)) errs.push(`lib/${abi}/libpdfiumandroid.so is missing`);
  const h = sha(so); if (h !== a.soSha256 && h !== a.soSha256AfterAgp) errs.push(`lib/${abi}/libpdfium.so has an unexpected SHA-256`);
  if (a.loadAlign >= 16384) { const r = spawnSync('readelf', ['-lW', so], { encoding: 'utf8' }); for (const l of r.stdout.split('\n')) { if (/^\s*LOAD/.test(l)) { const al = parseInt(l.trim().split(/\s+/).at(-1), 16); if (al < 16384) errs.push(`lib/${abi}/libpdfium.so is not 16 KB aligned (${abi})`); } } }
  const nm = spawnSync('nm', ['-D', '--defined-only', so], { encoding: 'utf8' }); for (const l of nm.stdout.split('\n')) { const name = l.trim().split(/\s+/).at(-1); if (name && res.some((r) => r.test(name))) errs.push(`lib/${abi}/libpdfium.so exports a forbidden symbol (${abi})`); }
}
for (const m of [...new Set(errs)]) console.log(m); process.exit(errs.length ? 1 : 0);
