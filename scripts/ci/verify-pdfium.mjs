// S5-A5 merge gate 1 (ADR-010 D3.1): every PDFium archive of the lock is the one the lock names, has a valid build attestation from the upstream repository, and holds what the lock says.
//   node scripts/ci/verify-pdfium.mjs --lock <pdfium.lock.json> --dir <folder holding the four .tgz> [--out <folder to extract into>] [--download]
// With --download, an archive that is not in the folder is first downloaded from the release URL of the lock (CI); the checks below are the same, so a download that is not the locked bytes fails them.
// For every ABI of the lock, shipped or not: the archive exists; its SHA-256 is tgzSha256; `gh attestation verify <archive> --repo <release.repo>` exits 0; it is extracted to <out>/<abi>/;
// lib/libpdfium.so has soSha256; args.gn equals argsGn (line ends and trailing space ignored) with V8 and XFA off; revinfo.json names pdfiumCommit. All four are always checked and every failure is printed with
// the archive and the ABI. Exit 1 when there is any. gh is never optional. The archive is not extracted, and its content not read, before its hash matched.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const sha = (b) => createHash('sha256').update(b).digest('hex');
// The archives differ only in target_cpu, which is checked against the ABI on its own; the lock holds the common text.
const CPU = { 'arm64-v8a': 'arm64', 'armeabi-v7a': 'arm', x86_64: 'x64', x86: 'x86' };
const normArgs = (t) => t.split(/\r?\n/).map((l) => l.replace(/\s+$/, '')).filter((l) => !/^\s*target_cpu\s*=/.test(l)).join('\n').replace(/\n+$/, '');

export function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === '--download') o.download = true; else if (a.startsWith('--')) { o[a.slice(2)] = argv[i + 1]; i++; } }
  return o;
}

/** Verifies one archive; returns the problems (each already names the ABI and the archive). */
export function verifyArchive({ abi, entry, lock, dir, out, gh = 'gh' }) {
  const name = entry.archive; const tag = `${abi} (${name})`; const p = [];
  const file = join(dir, name);
  if (!existsSync(file)) return [`${tag}: the archive is missing`];
  const actual = sha(readFileSync(file));
  if (actual !== entry.tgzSha256) return [`${tag}: archive hash ${actual} is not the locked ${entry.tgzSha256}; not trusted, not extracted`];
  const att = spawnSync(gh, ['attestation', 'verify', file, '--repo', lock.release.repo], { encoding: 'utf8' });
  if (att.error || att.status !== 0) p.push(`${tag}: gh attestation verify failed (${att.error ? att.error.code ?? 'gh not runnable' : `exit ${att.status}`})`);
  const dest = join(out, abi); mkdirSync(dest, { recursive: true });
  const tar = spawnSync('tar', ['-xzf', file, '-C', dest, '--no-same-owner'], { encoding: 'utf8' });
  if (tar.status !== 0) return [...p, `${tag}: the archive cannot be extracted`];
  try {
    const so = sha(readFileSync(join(dest, 'lib/libpdfium.so')));
    if (so !== entry.soSha256) p.push(`${tag}: lib/libpdfium.so hash ${so} is not the locked ${entry.soSha256}`);
  } catch { p.push(`${tag}: lib/libpdfium.so is missing from the archive`); }
  try {
    const raw = readFileSync(join(dest, 'args.gn'), 'utf8');
    const cpu = /^\s*target_cpu\s*=\s*"([^"]*)"\s*$/m.exec(raw)?.[1];
    if (cpu !== undefined && CPU[abi] !== undefined && cpu !== CPU[abi]) p.push(`${tag}: args.gn says target_cpu ${cpu}, this ABI needs ${CPU[abi]}`);
    const args = normArgs(raw);
    if (args !== normArgs(lock.argsGn)) p.push(`${tag}: args.gn differs from the locked argsGn`);
    if (!/^\s*pdf_enable_v8\s*=\s*false\s*$/m.test(args) || !/^\s*pdf_enable_xfa\s*=\s*false\s*$/m.test(args)) p.push(`${tag}: args.gn does not say V8 and XFA are off`);
  } catch { p.push(`${tag}: args.gn is missing from the archive`); }
  try {
    const rev = JSON.parse(readFileSync(join(dest, 'revinfo.json'), 'utf8'))?.pdfium?.rev;
    if (rev !== lock.pdfiumCommit) p.push(`${tag}: revinfo.json names PDFium ${String(rev).slice(0, 12)}, the lock pins ${lock.pdfiumCommit.slice(0, 12)}`);
  } catch { p.push(`${tag}: revinfo.json is missing or not JSON`); }
  return p;
}

async function main(argv) {
  const o = parseArgs(argv);
  if (!o.lock || !o.dir) { console.error('usage: node scripts/ci/verify-pdfium.mjs --lock <pdfium.lock.json> --dir <folder> [--out <folder>]'); return 1; }
  let lock;
  try { lock = JSON.parse(readFileSync(o.lock, 'utf8')); if (!lock?.abis || !lock?.release?.repo) throw new Error('shape'); } catch { console.error('verify-pdfium: the lock cannot be read'); return 1; }
  const dir = resolve(o.dir); const out = resolve(o.out ?? join(dir, 'extracted'));
  mkdirSync(dir, { recursive: true });
  const problems = [];
  if (argv.includes('--download')) {
    for (const entry of Object.values(lock.abis)) {
      const file = join(dir, entry.archive); if (existsSync(file)) continue;
      try {
        const res = await fetch(`https://github.com/${lock.release.repo}/releases/download/${encodeURIComponent(lock.tag)}/${entry.archive}`, { redirect: 'follow' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      } catch (e) { problems.push(`${entry.archive}: download failed (${e.message})`); }
    }
  }
  for (const [abi, entry] of Object.entries(lock.abis)) problems.push(...verifyArchive({ abi, entry, lock, dir, out }));
  for (const m of problems) console.error(`verify-pdfium: ${m}`);
  if (problems.length === 0) console.log(`verify-pdfium: ${Object.keys(lock.abis).length} archives verified (hash, attestation, library, build arguments, PDFium commit)`);
  return problems.length === 0 ? 0 : 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(await main(process.argv.slice(2)));
