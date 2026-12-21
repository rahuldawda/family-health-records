// ADR-004 decision 2.6, STORY-063: finish an upload. Body exactly {document_id}; the account is the verified session. The document is read with the caller's JWT (404 if row-level
// security returns nothing), the caller must be allowed to write for its profile (403), and the object is checked in the provider RECORDED ON THE ROW before the row becomes
// `ready`: it must exist, its size must equal `size_bytes`, its type must equal `mime_type`, and its SHA-256 must equal `sha256`. Any difference is 409 {upload_invalid} and the row stays
// `uploading` (the nightly expiry removes it and the object). The object is hashed as a stream; one over COMPLETE_HASH_MAX_BYTES (default 64 MiB) or the upload cap is refused the same way.
// A provider that cannot be reached is 503 {try_again_later}. Idempotent: a `ready` document answers {status:'ready'}. Codes only; nothing is logged.
import { authedPost, fail, isUuid, reply, rpc, strictBody } from '../_shared/authed.ts';
import { asUser, isProvider, link, settings, StorageConfigError } from '../_shared/storage.ts';
import { withErrorBoundary } from '../_shared/errors.ts';
import { hashStream, type Digest } from '../_shared/stream-hash.ts';
// Incremental SHA-256 (`_shared/sha256.ts`, checked against node's crypto in the tests): `update` takes one chunk at a time, so the object is never held whole in memory.
// Nothing is downloaded at function start: node:crypto pulls @types/node and jsr:@std/crypto pulls jsr.io, and neither is reachable from every build host.
import { Sha256 } from '../_shared/sha256.ts';

const sha256: Digest = async (chunks) => { const h = new Sha256(); for await (const c of chunks) h.update(c); return h.digest(); };

/** The first bytes a file of each allowed type starts with (security review L3). A mismatch is the same 409 as a wrong hash. */
function startsLike(mime: string, b: Uint8Array): boolean {
  const at = (off: number, sig: number[]): boolean => sig.every((v, i) => b[off + i] === v);
  switch (mime) {
    case 'application/pdf': return at(0, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    case 'image/jpeg': return at(0, [0xff, 0xd8, 0xff]);
    case 'image/png': return at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'image/webp': return at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50]); // RIFF....WEBP
    default: return false;
  }
}

Deno.serve(withErrorBoundary(authedPost(async (_userId, req) => {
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
  // only the uploader or the owner may finish an upload (security review L1); anyone else who can see the document gets 403
  const may = await asUser<boolean>(token, 'POST', 'rpc/can_i_complete_upload', { p_document_id: doc.id });
  if (may.code !== null) return fail(500, 'server_error');
  if (may.data !== true) return fail(403, 'forbidden');
  if (doc.status === 'ready') return reply(200, { status: 'ready' });

  try {
    const head = await fetch(await link(doc.storage_provider, 'HEAD', doc.object_key, cfg.ttl), { method: 'HEAD' });
    if (head.status === 404) return fail(409, 'upload_invalid');
    if (!head.ok) return fail(503, 'try_again_later'); // a refusal by the provider (403: credentials, clock) is our problem, not a bad file (security review I6)
    const sizeNow = Number(head.headers.get('content-length'));
    const type = (head.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    if (!Number.isSafeInteger(sizeNow) || sizeNow !== Number(doc.size_bytes) || type !== doc.mime_type || sizeNow > cfg.hashLimitBytes) return fail(409, 'upload_invalid');
    const obj = await fetch(await link(doc.storage_provider, 'GET', doc.object_key, cfg.ttl));
    if (obj.status === 404) return fail(409, 'upload_invalid');
    if (!obj.ok) return fail(503, 'try_again_later');
    if (Number(obj.headers.get('content-length')) !== sizeNow) return fail(409, 'upload_invalid'); // checked before the body is read (security review I5)
    // streamed: the bytes are hashed chunk by chunk and the read stops past the cap or the recorded size (so the memory used does not depend on the file's size)
    const h = await hashStream(obj.body, { maxBytes: cfg.maxUploadBytes, expectedBytes: Number(doc.size_bytes) }, sha256);
    if (!h.ok || !startsLike(doc.mime_type, h.head) || h.hex !== doc.sha256) return fail(409, 'upload_invalid');
  } catch {
    return fail(503, 'try_again_later');
  }

  const done = await rpc<boolean>('mark_upload_ready', { p_document_id: doc.id });
  if (done.error) return fail(500, 'server_error');
  if (done.data !== true) {
    // nothing changed: either it became ready a moment ago, or the nightly expiry window has closed (security review L2)
    const again = await asUser<Array<{ status: string }>>(token, 'GET', `documents?id=eq.${doc.id}&select=status`);
    return again.data?.[0]?.status === 'ready' ? reply(200, { status: 'ready' }) : fail(409, 'upload_invalid');
  }
  return reply(200, { status: 'ready' });
})));
