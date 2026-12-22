// S5-B9 (STORY-071 AC-1 report part, AC-3, AC-5): what an Activity entry about a report is, as data. Pure. The words come from the catalogue in the apps (one phrase per type, with
// its article); nothing here holds a value, a lab, a doctor or a file name (STORY-070 AC8).

/** The nine types the documents table allows (its check constraint). */
export const REPORT_TYPE_KEYS = ['lab_report', 'prescription', 'imaging_report', 'discharge_summary', 'consultation_note', 'vaccination', 'bill', 'insurance_policy', 'other'] as const;
export type ReportTypeKey = (typeof REPORT_TYPE_KEYS)[number];
export const isReportType = (v: unknown): v is ReportTypeKey => typeof v === 'string' && (REPORT_TYPE_KEYS as readonly string[]).includes(v);

export const REPORT_ACTIONS = ['upload', 'view', 'edit', 'confirm', 'delete', 'restore', 'purge'] as const;
export type ReportAction = (typeof REPORT_ACTIONS)[number];
export const isReportAction = (a: string): a is ReportAction => (REPORT_ACTIONS as readonly string[]).includes(a);

export interface ReportEntryInput {
  action: string;
  documentId: string | null;
  at: string;
  actor: { kind: 'member'; name: string } | { kind: 'former' } | { kind: 'system' };
}
export interface ReportEntryCtx {
  /** What the reader can read now, by document id. */
  docs: Record<string, { type: string; inTrash: boolean } | undefined>;
  /** The name of the person the report is for; null when the reader cannot see them. */
  personName: string | null;
}
export interface ReportRow {
  sentence: ReportAction | 'other';
  /** The type to word ("a lab report"); null reads "a report" (in Trash, purged, or not readable). */
  typeKey: ReportTypeKey | null;
  person: { kind: 'named'; name: string } | { kind: 'hidden' };
  /** 'report': a link to the report. 'deleted': plain text with the "Deleted" chip. 'none': neither (a membership entry, or a person the reader cannot see). */
  link: 'report' | 'deleted' | 'none';
}

export function reportRow(entry: ReportEntryInput, ctx: ReportEntryCtx): ReportRow {
  const sentence = isReportAction(entry.action) ? entry.action : 'other';
  const person: ReportRow['person'] = ctx.personName === null ? { kind: 'hidden' } : { kind: 'named', name: ctx.personName };
  if (entry.documentId === null) return { sentence, typeKey: null, person, link: 'none' };
  if (ctx.personName === null) return { sentence, typeKey: null, person, link: 'none' };
  const doc = ctx.docs[entry.documentId];
  const live = doc !== undefined && !doc.inTrash && entry.action !== 'purge';
  return { sentence, typeKey: live ? (isReportType(doc.type) ? doc.type : 'other') : null, person, link: live ? 'report' : 'deleted' };
}
