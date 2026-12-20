// The Edge Functions of slice 3 (family setup), called with the signed-in person's access token. Same style as backend-api.ts: plain fetch, our own
// origin only, no cookie, no referrer. Errors are the server's codes (the slice 3 acceptance page, Edge Function table); a network failure is `offline`.
// Nothing here logs, and no name, date or id is put in an error.
import type { BackendOptions } from './backend-api.ts';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

export type FamilyFailure = { ok: false; status: number; code: string };
export type FamilyResult<T> = ({ ok: true } & T) | FamilyFailure;

export interface AboutYou { fullName: string; dateOfBirth: string | null; confirmed: boolean }
export type SaveAboutYouResult =
  | { ok: true; status: 'saved' }
  | { ok: true; status: 'under_18' }
  | FamilyFailure;

export function createFamilyApi(o: BackendOptions) {
  let end = o.url.length;
  while (end > 0 && o.url.charCodeAt(end - 1) === 47) end--;
  const base = o.url.slice(0, end);
  const doFetch = o.fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a));

  /** POST to /functions/v1/<name>. A thrown fetch becomes `offline` (status 0). */
  async function post(name: string, accessToken: string, body: unknown): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
    try {
      const res = await doFetch(`${base}/functions/v1/${name}`, {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify(body),
        headers: { apikey: o.publishableKey, 'content-type': 'application/json', authorization: `Bearer ${accessToken}` },
      });
      let json: unknown = null;
      try { json = await res.json(); } catch { /* an empty or non-JSON body */ }
      return { ok: res.ok, status: res.status, json: isRecord(json) ? json : {} };
    } catch {
      return { ok: false, status: 0, json: {} };
    }
  }
  const fail = (r: { status: number; json: Record<string, unknown> }): FamilyFailure => ({ ok: false, status: r.status, code: r.status === 0 ? 'offline' : str(r.json.error) || 'failed' });

  return {
    /** `get-about-you`: the saved name and date of birth (after a handover) or the empty profile; `confirmed` says whether FS-1 is still due. */
    async getAboutYou(accessToken: string): Promise<FamilyResult<{ about: AboutYou }>> {
      const r = await post('get-about-you', accessToken, {});
      if (!r.ok) return fail(r);
      return { ok: true, about: { fullName: str(r.json.full_name), dateOfBirth: typeof r.json.date_of_birth === 'string' ? r.json.date_of_birth : null, confirmed: r.json.confirmed === true } };
    },
    /** `save-about-you`: 200 `saved`; 403 `under_18` is an answer, not a failure (the server has already deleted the account). */
    async saveAboutYou(accessToken: string, i: { full_name: string; date_of_birth: string }): Promise<SaveAboutYouResult> {
      const r = await post('save-about-you', accessToken, { full_name: i.full_name, date_of_birth: i.date_of_birth });
      if (r.ok) return { ok: true, status: 'saved' };
      if (r.status === 403 && r.json.error === 'under_18') return { ok: true, status: 'under_18' };
      return fail(r);
    },
  };
}
export type FamilyApi = ReturnType<typeof createFamilyApi>;
