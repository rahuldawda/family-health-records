// STORY-001 AC9 (SR-42, S5-A3), the static proofs on the BUILT output, as worded by ADR-010 D2 item 3: no eval pattern in dist/**/*.js, the PDF.js scripting sandbox and the quickjs evaluator are absent, the
// policy files allow no eval, a module-worker bundle of PDF.js is there, and cMaps, standard fonts and ICC data are our own files (no CDN). No browser is used: it reads apps/web/dist, so the build comes first
// (`pnpm --filter @fhr/web build`, as CI does before e2e). The runtime proofs (CSP violations in page and worker, the canary) are in STORY-001-upload-file.spec.ts.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const DIST = resolve(import.meta.dirname, '../../apps/web/dist');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = () => { expect(existsSync(DIST), 'apps/web/dist is missing: run `pnpm --filter @fhr/web build` first').toBe(true); return walk(DIST); };
const js = () => files().filter((f) => /\.(m?js|cjs)$/.test(f));
const read = (f: string) => readFileSync(f, 'utf8');
const rel = (f: string) => f.slice(DIST.length + 1);

test.describe('STORY-001 AC9 the built output has no eval and no scripting sandbox', () => {
  test('STORY-001 AC9 no eval(, new Function, Function( or string setTimeout/setInterval in dist/**/*.js', () => {
    const bad: string[] = [];
    for (const f of js()) {
      const t = read(f);
      for (const [name, re] of [['eval(', /(?<![\w$.])eval\s*\(/], ['new Function', /new\s+Function\b/], ['Function(', /(?<![\w$.])Function\s*\(/], ['string timer', /set(?:Timeout|Interval)\s*\(\s*["'`]/]] as const) if (re.test(t)) bad.push(`${rel(f)}: ${name}`);
    }
    expect(bad).toEqual([]);
  });

  test('STORY-001 AC9 pdf.sandbox.* and quickjs-eval.* are not in dist, by name or by content', () => {
    const named = files().filter((f) => /pdf\.sandbox|quickjs-eval|sandbox\.m?js/i.test(rel(f)));
    expect(named.map(rel)).toEqual([]);
    const inside = js().filter((f) => /quickjs-eval|pdf\.sandbox/i.test(read(f)));
    expect(inside.map(rel)).toEqual([]);
  });

  test('STORY-001 AC9 neither the policy file nor the meta tag allows eval, inline script or a remote script origin', () => {
    const headers = read(join(DIST, '_headers')); const html = read(join(DIST, 'index.html')).replace(/&#39;|&#x27;|&apos;/g, "'"); // the meta tag's quotes are HTML entities in the built file
    for (const [n, t] of [['_headers', headers], ['index.html', html]] as const) {
      expect(t, n).not.toMatch(/unsafe-eval|wasm-unsafe-eval|unsafe-inline/);
      expect(t, n).toMatch(/script-src 'self'(?:;|\s*")/);
      expect(t, n).toMatch(/worker-src 'self'/);
    }
  });

  test('STORY-001 AC9 the PDF.js worker is part of the bundle and is started as a module worker from our own files', () => {
    const worker = js().filter((f) => /PasswordException/.test(read(f)) && /getDocument|GlobalWorkerOptions|WorkerMessageHandler/.test(read(f)));
    expect(worker.length, 'a bundle with the PDF.js worker').toBeGreaterThanOrEqual(1);
    const starts = js().flatMap((f) => read(f).match(/new Worker\([^)]*\)/g) ?? []);
    expect(starts.length).toBeGreaterThanOrEqual(2);
    for (const s of starts) { expect(s).toMatch(/type\s*:\s*["']module["']/); expect(s).not.toMatch(/blob:|data:|https?:/); }
  });

  test('STORY-001 AC9 cMaps, standard fonts and ICC data are files of ours, and nothing is fetched from a CDN', () => {
    const dirs = new Set(files().map((f) => rel(f).split('/')).flatMap((p) => p.slice(0, -1)));
    for (const d of ['cmaps', 'standard_fonts', 'iccs']) expect(dirs.has(d), `a ${d} folder in dist`).toBe(true);
    const cdn = files().filter((f) => /\.(m?js|css|html)$/.test(f) && /cdn\.jsdelivr|unpkg\.com|cdnjs\.|fonts\.googleapis|fonts\.gstatic/i.test(read(f)));
    expect(cdn.map(rel)).toEqual([]);
  });

  test('STORY-001 AC9 the wasm decoders are not shipped (useWasm is false): no .wasm file in dist', () => {
    expect(files().filter((f) => f.endsWith('.wasm')).map(rel)).toEqual([]);
  });
});
