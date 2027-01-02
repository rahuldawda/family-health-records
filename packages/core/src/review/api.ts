// S5-A11: the reads and writes of the review, with the caller's own session (RLS and S5-A10's guard decide). Same style as insights/document-info.ts: plain fetch, our own origin, no cookie,
// no referrer. Only ids and column names are in an address: never a marker, value, unit, raw text, name or date. A write is one PATCH of one row (`lab_values?id=eq.<uuid>`). Nothing is
// cached, stored or logged here, and the server's own words are never passed on: an answer is one of a closed set of kinds.
import { apiFetch } from '../api-fetch.ts';
import type { BackendOptions } from '../backend-api.ts';
import type { AnswerBody, ServerAnswer } from './answer.ts';
import type { AddAnswer, NewReading, RowAnswer, RowResult } from './answer-many.ts';
import type { OwnTestBody } from './own-test.ts';
import type { ReviewDoc, ReviewValue, ValueStatus } from './types.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The server takes at most this many answers in one call. */
export const ANSWERS_PER_CALL = 100;
const CHUNK = 80;
const MAX_DOCS = 1000;
/** PostgREST gives at most this many rows in one answer. */
const PAGE = 1000;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const strOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const numOrNull = (v: unknown): number | null => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN; return Number.isFinite(n) ? n : null; };
const STATUSES = new Set<string>(['pending', 'auto_accepted', 'confirmed', 'rejected']);

const COLUMNS = 'id,document_id,profile_id,page_no,bbox,raw_text,marker_code,own_test_name,value_original,unit_original,value_normalised,unit_normalised,ref_range_text,ref_low,ref_high,flag,origin,verification_status,printed_name,printed_heading,wait_reason,printed_sample,version';

export function toReviewValue(x: unknown): ReviewValue | null {
  if (!isRecord(x) || typeof x.id !== 'string' || typeof x.profile_id !== 'string' || typeof x.verification_status !== 'string' || !STATUSES.has(x.verification_status)) return null;
  const bbox = Array.isArray(x.bbox) && x.bbox.length === 4 && x.bbox.every((n) => typeof n === 'number' && Number.isFinite(n)) ? (x.bbox as number[]) : null;
  return {
    id: x.id, documentId: strOrNull(x.document_id), profileId: x.profile_id, pageNo: typeof x.page_no === 'number' ? x.page_no : null, bbox,
    rawText: typeof x.raw_text === 'string' ? x.raw_text : '', markerCode: strOrNull(x.marker_code), ownTestName: strOrNull(x.own_test_name), valueOriginal: strOrNull(x.value_original), unitOriginal: strOrNull(x.unit_original),
    valueNormalised: numOrNull(x.value_normalised), unitNormalised: strOrNull(x.unit_normalised), refRangeText: strOrNull(x.ref_range_text), refLow: numOrNull(x.ref_low), refHigh: numOrNull(x.ref_high),
    printedName: strOrNull(x.printed_name), printedHeading: strOrNull(x.printed_heading), waitReason: strOrNull(x.wait_reason), printedSample: strOrNull(x.printed_sample), ...(typeof x.version === 'number' ? { version: x.version } : {}),
    flag: strOrNull(x.flag), origin: typeof x.origin === 'string' ? x.origin : 'parser', status: x.verification_status as ValueStatus,
  };
}

type Refused = Exclude<RowResult, { ok: true }>['kind'];
/** One answer as the server takes it. */
function toWire(a: RowAnswer): Record<string, unknown> {
  const head = { id: a.id, version: a.version };
  if (a.kind === 'same') return { ...head, answer: 'same' };
  if (a.kind === 'notResult') return { ...head, answer: 'not_result' };
  const range = a.kind === 'own' ? { ref_range_text: a.body.p_ref_range_text, ref_low: a.body.p_ref_low, ref_high: a.body.p_ref_high } : a.range ? { ref_range_text: a.range.text, ref_low: a.range.low, ref_high: a.range.high } : {};
  const value = { value_original: a.body.p_value_original, unit_original: a.body.p_unit_original, ...range };
  return a.kind === 'own' ? { ...head, answer: 'own', own_test_name: a.body.p_own_test_name, ...value }
    : { ...head, answer: 'change', marker_code: a.body.p_marker_code, value_normalised: a.body.p_value_normalised, unit_normalised: a.body.p_unit_normalised, ...value };
}
/** Only the server's fixed words are read; another one is a failure to try again. */
function rowResult(id: string, r: unknown): RowResult {
  const x = isRecord(r) ? r : {};
  if (x.ok === true && typeof x.version === 'number') return { id, ok: true, version: x.version };
  switch (x.code) {
    case 'changed_meanwhile': case 'invalid_transition': case 'reason_required': return { id, ok: false, kind: 'gone' };
    case 'not_allowed': case 'rate_limited': return { id, ok: false, kind: x.code };
    case 'invalid_name': case 'invalid_value': case 'invalid_unit': case 'invalid_range': return { id, ok: false, kind: 'invalid' };
    default: return { id, ok: false, kind: 'failed' };
  }
}

export type LoadResult = { ok: true; values: ReviewValue[]; docs: ReviewDoc[] } | { ok: false; code: 'offline' | 'failed' };
export type CountsResult = { ok: true; waiting: number; checked: number } | { ok: false; code: 'offline' | 'failed' };
export type ReadValueResult = { ok: true; waiting: boolean } | { ok: false; code: 'offline' | 'failed' };
export type SignResult = { ok: true; url: string } | { ok: false; code: 'not_found' | 'rate_limited' | 'offline' | 'failed' };

export function createReviewApi(o: BackendOptions) {
  let end = o.url.length;
  while (end > 0 && o.url.charCodeAt(end - 1) === 47) end--;
  const base = o.url.slice(0, end);
  const doFetch = apiFetch(o); // reads end at the app's read limit; a save has its own (saveTimeoutMs)
  const auth = (token: string) => ({ apikey: o.publishableKey, authorization: `Bearer ${token}` });

  async function get(token: string, path: string): Promise<Array<Record<string, unknown>> | 'offline' | 'failed'> {
    let res: Response;
    try { res = await doFetch(`${base}/rest/v1/${path}`, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', headers: auth(token) }); } catch { return 'offline'; }
    let json: unknown = null;
    try { json = await res.json(); } catch { /* an empty body */ }
    return res.ok && Array.isArray(json) ? json.filter(isRecord) : 'failed';
  }

  /** One call: a result for each row, or one word for the whole call. */
  async function answerCall(token: string, documentId: string, part: readonly RowAnswer[]): Promise<RowResult[] | Refused> {
    let res: Response;
    try {
      res = await doFetch(`${base}/rest/v1/rpc/answer_readings`, {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify({ p_document_id: documentId, p_answers: part.map(toWire) }), headers: { ...auth(token), 'content-type': 'application/json' },
      });
    } catch { return 'no_answer'; }
    let json: unknown = null;
    try { json = await res.json(); } catch { /* an empty body */ }
    if (res.ok) return Array.isArray(json) && json.length === part.length && json.every((r, i) => isRecord(r) && String(r.id).toLowerCase() === part[i]!.id.toLowerCase()) ? json.map((r, i) => rowResult(part[i]!.id, r)) : 'no_answer';
    const message = isRecord(json) && typeof json.message === 'string' ? json.message : '';
    if (res.status === 401) return 'signed_out';
    if (message === 'not_allowed' || res.status === 403) return 'not_allowed';
    return message === 'bad_request' ? 'failed' : 'no_answer';   // a gateway or server error does not say whether it was saved
  }

  /** The live reports among `ids`, asked in chunks so no address grows long. */
  async function liveDocs(token: string, ids: string[], columns: string): Promise<Array<Record<string, unknown>> | 'offline' | 'failed'> {
    const out: Array<Record<string, unknown>> = [];
    for (let i = 0; i < ids.length; i += CHUNK) {
      const part = await get(token, `documents?select=${columns}&id=in.(${ids.slice(i, i + CHUNK).join(',')})&status=eq.ready&deleted_at=is.null`);
      if (typeof part === 'string') return part;
      out.push(...part);
    }
    return out;
  }

  return {
    /** The person's values waiting to be checked (full rows), the number checked per report (ids and status only), and the reports they belong to. Filters by profile and status only. */
    async load(token: string, profileId: string): Promise<LoadResult> {
      if (!UUID.test(profileId)) return { ok: false, code: 'failed' };
      const pending = await get(token, `lab_values?select=${COLUMNS}&profile_id=eq.${profileId}&verification_status=eq.pending&order=id`);
      if (typeof pending === 'string') return { ok: false, code: pending };
      const checked = await get(token, `lab_values?select=id,document_id,profile_id,verification_status&profile_id=eq.${profileId}&verification_status=in.(confirmed,rejected)&order=id`);
      if (typeof checked === 'string') return { ok: false, code: checked };
      const values = [...pending, ...checked].map(toReviewValue).filter((v): v is ReviewValue => v !== null);
      const ids = [...new Set(values.map((v) => v.documentId).filter((d): d is string => d !== null && UUID.test(d)))].slice(0, MAX_DOCS);
      if (ids.length === 0) return { ok: true, values: [], docs: [] };
      const docRows = await liveDocs(token, ids, 'id,status,deleted_at,doc_date,created_at');
      if (typeof docRows === 'string') return { ok: false, code: docRows };
      const docs: ReviewDoc[] = docRows.filter((d) => typeof d.id === 'string').map((d) => ({ id: d.id as string, status: typeof d.status === 'string' ? d.status : '', deletedAt: strOrNull(d.deleted_at), docDate: strOrNull(d.doc_date), createdAt: typeof d.created_at === 'string' ? d.created_at : '' }));
      return { ok: true, values, docs };
    },

    /** Every value of one report that is not rejected (S5-B10, DF-3). The id is the only filter; the columns are the review's. */
    async ofReport(token: string, documentId: string): Promise<{ ok: true; values: ReviewValue[] } | { ok: false; code: 'offline' | 'failed' }> {
      if (!UUID.test(documentId)) return { ok: false, code: 'failed' };
      const rows = await get(token, `lab_values?select=${COLUMNS}&document_id=eq.${documentId}&verification_status=in.(pending,confirmed,auto_accepted)&limit=1000`);
      if (typeof rows === 'string') return { ok: false, code: rows };
      const values = rows.map(toReviewValue).filter((v): v is ReviewValue => v !== null);
      if (!values.some((v) => v.status === 'pending')) return { ok: true, values };
      // how each page was read: a waiting row of a scan is never "read clearly". Not the text of the page. When this read fails nothing is known, and the values are shown all the same
      const pages = await get(token, `document_pages?select=page_no,text_source&document_id=eq.${documentId}&limit=1000`);
      const sources = new Map(typeof pages === 'string' ? [] : pages.map((p) => [p.page_no, strOrNull(p.text_source)] as const));
      return { ok: true, values: values.map((v) => { const textSource = sources.get(v.pageNo) ?? null; return { ...v, textSource, digital: textSource === 'text_layer' }; }) };
    },

    /** The Home card's two numbers from `rpc/trends_counts` (POST: the person is in the body; counts only, no value leaves it): values waiting, and values that are checked or accepted by the app. */
    async counts(token: string, profileId: string): Promise<CountsResult> {
      if (!UUID.test(profileId)) return { ok: false, code: 'failed' };
      let res: Response;
      try {
        res = await doFetch(`${base}/rest/v1/rpc/trends_counts`, {
          method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify({ p_profile: profileId }),
          headers: { ...auth(token), 'content-type': 'application/json' },
        });
      } catch { return { ok: false, code: 'offline' }; }
      let json: unknown = null;
      try { json = await res.json(); } catch { /* an empty body */ }
      if (!res.ok || !Array.isArray(json)) return { ok: false, code: 'failed' };
      const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
      let waiting = 0; let checked = 0;
      for (const r of json) if (isRecord(r)) { waiting += n(r.pending_count); checked += n(r.confirmed_count) + n(r.unverified_count); }
      return { ok: true, waiting, checked };
    },

    /** One value again, by id: is it still waiting, in a report that is still live? (after a 42501). */
    async stillWaiting(token: string, valueId: string): Promise<ReadValueResult> {
      if (!UUID.test(valueId)) return { ok: false, code: 'failed' };
      const rows = await get(token, `lab_values?select=id,verification_status,document_id&id=eq.${valueId}`);
      if (typeof rows === 'string') return { ok: false, code: rows };
      const row = rows[0];
      if (!row || row.verification_status !== 'pending' || typeof row.document_id !== 'string' || !UUID.test(row.document_id)) return { ok: true, waiting: false };
      const doc = await get(token, `documents?select=id&id=eq.${row.document_id}&status=eq.ready&deleted_at=is.null`);
      if (typeof doc === 'string') return { ok: false, code: doc };
      return { ok: true, waiting: doc.length > 0 };
    },

    /** One PATCH of one row. `keepalive` lets the request outlive a page that is closing (web). Answers are a closed set; PostgREST's text is never read onward. */
    async answer(token: string, valueId: string, body: AnswerBody, opts?: { keepalive?: boolean; timeoutMs?: number }): Promise<ServerAnswer> {
      if (!UUID.test(valueId)) return { ok: false, kind: 'server' };
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctl && opts?.timeoutMs ? setTimeout(() => ctl.abort(), opts.timeoutMs) : null;
      let res: Response;
      try {
        res = await doFetch(`${base}/rest/v1/lab_values?id=eq.${valueId}&select=id,verification_status`, {
          method: 'PATCH', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify(body), ...(opts?.keepalive ? { keepalive: true } : {}), ...(ctl ? { signal: ctl.signal } : {}),
          headers: { ...auth(token), 'content-type': 'application/json', prefer: 'return=representation' },
        });
      } catch { return { ok: false, kind: 'network' }; } finally { if (timer) clearTimeout(timer); }
      let json: unknown = null;
      try { json = await res.json(); } catch { /* an empty body */ }
      if (res.ok) return Array.isArray(json) && json.length === 1 ? { ok: true } : { ok: false, kind: 'not_allowed' }; // zero rows: not visible or not writable for this account
      const message = isRecord(json) && typeof json.message === 'string' ? json.message : '';
      const code = isRecord(json) && typeof json.code === 'string' ? json.code : '';
      // only the server's fixed words are read; anything else is a failure to try again
      if (message === 'invalid_transition' || message === 'not_allowed') return { ok: false, kind: message };
      if (message === 'invalid_value') return { ok: false, kind: 'invalid_value' };
      if (message === 'rate_limited') return { ok: false, kind: 'rate_limited' };
      if (res.status === 401 || res.status === 403 || code === '42501') return { ok: false, kind: 'not_allowed' };
      return { ok: false, kind: 'server' };
    },

    /** STORY-125: one POST of `save_own_test` for a waiting value: it is saved as checked, under the name on the paper. What was typed is in the body only; the answers are those of `answer`. */
    async saveOwnTest(token: string, valueId: string, body: OwnTestBody, opts?: { timeoutMs?: number }): Promise<ServerAnswer> {
      if (!UUID.test(valueId)) return { ok: false, kind: 'server' };
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctl && opts?.timeoutMs ? setTimeout(() => ctl.abort(), opts.timeoutMs) : null;
      let res: Response;
      try {
        res = await doFetch(`${base}/rest/v1/rpc/save_own_test`, {
          method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify({ p_value_id: valueId, p_expected_version: null, ...body }), ...(ctl ? { signal: ctl.signal } : {}),
          headers: { ...auth(token), 'content-type': 'application/json' },
        });
      } catch { return { ok: false, kind: 'network' }; } finally { if (timer) clearTimeout(timer); }
      let json: unknown = null;
      try { json = await res.json(); } catch { /* an empty body */ }
      if (res.ok) return typeof json === 'number' ? { ok: true } : { ok: false, kind: 'server' };
      const message = isRecord(json) && typeof json.message === 'string' ? json.message : '';
      // without a version, "changed meanwhile" means that the value is no longer waiting
      if (message === 'changed_meanwhile' || message === 'reason_required' || message === 'invalid_transition') return { ok: false, kind: 'invalid_transition' };
      if (message === 'invalid_name' || message === 'invalid_unit' || message === 'invalid_range' || message === 'invalid_value') return { ok: false, kind: 'invalid_value' };
      if (message === 'rate_limited') return { ok: false, kind: 'rate_limited' };
      return { ok: false, kind: res.status === 401 || res.status === 403 || message === 'not_allowed' ? 'not_allowed' : 'server' };
    },

    /**
     * STORY-125: many answers for values of ONE report, in calls of `answer_readings` of at most ANSWERS_PER_CALL rows, one after the other. One result for each answer, in the same order: a row that was refused
     * does not undo the others. After a call that was refused as a whole, or that got no answer, the rest is not sent. Everything that is not `ok` can be sent again as it is: a row that was saved although the
     * answer got lost then says `ok` and is not saved twice. What was typed is in the body only.
     */
    async answerMany(token: string, documentId: string, answers: readonly RowAnswer[]): Promise<RowResult[]> {
      const out: RowResult[] = [];
      let stop: Refused | null = UUID.test(documentId) && answers.every((a) => UUID.test(a.id)) ? null : 'failed';
      for (let i = 0; i < answers.length; i += ANSWERS_PER_CALL) {
        const part = answers.slice(i, i + ANSWERS_PER_CALL);
        const got: RowResult[] | Refused = stop === null ? await answerCall(token, documentId, part) : stop;
        if (typeof got === 'string') { stop = got; for (const a of part) out.push({ id: a.id, ok: false, kind: got }); continue; }
        out.push(...got);
        if (got.some((r) => !r.ok && r.kind === 'rate_limited')) stop = 'rate_limited';
      }
      return out;
    },

    /**
     * STORY-125: a value the app missed, typed in by hand, for a report that is stored already: one POST of `add_reading`. `valueId` is a new random UUID, made once when the form opens and kept until the save
     * says ok: the same call sent again after `no_answer` then adds nothing twice. What was typed is in the body only.
     */
    async addReading(token: string, at: { valueId: string; documentId: string; pageNo: number }, reading: NewReading): Promise<AddAnswer> {
      if (!UUID.test(at.valueId) || !UUID.test(at.documentId)) return { ok: false, kind: 'failed' };
      let res: Response;
      try {
        res = await doFetch(`${base}/rest/v1/rpc/add_reading`, {
          method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify({ p_value_id: at.valueId, p_document_id: at.documentId, p_page_no: at.pageNo, ...reading }), headers: { ...auth(token), 'content-type': 'application/json' },
        });
      } catch { return { ok: false, kind: 'no_answer' }; }
      let json: unknown = null;
      try { json = await res.json(); } catch { /* an empty body */ }
      if (res.ok) return typeof json === 'number' ? { ok: true } : { ok: false, kind: 'no_answer' };
      const message = isRecord(json) && typeof json.message === 'string' ? json.message : '';
      if (res.status === 401) return { ok: false, kind: 'signed_out' };
      if (message === 'invalid_page' || message === 'bad_request') return { ok: false, kind: 'failed' };
      const row = rowResult(at.valueId, { code: message });
      if (!row.ok && row.kind !== 'failed') return { ok: false, kind: row.kind };
      return { ok: false, kind: res.status === 403 ? 'not_allowed' : 'no_answer' };
    },

    /**
     * STORY-125: the values that were typed in by hand ("Typed by hand" in Trends), of everyone this account can see: no person is named, so no profile id is in the address. Ids only, from the one history entry each of them has: Trends reads the table of values in no way but `chart_values` (STORY-026 AC-8). Throws when they cannot
     * all be read: that is not "none was typed". A `createCorrectedMarks({ read })` of its own keeps them, as it does the "Corrected" marks.
     */
    async typedIds(token: string): Promise<ReadonlySet<string>> {
      const ids = new Set<string>();
      for (let from = 0; ; from += PAGE) {
        const rows = await get(token, `change_history?select=lab_value_id&action=eq.add_reading&order=id&limit=${PAGE}&offset=${from}`);
        if (typeof rows === 'string') throw new Error('typed_ids_not_read');
        for (const r of rows) if (typeof r.lab_value_id === 'string') ids.add(r.lab_value_id);
        if (rows.length < PAGE) return ids;
      }
    },

    /** One signed link for a stored report (one `view` entry in Activity). Used once, right away, never stored. */
    async sign(token: string, documentId: string): Promise<SignResult> {
      if (!UUID.test(documentId)) return { ok: false, code: 'failed' };
      let res: Response;
      try {
        res = await doFetch(`${base}/functions/v1/sign-download`, {
          method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify({ document_id: documentId }),
          headers: { ...auth(token), 'content-type': 'application/json' },
        });
      } catch { return { ok: false, code: 'offline' }; }
      if (res.status === 404) return { ok: false, code: 'not_found' };
      if (res.status === 429) return { ok: false, code: 'rate_limited' };
      let json: unknown = null;
      try { json = await res.json(); } catch { /* an empty body */ }
      return res.ok && isRecord(json) && typeof json.url === 'string' ? { ok: true, url: json.url } : { ok: false, code: 'failed' };
    },
  };
}
export type ReviewApi = ReturnType<typeof createReviewApi>;
