// S5-B9: the report as the Reports list and the report screen read it (plain reads of `documents` through RLS). Pure parsers: the read selects only these columns, so no hash,
// storage path or file name ever reaches the app. Nothing here logs.
import { isReportType, type ReportTypeKey } from './activity-reports.ts';
import { printedValue } from './printed-status.ts';
import type { TimelineDoc } from './timeline.ts';
import type { ValueRow } from './report-values.ts';
import { showsInTrends } from './series.ts';

/** The columns of the list and the report screen. `uploaded_by` and `profile_id` are always read (STORY-057 AC6). */
export const REPORT_COLUMNS = 'id,profile_id,uploaded_by,doc_type,doc_date,lab_or_hospital,doctor,labels,is_handwritten,page_count,removed_page_count,mime_type,created_at,deleted_at,encryption_version';

export interface ReportDoc extends TimelineDoc {
  profileId: string;
  /** The account that added it; null when that account was deleted (STORY-088). */
  uploadedBy: string | null;
  typeKey: ReportTypeKey;
  lab: string | null;
  doctor: string | null;
  notOptimised: boolean;
  handwritten: boolean;
  pageCount: number | null;
  removedPageCount: number;
  isPdf: boolean;
  deletedAt: string | null;
  /** STORY-057 AC5: the stored file is of a version this build cannot read. Set only then. */
  unknownVersion?: true;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

export function parseReportDoc(x: unknown): ReportDoc | null {
  if (!isRecord(x) || typeof x.id !== 'string' || typeof x.profile_id !== 'string' || typeof x.created_at !== 'string') return null;
  const labels = Array.isArray(x.labels) ? x.labels.filter((l): l is string => typeof l === 'string') : [];
  return {
    id: x.id, profileId: x.profile_id, uploadedBy: typeof x.uploaded_by === 'string' ? x.uploaded_by : null,
    typeKey: isReportType(x.doc_type) ? x.doc_type : 'other',
    documentDate: typeof x.doc_date === 'string' ? x.doc_date : null, createdAt: x.created_at,
    lab: text(x.lab_or_hospital), doctor: text(x.doctor),
    notOptimised: labels.includes('not_optimised'), handwritten: x.is_handwritten === true || labels.includes('handwritten'),
    pageCount: num(x.page_count), removedPageCount: num(x.removed_page_count) ?? 0,
    isPdf: x.mime_type === 'application/pdf', deletedAt: typeof x.deleted_at === 'string' ? x.deleted_at : null,
    // 0 is the one version this build reads (as readDocument). The column is NOT NULL, so a read that asked for it always gets it; only a read that did not ask has none.
    ...(x.encryption_version !== undefined && x.encryption_version !== 0 ? { unknownVersion: true as const } : {}),
  };
}

export function parseValueRow(x: unknown): ValueRow | null {
  if (!isRecord(x) || typeof x.document_id !== 'string' || typeof x.verification_status !== 'string') return null;
  const printed = printedValue(typeof x.value_original === 'string' ? x.value_original : null);
  const inTrends = showsInTrends({ marker_code: text(x.marker_code), value_normalised: num(x.value_normalised), unit_normalised: text(x.unit_normalised), value_original: typeof x.value_original === 'string' ? x.value_original : null,
    own_test_name: text(x.own_test_name) });
  return { inTrends, ...(printed?.bound ? { bound: printed.bound } : {}), ...(text(x.unit_original) ? { unit: text(x.unit_original)! } : {}), documentId: x.document_id, status: x.verification_status, flag: typeof x.flag === 'string' ? x.flag : null, value: printed?.value ?? null, refLow: num(x.ref_low), refHigh: num(x.ref_high),
    refText: typeof x.ref_range_text === 'string' ? x.ref_range_text : null };
}
