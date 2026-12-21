// The answer helpers every function shares, with no dependency (no Deno global, no network): the CORS headers, `reply`, `fail` and `preflight`. Responses carry fixed codes only.
// The callers are the app's web origin and the Android app, with bearer tokens in headers (no cookies), so any origin may read the answer.
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
  'access-control-allow-methods': 'POST, OPTIONS',
};

export const reply = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...CORS } });
export const fail = (status: number, code: string): Response => reply(status, { error: code });
export const preflight = (): Response => new Response(null, { status: 204, headers: CORS });
