// STORY-089 (developer): what is saved on the phone is checked again when read, and a connection lost while asking shows nothing.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createUpdateCheck } from '../src/index.ts';

const REPO = 'https://github.com/rahuldawda/family-health-records';
const URL = `${REPO}/releases/download/v1.4.0/family-health-records-1.4.0.apk`;
const check = (saved: unknown, extra: Partial<Parameters<typeof createUpdateCheck>[0]> = {}) => createUpdateCheck({
  installedVersion: '1.3.0', now: () => 1000, fetchFn: (async () => new Response('', { status: 500 })) as typeof fetch,
  store: { get: async () => JSON.stringify(saved), set: async () => {} }, ...extra,
});

describe('STORY-089 the saved state', () => {
  it('STORY-089 AC3 a saved offer of this repository is shown without asking', async () => {
    expect(await check({ checkedAt: 1000, offer: { version: '1.4.0', downloadUrl: URL } }).check()).toEqual({ version: '1.4.0', downloadUrl: URL });
  });
  it('STORY-089 AC3 a saved address that is not this repository\'s own download is never offered', async () => {
    for (const downloadUrl of ['https://evil.example/app.apk', `${REPO}/releases/download/v1.0.0/family-health-records-1.4.0.apk`, `${REPO}/releases/download/v1.4.0/app.apk`, 7]) {
      expect(await check({ checkedAt: 1000, offer: { version: '1.4.0', downloadUrl } }).check(), String(downloadUrl)).toBeNull();
    }
  });
  it('STORY-089 AC6 a connection lost while asking shows nothing', async () => {
    let online = true;
    const c = check(null, { online: () => online, fetchFn: (async () => { online = false; return new Response(JSON.stringify({ tag_name: 'v1.4.0', assets: [{ browser_download_url: URL }] })); }) as typeof fetch });
    expect(await c.check()).toBeNull();
  });
});

describe('STORY-089 which answers are asked again', () => {
  const asksAfter = async (body: string, status: number) => {
    let asks = 0;
    const c = check(null, { fetchFn: (async () => { asks += 1; return new Response(body, { status }); }) as typeof fetch });
    await c.check(); await c.check();
    return asks;
  };
  it('STORY-089 AC6 a malformed 200 answer is not counted as an answer: the next call asks again', async () => {
    for (const body of ['not json', 'null', '[]', '{}', '"v9.0.0"']) expect(await asksAfter(body, 200), body).toBe(2);
  });
  it('STORY-089 AC3 no release (404), or a release with nothing to offer, is an answer: not asked again that day', async () => {
    expect(await asksAfter('{}', 404)).toBe(1);
    expect(await asksAfter(JSON.stringify({ tag_name: 'latest', assets: [] }), 200)).toBe(1);
  });
});

describe('STORY-089 the request and the offered file', () => {
  const release = (...names: string[]) => JSON.stringify({ tag_name: 'v1.4.0', assets: names.map((n) => ({ browser_download_url: `${REPO}/releases/download/v1.4.0/${n}` })) });
  const answering = (body: string) => (async () => new Response(body)) as typeof fetch;
  it('STORY-089 AC7 a redirect is an error, not followed', async () => {
    let init: RequestInit | undefined;
    await check(null, { fetchFn: (async (_: unknown, i?: RequestInit) => { init = i; return new Response('{}'); }) as typeof fetch }).check();
    expect(init?.redirect).toBe('error');
  });
  it('STORY-089 AC3 only the file release.yml names for this version is offered, wherever it is in the list', async () => {
    expect(await check(null, { fetchFn: answering(release('other.apk', 'family-health-records-1.3.0.apk', 'family-health-records-1.4.0.apk')) }).check()).toEqual({ version: '1.4.0', downloadUrl: URL });
    expect(await check(null, { fetchFn: answering(release('other.apk', 'family-health-records-1.3.0.apk')) }).check()).toBeNull();
    expect(readFileSync(new globalThis.URL('../../../.github/workflows/release.yml', import.meta.url), 'utf8')).toContain('release/family-health-records-${VERSION}.apk');
  });
  it('STORY-089 AC8 latest() still gives a dismissed offer, and shares the request with check()', async () => {
    let asks = 0;
    const c = check(null, { fetchFn: (async () => { asks += 1; return new Response('', { status: 429 }); }) as typeof fetch });
    await Promise.all([c.check(), c.latest()]);
    expect(asks).toBe(1);
    const d = check({ checkedAt: 1000, offer: { version: '1.4.0', downloadUrl: URL }, dismissed: '1.4.0' });
    expect(await d.check()).toBeNull();
    expect(await d.latest()).toEqual({ version: '1.4.0', downloadUrl: URL });
  });
});

describe('STORY-089 the saved answer, without asking', () => {
  const offer = { version: '1.4.0', downloadUrl: URL };
  const never = (async () => { throw new Error('asked'); }) as typeof fetch;
  it('STORY-089 AC3 saved() gives the stored offer at once, also when a new check is due', async () => {
    const c = check({ checkedAt: 0, offer }, { now: () => 10 ** 12, fetchFn: never });
    expect(await c.saved()).toEqual({ offer, available: offer });
  });
  it('STORY-089 AC4 AC8 saved() keeps a dismissed offer for About only, and gives nothing that is not newer or while offline', async () => {
    expect(await check({ checkedAt: 0, offer, dismissed: '1.4.0' }, { fetchFn: never }).saved()).toEqual({ offer: null, available: offer });
    expect(await check({ checkedAt: 0, offer }, { installedVersion: '1.4.0', fetchFn: never }).saved()).toEqual({ offer: null, available: null });
    expect(await check({ checkedAt: 0, offer }, { online: () => false, fetchFn: never }).saved()).toEqual({ offer: null, available: null });
  });
});
