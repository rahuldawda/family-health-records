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
