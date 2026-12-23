// STORY-108 on top of STORY-006 ("the save got no answer"): the values are written once, to the report they were read from, and leaving the screen leaves no unfinished upload that can show up later.
import { describe, expect, it, vi } from 'vitest';
import { prepareUpload, type ConfirmedValues, type UploadPorts } from '../src/extraction/upload-job.ts';
import { cells, pageOf } from './helpers/page.ts';

type Answer = 'ready' | 'invalid' | 'failed' | 'silent';
async function build(answers: Answer[], over: Partial<UploadPorts['api']> = {}) {
  let made = 0;
  const api = Object.assign({
    createUpload: vi.fn(async () => ({ ok: true as const, documentId: `doc-${++made}`, url: 'u', headers: {}, duplicate: false })),
    savePages: vi.fn(async () => true),
    saveValues: vi.fn(async (_rows: unknown[]) => ({ ok: true as const, pending: 1 })),
    put: vi.fn(async () => true),
    complete: vi.fn(async (_id: string) => { const a = answers.shift() ?? 'ready'; if (a === 'silent') throw new TypeError('timed out'); return a; }),
    abandonUpload: vi.fn(async (_id: string) => true),
  }, over);
  const ports = {
    limits: { maxUploadBytes: null },
    engines: {
      strip: async (b: Uint8Array) => ({ ok: true, bytes: b, pageCount: 1 }), optimise: async () => ({ ok: false }), cleanImage: async (b: Uint8Array) => ({ ok: true, bytes: b }), pageTexts: async () => ['Total Cholesterol 182 mg/dL 125 - 200'],
      layouts: async () => ({ pages: [{ ...pageOf([cells('Total Cholesterol', '182', 'mg/dL', '125 - 200')]), images: [], invisibleText: false }] }),
    },
    hash: async () => 'a'.repeat(64), api, log: () => {},
  } as unknown as UploadPorts;
  const input = { file: { type: 'application/pdf', size: 3, read: async () => new Uint8Array([1, 2, 3]) }, profileId: 'person-1', docType: 'lab_report', docDate: '2026-06-14', labOrHospital: null, doctor: null, isHandwritten: false };
  const p = await prepareUpload(input as never, ports);
  if (!p.ok) throw new Error(p.code);
  return { p, api };
}
const other: ConfirmedValues = { personId: 'person-2', docType: 'lab_report', docDate: null, lab: null, doctor: null };
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('STORY-108 the values and a save with no answer', () => {
  it('STORY-108 the next Save writes no values again, changes no person and reports what was written the first time', async () => {
    const { p, api } = await build(['silent', 'silent', 'ready']);
    expect(await p.commit()).toEqual({ ok: false, code: 'unconfirmed' });
    expect(await p.commit(other)).toMatchObject({ ok: true, documentId: 'doc-1', values: { state: 'saved', count: 1, toCheck: 1 } });
    expect(api.saveValues).toHaveBeenCalledTimes(1); expect(api.createUpload).toHaveBeenCalledTimes(1);
    expect(api.saveValues.mock.calls[0]![0]).toEqual([expect.objectContaining({ document_id: 'doc-1', profile_id: 'person-1' })]);
  });
  it('STORY-108 leaving while the answer is unknown gives the upload up', async () => {
    const { p, api } = await build(['silent', 'silent']);
    await p.commit(); p.leave?.(); await tick();
    expect(api.abandonUpload.mock.calls).toEqual([['doc-1']]);
  });
  it('STORY-108 leaving while the save still runs gives it up when the save ends with no answer, not before', async () => {
    let answer!: () => void;
    const held = new Promise<void>((r) => { answer = r; });
    const { p, api } = await build([], { complete: vi.fn(async () => { await held; throw new TypeError('timed out'); }) });
    const running = p.commit(); await tick(); p.leave?.(); await tick();
    expect(api.abandonUpload).not.toHaveBeenCalled();
    answer(); expect(await running).toEqual({ ok: false, code: 'unconfirmed' });
    expect(api.abandonUpload.mock.calls).toEqual([['doc-1']]);
  });
  it.each([['saved at once', ['ready']], ['saved on the second Save', ['silent', 'silent', 'ready']], ['refused', ['invalid']]] as const)('STORY-108 control: leaving after a report %s gives nothing up', async (_n, answers) => {
    const { p, api } = await build([...answers]);
    await p.commit(); if (answers.length > 1) await p.commit(); p.leave?.(); await tick();
    expect(api.abandonUpload).not.toHaveBeenCalled();
  });
  it('STORY-108 giving up that fails is silent', async () => {
    const { p } = await build(['silent', 'silent'], { abandonUpload: vi.fn(async () => { throw new TypeError('offline'); }) });
    await p.commit();
    expect(() => p.leave?.()).not.toThrow(); await tick();
  });
});
