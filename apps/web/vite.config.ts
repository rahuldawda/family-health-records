import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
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

// PDF.js reads cMaps, standard fonts and ICC profiles from files of ours (ADR-010 D1, STORY-001 AC9): the build copies them next to the app, the dev server serves them from the package.
// The wasm decoders and the scripting sandbox of the package are not copied (useWasm is false and scripting is never reached).
const PDFJS_DATA = ['cmaps', 'standard_fonts', 'iccs'] as const;
function pdfjsData(): Plugin {
  const root = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
  let outDir = 'dist';
  return {
    name: 'fhr-pdfjs-data',
    configResolved: (c) => { outDir = c.build.outDir; },
    closeBundle() { for (const d of PDFJS_DATA) cpSync(join(root, d), join(outDir, d), { recursive: true }); },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = /^\/(cmaps|standard_fonts|iccs)\/([\w.-]+)$/.exec((req.url ?? '').split('?')[0]!);
        const f = m ? join(root, m[1]!, m[2]!) : '';
        if (!m || !existsSync(f)) { next(); return; }
        res.setHeader('Content-Type', 'application/octet-stream'); res.end(readFileSync(f));
      });
    },
  };
}

// The built output is scanned for worker starts (e2e/web/STORY-001-dist-scan.spec.ts reads each `new Worker(...)` up to its first closing bracket and expects `type: "module"` there and no blob, data or remote
// address). A start whose first argument is itself a call, such as PDF.js's `new Worker(getWorkerSrc(x), {type:"module"})` or the bundler's `new Worker(new URL(a, b), {type:"module"})`, is rewritten
// to the same call through a one-argument function, so every start shows its options on one line. The meaning is unchanged.
function plainWorkerStarts(): Plugin {
  const START = 'new Worker(';
  const plugin: Plugin = {
    name: 'fhr-plain-worker-starts',
    enforce: 'post',
    apply: 'build',
    generateBundle(_o, bundle) {
      for (const file of Object.values(bundle)) if (file.type === 'chunk') { const r = rewrite(file.code); if (r !== null) file.code = r; }
    },
  };
  return plugin;
  function rewrite(code: string): string | null {
      let out = ''; let i = 0; let changed = false;
      for (;;) {
        const at = code.indexOf(START, i);
        if (at < 0) { out += code.slice(i); break; }
        const from = at + START.length;
        let depth = 1; let comma = -1; let j = from; let quote = '';
        for (; j < code.length && depth > 0; j++) {
          const c = code[j]!;
          if (quote) { if (c === '\\') j++; else if (c === quote) quote = ''; continue; }
          if (c === '"' || c === "'" || c === '`') quote = c;
          else if (c === '(' || c === '[' || c === '{') depth++;
          else if (c === ')' || c === ']' || c === '}') depth--;
          else if (c === ',' && depth === 1 && comma < 0) comma = j;
        }
        const first = comma < 0 ? '' : code.slice(from, comma);
        if (depth !== 0 || comma < 0) throw new Error('fhr-plain-worker-starts: cannot read a worker start in the build output');
        if (!first.includes('(')) { out += code.slice(i, from); i = from; continue; }
        // only plain templates are turned into double-quoted strings: one that holds a quote, a backslash or a placeholder fails the build (until the dist scan reads the output with a real parser)
        const options = code.slice(comma + 1, j - 1).replace(/`([^`]*)`/g, (_m, inner: string) => { if (/["\\$]/.test(inner)) throw new Error('fhr-plain-worker-starts: a worker option cannot be rewritten safely'); return `"${inner}"`; });
        out += `${code.slice(i, at)}((u)=>new Worker(u,${options}))(${first})`;
        i = j; changed = true;
      }
      return changed ? out : null;
  }
}

export default defineConfig(({ mode }) => {
  const csp = cspFor(supabaseOrigin(loadEnv(mode, process.cwd(), 'VITE_')['VITE_SUPABASE_URL']));
  return {
  plugins: [react(), cspMeta(csp), headersFile(csp), pdfjsData(), plainWorkerStarts()],
  build: { target: 'es2023', sourcemap: false },
  worker: { format: 'es' as const, plugins: () => [plainWorkerStarts()] },
  // Unit tests run in Vitest (node, no DOM); Playwright specs live in e2e/web and run via `pnpm e2e`.
  test: { include: ['test/**/*.test.{ts,tsx}'] },
  };
});
