// Stand-in OpenID Connect provider for CI (OD-019). It plays the part of Google in every automated
// sign-in test: it mints RS256 ID tokens and publishes the matching JWKS and discovery document.
// It never contacts Google and holds no real credential: the key pair is generated at start-up and
// lives only in this process. Test-only: nothing in a production build or deploy workflow may start it
// or point at it (guarded by ops/test/STORY-085.standin-not-in-prod.test.ts).
//
// Run:  node e2e/support/standin-oidc.ts            (CI, listens on $STANDIN_HOST:$STANDIN_PORT, default 127.0.0.1:54990; set
//       STANDIN_HOST=0.0.0.0 only where a container must reach it, never on a shared host)
// Use:  import { startStandIn } from './standin-oidc.ts'  (self-test, ports of 0 pick a free port)
import { createHash, createSign, generateKeyPairSync, randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export const STANDIN_CLIENT_ID = 'fhr-standin-client';

export interface Identity { email: string; name: string; sub: string }
// Fixed synthetic people. example.test is a reserved test domain: no real mailbox.
export const IDENTITIES: Record<string, Identity> = {
  owner: { email: 'owner@example.test', name: 'Olive Owner', sub: 'standin-sub-owner' },
  sister: { email: 'sister@example.test', name: 'Sita Sister', sub: 'standin-sub-sister' },
  brother: { email: 'brother@example.test', name: 'Bhanu Brother', sub: 'standin-sub-brother' },
  stranger: { email: 'stranger@example.test', name: 'Sam Stranger', sub: 'standin-sub-stranger' },
};

export interface MintOptions {
  email: string;
  name?: string;
  sub?: string;
  aud?: string;
  iss?: string;
  nonce?: string;
  emailVerified?: boolean;
  /** Seconds until expiry from now. Negative means already expired. Default 3600. */
  ttlSeconds?: number;
  /** Corrupt the signature (the token must then fail verification). */
  badSignature?: boolean;
  /** Leave the `email` claim out of the token (a Google token for an account with no email). */
  omitEmail?: boolean;
  /** Leave the `nonce` claim out even though `nonce` was given elsewhere. */
  omitNonce?: boolean;
}

export interface StandIn {
  /** Issuer URL as the tests (host side) see it. */
  issuer: string;
  jwksUrl: string;
  url: string;
  mint(o: MintOptions): Promise<string>;
  stop(): Promise<void>;
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');
const readBody = async (req: IncomingMessage): Promise<string> => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString('utf8');
};

export async function startStandIn(o: { port?: number; host?: string; issuer?: string } = {}): Promise<StandIn> {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'standin-1', use: 'sig', alg: 'RS256' };
  let currentIdentity = 'owner';
  let issuer = o.issuer ?? '';

  const sign = (opts: MintOptions): string => {
    const now = Math.floor(Date.now() / 1000);
    const payload: Record<string, unknown> = {
      iss: opts.iss ?? issuer,
      aud: opts.aud ?? STANDIN_CLIENT_ID,
      sub: opts.sub ?? `standin-${createHash('sha256').update(opts.email).digest('hex').slice(0, 16)}`,
      email: opts.email,
      email_verified: opts.emailVerified ?? true,
      name: opts.name ?? opts.email.split('@')[0],
      iat: now,
      exp: now + (opts.ttlSeconds ?? 3600),
      jti: randomUUID(),
    };
    // The nonce claim is whatever the caller gives, as Google puts in whatever the app asked for. Supabase Auth expects sha256hex(raw nonce)
    // here, so callers pass the hash (see flow.ts idToken).
    if (opts.nonce !== undefined && !opts.omitNonce) payload.nonce = opts.nonce;
    if (opts.omitEmail) { delete payload.email; delete payload.email_verified; }
    const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'standin-1' }));
    const body = b64url(JSON.stringify(payload));
    const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(privateKey);
    if (opts.badSignature) sig[sig.length - 1] = (sig[sig.length - 1] ?? 0) ^ 0xff;
    return `${head}.${body}.${b64url(sig)}`;
  };

  const send = (res: import('node:http').ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  const server: Server = createServer(async (req, res) => {
    try {
      const u = new URL(req.url ?? '/', 'http://localhost');
      if (req.method === 'GET' && u.pathname === '/.well-known/openid-configuration')
        return send(res, 200, { issuer, jwks_uri: `${issuer}/jwks.json`, id_token_signing_alg_values_supported: ['RS256'], subject_types_supported: ['public'] });
      if (req.method === 'GET' && u.pathname === '/jwks.json') return send(res, 200, { keys: [jwk] });
      if (req.method === 'POST' && u.pathname === '/mint') return send(res, 200, { id_token: sign(JSON.parse(await readBody(req)) as MintOptions) });
      // Used by the Android and web test builds in place of Google's account chooser.
      if (req.method === 'POST' && u.pathname === '/__identity') {
        const name = (JSON.parse(await readBody(req)) as { name: string }).name;
        if (name !== 'cancel' && !IDENTITIES[name]) return send(res, 400, { error: 'unknown_identity' });
        currentIdentity = name;
        return send(res, 200, { ok: true });
      }
      if (req.method === 'GET' && u.pathname === '/token') {
        const who = u.searchParams.get('identity') ?? currentIdentity;
        if (who === 'cancel') return send(res, 400, { error: 'cancelled' });
        const id = IDENTITIES[who];
        if (!id) return send(res, 400, { error: 'unknown_identity' });
        const nonce = u.searchParams.get('nonce') ?? undefined;
        return send(res, 200, { id_token: sign({ email: id.email, name: id.name, sub: id.sub, nonce }) });
      }
      send(res, 404, { error: 'not_found' });
    } catch {
      send(res, 400, { error: 'bad_request' });
    }
  });

  await new Promise<void>((ok) => server.listen(o.port ?? 0, o.host ?? '127.0.0.1', ok));
  const port = (server.address() as AddressInfo).port;
  if (!issuer) issuer = `http://127.0.0.1:${port}`;
  return {
    issuer,
    jwksUrl: `${issuer}/jwks.json`,
    url: `http://127.0.0.1:${port}`,
    mint: async (m) => sign(m),
    stop: () => new Promise<void>((ok) => { server.close(() => ok()); server.closeAllConnections?.(); }),
  };
}

/** Mint through a running stand-in over HTTP (what the integration and e2e tests use). */
export async function mintViaHttp(baseUrl: string, o: MintOptions): Promise<string> {
  const res = await fetch(`${baseUrl}/mint`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) });
  if (!res.ok) throw new Error(`stand-in mint failed: ${res.status}`);
  return ((await res.json()) as { id_token: string }).id_token;
}

if (import.meta.main) {
  const port = Number(process.env.STANDIN_PORT ?? 54990);
  const s = await startStandIn({ port, host: process.env.STANDIN_HOST ?? '127.0.0.1', issuer: process.env.STANDIN_ISSUER });
  console.log(`standin-oidc listening on ${port} issuer ${s.issuer}`);
}
