// STORY-096 AC1, AC2 (security follow-up to S5-0a): the registry rule cannot be walked around by renaming `log`, copying it, passing it as a callback, calling it as a
// member of the module, using the logger's building blocks in product code, or writing the errorCode key as a computed key. A local function that happens to be
// called `log` (a port, a parameter) is not the logger and is left alone.
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../..');
let eslint: ESLint;
beforeAll(() => { eslint = new ESLint({ cwd: ROOT, overrideConfigFile: join(ROOT, 'eslint.config.mjs') }); });
async function ids(path: string, code: string): Promise<string[]> {
  const [r] = await eslint.lintText(code, { filePath: join(ROOT, path) });
  return (r?.messages ?? []).map((m) => m.ruleId ?? `fatal:${m.message}`);
}
const APP = 'apps/mobile/src/other.ts';
const FN = 'backend/supabase/functions/some-function/index.ts';
const bad = (id: string[]) => expect(id).toContain('fhr/log-registry');

describe('STORY-096 AC2 log() cannot be renamed, copied or passed around', () => {
  it.each([
    ['a renamed import', "import { log as l } from '@fhr/core';\nl('view_log_failed');\n"],
    ['a copy', "import { log } from '@fhr/core';\nconst l = log;\nl('view_log_failed');\n"],
    ['a callback', "import { log } from '@fhr/core';\n['a'].forEach(log);\n"],
    ['a stored function', "import { log } from '@fhr/core';\nexport const x = { log };\n"],
    ['a namespace import', "import * as core from '@fhr/core';\ncore.log('view_log_failed');\n"],
    ['require and member', "require('@fhr/core').log('view_log_failed');\n"],
    ['dynamic import and member', "export async function f() { (await import('@fhr/core')).log('view_log_failed'); }\n"],
    ['createLogger in product code', "import { createLogger } from '@fhr/core';\nexport const l = createLogger((s) => s);\n"],
    ['formatLogLine in product code', "import { formatLogLine } from '@fhr/core';\nexport const s = formatLogLine('x');\n"],
    ['createLogger from the module itself', "import { createLogger } from '../../../packages/core/src/logger.ts';\nexport const l = createLogger((s) => s);\n"],
    ['a computed errorCode key', "import { log } from '@fhr/core';\nconst k = 'errorCode';\nlog('view_log_failed', { [k]: 'ok' });\n"],
    ['a computed key written as a literal', "import { log } from '@fhr/core';\nlog('view_log_failed', { ['errorCode']: 'ok' });\n"],
  ])('STORY-096 AC2 %s is a lint error in an app and in an Edge Function', async (_what, code) => {
    bad(await ids(APP, code));
    bad(await ids(FN, code));
  });

  it('STORY-096 AC2 the plain use still passes: import log, call log with a registered literal', async () => {
    expect(await ids(APP, "import { log } from '@fhr/core';\nlog('view_log_failed', { errorCode: 'ok', count: 1 });\n")).not.toContain('fhr/log-registry');
    expect(await ids(FN, "import { log } from '../_shared/log.ts';\nlog('view_log_failed');\n")).not.toContain('fhr/log-registry');
  });

  it('STORY-096 AC2 a local function or parameter called log is not the logger and is not checked', async () => {
    expect(await ids(APP, "export function f(log: (e: string) => void) { log('anything_goes'); const g = log; g('x'); }\n")).not.toContain('fhr/log-registry');
    expect(await ids(APP, "const log = (e: string) => e;\nexport const x = log('some_local_event');\n")).not.toContain('fhr/log-registry');
    expect(await ids(APP, "export const o = { log: 1 };\nexport const y = o.log;\n")).not.toContain('fhr/log-registry');
  });

  it('STORY-096 AC2 tests and the logger modules may use the building blocks', async () => {
    const code = "import { createLogger, formatLogLine } from '../src/logger.ts';\nexport const l = createLogger((s) => s);\nexport const s = formatLogLine('x');\n";
    expect(await ids('packages/core/test/some.test.ts', code)).not.toContain('fhr/log-registry');
    expect(await ids('packages/core/src/logger.ts', code)).not.toContain('fhr/log-registry');
  });
});
