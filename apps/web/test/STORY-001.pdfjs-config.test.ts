// STORY-001 AC9 (SR-42, S5-A3), as worded by ADR-010 D2 (20 Dec 2026): `isEvalSupported` does not exist in pdfjs-dist 6.5.438, so a test cannot assert it is false. "No eval" is proved by the
// control that works: the CSP has no 'unsafe-eval' and no 'wasm-unsafe-eval' (PDF.js runs with useWasm false), the loader runs in a same-origin module worker, the version is pinned exactly at or above the
// CVE-2024-4367 fix, scripting and XFA are off explicitly. The other proofs are in e2e/web/STORY-001-dist-scan.spec.ts (the built output) and the e2e run over the hostile fixtures (CSP violations, canary).
// Modules under test: apps/web/src/engines/pdfjs-config.ts exporting PDFJS_DOCUMENT_OPTIONS and PDFJS_RENDER_OPTIONS, and the source of apps/web/src/engines/**.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PDFJS_DOCUMENT_OPTIONS as O, PDFJS_RENDER_OPTIONS as R } from '../src/engines/pdfjs-config.ts';
import { cspFor, renderHeaders, supabaseOrigin } from '../csp.ts';

const WEB = fileURLToPath(new URL('..', import.meta.url));
const read = (p: string) => readFileSync(join(WEB, p), 'utf8');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const engineFiles = () => walk(join(WEB, 'src/engines')).filter((f) => /\.(ts|tsx)$/.test(f));
const semver = (v: string) => v.split('.').map(Number) as [number, number, number];
const atLeast = (v: string, min: string) => { const a = semver(v); const b = semver(min); for (let i = 0; i < 3; i++) { if (a[i]! !== b[i]!) return a[i]! > b[i]!; } return true; };
const csp = (text: string) => { const m = /Content-Security-Policy:\s*(.+)/.exec(text); return m ? m[1]!.trim() : ''; };
const directive = (policy: string, name: string) => policy.split(';').map((s) => s.trim()).find((s) => s === name || s.startsWith(`${name} `)) ?? '';

describe('STORY-001 AC9 the version is pinned, exactly, at or above the fix named in THREAT_MODEL (4.2.67, CVE-2024-4367)', () => {
  it.each(['apps/web/package.json', 'packages/core/package.json'])('STORY-001 AC9 %s lists pdfjs-dist with an exact version (no ^, ~, range, tag or workspace link)', (p) => {
    const pkg = JSON.parse(readFileSync(join(WEB, '../..', p), 'utf8')) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    const v = pkg.dependencies?.['pdfjs-dist'] ?? pkg.devDependencies?.['pdfjs-dist'];
    expect(v, 'pdfjs-dist is a dependency').toBeDefined();
    expect(v).toMatch(/^\d+\.\d+\.\d+$/);
    expect(atLeast(v!, '4.2.67')).toBe(true);
  });
  it('STORY-001 AC9 the web app and core use the same version', () => {
    const v = (p: string) => (JSON.parse(readFileSync(join(WEB, '../..', p), 'utf8')) as { dependencies?: Record<string, string> }).dependencies?.['pdfjs-dist'];
    expect(v('apps/web/package.json')).toBe(v('packages/core/package.json'));
  });
});

describe('STORY-001 AC9 the loader options (ADR-010 D1)', () => {
  it('STORY-001 AC9 XFA and wasm are off, passed explicitly; logging is silent; scripting is never switched on', () => {
    // `enableScripting` is an option of the annotation layer in pdfjs-dist 6.5.438, not of getDocument (its typings reject it): scripting stays off because no annotation layer or viewer is used (below)
    expect(O.enableXfa).toBe(false);
    expect((O as Record<string, unknown>).enableScripting ?? false).toBe(false);
    expect(O.useWasm).toBe(false);
    expect(O.verbosity).toBe(0);
  });
  it('STORY-001 AC9 the option that does not exist in this version is not passed, and nothing in the options asks for eval or a system font fetch', () => {
    expect('isEvalSupported' in O).toBe(false);
    expect(Object.keys(O)).not.toContain('isEvalSupported');
    expect(JSON.stringify(O)).not.toMatch(/eval/i);
  });
  it('STORY-001 AC9 the image and canvas limits are finite and positive (a decompression bomb in an image cannot ask for the memory of the device)', () => {
    for (const k of ['maxImageSize', 'canvasMaxAreaInBytes'] as const) { expect(Number.isFinite(O[k]), k).toBe(true); expect(O[k], k).toBeGreaterThan(0); }
  });
  it('STORY-001 AC9 cMaps, standard fonts and ICC data come from our own origin: relative paths, no scheme, no CDN', () => {
    for (const k of ['cMapUrl', 'standardFontDataUrl', 'iccUrl'] as const) {
      const u = (O as unknown as Record<string, unknown>)[k];
      expect(typeof u, k).toBe('string');
      expect(u as string, k).toMatch(/^\//);
      expect(u as string, k).not.toMatch(/^(\/\/|[a-z]+:)/i);
    }
  });
  it('STORY-001 AC9 the rasteriser draws no annotation layer and no text layer: annotationMode is DISABLE (0 in PDF.js)', () => {
    expect(R.annotationMode).toBe(0);
    expect(JSON.stringify(R)).not.toMatch(/textLayer|annotationStorage|enableScripting/);
  });
});

describe('STORY-001 AC9 PDF.js runs in a Web Worker served from our own origin', () => {
  const files = () => engineFiles().map((f) => ({ f, t: readFileSync(f, 'utf8') }));
  it('STORY-001 AC9 the engines folder starts at least two module workers (inspector and editor), each as `new Worker(new URL(<file in our bundle>, import.meta.url), { type: \'module\' })`', () => {
    const uses = files().flatMap(({ t }) => t.match(/new Worker\([^)]*\)[^;]*?\)/gs) ?? []);
    expect(uses.length).toBeGreaterThanOrEqual(2);
    for (const u of uses) { expect(u).toMatch(/new URL\(\s*['"][^'"]+['"]\s*,\s*import\.meta\.url\s*\)/); expect(u).toMatch(/type:\s*['"]module['"]/); expect(u).not.toMatch(/blob:|data:|https?:|\/\//); }
  });
  it('STORY-001 AC9 no blob, data or remote script and no remote worker URL anywhere in the engines', () => {
    for (const { f, t } of files()) {
      expect(t, f).not.toMatch(/createObjectURL|workerSrc\s*=\s*['"`](?:blob|data|https?)/);
      expect(t, f).not.toMatch(/https?:\/\/|cdn\.jsdelivr|unpkg\.com|cdnjs/i);
    }
  });
  it('STORY-001 AC9 the scripting sandbox, the quickjs evaluator, the viewer and the annotation layer are never imported, and scripting is never enabled', () => {
    for (const { f, t } of files()) {
      expect(t, f).not.toMatch(/pdf\.sandbox|quickjs-eval|sandbox\.mjs/i);
      expect(t, f).not.toMatch(/pdf_viewer|AnnotationLayer|PDFScriptingManager|scriptingFactory|annotation_layer/);
      expect(t, f).not.toMatch(/enableScripting\s*:\s*true/);
    }
  });
  it('STORY-001 AC9 the engines do not eval: no eval, no Function constructor, no string timers', () => {
    for (const { f, t } of files()) {
      expect(t, f).not.toMatch(/(?<![\w$.])eval\s*\(/);
      expect(t, f).not.toMatch(/new\s+Function\b|(?<![\w$.])Function\s*\(/);
      expect(t, f).not.toMatch(/set(Timeout|Interval)\s*\(\s*['"`]/);
    }
  });
  it('STORY-006 (SR-40) the engines never import the session or the backend client: the editor and the inspector run where the tokens are not', () => {
    for (const { f, t } of files()) expect(t, f).not.toMatch(/session-store|supabase|\.\.\/session|localStorage|sessionStorage|document\.cookie/i);
  });
});

describe('STORY-001 AC9 the policy that applies to the page and to the workers (apps/web/public/_headers, and the policy generated by apps/web/csp.ts for the meta tag and the _headers file)', () => {
  const headers = csp(read('public/_headers'));
  it('STORY-001 AC9 no unsafe-eval, no wasm-unsafe-eval, no unsafe-inline, no blob, data or remote origin for scripts or workers', () => {
    expect(headers.length).toBeGreaterThan(50);
    expect(headers).not.toMatch(/unsafe-eval|wasm-unsafe-eval|unsafe-inline|unsafe-hashes/);
    expect(directive(headers, 'script-src')).toBe("script-src 'self'");
    expect(directive(headers, 'worker-src')).toBe("worker-src 'self'");
    expect(directive(headers, 'default-src')).toBe("default-src 'none'");
    for (const d of ['script-src', 'worker-src', 'connect-src']) expect(directive(headers, d), d).not.toMatch(/blob:|data:|https?:|\*/);
  });
  it('STORY-001 AC9 the generated policy (csp.ts: the meta tag and the _headers file) keeps the restrictions for every set of origins: script-src and worker-src are exactly self, nothing allows eval, inline, blob or data script', () => {
    for (const [supabase, storage] of [[undefined, []], ['https://abc.supabase.co/rest/v1', []], ['https://abc.supabase.co', ['https://r2.example.test', 'https://b2.example.test']]] as const) {
      const p = cspFor(supabaseOrigin(supabase), [...storage]);
      expect(p).not.toMatch(/unsafe-eval|wasm-unsafe-eval|unsafe-inline|unsafe-hashes/);
      expect(directive(p, 'script-src')).toBe("script-src 'self'");
      expect(directive(p, 'worker-src')).toBe("worker-src 'self'");
      expect(directive(p, 'default-src')).toBe("default-src 'none'");
      for (const d of ['script-src', 'worker-src']) expect(directive(p, d), d).not.toMatch(/blob:|data:|https?:|\*/);
      const connect = directive(p, 'connect-src');
      expect(connect).toContain("'self'"); expect(connect).not.toMatch(/\*|blob:|data:/);
      for (const o of storage) expect(connect).toContain(o);
    }
  });
  it('STORY-001 AC9 renderHeaders puts that policy into the _headers file with frame-ancestors, and keeps the path line and every other header', () => {
    const template = read('public/_headers'); const p = cspFor(supabaseOrigin('https://abc.supabase.co'), ['https://r2.example.test']);
    const out = renderHeaders(template, p);
    expect(csp(out)).toBe(p + "; frame-ancestors 'none'");
    expect(directive(csp(out), 'script-src')).toBe("script-src 'self'");
    expect(out).toMatch(/^\/\*\s*$/m);
    for (const h of ['X-Content-Type-Options', 'Referrer-Policy', 'Permissions-Policy', 'Strict-Transport-Security', 'Cross-Origin-Opener-Policy']) expect(out).toContain(h);
    expect(out.match(/Content-Security-Policy:/g)).toHaveLength(1);
  });
  it('STORY-001 AC9 the header applies to every path (a worker takes its policy from its own response)', () => {
    expect(read('public/_headers')).toMatch(/^\/\*\s*$/m);
  });
});
