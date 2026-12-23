// STORY-089 (developer): what is saved on the phone is checked again when read, and a connection lost while asking shows nothing.
import { describe, expect, it } from 'vitest';
import { createUpdateCheck } from '../src/index.ts';

const REPO = 'https://github.com/rahuldawda/family-health-records';
const URL = `${REPO}/releases/download/v1.4.0/app.apk`;
const check = (saved: unknown, extra: Partial<Parameters<typeof createUpdateCheck>[0]> = {}) => createUpdateCheck({
  installedVersion: '1.3.0', now: () => 1000, fetchFn: (async () => new Response('', { status: 500 })) as typeof fetch,
  store: { get: async () => JSON.stringify(saved), set: async () => {} }, ...extra,
});

describe('STORY-089 the saved state', () => {
  it('STORY-089 AC3 a saved offer of this repository is shown without asking', async () => {
    expect(await check({ checkedAt: 1000, offer: { version: '1.4.0', downloadUrl: URL } }).check()).toEqual({ version: '1.4.0', downloadUrl: URL });
  });
  it('STORY-089 AC3 a saved address that is not this repository\'s own download is never offered', async () => {
    for (const downloadUrl of ['https://evil.example/app.apk', `${REPO}/releases/download/v1.0.0/app.apk`, 7]) {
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
