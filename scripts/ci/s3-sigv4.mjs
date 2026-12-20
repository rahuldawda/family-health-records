// Minimal AWS Signature Version 4 for the S3 stand-in (scripts/ci/minio.sh): header signing (create a bucket) and query presigning.
// No dependency, no network except what the `create-bucket` command asks for. Tested against the AWS documentation's vectors (s3-sigv4.test.mjs).
//   node scripts/ci/s3-sigv4.mjs create-bucket <endpoint> <bucket>          needs S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY in the environment
//   node scripts/ci/s3-sigv4.mjs presign <GET|PUT> <endpoint> <bucket> <key> [seconds]
// Path-style URLs only (http://host:port/bucket/key), region from S3_REGION (default us-east-1).
import { createHash, createHmac } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
const sha256hex = (data) => createHash('sha256').update(data).digest('hex');
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const encPath = (p) => p.split('/').map(enc).join('/');
const amzDate = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const signingKey = (secret, day, region) => hmac(hmac(hmac(hmac(`AWS4${secret}`, day), region), 's3'), 'aws4_request');
const canonicalQuery = (params) => [...params].map(([k, v]) => [enc(k), enc(v)]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('&');

/** Headers (with Authorization) for a request signed in the header. `headers` are extra headers to sign (host is added). */
export function signHeaders({ method, url, region = 'us-east-1', accessKey, secretKey, now = new Date(), headers = {}, body = '' }) {
  const u = new URL(url);
  const date = amzDate(now), day = date.slice(0, 8), payload = sha256hex(body);
  const h = { ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v).trim()])), host: u.host, 'x-amz-content-sha256': payload, 'x-amz-date': date };
  const names = Object.keys(h).sort();
  const canonical = [method, encPath(decodeURIComponent(u.pathname)), canonicalQuery(u.searchParams), ...names.map((n) => `${n}:${h[n]}`), '', names.join(';'), payload].join('\n');
  const scope = `${day}/${region}/s3/aws4_request`;
  const sts = ['AWS4-HMAC-SHA256', date, scope, sha256hex(canonical)].join('\n');
  const signature = createHmac('sha256', signingKey(secretKey, day, region)).update(sts).digest('hex');
  return { ...h, authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}` };
}

/** A presigned URL (signature in the query string, only the host header signed, payload UNSIGNED-PAYLOAD). */
export function presign({ method, url, region = 'us-east-1', accessKey, secretKey, now = new Date(), expires = 300 }) {
  const u = new URL(url);
  const date = amzDate(now), day = date.slice(0, 8), scope = `${day}/${region}/s3/aws4_request`;
  const params = new URLSearchParams(u.searchParams);
  params.set('X-Amz-Algorithm', 'AWS4-HMAC-SHA256');
  params.set('X-Amz-Credential', `${accessKey}/${scope}`);
  params.set('X-Amz-Date', date);
  params.set('X-Amz-Expires', String(expires));
  params.set('X-Amz-SignedHeaders', 'host');
  const query = canonicalQuery(params);
  const canonical = [method, encPath(decodeURIComponent(u.pathname)), query, `host:${u.host}`, '', 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const sts = ['AWS4-HMAC-SHA256', date, scope, sha256hex(canonical)].join('\n');
  const signature = createHmac('sha256', signingKey(secretKey, day, region)).update(sts).digest('hex');
  return `${u.origin}${u.pathname}?${query}&X-Amz-Signature=${signature}`;
}

async function main(argv) {
  const [cmd, ...a] = argv;
  const region = process.env.S3_REGION || 'us-east-1';
  const accessKey = process.env.S3_ACCESS_KEY_ID ?? '', secretKey = process.env.S3_SECRET_ACCESS_KEY ?? '';
  if (!accessKey || !secretKey) throw new Error('S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be set');
  if (cmd === 'create-bucket') {
    const [endpoint, bucket] = a;
    const url = `${endpoint.replace(/\/+$/, '')}/${bucket}`;
    const res = await fetch(url, { method: 'PUT', headers: signHeaders({ method: 'PUT', url, region, accessKey, secretKey }) });
    const text = await res.text();
    if (res.ok || text.includes('BucketAlreadyOwnedByYou')) { console.log(`bucket ${bucket}: ready (HTTP ${res.status})`); return 0; }
    console.error(`bucket ${bucket}: HTTP ${res.status} ${text.slice(0, 200)}`);
    return 1;
  }
  if (cmd === 'presign') {
    const [method, endpoint, bucket, key, seconds] = a;
    console.log(presign({ method, url: `${endpoint.replace(/\/+$/, '')}/${bucket}/${key}`, region, accessKey, secretKey, expires: Number(seconds ?? 300) }));
    return 0;
  }
  console.error('usage: s3-sigv4.mjs create-bucket <endpoint> <bucket> | presign <GET|PUT> <endpoint> <bucket> <key> [seconds]');
  return 2;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(`s3-sigv4: ${e.message}`); process.exit(1); });
