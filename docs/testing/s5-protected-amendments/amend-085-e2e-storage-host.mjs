#!/usr/bin/env node
// Amendment to a PROTECTED script (apps/mobile/scripts/check-target-sdk.ts, `checkE2eNetworkConfig`, STORY-085), android-qa, 21 Dec 2026, for the qa-lead and security to review and the team lead to apply.
// Why: the S5-A7 Android job serves the S3 stand-in (MinIO) on the Docker gateway and the E2E build must be allowed plain HTTP to it (E2E_STORAGE_HOST, a private address in 172.16.0.0/12). The guard allowed exactly one
// domain, 10.0.2.2, so the test build failed it (CI run 50884326767: "the test network security config must have exactly one domain, found 2"). Decision (team lead, 21 Dec 2026): the guard is relaxed, and pinned.
// New rule for the test build's network security config: no base-config; exactly one domain-config, with cleartextTrafficPermitted=true exactly once; the <domain> entries are EITHER exactly {10.0.2.2} OR exactly
// {10.0.2.2, X} where X is the value of the environment variable E2E_STORAGE_HOST at check time AND a private IPv4 address in 172.16.0.0/12 (RFC 1918); includeSubdomains=false on EVERY domain. With E2E_STORAGE_HOST
// unset (or not a 172.16.0.0/12 address) only {10.0.2.2} passes. The release build is unchanged (checkNoCleartext: no networkSecurityConfig at all).
// It also CREATES the unit tests for the new rule: apps/mobile/test/STORY-085.e2e-network-storage-host.test.ts (the extra host when the variable is set; refused when it is unset; a public address refused; a third domain
// refused; includeSubdomains=true refused; the 172.16.0.0/12 boundaries). The existing STORY-085.e2e-network.test.ts is not changed and still passes (it runs with the variable unset).
//
//   node docs/testing/s5-protected-amendments/amend-085-e2e-storage-host.mjs --check
//   node docs/testing/s5-protected-amendments/amend-085-e2e-storage-host.mjs
//   node ... --root <dir>     apply to another checkout
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');
const file = 'apps/mobile/scripts/check-target-sdk.ts';
const testFile = 'apps/mobile/test/STORY-085.e2e-network-storage-host.test.ts';

// the region replaced: from the doc comment of checkE2eNetworkConfig to the end of that function (each anchor must occur exactly once)
const START = '/**\n * The only cleartext allowance the test build may carry.';
const END = "  return { ok: errors.length === 0, errors };\n}\n\nexport const E2E_NSC_NAME";

const NEW = `/** A private IPv4 address in 172.16.0.0/12 (RFC 1918): 172.16.0.0 to 172.31.255.255, written plainly (no leading zeros). */
export function isPrivate172(host: string): boolean {
  const m = /^172\\.(0|[1-9]\\d{0,2})\\.(0|[1-9]\\d{0,2})\\.(0|[1-9]\\d{0,2})$/.exec(host);
  if (!m) return false;
  const [b, c, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return b >= 16 && b <= 31 && c <= 255 && d <= 255;
}

/**
 * The only cleartext allowance the test build may carry. \`tree\` is \`aapt2 dump xmltree <apk> --file res/xml/fhr_e2e_network_security_config.xml\`
 * (null when the file is missing). Requires exactly one domain-config with cleartextTrafficPermitted=true and no base-config. The <domain> entries must be EITHER exactly {10.0.2.2} OR exactly {10.0.2.2, X}, where X is
 * the storage host the build was made for: the value of E2E_STORAGE_HOST at check time (or \`o.storageHost\`), and only when it is a private IPv4 address in 172.16.0.0/12. Every domain must set includeSubdomains=false.
 */
export function checkE2eNetworkConfig(tree: string | null, o: { storageHost?: string } = {}): { ok: boolean; errors: string[] } {
  if (tree === null) return { ok: false, errors: [\`\${E2E_NSC_FILE} is missing or unreadable\`] };
  const errors: string[] = [];
  const lines = tree.split(/\\r?\\n/);
  const truthy = /=\\s*(true|\\(type 0x12\\)0xffffffff)\\b/;
  const falsy = /=\\s*(false|\\(type 0x12\\)0x0)\\b/;
  const elems = (name: string) => lines.filter((l) => new RegExp(\`^\\\\s*E: \${name}(\\\\s|\\\\()\`).test(l)).length;
  if (elems('base-config') > 0) errors.push('the test network security config has a base-config');
  if (elems('debug-overrides') > 0 || elems('trust-anchors') > 0 || elems('pin-set') > 0) errors.push('the test network security config has elements other than one domain-config');
  const dcs = elems('domain-config');
  if (dcs !== 1) errors.push(\`the test network security config must have exactly one domain-config, found \${dcs}\`);
  const dcLine = lines.find((l) => /cleartextTrafficPermitted/.test(l));
  if (!dcLine || !truthy.test(dcLine) || lines.filter((l) => /cleartextTrafficPermitted/.test(l)).length !== 1) errors.push('the domain-config must set cleartextTrafficPermitted=true exactly once');
  const doms = elems('domain');
  const texts = lines.filter((l) => /^\\s*T: /.test(l)).map((l) => /^\\s*T: ['"]?([^'"]*?)['"]?\\s*(\\(|$)/.exec(l)?.[1]?.trim() ?? '');
  const configured = (o.storageHost ?? process.env.E2E_STORAGE_HOST ?? '').trim();
  const extra = isPrivate172(configured) ? configured : null;
  const justBase = texts.length === 1 && texts[0] === '10.0.2.2';
  const basePlusExtra = extra !== null && texts.length === 2 && texts.includes('10.0.2.2') && texts.includes(extra) && texts[0] !== texts[1];
  if (doms !== texts.length || (!justBase && !basePlusExtra)) {
    errors.push(\`the test network security config domains must be exactly 10.0.2.2\${extra ? \` or exactly 10.0.2.2 and \${extra}\` : ''}; found \${texts.length}\`);
    if (!texts.includes('10.0.2.2')) errors.push('the domains must include 10.0.2.2');
  }
  const inc = lines.filter((l) => /includeSubdomains/.test(l));
  if (inc.length !== doms || inc.some((l) => !falsy.test(l))) errors.push('every domain must set includeSubdomains=false');
  return { ok: errors.length === 0, errors };
}

export const E2E_NSC_NAME`;

const TEST = `// STORY-085 (test build only, security review of the S5-A7 storage host): the E2E network security config may allow plain HTTP to 10.0.2.2, and also to ONE more host: the storage host the build was made for
// (E2E_STORAGE_HOST), only when it is a private IPv4 address in 172.16.0.0/12. Created by docs/testing/s5-protected-amendments/amend-085-e2e-storage-host.mjs.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkE2eNetworkConfig, isPrivate172 } from '../scripts/check-target-sdk.ts';

const nsc = (o: { domains?: string[]; sub?: string[]; base?: boolean } = {}) => [
  'N: android=http://schemas.android.com/apk/res/android',
  '  E: network-security-config (line=2)',
  ...(o.base ? ['    E: base-config (line=3)'] : []),
  '    E: domain-config (line=4)',
  '      A: cleartextTrafficPermitted=true (Raw: "true")',
  ...(o.domains ?? ['10.0.2.2']).flatMap((d, i) => [
    '      E: domain (line=5)',
    \`        A: includeSubdomains=\${o.sub?.[i] ?? 'false'} (Raw: "false")\`,
    \`        T: '\${d}'\`,
  ]),
].join('\\n');

describe('STORY-085 the E2E storage host in the network security config', () => {
  let saved: string | undefined;
  beforeEach(() => { saved = process.env.E2E_STORAGE_HOST; delete process.env.E2E_STORAGE_HOST; });
  afterEach(() => { if (saved === undefined) delete process.env.E2E_STORAGE_HOST; else process.env.E2E_STORAGE_HOST = saved; });

  it('STORY-085 with E2E_STORAGE_HOST set to a private 172.16.0.0/12 address, the config with 10.0.2.2 and that host passes (either order), and 10.0.2.2 alone still passes', () => {
    process.env.E2E_STORAGE_HOST = '172.18.0.1';
    expect(checkE2eNetworkConfig(nsc({ domains: ['10.0.2.2', '172.18.0.1'] }))).toEqual({ ok: true, errors: [] });
    expect(checkE2eNetworkConfig(nsc({ domains: ['172.18.0.1', '10.0.2.2'] })).ok).toBe(true);
    expect(checkE2eNetworkConfig(nsc()).ok).toBe(true);
    expect(checkE2eNetworkConfig(nsc({ domains: ['10.0.2.2', '172.18.0.1'] }), { storageHost: '172.18.0.1' }).ok).toBe(true);
  });

  it('STORY-085 with E2E_STORAGE_HOST unset, the extra host is refused and only 10.0.2.2 passes', () => {
    expect(checkE2eNetworkConfig(nsc({ domains: ['10.0.2.2', '172.18.0.1'] })).ok).toBe(false);
    expect(checkE2eNetworkConfig(nsc({ domains: ['172.18.0.1'] })).ok).toBe(false);
    expect(checkE2eNetworkConfig(nsc()).ok).toBe(true);
  });

  it('STORY-085 a host that is not the configured one is refused, and the config must name 10.0.2.2', () => {
    process.env.E2E_STORAGE_HOST = '172.18.0.1';
    expect(checkE2eNetworkConfig(nsc({ domains: ['10.0.2.2', '172.19.0.1'] })).ok).toBe(false);
    expect(checkE2eNetworkConfig(nsc({ domains: ['172.18.0.1'] })).ok).toBe(false);
    expect(checkE2eNetworkConfig(nsc({ domains: ['172.18.0.1', '172.18.0.1'] })).ok).toBe(false);
  });

  it('STORY-085 a public address is refused, even when E2E_STORAGE_HOST names it, and so is a private address outside 172.16.0.0/12', () => {
    for (const host of ['8.8.8.8', '203.0.113.7', '10.1.2.3', '192.168.1.5', '172.15.255.255', '172.32.0.1', 'example.test', '172.16.0.1.5', '172.016.0.1']) {
      process.env.E2E_STORAGE_HOST = host;
      expect(checkE2eNetworkConfig(nsc({ domains: ['10.0.2.2', host] })).ok, host).toBe(false);
    }
  });

  it('STORY-085 a third domain is refused', () => {
    process.env.E2E_STORAGE_HOST = '172.18.0.1';
    expect(checkE2eNetworkConfig(nsc({ domains: ['10.0.2.2', '172.18.0.1', '172.19.0.1'] })).ok).toBe(false);
    expect(checkE2eNetworkConfig(nsc({ domains: ['10.0.2.2', '172.18.0.1', 'example.test'] })).ok).toBe(false);
  });

  it('STORY-085 includeSubdomains=true on any domain is refused, and so is a missing includeSubdomains', () => {
    process.env.E2E_STORAGE_HOST = '172.18.0.1';
    expect(checkE2eNetworkConfig(nsc({ domains: ['10.0.2.2', '172.18.0.1'], sub: ['false', 'true'] })).ok).toBe(false);
    expect(checkE2eNetworkConfig(nsc({ domains: ['10.0.2.2', '172.18.0.1'], sub: ['true', 'false'] })).ok).toBe(false);
    expect(checkE2eNetworkConfig(nsc({ sub: ['true'] })).ok).toBe(false);
    const missing = nsc({ domains: ['10.0.2.2', '172.18.0.1'] }).split('\\n').filter((l, i, a) => !(l.includes('includeSubdomains') && a.slice(0, i).filter((x) => x.includes('includeSubdomains')).length === 1)).join('\\n');
    expect(checkE2eNetworkConfig(missing).ok).toBe(false);
  });

  it('STORY-085 a base-config is still refused with the extra host', () => {
    process.env.E2E_STORAGE_HOST = '172.18.0.1';
    expect(checkE2eNetworkConfig(nsc({ domains: ['10.0.2.2', '172.18.0.1'], base: true })).ok).toBe(false);
  });

  it('STORY-085 isPrivate172 accepts exactly 172.16.0.0 to 172.31.255.255', () => {
    expect(isPrivate172('172.16.0.0')).toBe(true);
    expect(isPrivate172('172.31.255.255')).toBe(true);
    expect(isPrivate172('172.18.0.1')).toBe(true);
    expect(isPrivate172('172.15.0.1')).toBe(false);
    expect(isPrivate172('172.32.0.1')).toBe(false);
    expect(isPrivate172('172.18.0.256')).toBe(false);
    expect(isPrivate172('172.18.0')).toBe(false);
    expect(isPrivate172('')).toBe(false);
  });
});
`;

const text = readFileSync(resolve(root, file), 'utf8');
const problems = [];
const a = text.split(START).length - 1;
const b = text.split(END).length - 1;
if (a !== 1) problems.push(`start anchor found ${a} times`);
if (b !== 1) problems.push(`end anchor found ${b} times`);
if (existsSync(resolve(root, testFile))) problems.push(`${testFile} already exists`);
if (problems.length) { process.stderr.write(`${file}: ${problems.join('; ')}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: both anchors are found exactly once and the new test file does not exist yet\n'); process.exit(0); }
const i = text.indexOf(START);
const j = text.indexOf(END) + END.length;
writeFileSync(resolve(root, file), text.slice(0, i) + NEW + text.slice(j));
writeFileSync(resolve(root, testFile), TEST);
process.stdout.write(`amended ${file} and created ${testFile}\n`);
