#!/usr/bin/env node
// Amendment (qa-lead's design of 31 Dec 2026, first half; test SET-UP only, no assertion of a test changes). Main run 52968993478, job 164022595323: `create-upload answered 503` in a seed, at the
// moment the first edge workers of the job were retired. The helper names only the status, so nobody can tell an empty 503 (the runtime cut the connection; docs/CI.md, "Edge runtime workers")
// from one of ours. Now a set-up request that ends with an answer that is not 2xx says on stderr what the answer held: an empty body, or the fixed code in it. Never the body itself.
// What is repeated does not change: only the runtime's own 500, once. The self-test keeps every case it had and gets one more.
//
//   node docs/testing/s5-protected-amendments/amend-setup-answer-said.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-setup-answer-said.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const RETRY = 'e2e/support/setup-retry.ts';
const TEST = 'scripts/ci/setup-retry.test.mjs';
const lines = (...l) => `${l.join('\n')}\n`;

const SEND_OLD = lines(
  '/** Sends once, and once more only when the first answer proves our function never saw the request. Each repeat is one `fhr-flake` annotation (the flake ledger counts it). */',
  'export async function sendSetup(name: string, send: () => Promise<Response>): Promise<Response> {',
  '  const first = await send();',
  '  if (!(await neverReachedFunction(first))) return first;',
  "  // stderr, not stdout: run-maestro.sh reads the stdout of some seeds. The Actions runner reads workflow commands from both.",
  '  process.stderr.write(`\\n::warning title=fhr-flake::label=worker-retired-setup class=edge-runtime ${name} did not reach the function (runtime 500); repeating the set-up request once\\n`);',
  '  return send();',
  '}',
);
const SEND_NEW = lines(
  '/** What an answer held, in words that are safe to print: that it was empty, a fixed code, or a size. Never the body itself. */',
  'export async function describeAnswer(res: Response): Promise<string> {',
  '  const text = await res.clone().text().catch(() => null);',
  "  if (text === null) return 'a body that could not be read';",
  "  if (text === '') return 'an empty body';",
  '  if (await neverReachedFunction(res)) return "the runtime\'s own 500";',
  '  let body: unknown = null;',
  '  try { body = JSON.parse(text); } catch { /* not JSON: only the size is said */ }',
  "  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;",
  "  if (typeof b.error === 'string' && /^[a-z][a-z_]{0,39}$/.test(b.error)) return `the code ${b.error}`; // ours: {\"error\": <code>}",
  "  if (typeof b.code === 'string' && /^[A-Z][A-Z_]{0,39}$/.test(b.code)) return `the runtime code ${b.code}`;",
  '  return `a body of ${text.length} characters without a fixed code`;',
  '}',
  '',
  '/** An answer that is not 2xx fails the set-up, and the caller names only its status: what it held is said here. */',
  'async function reported(name: string, res: Response): Promise<Response> {',
  '  if (!res.ok) process.stderr.write(`\\nset-up request ${name} answered ${res.status} with ${await describeAnswer(res)}\\n`);',
  '  return res;',
  '}',
  '',
  '/** Sends once, and once more only when the first answer proves our function never saw the request. Each repeat is one `fhr-flake` annotation (the flake ledger counts it). */',
  'export async function sendSetup(name: string, send: () => Promise<Response>): Promise<Response> {',
  '  const first = await send();',
  '  if (!(await neverReachedFunction(first))) return reported(name, first);',
  "  // stderr, not stdout: run-maestro.sh reads the stdout of some seeds. The Actions runner reads workflow commands from both.",
  '  process.stderr.write(`\\n::warning title=fhr-flake::label=worker-retired-setup class=edge-runtime ${name} did not reach the function (runtime 500); repeating the set-up request once\\n`);',
  '  return reported(name, await send());',
  '}',
);

const NEW_TEST = `
test('a failed set-up request says what the answer held, never the body', async () => {
  for (const [answer, words] of [
    [[503, null], '503 with an empty body'],
    [[503, { error: 'try_again_later' }], '503 with the code try_again_later'],
    [[500, { code: 'WORKER_ERROR', message: 'made-up detail' }], '500 with the runtime code WORKER_ERROR'],
    [[400, { error: 'Made-up Person 1980' }], '400 with a body of 31 characters without a fixed code'],
    [[502, '<p>made-up detail</p>'], '502 with a body of 21 characters without a fixed code'],
  ]) {
    const { said, res } = await run([answer]);
    assert.deepEqual(said, [\`\\nset-up request redeem-invite answered \${words}\\n\`]);
    assert.equal(await res.text(), answer[1] === null ? '' : typeof answer[1] === 'string' ? answer[1] : JSON.stringify(answer[1])); // the caller can still read it
  }
  assert.deepEqual((await run([RETIRED, RETIRED])).said, ["\\nset-up request redeem-invite answered 500 with the runtime's own 500\\n"]);
});
`;

const LAST_CASE = lines(
  "    [409, { error: 'invite_used' }],",
  '  ]) {',
  '    const { res, lines, seen: n } = await run([answer]);',
  '    assert.equal(res.status, answer[0]);',
  '    assert.equal(n, 1, JSON.stringify(answer));',
  '    assert.equal(lines.length, 0);',
  '  }',
  '});',
);

/** [file, old text (once), new text] */
const EDITS = [
  [RETRY, SEND_OLD, SEND_NEW],
  [
    TEST,
    lines(
      'async function run(answers) {',
      '  queue = [...answers];',
      '  seen = 0;',
      '  const lines = [];',
      '  const write = process.stderr.write.bind(process.stderr);',
      "  process.stderr.write = (s, ...rest) => (String(s).includes('::warning') ? (lines.push(String(s)), true) : write(s, ...rest));",
      '  try {',
      "    const res = await sendSetup('redeem-invite', () => fetch(url, { method: 'POST', body: '{}' }));",
      '    return { res, lines, seen };',
      '  } finally {',
      '    process.stderr.write = write;',
      '  }',
      '}',
    ),
    lines(
      '/** Runs `work` and keeps what it writes for the log: `lines` are the annotations, `said` the lines about a failed answer. */',
      'async function quiet(work) {',
      '  const lines = [];',
      '  const said = [];',
      '  const write = process.stderr.write.bind(process.stderr);',
      "  process.stderr.write = (s, ...rest) => { const to = String(s).includes('::warning') ? lines : String(s).startsWith('\\nset-up request ') ? said : null; return to ? (to.push(String(s)), true) : write(s, ...rest); };",
      '  try {',
      '    return { result: await work(), lines, said };',
      '  } finally {',
      '    process.stderr.write = write;',
      '  }',
      '}',
      '',
      'async function run(answers) {',
      '  queue = [...answers];',
      '  seen = 0;',
      "  const { result: res, lines, said } = await quiet(() => sendSetup('redeem-invite', () => fetch(url, { method: 'POST', body: '{}' })));",
      '  return { res, lines, said, seen };',
      '}',
    ),
  ],
  [TEST, LAST_CASE, LAST_CASE + NEW_TEST],
];

const texts = new Map();
const changed = new Set();
for (const [file, from, to] of EDITS) {
  const text = texts.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  texts.set(file, text);
  if (text.includes(to)) continue;
  const found = text.split(from).length - 1;
  if (found !== 1) { process.stderr.write(`${file}: expected the old text once, found it ${found} times: ${from.slice(0, 80)}\nNothing was changed.\n`); process.exit(1); }
  texts.set(file, text.replace(from, () => to));
  changed.add(file);
}
if (changed.size === 0) { process.stdout.write('already applied\n'); process.exit(0); }
for (const file of changed) {
  if (!check) writeFileSync(resolve(root, file), texts.get(file));
  process.stdout.write(`${check ? 'would change' : 'changed'} ${file}\n`);
}
