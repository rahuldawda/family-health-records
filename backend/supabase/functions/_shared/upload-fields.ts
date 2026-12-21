// S5-A6 (security R2): the optional descriptive fields of create-upload, checked by one pure function BEFORE any database call. Pure: no Deno global, no console, no network, no clock of its own.
// A refusal is a fixed code and nothing else: never the value, never part of it. The database CHECKs are only the backstop.
export const UPLOAD_KEYS = ['profile_id', 'size', 'sha256', 'source_sha256', 'mime', 'doc_type', 'doc_date', 'lab_or_hospital', 'doctor', 'page_count', 'removed_page_count', 'labels', 'is_handwritten'] as const;

export type UploadFieldCode = 'invalid_doc_type' | 'invalid_doc_date' | 'invalid_lab' | 'invalid_doctor' | 'invalid_page_count' | 'invalid_removed_page_count' | 'invalid_labels' | 'invalid_is_handwritten';

export interface UploadRow {
  doc_type?: string; doc_date?: string; lab_or_hospital?: string; doctor?: string; page_count?: number; removed_page_count?: number; labels: string[]; is_handwritten: boolean;
}

const DOC_TYPES = ['lab_report', 'prescription', 'imaging_report', 'discharge_summary', 'consultation_note', 'vaccination', 'bill', 'insurance_policy', 'other'];
/** The system labels (decision B: `handwritten` is derived from is_handwritten and never stored). Mirrors documents_labels_check. */
const SYSTEM_LABELS = ['not_optimised'];
// C0, DEL, C1 and the bidirectional controls U+202A-U+202E and U+2066-U+2069
// eslint-disable-next-line no-control-regex
const BAD_CHARS = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const absent = (v: unknown): boolean => v === undefined || v === null;

function dateOk(v: unknown, today: string): boolean {
  if (typeof v !== 'string') return false;
  const m = DATE.exec(v);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return false;
  const tm = DATE.exec(today)!;
  const limit = Date.UTC(Number(tm[1]), Number(tm[2]) - 1, Number(tm[3])) + 86_400_000;
  return v >= '1900-01-01' && t <= limit;
}

/** NFC and trimmed; undefined for "absent" (empty after trimming); null for a refusal. */
function text(v: unknown): string | undefined | null {
  if (typeof v !== 'string') return null;
  const s = v.normalize('NFC').trim();
  if (s === '') return undefined;
  if (BAD_CHARS.test(s) || [...s].length > 200) return null;
  return s;
}

const int = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

export function validateUploadFields(body: Record<string, unknown>, ctx: { today: string; maxPages: number }): { ok: true; row: UploadRow } | { ok: false; code: UploadFieldCode } {
  const no = (code: UploadFieldCode) => ({ ok: false as const, code });
  const row: UploadRow = { labels: [], is_handwritten: false };

  if (!absent(body.doc_type)) { if (typeof body.doc_type !== 'string' || !DOC_TYPES.includes(body.doc_type)) return no('invalid_doc_type'); row.doc_type = body.doc_type; }
  if (!absent(body.doc_date)) { if (!dateOk(body.doc_date, ctx.today)) return no('invalid_doc_date'); row.doc_date = body.doc_date as string; }
  if (!absent(body.lab_or_hospital)) { const t = text(body.lab_or_hospital); if (t === null) return no('invalid_lab'); if (t !== undefined) row.lab_or_hospital = t; }
  if (!absent(body.doctor)) { const t = text(body.doctor); if (t === null) return no('invalid_doctor'); if (t !== undefined) row.doctor = t; }
  if (!absent(body.page_count)) { if (!int(body.page_count, 1, ctx.maxPages)) return no('invalid_page_count'); row.page_count = body.page_count; }
  if (!absent(body.removed_page_count)) {
    if (!int(body.removed_page_count, 0, ctx.maxPages) || (row.page_count ?? 0) + body.removed_page_count > ctx.maxPages) return no('invalid_removed_page_count');
    row.removed_page_count = body.removed_page_count;
  }
  if (!absent(body.labels)) {
    const l = body.labels;
    if (!Array.isArray(l) || l.length > 20 || !l.every((x) => typeof x === 'string' && SYSTEM_LABELS.includes(x)) || new Set(l).size !== l.length) return no('invalid_labels');
    row.labels = [...l] as string[];
  }
  if (!absent(body.is_handwritten)) { if (typeof body.is_handwritten !== 'boolean') return no('invalid_is_handwritten'); row.is_handwritten = body.is_handwritten; }
  return { ok: true, row };
}
