// STORY-087 (security review E3, E4): a stopped archive stays stopped, and a session that ended is a failed export, never a list of missing reports.
import { describe, expect, it } from 'vitest';
import { createExportSource, createZipArchive, ExportError } from '../src/index.ts';
import { createSignExport } from '../src/export/sources.ts';

describe('STORY-087 a stopped archive', () => {
  it('STORY-087 stopped in the middle of a file, it takes no more bytes and cannot be closed', async () => {
    let written = 0;
    const zip = createZipArchive((c) => { written += c.length; });
    let go!: () => void;
    const wait = new Promise<void>((r) => { go = r; });
    const adding = zip.add('a', (async function* () { yield new Uint8Array([1]); await wait; yield new Uint8Array([2]); })());
    await new Promise((r) => setTimeout(r, 0));
    await zip.abort();
    const before = written;
    go();
    await expect(adding).rejects.toThrow();
    expect(written).toBe(before);
    await expect(zip.close()).rejects.toThrow();
  });
});

describe('STORY-087 the session ends during an export', () => {
  const o = (status: number) => ({ url: 'https://x.test', publishableKey: 'k', fetchFn: (async () => new Response('{}', { status })) as unknown as typeof fetch });
  it('STORY-087 no token left: the export fails', async () => {
    await expect(createExportSource(o(200), async () => null).source.fileLink('d')).rejects.toBeInstanceOf(ExportError);
  });
  it.each([['mine', undefined], ['family', createSignExport()]])('STORY-087 a refused session (401) fails the %s export', async (_n, sign) => {
    await expect(createExportSource(o(401), async () => 't', sign).source.fileLink('d')).rejects.toBeInstanceOf(ExportError);
  });
});

describe('STORY-087 Stop ends the requests of the export', () => {
  /** Never answers; ends only when its signal says so, as `fetch` does. */
  const hangs = ((_u: unknown, init?: RequestInit) => new Promise((_r, reject) => {
    const end = () => { reject(new DOMException('stopped', 'AbortError')); };
    if (init?.signal?.aborted) end(); else init?.signal?.addEventListener('abort', end);
  })) as unknown as typeof fetch;
  const o = { url: 'https://x.test', publishableKey: 'k', fetchFn: hangs };
  it.each([
    ['a download, which has no time limit', (s: ReturnType<typeof createExportSource>) => s.openFile('https://files.test/a')],
    ['a read', (s: ReturnType<typeof createExportSource>) => s.source.documents()],
    ['the link of one file', (s: ReturnType<typeof createExportSource>) => s.source.fileLink('d')],
  ])('STORY-087 %s', async (_n, ask) => {
    const stop = new AbortController();
    const asked = Promise.resolve(ask(createExportSource(o, async () => 't', undefined, stop.signal))).then(() => 'answered', () => 'ended');
    await new Promise((r) => setTimeout(r, 0));
    stop.abort();
    expect(await asked).toBe('ended');
  });
});
