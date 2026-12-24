// STORY-108 (S5-A12): the upload job with values. The order of the writes, what a failure at each step leaves and says, a lost answer to the last step, the person changing their answers after one,
// the types that are never read, the one auto-accept switch, and that nothing about the report is logged. Synthetic data only.
import { withIdentity } from './helpers/identity.ts';
import { describe, expect, it, vi } from 'vitest';
import raw from '../src/extraction/thresholds.json' with { type: 'json' };
import { parseThresholds } from '../src/extraction/route.ts';
import { prepareUpload, type UploadInput, type UploadPorts } from '../src/extraction/upload-job.ts';
import { readLayouts, type ValueRow } from '../src/extraction/values.ts';
import { cells, pageOf } from './helpers/page.ts';

const PDF = new TextEncoder().encode('%PDF-1.7 synthetic');
const page = () => pageOf([cells('Total Cholesterol', '212', 'mg/dL', '< 200', 'H'), cells('Hemoglobin', '13.2', 'g/dL', '13.0 - 17.0')]);

function build(o: { docType?: string; docDate?: string | null; handwritten?: boolean; pages?: ReturnType<typeof page>[]; texts?: string[] } = {}) {
  const calls: string[] = []; const rows: ValueRow[][] = []; const logs: unknown[] = []; let made = 0;
  const pages = o.pages ?? [page()];
  const ports = {
    limits: { maxUploadBytes: null },
    engines: {
      strip: vi.fn(async (bytes: Uint8Array) => ({ ok: true as const, bytes, pageCount: pages.length })),
      optimise: vi.fn(async () => ({ ok: false as const })),
      cleanImage: vi.fn(async (bytes: Uint8Array) => ({ ok: true as const, bytes })),
      pageTexts: vi.fn(async () => o.texts ?? pages.map(() => 'synthetic page text')),
      layouts: vi.fn(async () => ({ pages: withIdentity(pages) })),
    },
    // the switch on, as these cases are about what would be accepted
    thresholds: parseThresholds({ ...raw, autoAcceptOn: true }),
    hash: vi.fn(async () => 'a'.repeat(64)),
    api: {
      createUpload: vi.fn(async () => { calls.push('createUpload'); made += 1; return { ok: true as const, documentId: `doc-${made}`, url: 'u', headers: {}, duplicate: false }; }),
      savePages: vi.fn(async () => { calls.push('savePages'); return true; }),
      saveValues: vi.fn(async (r: ValueRow[]): Promise<{ ok: true; pending: number } | { ok: false; retry: boolean; limit?: boolean }> => { calls.push('saveValues'); rows.push(r); return { ok: true, pending: 1 }; }),
      put: vi.fn(async () => { calls.push('put'); return true; }),
      complete: vi.fn(async (_id: string): Promise<'ready' | 'invalid' | 'failed'> => { calls.push('complete'); return 'ready'; }),
      abandonUpload: vi.fn(async (_id: string): Promise<boolean> => { calls.push('abandonUpload'); return true; }),
    },
    log: (...a: unknown[]) => { logs.push(a); },
  };
  const input: UploadInput = { profileId: 'person-1', docType: o.docType ?? 'lab_report', docDate: o.docDate === undefined ? '2026-06-14' : o.docDate, labOrHospital: null, doctor: null, isHandwritten: o.handwritten === true, file: { type: 'application/pdf', size: PDF.length, read: async () => PDF } };
  const prepare = async () => { const p = await prepareUpload(input, ports as unknown as UploadPorts); if (!p.ok) throw new Error('not prepared'); return p; };
  return { calls, rows, logs, ports, input, prepare, run: async () => (await prepare()).commit() };
}
const answers = (over: Partial<{ personId: string; docType: string; docDate: string | null }> = {}) => ({ personId: 'person-1', docType: 'lab_report', docDate: '2026-06-14' as string | null, lab: null, doctor: null, ...over });

describe('STORY-108 AC9 the values go in before the report is ready', () => {
  it('STORY-108 AC9 the order is createUpload, savePages, saveValues, put, complete, and the values go in one write', async () => {
    const b = build(); const r = await b.run();
    expect(b.calls).toEqual(['createUpload', 'savePages', 'saveValues', 'put', 'complete']);
    expect(b.rows[0]).toHaveLength(2);
    expect(b.rows[0]!.every((x) => x.document_id === 'doc-1' && x.profile_id === 'person-1' && x.page_no === 1 && x.origin === 'parser' && x.taken_on === '2026-06-14')).toBe(true);
    expect(r).toMatchObject({ ok: true, values: { state: 'saved', count: 2, toCheck: 1, unreadPages: 0, unreadRows: 0, dated: true } });
  });
  it('STORY-108 AC10 a passing failure of the values fails the save before the file is sent: nothing is finished', async () => {
    const b = build(); b.ports.api.saveValues.mockResolvedValueOnce({ ok: false, retry: true });
    expect(await b.run()).toEqual({ ok: false, code: 'save_failed' });
    expect(b.calls).not.toContain('put'); expect(b.calls).not.toContain('complete');
  });
  it('STORY-108 AC10 the hourly limit on the values is said as the limit', async () => {
    const b = build(); b.ports.api.saveValues.mockResolvedValueOnce({ ok: false, retry: true, limit: true });
    expect(await b.run()).toEqual({ ok: false, code: 'rate_limited' });
  });
  it('STORY-108 AC12 rows the server will never take: the report is saved without them and says so', async () => {
    const b = build(); b.ports.api.saveValues.mockResolvedValueOnce({ ok: false, retry: false });
    expect(await b.run()).toMatchObject({ ok: true, values: { state: 'not_saved', count: 0 } });
    expect(b.calls).toContain('complete');
  });
});

describe('STORY-108 AC14 a waiting value that cannot be drawn is told apart', () => {
  it('STORY-108 set when a row has no number the chart can take, and left unset when every row can be drawn or nothing waits', async () => {
    const plain = await build().run();
    expect(plain.ok && plain.values.undrawable).toBeUndefined();
    const below = [pageOf([cells('Total Cholesterol', '< 100', 'mg/dL', '< 200'), cells('Hemoglobin', '13.2', 'g/dL', '13.0 - 17.0')])];
    const b = build({ pages: below });
    expect(await b.run()).toMatchObject({ ok: true, values: { toCheck: 1, undrawable: true } });
    const all = build({ pages: below }); all.ports.api.saveValues.mockResolvedValueOnce({ ok: true, pending: 0 });
    const r = await all.run();
    expect(r.ok && r.values.undrawable).toBeUndefined();
  });
});

describe('STORY-108 AC11 a lost answer to the last step', () => {
  // `complete` is asked twice inside one commit (STORY-006), so a lost answer is two silences
  const silent = (b: ReturnType<typeof build>, times = 2) => { for (let i = 0; i < times; i++) b.ports.api.complete.mockImplementationOnce(async () => { b.calls.push('complete'); throw new TypeError('offline'); }); };

  it('STORY-108 AC11 no answer at all: nobody can say nothing was added, whatever the server did', async () => {
    const b = build(); silent(b);
    expect(await b.run()).toEqual({ ok: false, code: 'unconfirmed' });
    expect(b.ports.api.complete.mock.calls).toEqual([['doc-1'], ['doc-1']]);
    expect(b.ports.api.abandonUpload).not.toHaveBeenCalled();
  });
  it.each([['ready', 'ok'], ['failed', 'unconfirmed'], ['invalid', 'save_failed']] as const)('STORY-108 AC11 no answer, and the next Save is told %s: %s', async (answer, want) => {
    const b = build(); silent(b); const p = await b.prepare();
    await p.commit(answers());
    b.ports.api.complete.mockResolvedValueOnce(answer);
    const r = await p.commit(answers());
    expect(r.ok ? 'ok' : r.code).toBe(want);
    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1);
  });
  it('STORY-108 AC11 an answer of invalid is a plain failure', async () => {
    const c = build(); c.ports.api.complete.mockResolvedValueOnce('invalid');
    expect(await c.run()).toEqual({ ok: false, code: 'save_failed' });
    expect(c.ports.api.complete).toHaveBeenCalledTimes(1);
  });
  it('STORY-108 AC11 the next Save with the same answers finishes the first report: one report, values written once', async () => {
    const b = build(); silent(b); const p = await b.prepare();
    expect(await p.commit(answers())).toEqual({ ok: false, code: 'unconfirmed' });
    expect(await p.commit(answers())).toMatchObject({ ok: true, documentId: 'doc-1', values: { state: 'saved', count: 2 } });
    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1); expect(b.ports.api.saveValues).toHaveBeenCalledTimes(1);
  });
  it('STORY-108 AC11 offline on the next Save: still unconfirmed, never "nothing was added", and nothing new is made', async () => {
    const b = build(); silent(b, 4); const p = await b.prepare();
    await p.commit(answers());
    expect(await p.commit(answers())).toEqual({ ok: false, code: 'unconfirmed' });
    expect(await p.commit(answers({ docDate: null }))).toEqual({ ok: false, code: 'unconfirmed' });
    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1); expect(b.ports.api.abandonUpload).not.toHaveBeenCalled();
  });
  it('STORY-108 AC11 answers that differ while unsure change nothing: no second report, and the values stay with the person they were written for', async () => {
    const b = build(); silent(b); const p = await b.prepare();
    await p.commit(answers());
    expect(await p.commit(answers({ personId: 'person-2' }))).toMatchObject({ ok: true, documentId: 'doc-1' });
    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1); expect(b.ports.api.saveValues).toHaveBeenCalledTimes(1);
    expect(b.rows[0]!.every((x) => x.document_id === 'doc-1' && x.profile_id === 'person-1')).toBe(true);
    expect(b.ports.api.complete.mock.calls.every((c) => c[0] === 'doc-1')).toBe(true);
  });
  it('STORY-108 AC11 a refused report is left behind: the next Save makes a new one with the answers given then', async () => {
    const b = build(); silent(b); const p = await b.prepare();
    await p.commit(answers());
    b.ports.api.complete.mockResolvedValueOnce('invalid');
    expect(await p.commit(answers())).toEqual({ ok: false, code: 'save_failed' });
    expect(await p.commit(answers({ docDate: '2026-06-15' }))).toMatchObject({ ok: true, documentId: 'doc-2' });
    expect(b.rows[1]!.every((x) => x.document_id === 'doc-2' && x.taken_on === '2026-06-15')).toBe(true);
  });
});

describe('STORY-108 AC13 what is not read', () => {
  it.each(['bill', 'insurance_policy'])('STORY-108 AC13 the type %s is not a report: no value is written', async (docType) => {
    const b = build({ docType });
    expect(await b.run()).toMatchObject({ ok: true, values: { state: 'not_read', count: 0 } });
    expect(b.ports.api.saveValues).not.toHaveBeenCalled();
  });
  it('STORY-108 AC13 the type the person confirms decides, not the one the job started with', async () => {
    const b = build(); const p = await b.prepare();
    expect(await p.commit(answers({ docType: 'insurance_policy' }))).toMatchObject({ values: { state: 'not_read' } });
    expect(b.ports.api.saveValues).not.toHaveBeenCalled();
  });
  it('STORY-108 AC13 a handwritten page is never read', async () => {
    const b = build({ handwritten: true });
    expect(await b.run()).toMatchObject({ values: { state: 'not_read' } });
    expect(b.ports.engines.layouts).not.toHaveBeenCalled();
  });
});

describe('STORY-108 AC14 what the check screen and the saved screen are given', () => {
  it('STORY-108 AC14 the preview says values were read only when some were', async () => {
    expect((await build().prepare()).preview.hasValues).toBe(true);
    expect('hasValues' in (await build({ texts: [''] }).prepare()).preview).toBe(false);
  });
  it('STORY-108 AC14 a report without a date is saved with no date on its values and says so', async () => {
    const b = build({ docDate: null });
    expect(await b.run()).toMatchObject({ values: { state: 'saved', dated: false } });
    expect(b.rows[0]!.every((x) => x.taken_on === null)).toBe(true);
  });
  it('STORY-108 AC7 a layout that cannot be read is not "no results"', async () => {
    const b = build(); b.ports.engines.layouts.mockRejectedValueOnce(new Error('synthetic'));
    expect(await b.run()).toMatchObject({ ok: true, values: { state: 'unreadable' } });
    const c = build({ pages: [pageOf([], { header: false, title: 'Synthetic note' })] });
    expect(await c.run()).toMatchObject({ values: { state: 'none' } });
  });
});

describe('STORY-108 AC4 the one auto-accept switch in core', () => {
  it('STORY-108 AC4 shipped on (OD-036): a clear value is proposed as accepted and the server switch decides; a file that says off keeps every value waiting', async () => {
    const shipped = await readLayouts({ pages: withIdentity([page()]) });
    expect(shipped!.values.some((v) => v.verification_status === 'auto_accepted')).toBe(true);
    const on = await readLayouts({ pages: withIdentity([page()]) }, parseThresholds({ ...raw, autoAcceptOn: true }));
    expect(on!.values.some((v) => v.verification_status === 'auto_accepted')).toBe(true);
    const off = await readLayouts({ pages: withIdentity([page()]) }, parseThresholds({ ...raw, autoAcceptOn: false }));
    expect(off!.values.length).toBe(on!.values.length);
    expect(off!.values.every((v) => v.verification_status === 'pending')).toBe(true);
  });
});

describe('STORY-108 M-C only a lab report is ever accepted on its own', () => {
  it.each(['lab_report', 'discharge_summary', 'consultation_note', 'prescription', 'imaging_report', 'vaccination', 'other'])('STORY-108 %s', async (docType) => {
    const b = build({ docType }); await b.run();
    expect(b.rows[0]!.some((x) => x.verification_status === 'auto_accepted')).toBe(docType === 'lab_report');
    expect(b.rows[0]).toHaveLength(2);
  });
});

describe('STORY-108 rows that do not fit', () => {
  it('STORY-108 every row left out: the report is saved and its values could not be read, and nothing else is said', async () => {
    const long = pageOf([cells('Total Cholesterol', '1'.repeat(120), 'mg/dL', '< 200')]);
    const b = build({ pages: [long] });
    expect(await b.run()).toMatchObject({ ok: true, values: { state: 'unreadable', count: 0, unreadRows: 0, unreadPages: 0 } });
    expect(b.ports.api.saveValues).not.toHaveBeenCalled();
  });
  it('STORY-108 L-b control characters and long decimals never reach the server', async () => {
    const odd = pageOf([cells('Total\u0007 Cholesterol', '212.123456789', 'mg/dL', '< 200'), cells('Hemoglobin', '13.2', 'g/dL', '13.0 - 17.0')]);
    const b = build({ pages: [odd] }); await b.run();
    for (const r of b.rows[0]!) {
      expect(JSON.stringify(r)).not.toMatch(/\\u00(?:0[0-9a-f]|1[0-9a-f])/i);
      for (const n of [r.value_normalised, r.ref_low, r.ref_high]) if (n !== null) expect(Number(n.toFixed(6))).toBe(n);
    }
  });
});

describe('STORY-108 L-c an answer was lost and the person leaves', () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const lost = () => { const b = build(); for (let i = 0; i < 2; i++) b.ports.api.complete.mockImplementationOnce(async () => { b.calls.push('complete'); throw new TypeError('offline'); }); return b; };
  it('STORY-108 the unfinished upload is given up when the person leaves, and not before', async () => {
    const b = lost(); const p = await b.prepare(); await p.commit(answers());
    expect(b.ports.api.abandonUpload).not.toHaveBeenCalled();
    p.leave!(); await tick();
    expect(b.ports.api.abandonUpload.mock.calls).toEqual([['doc-1']]);
    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1);
  });
  it('STORY-108 it had finished after all: the next Save reports it, and leaving then gives nothing up', async () => {
    const b = lost(); const p = await b.prepare(); await p.commit(answers());
    expect(await p.commit(answers())).toMatchObject({ ok: true, documentId: 'doc-1' });
    p.leave!(); await tick();
    expect(b.ports.api.abandonUpload).not.toHaveBeenCalled();
    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1);
  });
  it('STORY-108 it cannot be given up: leaving is silent, nothing second is made, and nobody is told that nothing was added', async () => {
    const b = lost(); const p = await b.prepare(); b.ports.api.abandonUpload.mockRejectedValueOnce(new TypeError('offline'));
    expect(await p.commit(answers())).toEqual({ ok: false, code: 'unconfirmed' });
    expect(() => p.leave!()).not.toThrow(); await tick();
    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1);
  });
});

describe('STORY-108 AC15 quiet', () => {
  it('STORY-108 AC15 no log line and no outcome of a failed save holds a value, a name or the text of a page', async () => {
    const b = build(); b.ports.api.saveValues.mockRejectedValueOnce(new Error('Total Cholesterol 212 person-1'));
    const r = await b.run();
    expect(JSON.stringify([r, b.logs])).not.toMatch(/Cholesterol|212|13\.2|synthetic page text|person-1/);
  });
});
