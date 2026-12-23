// Storage for documents (ADR-004): the provider interface behind create-upload, complete-upload, sign-download and expire-uploads, and a PostgREST client that runs as the
// CALLER (their JWT), so row-level security decides what they may read and insert. Nothing here logs. An object key, a hash or a signed URL is never written anywhere
// but the response that is meant to carry it. No provider is contacted except by an explicit fetch of a presigned URL made here.
import { presign } from './s3.ts';

export type Provider = 'r2' | 'b2';

const env = (name: string): string | undefined => {
  const v = Deno.env.get(name);
  return v === undefined || v === '' ? undefined : v;
};

/** Thrown when the storage configuration is missing or wrong. Never carries a value. */
export class StorageConfigError extends Error {}

export interface StorageSettings {
  /** Life of every link in seconds, 1 to 300 (SIGNED_URL_TTL_SECONDS; default 300). */
  ttl: number;
  /** R2 routing threshold in bytes. Required: the default lives only in packages/core (STORY-099 AC4), so a function without it fails closed. */
  thresholdBytes: number;
  /** The largest file create-upload accepts: the smaller of MAX_UPLOAD_BYTES (the owner's cap, S4-Q6 undecided, unset means none) and hashLimitBytes. */
  maxUploadBytes: number;
  /** The largest object complete-upload can hash inside an Edge Function: COMPLETE_HASH_MAX_BYTES, never above 64 MiB (security review I5). */
  hashLimitBytes: number;
}

/** The R2 free tier in bytes (ADR-004; checked 19 Dec 2026 at https://developers.cloudflare.com/r2/pricing/): a routing threshold above it would spend money. Mirrors packages/core. */
const R2_FREE_BYTES = 10_000_000_000;
const HASH_LIMIT_CEILING = 64 * 1024 * 1024;

const DIGITS = /^[0-9]+$/;

export function settings(): StorageSettings {
  const ttlRaw = env('SIGNED_URL_TTL_SECONDS') ?? '300';
  const ttl = DIGITS.test(ttlRaw) ? Number(ttlRaw) : Number.NaN;
  if (!Number.isSafeInteger(ttl) || ttl < 1 || ttl > 300) throw new StorageConfigError('ttl');
  const th = env('R2_ROUTING_THRESHOLD_BYTES');
  const thresholdBytes = th !== undefined && DIGITS.test(th) ? Number(th) : Number.NaN;
  if (!Number.isSafeInteger(thresholdBytes) || thresholdBytes > R2_FREE_BYTES) throw new StorageConfigError('threshold');
  const hl = env('COMPLETE_HASH_MAX_BYTES');
  let hashLimitBytes = HASH_LIMIT_CEILING;
  if (hl !== undefined) {
    if (!DIGITS.test(hl) || !Number.isSafeInteger(Number(hl)) || Number(hl) < 1 || Number(hl) > HASH_LIMIT_CEILING) throw new StorageConfigError('hash_limit');
    hashLimitBytes = Number(hl);
  }
  const mx = env('MAX_UPLOAD_BYTES');
  let maxUploadBytes = hashLimitBytes;
  if (mx !== undefined) {
    if (!DIGITS.test(mx) || !Number.isSafeInteger(Number(mx)) || Number(mx) < 1) throw new StorageConfigError('max');
    maxUploadBytes = Math.min(Number(mx), hashLimitBytes);
  }
  return { ttl, thresholdBytes, maxUploadBytes, hashLimitBytes };
}

interface Target { scheme: 'https' | 'http'; host: string; bucket: string; region: string; accessKeyId: string; secretAccessKey: string }

/** True only for the local and CI stacks, whose API URL is plain http. Cleartext endpoints and the R2 endpoint override are allowed only there (security review L4). */
const localStack = (): boolean => (env('SUPABASE_URL') ?? '').toLowerCase().startsWith('http://');

function endpoint(raw: string): { scheme: 'https' | 'http'; host: string } {
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  const u = new URL(withScheme);
  if (u.protocol === 'http:' && !localStack()) throw new StorageConfigError('cleartext');
  return { scheme: u.protocol === 'http:' ? 'http' : 'https', host: u.host };
}

/** The bucket, endpoint and keys of a provider, from the Edge Function secrets of ADR-004 decision 7. Path-style addressing for both: one code path, and the CI emulator needs it. */
function target(p: Provider): Target {
  const need = (n: string): string => { const v = env(n); if (!v) throw new StorageConfigError('missing'); return v; };
  if (p === 'r2') {
    const override = env('R2_S3_ENDPOINT'); // the CI emulator only: refused unless the stack itself is local
    if (override !== undefined && !localStack()) throw new StorageConfigError('override');
    const e = override ?? `https://${need('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`;
    return { ...endpoint(e), bucket: need('R2_BUCKET'), region: env('R2_REGION') ?? 'auto', accessKeyId: need('R2_ACCESS_KEY_ID'), secretAccessKey: need('R2_SECRET_ACCESS_KEY') };
  }
  return { ...endpoint(need('B2_S3_ENDPOINT')), bucket: need('B2_DOCS_BUCKET'), region: need('B2_REGION'), accessKeyId: need('B2_DOCS_KEY_ID'), secretAccessKey: need('B2_DOCS_APPLICATION_KEY') };
}

/** One presigned URL for an object. The object key is the random `documents.object_key`; nothing about the file is in the URL. */
/** `headers` are signed: the client must send exactly these (an upload link signs content-length and content-type, ADR-004 decision 2.5). */
export async function link(p: Provider, method: 'GET' | 'PUT' | 'HEAD' | 'DELETE', objectKey: string, ttl: number, query?: Record<string, string>, headers?: Record<string, string>): Promise<string> {
  const t = target(p);
  return await presign({
    method, scheme: t.scheme, host: t.host, path: `/${t.bucket}/${objectKey}`, region: t.region,
    accessKeyId: t.accessKeyId, secretAccessKey: t.secretAccessKey, expires: ttl, now: new Date(), query, headers,
  });
}

export const isProvider = (v: unknown): v is Provider => v === 'r2' || v === 'b2';

// ---------- the caller's own PostgREST access (row-level security applies)

function anonKey(): string {
  const k = env('SUPABASE_ANON_KEY') ?? env('SUPABASE_PUBLISHABLE_KEY');
  if (!k) throw new StorageConfigError('anon');
  return k;
}
function baseUrl(): string {
  const u = env('SUPABASE_URL');
  if (!u) throw new StorageConfigError('url');
  return u.replace(/\/+$/, '');
}

export interface UserResult<T> { status: number; data: T | null; code: string | null; detail?: string | null }

/** A PostgREST request made with the caller's bearer token. `code` is the database error code (SQLSTATE or our fixed word), never a message with row data. */
export async function asUser<T>(token: string, method: 'GET' | 'POST', path: string, body?: unknown, prefer?: string): Promise<UserResult<T>> {
  const res = await fetch(`${baseUrl()}/rest/v1/${path}`, {
    method,
    headers: { apikey: anonKey(), authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(prefer ? { prefer } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: unknown;
  try { parsed = text === '' ? null : JSON.parse(text); } catch { parsed = null; }
  if (!res.ok) {
    const e = (parsed ?? {}) as { code?: unknown; message?: unknown };
    // our own functions raise P0001 with the fixed word as the message; for every other error only the SQLSTATE is kept
    const code = e.code === 'P0001' && typeof e.message === 'string' ? e.message : typeof e.code === 'string' ? e.code : 'unknown';
    const detail = typeof (parsed as { details?: unknown } | null)?.details === 'string' ? (parsed as { details: string }).details : null;
    return { status: res.status, data: null, code, detail };
  }
  return { status: res.status, data: parsed as T, code: null };
}

export const extensionFor = (mime: string): string =>
  ({ 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as Record<string, string>)[mime] ?? 'bin';

/** The bucket for the deletion tombstones (STORY-088 AC6): the B2 backups bucket, under `tombstones/`. Its own key (write-only is enough); the endpoint and region are the B2 ones. */
export async function tombstoneLink(objectKey: string, ttl: number): Promise<string> {
  const need = (n: string): string => { const v = env(n); if (!v) throw new StorageConfigError('missing'); return v; };
  const e = endpoint(need('B2_S3_ENDPOINT'));
  return await presign({
    method: 'PUT', scheme: e.scheme, host: e.host, path: `/${need('B2_TOMBSTONE_BUCKET')}/${objectKey}`, region: need('B2_REGION'),
    accessKeyId: need('B2_TOMBSTONE_KEY_ID'), secretAccessKey: need('B2_TOMBSTONE_APPLICATION_KEY'), expires: ttl, now: new Date(),
  });
}

/** Stores a tombstone. True only when the bucket took it. */
export async function putTombstone(objectKey: string, body: string): Promise<boolean> {
  const res = await fetch(await tombstoneLink(objectKey, 60), { method: 'PUT', body, headers: { 'content-type': 'application/json' } });
  await res.body?.cancel();
  return res.ok;
}

/** How many rows a read as the caller matches, without reading them (PostgREST caps a list at max_rows, so a length would stop at 1000). Null when the count cannot be read. */
export async function countAsUser(token: string, path: string): Promise<number | null> {
  const res = await fetch(`${baseUrl()}/rest/v1/${path}`, {
    method: 'GET',
    headers: { apikey: anonKey(), authorization: `Bearer ${token}`, prefer: 'count=exact', range: '0-0', 'range-unit': 'items' },
  });
  await res.body?.cancel();
  if (!res.ok) return null;
  const total = /\/(\d+)$/.exec(res.headers.get('content-range') ?? '')?.[1];
  return total === undefined ? null : Number(total);
}
