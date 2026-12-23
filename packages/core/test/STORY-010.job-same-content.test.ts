// STORY-010 AC1, AC5 and the Error edge: the add-a-report job compares the values it read with the chosen person's saved reports, on the device. A developer test on the ports. Synthetic values only.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/extraction/values.ts', async (load) => ({
  ...(await load<typeof import('../src/extraction/values.ts')>()),
  readLayouts: async () => ({ values: [{ page: 1, bbox: [0, 0, 1, 1], raw_text: 'LDL 162', marker_code: 'LDL_C', value_original: '162', unit_original: 'mg/dL', value_normalised: 162, unit_normalised: 'mg/dL', ref_range_text: '', ref_low: null, ref_high: 100, flag: 'H', confidence: 1, verification_status: 'pending' }], sources: ['text_layer'], unreadPages: 0 }),
}));
const { prepareUpload } = await import('../src/extraction/upload-job.ts');

const bytes = new TextEncoder().encode('%PDF-1.7 synthetic ' + 'x'.repeat(100));
const saved = (over = {}) => ({ date: '2026-06-14', lab: 'city lab', values: [{ markerCode: 'LDL_C', normalised: 162 }], ...over });
type Read = () => Promise<{ ok: true; reports: ReturnType<typeof saved>[] } | { ok: false }>;
async function prepared(read?: Read) {
  const find = vi.fn(read ?? (async () => ({ ok: true as const, reports: [saved()] })));
  const ports = {
    limits: { maxUploadBytes: 1_000_000 },
    engines: { strip: async () => ({ ok: true, bytes, pageCount: 1 }), optimise: async () => ({ ok: false }), cleanImage: async () => ({ ok: false }), pageTexts: async () => ['text'], layouts: async () => ({}) },
    hash: async () => 'a'.repeat(64),
    api: { findSameContentReports: find },
    log: () => {},
  };
  const p = await prepareUpload({ profileId: 'me', docType: 'other', docDate: null, labOrHospital: null, doctor: null, isHandwritten: false, file: { type: 'application/pdf', size: bytes.length, read: async () => bytes } }, ports as never);
  if (!p.ok) throw new Error(p.code);
  return { p, find };
}
const ask = { personId: 'parent', docType: 'lab_report', docDate: '2026-06-14', lab: 'City  Lab' };

describe('STORY-010 the job checks for the same content', () => {
  it('STORY-010 AC1 reads the chosen person\'s reports and gives the match as stored', async () => {
    const { p, find } = await prepared();
    expect(await p.sameContent(ask)).toEqual({ ok: true, match: { lab: 'city lab', date: '2026-06-14' } });
    expect(find.mock.calls).toEqual([['parent']]);
  });
  it('STORY-010 AC2 another value is no match', async () => {
    const { p } = await prepared(async () => ({ ok: true, reports: [saved({ values: [{ markerCode: 'LDL_C', normalised: 150 }] })] }));
    expect(await p.sameContent(ask)).toEqual({ ok: true, match: null });
  });
  it.each([{ docDate: null }, { lab: null }, { lab: '  ' }, { docType: 'bill' }])('STORY-010 AC5 %o: nothing is read and nothing flagged', async (over) => {
    const { p, find } = await prepared();
    expect(await p.sameContent({ ...ask, ...over })).toEqual({ ok: true, match: null });
    expect(find).not.toHaveBeenCalled();
  });
  it.each<[string, Read]>([['answers with a failure', async () => ({ ok: false })], ['throws', async () => { throw new Error('secret'); }]])('STORY-010 a read that %s is "could not check", never "no match"', async (_, read) => {
    const { p } = await prepared(read);
    expect(await p.sameContent(ask)).toEqual({ ok: false });
  });
});
