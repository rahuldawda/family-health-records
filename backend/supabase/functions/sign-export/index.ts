// STORY-087 AC7, AC9; SR-17, SR-21: signed download links for the owner's "Export everything I can see", in bulk. Body exactly {document_ids: [1 to 25 uuids]}, POST only, ids never in the URL.
// Rules (security design of 20 Dec 2026, docs/testing/s4/S4-9-sign.md):
//   - the caller is the owner of their family (403 not_allowed otherwise) and has an `export` entry of their own younger than 60 minutes (the window opened by record_export(); 403 export_not_started);
//   - at most three such entries in the last hour (429 rate_limited), and in one window at most 2 x the family's eligible documents + 25 links (429), taken atomically from rate_limit_hits as links signed (public.rate_limit_take);
//   - eligible = read as the caller (row-level security), `ready`, not in the Trash, encryption_version 0; ineligible and unknown ids are left out with no reason (200 and a shorter list);
//   - a link is a presigned GET for the provider recorded on the row, SIGNED_URL_TTL_SECONDS (at most 300), generic file name, host the only signed header;
//   - no `view` entry and no entry of any kind per link: the one `export` entry stands for the export. The function log has `export.sign` with a count and `export_not_started`, nothing else.
import { authedPost, fail, isUuid, reply, rpc, strictBody } from '../_shared/authed.ts';
import { log } from '../_shared/log.ts';
import { asUser, countAsUser, extensionFor, isProvider, link, settings, StorageConfigError } from '../_shared/storage.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

const WINDOW_MINUTES = 60;
const MAX_WINDOWS_PER_HOUR = 3;
const MAX_IDS = 25;

const hex = (b: ArrayBuffer): string => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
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

  // the cap for this window: 2 x the documents that were eligible when the window opened + 25 (a file uploaded after the export began is not part of it). Counted, not listed: a list stops at max_rows.
  const openedCount = await countAsUser(token, `documents?${eligible}&created_at=lte.${encodeURIComponent(win.at)}&select=id`);
  if (openedCount === null) return fail(500, 'server_error');
  const cap = 2 * openedCount + 25;
  if (docs.data.length > 0) {
    // taken atomically before anything is signed: two calls at once cannot both pass the cap; a refusal changes nothing
    const keyHash = `\\x${hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`sign_export:${win.id}`)))}`;
    const taken = await rpc<boolean>('rate_limit_take', { p_key_hash: keyHash, p_n: docs.data.length, p_limit: cap, p_window_start: win.at });
    if (taken.error || typeof taken.data !== 'boolean') return fail(503, 'try_again_later');
    if (!taken.data) return fail(429, 'rate_limited');
  }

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
  log('export.sign', { count: links.length });
  return reply(200, { links, expires_in: cfg.ttl });
})));
