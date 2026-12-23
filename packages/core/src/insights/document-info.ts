// S5-B7 (contract TR-3 "Lab", plan D3): the lab or hospital and the date of the report a value came from, for the point details. One small read of `documents` with the caller's own rights (RLS):
// only the document ids go in the URL (never a marker code, a value or a profile id), only two columns come back, and nothing is cached or logged here. Same style as chart-api.ts.
import type { BackendOptions } from '../backend-api.ts';

export interface DocumentInfo { id: string; docDate: string | null; lab: string | null }
/** For one person: the values waiting to be checked (the sum of `pending_count` of `public.trends_counts`) and the reports saved (`report_count`, the same on every row). Nothing else of the rows is read. */
export type WaitingResult = { ok: true; waiting: number; reports: number } | { ok: false; code: 'offline' | 'failed' };
export type DocumentInfoResult = { ok: true; docs: DocumentInfo[] } | { ok: false; code: 'offline' | 'failed' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_IDS = 50;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function createDocumentInfoApi(o: BackendOptions) {
  let end = o.url.length;
  while (end > 0 && o.url.charCodeAt(end - 1) === 47) end--;
  const base = o.url.slice(0, end);
  const doFetch = o.fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  return {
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
      let waiting = 0; let reports = 0;
      // every row must carry both counts as numbers: a row or a field that is not one makes the whole count failed, never a skipped row read as 0
      for (const r of json) {
        if (!isRecord(r) || typeof r.report_count !== 'number' || !Number.isFinite(r.report_count) || typeof r.pending_count !== 'number' || !Number.isFinite(r.pending_count)) return { ok: false, code: 'failed' };
        reports = Math.max(reports, r.report_count);
        waiting += r.pending_count;
      }
      return { ok: true, waiting, reports };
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
