// STORY-087 (owner export) on Android: React Native's fetch (whatwg-fetch 3.6.20, fetch.js:397-410) appends `_=<time>` to a GET that asks for `cache: 'no-store'`. A signed download link would then
// carry a query parameter its signature does not cover (the same effect PostgREST showed as a 400 in #99). Core keeps `no-store` for the browser (protected STORY-087 tests); the mobile app wraps its fetch.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { createExportSource } from '@fhr/core';
import { withoutCacheOption } from '../src/plain-get-fetch.ts';

// RN's own polyfill, resolved through react-native's dependency (the pnpm layout does not hoist it)
const req = createRequire(createRequire(import.meta.url).resolve('react-native/package.json'));
const { Request: RnRequest } = req('whatwg-fetch') as { Request: new (url: string, init?: RequestInit) => { url: string } };

const SIGNED = 'https://files.example.test/b/k?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=abc';

describe('STORY-087 Android signed downloads are plain GETs', () => {
  it('STORY-087 control: RN\'s Request really appends "_=" for no-store (what the wrapper has to prevent)', () => {
    expect(new RnRequest(SIGNED, { method: 'GET', cache: 'no-store' }).url).toMatch(/[?&]_=\d+/);
    expect(new RnRequest(SIGNED, { method: 'GET' }).url).toBe(SIGNED);
  });

  it('STORY-087 withoutCacheOption drops `cache` and keeps every other option; a call without init passes through', async () => {
    const seen: Array<{ input: unknown; init?: RequestInit }> = [];
    const inner = (async (input: unknown, init?: RequestInit) => { seen.push({ input, init }); return new Response('x'); }) as unknown as typeof fetch;
    const f = withoutCacheOption(inner);
    await f(SIGNED, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
    await f(SIGNED);
    expect(seen[0]!.init).toEqual({ method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer' });
    expect('cache' in seen[0]!.init!).toBe(false);
    expect(seen[1]!.init).toBeUndefined();
  });

  it('STORY-087 the export source on Android downloads the signed link with no cache option, so RN adds no "_=" parameter', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const rn = (async (input: string, init?: RequestInit) => {
      calls.push({ url: new RnRequest(input, init).url, init }); // what RN's fetch would send
      return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
    }) as unknown as typeof fetch;
    const s = createExportSource({ url: 'https://api.example.test', publishableKey: 'k', fetchFn: withoutCacheOption(rn) }, async () => 't');
    const chunks = await s.openFile(SIGNED);
    expect(chunks).toBeTruthy();
    expect(calls[0]!.url).toBe(SIGNED);
    expect(calls[0]!.init?.cache).toBeUndefined();
  });

  it('STORY-087 services.ts hands the wrapper to the export source', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../src/services.ts', import.meta.url), 'utf8');
    expect(src).toMatch(/createExportSource\(\{[\s\S]*fetchFn: withoutCacheOption\(/);
  });
});
