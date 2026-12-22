// STORY-085 (test build only, security review of the S5-A7 storage host): the E2E network security config may allow plain HTTP to 10.0.2.2, and also to ONE more host: the storage host the build was made for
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
    `        A: includeSubdomains=${o.sub?.[i] ?? 'false'} (Raw: "false")`,
    `        T: '${d}'`,
  ]),
].join('\n');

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
    const missing = nsc({ domains: ['10.0.2.2', '172.18.0.1'] }).split('\n').filter((l, i, a) => !(l.includes('includeSubdomains') && a.slice(0, i).filter((x) => x.includes('includeSubdomains')).length === 1)).join('\n');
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
