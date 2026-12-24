// STORY-006 AC3 and AC10, OD-013 (design decision 123): "Not optimised" is said only when something failed. Nothing to take out, or a valid result that is not smaller, stores no label.
import { describe, expect, it } from 'vitest';
import { prepareUpload, type UploadPorts } from '../src/extraction/upload-job.ts';

const PICKED = 10_000;
type Better = Awaited<ReturnType<UploadPorts['engines']['optimise']>>;
const bytes = (n: number) => new Uint8Array(n);
const small = (label: 'not_optimised' | null = null): Better => ({ ok: true, bytes: bytes(5000), pageCount: 2, removedPages: label ? 0 : 1, ...(label ? { label } : {}) });

async function upload(optimise: () => Promise<Better>, cleanedBytes = 9_950) {
  const created: Record<string, unknown>[] = [];
  const ports: UploadPorts = {
    limits: { maxUploadBytes: null },
    engines: {
      strip: async () => ({ ok: true, bytes: bytes(cleanedBytes), pageCount: 3 }),
      optimise, cleanImage: async () => ({ ok: false }), pageTexts: async () => ['text'],
    },
    hash: async (b) => `h${b.length}`,
    api: {
      createUpload: async (body) => { created.push(body); return { ok: true, documentId: 'd', url: 'u', headers: {}, duplicate: false }; },
      savePages: async () => true, put: async () => true, complete: async () => 'ready',
    },
    log: () => {},
  };
  const p = await prepareUpload({ profileId: 'p', file: { type: 'application/pdf', size: PICKED, read: async () => bytes(PICKED) }, docType: 'lab_report', docDate: null, labOrHospital: null, doctor: null, isHandwritten: false }, ports);
  if (!p.ok) throw new Error(p.code);
  const done = await p.commit();
  if (!done.ok) throw new Error(done.code);
  return { preview: p.preview, labels: created[0]!.labels, notOptimised: done.notOptimised };
}

describe('STORY-006 AC3 nothing went wrong: no label', () => {
  it.each<[string, Better]>([
    ['there is no page to take out', { ok: false, reason: 'nothing_to_remove' }],
    ['the result is valid and as large as the cleaned file', { ok: true, bytes: bytes(9_950), pageCount: 3, removedPages: 0 }],
    ['the result is valid and larger', { ok: true, bytes: bytes(12_000), pageCount: 3, removedPages: 0, label: null }],
  ])('STORY-006 AC3 no label when %s, and the screen says the size stays about the same', async (_n, better) => {
    const r = await upload(async () => better);
    expect(r).toMatchObject({ labels: [], notOptimised: false, preview: { kind: 'same_size', afterBytes: 9_950, keptPages: 3, removedPages: 0 } });
  });

  it.each([[8_999, 'made_smaller'], [9_000, 'same_size']])('STORY-006 AC5 cleaning alone leaves %i of 10000 bytes: %s (made smaller only when more than a tenth smaller)', async (cleaned, kind) => {
    const r = await upload(async () => ({ ok: false, reason: 'nothing_to_remove' }), cleaned);
    expect(r).toMatchObject({ labels: [], preview: { kind } });
  });

  it('STORY-006 a removal that worked says made smaller, with no label', async () => {
    expect(await upload(async () => small())).toMatchObject({ labels: [], preview: { kind: 'made_smaller', removedPages: 1 } });
  });
});

describe('STORY-006 AC10 something failed: the label stays', () => {
  it.each<[string, () => Promise<Better>]>([
    ['the answer gives no reason', async () => ({ ok: false })],
    ['it took too long', async () => ({ ok: false, reason: 'timeout' })],
    ['the pages could not be looked at', async () => ({ ok: false, reason: 'unreadable' })],
    ['the check of the result failed', async () => ({ ok: false, reason: 'verification_failed' })],
    ['the reason is not known', async () => ({ ok: false, reason: 'something_new' })],
    ['it throws', async () => { throw new Error('x'); }],
    ['the answer is not an answer', async () => null as never],
    ['the removal failed and the cleaned copy came back', async () => ({ ok: true, bytes: bytes(9_950), pageCount: 3, removedPages: 0, label: 'not_optimised' })],
    ['the removal failed and the copy that came back is smaller', async () => small('not_optimised')],
  ])('STORY-006 AC10 the label is stored when %s', async (_n, optimise) => {
    expect(await upload(optimise)).toMatchObject({ labels: ['not_optimised'], notOptimised: true, preview: { kind: 'not_optimised' } });
  });
});
