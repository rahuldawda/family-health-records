// STORY-089 AC3 to AC8 (qa-lead): the in-app update check, with a mocked GitHub "latest release" answer. ADR-009 decision 4.
// The field names are GitHub's REST ones (ADR-009 cites https://docs.github.com/en/rest/releases/releases, checked 19 Dec 2026).
// Interface the app must use: createUpdateCheck, LATEST_RELEASE_URL, UPDATE_CHECK_INTERVAL_MS from @fhr/core.
import { describe, expect, it } from 'vitest';
import { LATEST_RELEASE_URL, UPDATE_CHECK_INTERVAL_MS, createUpdateCheck } from '../src/index.ts';

const REPO = 'https://github.com/rahuldawda/family-health-records';
const START = Date.parse('2026-12-23T06:00:00Z');
const apkUrl = (v: string) => `${REPO}/releases/download/v${v}/family-health-records-${v}.apk`;
const apkAsset = (v: string, url = apkUrl(v)) => ({ name: `family-health-records-${v}.apk`, browser_download_url: url });
/** A release as release.yml makes it: the APK beside SHA256SUMS and the SBOM. */
const release = (v: string, extra: Record<string, unknown> = {}) => ({
  tag_name: `v${v}`, draft: false, prerelease: false,
  assets: [{ name: 'SHA256SUMS', browser_download_url: `${REPO}/releases/download/v${v}/SHA256SUMS` }, apkAsset(v), { name: 'sbom.cdx.json', browser_download_url: `${REPO}/releases/download/v${v}/sbom.cdx.json` }],
  ...extra,
});

type Answer = () => Promise<Response>;
const json = (body: unknown, status = 200): Answer => async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const offline: Answer = async () => { throw new TypeError('Network request failed'); };

function world(o: { installed?: string; answer?: Answer } = {}) {
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  const s = { answer: o.answer ?? json(release('1.4.0')), now: START, online: true, saved: null as string | null };
  const make = (installed = o.installed ?? '1.3.0') => createUpdateCheck({
    installedVersion: installed,
    fetchFn: (async (input: RequestInfo | URL, init?: RequestInit) => { calls.push({ url: String(input), init }); return s.answer(); }) as typeof fetch,
    now: () => s.now,
    store: { get: async () => s.saved, set: async (v: string) => { s.saved = v; } },
    online: () => s.online,
    timeoutMs: 50,
  });
  return { s, calls, make, check: make(), nextDay: () => { s.now += UPDATE_CHECK_INTERVAL_MS; } };
}
const OFFER = { version: '1.4.0', downloadUrl: apkUrl('1.4.0') };

describe('STORY-089 AC3 a newer release is offered', () => {
  it('STORY-089 AC3 gives the version and the APK\'s own release download address', async () => {
    expect(await world().check.check()).toEqual(OFFER);
  });
  it('STORY-089 AC3 the interval is one day and the endpoint is this repository\'s latest release', () => {
    expect(UPDATE_CHECK_INTERVAL_MS).toBe(86_400_000);
    expect(LATEST_RELEASE_URL).toBe('https://api.github.com/repos/rahuldawda/family-health-records/releases/latest');
  });
  it('STORY-089 AC3 asks at most once a day, however often the app comes to the foreground, and keeps showing what it found', async () => {
    const w = world();
    await w.check.check();
    w.s.now += UPDATE_CHECK_INTERVAL_MS - 1;
    expect(await w.check.check()).toEqual(OFFER);
    expect(w.calls).toHaveLength(1);
    w.s.now += 1;
    await w.check.check();
    expect(w.calls).toHaveLength(2);
  });
  it('STORY-089 AC3 the day and the offer survive a restart of the app', async () => {
    const w = world();
    await w.check.check();
    expect(await w.make().check()).toEqual(OFFER);
    expect(w.calls).toHaveLength(1);
  });
  it('STORY-089 AC3 start and return to the foreground at the same moment make one request', async () => {
    const w = world();
    const both = await Promise.all([w.check.check(), w.check.check()]);
    expect(both).toEqual([OFFER, OFFER]);
    expect(w.calls).toHaveLength(1);
  });
  it('STORY-089 AC3 a clock set back does not stop the check', async () => {
    const w = world();
    await w.check.check();
    w.s.now -= 3 * UPDATE_CHECK_INTERVAL_MS;
    await w.check.check();
    expect(w.calls).toHaveLength(2);
  });
  it('STORY-089 AC3 AC4 after the person installs the new version the remembered offer is gone, without waiting a day', async () => {
    const w = world();
    await w.check.check();
    expect(await w.make('1.4.0').check()).toBeNull();
  });
  it('STORY-089 AC3 an offer goes when a later check no longer finds it (the owner pulled the release)', async () => {
    const w = world();
    await w.check.check();
    w.nextDay();
    w.s.answer = json(release('1.3.0'));
    expect(await w.check.check()).toBeNull();
  });
});

describe('STORY-089 AC3 only this repository\'s own release download is ever opened', () => {
  const file = 'family-health-records-1.4.0.apk';
  const refused: Array<[string, string]> = [
    ['another host', `https://evil.example/rahuldawda/family-health-records/releases/download/v1.4.0/${file}`],
    ['a host that only starts like GitHub', `https://github.com.evil.example/rahuldawda/family-health-records/releases/download/v1.4.0/${file}`],
    ['a user name that looks like GitHub', `https://github.com@evil.example/rahuldawda/family-health-records/releases/download/v1.4.0/${file}`],
    ['another repository', `https://github.com/someone/else/releases/download/v1.4.0/${file}`],
    ['a repository whose name only starts the same', `https://github.com/rahuldawda/family-health-records-fork/releases/download/v1.4.0/${file}`],
    ['plain http', `http://github.com/rahuldawda/family-health-records/releases/download/v1.4.0/${file}`],
    ['a path that climbs out', `${REPO}/releases/download/v1.4.0/../../../../../someone/else/releases/download/v1.4.0/${file}`],
    ['an encoded path that climbs out', `${REPO}/releases/download/v1.4.0/%2e%2e/%2e%2e/%2e%2e/%2e%2e/%2e%2e/someone/else/${file}`],
    ['not a release download', `${REPO}/raw/main/${file}`],
    ['the download of another tag', `${REPO}/releases/download/v1.0.0/${file}`],
    ['a query that could redirect', `${apkUrl('1.4.0')}?to=https://evil.example/x.apk`],
    ['another scheme', 'intent://evil.example/x.apk#Intent;scheme=https;end'],
    ['not an address', ''],
  ];
  for (const [why, url] of refused) {
    it(`STORY-089 AC3 refuses ${why}`, async () => {
      expect(await world({ answer: json(release('1.4.0', { assets: [apkAsset('1.4.0', url)] })) }).check.check()).toBeNull();
    });
  }
  it('STORY-089 AC3 a release without an APK shows nothing', async () => {
    for (const assets of [[], [{ name: 'SHA256SUMS', browser_download_url: `${REPO}/releases/download/v1.4.0/SHA256SUMS` }], null, 'x']) {
      expect(await world({ answer: json(release('1.4.0', { assets })) }).check.check(), JSON.stringify(assets)).toBeNull();
    }
  });
});

describe('STORY-089 AC4 the same or a lower version', () => {
  for (const v of ['1.3.0', '1.2.9', '0.9.0']) {
    it(`STORY-089 AC4 ${v} shows nothing when 1.3.0 is installed`, async () => {
      expect(await world({ answer: json(release(v)) }).check.check()).toBeNull();
    });
  }
});

describe('STORY-089 AC5 versions are compared by number; drafts, pre-releases and other tags are ignored', () => {
  for (const [installed, latest, newer] of [['1.9.0', '1.10.0', true], ['1.10.0', '1.9.0', false], ['1.3.9', '1.3.10', true], ['9.0.0', '10.0.0', true], ['2.0.0', '1.99.99', false]] as const) {
    it(`STORY-089 AC5 installed ${installed}, released ${latest}: ${newer ? 'offered' : 'nothing'}`, async () => {
      expect((await world({ installed, answer: json(release(latest)) }).check.check())?.version ?? null).toBe(newer ? latest : null);
    });
  }
  it('STORY-089 AC5 a draft or a release marked pre-release is ignored', async () => {
    expect(await world({ answer: json(release('2.0.0', { draft: true })) }).check.check()).toBeNull();
    expect(await world({ answer: json(release('2.0.0', { prerelease: true })) }).check.check()).toBeNull();
  });
  for (const tag of ['v2.0.0-rc.1', 'v2.0.0-beta', 'latest', 'v2', 'v2.0', 'v2.0.0.1', 'v2.0.x', 'v2.0.0 ', 'release-2.0.0', '', 7, null]) {
    it(`STORY-089 AC5 the tag ${JSON.stringify(tag)} is not a version: nothing is shown`, async () => {
      const assets = [{ name: 'family-health-records-2.0.0.apk', browser_download_url: `${REPO}/releases/download/${String(tag)}/family-health-records-2.0.0.apk` }];
      expect(await world({ answer: json(release('2.0.0', { tag_name: tag, assets })) }).check.check()).toBeNull();
    });
  }
  it('STORY-089 AC5 an installed version that cannot be read offers nothing', async () => {
    expect(await world({ installed: '' }).check.check()).toBeNull();
  });
});

describe('STORY-089 AC6 failure is silent and the check is tried again the next time', () => {
  const failures: Array<[string, Answer]> = [
    ['offline', offline],
    ['rate limited (403)', json({ message: 'API rate limit exceeded' }, 403)],
    ['rate limited (429)', json({ message: 'slow down' }, 429)],
    ['server error', json('<html>bad gateway</html>', 502)],
    ['an answer that is not JSON', json('not json')],
    ['no answer', () => new Promise<Response>(() => {})],
    ['an answer whose body never ends', async () => new Response(new ReadableStream({ start() {} }), { status: 200 })],
  ];
  for (const [why, answer] of failures) {
    it(`STORY-089 AC6 ${why}: nothing is shown, nothing is thrown, and the next start asks again`, async () => {
      const w = world({ answer });
      await expect(w.check.check()).resolves.toBeNull();
      w.s.answer = json(release('1.4.0'));
      w.s.now += 1000;
      expect(await w.check.check()).toEqual(OFFER);
      expect(w.calls).toHaveLength(2);
    });
  }
  it('STORY-089 AC6 no release yet, or an empty answer: nothing', async () => {
    for (const answer of [json({ message: 'Not Found' }, 404), json({}), json(null), json([])]) expect(await world({ answer }).check.check()).toBeNull();
  });
  it('STORY-089 AC6 a device that says it is offline makes no request and shows no banner; the offer is back when it is online', async () => {
    const w = world();
    w.s.online = false;
    expect(await w.check.check()).toBeNull();
    expect(w.calls).toHaveLength(0);
    w.s.online = true;
    expect(await w.check.check()).toEqual(OFFER);
    w.s.online = false;
    expect(await w.check.check()).toBeNull();
    w.s.online = true;
    expect(await w.check.check()).toEqual(OFFER);
  });
  it('STORY-089 AC6 a later check that fails keeps the offer already found', async () => {
    const w = world();
    await w.check.check();
    w.nextDay();
    w.s.answer = offline;
    expect(await w.check.check()).toEqual(OFFER);
  });
  it('STORY-089 AC6 a store that cannot be read or written, or holds rubbish, never throws', async () => {
    const broken = createUpdateCheck({ installedVersion: '1.3.0', fetchFn: (async () => json(release('1.4.0'))()) as typeof fetch, now: () => START, store: { get: async () => { throw new Error('io'); }, set: async () => { throw new Error('io'); } } });
    await expect(broken.check()).resolves.toEqual(OFFER);
    await expect(broken.dismiss('1.4.0')).resolves.toBeUndefined();
    const w = world();
    w.s.saved = '{rubbish';
    expect(await w.check.check()).toEqual(OFFER);
  });
});

describe('STORY-089 AC7 a plain GET that says nothing about the person or the phone', () => {
  it('STORY-089 AC7 exactly the public endpoint, no query, no body, no cookie, no token; the User-Agent is the app name and version', async () => {
    const w = world();
    await w.check.check();
    const { url, init } = w.calls[0]!;
    expect(url).toBe(LATEST_RELEASE_URL);
    expect((init?.method ?? 'GET').toUpperCase()).toBe('GET');
    expect(init?.body ?? null).toBeNull();
    expect(init?.credentials).toBe('omit');
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    expect(Object.keys(headers).filter((h) => !['accept', 'user-agent', 'x-github-api-version'].includes(h))).toEqual([]);
    expect(headers['user-agent']).toBe('family-health-records/1.3.0');
  });
  it('STORY-089 AC7 the request is the same after a day, a dismissal and a restart: nothing is added to tell phones apart', async () => {
    const w = world();
    await w.check.check();
    await w.check.dismiss('1.4.0');
    w.nextDay();
    await w.make().check();
    const shape = (c: (typeof w.calls)[number]) => [c.url, [...new Headers(c.init?.headers).entries()]];
    expect(shape(w.calls[1]!)).toEqual(shape(w.calls[0]!));
  });
});

describe('STORY-089 AC8 dismissed until a newer version', () => {
  it('STORY-089 AC8 stays dismissed for that version, also after a new check and a restart', async () => {
    const w = world();
    await w.check.check();
    await w.check.dismiss('1.4.0');
    expect(await w.check.check()).toBeNull();
    w.nextDay();
    expect(await w.make().check()).toBeNull();
    expect(w.calls).toHaveLength(2);
  });
  it('STORY-089 AC8 a newer version brings the banner back', async () => {
    const w = world();
    await w.check.check();
    await w.check.dismiss('1.4.0');
    w.nextDay();
    w.s.answer = json(release('1.4.1'));
    expect(await w.check.check()).toEqual({ version: '1.4.1', downloadUrl: apkUrl('1.4.1') });
  });
  it('STORY-089 AC8 a release that goes back to something older than the dismissed one stays hidden', async () => {
    const w = world({ installed: '1.0.0' });
    await w.check.check();
    await w.check.dismiss('1.4.0');
    w.nextDay();
    w.s.answer = json(release('1.2.0'));
    expect(await w.check.check()).toBeNull();
  });
});
