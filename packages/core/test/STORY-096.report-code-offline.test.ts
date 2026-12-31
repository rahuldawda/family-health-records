// STORY-096 (security review of slices 5 and 6, S5-0a; S5-A9 and S5-A11 plans): two lint guards of the root ESLint config, tested on samples as the shipped configuration.
// 1. The folders of core that read, chart and rewrite a report cannot reach the network, the disk or a process. 2. The apps never read PostgREST's `details` or `hint`.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../..');
let eslint: ESLint;
beforeAll(() => { eslint = new ESLint({ cwd: ROOT, overrideConfigFile: join(ROOT, 'eslint.config.mjs') }); });

const GUARDS = ['no-restricted-globals', 'no-restricted-properties', 'no-restricted-syntax', '@typescript-eslint/no-restricted-imports'];
/** How many guard errors `code` gives at `path` (relative to the repo root). A sample that does not parse fails the test. */
async function guarded(path: string, code: string): Promise<number> {
  const [r] = await eslint.lintText(code, { filePath: join(ROOT, path) });
  const messages = r?.messages ?? [];
  expect(messages.filter((m) => m.fatal), code).toEqual([]);
  return messages.filter((m) => GUARDS.includes(m.ruleId ?? '')).length;
}

const PURE = ['packages/core/src/extraction/other.ts', 'packages/core/src/insights/other.ts', 'packages/core/src/pdf/other.ts'];
const REACHES_OUT = [
  "void fetch('/x');",
  "const f = fetch; void f('/x');",
  "void globalThis.fetch('/x');",
  "void window['fetch']('/x');",
  'new XMLHttpRequest();',
  "new WebSocket('wss://x.invalid');",
  "new EventSource('/x');",
  "navigator.sendBeacon('/x');",
  "import { readFileSync } from 'node:fs'; void readFileSync;",
  "import http from 'http'; void http;",
  "import { request } from 'node:https'; void request;",
  "import { connect } from 'node:net'; void connect;",
  "import { exec } from 'child_process'; void exec;",
  "export { readFile } from 'node:fs/promises';",
  "void import('node:fs');",
  "const n = 'node:fs'; void import(n);",
  "import { apiFetch } from '../api-fetch.ts'; void apiFetch;",
  "import { createClient } from '@supabase/supabase-js'; void createClient;",
  "import { createFamilyApi } from '../family-api.ts'; void createFamilyApi;",
  "import { createReviewApi } from '../review/api.ts'; void createReviewApi;",
  "import { createFamilyApi } from '../index.ts'; void createFamilyApi;",
  "import { createReviewApi } from '../review'; void createReviewApi;",
  "void import('../corrections');",
  "import { createFamilyApi } from '@fhr/core'; void createFamilyApi;",
  "void import('../family-api.ts');",
  "void import('../review/api.ts');",
  "void import('https://cdn.invalid/x.js');",
  "import axios from 'axios'; void axios;",
  "import * as FS from 'expo-file-system'; void FS;",
  "import { env } from 'node:process'; void env;",
  "const g = globalThis; void g;",
  "void (globalThis as unknown as { fetch: (u: string) => void }).fetch('/x');",
  "export const f = (fetchFn: typeof fetch) => fetchFn('/x');",
  "new Worker('/x.js');",
  "new Image().src = '/x';",
  "location.href = '/x';",
  "localStorage.setItem('a', 'b');",
];
const STAYS_HERE = [
  "import type { FamilyApi } from '../family-api.ts'; export type A = FamilyApi;",
  "import { markers } from '../markers/index.ts'; void markers;",
  "void import('./report-doc.ts');",
  'export const file = { fetch: 1 }.fetch;',
  "import { unzipSync } from 'fflate'; void unzipSync;",
  "import { PDFDocument } from '@cantoo/pdf-lib'; void PDFDocument;",
  'export const f = (document: { location: string }) => document.location;',
];

describe('STORY-096 report code runs on this device only', () => {
  it.each(PURE)('STORY-096 %s: the listed ways out are lint errors', async (path) => {
    for (const code of REACHES_OUT) expect(await guarded(path, code), code).toBeGreaterThan(0);
  });
  it.each(PURE)('STORY-096 %s: types, neighbours and own names are fine', async (path) => {
    for (const code of STAYS_HERE) expect(await guarded(path, code), code).toBe(0);
  });
  it('STORY-096 a comment does not switch the guards off', async () => {
    for (const code of [
      "// eslint-disable-next-line no-restricted-globals\nvoid fetch('/x');",
      "/* eslint-disable */\nvoid fetch('/x');",
      "/* eslint no-restricted-globals: \"off\" */\nvoid fetch('/x');",
      "// eslint-disable-next-line @typescript-eslint/no-restricted-imports\nimport { apiFetch } from '../api-fetch.ts'; void apiFetch;",
      "void import('node:fs'); // eslint-disable-line no-restricted-syntax",
    ]) expect(await guarded(PURE[0]!, code), code).toBeGreaterThan(0);
  });
  it('STORY-096 a file name that sounds like a script or a configuration does not switch them off', async () => {
    for (const path of ['packages/core/src/insights/chart.config.ts', 'packages/core/src/extraction/scripts/a.ts', 'packages/core/src/pdf/a.mjs']) {
      expect(await guarded(path, "void fetch('/x');"), path).toBeGreaterThan(0);
      expect(await guarded(path, 'const c = console; void c;'), path).toBeGreaterThan(0);
      expect(await guarded(path, "/* eslint-disable */\nvoid fetch('/x');"), path).toBeGreaterThan(0);
    }
  });
  it('STORY-096 console stays refused there too', async () => {
    expect(await guarded(PURE[0]!, "const c = console; void c;")).toBeGreaterThan(0);
    expect(await guarded(PURE[0]!, "void globalThis.console;")).toBeGreaterThan(0);
  });
  it('STORY-096 only the two files that ask the server may use apiFetch, and they may not use fetch or Node either', async () => {
    for (const path of ['packages/core/src/insights/chart-api.ts', 'packages/core/src/insights/document-info.ts']) {
      expect(await guarded(path, readFileSync(join(ROOT, path), 'utf8')), path).toBe(0);
      expect(await guarded(path, "void fetch('/x');"), path).toBeGreaterThan(0);
      expect(await guarded(path, "import { readFileSync } from 'node:fs'; void readFileSync;"), path).toBeGreaterThan(0);
    }
  });
});

describe('STORY-096 PostgREST `details` and `hint` are never read', () => {
  const READS = [
    'declare const j: { details: string }; export const x = j.details;', "declare const j: Record<string, string>; export const x = j['hint'];", 'declare const j: { error?: { hint: string } }; export const x = j.error?.hint;',
    'declare const e: { message: string; details: string }; const { message, details } = e; void message; void details;', 'declare const e: { hint: string }; const { hint: h } = e; void h;', "declare const e: { details: string }; const { 'details': d } = e; void d;",
    'declare const r: { error: { details: string } }; const { error: { details } } = r; void details;',
    'export const f = (p: { details: string }) => p.details;',
  ];
  it.each([
    'packages/core/src/other.ts', 'packages/core/src/insights/other.ts', 'packages/ui/src/other.ts', 'packages/ui/src/Other.tsx', 'apps/web/src/other.ts', 'apps/web/src/Other.tsx', 'apps/mobile/src/other.ts', 'apps/mobile/src/Other.tsx',
    'apps/mobile/app/other.tsx', 'apps/mobile/app/+native-intent.ts', 'apps/mobile/modules/fhr-pdf/index.ts',
  ])('STORY-096 %s: reading them or taking them out of an error is a lint error', async (path) => {
    for (const code of READS) expect(await guarded(path, code), code).toBeGreaterThan(0);
  });
  it('STORY-096 outside components a parameter may not take them out either', async () => {
    for (const path of ['packages/core/src/other.ts', 'apps/web/src/other.ts', 'apps/mobile/src/other.ts']) expect(await guarded(path, 'export const f = ({ hint }: { hint: string }) => hint;'), path).toBeGreaterThan(0);
  });
  it('STORY-096 the words of a control in a component are fine', async () => {
    for (const code of ['export const F = (p: { hint: string }) => p.hint;', 'export const G = (props: { hint: string }) => props.hint;', 'export const H = ({ hint }: { hint: string }) => hint;']) expect(await guarded('apps/mobile/src/Other.tsx', code), code).toBe(0);
  });
});
