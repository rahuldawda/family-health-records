// STORY-087 AC3 (Android): the file is really written into the picked folder. The fake below behaves like expo-file-system 58 on a folder picked with the system picker
// (FileSystemFile.openHandle): a handle opened without a mode is READ-ONLY, so writing to it throws. And "Nothing was saved" must stay true when saving fails.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSafSink, type SafApi } from '../src/export-sink.ts';

type Break = 'createFile' | 'open' | 'write' | 'delete';
function expoLike(broken?: Break) {
  const st = { files: new Map<string, number>() };
  const api: SafApi = {
    pickDirectory: async () => ({
      createFile: (name) => {
        if (broken === 'createFile') throw new Error('UnableToCreate content://picked/secret-folder');
        st.files.set(name, 0);
        return {
          open: (mode?: string) => {
            if (broken === 'open') throw new Error('Could not open file descriptor for uri: content://picked/secret-folder');
            return {
              writeBytes: async (b: Uint8Array) => {
                if (mode !== 'w' && mode !== 'wt') throw new Error('Cannot write. File opened in read-only mode.');
                if (broken === 'write') throw new Error('ENOSPC content://picked/secret-folder');
                st.files.set(name, st.files.get(name)! + b.length);
              },
              close: () => {},
            };
          },
          delete: () => {
            if (broken === 'delete') throw new Error('UnableToDelete content://picked/secret-folder');
            st.files.delete(name);
          },
        };
      },
    }),
  };
  return { api, st };
}
const lines = () => vi.spyOn(console, 'info').mockImplementation(() => undefined);
const printed = (s: ReturnType<typeof lines>) => s.mock.calls.map((c) => String(c[0]));
const hi = new TextEncoder().encode('hi');
afterEach(() => vi.restoreAllMocks());

describe('STORY-087 AC3 writing into the folder picked on Android', () => {
  it('STORY-087 AC3 the file handle is opened for writing and the file has bytes in it', async () => {
    const { api, st } = expoLike();
    const r = await createSafSink(api, 'a.zip');
    if (r.k !== 'ready') throw new Error('not ready');
    await r.writer.add('README.txt', hi);
    await r.writer.close();
    expect(st.files.get('a.zip')).toBeGreaterThan(40);
  });
  it('STORY-087 AC3 a file that cannot be opened is removed again, and only a code is logged', async () => {
    const info = lines();
    const { api, st } = expoLike('open');
    await expect(createSafSink(api, 'a.zip')).rejects.toThrow();
    expect([...st.files.keys()]).toEqual([]);
    expect(printed(info)).toEqual(['{"event":"export.failed","errorCode":"save_failed"}']);
  });
  it('STORY-087 AC3 a file that cannot be created logs a code', async () => {
    const info = lines();
    await expect(createSafSink(expoLike('createFile').api, 'a.zip')).rejects.toThrow();
    expect(printed(info)).toEqual(['{"event":"export.failed","errorCode":"save_failed"}']);
  });
  it('STORY-087 AC3 a failed write logs that saving failed (no path or message), and abort leaves no file', async () => {
    const info = lines();
    const { api, st } = expoLike('write');
    const r = await createSafSink(api, 'a.zip');
    if (r.k !== 'ready') throw new Error('not ready');
    await expect(r.writer.add('README.txt', hi)).rejects.toThrow();
    await r.writer.abort();
    expect([...st.files.keys()]).toEqual([]);
    expect(printed(info)).toEqual(['{"event":"export.failed","errorCode":"save_failed"}']);
  });
  it('STORY-087 AC3 a half file that cannot be removed is logged once', async () => {
    const info = lines();
    const r = await createSafSink(expoLike('delete').api, 'a.zip');
    if (r.k !== 'ready') throw new Error('not ready');
    await r.writer.abort();
    await r.writer.abort();
    expect(printed(info)).toEqual(['{"event":"export.failed","errorCode":"cleanup_failed"}']);
  });
  it('STORY-087 AC3 stopping the export on purpose logs no failure', async () => {
    const info = lines();
    const { api, st } = expoLike();
    const r = await createSafSink(api, 'a.zip');
    if (r.k !== 'ready') throw new Error('not ready');
    await r.writer.abort();
    await expect(r.writer.add('README.txt', hi)).rejects.toThrow();
    expect([...st.files.keys()]).toEqual([]);
    expect(printed(info)).toEqual([]);
  });
});
