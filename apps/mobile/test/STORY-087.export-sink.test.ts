// STORY-087 CN-6 / SC-6 (Android): the archive goes into the folder the person picked, as it is built; a cancelled picker creates nothing; an aborted export removes the half file.
import { describe, expect, it } from 'vitest';
import { createSafSink, type SafApi } from '../src/export-sink.ts';

function fake(opts: { cancel?: boolean } = {}) {
  const st = { created: [] as string[], written: 0, closed: 0, deleted: 0, mime: '' as string | null };
  const api: SafApi = {
    pickDirectory: async () => {
      if (opts.cancel) throw new Error('cancelled');
      return { createFile: (name, mime) => { st.created.push(name); st.mime = mime; return { open: () => ({ writeBytes: async (b: Uint8Array) => { st.written += b.length; }, close: () => { st.closed += 1; } }), delete: () => { st.deleted += 1; } }; } };
    },
  };
  return { api, st };
}

describe('STORY-087 CN-6 save to a picked folder', () => {
  it('STORY-087 CN-6 a cancelled picker is "cancelled" and creates no file', async () => {
    const { api, st } = fake({ cancel: true });
    expect(await createSafSink(api, 'x.zip')).toEqual({ k: 'cancelled' });
    expect(st.created).toEqual([]);
  });
  it('STORY-087 CN-6 the zip is written to a new application/zip file and the handle is closed once', async () => {
    const { api, st } = fake();
    const r = await createSafSink(api, 'a.zip');
    if (r.k !== 'ready') throw new Error('not ready');
    await r.writer.add('README.txt', new TextEncoder().encode('hi'));
    await r.writer.close();
    expect(st.created).toEqual(['a.zip']);
    expect(st.mime).toBe('application/zip');
    expect(st.written).toBeGreaterThan(40);
    expect(st.closed).toBe(1);
    expect(st.deleted).toBe(0);
  });
  it('STORY-087 CN-6 abort closes the handle and removes the partial file', async () => {
    const { api, st } = fake();
    const r = await createSafSink(api, 'a.zip');
    if (r.k !== 'ready') throw new Error('not ready');
    await r.writer.abort();
    expect(st.closed).toBe(1);
    expect(st.deleted).toBe(1);
  });
});
