// Key checker: every key used in apps/ and packages/ui exists in the catalogue and every catalogue
// key is used. Node built-ins only, erasable TypeScript only, so CI runs it before `pnpm install`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', '.expo', '.turbo', 'test', 'tests', 'android', 'ios', 'coverage']);
const SOURCE_FILE = /\.(ts|tsx|js|jsx)$/;
const TEST_FILE = /\.(test|spec)\./;

const uniqueSorted = (xs: Iterable<string>): string[] => [...new Set(xs)].sort();

export function flattenCatalogue(obj: object, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v !== null && typeof v === 'object') keys.push(...flattenCatalogue(v, `${prefix}${k}.`));
    else keys.push(`${prefix}${k}`.replace(PLURAL_SUFFIX, ''));
  }
  return prefix === '' ? uniqueSorted(keys) : keys;
}

export function extractUsedKeys(source: string): string[] {
  const keys: string[] = [];
  const call = /(?<![\w$])t\(\s*(['"])([^'"\n]+)\1/g;
  const trans = /\bi18nKey\s*=\s*(?:\{\s*)?(['"])([^'"\n]+)\1/g;
  for (const re of [call, trans]) for (const m of source.matchAll(re)) keys.push(m[2] as string);
  return uniqueSorted(keys);
}

export function checkKeys(o: { catalogueKeys: string[]; usedKeys: string[] }): { missing: string[]; unused: string[] } {
  const cat = new Set(o.catalogueKeys);
  const used = new Set(o.usedKeys);
  return {
    missing: uniqueSorted([...used].filter((k) => !cat.has(k))),
    unused: uniqueSorted([...cat].filter((k) => !used.has(k))),
  };
}

export function findConcatenation(source: string): number[] {
  const patterns = [/(?<![\w$])t\([^)]*\)\s*\+/, /\+\s*(?:i18n\.)?t\(/, /\$\{\s*(?:i18n\.)?t\(/];
  const lines: number[] = [];
  source.split('\n').forEach((line, i) => {
    if (patterns.some((p) => p.test(line))) lines.push(i + 1);
  });
  return lines;
}

function walk(dir: string, out: string[]): void {
  let entries: string[];
  try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) { if (!SKIP_DIRS.has(name)) walk(p, out); }
    else if (SOURCE_FILE.test(name) && !TEST_FILE.test(name)) out.push(p);
  }
}

export function checkRepo(root: string): {
  catalogueKeys: string[]; usedKeys: string[]; missing: string[]; unused: string[];
  concatenations: { file: string; line: number }[];
} {
  const localeDir = join(root, 'packages/i18n/locales/en');
  const merged: Record<string, unknown> = {};
  for (const f of readdirSync(localeDir).filter((n) => n.endsWith('.json')).sort()) {
    Object.assign(merged, JSON.parse(readFileSync(join(localeDir, f), 'utf8')));
  }
  const catalogueKeys = flattenCatalogue(merged);
  const files: string[] = [];
  walk(join(root, 'apps'), files);
  walk(join(root, 'packages/ui'), files);
  const used = new Set<string>();
  const concatenations: { file: string; line: number }[] = [];
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    for (const k of extractUsedKeys(src)) used.add(k);
    for (const line of findConcatenation(src)) concatenations.push({ file: relative(root, file).split('\\').join('/'), line });
  }
  const usedKeys = uniqueSorted(used);
  return { catalogueKeys, usedKeys, ...checkKeys({ catalogueKeys, usedKeys }), concatenations };
}

function main(): void {
  const root = resolve(import.meta.dirname, '../../..');
  const r = checkRepo(root);
  if (r.missing.length === 0 && r.unused.length === 0 && r.concatenations.length === 0) {
    process.stdout.write('ok\n');
    return;
  }
  const out: string[] = [];
  for (const k of r.missing) out.push(`missing from catalogue: ${k}`);
  for (const k of r.unused) out.push(`unused catalogue key: ${k}`);
  for (const c of r.concatenations) out.push(`concatenated t(): ${c.file}:${c.line}`);
  process.stderr.write(`${out.join('\n')}\n`);
  process.exitCode = 1;
}

if (import.meta.main) main();
