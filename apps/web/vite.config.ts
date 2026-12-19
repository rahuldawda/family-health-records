import { readFileSync, writeFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// Strict CSP: no inline script or style, no third-party origin. Same policy as public/_headers,
// which adds frame-ancestors (only valid in a header). The meta tag is injected for builds only,
// because the dev server's React Refresh preamble is an inline script.
// connect-src also allows the Supabase project (Auth, Edge Functions, REST), read from VITE_SUPABASE_URL at build time.
const supabaseOrigin = (url: string | undefined): string | null => {
  try { return url ? new URL(url).origin : null; } catch { return null; }
};
const cspFor = (supabase: string | null) => [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  `connect-src 'self'${supabase ? ` ${supabase}` : ''}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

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
      const text = readFileSync(file, 'utf8').replace(/Content-Security-Policy: .*/, `Content-Security-Policy: ${csp}; frame-ancestors 'none'`);
      writeFileSync(file, text);
    },
  };
}

export default defineConfig(({ mode }) => {
  const csp = cspFor(supabaseOrigin(loadEnv(mode, process.cwd(), 'VITE_')['VITE_SUPABASE_URL']));
  return {
  plugins: [react(), cspMeta(csp), headersFile(csp)],
  build: { target: 'es2023', sourcemap: false },
  // Unit tests run in Vitest (node, no DOM); Playwright specs live in e2e/web and run via `pnpm e2e`.
  test: { include: ['test/**/*.test.{ts,tsx}'] },
  };
});
