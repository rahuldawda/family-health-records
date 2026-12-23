// STORY-009 with STORY-006: "Save anyway" and then `complete` fails. The report may be saved: "unconfirmed", and the next press asks about that same report; no second one is made.
import { describe, expect, it, vi } from 'vitest';
import { prepareUpload, type UploadPorts } from '../src/extraction/upload-job.ts';

describe('STORY-009 STORY-006 Save anyway, then complete fails', () => {
  it('STORY-009 STORY-006 it is "unconfirmed", and the next press completes the same report without a second one', async () => {
    const answers: ('ready' | 'failed')[] = ['failed', 'ready'];
    const complete = vi.fn(async (_id: string) => answers.shift()!);
    const createUpload = vi.fn(async () => ({ ok: true as const, documentId: 'doc-new', url: 'u', headers: {}, duplicate: true }));
    const found = { ok: true as const, matches: [{ documentId: 'doc-old', profileId: 'p', docDate: null, savedOn: '2026-12-01', inTrash: false, deletedAt: null }] };
    const ports: UploadPorts = {
      limits: { maxUploadBytes: null },
      engines: { strip: async (b) => ({ ok: true, bytes: b, pageCount: 1 }), optimise: async () => ({ ok: false }), cleanImage: async (b) => ({ ok: true, bytes: b }), pageTexts: async () => [] },
      hash: async () => 'a'.repeat(64),
      api: { createUpload, savePages: async () => true, put: async () => true, complete, findDuplicateDocuments: async () => found },
      log: () => {},
    };
    const p = await prepareUpload({ file: { type: 'image/jpeg', size: 3, read: async () => new Uint8Array([1, 2, 3]) }, profileId: 'p', docType: 'other', docDate: null, labOrHospital: null, doctor: null, isHandwritten: false }, ports);
    if (!p.ok) throw new Error(p.code);
    expect(p.duplicates).toEqual(found);
    const chosen = { personId: 'p', docType: 'lab_report', docDate: null, lab: null, doctor: null };
    expect(await p.commit(chosen)).toEqual({ ok: false, code: 'unconfirmed' });
    expect(await p.commit(chosen)).toMatchObject({ ok: true, documentId: 'doc-new' });
    expect(complete.mock.calls).toEqual([['doc-new'], ['doc-new']]);
    expect(createUpload).toHaveBeenCalledTimes(1);
  });
});
