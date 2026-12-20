// ADR-004 decision 2.6, STORY-063: finish an upload. Body exactly {document_id}; the account is the verified session. The document is read with the caller's JWT (404 if row-level
// security returns nothing), the caller must be allowed to write for its profile (403), and the object is checked in the provider RECORDED ON THE ROW before the row becomes
// `ready`: it must exist, its size must equal `size_bytes`, its type must equal `mime_type`, and its SHA-256 must equal `sha256`. Any difference is 409 {upload_invalid} and the row stays
// `uploading` (the nightly expiry removes it and the object). Objects over COMPLETE_HASH_MAX_BYTES (default 64 MiB) cannot be hashed here and are refused the same way.
// A provider that cannot be reached is 503 {try_again_later}. Idempotent: a `ready` document answers {status:'ready'}. Codes only; nothing is logged.
import { authedPost, fail, isUuid, reply, rpc, strictBody } from '../_shared/authed.ts';
import { asUser, isProvider, link, settings, StorageConfigError } from '../_shared/storage.ts';

const hex = (b: ArrayBuffer): string => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
const HASH_LIMIT = (() => { const v = Deno.env.get('COMPLETE_HASH_MAX_BYTES'); return v && /^[0-9]+$/.test(v) ? Number(v) : 64 * 1024 * 1024; })();

Deno.serve(authedPost(async (_userId, req) => {
  const token = /^Bearer (\S+)$/.exec(req.headers.get('authorization') ?? '')![1]!;
  const body = await strictBody(req, ['document_id']);
  if (!body || !isUuid(body.document_id)) return fail(400, 'bad_request');
  let cfg;
  try { cfg = settings(); } catch (e) { return e instanceof StorageConfigError ? fail(503, 'try_again_later') : fail(500, 'server_error'); }

  const got = await asUser<Array<{ id: string; status: string; sha256: string; mime_type: string; size_bytes: number; storage_provider: string; object_key: string }>>(
    token, 'GET', `documents?id=eq.${body.document_id}&select=id,status,sha256,mime_type,size_bytes,storage_provider,object_key`);
  if (got.code !== null) return fail(500, 'server_error');
  const doc = got.data?.[0];
  if (!doc || !isProvider(doc.storage_provider)) return fail(404, 'not_found');
  const may = await asUser<boolean>(token, 'POST', 'rpc/can_i_write_document', { p_document_id: doc.id });
  if (may.code !== null) return fail(500, 'server_error');
  if (may.data !== true) return fail(403, 'forbidden');
  if (doc.status === 'ready') return reply(200, { status: 'ready' });

  try {
    const head = await fetch(await link(doc.storage_provider, 'HEAD', doc.object_key, cfg.ttl), { method: 'HEAD' });
    if (head.status === 404 || head.status === 403) return fail(409, 'upload_invalid');
    if (!head.ok) return fail(503, 'try_again_later');
    const sizeNow = Number(head.headers.get('content-length'));
    const type = (head.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    if (!Number.isSafeInteger(sizeNow) || sizeNow !== Number(doc.size_bytes) || type !== doc.mime_type || sizeNow > HASH_LIMIT) return fail(409, 'upload_invalid');
    const obj = await fetch(await link(doc.storage_provider, 'GET', doc.object_key, cfg.ttl));
    if (obj.status === 404) return fail(409, 'upload_invalid');
    if (!obj.ok) return fail(503, 'try_again_later');
    const bytes = await obj.arrayBuffer();
    if (bytes.byteLength !== Number(doc.size_bytes) || hex(await crypto.subtle.digest('SHA-256', bytes)) !== doc.sha256) return fail(409, 'upload_invalid');
  } catch (e) {
    return e instanceof StorageConfigError ? fail(503, 'try_again_later') : fail(503, 'try_again_later');
  }

  const done = await rpc<boolean>('mark_upload_ready', { p_document_id: doc.id });
  if (done.error) return fail(500, 'server_error');
  return reply(200, { status: 'ready' });
}));
