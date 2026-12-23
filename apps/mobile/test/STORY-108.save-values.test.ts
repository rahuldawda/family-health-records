// STORY-108 (S5-A12) acceptance, qa-lead: "add a report" on Android must STORE the values it reads. The whole upload job runs with the phone's real ports, the real core and the real family API; only the network and the
// native engines are stand-ins, so what is asserted is what goes on the wire (POST /rest/v1/lab_values and /rest/v1/document_pages). No port or function name of the value step is assumed. Plan: docs/testing/s5/S5-A12.md.
// Synthetic only: the fixtures of fixtures/reports, their PDFium character dumps, and tiny PDFs built here.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFamilyApi, prepareUpload } from '@fhr/core';
import { groupPdfiumChars } from '../modules/fhr-pdf/index.ts';
import { phoneUpload, type PhoneDeps } from '../src/upload/ports.ts';
import { shippedThresholds } from '../../../packages/core/src/extraction/route.ts';

const REPORTS = join(import.meta.dirname, '../../../fixtures/reports');
const FLOOR = (JSON.parse(readFileSync(join(import.meta.dirname, '../../../packages/core/src/extraction/thresholds.json'), 'utf8')) as { autoAccept: { digital: number } }).autoAccept.digital;
type Dump = Record<string, { page: number; width: number; height: number; chars: [string, number, number, number, number][] }[]>;
const dump = JSON.parse(gunzipSync(readFileSync(join(import.meta.dirname, 'data/pdfium-chars-reports.json.gz'))).toString('utf8')) as Dump;
const fixtureId = (n: string) => Object.keys(dump).find((k) => k.startsWith(n))!;
const pagesOf = (id: string) => dump[id]!.map((p) => { const height = Math.round(p.height); return { page: p.page, width: Math.round(p.width), height, items: groupPdfiumChars(p.chars.map(([c, left, right, bottom, top]) => ({ c, left, right, bottom, top })), height) }; });
interface Exp { marker_code: string; value_text: string; unit: string; ref_range_text: string; ref_low: number | null; ref_high: number | null; flag: 'H' | 'L' | null; page: number }
const expectedOf = (id: string) => (JSON.parse(readFileSync(join(REPORTS, id, 'expected.json'), 'utf8')) as { values: Exp[] }).values;
// Clinical hold list (docs/clinical/range-scale-mismatch.md, 39d9fda8; accepted by the team lead, 23 Dec 2026): for these markers size cannot tell which unit a range printed without one is in, so it gives
// no limits (no High or Low from it: a wrong one is worse than none). The printed text and the printed flag are kept. Written out here, not read from the product.
const SIZE_CANNOT_DECIDE = new Set(['BILI_TOTAL', 'BILI_INDIRECT', 'BUN', 'FT4', 'T4_TOTAL', 'FT3', 'VITB12', 'VITD_25OH', 'VITD2_25OH', 'VITD3_25OH', 'URINE_GLUCOSE']);
const limitsOf = (e: Exp): Exp => (SIZE_CANNOT_DECIDE.has(e.marker_code) || (e.marker_code === 'T3_TOTAL' && /^(ng\/mL|nmol\/L)$/.test(e.unit)) ? { ...e, ref_low: null, ref_high: null } : e);
const pdfOf = (id: string) => new Uint8Array(readFileSync(join(REPORTS, id, 'report.pdf')));

/** A minimal PDF of blank pages that paint a page picture in `strips` horizontal pieces (0: no picture). The text the phone "reads" is given by the fake engine, as an OCR layer would be. */
function scanPdf(sizes: { width: number; height: number }[], o: { strips: number; producer: string }): Uint8Array {
  const objs: string[] = [];
  const add = (body: string): number => objs.push(body);
  add('<< /Type /Catalog /Pages 2 0 R >>'); add('PAGES');
  const image = add('<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 1 >>\nstream\n\x7f\nendstream');
  const kids = sizes.map((s) => {
    const h = o.strips > 0 ? s.height / o.strips : 0;
    const content = Array.from({ length: o.strips }, (_, i) => `q ${s.width} 0 0 ${h} 0 ${i * h} cm /Im Do Q`).join('\n');
    const c = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${s.width} ${s.height}] /Resources << /XObject << /Im ${image} 0 R >> >> /Contents ${c} 0 R >>`);
  });
  objs[1] = `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] >>`;
  const info = add(`<< /Producer (${o.producer}) >>`);
  let out = '%PDF-1.7\n'; const at: number[] = [];
  objs.forEach((b, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${b}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(Buffer.from(out, 'latin1'));
}

type Row = Record<string, unknown> & { document_id: string; profile_id: string; page_no: number; verification_status: string; confidence: number | null; marker_code: string | null; value_original: string };
/** The server, as far as this job sees it. */
function server(o: { valuesStatus?: number[]; loseComplete?: number } = {}) {
  const log: { what: string; body: unknown }[] = []; const docs = new Map<string, 'uploading' | 'ready'>();
  const valuesStatus = [...(o.valuesStatus ?? [])]; let lose = o.loseComplete ?? 0;
  const json = (status: number, body: unknown) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input)); const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
    if (u.pathname.endsWith('/create-upload')) { const id = `doc-${docs.size + 1}`; docs.set(id, 'uploading'); log.push({ what: 'create', body }); return json(200, { document_id: id, url: 'http://storage.invalid/put', headers: {} }); }
    if (u.pathname.endsWith('/rpc/find_duplicate_documents')) return json(200, []);
    if (u.pathname.endsWith('/document_pages')) { log.push({ what: 'pages', body }); return json(201, null); }
    if (u.pathname.endsWith('/lab_values')) {
      log.push({ what: 'values', body });
      const status = valuesStatus.shift() ?? 201;
      if (status >= 300) return json(status, { code: status === 403 ? '42501' : 'XX000' });
      const rows = (Array.isArray(body) ? body : [body]) as Row[];
      return new Headers(init?.headers).get('prefer')?.includes('representation') ? json(201, rows.map((r) => ({ verification_status: r.verification_status }))) : json(201, null);
    }
    if (u.pathname.endsWith('/complete-upload')) { const id = (body as { document_id: string }).document_id; docs.set(id, 'ready'); log.push({ what: 'complete', body }); if (lose > 0) { lose--; throw new TypeError('network'); } return json(200, { status: 'ready' }); }
    if (u.pathname.endsWith('/documents')) { const id = (u.searchParams.get('id') ?? '').replace('eq.', ''); const s = docs.get(id); return json(200, s ? [{ status: s }] : []); }
    throw new Error(`unexpected request ${u.pathname}`);
  }) as typeof fetch;
  return {
    api: createFamilyApi({ url: 'http://backend.invalid', publishableKey: 'k', fetchFn }), log,
    of: (what: string) => log.filter((l) => l.what === what).map((l) => l.body),
    rows: () => log.filter((l) => l.what === 'values').flatMap((l) => (Array.isArray(l.body) ? l.body : [l.body]) as Row[]),
    pageSources: () => log.filter((l) => l.what === 'pages').flatMap((l) => (l.body as { page_no: number; text_source: string }[]).map((p) => p.text_source)),
  };
}

const CONFIRMED = { personId: 'person-mum', docType: 'lab_report', docDate: '2025-11-03', lab: null, doctor: null };
async function add(s: ReturnType<typeof server>, fx: string, o: { pdf?: Uint8Array; confirmed?: Partial<typeof CONFIRMED>; handwritten?: boolean; noText?: boolean } = {}) {
  const bytes = o.pdf ?? pdfOf(fx); const pages = pagesOf(fx);
  const deps: PhoneDeps = {
    api: s.api, token: async () => 'token',
    engines: { prepare: async () => ({ ok: true, bytes, pageCount: pages.length }), positioned: async () => { if (o.noText) throw new Error('synthetic engine failure'); return pages; } },
    writeTemp: async () => ({ path: '/tmp/engine', remove: async () => undefined }),
    digest: async () => 'a'.repeat(64), put: async () => { s.log.push({ what: 'put', body: null }); return true; },
  };
  const prepared = await prepareUpload({ profileId: 'person-own', docType: 'other', docDate: null, labOrHospital: null, doctor: null, isHandwritten: o.handwritten === true, file: { type: 'application/pdf', size: bytes.length, read: async () => bytes } }, { ...phoneUpload(deps).ports, thresholds: { ...shippedThresholds, autoAcceptOn: true } });
  if (!prepared.ok) throw new Error(`prepare refused: ${prepared.code}`);
  return { commit: () => prepared.commit({ ...CONFIRMED, ...o.confirmed }) };
}
const ws = (x: unknown) => String(x ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();
const keyOfRow = (r: Row) => [r.page_no, r.marker_code, ws(r.value_original), ws(r.unit_original), ws(r.ref_range_text), r.ref_low ?? null, r.ref_high ?? null, r.flag ?? null].join('|');
const keyOfExp = (e: Exp) => [e.page, e.marker_code, ws(e.value_text), ws(e.unit), ws(e.ref_range_text), e.ref_low, e.ref_high, e.flag].join('|');

afterEach(() => { vi.restoreAllMocks(); });

describe('STORY-108 Android: a digital PDF upload stores the values it reads', () => {
  it.each(['fx01', 'fx13', 'fx22'])('STORY-108 AC-1 AC-2 %s: every value of the report is stored with its value, unit, range, flag and page, for the confirmed person and date', async (n) => {
    const s = server(); const fx = fixtureId(n);
    expect((await (await add(s, fx)).commit()).ok).toBe(true);
    const rows = s.rows(); const have = rows.map(keyOfRow);
    for (const e of expectedOf(fx)) expect(have, `${n} ${e.marker_code} on page ${e.page}`).toContain(keyOfExp(limitsOf(e)));
    if (n === 'fx13') {
      // High and Low stay covered: markers whose scale the size does decide keep their limits, and the two that it does not keep their text and flag only
      const of = (marker: string) => { const r = rows.find((x) => x.marker_code === marker)!; return [r.ref_low ?? null, r.ref_high ?? null, r.flag ?? null, ws(r.ref_range_text)]; };
      expect(of('HGB')).toEqual([13, 17, 'L', expect.stringMatching(/13.*17/)]);
      expect(of('WBC')).toEqual([4, 10, 'H', expect.stringMatching(/4.*10/)]);
      expect(of('PLT')).toEqual([150, 410, 'H', expect.stringMatching(/150.*410/)]);
      expect(of('CREAT')).toEqual([0.7, 1.3, 'L', expect.stringMatching(/0\.7.*1\.3/)]);
      expect(of('VITD_25OH')).toEqual([null, null, 'L', '30 - 100']);
      expect(of('VITB12')).toEqual([null, null, 'H', '211 - 911']);
    }
    for (const r of rows) {
      expect(r).toMatchObject({ document_id: 'doc-1', profile_id: CONFIRMED.personId, taken_on: CONFIRMED.docDate, origin: 'parser' });
      expect(['pending', 'auto_accepted']).toContain(r.verification_status);
      expect(r.confidence).toBeGreaterThanOrEqual(0); expect(r.confidence).toBeLessThanOrEqual(1);
      expect(r.bbox).toHaveLength(4); for (const b of r.bbox as number[]) { expect(b).toBeGreaterThanOrEqual(0); expect(b).toBeLessThanOrEqual(1); }
      expect(String(r.raw_text).length).toBeGreaterThan(0);
    }
  });

  it('STORY-108 AC-9 the pages are written before the values, and the values before the file is sent and the report completed, in one write', async () => {
    const s = server();
    await (await add(s, fixtureId('fx22'))).commit();
    expect(s.log.map((l) => l.what)).toEqual(['create', 'pages', 'values', 'put', 'complete']);
  });

  it('STORY-108 AC-4 M1: a value is auto_accepted only at or above the floor, with a marker, a normalised value and unit, on a text_layer page, and never with < or >; a born-digital report does have accepted values', async () => {
    let accepted = 0;
    for (const n of ['fx01', 'fx13', 'fx22']) {
      const s = server(); await (await add(s, fixtureId(n))).commit();
      expect(new Set(s.pageSources()), n).toEqual(new Set(['text_layer']));
      for (const r of s.rows().filter((x) => x.verification_status === 'auto_accepted')) {
        accepted++;
        expect(r.confidence).toBeGreaterThanOrEqual(FLOOR);
        expect(r.marker_code).not.toBeNull(); expect(r.value_normalised).not.toBeNull(); expect(r.unit_normalised).not.toBeNull();
        expect(r.value_original).not.toMatch(/^\s*[<>≤≥]/);
      }
    }
    expect(accepted, 'without this the M1 cases below would pass with every value pending').toBeGreaterThan(0);
  });

  it.each([
    ['a page picture under the text', { strips: 1, producer: 'Example Writer' }],
    ['a page picture stored as 8 strips', { strips: 8, producer: 'Example Writer' }],
    ['an OCR tool named as the producer', { strips: 0, producer: 'Tesseract 5' }],
  ])('STORY-108 AC-5 M1: %s: the values are stored to be checked, none auto_accepted, and no page is called text_layer', async (_name, o) => {
    const s = server(); const fx = fixtureId('fx22');
    expect((await (await add(s, fx, { pdf: scanPdf(pagesOf(fx), o) })).commit()).ok).toBe(true);
    expect(s.rows().length).toBeGreaterThanOrEqual(expectedOf(fx).length);
    expect(s.rows().filter((r) => r.verification_status !== 'pending').map((r) => r.marker_code)).toEqual([]);
    expect(s.pageSources().length).toBeGreaterThan(0);
    expect(s.pageSources()).not.toContain('text_layer');
  });

  it('STORY-108 AC-3 the person, date and type confirmed on the check screen are the ones the values are saved with', async () => {
    const s = server();
    await (await add(s, fixtureId('fx22'), { confirmed: { personId: 'person-dad', docDate: '2024-02-29' } })).commit();
    expect(s.rows().length).toBeGreaterThan(0);
    for (const r of s.rows()) expect(r).toMatchObject({ profile_id: 'person-dad', taken_on: '2024-02-29' });
  });

  it.each([['confirmed as a bill', { confirmed: { docType: 'bill' } }], ['marked handwritten', { handwritten: true }]])('STORY-108 AC-13 a report %s is saved and no value is written', async (_name, o) => {
    const s = server();
    expect((await (await add(s, fixtureId('fx22'), o)).commit()).ok).toBe(true);
    expect(s.of('complete')).toHaveLength(1);
    expect(s.of('values')).toEqual([]);
  });

  it('STORY-108 AC-7 the text of the PDF cannot be read at all: the report is saved, whole, with no values', async () => {
    const s = server();
    expect((await (await add(s, fixtureId('fx22'), { noText: true })).commit()).ok).toBe(true);
    expect(s.of('put')).toHaveLength(1); expect(s.of('complete')).toHaveLength(1);
    expect(s.of('values')).toEqual([]);
  });

  it('STORY-108 AC-10 AC-11 a values write that fails on the server completes nothing and says the save failed; Save again stores the values once', async () => {
    const s = server({ valuesStatus: [500] });
    const up = await add(s, fixtureId('fx22'));
    expect((await up.commit()).ok).toBe(false);
    expect(s.of('put')).toEqual([]); expect(s.of('complete')).toEqual([]);
    expect((await up.commit()).ok).toBe(true);
    const writes = s.of('values') as Row[][];
    expect(writes).toHaveLength(2);
    expect(new Set(writes[1]!.map((r) => r.document_id))).toEqual(new Set(['doc-2']));
    expect(s.of('complete')).toEqual([{ document_id: 'doc-2' }]);
  });

  it('STORY-108 AC-11 the answer of complete is lost: Save again does not store a second report or a second set of values', async () => {
    const s = server({ loseComplete: 2 });
    const up = await add(s, fixtureId('fx22'));
    expect(await up.commit()).toEqual({ ok: false, code: 'unconfirmed' });
    expect((await up.commit()).ok).toBe(true);
    expect(s.of('create')).toHaveLength(1);
    expect(s.of('values')).toHaveLength(1);
  });

  it('STORY-108 AC-12 the server refuses the values for good: the report is still saved', async () => {
    const s = server({ valuesStatus: [403] });
    expect((await (await add(s, fixtureId('fx22'))).commit()).ok).toBe(true);
    expect(s.of('values')).toHaveLength(1); expect(s.of('put')).toHaveLength(1); expect(s.of('complete')).toHaveLength(1);
  });

  it('STORY-108 AC-15 nothing of a value is written to the console, on success or on failure', async () => {
    const lines: string[] = [];
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { lines.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); });
    const fx = fixtureId('fx22');
    await (await add(server(), fx)).commit();
    await (await add(server({ valuesStatus: [500] }), fx)).commit();
    const out = lines.join('\n');
    for (const word of ['Hemoglobin', 'Platelet', '13.2', 'person-mum', '2025-11-03']) expect(out).not.toContain(word);
  });
});
