// AWS Signature Version 4 query-string presigning for the S3-compatible APIs of R2, B2 and the local S3 emulator (MinIO) (ADR-004 decision 1: one code path).
// Web Crypto only, no dependency, no Deno API, so a plain vitest run can check it against the AWS documentation's example.
// Nothing here logs. The secret key is used inside signing and never returned.

const enc = new TextEncoder();

const hex = (b: ArrayBuffer): string => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
const sha256Hex = async (s: string): Promise<string> => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

async function hmac(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey('raw', key as ArrayBuffer, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, enc.encode(data));
}

/** RFC 3986 percent-encoding as SigV4 wants it: everything but A-Z a-z 0-9 - _ . ~ is encoded. */
export const uriEncode = (s: string): string => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

export interface PresignInput {
  method: 'GET' | 'PUT' | 'HEAD' | 'DELETE';
  /** 'https' or 'http' (the local S3 emulator). */
  scheme: 'https' | 'http';
  /** Host with the port when it is not the default, exactly as the client will send it. */
  host: string;
  /** Absolute path as the server sees it, not yet encoded, for example /bucket/some-key. */
  path: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Seconds, 1 to 604800. */
  expires: number;
  now: Date;
  /** Headers besides host that the client must send exactly as given (lower-case names), for example content-type. They are signed. */
  headers?: Record<string, string>;
  /** Extra query parameters that are signed, for example response-content-disposition. */
  query?: Record<string, string>;
}

/** A presigned URL. The signed headers (other than host) must be sent by the caller with the values given in `headers`. */
export async function presign(i: PresignInput): Promise<string> {
  if (!Number.isInteger(i.expires) || i.expires < 1 || i.expires > 604800) throw new Error('bad_expiry');
  const amzDate = i.now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const date = amzDate.slice(0, 8);
  const scope = `${date}/${i.region}/s3/aws4_request`;
  const headers: Record<string, string> = { host: i.host };
  for (const [k, v] of Object.entries(i.headers ?? {})) headers[k.toLowerCase()] = v.trim().replace(/\s+/g, ' ');
  const names = Object.keys(headers).sort();
  const signedHeaders = names.join(';');
  const params: Record<string, string> = {
    ...(i.query ?? {}),
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${i.accessKeyId}/${scope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(i.expires),
    'X-Amz-SignedHeaders': signedHeaders,
  };
  const canonicalQuery = Object.entries(params)
    .map(([k, v]) => [uriEncode(k), uriEncode(v)] as const)
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  const canonicalPath = i.path.split('/').map(uriEncode).join('/');
  const canonicalHeaders = names.map((n) => `${n}:${headers[n]}\n`).join('');
  const canonicalRequest = [i.method, canonicalPath, canonicalQuery, canonicalHeaders, signedHeaders, 'UNSIGNED-PAYLOAD'].join('\n');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, await sha256Hex(canonicalRequest)].join('\n');
  let key: ArrayBuffer = await hmac(enc.encode('AWS4' + i.secretAccessKey), date);
  key = await hmac(key, i.region);
  key = await hmac(key, 's3');
  key = await hmac(key, 'aws4_request');
  const signature = hex(await hmac(key, stringToSign));
  return `${i.scheme}://${i.host}${canonicalPath}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}
