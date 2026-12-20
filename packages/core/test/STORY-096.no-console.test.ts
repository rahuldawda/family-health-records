// STORY-096 AC1 (S5-0a): direct `console.*` use is a lint error everywhere except the logger modules, and it cannot be switched off with a comment.
// "Running the rule on samples": the root ESLint config (eslint.config.mjs) lints text under a virtual path, so what is tested is the shipped configuration.
// Second half: the source tree as it is today holds no console use and no `no-console` switch-off outside the logger modules (the repo scan).
// Contract: docs/testing/s5/S5-0a.md. The logger modules are exactly LOGGER_FILES below; a new one needs the qa-lead and the team lead.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../..');
const LOGGER_FILES = ['packages/core/src/logger.ts', 'backend/supabase/functions/_shared/log.ts'];

let eslint: ESLint;
beforeAll(() => {
  eslint = new ESLint({ cwd: ROOT, overrideConfigFile: join(ROOT, 'eslint.config.mjs') });
});

/** Lints `code` as if it lived at `path` (relative to the repo root); returns the rule ids of every message. */
async function lint(path: string, code: string): Promise<string[]> {
  const [r] = await eslint.lintText(code, { filePath: join(ROOT, path) });
  return (r?.messages ?? []).map((m) => m.ruleId ?? `fatal:${m.message}`);
}
const consoleErrors = async (path: string, code: string) => (await lint(path, code)).filter((id) => id !== 'fhr/no-literal-strings' && id !== '@typescript-eslint/no-unused-vars');

// Where product code lives: app and package source, and Edge Function code.
const PRODUCT_PATHS = [
  'packages/core/src/other.ts',
  'packages/ui/src/Other.ts',
  'packages/i18n/src/other.ts',
  'apps/web/src/other.ts',
  'apps/mobile/src/other.ts',
  'apps/mobile/modules/fhr-pdf/src/other.ts',
  'backend/supabase/functions/some-function/index.ts',
  'backend/supabase/functions/_shared/other.ts',
];
// Where printing is fine: tests, scripts, CLIs, e2e, ops jobs and the logger modules themselves.
const EXEMPT_PATHS = [
  ...LOGGER_FILES,
  'packages/core/test/some.test.ts',
  'apps/web/test/some.test.tsx',
  'backend/supabase/functions/tests/some.int.test.ts',
  'ops/some-job.ts',
  'scripts/ci/some.mjs',
  'apps/mobile/scripts/some.ts',
  'e2e/support/some.ts',
];

const METHODS = ['log', 'info', 'warn', 'error', 'debug', 'trace', 'dir', 'table', 'group', 'groupEnd', 'time', 'timeEnd', 'assert', 'count'];

describe('STORY-096 AC1 console is a lint error in product code', () => {
  it.each(PRODUCT_PATHS)('STORY-096 AC1 console.log in %s is a lint error', async (path) => {
    expect(await consoleErrors(path, "console.log('x');\n")).toContain('no-console');
  });

  it.each(METHODS)('STORY-096 AC1 console.%s is a lint error', async (m) => {
    expect(await consoleErrors('packages/core/src/other.ts', `console.${m}('x');\n`)).toContain('no-console');
  });

  it.each([
    ['an alias', "const c = console;\nc.log('x');\n"],
    ['a destructured method', "const { log } = console;\nlog('x');\n"],
    ['globalThis', "globalThis.console.log('x');\n"],
    ['window', "window.console.log('x');\n"],
    ['bracket access', "console['log']('x');\n"],
    ['a bound method', "const f = console.log.bind(console);\nf('x');\n"],
    ['a callback', "[1].forEach(console.log);\n"],
    ['a call through an object', "const o = { c: console };\no.c.warn('x');\n"],
  ])('STORY-096 AC1 %s is a lint error too (no way around the rule by renaming)', async (_what, code) => {
    const ids = await consoleErrors('apps/web/src/other.ts', code);
    expect(ids.length).toBeGreaterThan(0);
  });

  it.each([
    ['disable-next-line', "// eslint-disable-next-line no-console\nconsole.log('x');\n"],
    ['disable-line', "console.log('x'); // eslint-disable-line no-console\n"],
    ['a block disable', "/* eslint-disable no-console */\nconsole.log('x');\n"],
    ['a disable with a reason', "// eslint-disable-next-line no-console -- static text, no data\nconsole.error('x');\n"],
    ['a blanket disable', "/* eslint-disable */\nconsole.log('x');\n"],
  ])('STORY-096 AC1 %s does not switch the rule off in product code', async (_what, code) => {
    const ids = await consoleErrors('backend/supabase/functions/some-function/index.ts', code);
    expect(ids.length).toBeGreaterThan(0);
  });
});

describe('STORY-096 AC1 console is allowed where printing is the job', () => {
  it.each(EXEMPT_PATHS)('STORY-096 AC1 console.log in %s is not an error', async (path) => {
    expect(await consoleErrors(path, "console.log('x');\nconsole.error('y');\n")).not.toContain('no-console');
  });

  it('STORY-096 AC1 the logger modules are the only product files that may print', async () => {
    for (const path of PRODUCT_PATHS) expect(LOGGER_FILES).not.toContain(path);
    for (const path of LOGGER_FILES) expect(await consoleErrors(path, "console.info('x');\n")).toEqual([]);
  });

  it('STORY-096 AC1 a file named like the logger in another folder gets no exemption', async () => {
    expect(await consoleErrors('apps/web/src/logger.ts', "console.log('x');\n")).toContain('no-console');
    expect(await consoleErrors('packages/core/src/sub/logger.ts', "console.log('x');\n")).toContain('no-console');
    expect(await consoleErrors('backend/supabase/functions/some-function/log.ts', "console.log('x');\n")).toContain('no-console');
  });
});

// ---------- the repo scan: the code that exists today
const SKIP_DIRS = new Set(['node_modules', 'test', 'tests', 'scripts', 'android', 'ios', 'dist', 'build', '.expo', '.turbo', 'coverage', 'e2e', 'playwright-report', 'test-results']);
const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const NOT_PRODUCT = /\.(test|spec|config)\.[a-z]+$/;
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name) || name.startsWith('.')) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (SOURCE.test(name) && !NOT_PRODUCT.test(name) && !name.endsWith('.d.ts')) out.push(p);
  }
  return out;
}
const productFiles = (): string[] => {
  const roots = [...['apps', 'packages'].flatMap((d) => readdirSync(join(ROOT, d)).map((n) => join(ROOT, d, n))), join(ROOT, 'backend/supabase/functions')];
  return roots.filter((p) => statSync(p).isDirectory()).flatMap((p) => walk(p)).filter((f) => !LOGGER_FILES.includes(relative(ROOT, f).split(sep).join('/')));
};

describe('STORY-096 AC1 the source tree today', () => {
  it('STORY-096 AC1 the scan finds the product source (so a path change cannot make it pass vacuously)', () => {
    const files = productFiles().map((f) => relative(ROOT, f).split(sep).join('/'));
    expect(files.length).toBeGreaterThan(50);
    expect(files).toContain('apps/mobile/src/AppRoot.tsx');
    expect(files).toContain('apps/web/src/App.tsx');
    expect(files).toContain('backend/supabase/functions/sign-download/index.ts');
    expect(files).toContain('packages/core/src/index.ts');
  });

  it('STORY-096 AC1 no product file outside the logger modules uses console', () => {
    const offenders = productFiles()
      .filter((f) => readFileSync(f, 'utf8').split('\n').some((line) => !/^\s*(\/\/|\*|\/\*)/.test(line) && /\bconsole\s*(\.|\[)/.test(line)))
      .map((f) => relative(ROOT, f).split(sep).join('/'));
    expect(offenders).toEqual([]);
  });

  it('STORY-096 AC1 no product file outside the logger modules switches no-console off', () => {
    const offenders = productFiles()
      .filter((f) => /eslint-disable[^\n]*no-console/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(ROOT, f).split(sep).join('/'));
    expect(offenders).toEqual([]);
  });
});
