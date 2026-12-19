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
export function checkNoCleartext(manifestTree: string): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const attr = (name: string) => manifestTree.split(/\r?\n/).find((l) => new RegExp(`android:${name}\\b|res/android:${name}\\b`).test(l));
  const cleartext = attr('usesCleartextTraffic');
  if (cleartext && /=\s*(true|\(type 0x12\)0xffffffff)\s*$/.test(cleartext.trim())) errors.push('the manifest sets usesCleartextTraffic=true; release builds allow no cleartext traffic');
  if (attr('networkSecurityConfig')) errors.push('the manifest declares a networkSecurityConfig; release builds declare none (test-build cleartext rules must not ship)');
  if (/cleartextTrafficPermitted/.test(manifestTree)) errors.push('cleartextTrafficPermitted appears in the manifest');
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
  const x = spawnSync('aapt2', ['dump', 'xmltree', apk, '--file', 'AndroidManifest.xml'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const clear = x.error || x.status !== 0
    ? { ok: false, errors: [`aapt2 dump xmltree failed: ${x.error?.message ?? (x.stderr.trim() || `exit ${x.status}`)}`] }
    : checkNoCleartext(x.stdout);
  const errors = [...res.errors, ...clear.errors];
  console.log(errors.length === 0 ? 'ok' : errors.join('\n'));
  return errors.length === 0 ? 0 : 1;
}

if (import.meta.main) process.exit(main(process.argv));
