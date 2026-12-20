// STORY-099 AC4: the routing threshold is one config value (default 9 GB, the owner decision), not hard-coded in logic, and the provider limits it is compared with are
// config values that carry the date and the pages they were checked against. Contract: packages/core/src/storage-config.ts, docs/testing/SLICE4B_ACCEPTANCE.md section S4-7.
//   loadStorageConfig(env) -> { r2RoutingThresholdBytes, signedUrlTtlSeconds, limits: { r2FreeBytes, b2FreeBytes, verifiedOn: 'YYYY-MM-DD', sourceUrls: string[] } }
//     env.R2_ROUTING_THRESHOLD_BYTES: a plain non-negative integer in digits, at most limits.r2FreeBytes (otherwise it throws: a threshold above the free tier would spend money)
//     env.SIGNED_URL_TTL_SECONDS: an integer from 1 to 300 (never above 300, STORY-063 AC6); default 300
//   chooseProvider({ r2BytesInUse, incomingBytes }, config) -> 'r2' | 'b2': r2 while in use + incoming <= threshold
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { chooseProvider, loadStorageConfig } from '../src/index.ts';

describe('STORY-099 AC4 the one config value', () => {
  it('STORY-099 AC4 the default threshold is 9 GB (9,000,000,000 bytes, the owner decision) and the default link life is 300 seconds', () => {
    const c = loadStorageConfig({});
    expect(c.r2RoutingThresholdBytes).toBe(9_000_000_000);
    expect(c.signedUrlTtlSeconds).toBe(300);
  });

  it('STORY-099 AC4 the environment sets the threshold and the link life', () => {
    const c = loadStorageConfig({ R2_ROUTING_THRESHOLD_BYTES: '100', SIGNED_URL_TTL_SECONDS: '3' });
    expect(c.r2RoutingThresholdBytes).toBe(100);
    expect(c.signedUrlTtlSeconds).toBe(3);
  });

  it('STORY-099 AC4 a bad value is refused by name, not turned into a default: empty, words, negative, fractions, hex, exponents, spaces', () => {
    for (const bad of ['', 'abc', '-1', '1.5', '0x10', '9e9', ' 100', '100 ', '1,000', 'NaN', 'Infinity']) {
      expect(() => loadStorageConfig({ R2_ROUTING_THRESHOLD_BYTES: bad }), JSON.stringify(bad)).toThrow(/R2_ROUTING_THRESHOLD_BYTES/);
    }
  });

  it('STORY-099 AC4 a threshold above the R2 free tier is refused (it would spend money), and the free tier itself is allowed', () => {
    const free = loadStorageConfig({}).limits.r2FreeBytes;
    expect(() => loadStorageConfig({ R2_ROUTING_THRESHOLD_BYTES: String(free + 1) })).toThrow(/R2_ROUTING_THRESHOLD_BYTES/);
    expect(loadStorageConfig({ R2_ROUTING_THRESHOLD_BYTES: String(free) }).r2RoutingThresholdBytes).toBe(free);
  });

  it('STORY-099 AC4 a link life above 300 seconds, zero, negative or not a whole number is refused', () => {
    for (const bad of ['301', '0', '-3', '2.5', '', 'soon', '1e2']) expect(() => loadStorageConfig({ SIGNED_URL_TTL_SECONDS: bad }), bad).toThrow(/SIGNED_URL_TTL_SECONDS/);
    expect(loadStorageConfig({ SIGNED_URL_TTL_SECONDS: '300' }).signedUrlTtlSeconds).toBe(300);
    expect(loadStorageConfig({ SIGNED_URL_TTL_SECONDS: '1' }).signedUrlTtlSeconds).toBe(1);
  });

  it('STORY-099 AC4 the provider limits are config values: 10 GB each, with the date they were checked and the pages they came from', () => {
    const l = loadStorageConfig({}).limits;
    expect(l.r2FreeBytes).toBe(10_000_000_000);
    expect(l.b2FreeBytes).toBe(10_000_000_000);
    expect(l.verifiedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Number.isNaN(Date.parse(l.verifiedOn))).toBe(false);
    expect(Date.parse(l.verifiedOn)).toBeLessThanOrEqual(Date.now());
    expect(l.sourceUrls.length).toBeGreaterThanOrEqual(2);
    for (const u of l.sourceUrls) expect(u).toMatch(/^https:\/\//);
    expect(l.sourceUrls.join(' ')).toMatch(/cloudflare/);
    expect(l.sourceUrls.join(' ')).toMatch(/backblaze/);
  });

  it('STORY-099 AC4 the routing rule follows the configured threshold, not a number in the code', () => {
    const c = loadStorageConfig({ R2_ROUTING_THRESHOLD_BYTES: '100' });
    expect(chooseProvider({ r2BytesInUse: 60, incomingBytes: 40 }, c)).toBe('r2');
    expect(chooseProvider({ r2BytesInUse: 60, incomingBytes: 41 }, c)).toBe('b2');
    const big = loadStorageConfig({});
    expect(chooseProvider({ r2BytesInUse: 60, incomingBytes: 41 }, big)).toBe('r2');
  });

  it('STORY-099 AC1 AC2 at exactly the threshold the file goes to R2, one byte over it goes to B2, with the default 9 GB too', () => {
    const c = loadStorageConfig({});
    const t = c.r2RoutingThresholdBytes;
    expect(chooseProvider({ r2BytesInUse: t - 1000, incomingBytes: 1000 }, c)).toBe('r2');
    expect(chooseProvider({ r2BytesInUse: t - 1000, incomingBytes: 1001 }, c)).toBe('b2');
    expect(chooseProvider({ r2BytesInUse: t, incomingBytes: 0 }, c)).toBe('r2');
    expect(chooseProvider({ r2BytesInUse: t, incomingBytes: 1 }, c)).toBe('b2');
  });

  it('STORY-099 edge: zero usage routes to R2; one file bigger than the whole threshold goes to B2', () => {
    const c = loadStorageConfig({ R2_ROUTING_THRESHOLD_BYTES: '100' });
    expect(chooseProvider({ r2BytesInUse: 0, incomingBytes: 1 }, c)).toBe('r2');
    expect(chooseProvider({ r2BytesInUse: 0, incomingBytes: 100 }, c)).toBe('r2');
    expect(chooseProvider({ r2BytesInUse: 0, incomingBytes: 101 }, c)).toBe('b2');
  });

  it('STORY-099 AC1 a count that is negative, fractional or not a number is an error, never a silent route', () => {
    const c = loadStorageConfig({});
    for (const bad of [{ r2BytesInUse: -1, incomingBytes: 1 }, { r2BytesInUse: 1.5, incomingBytes: 1 }, { r2BytesInUse: 1, incomingBytes: Number.NaN }, { r2BytesInUse: 1, incomingBytes: -2 }, { r2BytesInUse: Infinity, incomingBytes: 1 }]) {
      expect(() => chooseProvider(bad, c), JSON.stringify(bad)).toThrow();
    }
  });
});

describe('STORY-099 AC4 not hard-coded in logic', () => {
  const root = resolve(import.meta.dirname, '../../..');
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (n === 'node_modules' || n === 'tests' || n === 'test' || n === '.git') return [];
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|mjs)$/.test(n) ? [p] : [];
  });
  it('STORY-099 AC4 the number 9,000,000,000 appears in no source file of the app, the functions or ops except the config file (and the docs)', () => {
    const where = ['packages/core/src', 'backend/supabase/functions', 'apps/web/src', 'apps/mobile/src', 'ops'];
    const hits: string[] = [];
    for (const d of where) for (const f of walk(resolve(root, d))) {
      const rel = relative(root, f);
      if (rel === 'packages/core/src/storage-config.ts') continue;
      if (/9_?000_?000_?000|\b9e9\b|9 \* 1000 \* 1000 \* 1000|9 \* 1e9/.test(readFileSync(f, 'utf8'))) hits.push(rel);
    }
    expect(hits).toEqual([]);
  });
});
