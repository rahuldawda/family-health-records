// S5-B7 (contract TR-3 "Lab", plan D3): the lab or hospital and the date of the report a value came from, for the point details. One small read of `documents` with the caller's own rights (RLS):
// only the document ids go in the URL (never a marker code, a value or a profile id), only two columns come back, and nothing is cached or logged here. Same style as chart-api.ts.
import type { BackendOptions } from '../backend-api.ts';

export interface DocumentInfo { id: string; docDate: string | null; lab: string | null }
/** How many live reports each person has: the family's rows, counted here (no profile id in the address; the caller's own rights apply). Values waiting to be checked cannot be counted this way: that read needs a backend function (S5-B7 report). */
export type CountsResult = { ok: true; reports: Record<string, number> } | { ok: false; code: 'offline' | 'failed' };
/** The number of values waiting to be checked for one person: the sum of `pending_count` of `public.trends_counts`. Nothing else of the rows is read. */
export type WaitingResult = { ok: true; waiting: number } | { ok: false; code: 'offline' | 'failed' };
export type DocumentInfoResult = { ok: true; docs: DocumentInfo[] } | { ok: false; code: 'offline' | 'failed' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_IDS = 50;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function createDocumentInfoApi(o: BackendOptions) {
  let end = o.url.length;
  while (end > 0 && o.url.charCodeAt(end - 1) === 47) end--;
  const base = o.url.slice(0, end);
  const doFetch = o.fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  async function rows(accessToken: string, path: string): Promise<Array<Record<string, unknown>> | 'offline' | 'failed'> {
    let res: Response;
    try {
      res = await doFetch(`${base}/rest/v1/${path}`, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { apikey: o.publishableKey, authorization: `Bearer ${accessToken}` } });
    } catch { return 'offline'; }
    let json: unknown = null;
    try { json = await res.json(); } catch { /* an empty body */ }
    return res.ok && Array.isArray(json) ? json.filter(isRecord) : 'failed';
  }
  const count = (list: Array<Record<string, unknown>>): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const r of list) if (typeof r.profile_id === 'string') out[r.profile_id] = (out[r.profile_id] ?? 0) + 1;
    return out;
  };
  return {
    /** The states of the Trends tab before any value is checked: no reports yet, or reports saved (NAVIGATION 11.4). */
    async counts(accessToken: string): Promise<CountsResult> {
      const d = await rows(accessToken, 'documents?select=profile_id&deleted_at=is.null');
      if (typeof d === 'string') return { ok: false, code: d };
      return { ok: true, reports: count(d) };
    },
    /** `POST rpc/trends_counts` with the profile in the body. POST only: PostgREST would also answer a GET, which would put the profile id in a URL. No `cache` option (React Native's fetch adds `_=` to the address with one). */
    async waitingCount(accessToken: string, profileId: string): Promise<WaitingResult> {
      if (!UUID.test(profileId)) return { ok: false, code: 'failed' };
      let res: Response;
      try {
        res = await doFetch(`${base}/rest/v1/rpc/trends_counts`, {
          method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify({ p_profile: profileId }),
          headers: { apikey: o.publishableKey, 'content-type': 'application/json', authorization: `Bearer ${accessToken}` },
        });
      } catch { return { ok: false, code: 'offline' }; }
      let json: unknown = null;
      try { json = await res.json(); } catch { /* an empty body */ }
      if (!res.ok || !Array.isArray(json)) return { ok: false, code: 'failed' };
      let waiting = 0;
      for (const r of json) { if (isRecord(r) && typeof r.pending_count === 'number' && Number.isFinite(r.pending_count)) waiting += r.pending_count; }
      return { ok: true, waiting };
    },
    async documentInfo(accessToken: string, documentIds: readonly string[]): Promise<DocumentInfoResult> {
      const ids = [...new Set(documentIds.filter((x) => UUID.test(x)))].slice(0, MAX_IDS);
      if (ids.length === 0) return { ok: true, docs: [] };
      let res: Response;
      try {
        res = await doFetch(`${base}/rest/v1/documents?select=id,doc_date,lab_or_hospital&id=in.(${ids.join(',')})`, {
          method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer',
          headers: { apikey: o.publishableKey, authorization: `Bearer ${accessToken}` },
        });
      } catch { return { ok: false, code: 'offline' }; }
      let json: unknown = null;
      try { json = await res.json(); } catch { /* an empty body */ }
      if (!res.ok || !Array.isArray(json)) return { ok: false, code: 'failed' };
      const docs = json.filter(isRecord).filter((x) => typeof x.id === 'string').map((x) => ({
        id: x.id as string, docDate: typeof x.doc_date === 'string' ? x.doc_date : null, lab: typeof x.lab_or_hospital === 'string' && x.lab_or_hospital.trim() !== '' ? x.lab_or_hospital : null,
      }));
      return { ok: true, docs };
    },
  };
}
export type DocumentInfoApi = ReturnType<typeof createDocumentInfoApi>;
