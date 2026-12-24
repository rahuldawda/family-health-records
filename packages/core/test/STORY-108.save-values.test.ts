// STORY-108 acceptance, core (S5-A12, qa-lead). The other STORY-108 core files cover the job, the lines and scanned pages; this one holds what they do not:
// AC1 a unitless result (a ratio, urine pH) is converted as the dictionary says, which is what lets Trends show it; AC8 a row that does not fit is left out whole,
// the others are written, nothing is cut, and the person is told. Synthetic data only.
import { describe, expect, it, vi } from 'vitest';
import type { ExtractedValue } from '../src/extraction/extract.ts';
import { prepareUpload, type UploadPorts } from '../src/extraction/upload-job.ts';
import { valueLines } from '../src/extraction/value-lines.ts';
import type { ValueRow } from '../src/extraction/values.ts';
import { normaliseValue } from '../src/extraction/units.ts';

const found = vi.hoisted(() => ({ values: [] as unknown[] }));
// the reader is stood in for, so that a field of any length can be given to the job; `valueRows` stays the real one
vi.mock('../src/extraction/values.ts', async (actual) => ({ ...(await actual<typeof import('../src/extraction/values.ts')>()), readLayouts: async () => ({ values: found.values, sources: ['text_layer'], unreadPages: 0 }) }));

const value = (over: Partial<ExtractedValue> = {}): ExtractedValue => ({ page: 1, bbox: [0.1, 0.1, 0.5, 0.02], raw_text: 'synthetic row', marker_code: 'CHOL_TOTAL', value_original: '212', unit_original: 'mg/dL', value_normalised: 212, unit_normalised: 'mg/dL', ref_range_text: '< 200', ref_low: null, ref_high: 200, flag: 'H', confidence: 0.97, verification_status: 'auto_accepted', ...over } as ExtractedValue);

describe('STORY-108 AC1 a unitless result has a converted value', () => {
  it.each([['URINE_PH', '6.0', null], ['URINE_PH', '6.0', 'pH'], ['CHOL_HDL_RATIO', '4.5', null], ['CHOL_HDL_RATIO', '4.5', 'ratio'], ['AG_RATIO', '1.5', null]] as const)('STORY-108 AC1 STORY-017 %s %s with the unit %s', (markerCode, printed, unit) => {
    const n = normaliseValue({ markerCode, value: printed, unit });
    expect(n.value_normalised).toBe(Number(printed));
    expect(n.unit_normalised).toBeTruthy();
  });
});

describe('STORY-108 AC8 a value that does not fit', () => {
  const save = async (values: ExtractedValue[]) => {
    found.values = values;
    const written: ValueRow[] = [];
    const pdf = new TextEncoder().encode('%PDF-1.7 synthetic');
    const ports = {
      limits: { maxUploadBytes: null },
      engines: { strip: async (bytes: Uint8Array) => ({ ok: true, bytes, pageCount: 1 }), optimise: async () => ({ ok: false }), cleanImage: async () => ({ ok: false }), pageTexts: async () => ['synthetic page'], layouts: async () => ({ pages: [] }) },
      hash: async () => 'a'.repeat(64),
      api: {
        createUpload: async () => ({ ok: true, documentId: 'doc-1', url: 'u', headers: {}, duplicate: false }), savePages: async () => true,
        saveValues: async (rows: ValueRow[]) => { written.push(...rows); return { ok: true, pending: 0 }; }, put: async () => true, complete: async () => 'ready',
      },
      log: () => {},
    } as unknown as UploadPorts;
    const p = await prepareUpload({ profileId: 'person-1', docType: 'lab_report', docDate: '2026-06-14', labOrHospital: null, doctor: null, isHandwritten: false, file: { type: 'application/pdf', size: pdf.length, read: async () => pdf } }, ports);
    if (!p.ok) throw new Error('not prepared');
    const r = await p.commit();
    if (!r.ok) throw new Error(`not saved: ${r.code}`);
    return { written, outcome: r.values };
  };

  it.each([
    ['marker_code', 101], ['value_original', 101], ['unit_original', 51], ['unit_normalised', 51], ['ref_range_text', 201],
  ] as const)('STORY-108 AC8 %s of %i characters: that row is left out, the other is written as read, and the screen says so', async (field, length) => {
    const { written, outcome } = await save([value({ marker_code: 'HDL_C', value_original: '42' }), value({ [field]: '9'.repeat(length) })]);
    expect(written.map((x) => [x.marker_code, x.value_original, x.unit_original, x.ref_range_text])).toEqual([['HDL_C', '42', 'mg/dL', '< 200']]);
    expect(outcome).toMatchObject({ state: 'saved', count: 1, unreadRows: 1 });
    expect(valueLines({ kind: 'made_smaller', hasText: true, values: outcome }).map((l) => l.kind)).toEqual(['read', 'allInTrends', 'rowsUnread', 'ownCopy']);
  });
});
