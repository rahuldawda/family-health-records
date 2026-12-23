// S5-B9 seed helpers without any database or sign-in import, so web code and tests can use them without pulling seed-slice3.ts into their typecheck (qa-lead). seed-s5b.ts re-exports them.
import { createHash } from 'node:crypto';
// reports for the timeline, the report screen and Activity. Used by e2e/web (through reportsSeed) and e2e/mobile (seed-reports, below).
// Plan: docs/testing/s5/S5-B9.md "Seeds". Every id is derived from a key, so a test can name a row without reading the database: reportId('y2024-b').
export const reportId = (key: string): string => { const h = createHash('md5').update(`report-seed-${key}`).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`; };
const q = (v: string | null) => (v === null ? 'null' : `'${v.replace(/'/g, "''")}'`);
export interface ReportSeed {
  key: string; profile: string; /** SQL expression or literal id */ uploader: string | null;
  type?: string; date: string | null; lab?: string | null; doctor?: string | null;
  addedAt: string; trashedAt?: string; labels?: string[]; handwritten?: boolean; removedPages?: number; pages?: number;
  /** one lab_values row each: status, flag ('H' or 'L' for out of range), and the number */
  values?: Array<{ status: 'pending' | 'confirmed' | 'auto_accepted' | 'rejected'; flag?: 'H' | 'L' | null; marker?: string }>;
}
/** Inserts as the table owner (the insert trigger keeps the given uploader and created_at). The synthetic file is not in storage: only the open-file tests use fx01 through uploadFixtureSql. */
export const reportSql = (r: ReportSeed): string => {
  const hash = createHash('sha256').update(`report-seed-${r.key}`).digest('hex');
  const id = reportId(r.key);
  const vals = (r.values ?? []).map((v, i) => `insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, marker_code, value_normalised, unit_normalised, ref_high, flag, verification_status)
      values ('${reportId(`${r.key}-v${i}`)}', '${id}', ${r.profile}, 1, 'Synthetic value', '${v.marker ?? 'CHOL_TOTAL'}', ${v.flag === 'H' ? 250 : v.flag === 'L' ? 30 : 150}, 'mg/dL', 200, ${q(v.flag ?? null)}, '${v.status}');`).join('\n');
  return `
  insert into public.documents (id, profile_id, uploaded_by, doc_type, doc_date, lab_or_hospital, doctor, labels, is_handwritten, removed_page_count, page_count, sha256, source_sha256, mime_type, size_bytes, status, created_at, deleted_at, deleted_by)
  values ('${id}', ${r.profile}, ${r.uploader ? r.uploader : 'null'}, '${r.type ?? 'lab_report'}', ${q(r.date)}, ${q(r.lab ?? null)}, ${q(r.doctor ?? null)}, array[${(r.labels ?? []).map((l) => q(l)).join(',')}]::text[],
          ${r.handwritten === true}, ${r.removedPages ?? 0}, ${r.pages ?? 1}, '${hash}', '${hash}', 'application/pdf', 1000, 'ready', '${r.addedAt}', ${r.trashedAt ? q(r.trashedAt) : 'null'}, ${r.trashedAt && r.uploader ? r.uploader : 'null'});
  ${vals}`;
};
/** One activity row about a report (ids only, as the app writes them). `profile` and `actor` are SQL expressions. */
export const reportActivitySql = (o: { group: string; actor: string | null; action: string; documentKey: string; profile: string; at: string }): string =>
  `insert into public.activity_log (group_id, actor_account_id, action, at, profile_id, document_id) values ('${o.group}', ${o.actor ? `'${o.actor}'` : 'null'}, '${o.action}', '${o.at}', ${o.profile}, '${reportId(o.documentKey)}');`;
/** The reports of one person for STORY-025: the story's four dates over three years, an undated one, a same-date pair, a trashed one, and the chips. Keys are stable. */
export const yearsSeed = (profile: string, uploader: string | null): ReportSeed[] => [
  { key: 'y2026-new', profile, uploader, date: '2026-06-14', lab: 'Example Diagnostics Lab', addedAt: '2026-06-15T05:00:00Z', values: [{ status: 'confirmed', flag: 'H' }, { status: 'confirmed', flag: 'H' }, { status: 'confirmed' }, { status: 'pending' }] },
  { key: 'y2024-b', profile, uploader, date: '2024-07-10', lab: 'Sample Path Labs', type: 'prescription', addedAt: '2026-01-02T10:00:00Z' },
  { key: 'y2024-a', profile, uploader, date: '2024-01-05', lab: 'Fictional Health Centre', type: 'bill', addedAt: '2026-01-03T10:00:00Z', handwritten: true },
  { key: 'y2019-early', profile, uploader, date: '2019-11-20', lab: 'Example Diagnostics Lab', addedAt: '2026-01-04T10:00:00Z' },
  { key: 'y2019-late', profile, uploader, date: '2019-11-20', lab: 'Example Diagnostics Lab', addedAt: '2026-01-05T10:00:00Z', values: [{ status: 'pending' }, { status: 'pending' }] },
  { key: 'y2016', profile, uploader, date: '2016-03-01', lab: null, type: 'imaging_report', addedAt: '2026-01-01T10:00:00Z', removedPages: 2, pages: 3, labels: ['not_optimised'] },
  { key: 'undated', profile, uploader, date: null, lab: 'Example Diagnostics Lab', type: 'other', addedAt: '2026-01-06T10:00:00Z' },
  { key: 'trashed', profile, uploader, date: '2025-05-05', lab: 'Example Diagnostics Lab', addedAt: '2026-01-07T10:00:00Z', trashedAt: '2026-12-10T10:00:00Z' },
];
/** 121 reports across 2012 to 2026 for paging: 120 on one day (the keyset test) are on 2025-06-01, the rest spread over the other years. */
export const manySql = (profile: string, uploader: string | null): string => `
  insert into public.documents (id, profile_id, uploaded_by, doc_type, doc_date, lab_or_hospital, sha256, source_sha256, mime_type, size_bytes, status, created_at)
  select md5('report-seed-many-' || g)::uuid, ${profile}, ${uploader ?? 'null'}, 'lab_report',
         case when g <= 120 then date '2025-06-01' else date '2012-01-01' end, 'Example Diagnostics Lab',
         lpad(to_hex(g), 64, '0'), lpad(to_hex(g), 64, '0'), 'application/pdf', 1000, 'ready',
         timestamptz '2026-02-01 00:00+00' + g * interval '1 second'
    from generate_series(1, 121) g;`;

