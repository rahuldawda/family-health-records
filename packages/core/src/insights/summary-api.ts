// S5-B8 (STORY-028): the one read of the Home summary. The values come through S5-B6's `chart_values` (POST, the profile id in the body). Two counts-only reads through RLS
// (no migration): the profile ids of pending values and of ready, not trashed reports. They name no marker, value or date and no person in the URL; the rows of one family are
// counted here for one person. A pending value is only ever counted, never shown (STORY-028 AC7). Nothing is cached or logged: rows live in memory (ADR-006).
import type { BackendOptions } from '../backend-api.ts';
import { createChartApi } from './chart-api.ts';
import type { ChartRow } from './series.ts';

export type SummaryReadResult =
  | { ok: true; rows: ChartRow[]; pending: number; reports: number }
  | { ok: false; code: 'offline' | 'failed' | 'forbidden' };
export type SummaryRead = (personId: string) => Promise<SummaryReadResult>;

/** Rows per page, and the most rows one count may read (a family of 15 holds far fewer). */
export const COUNT_PAGE = 1000;
const PAGE = COUNT_PAGE;
const MAX_ROWS = 100 * PAGE;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function createSummaryApi(o: BackendOptions) {
  let end = o.url.length;
  while (end > 0 && o.url.charCodeAt(end - 1) === 47) end--;
  const base = o.url.slice(0, end);
  const doFetch = o.fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const chart = createChartApi(o);
  /** The profile ids of the rows a query matches (RLS decides what the caller may see), read in pages of PAGE rows with the Range header (the address stays the same), because PostgREST stops
   *  one answer at its max-rows (1000 by default) and a count read from a cut answer would be wrong. Null: could not be read; status 0: offline. */
  async function ids(query: string, accessToken: string): Promise<{ ids: string[] | null; status: number }> {
    const out: string[] = [];
    try {
      for (let from = 0; from < MAX_ROWS; from += PAGE) {
        const res = await doFetch(`${base}/rest/v1/${query}`, {
          method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer',
          headers: { apikey: o.publishableKey, authorization: `Bearer ${accessToken}`, 'range-unit': 'items', range: `${from}-${from + PAGE - 1}` },
        });
        let json: unknown = null;
        try { json = await res.json(); } catch { /* an empty or non-JSON body */ }
        if (!res.ok || !Array.isArray(json)) return { ids: null, status: res.status };
        for (const x of json) if (isRecord(x)) out.push(typeof x.profile_id === 'string' ? x.profile_id : '');
        if (json.length < PAGE) return { ids: out, status: res.status };
      }
      return { ids: null, status: 500 }; // more rows than MAX_ROWS: no count is better than a wrong one
    } catch {
      return { ids: null, status: 0 };
    }
  }
  return {
    async read(accessToken: string, personId: string): Promise<SummaryReadResult> {
      const [values, pending, reports] = await Promise.all([
        chart.chartValues(accessToken, personId, null),
        ids('lab_values?select=profile_id&verification_status=eq.pending', accessToken),
        ids('documents?select=profile_id&status=eq.ready&deleted_at=is.null', accessToken),
      ]);
      if (!values.ok) return { ok: false, code: values.code === 'offline' ? 'offline' : values.code === 'forbidden' ? 'forbidden' : 'failed' };
      if (!pending.ids || !reports.ids) return { ok: false, code: pending.status === 0 || reports.status === 0 ? 'offline' : 'failed' };
      return { ok: true, rows: values.rows, pending: pending.ids.filter((id) => id === personId).length, reports: reports.ids.filter((id) => id === personId).length };
    },
  };
}
export type SummaryApi = ReturnType<typeof createSummaryApi>;
