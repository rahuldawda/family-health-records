// STORY-096 AC1, AC2 (security review of S5-0a): log codes are registered literals, rule-config comments cannot switch the console rules off, and no alias of
// `console` is left in product code. Uses the shipped root ESLint config, like STORY-096.no-console.test.ts.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';
import { formatLogLine } from '../src/logger.ts';
import codes from '../src/log-codes.json' with { type: 'json' };

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../..');
let eslint: ESLint;
beforeAll(() => { eslint = new ESLint({ cwd: ROOT, overrideConfigFile: join(ROOT, 'eslint.config.mjs') }); });
async function ids(path: string, code: string): Promise<string[]> {
  const [r] = await eslint.lintText(code, { filePath: join(ROOT, path) });
  return (r?.messages ?? []).map((m) => m.ruleId ?? `fatal:${m.message}`);
}
const PRODUCT = 'apps/web/src/other.ts';
const IMP = "import { log } from '@fhr/core';\n";
const FN = 'backend/supabase/functions/some-function/index.ts';

describe('STORY-096 AC2 only registered literals reach log()', () => {
  it('STORY-096 AC2 a registered event and errorCode pass, with numbers as fields', async () => {
    expect(await ids(PRODUCT, IMP + "log('view_log_failed', { errorCode: 'rate_limited', count: 2, durationMs: 5 });\n")).not.toContain('fhr/log-registry');
    expect(await ids(PRODUCT, IMP + "log('invite_preview', { errorCode: a ? 'ok' : 'timeout' });\n")).not.toContain('fhr/log-registry');
  });
  it.each([
    ['a template event', 'log(`ldl_${value}`);\n'],
    ['a variable event', 'log(name);\n'],
    ['a concatenated event', "log('x_' + value);\n"],
    ['an unregistered literal event', "log('some_new_event');\n"],
    ['a computed errorCode', "log('view_log_failed', { errorCode: `code_${v}` });\n"],
    ['a variable errorCode', "log('view_log_failed', { errorCode: code });\n"],
    ['an unregistered errorCode', "log('view_log_failed', { errorCode: 'ldl_187' });\n"],
    ['a spread of fields', "log('view_log_failed', { ...extra });\n"],
    ['fields from a variable', "log('view_log_failed', fields);\n"],
    ['a conditional with one bad branch', "log('view_log_failed', { errorCode: a ? 'ok' : v });\n"],
  ])('STORY-096 AC2 %s is a lint error in an app and in an Edge Function', async (_what, code) => {
    expect(await ids(PRODUCT, IMP + code)).toContain('fhr/log-registry');
    expect(await ids(FN, IMP + code)).toContain('fhr/log-registry');
  });
  it('STORY-096 AC2 the logger modules and tests are not checked (they take any string, by contract)', async () => {
    expect(await ids('packages/core/test/some.test.ts', IMP + 'log(`x_${v}`);\n')).not.toContain('fhr/log-registry');
    expect(await ids('packages/core/src/logger.ts', IMP + 'log(`x_${v}`);\n')).not.toContain('fhr/log-registry');
  });
  it('STORY-096 AC2 every registered code is one the logger keeps as written', () => {
    for (const e of codes.events) expect(JSON.parse(formatLogLine(e)).event, e).toBe(e);
    for (const c of codes.errorCodes) expect(JSON.parse(formatLogLine('view_log_failed', { errorCode: c })).errorCode, c).toBe(c);
  });
});

describe('STORY-096 AC1 a rule-config comment cannot turn the console rules off', () => {
  it.each([
    '/* eslint no-console: "off" */\nconsole.log(1);\n',
    '/* eslint no-console: 0 */\nconsole.log(1);\n',
    '/* eslint no-restricted-globals: "off" */\nconst c = console;\nc.log(1);\n',
    '/*eslint no-console:off*/\nconsole.log(1);\n',
    '/* eslint no-restricted-properties: 0 */\nglobalThis.console.log(1);\n',
  ])('STORY-096 AC1 %j is still an error', async (code) => {
    const found = await ids(PRODUCT, code);
    expect(found.some((i) => i === 'no-console' || i === 'no-restricted-globals' || i === 'no-restricted-properties')).toBe(true);
  });
  it('STORY-096 AC1 a disable comment for another rule still works next to it', async () => {
    expect(await ids(PRODUCT, '// eslint-disable-next-line @typescript-eslint/no-explicit-any\nconst a: any = 1;\nexport { a };\n')).not.toContain('@typescript-eslint/no-explicit-any');
  });
});

// The repo scan of the protected test looks for `console.` and `console[`; an alias (`const c = console`) has neither. Here: the word as an identifier, outside comments.
const LINT_TOOL_FILES = ['packages/i18n/src/eslint/index.ts', 'packages/i18n/src/eslint/no-console-bypass.ts', 'packages/i18n/src/eslint/log-registry.ts'];
const SKIP = new Set(['node_modules', 'test', 'tests', 'scripts', 'android', 'ios', 'dist', 'build', '.expo', '.turbo', 'coverage', 'e2e']);
function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (SKIP.has(n) || n.startsWith('.')) continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(n) && !/\.(test|spec|config)\./.test(n) && !n.endsWith('.d.ts')) out.push(p);
  }
  return out;
}
describe('STORY-096 AC1 no alias of console in product code', () => {
  it('STORY-096 AC1 the identifier `console` appears only in the logger modules (and the lint tools that name it)', () => {
    const roots = [...['apps', 'packages'].flatMap((d) => readdirSync(join(ROOT, d)).map((n) => join(ROOT, d, n))), join(ROOT, 'backend/supabase/functions')].filter((p) => statSync(p).isDirectory());
    // the Android release-logging seams (M-86-1, S5-0b.md "Release logging on Android") silence console, so they name it
    const loggers = ['packages/core/src/logger.ts', 'backend/supabase/functions/_shared/log.ts', 'apps/mobile/src/release-logging.ts', 'apps/mobile/src/install-release-logging.ts', ...LINT_TOOL_FILES];
    const offenders = roots.flatMap((r) => walk(r)).map((f) => relative(ROOT, f).split(sep).join('/')).filter((f) => !loggers.includes(f))
      .filter((f) => readFileSync(join(ROOT, f), 'utf8').split('\n').some((l) => !/^\s*(\/\/|\*|\/\*)/.test(l) && /\bconsole\b/.test(l)));
    expect(offenders).toEqual([]);
  });
});
