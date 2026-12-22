// STORY-051 / STORY-058 (S5-B4): the family reads that the emergency card and the person choice depend on are plain GETs. React Native's fetch turns `cache: 'no-store'` into a
// `_=<time>` query parameter, which PostgREST rejects as an unknown column (400), so the card never opened on Android. The browser sets no-store in apps/web/src/main.tsx instead.
import { describe, expect, it } from 'vitest';
import { createFamilyApi } from '../src/family-api.ts';

describe('STORY-051 family reads are plain GETs', () => {
  it('STORY-051 loadFamilyRows, readPersonChoice and readUiMode send no cache option and no "_" query parameter', async () => {
    const seen: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fetchFn = (async (url: string, init?: RequestInit) => { seen.push({ url, init }); return new Response('[]', { status: 200 }); }) as unknown as typeof fetch;
    const api = createFamilyApi({ url: 'https://x.example', publishableKey: 'k', fetchFn });
    await api.loadFamilyRows('t');
    await api.readPersonChoice('t', 'a');
    await api.readUiMode('t', 'a');
    expect(seen.length).toBeGreaterThanOrEqual(4);
    for (const s of seen) {
      expect(s.init?.cache, s.url).toBeUndefined();
      expect(s.url).not.toMatch(/[?&]_=/);
    }
  });
});
