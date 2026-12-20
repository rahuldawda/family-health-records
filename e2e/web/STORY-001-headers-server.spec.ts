// Self-test of e2e/support/headers-server.ts (STORY-001 AC9, ADR-010 D2 item 2): the real `_headers` of the build reach every kind of response, so a worker script is served under the CSP.
// No browser page is used; it needs the built app (FHR_WEB_DIST or apps/web/dist).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '../support/headers-server.ts';
import { headersFor, parseHeaders } from '../support/headers-server.ts';

const rulesOf = (dist: string) => parseHeaders(readFileSync(join(dist, '_headers'), 'utf8'));
const firstJs = (dist: string) => { const d = join(dist, 'assets'); const f = readdirSync(d).find((n) => /\.m?js$/.test(n)); if (!f) throw new Error('dist/assets has no script'); return `/assets/${f}`; };

test.describe('STORY-001 AC9 the headers server', () => {
  test('STORY-001 AC9 the page and a script carry the Content-Security-Policy and the other headers of dist/_headers, byte for byte', async ({ request, headersServer }) => {
    const expected = headersFor(rulesOf(headersServer.dist), '/');
    expect(expected['Content-Security-Policy'], 'dist/_headers has a CSP for /*').toBeTruthy();
    for (const path of ['/', firstJs(headersServer.dist)]) {
      const r = await request.get(path);
      expect(r.status(), path).toBe(200);
      for (const [k, v] of Object.entries(expected)) expect(r.headers()[k.toLowerCase()], `${k} on ${path}`).toBe(v);
    }
    expect((await request.get(firstJs(headersServer.dist))).headers()['content-type']).toMatch(/javascript/);
  });

  test('STORY-001 AC9 a route of the app falls back to index.html with the headers, and a missing file is a 404 that still carries them', async ({ request, headersServer }) => {
    const expected = headersFor(rulesOf(headersServer.dist), '/')['Content-Security-Policy'];
    const route = await request.get('/settings/privacy');
    expect(route.status()).toBe(200);
    expect(route.headers()['content-type']).toMatch(/text\/html/);
    expect(route.headers()['content-security-policy']).toBe(expected);
    const missing = await request.get('/assets/does-not-exist.js');
    expect(missing.status()).toBe(404);
    expect(missing.headers()['content-security-policy']).toBe(expected);
    expect((await request.get('/_headers')).status(), 'the headers file itself is not served').toBe(404);
  });

  test('STORY-001 AC9 the CSP served has no unsafe-eval, no wasm-unsafe-eval and keeps worker-src self', async ({ request }) => {
    const csp = (await request.get('/')).headers()['content-security-policy']!;
    expect(csp).not.toMatch(/unsafe-eval|wasm-unsafe-eval|unsafe-inline/);
    expect(csp).toMatch(/script-src 'self'/);
    expect(csp).toMatch(/worker-src 'self'/);
  });
});
