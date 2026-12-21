// ADR-004 decision 2, STORY-063 AC3-AC7, STORY-099 AC1-AC2: start an upload. Body exactly {profile_id, size, sha256, source_sha256, mime}; the account is the verified session.
// Runs with the caller's JWT, so row-level security decides who may add a document for the profile: a profile the caller cannot read is 404 {not_found}; one they can read
// but may not write for is 403 {forbidden}. Picks the provider (R2 while bytes in use + this file <= the threshold, else B2), inserts the `uploading` row as the caller (a trigger
// sets the uploader and a random object key), and answers {document_id, url, expires_in, headers, duplicate}: a presigned PUT valid for SIGNED_URL_TTL_SECONDS (at most 300) that signs the exact length and the type, so the link can store nothing else; the client sends `headers`.
// `duplicate` is true when the profile already has a document with the same file or the same original (REQ-006); the app decides whether to go on. Codes only; nothing is logged.
import { authedPost, fail, isUuid, reply, rpc, strictBody } from '../_shared/authed.ts';
import { asUser, link, settings, StorageConfigError, type Provider } from '../_shared/storage.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

const MIMES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const HEX64 = /^[0-9a-f]{64}$/;

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const token = /^Bearer (\S+)$/.exec(req.headers.get('authorization') ?? '')![1]!;
  const body = await strictBody(req, ['profile_id', 'size', 'sha256', 'source_sha256', 'mime']);
  if (!body || !isUuid(body.profile_id)) return fail(400, 'bad_request');
  const { size, sha256, source_sha256: sourceSha256, mime } = body;
  if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 1 || typeof sha256 !== 'string' || !HEX64.test(sha256) || typeof sourceSha256 !== 'string' || !HEX64.test(sourceSha256)) return fail(400, 'bad_request');
  if (typeof mime !== 'string' || !MIMES.includes(mime)) return fail(400, 'unsupported_type');
  let cfg;
  try { cfg = settings(); } catch (e) { return e instanceof StorageConfigError ? fail(503, 'try_again_later') : fail(500, 'server_error'); }
  if (size > cfg.maxUploadBytes) return fail(400, 'too_large');

  // may the caller see the profile at all? Row-level security answers; an empty answer is 404, so a profile of another family or a hidden one is not revealed
  const seen = await asUser<unknown[]>(token, 'GET', `profiles?id=eq.${body.profile_id}&select=id`);
  if (seen.code !== null) return fail(500, 'server_error');
  if (!seen.data || seen.data.length === 0) return fail(404, 'not_found');

  // the routing measure; if it cannot be read the request fails closed (STORY-099 edge: nothing is written past a free limit silently)
  const used = await rpc<number | string>('storage_bytes_in_use', { p_provider: 'r2' });
  const inUse = Number(used.data);
  if (used.error || !Number.isSafeInteger(inUse) || inUse < 0) return fail(503, 'try_again_later');
  const provider: Provider = inUse + size <= cfg.thresholdBytes ? 'r2' : 'b2';

  const dup = await asUser<unknown[]>(token, 'GET', `documents?profile_id=eq.${body.profile_id}&or=(sha256.eq.${sha256},source_sha256.eq.${sourceSha256})&select=id&limit=1`);
  if (dup.code !== null) return fail(500, 'server_error');

  const ins = await asUser<Array<{ id: string; object_key: string }>>(token, 'POST', 'documents', {
    profile_id: body.profile_id, sha256, source_sha256: sourceSha256, mime_type: mime, size_bytes: size, storage_provider: provider, status: 'uploading',
  }, 'return=representation');
  if (ins.code === '42501') return fail(403, 'forbidden');
  if (ins.code === 'rate_limited') return fail(429, 'rate_limited');
  const row = ins.data?.[0];
  if (ins.code !== null || !row || typeof row.id !== 'string' || typeof row.object_key !== 'string') return fail(500, 'server_error');

  let url: string;
  try { url = await link(provider, 'PUT', row.object_key, cfg.ttl, undefined, { 'content-length': String(size), 'content-type': mime }); } catch (e) { return e instanceof StorageConfigError ? fail(503, 'try_again_later') : fail(500, 'server_error'); }
  void userId;
  return reply(200, { document_id: row.id, url, expires_in: cfg.ttl, headers: { 'content-type': mime }, duplicate: (dup.data?.length ?? 0) > 0 });
})));
