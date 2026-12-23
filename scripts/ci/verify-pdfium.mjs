// THROWAWAY REFERENCE
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const lockPath = arg('--lock'); const dir = arg('--dir'); const out = arg('--out') ?? join(dir ?? '.', 'extracted');
if (!lockPath || !dir) { console.error('usage: verify-pdfium.mjs --lock <lock> --dir <dir> [--out <dir>]'); process.exit(1); }
let lock; try { lock = JSON.parse(readFileSync(lockPath, 'utf8')); } catch { console.error('cannot read the lock'); process.exit(1); }
const sha = (b) => createHash('sha256').update(b).digest('hex'); const norm = (s) => s.replace(/\r/g, '').split('\n').map((l) => l.trimEnd()).filter(Boolean).join('\n');
const fails = [];
for (const [abi, a] of Object.entries(lock.abis)) {
  const f = join(dir, a.archive); const bad = (m) => fails.push(`${a.archive} (${abi}): ${m}`);
  if (!existsSync(f)) { bad('archive is missing'); continue; }
  if (sha(readFileSync(f)) !== a.tgzSha256) { bad('SHA-256 is not the lock\'s'); continue; }
  const g = spawnSync('gh', ['attestation', 'verify', f, '--repo', lock.release.repo], { encoding: 'utf8' });
  if (g.error || g.status !== 0) bad(`gh attestation verify failed${g.error ? ' (gh not available)' : ''}`);
  const dest = join(out, abi); mkdirSync(dest, { recursive: true });
  const t = spawnSync('tar', ['-xzf', f, '-C', dest]); if (t.status !== 0) { bad('cannot extract'); continue; }
  const so = join(dest, 'lib/libpdfium.so'); if (!existsSync(so) || sha(readFileSync(so)) !== a.soSha256) bad('lib/libpdfium.so is not the lock\'s');
  const args = join(dest, 'args.gn'); const text = existsSync(args) ? readFileSync(args, 'utf8') : '';
  if (norm(text) !== norm(lock.argsGn) || !/pdf_enable_v8\s*=\s*false/.test(text) || !/pdf_enable_xfa\s*=\s*false/.test(text)) bad('args.gn differs from the lock\'s argsGn or does not keep V8 and XFA off');
  const rev = join(dest, 'revinfo.json'); if (!existsSync(rev) || !readFileSync(rev, 'utf8').includes(lock.pdfiumCommit)) bad('revinfo.json does not name the locked pdfiumCommit');
}
for (const m of fails) console.log(m); process.exit(fails.length ? 1 : 0);
