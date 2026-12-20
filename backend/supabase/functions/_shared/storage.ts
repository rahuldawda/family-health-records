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
  /** The largest file create-upload accepts, if the owner has set one (S4-Q6 is undecided: unset means no cap). */
  maxUploadBytes: number | null;
}

const DIGITS = /^[0-9]+$/;

export function settings(): StorageSettings {
  const ttlRaw = env('SIGNED_URL_TTL_SECONDS') ?? '300';
  const ttl = DIGITS.test(ttlRaw) ? Number(ttlRaw) : Number.NaN;
  if (!Number.isSafeInteger(ttl) || ttl < 1 || ttl > 300) throw new StorageConfigError('ttl');
  const th = env('R2_ROUTING_THRESHOLD_BYTES');
  const thresholdBytes = th !== undefined && DIGITS.test(th) ? Number(th) : Number.NaN;
  if (!Number.isSafeInteger(thresholdBytes)) throw new StorageConfigError('threshold');
  const mx = env('MAX_UPLOAD_BYTES');
  let maxUploadBytes: number | null = null;
  if (mx !== undefined) {
    if (!DIGITS.test(mx) || !Number.isSafeInteger(Number(mx)) || Number(mx) < 1) throw new StorageConfigError('max');
    maxUploadBytes = Number(mx);
  }
  return { ttl, thresholdBytes, maxUploadBytes };
}

interface Target { scheme: 'https' | 'http'; host: string; bucket: string; region: string; accessKeyId: string; secretAccessKey: string }

function endpoint(raw: string): { scheme: 'https' | 'http'; host: string } {
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  const u = new URL(withScheme);
  return { scheme: u.protocol === 'http:' ? 'http' : 'https', host: u.host };
}

/** The bucket, endpoint and keys of a provider, from the Edge Function secrets of ADR-004 decision 7. Path-style addressing for both: one code path, and the CI emulator needs it. */
function target(p: Provider): Target {
  const need = (n: string): string => { const v = env(n); if (!v) throw new StorageConfigError('missing'); return v; };
  if (p === 'r2') {
    const e = env('R2_S3_ENDPOINT') ?? `https://${need('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`; // R2_S3_ENDPOINT: the CI emulator only
    return { ...endpoint(e), bucket: need('R2_BUCKET'), region: env('R2_REGION') ?? 'auto', accessKeyId: need('R2_ACCESS_KEY_ID'), secretAccessKey: need('R2_SECRET_ACCESS_KEY') };
  }
  return { ...endpoint(need('B2_S3_ENDPOINT')), bucket: need('B2_DOCS_BUCKET'), region: need('B2_REGION'), accessKeyId: need('B2_DOCS_KEY_ID'), secretAccessKey: need('B2_DOCS_APPLICATION_KEY') };
}

/** One presigned URL for an object. The object key is the random `documents.object_key`; nothing about the file is in the URL. */
export async function link(p: Provider, method: 'GET' | 'PUT' | 'HEAD' | 'DELETE', objectKey: string, ttl: number, query?: Record<string, string>): Promise<string> {
  const t = target(p);
  return await presign({
    method, scheme: t.scheme, host: t.host, path: `/${t.bucket}/${objectKey}`, region: t.region,
    accessKeyId: t.accessKeyId, secretAccessKey: t.secretAccessKey, expires: ttl, now: new Date(), query,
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

export interface UserResult<T> { status: number; data: T | null; code: string | null }

/** A PostgREST request made with the caller's bearer token. `code` is the database error code (SQLSTATE or our fixed word), never a message with row data. */
export async function asUser<T>(token: string, method: 'GET' | 'POST', path: string, body?: unknown, prefer?: string): Promise<UserResult<T>> {
  const res = await fetch(`${baseUrl()}/rest/v1/${path}`, {
    method,
    headers: { apikey: anonKey(), authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(prefer ? { prefer } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: unknown = null;
  try { parsed = text === '' ? null : JSON.parse(text); } catch { parsed = null; }
  if (!res.ok) {
    const e = (parsed ?? {}) as { code?: unknown; message?: unknown };
    // our own functions raise P0001 with the fixed word as the message; for every other error only the SQLSTATE is kept
    const code = e.code === 'P0001' && typeof e.message === 'string' ? e.message : typeof e.code === 'string' ? e.code : 'unknown';
    return { status: res.status, data: null, code };
  }
  return { status: res.status, data: parsed as T, code: null };
}

export const extensionFor = (mime: string): string =>
  ({ 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as Record<string, string>)[mime] ?? 'bin';
