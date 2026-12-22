// S5-B9 (STORY-071 AC1 report part, AC3, AC5): how an Activity entry about a report reads, and whether it opens the report. Pure. The sentence names the type
// (one catalogue phrase per type, with its article) and the person; it never holds a value, a lab, a doctor or a file name (STORY-070 AC8).
import type { Say } from './added-by.ts';

/** The nine types the documents table allows (its check constraint). One phrase key each, with its article ("a lab report", "an imaging report"). */
export const REPORT_TYPE_KEYS = ['lab_report', 'prescription', 'imaging_report', 'discharge_summary', 'consultation_note', 'vaccination', 'bill', 'insurance_policy', 'other'] as const;
export type ReportTypeKey = (typeof REPORT_TYPE_KEYS)[number];
export const isReportType = (v: unknown): v is ReportTypeKey => typeof v === 'string' && (REPORT_TYPE_KEYS as readonly string[]).includes(v);

/** The catalogue key of the type word ("Lab report") and of the phrase with its article ("a lab report"). */
export const DOC_TYPE_WORD: Record<ReportTypeKey, string> = Object.fromEntries(REPORT_TYPE_KEYS.map((k) => [k, `reports.type.${k}`])) as Record<ReportTypeKey, string>;
export const DOC_TYPE_PHRASE: Record<ReportTypeKey, string> = Object.fromEntries(REPORT_TYPE_KEYS.map((k) => [k, `reports.activity.type.${k}`])) as Record<ReportTypeKey, string>;

export const REPORT_ACTIONS = ['upload', 'view', 'edit', 'confirm', 'delete', 'restore', 'purge'] as const;
export type ReportAction = (typeof REPORT_ACTIONS)[number];
export const isReportAction = (a: string): a is ReportAction => (REPORT_ACTIONS as readonly string[]).includes(a);

/** What the reader can tell about the report an entry names, from reads through RLS. 'present': readable and not in Trash; 'trashed': readable, in Trash; 'gone': no row (purged). */
export type ReportState = 'present' | 'trashed' | 'gone';

export interface ReportEntryCtx {
  /** The actor as the sentence names them: a name, "Former member" or "System" (already words). */
  actor: string;
  /** The name of the person the report is for; null when the reader cannot see that person (the sentence says "someone"). */
  person: string | null;
  /** The report's type when the reader could read it; null when it is not readable now. */
  typeKey: ReportTypeKey | null;
  state: ReportState;
  /** The type phrase with its article, already worded by the app ("a lab report"), when the app resolves the catalogue key itself. Without it `say(DOC_TYPE_PHRASE[typeKey])` is used. */
  typePhrase?: string;
}
export interface ReportSentence {
  text: string;
  /** 'report': a link to the report; 'deleted': plain text with the "Deleted" chip; 'none': plain text, neither (a person the reader cannot see). */
  link: 'report' | 'deleted' | 'none';
}

const SENTENCE: Record<ReportAction, string> = {
  upload: 'reports.activity.upload', view: 'reports.activity.view', edit: 'reports.activity.edit', confirm: 'reports.activity.confirm',
  delete: 'reports.activity.delete', restore: 'reports.activity.restore', purge: 'reports.activity.purge',
};

/** The sentence and the link kind of one report entry. An action this build does not know reads "<actor> made a change" (never a raw word). */
export function reportSentence(action: string, c: ReportEntryCtx, say: Say): ReportSentence {
  const link: ReportSentence['link'] = c.person === null ? 'none' : c.state === 'present' ? 'report' : 'deleted';
  if (!isReportAction(action)) return { text: say('activity.other', { actor: c.actor }), link };
  const type = c.typeKey && c.state !== 'gone' ? c.typePhrase ?? say(DOC_TYPE_PHRASE[c.typeKey]) : say('reports.activity.aReport');
  const person = c.person ?? say('activity.someone');
  return { text: say(SENTENCE[action], { actor: c.actor, type, person }), link };
}
