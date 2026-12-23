// Release build-artefact check (security review M5, docs/CI.md "Release artefact check").
// The production web dist/ and the release APK (JS bundle, AndroidManifest.xml, every other file in it) must hold none of the
// CI-only test switches: __FHR_E2E_GOOGLE__, /__identity, 10.0.2.2:54990, fhr-e2e (the debug scheme), nor the two build flags.
// The scan itself is scripts/ci/check-no-standin-in-artefacts.ts (the guard test's contract); this wrapper adds the APK unpacking.
//
// Usage: node scripts/ci/check-release-artefacts.mjs [--web <dir>]... [--dir <dir>]... [--apk <file>]... [--expect-found]
//   --web / --dir  a build folder (web dist/, an `expo export` folder, a resolved Expo config folder)
//   --apk          an APK; unpacked with `unzip` into a temporary folder that is removed afterwards
//   --expect-found positive control for E2E builds: exit 0 only if the scan DOES find a marker (proves the scan works
//                  on that artefact and that the E2E flag took effect)
//   --google-client-id-env <NAME>  (STORY-112 AC4) also require that the app's code (assets/index.android.bundle) of every
//                  folder or APK holds the Google client ID in env NAME, and that no file holds the CI stand-in client
// Exit 0 ok, 1 a marker found (or none found with --expect-found) or the wrong Google client, 2 usage or tooling error.
// Never prints file content, nor the client ID.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanFolders } from './check-no-standin-in-artefacts.ts';

const args = process.argv.slice(2);
const dirs = [];
const apks = [];
let expectFound = false;
let clientIdEnv;
const STANDIN_CLIENT_ID = 'fhr-standin-client'; // the made-up Google client of the CI builds (ci.yml)
const APP_CODE = 'assets/index.android.bundle';
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--expect-found') expectFound = true;
  else if (a === '--google-client-id-env') {
    clientIdEnv = args[++i];
    if (!clientIdEnv) { console.error(`${a} needs a value`); process.exit(2); }
  }
  else if (a === '--web' || a === '--dir' || a === '--apk') {
    const v = args[++i];
    if (!v) { console.error(`${a} needs a value`); process.exit(2); }
    (a === '--apk' ? apks : dirs).push(v);
  } else { console.error(`unknown argument: ${a}`); process.exit(2); }
}
if (dirs.length + apks.length === 0) {
  console.error('usage: node scripts/ci/check-release-artefacts.mjs [--web <dir>]... [--dir <dir>]... [--apk <file>]... [--expect-found] [--google-client-id-env <NAME>]');
  process.exit(2);
}
const clientId = clientIdEnv && process.env[clientIdEnv]?.trim();
if (clientIdEnv && !clientId) { console.error(`${clientIdEnv} is not set: the Google client ID cannot be checked`); process.exit(2); }

const temps = [];
const label = new Map(); // scanned folder -> what the user named
try {
  for (const d of dirs) {
    if (!statSync(d, { throwIfNoEntry: false })?.isDirectory()) { console.error(`not a folder: ${d}`); process.exit(2); }
    label.set(d, d);
  }
  for (const apk of apks) {
    if (!statSync(apk, { throwIfNoEntry: false })?.isFile()) { console.error(`not a file: ${apk}`); process.exit(2); }
    const out = mkdtempSync(join(process.env.RUNNER_TEMP || tmpdir(), 'apk-scan-'));
    temps.push(out);
    const r = spawnSync('unzip', ['-q', '-o', apk, '-d', out], { encoding: 'utf8' });
    if (r.status !== 0 && r.status !== 1) { console.error(`could not unzip ${apk} (unzip exit ${r.status}${r.error ? `: ${r.error.message}` : ''})`); process.exit(2); }
    label.set(out, apk);
  }
  const findings = scanFolders([...label.keys()]);
  const show = (f) => {
    let file = f.file;
    for (const [folder, name] of label) if (file.startsWith(folder)) { file = file.replace(folder, name); break; }
    return `${f.marker} in ${file}`;
  };
  if (expectFound) {
    if (findings.length === 0) { console.error('positive control failed: an E2E build should contain a test switch and none was found'); process.exit(1); }
    console.log(`positive control ok: ${[...new Set(findings.map((f) => f.marker))].join(', ')} found in the E2E build, as expected`);
    process.exit(0);
  }
  for (const f of findings) console.error(`FOUND ${show(f)}`);
  if (findings.length > 0) { console.error(`${findings.length} CI-only test switch(es) in a release artefact`); process.exit(1); }
  console.log(`clean: no CI-only test switch in ${[...label.values()].join(', ')}`);
  if (clientId) {
    const problems = [];
    for (const [folder, name] of label) {
      const code = join(folder, APP_CODE);
      if (!statSync(code, { throwIfNoEntry: false })?.isFile() || !readFileSync(code).includes(clientId)) {
        problems.push(`the configured Google client ID is not in the app code (${APP_CODE}) of ${name}`);
      }
      const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
      if (files.some((e) => readFileSync(join(e.parentPath, e.name)).includes(STANDIN_CLIENT_ID))) {
        problems.push(`the CI stand-in Google client is in ${name}`);
      }
    }
    for (const p of problems) console.error(p);
    // exitCode, not exit(): the finally below still removes the unpacked APK.
    if (problems.length > 0) process.exitCode = 1;
    else console.log(`ok: the configured Google client ID is in the app code, and no stand-in client, in ${[...label.values()].join(', ')}`);
  }
} finally {
  for (const t of temps) rmSync(t, { recursive: true, force: true });
}
