// STORY-087 SR-62 (web CSP, tested in CI), S4-9 security design section 1: the family export downloads files straight from the storage origins, so `connect-src` gains exactly those origins
// from a build variable, and nothing else changes. Module: apps/web/csp.ts (new; vite.config.ts uses it). Contract: docs/testing/s4/S4-9-sign.md.
//   parseStorageOrigins(raw, { production }): the origins of VITE_STORAGE_ORIGINS (comma or space separated); throws when missing in production, invalid or more than two
//   cspFor(supabaseOrigin, storage): the policy; renderHeaders(template, csp): the _headers file text (the CSP line only; vite.config.ts uses it)
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { cspFor, parseStorageOrigins, renderHeaders } from '../csp.ts';

const R2 = 'https://abc123.r2.cloudflarestorage.com';
const B2 = 'https://s3.us-west-004.backblazeb2.com';
const SUPA = 'https://project.supabase.example.test';
const template = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
const storageOrigins = (raw: string | undefined, mode: string) => parseStorageOrigins(raw, { production: mode === 'production' });
/** 'accepted', or what kind of refusal: the message names the variable, and says "at most two" for too many, "must list" for missing */
const bad = (raw: string | undefined, mode = 'production') => {
  try { storageOrigins(raw, mode); return 'accepted'; } catch (e) {
    const m = String((e as Error).message);
    return !m.includes('VITE_STORAGE_ORIGINS') ? `other:${m}` : /must list/.test(m) ? 'storage_origins_missing' : /at most two origins/.test(m) ? 'storage_origins_too_many' : 'storage_origins_invalid';
  }
};

describe('STORY-087 SR-62 the storage origins of a production build', () => {
  it('STORY-087 SR-62 one or two exact https origins are accepted, in the order given, spaces around the comma allowed', () => {
    expect(storageOrigins(R2, 'production')).toEqual([R2]);
    expect(storageOrigins(`${R2},${B2}`, 'production')).toEqual([R2, B2]);
    expect(storageOrigins(` ${R2} , ${B2} `, 'production')).toEqual([R2, B2]);
  });

  it.each([undefined, '', '   '])('STORY-087 SR-62 a production build with the variable %j fails: "storage_origins_missing"', (raw) => {
    expect(bad(raw)).toBe('storage_origins_missing');
  });

  it.each([
    ['a wildcard host', 'https://*.r2.cloudflarestorage.com'], ['a bare wildcard', '*'], ['a wildcard scheme', '*://abc.example.test'], ['a path', 'https://abc.example.test/bucket'],
    ['a trailing slash', 'https://abc.example.test/'], ['a port', 'https://abc.example.test:9000'], ['plain http', 'http://abc.example.test'], ['a query', 'https://abc.example.test?x=1'],
    ['a fragment', 'https://abc.example.test#x'], ['userinfo', 'https://user@abc.example.test'], ['a scheme only', 'https:'], ['a bare host', 'abc.example.test'], ['data:', 'data:'], ['blob:', 'blob:'],
    ["the keyword 'self'", "'self'"], ['upper case letters', 'https://ABC.example.test'], ['a space inside', 'https://abc example.test'],
  ])('STORY-087 SR-62 %s is refused: "storage_origins_invalid"', (_what, raw) => {
    expect(bad(raw)).toBe('storage_origins_invalid');
  });

  it.each([["https://abc.example.test; script-src 'unsafe-inline'"], ['https://abc.example.test\nX-Evil: 1'], ['https://abc.example.test;script-src']])(
    'STORY-087 SR-62 an attempt to add a second directive or a header (%j) is refused, whatever the reason given', (raw) => {
      expect(bad(raw)).not.toBe('accepted');
    });

  it('STORY-087 SR-62 more than two origins is refused: "storage_origins_too_many"', () => {
    expect(bad(`${R2},${B2},https://third.example.test`)).toBe('storage_origins_too_many');
  });

  it('STORY-087 SR-62 a wildcard in the second entry is refused too (every entry is checked)', () => {
    expect(bad(`${R2},https://*.example.test`)).toBe('storage_origins_invalid');
  });
});

describe('STORY-087 SR-62 development and CI', () => {
  it.each(['development', 'test'])('STORY-087 SR-62 in %s a missing variable falls back to one MinIO-style http origin with a port, no wildcard, no path', (mode) => {
    const o = storageOrigins(undefined, mode);
    expect(o).toHaveLength(1);
    expect(o[0]).toMatch(/^http:\/\/[a-z0-9.-]+:\d{2,5}$/);
  });

  it('STORY-087 SR-62 in development a given variable may be an http origin with a port, but a wildcard or a path is still refused', () => {
    expect(storageOrigins('http://127.0.0.1:54991', 'development')).toEqual(['http://127.0.0.1:54991']);
    expect(bad('http://*.example.test:9000', 'development')).toBe('storage_origins_invalid');
    expect(bad('http://127.0.0.1:54991/bucket', 'development')).toBe('storage_origins_invalid');
  });

  it('STORY-087 SR-62 the cleartext fallback never reaches a production build: production with no variable fails instead', () => {
    expect(bad(undefined, 'production')).toBe('storage_origins_missing');
  });
});

describe('STORY-087 SR-62 the generated policy and _headers', () => {
  const sample = cspFor(SUPA, [R2, B2]);

  it('STORY-087 SR-62 the policy for a sample value, character for character', () => {
    expect(sample).toBe(
      `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' ${SUPA} ${R2} ${B2}; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'`,
    );
  });

  it('STORY-087 SR-62 with no Supabase origin and one storage origin: connect-src is self plus that origin', () => {
    expect(cspFor(null, [R2])).toContain(`connect-src 'self' ${R2};`);
  });

  it('STORY-087 SR-62 with no storage origin the policy is the one of today (connect-src self and the Supabase origin)', () => {
    expect(cspFor(SUPA, [])).toContain(`connect-src 'self' ${SUPA};`);
  });

  it('STORY-087 SR-62 the generated _headers changes the CSP line and nothing else, and its connect-src holds exactly the configured origins', () => {
    const out = renderHeaders(template, sample);
    const a = template.split('\n'); const b = out.split('\n');
    expect(b).toHaveLength(a.length);
    const changed = b.map((l, i) => (l === a[i] ? null : i)).filter((i) => i !== null) as number[];
    expect(changed).toHaveLength(1);
    expect(b[changed[0]!]!.trim().startsWith('Content-Security-Policy:')).toBe(true);
    const csp = /Content-Security-Policy:\s*(.*)/.exec(out)![1]!;
    const connect = /(?:^|;)\s*connect-src\s+([^;]*)/.exec(csp)![1]!.trim().split(/\s+/);
    expect(connect).toEqual(["'self'", SUPA, R2, B2]);
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it('STORY-087 SR-62 every other directive of the generated header equals the checked-in template’s: default-src none, script-src self, no new source anywhere', () => {
    const dirs = (text: string) => Object.fromEntries((/Content-Security-Policy:\s*(.*)/.exec(text)![1]!).split(';').map((d) => d.trim()).filter(Boolean).map((d) => [d.split(/\s+/)[0]!, d.split(/\s+/).slice(1).join(' ')]));
    const t = dirs(template); const g = dirs(renderHeaders(template, sample));
    for (const k of Object.keys(t)) if (k !== 'connect-src') expect(g[k], k).toBe(t[k]);
    expect(Object.keys(g).sort()).toEqual(Object.keys(t).sort());
    expect(g['default-src']).toBe("'none'");
    expect(g['script-src']).toBe("'self'");
    expect(g['connect-src']).not.toMatch(/\*|unsafe|https:\s|http:\s|\bdata:|blob:/);
  });

  it('STORY-087 SR-62 the checked-in _headers keeps connect-src self only: the storage origins exist in the generated file, never in the template', () => {
    expect(/connect-src\s+'self'(;|\s*$)/.test(/Content-Security-Policy:\s*(.*)/.exec(template)![1]!)).toBe(true);
  });
});

describe('STORY-087 SR-62 the build fails without the variable', () => {
  const saved = process.env.VITE_STORAGE_ORIGINS;
  afterEach(() => { if (saved === undefined) delete process.env.VITE_STORAGE_ORIGINS; else process.env.VITE_STORAGE_ORIGINS = saved; });
  const config = async (mode: string, command: 'build' | 'serve') => ((await import('../vite.config.ts')).default as (e: { mode: string; command: string }) => unknown)({ mode, command });

  it('STORY-087 SR-62 vite config for a production build throws when VITE_STORAGE_ORIGINS is missing, has a wildcard or has three origins', async () => {
    delete process.env.VITE_STORAGE_ORIGINS;
    await expect(Promise.resolve().then(() => config('production', 'build'))).rejects.toThrow(/VITE_STORAGE_ORIGINS/);
    process.env.VITE_STORAGE_ORIGINS = 'https://*.example.test';
    await expect(Promise.resolve().then(() => config('production', 'build'))).rejects.toThrow(/VITE_STORAGE_ORIGINS/);
    process.env.VITE_STORAGE_ORIGINS = `${R2},${B2},https://c.example.test`;
    await expect(Promise.resolve().then(() => config('production', 'build'))).rejects.toThrow(/at most two/);
  });

  it('STORY-087 SR-62 with valid origins the production config builds; a development config needs no variable', async () => {
    process.env.VITE_STORAGE_ORIGINS = `${R2},${B2}`;
    await expect(Promise.resolve().then(() => config('production', 'build'))).resolves.toBeTruthy();
    delete process.env.VITE_STORAGE_ORIGINS;
    await expect(Promise.resolve().then(() => config('development', 'serve'))).resolves.toBeTruthy();
  });
});
