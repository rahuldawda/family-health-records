// STORY-087: the real ports for `runExport`: reads as the signed-in account through the REST API (RLS decides what comes back), a signed link per file from the
// `sign-download` Edge Function (S4-7), and a streamed download of that link. Our own origin and the signed link's origin only; no cookie, no referrer. A network
// failure is a thrown TypeError (the export reads that as "offline"); nothing here logs, and no name, id or value is put in an error.
import { accountIdFromToken } from '../account-id.ts';
import type { BackendOptions } from '../backend-api.ts';
import type { ExportMe, ExportPorts } from './index.ts';

const PAGE = 1000;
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

export function createExportSource(o: BackendOptions, getToken: () => Promise<string | null>): Pick<ExportPorts, 'source' | 'openFile'> & { lastFamilyExport(): Promise<string | null> } {
  let end = o.url.length;
  while (end > 0 && o.url.charCodeAt(end - 1) === 47) end--;
  const base = o.url.slice(0, end);
  const doFetch = o.fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const token = async () => { const t = await getToken(); if (!t) throw new Error('no_session'); return t; };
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
      documents: async () => (await rows('documents?select=*&order=id')) as never,
      labValues: async () => (await rows('lab_values?select=*&order=id')) as never,
      activity: async () => (await rows('activity_log?select=*&order=at.desc,id')) as never,
      /** A signed link for one stored file, or null when the server has none to give (not found, rate limited, storage unavailable): the file is then listed as missing. */
      async fileLink(documentId: string): Promise<string | null> {
        const t = await token();
        const res = await doFetch(`${base}/functions/v1/sign-download`, {
          method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify({ document_id: documentId }), headers: { ...headers(t), 'content-type': 'application/json' },
        });
        if (!res.ok) return null;
        const body: unknown = await res.json().catch(() => null);
        return isRecord(body) && typeof body.url === 'string' ? body.url : null;
      },
    },
    async openFile(url: string) {
      const res = await doFetch(url, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error('download_failed');
      return bodyChunks(res);
    },
    /** When the owner last exported the family, as the log shows it (ISO time), or null. */
    async lastFamilyExport(): Promise<string | null> {
      const [r] = await rows('activity_log?select=at&action=eq.export&order=at.desc&limit=1').catch(() => []);
      return r && typeof r.at === 'string' ? r.at : null;
    },
  };
}
