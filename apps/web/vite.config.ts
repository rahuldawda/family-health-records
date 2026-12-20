import { readFileSync, writeFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { cspFor, parseStorageOrigins, renderHeaders, supabaseOrigin } from './csp.ts';

// Strict CSP: no inline script or style, no third-party origin. Same policy as public/_headers,
// which adds frame-ancestors (only valid in a header). The meta tag is injected for builds only,
// because the dev server's React Refresh preamble is an inline script.
// connect-src also allows the Supabase project (Auth, Edge Functions, REST), read from VITE_SUPABASE_URL at build time, and the document storage origins
// (VITE_STORAGE_ORIGINS, exact https origins, at most two; required for the real production build) that the data export downloads signed links from.
function cspMeta(csp: string): Plugin {
  return {
    name: 'fhr-csp-meta',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' },
    ],
  };
}

// The static header file is rewritten after the build so its connect-src matches the meta tag.
function headersFile(csp: string): Plugin {
  let outDir = 'dist';
  return {
    name: 'fhr-headers-file',
    apply: 'build',
    configResolved: (c) => { outDir = c.build.outDir; },
    closeBundle() {
      const file = `${outDir}/_headers`;
      writeFileSync(file, renderHeaders(readFileSync(file, 'utf8'), csp));
    },
  };
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // Every production build (`vite build`; `vite preview` only serves a finished build) (a deploy, the CI release check) must name the storage origins and fails with a clear message without them. Only the E2E stand-in build, which is never deployed, may use a local origin or none.
  const production = command === 'build' && mode === 'production' && !env['VITE_E2E_STANDIN'];
  const csp = cspFor(supabaseOrigin(env['VITE_SUPABASE_URL']), parseStorageOrigins(env['VITE_STORAGE_ORIGINS'], { production }));
  return {
  plugins: [react(), cspMeta(csp), headersFile(csp)],
  build: { target: 'es2023', sourcemap: false },
  // Unit tests run in Vitest (node, no DOM); Playwright specs live in e2e/web and run via `pnpm e2e`.
  test: { include: ['test/**/*.test.{ts,tsx}'] },
  };
});
