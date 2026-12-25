// Checks a built APK: targetSdkVersion must be 36, every permission must be on the allowlist in
// docs/compliance/DATA_INVENTORY.md, no cleartext, only the app's own link schemes and no development-client component. Node built-ins only, so it runs before `pnpm install` finishes.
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

/** The link schemes the app itself declares: `scheme` in app.config.ts and the https App Link (app-link.ts). The test build adds those of its E2E plugins. */
export const RELEASE_SCHEMES = ['fhr', 'https'];
export const E2E_ONLY_SCHEMES = ['http', 'fhr-e2e'];
const DEV_CLIENT_PACKAGES = ['expo.modules.devlauncher.', 'expo.modules.devmenu.'];
const COMPONENTS = ['activity', 'activity-alias', 'service', 'receiver', 'provider'];

/**
 * Only our link schemes, and nothing of the development launcher or menu. `manifestTree` is `aapt2 dump xmltree <apk> --file AndroidManifest.xml`: an element's attributes and children are the lines indented under it.
 * A scheme counts inside an intent-filter only (a `queries` entry opens nothing of ours). A manifest that cannot be read, or one with no scheme at all, fails: our own `fhr` must be there.
 */
export function checkComponents(manifestTree: string, o: { e2e?: boolean } = {}): { ok: boolean; errors: string[] } {
  const allowed = o.e2e ? [...RELEASE_SCHEMES, ...E2E_ONLY_SCHEMES] : RELEASE_SCHEMES;
  const errors = new Set<string>();
  const open: { indent: number; name: string }[] = [];
  const elements = new Set<string>();
  let schemes = 0;
  for (const line of manifestTree.split(/\r?\n/)) {
    const m = /^( *)([EA]): (.*)$/.exec(line);
    if (!m) continue;
    const [indent, kind, rest] = [m[1]!.length, m[2], m[3]!];
    while (open.length > 0 && open[open.length - 1]!.indent >= indent) open.pop();
    if (kind === 'E') {
      const name = /^[^\s(]+/.exec(rest)?.[0] ?? '';
      open.push({ indent, name });
      elements.add(name);
      continue;
    }
    const element = open[open.length - 1]?.name ?? '';
    const attr = /^(?:[^="]*:)?(?:\(<unknown>\))?(\w*)(?:\(([^)]*)\))?=(.*)$/.exec(rest);
    if (!attr) continue;
    const [, written, id, raw] = attr;
    const key = written || (id === '0x01010027' ? 'scheme' : id === '0x01010003' ? 'name' : ''); // the name can be missing; the id is what Android reads
    const value = /^"([^"]*)"(?: \(Raw: "\1"\))?\s*$/.exec(raw!)?.[1];
    if (key === 'scheme' && element === 'data' && open.some((e) => e.name === 'intent-filter')) {
      if (value === 'fhr') schemes += 1;
      if (value === undefined) errors.add(`an intent-filter scheme cannot be read from the manifest: ${raw!.trim()}`);
      else if (!allowed.includes(value)) errors.add(`intent-filter scheme "${value}" is not one of ours (${allowed.join(', ')})`);
    }
    if (key === 'name' && COMPONENTS.includes(element) && value === undefined) errors.add(`a ${element} name cannot be read from the manifest: ${raw!.trim()}`);
    if ((key === 'name' || key === 'targetActivity') && COMPONENTS.includes(element) && DEV_CLIENT_PACKAGES.some((p) => value?.startsWith(p))) errors.add(`the manifest declares the development component ${value}`);
  }
  if (!elements.has('manifest') || !elements.has('application')) errors.add('the manifest could not be read: no manifest or application element');
  else if (schemes === 0) errors.add('no intent-filter scheme fhr found in the manifest; the app declares its own');
  return { ok: errors.size === 0, errors: [...errors] };
}

export const E2E_NSC_FILE = 'res/xml/fhr_e2e_network_security_config.xml';

/** A private IPv4 address in 172.16.0.0/12 (RFC 1918): 172.16.0.0 to 172.31.255.255, written plainly (no leading zeros). */
export function isPrivate172(host: string): boolean {
  const m = /^172\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/.exec(host);
  if (!m) return false;
  const [b, c, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return b >= 16 && b <= 31 && c <= 255 && d <= 255;
}

/**
 * The only cleartext allowance the test build may carry. `tree` is `aapt2 dump xmltree <apk> --file res/xml/fhr_e2e_network_security_config.xml`
 * (null when the file is missing). Requires exactly one domain-config with cleartextTrafficPermitted=true and no base-config. The <domain> entries must be EITHER exactly {10.0.2.2} OR exactly {10.0.2.2, X}, where X is
 * the storage host the build was made for: the value of E2E_STORAGE_HOST at check time (or `o.storageHost`), and only when it is a private IPv4 address in 172.16.0.0/12. Every domain must set includeSubdomains=false.
 */
export function checkE2eNetworkConfig(tree: string | null, o: { storageHost?: string } = {}): { ok: boolean; errors: string[] } {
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
  const texts = lines.filter((l) => /^\s*T: /.test(l)).map((l) => /^\s*T: ['"]?([^'"]*?)['"]?\s*(\(|$)/.exec(l)?.[1]?.trim() ?? '');
  const configured = (o.storageHost ?? process.env.E2E_STORAGE_HOST ?? '').trim();
  const extra = isPrivate172(configured) ? configured : null;
  const justBase = texts.length === 1 && texts[0] === '10.0.2.2';
  const basePlusExtra = extra !== null && texts.length === 2 && texts.includes('10.0.2.2') && texts.includes(extra) && texts[0] !== texts[1];
  if (doms !== texts.length || (!justBase && !basePlusExtra)) {
    errors.push(`the test network security config domains must be exactly 10.0.2.2${extra ? ` or exactly 10.0.2.2 and ${extra}` : ''}; found ${texts.length}`);
    if (!texts.includes('10.0.2.2')) errors.push('the domains must include 10.0.2.2');
  }
  const inc = lines.filter((l) => /includeSubdomains/.test(l));
  if (inc.length !== doms || inc.some((l) => !falsy.test(l))) errors.push('every domain must set includeSubdomains=false');
  return { ok: errors.length === 0, errors };
}

export const E2E_NSC_NAME = 'fhr_e2e_network_security_config';

export interface ResEntry { id: string; name: string; paths: string[] }

/**
 * Tolerant parse of `aapt2 dump resources <apk>`. Expected shape (build-tools 36, UNVERIFIED against the real binary, hence the tolerance):
 *   resource 0x7f150000 xml/fhr_e2e_network_security_config
 *     () (file) res/xml/fhr_e2e_network_security_config.xml type=XML
 * A release build may shorten file paths (res/xx.xml) and collapse names, so callers resolve by id first.
 */
export function parseResourceDump(dump: string): ResEntry[] {
  const out: ResEntry[] = [];
  let cur: ResEntry | null = null;
  for (const line of dump.split(/\r?\n/)) {
    const h = /\bresource\s+(0x[0-9a-fA-F]{8})\s+(\S+)/.exec(line);
    if (h) { cur = { id: h[1]!.toLowerCase(), name: h[2]!, paths: [] }; out.push(cur); continue; }
    const f = /\(file\)\s+(\S+)/.exec(line);
    if (f && cur) cur.paths.push(f[1]!);
  }
  return out;
}

/** The resource the manifest's networkSecurityConfig points at: an id (@0x7f..) or a name (@xml/..), whichever aapt2 printed. */
export function manifestNscRef(manifestTree: string): { id: string | null; name: string | null; line: string | null } {
  const line = manifestTree.split(/\r?\n/).find((l) => /networkSecurityConfig/.test(l)) ?? null;
  if (!line) return { id: null, name: null, line };
  const id = /=\s*@(0x[0-9a-fA-F]+)/.exec(line)?.[1]?.toLowerCase() ?? null;
  const name = /=\s*@(?:\w+:)?(xml\/[\w$.]+)/.exec(line)?.[1] ?? null;
  return { id, name, line };
}

/**
 * Finds the XML file(s) the manifest's networkSecurityConfig really names, and checks the reference is the test resource.
 * By id when the dump has it; otherwise by name; never by assuming the source path (release builds shorten paths).
 */
export function resolveNscFiles(manifestTree: string, dump: string): { paths: string[]; errors: string[] } {
  const ref = manifestNscRef(manifestTree);
  const entries = parseResourceDump(dump);
  const errors: string[] = [];
  const byName = entries.filter((e) => e.name === `xml/${E2E_NSC_NAME}`);
  let hit = ref.id ? entries.find((e) => e.id === ref.id) : undefined;
  if (!hit && ref.name) hit = entries.find((e) => e.name === ref.name);
  if (!hit) return { paths: [], errors: ['the manifest networkSecurityConfig reference was not found in the resource table'] };
  // Names may be collapsed in a shrunk build. If the test resource is visible by name it must be the one the manifest points at.
  if (byName.length > 0 && !byName.some((e) => e.id === hit!.id)) errors.push(`the manifest networkSecurityConfig points at ${hit.id} (${hit.name}), not at xml/${E2E_NSC_NAME}`);
  if (hit.paths.length === 0) errors.push(`resource ${hit.id} (${hit.name}) has no file path in the resource dump`);
  return { paths: hit.paths, errors };
}

/** Names and paths only, for a failure message: the manifest reference line and every xml resource with its files. Nothing app-specific or secret. */
export function nscDiagnostics(manifestTree: string, dump: string): string[] {
  const out: string[] = [];
  const ref = manifestNscRef(manifestTree);
  if (ref.line) out.push(`manifest: ${ref.line.trim()}`);
  const lines = dump.split(/\r?\n/);
  let show = false;
  for (const l of lines) {
    if (/\bresource\s+0x[0-9a-fA-F]{8}\s+/.test(l)) show = /\bxml\//.test(l) || (!!ref.id && l.includes(ref.id));
    if (show && /\bresource\s|\(file\)/.test(l)) out.push(`dump: ${l.trim()}`);
    if (out.length > 60) { out.push('dump: ...'); break; }
  }
  if (out.length === (ref.line ? 1 : 0)) out.push(`dump: no xml/ resources found in ${lines.length} lines; first lines: ${lines.slice(0, 5).map((x) => x.trim()).join(' | ')}`);
  return out;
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
  const links = x.error || x.status !== 0 ? [] : checkComponents(x.stdout, { e2e }).errors; // a failed dump is already an error above
  let nscRes: { ok: boolean; errors: string[] } = { ok: true, errors: [] };
  if (e2e && !x.error && x.status === 0) {
    // Resolve the file the manifest really references (release builds shorten and obfuscate paths), then check its content.
    const d = spawnSync('aapt2', ['dump', 'resources', apk], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    const dump = d.error || d.status !== 0 ? '' : d.stdout;
    const found = resolveNscFiles(x.stdout, dump);
    const paths = found.paths.length > 0 ? found.paths : [E2E_NSC_FILE]; // last resort: the source path
    const results = paths.map((pth) => { const t = tree(pth); return checkE2eNetworkConfig(t.error || t.status !== 0 ? null : t.stdout); });
    const errs = [...found.errors.filter((e) => found.paths.length > 0 || !/not found in the resource table/.test(e) || results.every((r) => !r.ok)), ...results.flatMap((r) => r.errors)];
    const failed = errs.length > 0 || results.some((r) => !r.ok);
    nscRes = { ok: !failed, errors: failed ? [...errs, ...nscDiagnostics(x.stdout, dump)] : [] };
  }
  const errors = [...res.errors, ...clear.errors, ...links, ...nscRes.errors];
  console.log(errors.length === 0 ? 'ok' : errors.join('\n'));
  return errors.length === 0 ? 0 : 1;
}

if (import.meta.main) process.exit(main(process.argv));
