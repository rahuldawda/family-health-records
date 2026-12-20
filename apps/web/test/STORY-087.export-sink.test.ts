// STORY-087 (security design, S4-9): where the browser can write straight to disk, the archive is never held in memory; a dismissed save dialog makes nothing.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { canStreamToDisk, createBrowserSink } from '../src/export-sink.ts';

afterEach(() => vi.unstubAllGlobals());

describe('STORY-087 browser sink', () => {
  it('STORY-087 without showSaveFilePicker the Blob path is used (and the screen warns)', () => {
    expect(canStreamToDisk()).toBe(false);
  });
  it('STORY-087 with it, chunks go to the chosen file as they are made, and the file is closed', async () => {
    const st = { written: 0, closed: false, aborted: false };
    vi.stubGlobal('showSaveFilePicker', async () => ({ createWritable: async () => ({ write: async (c: Uint8Array) => { st.written += c.length; }, close: async () => { st.closed = true; }, abort: async () => { st.aborted = true; } }) }));
    expect(canStreamToDisk()).toBe(true);
    const sink = await createBrowserSink('a.zip');
    if (sink.k !== 'ready') throw new Error('cancelled');
    await sink.writer.add('README.txt', new TextEncoder().encode('hello'));
    expect(st.written).toBeGreaterThan(0);
    await sink.writer.close();
    expect(st.closed).toBe(true);
  });
  it('STORY-087 an export that fails before it writes aborts the stream and removes the empty file the dialog made', async () => {
    const st = { aborted: false, removed: false };
    vi.stubGlobal('showSaveFilePicker', async () => ({ remove: async () => { st.removed = true; }, createWritable: async () => ({ write: async () => {}, close: async () => {}, abort: async () => { st.aborted = true; } }) }));
    const sink = await createBrowserSink('a.zip');
    if (sink.k !== 'ready') throw new Error('cancelled');
    await sink.writer.abort();
    expect(st).toEqual({ aborted: true, removed: true });
  });
  it('STORY-087 a dismissed save dialog is "cancelled"', async () => {
    vi.stubGlobal('showSaveFilePicker', async () => { throw new DOMException('x', 'AbortError'); });
    expect(await createBrowserSink('a.zip')).toEqual({ k: 'cancelled' });
  });

  it('STORY-087 a save dialog refused for any reason but a dismissal falls back to the plain download, and says so', async () => {
    vi.stubGlobal('showSaveFilePicker', async () => { throw new DOMException('stale', 'SecurityError'); });
    const sink = await createBrowserSink('a.zip');
    expect(sink).toMatchObject({ k: 'ready', fellBack: true });
  });
});
