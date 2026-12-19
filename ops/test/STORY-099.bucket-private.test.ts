// Unit: unsigned GET against mocked bucket URLs. No network.
import { describe, expect, it, vi } from 'vitest';
import { checkBucketsPrivate, runBucketCheck } from '../bucket-private.ts';

const targets = [
  { name: 'documents', url: 'https://acct.r2.test/fhr-documents/known-object-key-1' },
  { name: 'documents-overflow', url: 'https://s3.b2.test/documents-overflow/known-object-key-2' },
  { name: 'db-backups', url: 'https://s3.b2.test/db-backups/db-2026-12-19.dump.age' },
];
const answer = (statuses: number[]) => {
  const seen: { url: string; init: RequestInit }[] = [];
  const fetch = vi.fn(async (url: any, init: RequestInit = {}) => {
    seen.push({ url: String(url), init });
    const i = targets.findIndex((t) => t.url === String(url));
    return new Response(statuses[i] === 200 ? 'object bytes' : '<Error>AccessDenied</Error>', { status: statuses[i] });
  });
  return { fetch: fetch as any, seen };
};

describe('STORY-099 bucket privacy check (ops/bucket-private.ts)', () => {
  it('STORY-099 AC8 passes when all three buckets answer 403 to an unsigned GET', async () => {
    const m = answer([403, 403, 403]);
    expect(await checkBucketsPrivate({ fetch: m.fetch, targets })).toEqual({ ok: true, exposed: [], inconclusive: [] });
  });

  it('STORY-099 AC8 sends a plain GET with no Authorization header, no cookie and no signature in the URL, to each known key', async () => {
    const m = answer([403, 403, 403]);
    await checkBucketsPrivate({ fetch: m.fetch, targets });
    expect(m.seen.map((s) => s.url).sort()).toEqual(targets.map((t) => t.url).sort());
    for (const s of m.seen) {
      expect((s.init.method ?? 'GET').toUpperCase()).toBe('GET');
      const headerNames = Object.keys((s.init.headers ?? {}) as Record<string, string>).map((h) => h.toLowerCase());
      expect(headerNames).not.toContain('authorization');
      expect(headerNames).not.toContain('cookie');
      expect(s.url).not.toMatch(/X-Amz-|Signature|Authorization/i);
    }
  });

  it('STORY-099 AC8 a 200 from any bucket marks that bucket as exposed and the check as failed (mock answers 403, then 200)', async () => {
    const m = answer([403, 200, 403]);
    expect(await checkBucketsPrivate({ fetch: m.fetch, targets })).toEqual({ ok: false, exposed: ['documents-overflow'], inconclusive: [] });
  });

  it('STORY-099 AC8 any 2xx counts as exposed, including 206', async () => {
    const m = { fetch: (async () => new Response('x', { status: 206 })) as any };
    const r = await checkBucketsPrivate({ fetch: m.fetch, targets });
    expect(r.ok).toBe(false);
    expect(r.exposed).toEqual(['documents', 'documents-overflow', 'db-backups']);
  });

  it('STORY-099 AC8 401 is accepted as access-denied; 404 and 500 are inconclusive and fail the check without being called exposed', async () => {
    expect((await checkBucketsPrivate({ fetch: answer([401, 401, 401]).fetch, targets })).ok).toBe(true);
    const r = await checkBucketsPrivate({ fetch: answer([403, 404, 500]).fetch, targets });
    expect(r).toEqual({ ok: false, exposed: [], inconclusive: ['documents-overflow', 'db-backups'] });
  });

  it('STORY-099 AC8 a network error on a bucket is inconclusive, not a pass', async () => {
    const fetch = (async () => { throw new TypeError('fetch failed'); }) as any;
    const r = await checkBucketsPrivate({ fetch, targets });
    expect(r.ok).toBe(false);
    expect(r.inconclusive).toHaveLength(3);
  });

  it('STORY-099 AC8 when a bucket is exposed the job raises a GitHub issue naming only the bucket, and reports failure', async () => {
    const m = answer([403, 200, 403]);
    const posts: { url: string; init: RequestInit }[] = [];
    const fetch = vi.fn(async (url: any, init: RequestInit = {}) => {
      const u = String(url);
      if (u.startsWith('https://api.github.com')) {
        if ((init.method ?? 'GET') === 'GET') return new Response('[]', { status: 200 });
        posts.push({ url: u, init }); return new Response('{"number":3}', { status: 201 });
      }
      return m.fetch(url, init);
    });
    const r = await runBucketCheck({ fetch: fetch as any, targets, github: { repo: 'owner/repo', token: 'github-token-test' } });
    expect(r.ok).toBe(false);
    expect(posts).toHaveLength(1);
    expect(posts[0]!.url).toBe('https://api.github.com/repos/owner/repo/issues');
    const body = JSON.parse(posts[0]!.init.body as string);
    expect(body.body).toContain('exposed_bucket: documents-overflow');
    expect(JSON.stringify(body)).not.toMatch(/known-object-key|db-2026|https?:\/\//);
  });

  it('STORY-099 AC8 when all buckets are private the job makes no GitHub call', async () => {
    const m = answer([403, 403, 403]);
    const fetch = vi.fn(async (url: any, init: RequestInit = {}) => (String(url).startsWith('https://api.github.com') ? new Response('{}', { status: 500 }) : m.fetch(url, init)));
    const r = await runBucketCheck({ fetch: fetch as any, targets, github: { repo: 'owner/repo', token: 't' } });
    expect(r.ok).toBe(true);
    expect(fetch.mock.calls.some((c) => String(c[0]).startsWith('https://api.github.com'))).toBe(false);
  });
});
