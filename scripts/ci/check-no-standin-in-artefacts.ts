// Fails when a build folder holds any CI-only test switch (STORY-085, security review M5): the stand-in sign-in bridge, the
// E2E build flags, the debug identity link or the emulator address of the stand-in. Run on production builds only; the E2E builds
// legitimately contain these strings.
//
// Usage: node scripts/ci/check-no-standin-in-artefacts.ts [--skip-dir=<name>]... <folder>...
// Exit 0 clean, 1 a marker was found, 2 usage error. It prints file paths and marker names, never file content.
// Every file is searched as raw bytes, as UTF-8 and as UTF-16LE (Hermes bytecode and the binary AndroidManifest.xml keep
// strings in either form), so the scan needs no unpacking of those formats.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MARKERS = [
  '__FHR_E2E_GOOGLE__', // the web bridge the E2E build calls instead of Google
  'VITE_E2E_STANDIN', // the web build flag
  'EXPO_PUBLIC_E2E_STANDIN', // the Android build flag
  'fhr-e2e', // the Android debug scheme (fhr-e2e://identity)
  '/__identity', // the stand-in's identity endpoint
  '10.0.2.2:54990', // the stand-in as the emulator reaches it
  '__FHR_E2E_SUGGEST_FAIL__', // the E2E hook that makes the suggester fail (S5-A8): read only when VITE_E2E_STANDIN is 1, never in a production build
  '__fhr_canary', // the canary global of the engine e2e (S5-A3): read by the worker hook, never in a production build

  '__FHR_E2E_CRASH__', // the crash hook of the error boundary e2e (S5-0b)
  '__fhr_e2e', // the message tag of the engine-worker hook (probe, probe-result, csp; S5-A3)
  'engines-selftest', // the CI-only engine self-test link and screen of the E2E build (S5-A5)
  'fhr-e2e://crash', // the Android crash hook of the error boundary e2e (S5-0b): a deep link, E2E build only
  'E2E_REMOVAL_THRESHOLDS', // the provisional page-removal thresholds of the E2E builds (web VITE_ and Android EXPO_PUBLIC_ names): never shipped
  'appearance-state', // the E2E-only element that says which colours and mode are in effect (STORY-102, app/_layout.tsx)
  'db-selfcheck', // the E2E-only database self-check of the offline card store (S5-B3): the link fhr-e2e://db-selfcheck and the ids db-selfcheck-pass and db-selfcheck-fail
  'E2E_BACKGROUND_LOCK_MS', // the E2E-only 5-second background lock time of the locked deep link flow (S5-B3): never in a production build
] as const;

export interface Finding { file: string; marker: string }

function* walk(dir: string, skipDirs: ReadonlySet<string>): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (!skipDirs.has(name)) yield* walk(p, skipDirs);
    } else if (st.isFile()) yield p;
  }
}

const needles = MARKERS.map((m) => ({ marker: m, forms: [Buffer.from(m, 'utf8'), Buffer.from(m, 'utf16le')] }));

export function scanFolders(folders: string[], skipDirs: string[] = []): Finding[] {
  const skip = new Set(skipDirs);
  const found: Finding[] = [];
  for (const folder of folders) {
    for (const file of walk(folder, skip)) {
      const bytes = readFileSync(file);
      for (const n of needles) if (n.forms.some((f) => bytes.includes(f))) found.push({ file, marker: n.marker });
    }
  }
  return found;
}

function main(argv: string[]): number {
  const skipDirs = argv.filter((a) => a.startsWith('--skip-dir=')).map((a) => a.slice('--skip-dir='.length));
  const folders = argv.filter((a) => !a.startsWith('--'));
  if (folders.length === 0) {
    console.error('usage: node scripts/ci/check-no-standin-in-artefacts.ts [--skip-dir=<name>]... <folder>...');
    return 2;
  }
  for (const f of folders) {
    try {
      if (!statSync(f).isDirectory()) throw new Error('not a folder');
    } catch {
      console.error(`not a readable folder: ${f}`);
      return 2;
    }
  }
  const findings = scanFolders(folders, skipDirs);
  for (const x of findings) console.error(`FOUND ${x.marker} in ${x.file}`);
  if (findings.length > 0) {
    console.error(`${findings.length} CI-only test switch(es) in a build that must not have them`);
    return 1;
  }
  console.log(`clean: no CI-only test switch in ${folders.join(', ')}`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
