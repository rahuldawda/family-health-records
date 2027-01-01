// S5-B6 (STORY-013 AC-6): the one read of chart values. `public.chart_values(p_profile uuid, p_markers text[] default null)` is a SECURITY INVOKER function, so the
// caller's own rights and the hidden-profile rule apply on the server. It is called with POST only: marker codes and the profile id travel in the body, never in a URL
// (security note S5-B6, 2.2). Same style as family-api.ts: plain fetch, our own origin, no cookie, no referrer. Nothing is cached or logged here: rows live in memory (ADR-006).
import { apiFetch } from '../api-fetch.ts';
import type { BackendOptions } from '../backend-api.ts';
import { chartValuesRequest } from './chart-request.ts';
import { isOwnKey } from './own-tests.ts';
import type { ChartRow } from './series.ts';

export type ChartReadResult =
  | { ok: true; rows: ChartRow[] }
  | { ok: false; status: number; code: 'invalid_markers' | 'forbidden' | 'offline' | 'failed'; messageKey: string };

/** Client message keys for the failures (the catalogue text is S5-B7's). */
export const CHART_ERROR_KEYS = { invalid_markers: 'chart.invalidMarkers', forbidden: 'chart.forbidden', offline: 'chart.offline', failed: 'chart.loadFailed' } as const;
const fail = (status: number, code: keyof typeof CHART_ERROR_KEYS): ChartReadResult => ({ ok: false, status, code, messageKey: CHART_ERROR_KEYS[code] });

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const numOrNull = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const strOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** Keeps only the function's documented columns; a row without an id or a status is dropped. */
export function toChartRow(x: unknown): ChartRow | null {
  if (!isRecord(x) || typeof x.id !== 'string' || typeof x.verification_status !== 'string') return null;
  return {
    id: x.id, profile_id: str(x.profile_id), document_id: strOrNull(x.document_id), page_no: typeof x.page_no === 'number' ? x.page_no : null,
    marker_code: strOrNull(x.marker_code), value_normalised: numOrNull(x.value_normalised), unit_normalised: strOrNull(x.unit_normalised),
    value_original: strOrNull(x.value_original), unit_original: strOrNull(x.unit_original), ref_low: numOrNull(x.ref_low), ref_high: numOrNull(x.ref_high),
    ref_range_text: strOrNull(x.ref_range_text), flag: strOrNull(x.flag), taken_on: strOrNull(x.taken_on),
    verification_status: x.verification_status as ChartRow['verification_status'], source_deleted: x.source_deleted === true,
  };
}

export function createChartApi(o: BackendOptions) {
  let end = o.url.length;
  while (end > 0 && o.url.charCodeAt(end - 1) === 47) end--;
  const base = o.url.slice(0, end);
  const doFetch = apiFetch(o);
  const post = (accessToken: string, path: string, body: unknown): Promise<Response> => doFetch(`${base}/${path}`, {
    method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify(body),
    headers: { apikey: o.publishableKey, 'content-type': 'application/json', authorization: `Bearer ${accessToken}` },
  });
  /**
   * STORY-125: the names of the person's own tests, by value id, added to the rows that have no marker. Asked only when there is such a row. A server without the function yet (404) has no
   * own tests; any other failure fails the whole read ("Try again"), so a test never goes missing without a word.
   */
  async function withOwnNames(accessToken: string, profileId: string, rows: ChartRow[]): Promise<ChartReadResult> {
    if (!rows.some((r) => !r.marker_code)) return { ok: true, rows };
    let res: Response;
    try { res = await post(accessToken, 'rest/v1/rpc/own_test_names', { p_profile: profileId }); } catch { return fail(0, 'offline'); }
    if (res.status === 404) return { ok: true, rows };
    let json: unknown = null;
    try { json = await res.json(); } catch { /* an empty or non-JSON body */ }
    if (!res.ok || !Array.isArray(json)) return fail(res.status, res.status === 401 || res.status === 403 ? 'forbidden' : 'failed');
    const names = new Map<string, { own_test_name: string; printed_sample: string | null }>();
    for (const x of json) if (isRecord(x) && typeof x.id === 'string' && typeof x.own_test_name === 'string' && x.own_test_name !== '') names.set(x.id, { own_test_name: x.own_test_name, printed_sample: strOrNull(x.printed_sample) });
    return { ok: true, rows: rows.map((r) => (!r.marker_code && names.has(r.id) ? { ...r, ...names.get(r.id)! } : r)) };
  }
  return {
    /** `markers` null or omitted: every marker of the profile. The key of an own trend (`own:...`) among them reads the person's own tests too; it is never sent. A profile whose records are not live, or one the caller may not view, gives no rows and no error. */
    async chartValues(accessToken: string, profileId: string, markers?: readonly string[] | null): Promise<ChartReadResult> {
      let req;
      const codes = markers?.some(isOwnKey) ? new Set(markers) : null;
      try { req = chartValuesRequest(profileId, markers ?? null); } catch { return fail(0, 'invalid_markers'); }
      if (codes) req.body.p_markers = null;
      let res: Response;
      try {
        res = await post(accessToken, req.path, req.body);
      } catch {
        return fail(0, 'offline');
      }
      let json: unknown = null;
      try { json = await res.json(); } catch { /* an empty or non-JSON body */ }
      if (!res.ok) {
        const message = isRecord(json) ? str(json.message) : '';
        // the server's fixed code only; any other text is not passed on
        if (message === 'invalid_markers') return fail(res.status, 'invalid_markers');
        return fail(res.status, res.status === 401 || res.status === 403 ? 'forbidden' : 'failed');
      }
      if (!Array.isArray(json)) return fail(res.status, 'failed');
      const rows = json.map(toChartRow).filter((r): r is ChartRow => r !== null);
      return withOwnNames(accessToken, profileId, codes ? rows.filter((r) => !r.marker_code || codes.has(r.marker_code)) : rows);
    },
  };
}
export type ChartApi = ReturnType<typeof createChartApi>;
