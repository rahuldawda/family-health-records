// STORY-006: `complete` that gets no answer may have been saved. The app asks again with the same id, and never says "nothing was added" while it does not know.
import { describe, expect, it, vi } from 'vitest';
import { prepareUpload, type UploadPorts } from '../src/extraction/upload-job.ts';

type Answer = 'ready' | 'invalid' | 'failed' | 'silent';
function build(answers: Answer[]) {
  const complete = vi.fn(async (_id: string) => { const a = answers.shift() ?? 'ready'; if (a === 'silent') throw new TypeError('timed out'); return a; });
  let made = 0;
  const createUpload = vi.fn(async () => ({ ok: true as const, documentId: `doc-${++made}`, url: 'u', headers: {}, duplicate: false }));
  const ports: UploadPorts = {
    limits: { maxUploadBytes: null },
    engines: { strip: async (b) => ({ ok: true, bytes: b, pageCount: 1 }), optimise: async () => ({ ok: false }), cleanImage: async (b) => ({ ok: true, bytes: b }), pageTexts: async () => [] },
    hash: async () => 'a'.repeat(64),
    api: { createUpload, savePages: async () => true, put: async () => true, complete },
    log: () => {},
  };
  const input = { file: { type: 'image/jpeg', size: 3, read: async () => new Uint8Array([1, 2, 3]) }, profileId: 'p', docType: 'other', docDate: null, labOrHospital: null, doctor: null, isHandwritten: false };
  return { ports, input: input as never, createUpload, complete };
}
async function commit(answers: Answer[]) {
  const b = build(answers);
  const p = await prepareUpload(b.input, b.ports);
  if (!p.ok) throw new Error(p.code);
  return { ...b, run: () => p.commit() };
}

describe('STORY-006 complete with no answer', () => {
  it('STORY-006 is asked again with the same id, and "ready" is a saved report', async () => {
    const b = await commit(['silent', 'ready']);
    expect(await b.run()).toMatchObject({ ok: true, documentId: 'doc-1' });
    expect(b.complete.mock.calls).toEqual([['doc-1'], ['doc-1']]);
  });
  it('STORY-006 an "invalid" answer the second time is a definite "not saved"', async () => {
    expect(await (await commit(['silent', 'invalid'])).run()).toEqual({ ok: false, code: 'save_failed' });
  });
  it.each([['no answer', 'silent'], ['a failure', 'failed']] as const)('STORY-006 %s the second time is "unconfirmed", never "nothing was added"', async (_n, second) => {
    expect(await (await commit(['silent', second])).run()).toEqual({ ok: false, code: 'unconfirmed' });
  });
  it('STORY-006 the next Save completes the same report and makes no second one', async () => {
    const b = await commit(['silent', 'silent', 'ready']);
    await b.run();
    expect(await b.run()).toMatchObject({ ok: true, documentId: 'doc-1' });
    expect(b.createUpload).toHaveBeenCalledTimes(1);
  });
  it('STORY-006 when the next Save is told "failed" (a server error) it is still "unconfirmed", never "nothing was added", and the Save after it completes the same report', async () => {
    const b = await commit(['silent', 'silent', 'failed', 'ready']);
    await b.run();
    expect(await b.run()).toEqual({ ok: false, code: 'unconfirmed' });
    expect(await b.run()).toMatchObject({ ok: true, documentId: 'doc-1' });
    expect(b.createUpload).toHaveBeenCalledTimes(1);
  });
  it('STORY-006 an "invalid" report is left behind: the next Save starts a new one', async () => {
    const b = await commit(['silent', 'silent', 'invalid', 'ready']);
    await b.run();
    await b.run();
    expect(await b.run()).toMatchObject({ ok: true, documentId: 'doc-2' });
  });
});
