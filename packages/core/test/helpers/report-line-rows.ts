// STORY-108 test helper (qa-lead; design contract S5-A12 section 1 rule 8 and section 5): synthetic `lab_values` rows as the database holds them, served to the real client by a stand-in that returns
// only the columns asked for (as PostgREST does), then the real report controller. So the report line is right only if the app reads what it needs to judge a value.
import { createFamilyApi } from '../../src/family-api.ts';
import { createReportScreen, reportScreenData, type ReportScreenData } from '../../src/insights/report-screen.ts';
import { buildSeries, type ChartRow } from '../../src/insights/series.ts';

export type Kind = 'drawn' | 'noMarker' | 'noNumber' | 'noUnit' | 'signed';
const MARKERS = ['CHOL_TOTAL', 'HDL_C', 'LDL_C', 'TG', 'VLDL_C', 'NON_HDL_C'];
export function row(i: number, status: 'pending' | 'confirmed' | 'auto_accepted', kind: Kind = 'drawn', takenOn: string | null = '2026-06-14') {
  return {
    id: `v${i}`, profile_id: 'p1', document_id: 'd1', page_no: 1, marker_code: kind === 'noMarker' ? null : MARKERS[i % MARKERS.length]!, value_original: kind === 'noNumber' ? 'Trace' : kind === 'signed' ? '< 0.5' : '150', unit_original: kind === 'noUnit' ? null : 'mg/dL',
    value_normalised: kind === 'noNumber' || kind === 'noUnit' || kind === 'signed' ? null : 150, unit_normalised: kind === 'noUnit' ? null : 'mg/dL', ref_low: null, ref_high: 200, ref_range_text: '< 200', flag: null, taken_on: takenOn, verification_status: status, source_deleted: false,
  };
}
export type Row = ReturnType<typeof row>;

export async function reportData(rows: Row[], docDate: string | null = '2026-06-14'): Promise<ReportScreenData> {
  const pick = (url: URL, o: Record<string, unknown>) => { const want = url.searchParams.get('select'); return !want || want === '*' ? o : Object.fromEntries(want.split(',').map((c) => [c, o[c]])); };
  const doc = { id: 'd1', profile_id: 'p1', uploaded_by: 'a1', doc_type: 'lab_report', doc_date: docDate, lab_or_hospital: null, doctor: null, labels: [], is_handwritten: false, page_count: 1, removed_page_count: 0, mime_type: 'application/pdf', created_at: '2026-06-15T10:00:00Z', deleted_at: null };
  const fetchFn = (async (input: string | URL | Request) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
    const list: Record<string, unknown>[] = url.pathname.endsWith('/lab_values') ? rows : url.pathname.endsWith('/documents') ? [doc] : [];
    return new Response(JSON.stringify(list.map((o) => pick(url, o))), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const api = createFamilyApi({ url: 'https://synthetic.invalid', publishableKey: 'synthetic', fetchFn });
  const screen = createReportScreen({
    report: async (id) => { const r = await api.loadReport('token', id); return r.ok ? { ok: true, report: r.report } : { ok: false, offline: false }; },
    values: async (ids) => { const r = await api.loadReportValues('token', ids); return r.ok ? { ok: true, rows: r.rows } : { ok: false, offline: false }; },
    family: async () => ({ ok: true, family: { accountId: 'a1', personName: () => 'Asha Synthetic', names: {} } }),
    sign: async () => ({ ok: false, code: 'failed' }),
  });
  await screen.load('d1');
  const view = screen.state().view;
  if (!view) throw new Error(`no view: ${screen.state().status}`);
  return reportScreenData(view);
}
/** How many of these values Trends shows: points and signed results. */
export const drawn = (rows: Row[]): number => buildSeries(rows as unknown as ChartRow[]).reduce((n, s) => n + s.points.length + (s.signed?.length ?? 0), 0);

/** [name, rows, date of the report, the whole line]. Words: design contract S5-A12 sections 3 and 5. */
export const CASES: [string, Row[], string | null, string][] = [
  ['all four parts but the date', [row(0, 'confirmed'), row(1, 'auto_accepted'), row(2, 'confirmed'), row(3, 'pending'), row(4, 'pending'), row(5, 'confirmed', 'noMarker')], '2026-06-14',
    '3 values are in Trends. 2 values are waiting to be checked. 1 value cannot show in Trends. Look at your own copy for it.'],
  ['a checked value with no marker', [row(0, 'confirmed', 'noMarker')], '2026-06-14', '1 value cannot show in Trends. Look at your own copy for it.'],
  ['a checked value with no number', [row(0, 'confirmed', 'noNumber')], '2026-06-14', '1 value cannot show in Trends. Look at your own copy for it.'],
  ['a checked signed result is listed in Trends', [row(0, 'confirmed', 'signed')], '2026-06-14', '1 value is in Trends.'],
  ['a checked value with no unit', [row(0, 'confirmed', 'noUnit')], '2026-06-14', '1 value cannot show in Trends. Look at your own copy for it.'],
  ['two that cannot be drawn', [row(0, 'confirmed'), row(1, 'confirmed', 'noNumber'), row(2, 'confirmed', 'noUnit')], '2026-06-14', '1 value is in Trends. 2 values cannot show in Trends. Look at your own copy for them.'],
  ['none checked', [row(0, 'pending'), row(1, 'pending', 'noMarker')], '2026-06-14', '2 values were read from this report. They are waiting to be checked.'],
  ['no date', [row(0, 'confirmed', 'drawn', null), row(1, 'confirmed', 'noUnit', null)], null, 'This report has no date, so its values cannot show in Trends.'],
  ['no date, one waiting', [row(0, 'confirmed', 'drawn', null), row(1, 'pending', 'drawn', null)], null, '1 value is waiting to be checked. This report has no date, so its values cannot show in Trends.'],
];
