// S5-A11: the reads and writes of the review, with the caller's own session (RLS and S5-A10's guard decide). Same style as insights/document-info.ts: plain fetch, our own origin, no cookie,
// no referrer. Only ids and column names are in an address: never a marker, value, unit, raw text, name or date. A write is one PATCH of one row (`lab_values?id=eq.<uuid>`). Nothing is
// cached, stored or logged here, and the server's own words are never passed on: an answer is one of a closed set of kinds.
import { apiFetch } from '../api-fetch.ts';
import type { BackendOptions } from '../backend-api.ts';
import type { AnswerBody, ServerAnswer } from './answer.ts';
import type { OwnTestBody } from './own-test.ts';
import type { ReviewDoc, ReviewValue, ValueStatus } from './types.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHUNK = 80;
const MAX_DOCS = 1000;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const strOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const numOrNull = (v: unknown): number | null => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN; return Number.isFinite(n) ? n : null; };
const STATUSES = new Set<string>(['pending', 'auto_accepted', 'confirmed', 'rejected']);

const COLUMNS = 'id,document_id,profile_id,page_no,bbox,raw_text,marker_code,own_test_name,value_original,unit_original,value_normalised,unit_normalised,ref_range_text,ref_low,ref_high,flag,origin,verification_status,printed_name,printed_heading,wait_reason,version';

export function toReviewValue(x: unknown): ReviewValue | null {
  if (!isRecord(x) || typeof x.id !== 'string' || typeof x.profile_id !== 'string' || typeof x.verification_status !== 'string' || !STATUSES.has(x.verification_status)) return null;
  const bbox = Array.isArray(x.bbox) && x.bbox.length === 4 && x.bbox.every((n) => typeof n === 'number' && Number.isFinite(n)) ? (x.bbox as number[]) : null;
  return {
    id: x.id, documentId: strOrNull(x.document_id), profileId: x.profile_id, pageNo: typeof x.page_no === 'number' ? x.page_no : null, bbox,
    rawText: typeof x.raw_text === 'string' ? x.raw_text : '', markerCode: strOrNull(x.marker_code), ownTestName: strOrNull(x.own_test_name), valueOriginal: strOrNull(x.value_original), unitOriginal: strOrNull(x.unit_original),
    valueNormalised: numOrNull(x.value_normalised), unitNormalised: strOrNull(x.unit_normalised), refRangeText: strOrNull(x.ref_range_text), refLow: numOrNull(x.ref_low), refHigh: numOrNull(x.ref_high),
    printedName: strOrNull(x.printed_name), printedHeading: strOrNull(x.printed_heading), waitReason: strOrNull(x.wait_reason), ...(typeof x.version === 'number' ? { version: x.version } : {}),
    flag: strOrNull(x.flag), origin: typeof x.origin === 'string' ? x.origin : 'parser', status: x.verification_status as ValueStatus,
  };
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
      return typeof rows === 'string' ? { ok: false, code: rows } : { ok: true, values: rows.map(toReviewValue).filter((v): v is ReviewValue => v !== null) };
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
