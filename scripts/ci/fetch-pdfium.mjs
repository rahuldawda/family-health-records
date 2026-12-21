// S5-A5 (ADR-010 D3.1): fetches the pinned PDFium build for the Android module. Run by the module's Gradle build (apps/mobile/modules/fhr-pdf/android/build.gradle); needs only Node.
//   node scripts/ci/fetch-pdfium.mjs --lock <pdfium.lock.json> --out <folder> [--archives <folder with the .tgz>]
// For every ABI of the lock that ships: takes the archive from --archives (or downloads it into <out>/archives from the release URL of the lock), refuses it unless its SHA-256 is the lock's tgzSha256, extracts
// lib/libpdfium.so to <out>/jniLibs/<abi>/libpdfium.so and refuses it unless its SHA-256 is soSha256. The archives' LICENSE and licenses/ go to <out>/assets/pdfium-licenses/ (open-source notices of the app).
// The attestation is NOT checked here: scripts/ci/verify-pdfium.mjs does that in CI before the build, on all four archives. Nothing is read from an archive before its hash matched.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const sha = (b) => createHash('sha256').update(b).digest('hex');

export async function fetchPdfium({ lock, out, archives, download = defaultDownload }) {
  const dir = resolve(archives ?? join(out, 'archives')); mkdirSync(dir, { recursive: true });
  let licensesDone = false;
  for (const [abi, spec] of Object.entries(lock.abis)) {
    if (!spec.shipped) continue;
    const file = join(dir, spec.archive);
    const dest = join(out, 'jniLibs', abi, 'libpdfium.so');
    if (existsSync(dest) && sha(readFileSync(dest)) === spec.soSha256) { licensesDone = licensesDone || existsSync(join(out, 'assets/pdfium-licenses')); continue; }
    if (!existsSync(file)) writeFileSync(file, await download(`https://github.com/${lock.release.repo}/releases/download/${encodeURIComponent(lock.tag)}/${spec.archive}`));
    const got = sha(readFileSync(file));
    if (got !== spec.tgzSha256) throw new Error(`${abi}: archive hash ${got} is not the locked ${spec.tgzSha256}`);
    const tmp = mkdtempSync(join(tmpdir(), 'pdfium-'));
    try {
      const t = spawnSync('tar', ['-xzf', file, '-C', tmp, '--no-same-owner'], { encoding: 'utf8' });
      if (t.status !== 0) throw new Error(`${abi}: the archive cannot be extracted`);
      const so = readFileSync(join(tmp, 'lib/libpdfium.so'));
      if (sha(so) !== spec.soSha256) throw new Error(`${abi}: lib/libpdfium.so hash ${sha(so)} is not the locked ${spec.soSha256}`);
      mkdirSync(join(out, 'jniLibs', abi), { recursive: true }); writeFileSync(dest, so);
      if (!licensesDone && existsSync(join(tmp, 'licenses'))) {
        const lic = join(out, 'assets/pdfium-licenses'); rmSync(lic, { recursive: true, force: true }); mkdirSync(lic, { recursive: true });
        cpSync(join(tmp, 'licenses'), join(lic, 'licenses'), { recursive: true }); cpSync(join(tmp, 'LICENSE'), join(lic, 'LICENSE'));
        licensesDone = true;
      }
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  }
}

async function defaultDownload(url) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`download failed (HTTP ${res.status}) for ${url.split('/').pop()}`);
  return Buffer.from(await res.arrayBuffer());
}

async function main(argv) {
  const o = {}; for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { o[argv[i].slice(2)] = argv[i + 1]; i++; }
  if (!o.lock || !o.out) { console.error('usage: node scripts/ci/fetch-pdfium.mjs --lock <pdfium.lock.json> --out <folder> [--archives <folder>]'); return 1; }
  try {
    await fetchPdfium({ lock: JSON.parse(readFileSync(o.lock, 'utf8')), out: resolve(o.out), archives: o.archives });
    console.log('fetch-pdfium: the pinned libraries are in place');
    return 0;
  } catch (e) { console.error(`fetch-pdfium: ${e.message}`); return 1; }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(await main(process.argv.slice(2)));
