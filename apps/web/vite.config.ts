import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// Strict CSP: no inline script or style, no third-party origin. Same policy as public/_headers,
// which adds frame-ancestors (only valid in a header). The meta tag is injected for builds only,
// because the dev server's React Refresh preamble is an inline script.
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function cspMeta(): Plugin {
  return {
    name: 'fhr-csp-meta',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    ],
  };
}

export default defineConfig({
  plugins: [react(), cspMeta()],
  build: { target: 'es2023', sourcemap: false },
  // Unit tests run in Vitest (node, no DOM); Playwright specs live in e2e/web and run via `pnpm e2e`.
  test: { include: ['test/**/*.test.{ts,tsx}'] },
});
