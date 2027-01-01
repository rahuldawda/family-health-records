// STORY-087 SR-17 and plan review P-L1, client side (slice 4, PR S4-9): the real export source (createExportSource) and the family export, with a recording `fetch`.
//   - the file download sends `cache: 'no-store'` (and no cookie, no referrer), so a shared PC's disk cache never holds an exported document;
//   - when record_export() fails, nothing is signed and no file is requested: the first `sign-export` or file request comes after the export entry is written.
// Modules: packages/core/src/export/index.ts and sources.ts (both exist on feat/s4-9-export). Contract: docs/testing/s4/S4-9-sign.md.
import { describe, expect, it } from 'vitest';
import { runExport } from '../src/export/index.ts';
import { bodyChunks, createExportSource, createSignExport, SIGN_EXPORT_BATCH } from '../src/export/sources.ts';

const OWNER = '00000000-0000-0000-0000-0000000000a1';
const jwt = (sub: string) => `x.${btoa(JSON.stringify({ sub, email: 'o@example.test' })).replace(/=+$/, '')}.y`;
const GROUP = '00000000-0000-0000-0000-0000000000b1';
const PROFILE = '00000000-0000-0000-0000-0000000000c1';
const DOC = '00000000-0000-0000-0000-0000000000d1';

function fakeFetch(opts: { failRecord?: boolean } = {}) {
  const calls: { url: string; init: RequestInit }[] = [];
  const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
  const fetchFn = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.includes('/rest/v1/memberships')) return j([{ account_id: OWNER, group_id: GROUP, role: 'owner', own_profile_id: PROFILE }]);
    if (url.includes('/rest/v1/accounts')) return j([{ display_name: 'Olive Owner' }]);
    if (url.includes('/rest/v1/profiles')) return j([{ id: PROFILE, group_id: GROUP, account_id: OWNER, full_name: 'Olive Owner', date_of_birth: '1975-04-01', managed_by: null }]);
    if (url.includes('/rest/v1/documents')) return j([{ id: DOC, profile_id: PROFILE, uploaded_by: OWNER, doc_type: 'lab_report', doc_date: '2026-11-20', mime_type: 'application/pdf', deleted_at: null, status: 'ready' }]);
    if (url.includes('/rest/v1/lab_values') || url.includes('/rest/v1/activity_log') || url.includes('/rest/v1/change_history') || url.includes('/rest/v1/emergency_cards')) return j([]);
    if (url.includes('/rest/v1/rpc/record_export')) return opts.failRecord ? j({ message: 'x' }, 500) : new Response(null, { status: 204 });
    if (url.includes('/functions/v1/sign-export')) return j({ links: [{ document_id: DOC, url: 'https://files.example.test/obj?sig=1' }], expires_in: 300 });
    if (url.includes('/functions/v1/sign-download')) return j({ url: 'https://files.example.test/obj?sig=1', expires_in: 300 });
    if (url.startsWith('https://files.example.test/')) return new Response(new Uint8Array([37, 80, 68, 70]), { status: 200 });
    return j({}, 404);
  }) as typeof fetch;
  return { fetchFn, calls };
}

// the third argument decides which function signs: the family export passes createSignExport() (sign-export, batched), the own export the default (sign-download)
const make = (f: ReturnType<typeof fakeFetch>, scope: 'mine' | 'family' = 'family') => createExportSource({ url: 'https://p.supabase.example.test', publishableKey: 'k', fetchFn: f.fetchFn }, async () => jwt(OWNER), scope === 'family' ? createSignExport() : undefined);

describe('STORY-087 P-L1 the file download is not cached', () => {
  it('STORY-087 P-L1 openFile asks for cache "no-store", sends no credentials and no referrer, and uses GET', async () => {
    const f = fakeFetch();
    const src = make(f);
    const it = await src.openFile('https://files.example.test/obj?sig=1');
    for await (const _ of it) { /* drain */ }
    const call = f.calls.find((c) => c.url.startsWith('https://files.example.test/'))!;
    expect(call.init.cache).toBe('no-store');
    expect(call.init.credentials).toBe('omit');
    expect(call.init.referrerPolicy).toBe('no-referrer');
    expect(call.init.method).toBe('GET');
    expect(Object.keys((call.init.headers ?? {}) as Record<string, string>).map((h) => h.toLowerCase())).not.toContain('authorization');
  });

  it('STORY-087 P-L1 the function calls and the reads carry no cookie and no referrer either', async () => {
    const f = fakeFetch();
    const src = make(f);
    await src.source.me();
    await src.source.fileLink(DOC);
    for (const c of f.calls) { expect(c.init.credentials, c.url).toBe('omit'); expect(c.init.referrerPolicy, c.url).toBe('no-referrer'); }
  });

  it('STORY-087 P-L1 a failed download is an error, not a partial file', async () => {
    const f = fakeFetch();
    const src = createExportSource({ url: 'https://p.supabase.example.test', publishableKey: 'k', fetchFn: (async () => new Response('x', { status: 403 })) as typeof fetch }, async () => jwt(OWNER));
    await expect(src.openFile('https://files.example.test/x')).rejects.toThrow();
    expect(f.calls).toEqual([]);
    expect(typeof bodyChunks).toBe('function');
  });
});

it('STORY-087 SR-21 one sign-export call asks for at most 25 documents', () => { expect(SIGN_EXPORT_BATCH).toBeGreaterThan(0); expect(SIGN_EXPORT_BATCH).toBeLessThanOrEqual(25); });

describe('STORY-087 SR-17 nothing is signed when the export entry cannot be written', () => {
  const ports = (f: ReturnType<typeof fakeFetch>, scope: 'mine' | 'family' = 'family') => {
    const src = make(f, scope);
    const out: string[] = [];
    return {
      ...src,
      writer: { add: async (p: string) => { out.push(p); }, close: async () => undefined, abort: async () => undefined },
      recordExport: async () => {
        const res = await f.fetchFn('https://p.supabase.example.test/rest/v1/rpc/record_export', { method: 'POST', body: '{}', credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!res.ok) throw new Error('record_failed');
      },
      onProgress: () => undefined, log: () => undefined, now: () => new Date('2026-12-20T12:00:00Z'), written: out,
    };
  };

  it('STORY-087 SR-17 record_export fails: the export stops with "log_failed"; no request to sign-export, sign-download or the storage host; nothing is written', async () => {
    const f = fakeFetch({ failRecord: true });
    const p = ports(f);
    await expect(runExport('family', p as never)).rejects.toMatchObject({ code: 'log_failed' });
    expect(f.calls.filter((c) => /sign-export|sign-download|files\.example\.test/.test(c.url))).toEqual([]);
    expect(p.written).toEqual([]);
  });

  it('STORY-087 SR-17 control: when it succeeds, the record request comes before the first signing request, and the file is then downloaded with no-store', async () => {
    const f = fakeFetch();
    const p = ports(f);
    await runExport('family', p as never);
    const urls = f.calls.map((c) => c.url);
    const rec = urls.findIndex((u) => u.includes('record_export'));
    const firstSign = urls.findIndex((u) => /sign-export|sign-download/.test(u));
    expect(rec).toBeGreaterThanOrEqual(0);
    expect(firstSign).toBeGreaterThan(rec);
    expect(f.calls.find((c) => c.url.startsWith('https://files.example.test/'))!.init.cache).toBe('no-store');
  });

  it('STORY-087 SR-17 the family export signs through sign-export, not sign-download (no `view` entry per file)', async () => {
    const f = fakeFetch();
    await runExport('family', ports(f) as never);
    expect(f.calls.some((c) => c.url.includes('/functions/v1/sign-export'))).toBe(true);
    expect(f.calls.some((c) => c.url.includes('/functions/v1/sign-download'))).toBe(false);
  });

  it('STORY-087 the own-data export keeps using sign-download', async () => {
    const f = fakeFetch();
    const p = ports(f, 'mine');
    await runExport('mine', p as never);
    expect(f.calls.some((c) => c.url.includes('/functions/v1/sign-download'))).toBe(true);
    expect(f.calls.some((c) => c.url.includes('/functions/v1/sign-export'))).toBe(false);
  });

  it('STORY-087 sign-export requests carry only {document_ids} in a POST body, at most 25 ids, and never put an id in the URL', async () => {
    const f = fakeFetch();
    await runExport('family', ports(f) as never);
    for (const c of f.calls.filter((x) => x.url.includes('/functions/v1/sign-export'))) {
      expect(c.init.method).toBe('POST');
      expect(c.url).not.toMatch(/[?&]|[0-9a-f]{8}-[0-9a-f]{4}/);
      const b = JSON.parse(String(c.init.body)) as { document_ids: string[] };
      expect(Object.keys(b)).toEqual(['document_ids']);
      expect(b.document_ids.length).toBeGreaterThan(0);
      expect(b.document_ids.length).toBeLessThanOrEqual(25);
    }
  });
});
