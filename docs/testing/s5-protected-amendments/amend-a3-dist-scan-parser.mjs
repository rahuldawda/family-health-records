#!/usr/bin/env node
// Amendment to a PROTECTED spec (e2e/web/STORY-001-dist-scan.spec.ts, STORY-001 AC9, SR-42), security review of #66: the "no eval" proof read minified code with regular expressions, which a rewrite of the
// build output could dodge or trip over by accident. The two code checks now parse every dist script with espree (the parser ESLint ships; no new dependency: it is reached through the root `eslint`
// package) and look at the syntax tree:
//   1. no call of `eval`, no `Function(...)` or `new Function(...)`, no `(0, eval)(...)`, no `window.eval`, `globalThis["Function"]` or the like, and no setTimeout or setInterval whose first argument is a string;
//   2. every `new Worker(...)` is started with `{ type: "module" }` and a file of ours as its first argument (a string, or `new URL(<string>, import.meta.url)`), never blob:, data: or a remote URL.
// A file that cannot be parsed fails the test (it would hide code from the check). Same assertions as before, same test names. The other four cases stay as they are.
//
//   node docs/testing/s5-protected-amendments/amend-a3-dist-scan-parser.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a3-dist-scan-parser.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-001-dist-scan.spec.ts';

const IMPORT_OLD = "import { expect, test } from '@playwright/test';\n";
const HELPERS = [
  "import { expect, test } from '@playwright/test';",
  "import { createRequire } from 'node:module';",
  '',
  '// The parser is the one ESLint uses, reached through the root `eslint` package (no dependency of the e2e package is added).',
  "const rootRequire = createRequire(resolve(import.meta.dirname, '../../package.json'));",
  "const espree = createRequire(rootRequire.resolve('eslint/package.json'))('espree') as { parse(code: string, options: Record<string, unknown>): Node };",
  'type Node = { type: string; [k: string]: unknown };',
  'function parseScript(code: string): Node | null {',
  "  for (const sourceType of ['module', 'script']) { try { return espree.parse(code, { ecmaVersion: 'latest', sourceType }); } catch { /* try the other */ } }",
  '  return null;',
  '}',
  '/** Every node of the tree (iterative: a bundle can be deep). */',
  'function* nodes(root: Node): Generator<Node> {',
  '  const stack: unknown[] = [root];',
  '  while (stack.length > 0) {',
  '    const n = stack.pop();',
  '    if (Array.isArray(n)) { for (const c of n) stack.push(c); continue; }',
  "    if (n === null || typeof n !== 'object') continue;",
  '    const node = n as Node;',
  "    if (typeof node.type === 'string') yield node;",
  "    for (const k of Object.keys(node)) if (k !== 'loc' && k !== 'range') { const v = node[k]; if (v !== null && typeof v === 'object') stack.push(v); }",
  '  }',
  '}',
  "const GLOBALS = new Set(['window', 'self', 'globalThis', 'global']);",
  '/** The name a callee ends in when it is an identifier, `(0, name)`, `window.name` or `window["name"]`; else null. */',
  'function calleeName(c: Node | undefined): string | null {',
  '  if (!c) return null;',
  "  if (c.type === 'Identifier') return c.name as string;",
  "  if (c.type === 'SequenceExpression') { const e = c.expressions as Node[]; return calleeName(e[e.length - 1]); }",
  "  if (c.type === 'MemberExpression') {",
  '    const o = c.object as Node; const p = c.property as Node;',
  "    if (o.type === 'Identifier' && GLOBALS.has(o.name as string)) {",
  "      if (!c.computed && p.type === 'Identifier') return p.name as string;",
  "      if (c.computed && p.type === 'Literal' && typeof p.value === 'string') return p.value;",
  '    }',
  '  }',
  '  return null;',
  '}',
  'const isStringArg = (a: Node | undefined) => !!a && ((a.type === \'Literal\' && typeof a.value === \'string\') || a.type === \'TemplateLiteral\');',
  '',
].join('\n');

const TEST1_START = "  test('STORY-001 AC9 no eval(, new Function, Function( or string setTimeout/setInterval in dist/**/*.js', () => {";
const TEST1_END = '\n  });\n';
const TEST1_NEW = [
  "  test('STORY-001 AC9 no eval(, new Function, Function( or string setTimeout/setInterval in dist/**/*.js', () => {",
  '    const bad: string[] = [];',
  '    for (const f of js()) {',
  '      const ast = parseScript(read(f));',
  "      if (!ast) { bad.push(rel(f) + ': cannot be parsed, so it cannot be checked'); continue; }",
  '      for (const n of nodes(ast)) {',
  "        if (n.type !== 'CallExpression' && n.type !== 'NewExpression') continue;",
  '        const name = calleeName(n.callee as Node);',
  "        if (name === 'eval') bad.push(rel(f) + ': eval(');",
  "        else if (name === 'Function') bad.push(rel(f) + ': ' + (n.type === 'NewExpression' ? 'new Function' : 'Function(') );",
  "        else if ((name === 'setTimeout' || name === 'setInterval') && isStringArg((n.arguments as Node[])[0])) bad.push(rel(f) + ': string timer');",
  '      }',
  '    }',
  '    expect(bad).toEqual([]);',
  '  });',
  '',
].join('\n');

const WORKER_OLD = [
  '    const starts = js().flatMap((f) => read(f).match(/new Worker\\([^)]*\\)/g) ?? []);',
  '    expect(starts.length).toBeGreaterThanOrEqual(2);',
  '    for (const s of starts) { expect(s).toMatch(/type\\s*:\\s*["\']module["\']/); expect(s).not.toMatch(/blob:|data:|https?:/); }',
].join('\n');
const WORKER_NEW = [
  '    const starts: string[] = [];',
  '    for (const f of js()) {',
  '      const ast = parseScript(read(f));',
  "      expect(ast, rel(f) + ' can be parsed').not.toBeNull();",
  '      for (const n of nodes(ast!)) {',
  "        if (n.type !== 'NewExpression' || calleeName(n.callee as Node) !== 'Worker') continue;",
  '        const [first, options] = n.arguments as Node[];',
  "        const url = first?.type === 'NewExpression' && calleeName(first.callee as Node) === 'URL' ? (first.arguments as Node[])[0] : first;",
  "        expect(url?.type === 'Literal' && typeof url.value === 'string', rel(f) + ': the worker file is a plain string').toBe(true);",
  '        const src = String((url as Node).value);',
  "        expect(src, 'a file of ours').not.toMatch(/^(blob:|data:|https?:|\\/\\/)/i);",
  "        const type = options?.type === 'ObjectExpression' ? (options.properties as Node[]).find((p) => p.type === 'Property' && ((p.key as Node).name === 'type' || (p.key as Node).value === 'type')) : undefined;",
  "        expect(type && (type.value as Node).type === 'Literal' && (type.value as Node).value === 'module', rel(f) + ': started as a module worker').toBe(true);",
  '        starts.push(src);',
  '      }',
  '    }',
  '    expect(starts.length).toBeGreaterThanOrEqual(2);',
].join('\n');

const text = readFileSync(resolve(root, file), 'utf8');
const problems = [];
const count = (s) => text.split(s).length - 1;
if (count(IMPORT_OLD) !== 1) problems.push('the playwright import line was not found exactly once');
if (count(TEST1_START) !== 1) problems.push('the first test was not found exactly once');
if (count(WORKER_OLD) !== 1) problems.push('the worker lines were not found exactly once');
const t1 = text.indexOf(TEST1_START); const t1e = t1 < 0 ? -1 : text.indexOf(TEST1_END, t1);
if (t1e < 0) problems.push('the end of the first test was not found');
if (problems.length) { process.stderr.write(`${file}: ${problems.join('; ')}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
let out = text.slice(0, t1) + TEST1_NEW + text.slice(t1e + TEST1_END.length);
out = out.replace(WORKER_OLD, () => WORKER_NEW).replace(IMPORT_OLD, () => HELPERS);
writeFileSync(resolve(root, file), out);
process.stdout.write(`amended ${file}\n`);
