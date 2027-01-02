// STORY-108 test helper (qa-lead): runs the real upload job over synthetic pages, with the server stood in, and gives what the apps give UP-9 (the mapping of UploadHost).
// A screen test that starts here fails when either the job or the screen stops saying what happened. Nothing is mocked here.
import { prepareUpload, type UploadPorts } from '../../src/extraction/upload-job.ts';
import type { ValueRow } from '../../src/extraction/values.ts';
import { shippedThresholds } from '../../src/extraction/route.ts';
import type { PositionedText } from '../../src/extraction/parse.ts';
import { buildSeries, type ChartRow } from '../../src/insights/series.ts';
import { cells, pageOf } from './page.ts';
import { withIdentity } from './identity.ts';

export const twoRows = () => pageOf([cells('Total Cholesterol', '212', 'mg/dL', '< 200', 'H'), cells('Hemoglobin', '13.2', 'g/dL', '13.0 - 17.0')]);
/** A scanned page inside a digital file: nothing to read on it. */
export const pictureOnly = (page: number): PositionedText => ({ page, width: 595, height: 842, items: [] });
export const noResults = () => pageOf([], { header: false, title: 'Synthetic note' });

export interface Case { pages?: PositionedText[]; layoutsFail?: boolean; /** How many of the rows sent the server holds back to be checked. */ pending?: (sent: number) => number; refuse?: boolean; /** Sees the rows the job sends. */ sent?: (rows: ValueRow[]) => void }

export async function savedResult(c: Case) {
  const pages = c.pages ?? [twoRows()];
  const pdf = new TextEncoder().encode('%PDF-1.7 synthetic');
  const ports = {
    limits: { maxUploadBytes: null },
    thresholds: { ...shippedThresholds, autoAcceptOn: true },
    engines: {
      strip: async (bytes: Uint8Array) => ({ ok: true, bytes, pageCount: pages.length }), optimise: async () => ({ ok: false }), cleanImage: async () => ({ ok: false }),
      pageTexts: async () => pages.map(() => 'synthetic page'), layouts: async () => { if (c.layoutsFail) throw new Error('synthetic'); return { pages: withIdentity(pages) }; },
    },
    hash: async () => 'a'.repeat(64),
    api: {
      createUpload: async () => ({ ok: true, documentId: 'doc-1', url: 'u', headers: {}, duplicate: false }), savePages: async () => true,
      saveValues: async (rows: ValueRow[]) => { c.sent?.(rows); return c.refuse ? { ok: false, retry: false } : { ok: true, pending: c.pending?.(rows.length) ?? rows.filter((r) => r.verification_status !== 'auto_accepted').length }; },
      put: async () => true, complete: async () => 'ready',
    },
    log: () => {},
  } as unknown as UploadPorts;
  const p = await prepareUpload({ profileId: 'person-1', docType: 'lab_report', docDate: '2026-06-14', labOrHospital: null, doctor: null, isHandwritten: false, file: { type: 'application/pdf', size: pdf.length, read: async () => pdf } }, ports);
  if (!p.ok) throw new Error('not prepared');
  const o = await p.commit();
  if (!o.ok) throw new Error(`not saved: ${o.code}`);
  return { ...p.preview, removedPages: o.removedPages, keptPages: o.pageCount, values: o.values };
}

/** One row the app is sure of and one that waits and that no chart can draw: an unknown test, a result in words or no unit (design contract S5-A12 rule 8). */
export const UNDRAWABLE = { 'an unknown test': ['Zyxin Level', '4.5', 'mg/dL', '1.0 - 5.0'], 'no number': ['C-Reactive Protein', 'Trace', 'mg/L', '0 - 5'], 'no unit': ['Hemoglobin', '13.2', '', '13.0 - 17.0'] } as const;
export const withUndrawable = (kind: keyof typeof UNDRAWABLE) => { const [name, value, unit, range] = UNDRAWABLE[kind]; return pageOf([cells('Total Cholesterol', '212', 'mg/dL', '< 200', 'H'), cells(name, value, unit, range)]); };
/** Would the chart draw this stored row once a person has confirmed it? Asked of `buildSeries` itself. */
export const drawnOnceChecked = (r: ValueRow): boolean => buildSeries([{ ...r, id: 'v', ref_range_text: r.ref_range_text, verification_status: 'confirmed', source_deleted: false } as unknown as ChartRow]).length === 1;

/** The words of design contract S5-A12 section 3, written out so that a changed catalogue is noticed. */
export const SAYS = {
  read2: 'The app read 2 values from this report.',
  allInTrends2: '2 values in Trends, unverified. Compare them with your own copy.',
  allWait2: 'The app read 2 values. Check them to see them in Trends.',
  waiting2: '2 values are waiting to be checked. They show in Trends only after they are checked.',
  none: 'The app found no test values in this report. If it has test results, check them on your own copy.',
  unreadable: 'The report is saved, but the app could not read its values. Check them on your own copy.',
  notSaved: 'The report is saved, but its values are not. They will not show in Trends. Check them on your own copy.',
  waitingMaybe1: '1 value is waiting to be checked. After it is checked, it shows in Trends if the app can put it on a chart.',
  waiting1: '1 value is waiting to be checked. It shows in Trends only after it is checked.',
  read1: 'The app read 1 value from this report.', allInTrends1: '1 value in Trends, unverified. Compare it with your own copy.', someInTrends1: '1 value in Trends, unverified. Compare it with your own copy.',
  check1: '1 value to check', check2: '2 values to check',
  page1: '1 page could not be read.', rows: 'Some rows could not be read.', ownCopy: 'Look at your own copy for the rest.',
} as const;
