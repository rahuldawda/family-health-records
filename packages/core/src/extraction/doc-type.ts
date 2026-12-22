// S5-A8 (STORY-008 AC-1, AC-2): the nine document types and the suggested one. Pure and on the device: it reads the text and nothing else (no file name, no network, no storage, no log).
// Scoring: each keyword of suggest-data.json that appears in the text adds its weight once (strong 3, weak 1); the best type wins when its score reaches the threshold of suggest-thresholds.json
// (suggest-thresholds.json `typeMinScore`, set from the golden run, never a number here). Below it the answer is "other", not suggested. A tie goes to the earlier type of the data file.
import raw from './suggest-thresholds.json' with { type: 'json' };
import data from './suggest-data.json' with { type: 'json' };
import { failed } from './suggest-failure.ts';
import { MAX_PAGE_TEXT } from './upload-job.ts';

export const DOCUMENT_TYPES = [
  { key: 'lab_report', i18nKey: 'upload.type.lab_report' },
  { key: 'prescription', i18nKey: 'upload.type.prescription' },
  { key: 'imaging_report', i18nKey: 'upload.type.imaging_report' },
  { key: 'discharge_summary', i18nKey: 'upload.type.discharge_summary' },
  { key: 'consultation_note', i18nKey: 'upload.type.consultation_note' },
  { key: 'vaccination', i18nKey: 'upload.type.vaccination' },
  { key: 'bill', i18nKey: 'upload.type.bill' },
  { key: 'insurance_policy', i18nKey: 'upload.type.insurance_policy' },
  { key: 'other', i18nKey: 'upload.type.other' },
] as const;
export type DocumentTypeKey = (typeof DOCUMENT_TYPES)[number]['key'];
/** `type` is null only when the suggester failed (the UI preselects nothing); `suggested` is false when nothing scored at the threshold (type is then 'other'). */
export interface TypeSuggestion { type: DocumentTypeKey | null; suggested: boolean }
export interface DocTypeConfig { minScore: number }

const STRONG = 3;
const WEAK = 1;
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (phrase: string): RegExp => new RegExp(`(?<![a-z0-9])${escape(phrase).replace(/\s+/g, '\\s+')}(?![a-z0-9])`);
interface Compiled { key: DocumentTypeKey; strong: RegExp[]; weak: RegExp[] }
const compiled: Compiled[] = (Object.entries(data.types) as [DocumentTypeKey, { strong: string[]; weak: string[] }][]).map(([key, k]) => ({ key, strong: k.strong.map(wordRe), weak: k.weak.map(wordRe) }));

const shipped = (): DocTypeConfig => {
  const s = (raw as { typeMinScore?: unknown }).typeMinScore;
  return { minScore: typeof s === 'number' && Number.isFinite(s) && s > 0 ? s : Infinity };
};
const shippedConfig = shipped();

/** The score of every type for this text (exported for the golden report: numbers only, no text). */
export function scoreTypes(text: string): Record<string, number> {
  const t = text.slice(0, MAX_PAGE_TEXT * 2).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
  const out: Record<string, number> = {};
  for (const c of compiled) out[c.key] = c.strong.filter((r) => r.test(t)).length * STRONG + c.weak.filter((r) => r.test(t)).length * WEAK;
  return out;
}

export function suggestDocumentType(text: string, config: DocTypeConfig = shippedConfig): TypeSuggestion {
  try {
    if (typeof text !== 'string') return { type: null, suggested: false };
    const scores = scoreTypes(text);
    let best: DocumentTypeKey | null = null; let top = 0;
    for (const c of compiled) { const s = scores[c.key]!; if (s > top) { top = s; best = c.key; } }
    const min = config?.minScore;
    if (best === null || typeof min !== 'number' || Number.isNaN(min) || top < min) return { type: 'other', suggested: false };
    return { type: best, suggested: true };
  } catch {
    failed();
    return { type: null, suggested: false };
  }
}
