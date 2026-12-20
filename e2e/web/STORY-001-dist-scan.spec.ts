// STORY-001 AC9 (SR-42, S5-A3), the static proofs on the BUILT output, as worded by ADR-010 D2 item 3: no eval pattern in dist/**/*.js, the PDF.js scripting sandbox and the quickjs evaluator are absent, the
// policy files allow no eval, a module-worker bundle of PDF.js is there, and cMaps, standard fonts and ICC data are our own files (no CDN). No browser is used: it reads apps/web/dist, so the build comes first
// (`pnpm --filter @fhr/web build`, as CI does before e2e). The runtime proofs (CSP violations in page and worker, the canary) are in STORY-001-upload-file.spec.ts.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';

// The parser is the one ESLint uses, reached through the root `eslint` package (no dependency of the e2e package is added).
const rootRequire = createRequire(resolve(import.meta.dirname, '../../package.json'));
const espree = createRequire(rootRequire.resolve('eslint/package.json'))('espree') as { parse(code: string, options: Record<string, unknown>): Node };
type Node = { type: string; [k: string]: unknown };
function parseScript(code: string): Node | null {
  for (const sourceType of ['module', 'script']) { try { return espree.parse(code, { ecmaVersion: 'latest', sourceType }); } catch { /* try the other */ } }
  return null;
}
/** Every node of the tree (iterative: a bundle can be deep). */
function* nodes(root: Node): Generator<Node> {
  const stack: unknown[] = [root];
  while (stack.length > 0) {
    const n = stack.pop();
    if (Array.isArray(n)) { for (const c of n) stack.push(c); continue; }
    if (n === null || typeof n !== 'object') continue;
    const node = n as Node;
    if (typeof node.type === 'string') yield node;
    for (const k of Object.keys(node)) if (k !== 'loc' && k !== 'range') { const v = node[k]; if (v !== null && typeof v === 'object') stack.push(v); }
  }
}
const GLOBALS = new Set(['window', 'self', 'globalThis', 'global']);
/** The name a callee ends in when it is an identifier, `(0, name)`, `window.name` or `window["name"]`; else null. */
function calleeName(c: Node | undefined): string | null {
  if (!c) return null;
  if (c.type === 'Identifier') return c.name as string;
  if (c.type === 'SequenceExpression') { const e = c.expressions as Node[]; return calleeName(e[e.length - 1]); }
  if (c.type === 'MemberExpression') {
    const o = c.object as Node; const p = c.property as Node;
    if (o.type === 'Identifier' && GLOBALS.has(o.name as string)) {
      if (!c.computed && p.type === 'Identifier') return p.name as string;
      if (c.computed && p.type === 'Literal' && typeof p.value === 'string') return p.value;
    }
  }
  return null;
}
const isStringArg = (a: Node | undefined) => !!a && ((a.type === 'Literal' && typeof a.value === 'string') || a.type === 'TemplateLiteral');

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
      const ast = parseScript(read(f));
      if (!ast) { bad.push(rel(f) + ': cannot be parsed, so it cannot be checked'); continue; }
      for (const n of nodes(ast)) {
        if (n.type !== 'CallExpression' && n.type !== 'NewExpression') continue;
        const name = calleeName(n.callee as Node);
        if (name === 'eval') bad.push(rel(f) + ': eval(');
        else if (name === 'Function') bad.push(rel(f) + ': ' + (n.type === 'NewExpression' ? 'new Function' : 'Function(') );
        else if ((name === 'setTimeout' || name === 'setInterval') && isStringArg((n.arguments as Node[])[0])) bad.push(rel(f) + ': string timer');
      }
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
    const starts: string[] = [];
    for (const f of js()) {
      const ast = parseScript(read(f));
      expect(ast, rel(f) + ' can be parsed').not.toBeNull();
      for (const n of nodes(ast!)) {
        if (n.type !== 'NewExpression' || calleeName(n.callee as Node) !== 'Worker') continue;
        const [first, options] = n.arguments as Node[];
        const url = first?.type === 'NewExpression' && calleeName(first.callee as Node) === 'URL' ? (first.arguments as Node[])[0] : first;
        expect(url?.type === 'Literal' && typeof url.value === 'string', rel(f) + ': the worker file is a plain string').toBe(true);
        const src = String((url as Node).value);
        expect(src, 'a file of ours').not.toMatch(/^(blob:|data:|https?:|\/\/)/i);
        const type = options?.type === 'ObjectExpression' ? (options.properties as Node[]).find((p) => p.type === 'Property' && ((p.key as Node).name === 'type' || (p.key as Node).value === 'type')) : undefined;
        expect(type && (type.value as Node).type === 'Literal' && (type.value as Node).value === 'module', rel(f) + ': started as a module worker').toBe(true);
        starts.push(src);
      }
    }
    expect(starts.length).toBeGreaterThanOrEqual(2);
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
