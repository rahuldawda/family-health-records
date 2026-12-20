import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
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

// PDF.js reads cMaps, standard fonts and ICC profiles from files of ours (ADR-010 D1, STORY-001 AC9): the build copies them next to the app, the dev server serves them from the package.
// The wasm decoders and the scripting sandbox of the package are not copied (useWasm is false and scripting is never reached).
const PDFJS_DATA = ['cmaps', 'standard_fonts', 'iccs'] as const;
function pdfjsData(): Plugin {
  const root = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
  let outDir = 'dist';
  return {
    name: 'fhr-pdfjs-data',
    configResolved: (c) => { outDir = c.build.outDir; },
    closeBundle() {
      for (const d of PDFJS_DATA) cpSync(join(root, d), join(outDir, d), { recursive: true });
      cpSync(join(root, 'build/pdf.worker.min.mjs'), join(outDir, PDFJS_WORKER.slice(1)));
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if ((req.url ?? '').split('?')[0] === PDFJS_WORKER) { res.setHeader('Content-Type', 'text/javascript'); res.end(readFileSync(join(root, 'build/pdf.worker.min.mjs'))); return; }
        const m = /^\/(cmaps|standard_fonts|iccs)\/([\w.-]+)$/.exec((req.url ?? '').split('?')[0]!);
        const f = m ? join(root, m[1]!, m[2]!) : '';
        if (!m || !existsSync(f)) { next(); return; }
        res.setHeader('Content-Type', 'application/octet-stream'); res.end(readFileSync(f));
      });
    },
  };
}

// Worker starts in the built output are plain (e2e/web/STORY-001-dist-scan.spec.ts parses every script): the first argument of every `new Worker(...)` is a string literal, or `new URL("<literal>",
// import.meta.url)`, of a file of ours, with `{type:"module"}`. Two things make that so. (1) PDF.js picks its worker file through a function call; its worker start is pointed at a fixed file
// of ours (`/pdf.worker.mjs`, copied from the package by `pdfjsData`) and the renderer start, which is never reached, throws. (2) The bundler writes
// our own worker URLs as template strings; they are written back as plain strings. Anything else that starts a worker fails the build.
const PDFJS_WORKER = '/pdf.worker.mjs';
function literalWorkerStarts(): Plugin[] {
  return [
    {
      name: 'fhr-pdfjs-worker-files',
      enforce: 'pre',
      transform(code, id) {
        if (!/pdfjs-dist[\\/]build[\\/]pdf\.mjs$/.test(id.split('?')[0]!)) return null;
        const out = code
          // the renderer worker is never used (no page is rendered by PDF.js's own renderer worker): its start fails loudly instead of pointing at a file that is not shipped
          .replace(/new Worker\(getWorkerSrc\(rendererSrc\),\s*\{\s*type:\s*"module"\s*\}\)/, '(() => { throw new Error("renderer_disabled"); })()')
          // the one worker start is a file of ours; `workerSrc` is not read, so the loader needs no worker address set
          .replace(/const\s*\{\s*workerSrc\s*\}\s*=\s*PDFWorker;/, '')
          .replace(/new Worker\(getWorkerSrc\(workerSrc\),/, `new Worker(${JSON.stringify(PDFJS_WORKER)},`);
        if (out === code || /getWorkerSrc\((?:workerSrc|rendererSrc)\)/.test(out)) throw new Error('fhr-pdfjs-worker-files: the worker starts of PDF.js are not as expected; check the pinned version');
        return { code: out, map: null };
      },
    },
    {
      name: 'fhr-literal-worker-starts',
      enforce: 'post',
      apply: 'build',
      generateBundle(_o, bundle) {
        for (const file of Object.values(bundle)) {
          if (file.type !== 'chunk') continue;
          // the bundler writes strings as templates; a template without a quote, a backslash or a placeholder is the same string written plainly
          file.code = file.code.replace(/new Worker\((`[^`$\\"]*`|new URL\(`[^`$\\"]*`,(?:``\+)?import\.meta\.url\)),\{type:`module`\}\)/g,
            (_m, first: string) => `new Worker(${first.replace(/``\+/g, '').replace(/`/g, '"')},{type:"module"})`);
          for (const m of file.code.matchAll(/new Worker\(/g)) {
            const rest = file.code.slice(m.index! + m[0].length, m.index! + m[0].length + 200);
            if (!/^(?:"[^"\\]*"|new URL\("[^"\\]*",import\.meta\.url\)),\s*\{type:"module"\}\)/.test(rest)) throw new Error(`fhr-literal-worker-starts: a worker start in the build output is not a plain module worker: ${rest.slice(0, 120)}`);
          }
        }
      },
    },
  ];
}

// The policy comes from csp.ts. These two directives must survive in it, whatever the storage origins: a build that loses them stops here (STORY-001 AC9).
const MUST_KEEP = ["script-src 'self'", "worker-src 'self'"];

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // Every production build (`vite build`; `vite preview` only serves a finished build) (a deploy, the CI release check) must name the storage origins and fails with a clear message without them. Only the E2E stand-in build, which is never deployed, may use a local origin or none.
  const production = command === 'build' && mode === 'production' && !env['VITE_E2E_STANDIN'];
  const csp = cspFor(supabaseOrigin(env['VITE_SUPABASE_URL']), parseStorageOrigins(env['VITE_STORAGE_ORIGINS'], { production }));
  for (const d of MUST_KEEP) if (!csp.includes(d)) throw new Error(`the content security policy lost ${d}`);
  return {
  plugins: [react(), cspMeta(csp), headersFile(csp), pdfjsData(), ...literalWorkerStarts()],
  build: { target: 'es2023', sourcemap: false },
  worker: { format: 'es' as const, plugins: () => literalWorkerStarts() },
  // Unit tests run in Vitest (node, no DOM); Playwright specs live in e2e/web and run via `pnpm e2e`.
  test: { include: ['test/**/*.test.{ts,tsx}'] },
  };
});
