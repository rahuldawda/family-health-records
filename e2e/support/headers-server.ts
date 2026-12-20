// A small static server for the BUILT web app that applies `dist/_headers` to every response, as Cloudflare Pages does (ADR-010 D2 item 2, STORY-001 AC9).
// Why: `vite preview` ignores `_headers`, and a <meta> CSP does not reach a Web Worker (a worker takes its policy from the response headers of its own script).
// Without this, the PDF.js worker would run with no CSP in e2e and an eval in it would never be caught.
//
// Which build: `FHR_WEB_DIST` if set (scripts/ci/test-local.sh exports it: its E2E build is outside the repository), else `apps/web/dist` (what CI builds before e2e).
// Who uses it: only the specs that import `test` from this file (STORY-001-upload-file.spec.ts, STORY-001-headers-server.spec.ts). Each worker process starts its own server on a free
// port and the `baseURL` of those specs points at it. Every other spec keeps using `vite preview` from apps/web/playwright.config.ts, unchanged.
// Supported `_headers` syntax: path-pattern lines (no indent) followed by indented `Name: value` lines; `*` matches anything, `:name` one path segment. Several matching blocks add up; the same header
// from two blocks is joined with ", " (Cloudflare's rule). Unsupported lines (comments start with #) are ignored.
import { createServer, type Server } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { test as base } from '@playwright/test';

export const DEFAULT_DIST = resolve(import.meta.dirname, '../../apps/web/dist');
export const distDir = (): string => resolve(process.env.FHR_WEB_DIST ?? DEFAULT_DIST);

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm', '.bcmap': 'application/octet-stream', '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf', '.icc': 'application/octet-stream',
};

export interface HeaderRule { pattern: RegExp; headers: Array<[string, string]> }
export function parseHeaders(text: string): HeaderRule[] {
  const rules: HeaderRule[] = [];
  let cur: HeaderRule | null = null;
  for (const raw of text.split(/\r?\n/)) {
    if (raw.trim() === '' || raw.trim().startsWith('#')) continue;
    if (!/^\s/.test(raw)) {
      const path = raw.trim().replace(/^https?:\/\/[^/]+/, '');
      const re = path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/:[A-Za-z_]\w*/g, '[^/]+');
      cur = { pattern: new RegExp(`^${re}$`), headers: [] };
      rules.push(cur);
    } else if (cur) {
      const i = raw.indexOf(':');
      if (i > 0) cur.headers.push([raw.slice(0, i).trim(), raw.slice(i + 1).trim()]);
    }
  }
  return rules;
}
export function headersFor(rules: HeaderRule[], pathname: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of rules) {
    if (!r.pattern.test(pathname)) continue;
    for (const [k, v] of r.headers) out[k] = k in out ? `${out[k]}, ${v}` : v;
  }
  return out;
}

export interface HeadersServer { url: string; dist: string; close(): Promise<void> }

export async function startHeadersServer(dist = distDir()): Promise<HeadersServer> {
  if (!existsSync(join(dist, 'index.html'))) throw new Error(`headers server: ${dist}/index.html is missing: build the web app first (pnpm --filter @fhr/web build, or pnpm test:local web)`);
  const headersFile = join(dist, '_headers');
  if (!existsSync(headersFile)) throw new Error(`headers server: ${dist}/_headers is missing: the build must copy apps/web/public/_headers`);
  const rules = parseHeaders(readFileSync(headersFile, 'utf8'));
  if (!rules.some((r) => r.headers.some(([k]) => k.toLowerCase() === 'content-security-policy'))) throw new Error('headers server: _headers has no Content-Security-Policy');

  const server: Server = createServer((req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      let pathname = decodeURIComponent(url.pathname);
      const target = normalize(join(dist, pathname));
      let file = target.startsWith(dist) && existsSync(target) && statSync(target).isFile() ? target : null;
      // like the Pages SPA rule: a path with no file extension is a route of the app; a missing asset is a 404
      if (!file && extname(pathname) === '') { file = join(dist, 'index.html'); pathname = '/index.html'; }
      if (!file || pathname === '/_headers') { res.writeHead(404, { 'content-type': 'text/plain', ...headersFor(rules, '/404') }); res.end('not found'); return; }
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
      const body = readFileSync(file);
      res.writeHead(200, {
        'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
        'content-length': body.length,
        'cache-control': 'no-store',
        ...headersFor(rules, pathname),
      });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch {
      res.writeHead(400); res.end();
    }
  });
  await new Promise<void>((ok, bad) => { server.once('error', bad); server.listen(0, '127.0.0.1', ok); });
  const port = (server.address() as AddressInfo).port;
  return { url: `http://127.0.0.1:${port}`, dist, close: () => new Promise((ok) => { server.close(() => ok()); server.closeAllConnections(); }) };
}

/** Playwright `test` whose `baseURL` is this server: import it instead of `@playwright/test` in the specs that need the real response headers. */
export const test = base.extend<object, { headersServer: HeadersServer }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright reads the fixture's dependencies from the destructured first argument
  headersServer: [async ({}, use) => { const s = await startHeadersServer(); await use(s); await s.close(); }, { scope: 'worker' }],
  baseURL: async ({ headersServer }, use) => { await use(headersServer.url); },
});
export { expect } from '@playwright/test';
