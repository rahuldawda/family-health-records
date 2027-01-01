// STORY-087: the real ports for `runExport`: reads as the signed-in account through the REST API (RLS decides what comes back), a signed link per file from the
// `sign-download` Edge Function (S4-7), and a streamed download of that link. Our own origin and the signed link's origin only; no cookie, no referrer. A network
// failure is a thrown TypeError (the export reads that as "offline"); nothing here logs, and no name, id or value is put in an error.
import { accountIdFromToken } from '../account-id.ts';
import { apiFetch } from '../api-fetch.ts';
import type { BackendOptions } from '../backend-api.ts';
import { ExportError, type ExportMe, type ExportPorts } from './index.ts';

const PAGE = 1000;
export const EXPORT_READ_TIMEOUT_MS = 60_000;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function claim(token: string, name: string): string {
  const part = token.split('.')[1];
  if (!part) return '';
  try {
    const json: unknown = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=')));
    const v = isRecord(json) ? json[name] : undefined;
    return typeof v === 'string' ? v : '';
  } catch { return ''; }
}

/** An async iterable over a response body, one chunk at a time (back pressure: the next chunk is read when the last was taken). */
export async function* bodyChunks(res: Pick<Response, 'body'>): AsyncGenerator<Uint8Array> {
  const reader = res.body?.getReader();
  if (!reader) return;
  try {
    for (;;) { const r = await reader.read(); if (r.done) return; yield r.value; }
  } finally { reader.releaseLock?.(); }
}

/** Gets one signed link for a stored file, or null when there is none to give. The default asks `sign-download`; a bulk function can replace it without touching the export or the screens. */
export type SignLink = (documentId: string, ctx: { base: string; token: string; publishableKey: string; fetchFn: typeof fetch; /** The ids still to come, this one first, in the order they will be asked for. */ upcoming: string[] }) => Promise<string | null>;

/** The owner's family export (backend `sign-export`, security design of S4-9): POST `{ document_ids }` (1 to 25), answer `{ links: [{ document_id, url }], expires_in }`. Ids the server will not sign are
 *  simply absent, so they are listed as missing. A batch is signed just before its files are downloaded, and only after `record_export()` succeeded (runExport records first). If the function is not
 *  there (404) or storage is not configured (503) the export fails closed with `unavailable`: there is no fallback to `sign-download` (its cap and `view` entries are what `sign-export` replaces). */
export const SIGN_EXPORT_BATCH = 10;
export function createSignExport(): SignLink {
  const links = new Map<string, string>();
  const tried = new Set<string>();
  return async (documentId, ctx) => {
    const have = links.get(documentId);
    if (have) { links.delete(documentId); return have; }
    if (tried.has(documentId)) return null;
    const ids = ctx.upcoming.filter((id) => !tried.has(id)).slice(0, SIGN_EXPORT_BATCH);
    if (!ids.includes(documentId)) ids.unshift(documentId);
    for (const id of ids) tried.add(id);
    const res = await ctx.fetchFn(`${ctx.base}/functions/v1/sign-export`, {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify({ document_ids: ids }),
      headers: { apikey: ctx.publishableKey, authorization: `Bearer ${ctx.token}`, 'content-type': 'application/json' },
    });
    if (res.status === 404 || res.status === 503) throw new ExportError('unavailable');
    if (res.status === 401) throw new ExportError('failed');
    if (!res.ok) { for (const id of ids) if (id !== documentId) tried.delete(id); return null; }
    const body: unknown = await res.json().catch(() => null);
    const list = isRecord(body) && Array.isArray(body.links) ? body.links : [];
    for (const l of list) if (isRecord(l) && typeof l.document_id === 'string' && typeof l.url === 'string') links.set(l.document_id, l.url);
    const mine = links.get(documentId) ?? null;
    links.delete(documentId);
    return mine;
  };
}

const signDownload: SignLink = async (documentId, { base, token, publishableKey, fetchFn }) => {
  const res = await fetchFn(`${base}/functions/v1/sign-download`, {
    method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify({ document_id: documentId }),
    headers: { apikey: publishableKey, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  });
  if (res.status === 401) throw new ExportError('failed');
  if (!res.ok) return null;
  const body: unknown = await res.json().catch(() => null);
  return isRecord(body) && typeof body.url === 'string' ? body.url : null;
};

/** `signal`: ends every request of this export, a download included (a download has no time limit), so that Stop leaves nothing running. */
export function createExportSource(o: BackendOptions, getToken: () => Promise<string | null>, signLink: SignLink = signDownload, signal?: AbortSignal): Pick<ExportPorts, 'source' | 'openFile'> & { lastFamilyExport(): Promise<string | null | undefined> } {
  let end = o.url.length;
  while (end > 0 && o.url.charCodeAt(end - 1) === 47) end--;
  const base = o.url.slice(0, end);
  // an export reads whole tables, up to 1000 rows a request, and nothing on a screen is blocked by one: it waits longer than a screen's read
  const limited = apiFetch({ fetchFn: o.fetchFn, readTimeoutMs: o.readTimeoutMs ?? EXPORT_READ_TIMEOUT_MS });
  const doFetch: typeof fetch = signal ? (input, init) => limited(input, { ...init, signal }) : limited;
  let order: { id: string; profile: unknown }[] = [];
  let withdrawn: ReadonlySet<unknown> = new Set();
  // a session that ended is a failed export, never a report listed as missing
  const token = async () => { const t = await getToken(); if (!t) throw new ExportError('failed'); return t; };
  const headers = (t: string) => ({ apikey: o.publishableKey, authorization: `Bearer ${t}` });

  /** Every row of a table as the account may read it, a page at a time. */
  async function rows(query: string): Promise<Record<string, unknown>[]> {
    const t = await token();
    const all: Record<string, unknown>[] = [];
    for (let from = 0; ; from += PAGE) {
      const res = await doFetch(`${base}/rest/v1/${query}`, {
        method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { ...headers(t), range: `${from}-${from + PAGE - 1}`, 'range-unit': 'items' },
      });
      if (!res.ok) throw new Error('read_failed');
      const page: unknown = await res.json();
      if (!Array.isArray(page)) throw new Error('read_failed');
      all.push(...page.filter(isRecord));
      if (page.length < PAGE) return all;
    }
  }

  return {
    source: {
      async me(): Promise<ExportMe> {
        const t = await token();
        const id = accountIdFromToken(t) ?? '';
        const [m] = await rows(`memberships?select=account_id,group_id,role,own_profile_id&account_id=eq.${encodeURIComponent(id)}`);
        const [a] = await rows(`accounts?select=display_name&id=eq.${encodeURIComponent(id)}`);
        if (!m || typeof m.role !== 'string' || typeof m.group_id !== 'string') throw new Error('no_membership');
        return { accountId: id, role: m.role, groupId: m.group_id, ownProfileId: typeof m.own_profile_id === 'string' ? m.own_profile_id : null, displayName: typeof a?.display_name === 'string' ? a.display_name : '', email: claim(t, 'email') };
      },
      profiles: async () => (await rows('profiles?select=*&order=id')) as never,
      documents: async () => {
        const all = await rows('documents?select=*&order=id');
        order = all.filter((d) => !d['deleted_at'] && d['status'] !== 'uploading' && typeof d['id'] === 'string').map((d) => ({ id: d['id'] as string, profile: d['profile_id'] }));
        return all as never;
      },
      labValues: async () => (await rows('lab_values?select=*&order=id')) as never,
      activity: async () => (await rows('activity_log?select=*&order=at.desc,id')) as never,
      /** The columns `runExport` writes and no others: not who made or saved the card. The database shows the cards of the profiles the account can read. */
      emergencyCards: async () => (await rows('emergency_cards?select=profile_id,blood_group,allergies,conditions,medicines,contact_name,contact_relationship,contact_phone,contact_told_at,updated_at&order=profile_id')) as never,
      changeHistory: async () => (await rows('change_history?select=*&order=at.desc,id')) as never,
      /** `list-withdrawn-profiles` (STORY-101). An answer that cannot be read in full is a failed export, never "nobody is withdrawn" (OD-049). */
      async withdrawnProfiles(): Promise<string[]> {
        const res = await doFetch(`${base}/functions/v1/list-withdrawn-profiles`, {
          method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: '{}', headers: { ...headers(await token()), 'content-type': 'application/json' },
        });
        if (!res.ok) throw new Error('read_failed');
        const body: unknown = await res.json();
        const list = isRecord(body) && Array.isArray(body.profiles) ? body.profiles.map((x: unknown) => (isRecord(x) ? x.profile_id : undefined)) : [undefined];
        if (!list.every((id): id is string => typeof id === 'string' && id !== '')) throw new Error('read_failed');
        withdrawn = new Set(list);
        return list;
      },
      /** A signed link for one stored file, or null when the server has none to give (not found, rate limited, storage unavailable): the file is then listed as missing. */
      async fileLink(documentId: string): Promise<string | null> {
        const at = order.findIndex((d) => d.id === documentId);
        // no link is asked for a file that the export leaves out
        const upcoming = at >= 0 ? order.slice(at).filter((d) => !withdrawn.has(d.profile)).map((d) => d.id) : [documentId];
        return signLink(documentId, { base, token: await token(), publishableKey: o.publishableKey, fetchFn: doFetch, upcoming });
      },
    },
    async openFile(url: string) {
      const res = await doFetch(url, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
      if (!res.ok) throw new Error('download_failed');
      return bodyChunks(res);
    },
    /** When a family export was last saved, as the log shows it (ISO time); null when the log has none (it keeps 12 months); undefined when that could not be read, which is never "none".
     *  An export that was only started (`export`) does not count (STORY-087 AC11). */
    async lastFamilyExport(): Promise<string | null | undefined> {
      try {
        const [r] = await rows('activity_log?select=at&action=eq.export_saved&order=at.desc&limit=1');
        if (!r) return null;
        return typeof r.at === 'string' ? r.at : undefined;
      } catch { return undefined; }
    },
  };
}
