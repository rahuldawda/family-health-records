// Fails when a dependency of apps/mobile that Expo's SDK bundles (node_modules/expo/bundledNativeModules.json) has a version Expo does not accept.
// Expo SDK 58 pins @react-native-community/netinfo at exactly 12.0.1; a Dependabot bump to 12.1.2 builds and passes the unit tests but is not the
// version the SDK was tested with. Same rule as `expo install --check`, offline: an exact pin must match, "~x.y.z" accepts x.y.>=z, "^x.y.z" accepts
// x.>=y.>=z. A dependency here is pinned exactly (no range), so its version is compared as is. Upgrade through an Expo SDK upgrade (docs/CI.md).
// Run: node scripts/ci/check-expo-pins.mjs [path/to/package.json] [path/to/bundledNativeModules.json]
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const parse = (v) => {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(v);
  return m ? { n: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ?? '' } : null;
};
const cmp = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return 0; };

/** True when `version` (an exact version) is accepted by Expo's `range` (exact, ~ or ^). Anything else is not accepted. */
export function accepts(range, version) {
  const v = parse(version);
  if (!v) return false;
  const prefix = /^[~^]/.test(range) ? range[0] : '';
  const r = parse(range.slice(prefix.length));
  if (!r) return false;
  if (!prefix) return range === version;
  if (v.pre !== r.pre && (v.pre || cmp(v.n, r.n) === 0)) return false; // a prerelease is accepted only on the same version
  if (cmp(v.n, r.n) < 0) return false;
  return prefix === '~' ? v.n[0] === r.n[0] && v.n[1] === r.n[1] : r.n[0] > 0 ? v.n[0] === r.n[0] : v.n[0] === 0 && v.n[1] === r.n[1];
}

/** Returns one message per dependency that Expo bundles and whose version Expo does not accept. */
export function mismatches(pkg, bundled) {
  const out = [];
  for (const section of ['dependencies', 'devDependencies']) {
    for (const [name, version] of Object.entries(pkg[section] ?? {})) {
      if (!(name in bundled) || String(version).startsWith('workspace:')) continue;
      if (!accepts(bundled[name], String(version))) out.push(`${name}: apps/mobile has ${version}, the Expo SDK bundles ${bundled[name]}`);
    }
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const pkgPath = process.argv[2] ?? resolve(root, 'apps/mobile/package.json');
  const bundledPath = process.argv[3] ?? createRequire(pkgPath).resolve('expo/bundledNativeModules.json');
  const bad = mismatches(JSON.parse(readFileSync(pkgPath, 'utf8')), JSON.parse(readFileSync(bundledPath, 'utf8')));
  if (bad.length === 0) { console.log(`check-expo-pins: ok (${bundledPath.replace(root + '/', '')})`); process.exit(0); }
  for (const m of bad) console.error(`::error title=Not the Expo SDK version::${m}`);
  console.error('check-expo-pins: change these with an Expo SDK upgrade (npx expo install --fix), not on their own (docs/CI.md, "Expo-pinned packages").');
  process.exit(1);
}
