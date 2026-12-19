// Checks a built APK: targetSdkVersion must be 36 and every permission must be on the allowlist in
// docs/compliance/DATA_INVENTORY.md. Node built-ins only, so it runs before `pnpm install` finishes.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const REQUIRED_TARGET_SDK = 36;
const NEVER_ALLOWED = /^android\.permission\.(READ_MEDIA_[A-Z_]+|READ_EXTERNAL_STORAGE|WRITE_EXTERNAL_STORAGE|MANAGE_EXTERNAL_STORAGE)$/;

export function parseBadging(text: string): { targetSdk: number | null; permissions: string[]; packageName: string | null } {
  const target = /^targetSdkVersion:'(\d+)'/m.exec(text);
  const pkg = /^package: name='([^']+)'/m.exec(text);
  const permissions = [...text.matchAll(/^uses-permission(?:-sdk-23)?: name='([^']+)'/gm)].map((m) => m[1] as string);
  return { targetSdk: target ? Number(target[1]) : null, permissions: [...new Set(permissions)], packageName: pkg?.[1] ?? null };
}

export function parseAllowedPermissions(markdown: string): string[] {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((l) => /^#{1,6}\s+Android permissions\s*$/.test(l));
  if (start === -1) return [];
  const out = new Set<string>();
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,6}\s/.test(line)) break;
    for (const m of line.matchAll(/android\.permission\.[A-Za-z0-9_]+/g)) out.add(m[0]);
  }
  return [...out];
}

export function checkApk(o: { badging: string; allowedPermissions: string[] }): { ok: boolean; errors: string[] } {
  const { targetSdk, permissions, packageName } = parseBadging(o.badging);
  const errors: string[] = [];
  if (targetSdk === null) errors.push(`targetSdkVersion not found in the manifest (must be ${REQUIRED_TARGET_SDK})`);
  else if (targetSdk !== REQUIRED_TARGET_SDK) errors.push(`targetSdkVersion is ${targetSdk}, must be ${REQUIRED_TARGET_SDK}`);
  for (const p of permissions) {
    // Permissions declared under the app's own package (for example AndroidX's
    // <package>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION) are signature permissions of this app,
    // not android.permission.* entries, so they are allowed.
    if (packageName && p.startsWith(`${packageName}.`)) continue;
    if (NEVER_ALLOWED.test(p)) errors.push(`permission ${p} is never allowed (use the photo picker or the Storage Access Framework)`);
    else if (!o.allowedPermissions.includes(p)) errors.push(`permission ${p} is not in the Android permissions allowlist of DATA_INVENTORY.md`);
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Release builds must allow no cleartext traffic at all. `manifestTree` is the output of `aapt2 dump xmltree <apk> --file AndroidManifest.xml`.
 * Fails on usesCleartextTraffic=true, and on ANY networkSecurityConfig (the release build declares none; the test build's 10.0.2.2 entry
 * lives in one, so its presence in a release APK means test configuration leaked in, and a library-supplied one needs a review first).
 */
export function checkNoCleartext(manifestTree: string, o: { allowE2eConfig?: boolean } = {}): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const attr = (name: string) => manifestTree.split(/\r?\n/).find((l) => new RegExp(`android:${name}\\b|res/android:${name}\\b`).test(l));
  const cleartext = attr('usesCleartextTraffic');
  if (cleartext && /=\s*(true|\(type 0x12\)0xffffffff)\s*$/.test(cleartext.trim())) errors.push('the manifest sets usesCleartextTraffic=true; release builds allow no cleartext traffic');
  const nscCount = manifestTree.split(/\r?\n/).filter((l) => /android:networkSecurityConfig\b/.test(l)).length;
  if (o.allowE2eConfig) {
    // Test build only (--e2e-network-config): exactly one reference is allowed; the file it must name is checked by checkE2eNetworkConfig.
    if (nscCount !== 1) errors.push(`the manifest must declare exactly one networkSecurityConfig in the test build, found ${nscCount}`);
  } else if (attr('networkSecurityConfig')) errors.push('the manifest declares a networkSecurityConfig; release builds declare none (test-build cleartext rules must not ship)');
  if (/cleartextTrafficPermitted/.test(manifestTree)) errors.push('cleartextTrafficPermitted appears in the manifest');
  return { ok: errors.length === 0, errors };
}

export const E2E_NSC_FILE = 'res/xml/fhr_e2e_network_security_config.xml';

/**
 * The only cleartext allowance the test build may carry. `tree` is `aapt2 dump xmltree <apk> --file res/xml/fhr_e2e_network_security_config.xml`
 * (null when the file is missing). Requires exactly one domain-config with cleartextTrafficPermitted=true, exactly one <domain> equal to
 * 10.0.2.2 with includeSubdomains=false, and no base-config.
 */
export function checkE2eNetworkConfig(tree: string | null): { ok: boolean; errors: string[] } {
  if (tree === null) return { ok: false, errors: [`${E2E_NSC_FILE} is missing or unreadable`] };
  const errors: string[] = [];
  const lines = tree.split(/\r?\n/);
  const truthy = /=\s*(true|\(type 0x12\)0xffffffff)\b/;
  const falsy = /=\s*(false|\(type 0x12\)0x0)\b/;
  const elems = (name: string) => lines.filter((l) => new RegExp(`^\\s*E: ${name}(\\s|\\()`).test(l)).length;
  if (elems('base-config') > 0) errors.push('the test network security config has a base-config');
  if (elems('debug-overrides') > 0 || elems('trust-anchors') > 0 || elems('pin-set') > 0) errors.push('the test network security config has elements other than one domain-config');
  const dcs = elems('domain-config');
  if (dcs !== 1) errors.push(`the test network security config must have exactly one domain-config, found ${dcs}`);
  const dcLine = lines.find((l) => /cleartextTrafficPermitted/.test(l));
  if (!dcLine || !truthy.test(dcLine) || lines.filter((l) => /cleartextTrafficPermitted/.test(l)).length !== 1) errors.push('the domain-config must set cleartextTrafficPermitted=true exactly once');
  const doms = elems('domain');
  if (doms !== 1) errors.push(`the test network security config must have exactly one domain, found ${doms}`);
  const texts = lines.filter((l) => /^\s*T: /.test(l)).map((l) => /^\s*T: ['"]?([^'"]*?)['"]?\s*(\(|$)/.exec(l)?.[1]?.trim() ?? '');
  if (texts.length !== 1 || texts[0] !== '10.0.2.2') errors.push('the only domain must be 10.0.2.2');
  const inc = lines.filter((l) => /includeSubdomains/.test(l));
  if (inc.length !== 1 || !falsy.test(inc[0]!)) errors.push('the domain must set includeSubdomains=false');
  return { ok: errors.length === 0, errors };
}

function main(argv: string[]): number {
  const args = argv.slice(2);
  const invIdx = args.indexOf('--inventory');
  const inventory = invIdx >= 0 ? args[invIdx + 1] : undefined;
  const apk = args.find((a, i) => !a.startsWith('--') && (invIdx < 0 || i !== invIdx + 1));
  if (!apk || (invIdx >= 0 && !inventory)) {
    console.log('usage: check-target-sdk.ts <apk> [--inventory <DATA_INVENTORY.md>]');
    return 2;
  }
  const invPath = inventory ?? resolve(import.meta.dirname, '../../../docs/compliance/DATA_INVENTORY.md');
  const r = spawnSync('aapt2', ['dump', 'badging', apk], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error || r.status !== 0) {
    console.log(`aapt2 dump badging failed: ${r.error?.message ?? (r.stderr.trim() || `exit ${r.status}`)}`);
    return 1;
  }
  let allowed: string[];
  try {
    allowed = parseAllowedPermissions(readFileSync(invPath, 'utf8'));
  } catch (e) {
    console.log(`cannot read inventory ${invPath}: ${(e as Error).message}`);
    return 1;
  }
  const res = checkApk({ badging: r.stdout, allowedPermissions: allowed });
  const e2e = args.includes('--e2e-network-config'); // the E2E build only; the strict check is the default
  const tree = (file: string) => spawnSync('aapt2', ['dump', 'xmltree', apk, '--file', file], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const x = tree('AndroidManifest.xml');
  const clear = x.error || x.status !== 0
    ? { ok: false, errors: [`aapt2 dump xmltree failed: ${x.error?.message ?? (x.stderr.trim() || `exit ${x.status}`)}`] }
    : checkNoCleartext(x.stdout, { allowE2eConfig: e2e });
  const nsc = e2e ? tree(E2E_NSC_FILE) : null;
  const nscRes = nsc ? checkE2eNetworkConfig(nsc.error || nsc.status !== 0 ? null : nsc.stdout) : { ok: true, errors: [] as string[] };
  const errors = [...res.errors, ...clear.errors, ...nscRes.errors];
  console.log(errors.length === 0 ? 'ok' : errors.join('\n'));
  return errors.length === 0 ? 0 : 1;
}

if (import.meta.main) process.exit(main(process.argv));
