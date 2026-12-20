// STORY-087 (S4-9, security design): the real ports. openFile never lets the browser cache a document; the owner's links are signed in batches by `sign-export` (ids in, links out, absent id = missing),
// falling back to `sign-download` where the function is not deployed; the own export keeps `sign-download`. A fake fetch stands in for the server.
import { describe, expect, it } from 'vitest';
import { createExportSource, createSignExport } from '../src/export/sources.ts';

const ids = Array.from({ length: 25 }, (_, i) => `d0000000-0000-0000-0000-${String(i + 1).padStart(12, '0')}`);
const jwt = `x.${btoa(JSON.stringify({ sub: 'a1', email: 'e@example.test' }))}.y`;
const o = { url: 'https://p.example.test', publishableKey: 'k' };

function server(handler: (path: string, body: unknown) => { status?: number; json?: unknown }) {
  const calls: { path: string; init: RequestInit }[] = [];
  const fetchFn = (async (input: string, init: RequestInit) => {
    const path = input.replace(o.url, '');
    calls.push({ path, init });
    const r = handler(path, init.body ? JSON.parse(String(init.body)) : null);
    return { ok: (r.status ?? 200) < 300, status: r.status ?? 200, json: async () => r.json ?? [], body: null };
  }) as unknown as typeof fetch;
  return { calls, fetchFn };
}

const docsRows = ids.map((id) => ({ id, deleted_at: null }));

describe('STORY-087 SR-17 sign-export for the owner export', () => {
  it('STORY-087 a batch of up to 10 upcoming ids goes in one call, and each file then takes its own link without another call', async () => {
    const s = server((path, body) => path.startsWith('/rest/v1/documents') ? { json: docsRows } : { json: { links: (body as { document_ids: string[] }).document_ids.map((d) => ({ document_id: d, url: `https://files.example.test/${d}` })), expires_in: 300 } });
    const src = createExportSource({ ...o, fetchFn: s.fetchFn }, async () => jwt, createSignExport());
    await src.source.documents();
    expect(await src.source.fileLink(ids[0]!)).toBe(`https://files.example.test/${ids[0]}`);
    expect(await src.source.fileLink(ids[1]!)).toBe(`https://files.example.test/${ids[1]}`);
    const signs = s.calls.filter((c) => c.path.includes('sign-export'));
    expect(signs).toHaveLength(1);
    expect(JSON.parse(String(signs[0]!.init.body)).document_ids).toEqual(ids.slice(0, 10));
    expect(Object.keys(JSON.parse(String(signs[0]!.init.body)))).toEqual(['document_ids']);
    await src.source.fileLink(ids[10]!);
    expect(s.calls.filter((c) => c.path.includes('sign-export'))).toHaveLength(2);
  });
  it('STORY-087 an id the server leaves out is a missing file (null), without a second request for it', async () => {
    const s = server((path) => path.startsWith('/rest/v1/documents') ? { json: docsRows } : { json: { links: [{ document_id: ids[1], url: 'https://files.example.test/b' }], expires_in: 300 } });
    const src = createExportSource({ ...o, fetchFn: s.fetchFn }, async () => jwt, createSignExport());
    await src.source.documents();
    expect(await src.source.fileLink(ids[0]!)).toBeNull();
    expect(await src.source.fileLink(ids[1]!)).toBe('https://files.example.test/b');
    expect(s.calls.filter((c) => c.path.includes('sign-export'))).toHaveLength(1);
  });
  it('STORY-087 where sign-export is not there (404) or storage is off (503) the export fails closed with "unavailable", and sign-download is never asked', async () => {
    for (const status of [404, 503]) {
      const s = server((path) => path.startsWith('/rest/v1/documents') ? { json: docsRows } : { status });
      const src = createExportSource({ ...o, fetchFn: s.fetchFn }, async () => jwt, createSignExport());
      await src.source.documents();
      await expect(src.source.fileLink(ids[0]!)).rejects.toMatchObject({ code: 'unavailable' });
      expect(s.calls.some((c) => c.path.includes('sign-download'))).toBe(false);
    }
  });
  it('STORY-087 the own export asks sign-download, one id at a time', async () => {
    const s = server(() => ({ json: { url: 'https://files.example.test/own' } }));
    const src = createExportSource({ ...o, fetchFn: s.fetchFn }, async () => jwt);
    expect(await src.source.fileLink(ids[0]!)).toBe('https://files.example.test/own');
    expect(JSON.parse(String(s.calls[0]!.init.body))).toEqual({ document_id: ids[0] });
  });
});

describe('STORY-087 openFile is not cached (OD-007: the web keeps nothing)', () => {
  it('STORY-087 the download asks for no-store, no cookie and no referrer', async () => {
    const s = server(() => ({ json: [] }));
    const src = createExportSource({ ...o, fetchFn: s.fetchFn }, async () => jwt);
    await src.openFile('https://files.example.test/x');
    expect(s.calls[0]!.init).toMatchObject({ cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
  });
});

describe('STORY-087 an unavailable link service stops the whole export', () => {
  it('STORY-087 runExport ends with code "unavailable", aborts the archive and lists no file as merely missing', async () => {
    const { runExport } = await import('../src/export/index.ts');
    const { buildWorld, makePorts, A } = await import('./helpers/export-world.ts');
    const made = makePorts(buildWorld(), A.owner);
    made.ports.source.fileLink = async () => { const { ExportError } = await import('../src/export/index.ts'); throw new ExportError('unavailable'); };
    await expect(runExport('family', made.ports as never)).rejects.toMatchObject({ code: 'unavailable' });
    expect(made.trace.aborted).toBe(true);
    expect(made.trace.closed).toBe(false);
  });
});
