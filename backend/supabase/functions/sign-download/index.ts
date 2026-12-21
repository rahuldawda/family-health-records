// ADR-004 decision 5, STORY-063 AC1-AC2, AC6-AC8, STORY-099 AC3, STORY-070 AC2: a download link. Body exactly {document_id}; the account is the verified session.
// The document is read with the caller's JWT: if row-level security returns nothing the answer is 404 {not_found}, never 403, so another family's document is not revealed.
// The link is a presigned GET for the provider recorded on the row, valid for SIGNED_URL_TTL_SECONDS (at most 300), with a generic file name. One `view` entry is written
// for each link issued, ids only; if that write fails the link is still issued (STORY-070 edge case) and nothing with an id is logged. A document still `uploading` has no file to give.
import { authedPost, fail, isUuid, reply, rpc, strictBody } from '../_shared/authed.ts';
import { log } from '../_shared/log.ts';
import { asUser, extensionFor, isProvider, link, settings, StorageConfigError } from '../_shared/storage.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const token = /^Bearer (\S+)$/.exec(req.headers.get('authorization') ?? '')![1]!;
  const body = await strictBody(req, ['document_id']);
  if (!body || !isUuid(body.document_id)) return fail(400, 'bad_request');
  let cfg;
  try { cfg = settings(); } catch (e) { return e instanceof StorageConfigError ? fail(503, 'try_again_later') : fail(500, 'server_error'); }

  const got = await asUser<Array<{ id: string; status: string; deleted_at: string | null; mime_type: string; storage_provider: string; object_key: string }>>(
    token, 'GET', `documents?id=eq.${body.document_id}&select=id,status,deleted_at,mime_type,storage_provider,object_key`);
  if (got.code !== null) return fail(500, 'server_error');
  const doc = got.data?.[0];
  // a document in the trash has no link (team lead, 21 Dec 2026: there is no preview in the Trash screen); it is 404 like any document that is not there
  if (!doc || doc.status !== 'ready' || doc.deleted_at !== null || !isProvider(doc.storage_provider)) return fail(404, 'not_found');

  // 300 links an hour per account (security review M2; THREAT_MODEL F5): each call is an invocation and a log row. Over the limit: 429 and no `view` entry.
  const keyBytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`sign_download:${userId}`)));
  const key = `\\x${Array.from(keyBytes, (x) => x.toString(16).padStart(2, '0')).join('')}`;
  const within = await rpc<boolean>('rate_limit_hit', { p_key_hash: key, p_limit: 300, p_window_seconds: 3600 });
  if (within.error || typeof within.data !== 'boolean') return fail(500, 'server_error');
  if (!within.data) return fail(429, 'rate_limited');

  let url: string;
  try {
    url = await link(doc.storage_provider, 'GET', doc.object_key, cfg.ttl, {
      'response-content-disposition': `attachment; filename="document.${extensionFor(doc.mime_type)}"`,
      'response-content-type': doc.mime_type,
    });
  } catch (e) { return e instanceof StorageConfigError ? fail(503, 'try_again_later') : fail(500, 'server_error'); }

  const logged = await rpc('log_document_view', { p_actor: userId, p_document_id: doc.id });
  // A fixed word only: no ids, no row data (STORY-070 edge case; the view is still served and the failure is counted in the function log).
  if (logged.error) log('view_log_failed');
  return reply(200, { url, expires_in: cfg.ttl });
})));
