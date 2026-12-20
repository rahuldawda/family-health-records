// STORY-087 AC7, AC9; SR-17, SR-21: signed download links for the owner's "Export everything I can see", in bulk. Body exactly {document_ids: [1 to 25 uuids]}, POST only, ids never in the URL.
// Rules (security design of 20 Dec 2026, docs/testing/s4/S4-9-sign.md):
//   - the caller is the owner of their family (403 not_allowed otherwise) and has an `export` entry of their own younger than 60 minutes (the window opened by record_export(); 403 export_not_started);
//   - at most three such entries in the last hour (429 rate_limited), and in one window at most 2 x the family's eligible documents + 25 links (429), counted in rate_limit_hits as links signed;
//   - eligible = read as the caller (row-level security), `ready`, not in the Trash, encryption_version 0; ineligible and unknown ids are left out with no reason (200 and a shorter list);
//   - a link is a presigned GET for the provider recorded on the row, SIGNED_URL_TTL_SECONDS (at most 300), generic file name, host the only signed header;
//   - no `view` entry and no entry of any kind per link: the one `export` entry stands for the export. The function log has `export.sign` with a count and `export_not_started`, nothing else.
import { authedPost, fail, isUuid, reply, strictBody } from '../_shared/authed.ts';
import { log } from '../_shared/log.ts';
import { asUser, extensionFor, isProvider, link, settings, StorageConfigError } from '../_shared/storage.ts';

const WINDOW_MINUTES = 60;
const MAX_WINDOWS_PER_HOUR = 3;
const MAX_IDS = 25;

const hex = (b: ArrayBuffer): string => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');

/** The window counter row, read and written with the service role (rate_limit_hits is service-role only). The key is a hash of the window's entry id; nothing in it identifies a person or a document. */
async function counter(method: 'GET' | 'POST', entryId: string, windowStart: string, hits?: number): Promise<number | null> {
  const url = Deno.env.get('SUPABASE_URL')?.replace(/\/+$/, '');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return null;
  const keyHash = `\\x${hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`sign_export:${entryId}`)))}`;
  const headers = { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' };
  if (method === 'GET') {
    const res = await fetch(`${url}/rest/v1/rate_limit_hits?key_hash=eq.${encodeURIComponent(keyHash)}&window_start=eq.${encodeURIComponent(windowStart)}&select=hits`, { headers });
    if (!res.ok) return null;
    const rows = (await res.json().catch(() => null)) as Array<{ hits: number }> | null;
    return Array.isArray(rows) ? (rows[0]?.hits ?? 0) : null;
  }
  const res = await fetch(`${url}/rest/v1/rate_limit_hits`, {
    method: 'POST', headers: { ...headers, prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ key_hash: keyHash, window_start: windowStart, hits }),
  });
  return res.ok ? (hits ?? 0) : null;
}

Deno.serve(authedPost(async (userId, req) => {
  const token = /^Bearer (\S+)$/.exec(req.headers.get('authorization') ?? '')![1]!;
  if (new URL(req.url).search !== '') return fail(400, 'bad_request'); // nothing travels in the URL
  const body = await strictBody(req, ['document_ids']);
  const raw = body?.document_ids;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_IDS || !raw.every(isUuid)) return fail(400, 'bad_request');
  const ids = [...new Set(raw as string[])];
  let cfg;
  try { cfg = settings(); } catch (e) { return e instanceof StorageConfigError ? fail(503, 'try_again_later') : fail(500, 'server_error'); }

  // owner of the family: the caller's own membership row, read as the caller
  const me = await asUser<Array<{ role: string }>>(token, 'GET', `memberships?account_id=eq.${userId}&select=role`);
  if (me.code !== null) return fail(500, 'server_error');
  if (me.data?.[0]?.role !== 'owner') return fail(403, 'not_allowed');

  // the window: the caller's own `export` entries of the last 60 minutes, newest first
  const since = encodeURIComponent(new Date(Date.now() - WINDOW_MINUTES * 60_000).toISOString());
  const entries = await asUser<Array<{ id: string; at: string }>>(token, 'GET', `activity_log?action=eq.export&actor_account_id=eq.${userId}&at=gte.${since}&select=id,at&order=at.desc`);
  if (entries.code !== null || !entries.data) return fail(500, 'server_error');
  if (entries.data.length === 0) { log('export_not_started'); return fail(403, 'export_not_started'); }
  if (entries.data.length > MAX_WINDOWS_PER_HOUR) return fail(429, 'rate_limited');
  const win = entries.data[0]!;

  // eligible, as the caller: ready, not trashed, not encrypted
  const eligible = 'status=eq.ready&deleted_at=is.null&encryption_version=eq.0';
  const docs = await asUser<Array<{ id: string; mime_type: string; storage_provider: string; object_key: string }>>(
    token, 'GET', `documents?id=in.(${ids.join(',')})&${eligible}&select=id,mime_type,storage_provider,object_key`);
  if (docs.code !== null || !docs.data) return fail(500, 'server_error');

  // the cap for this window: 2 x the documents that were eligible when the window opened + 25 (a file uploaded after the export began is not part of it)
  const opened = await asUser<Array<{ id: string }>>(token, 'GET', `documents?${eligible}&created_at=lte.${encodeURIComponent(win.at)}&select=id`);
  if (opened.code !== null || !opened.data) return fail(500, 'server_error');
  const cap = 2 * opened.data.length + 25;
  const used = await counter('GET', win.id, win.at);
  if (used === null) return fail(503, 'try_again_later');
  const next = used + docs.data.length;
  if (next > cap) return fail(429, 'rate_limited');

  let links: Array<{ document_id: string; url: string }>;
  try {
    links = await Promise.all(docs.data.filter((d) => isProvider(d.storage_provider)).map(async (d) => ({
      document_id: d.id,
      url: await link(d.storage_provider as 'r2' | 'b2', 'GET', d.object_key, cfg.ttl, {
        'response-content-disposition': `attachment; filename="document.${extensionFor(d.mime_type)}"`,
        'response-content-type': d.mime_type,
      }),
    })));
  } catch (e) { return e instanceof StorageConfigError ? fail(503, 'try_again_later') : fail(500, 'server_error'); }
  if (links.length > 0 && (await counter('POST', win.id, win.at, used + links.length)) === null) return fail(503, 'try_again_later');
  log('export.sign', { count: links.length });
  return reply(200, { links, expires_in: cfg.ttl });
}));
