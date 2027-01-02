// STORY-113/114: the reads and the one write of a correction, with the caller's own session (RLS and `correct_reading` decide). Plain fetch, our own origin, no cookie, no referrer.
// Only ids, column names and statuses are in an address; the value and the reason travel in the body of one POST. Nothing is cached, stored or logged here, and the server's words
// are never passed on: an answer is one of a closed set of kinds.
import { apiFetch } from '../api-fetch.ts';
import type { BackendOptions } from '../backend-api.ts';
import { toReviewValue } from '../review/api.ts';
import type { ReviewValue } from '../review/types.ts';
import type { OwnTestBody } from '../review/own-test.ts';
import type { CorrectionBody, ReasonCode } from './check.ts';

/** One value as it is now, with what a correction needs. `version` is what the save must name. */
export interface CorrectionValue extends ReviewValue {
  version: number;
  takenOn: string | null;
  /** The report was deleted, or is in Trash: there is no picture to compare. */
  noReport: boolean;
  docDate: string | null;
}

export type CorrectionRead = { ok: true; value: CorrectionValue } | { ok: false; code: 'gone' | 'offline' | 'failed' };
/** `no_answer`: it may or may not have been saved. Every other refusal is the server's: nothing was changed. */
export type CorrectionAnswer =
  | { ok: true; version: number }
  | { ok: false; kind: 'changed_meanwhile' | 'not_allowed' | 'invalid_value' | 'invalid_reason' | 'reason_required' | 'invalid_transition' | 'rate_limited' | 'signed_out' | 'no_answer' };

export interface CorrectionRequest extends CorrectionBody { p_value_id: string; p_expected_version: number; p_reason_code: ReasonCode; p_reason: string | null }

/** STORY-125: the same for a test that is not in the list. */
export interface OwnTestRequest extends OwnTestBody { p_value_id: string; p_expected_version: number; p_reason_code: ReasonCode; p_reason: string | null }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMNS = 'id,document_id,profile_id,page_no,bbox,raw_text,marker_code,own_test_name,value_original,unit_original,value_normalised,unit_normalised,ref_range_text,ref_low,ref_high,flag,origin,verification_status,version,printed_name,printed_heading,source_deleted,taken_on,printed_sample';
const FIXED = new Set(['changed_meanwhile', 'not_allowed', 'invalid_value', 'invalid_reason', 'reason_required', 'invalid_transition', 'rate_limited']);
/** What only `save_own_test` says: a field is not one it takes. */
const FIELD = new Set(['invalid_name', 'invalid_unit', 'invalid_range']);
/** A page of the server's answers: PostgREST gives at most this many rows. */
const PAGE = 1000;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function createCorrectionsApi(o: BackendOptions) {
  let end = o.url.length;
  while (end > 0 && o.url.charCodeAt(end - 1) === 47) end--;
  const base = o.url.slice(0, end);
  const doFetch = apiFetch(o);
  const auth = (token: string) => ({ apikey: o.publishableKey, authorization: `Bearer ${token}` });

  async function get(token: string, path: string): Promise<Array<Record<string, unknown>> | 'offline' | 'failed'> {
    let res: Response;
    try { res = await doFetch(`${base}/rest/v1/${path}`, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', headers: auth(token) }); } catch { return 'offline'; }
    let json: unknown = null;
    try { json = await res.json(); } catch { /* an empty body */ }
    return res.ok && Array.isArray(json) ? json.filter(isRecord) : 'failed';
  }

  async function save(token: string, path: string, req: CorrectionRequest | OwnTestRequest): Promise<CorrectionAnswer> {
    if (!UUID.test(req.p_value_id)) return { ok: false, kind: 'not_allowed' };
    let res: Response;
    try {
      res = await doFetch(`${base}/rest/v1/${path}`, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify(req), headers: { ...auth(token), 'content-type': 'application/json' } });
    } catch { return { ok: false, kind: 'no_answer' }; }
    let json: unknown = null;
    try { json = await res.json(); } catch { /* an empty body */ }
    if (res.ok) return typeof json === 'number' ? { ok: true, version: json } : { ok: false, kind: 'no_answer' };
    const message = isRecord(json) && typeof json.message === 'string' ? json.message : '';
    if (FIXED.has(message)) return { ok: false, kind: message as Exclude<CorrectionAnswer, { ok: true }>['kind'] };
    if (FIELD.has(message)) return { ok: false, kind: 'invalid_value' };
    if (res.status === 401) return { ok: false, kind: 'signed_out' }; // the sign-in was refused: nothing was changed, and nothing is said about rights
    if (res.status === 403) return { ok: false, kind: 'not_allowed' };
    // a gateway or server error says nothing about whether the change was made
    return { ok: false, kind: 'no_answer' };
  }

  return {
    /** The value by its id, and its report. A value this account cannot see, or one that is no longer in the charts, is `gone`. */
    async read(token: string, valueId: string): Promise<CorrectionRead> {
      if (!UUID.test(valueId)) return { ok: false, code: 'gone' };
      const rows = await get(token, `lab_values?select=${COLUMNS}&id=eq.${valueId}`);
      if (typeof rows === 'string') return { ok: false, code: rows };
      const row = rows[0];
      const v = row ? toReviewValue(row) : null;
      if (!row || !v || (v.status !== 'confirmed' && v.status !== 'auto_accepted') || typeof row.version !== 'number') return { ok: false, code: 'gone' };
      let docDate: string | null = null;
      let noReport = row.source_deleted === true || !v.documentId || !UUID.test(v.documentId);
      if (v.documentId && UUID.test(v.documentId)) {
        const docs = await get(token, `documents?select=id,doc_date,deleted_at&id=eq.${v.documentId}`);
        if (typeof docs === 'string') return { ok: false, code: docs };
        const d = docs[0];
        docDate = d && typeof d.doc_date === 'string' ? d.doc_date : null;
        noReport = noReport || !d || d.deleted_at !== null;
      }
      return { ok: true, value: { ...v, version: row.version, takenOn: typeof row.taken_on === 'string' ? row.taken_on : null, noReport, docDate } };
    },

    /** One POST of `correct_reading`. The new version, or why nothing was changed, or `no_answer`. */
    correct(token: string, req: CorrectionRequest): Promise<CorrectionAnswer> { return save(token, 'rpc/correct_reading', req); },
    /** STORY-125: the same for a test that is not in the list: `save_own_test`. */
    saveOwnTest(token: string, req: OwnTestRequest): Promise<CorrectionAnswer> { return save(token, 'rpc/save_own_test', req); },

    /**
     * The values that were corrected after they were in a chart (the "Corrected" mark), of everyone this account can see: no person is named, so no profile id is in the address.
     * Ids only are asked for: no old value and no reason is read.
     * A change made inside "Values to check" is not counted (contract section 7). Throws when they cannot all be read: that is not "none was corrected", and marks.ts then keeps the marks it has.
     */
    async correctedIds(token: string): Promise<ReadonlySet<string>> {
      const ids = new Set<string>();
      for (let from = 0; ; from += PAGE) {
        const rows = await get(token, `change_history?select=lab_value_id&action=eq.correct_reading&before->>verification_status=neq.pending&after->>verification_status=eq.confirmed&order=id&limit=${PAGE}&offset=${from}`);
        if (typeof rows === 'string') throw new Error('corrected_ids_not_read');
        for (const r of rows) if (typeof r.lab_value_id === 'string') ids.add(r.lab_value_id);
        if (rows.length < PAGE) return ids;
      }
    },
  };
}
export type CorrectionsApi = ReturnType<typeof createCorrectionsApi>;
