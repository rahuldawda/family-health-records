#!/usr/bin/env node
// qa-lead amendment: a short number searched for in text that also holds random ids, times or tokens. Not applied by its author.
//   node docs/testing/s5-protected-amendments/amend-014-numbers-beside-random-ids.mjs --check   # report only
//   node docs/testing/s5-protected-amendments/amend-014-numbers-beside-random-ids.mjs           # apply (team lead)
//
// Cause (PR #167, job 158981453054): STORY-014 looks for the value "142" in our API's addresses; a random document id ended "-a142-e6041be87149".
// Each search now first takes out only the random parts, by their full shape, and searches what is left. The samples below run on every
// invocation and stop the script if a value would be hidden or an id would still match.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const check = process.argv.includes('--check');
const root = fileURLToPath(new URL('../../../', import.meta.url));

// The patterns as they are written into the tests (source text), and the same patterns used by the samples.
const UUID = String.raw`/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi`;
const TIME = String.raw`/20[2-9]\d-\d\d-\d\d[T ]\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d(:?\d\d)?)?/g`; // a time of this decade; a date of birth is not one
const TOKEN = String.raw`/eyJ[\w-]+\.[\w-]+\.[\w-]+/g`; // a signed token
const EXPIRY = String.raw`/expires_at\\*"?:\d{10}/g`; // the session's end, in seconds
const re = (src) => new RegExp(src.slice(1, src.lastIndexOf('/')), src.slice(src.lastIndexOf('/') + 1));
const strip = (text, ...patterns) => patterns.reduce((t, p) => t.replace(re(p), ''), text);

const id = '6b1c2d3e-9f00-4fe3-a142-e6041be87149';
const samples = [
  // [text, patterns, the number, must it still be found]
  ['http://127.0.0.1:54321/rest/v1/lab_values?value=142', [UUID], '142', true],
  [`http://127.0.0.1:54321/rest/v1/lab_values?id=eq.${id}`, [UUID], '142', false],
  [`http://127.0.0.1:54321/rest/v1/lab_values?id=eq.${id}&value=142`, [UUID], '142', true],
  ['http://127.0.0.1:54321/rest/v1/x?v=a142', [UUID], '142', true],
  [`["${id}","2026-12-23 10:14:21.195012+00"]`, [UUID, TIME], '1950', false],
  [`["${id}","1950-03-12"]`, [UUID, TIME], '1950', true],
  ['["born 1950"]', [UUID, TIME], '1950', true],
  ['{\\"access_token\\":\\"eyJhbGci.eyJ142.sig\\",\\"expires_at\\":1797777000}', [UUID, TIME, TOKEN, EXPIRY], '7777', false],
  [`{"user":"${id}","at":"2026-12-23T10:14:21.142Z","token":"eyJa.eyJ142.s"}`, [UUID, TIME, TOKEN, EXPIRY], '142', false],
  ['{"value":"142","result":7777}', [UUID, TIME, TOKEN, EXPIRY], '7777', true],
];
for (const [text, patterns, number, found] of samples) {
  if (strip(text, ...patterns).includes(number) !== found) {
    process.stderr.write(`sample failed: ${number} should ${found ? '' : 'not '}be found in ${text}\nNothing was changed.\n`);
    process.exit(1);
  }
}

const rm = (...patterns) => patterns.map((p) => `.replace(${p}, '')`).join('');
/** [file, old, new], each old exactly once */
const edits = [
  ['e2e/web/STORY-014-value-review.spec.ts',
    "expect(decodeURIComponent(u), u).not.toContain('142');",
    `expect(decodeURIComponent(u)${rm(UUID)}, u).not.toContain('142'); // without the ids, which are random and can spell any number`],
  ['e2e/web/STORY-014-value-review.spec.ts',
    'expect(dump).not.toMatch(/confirmed|rejected|verification_status|LDL|142|Synthetic/);',
    `expect(dump${rm(UUID, TIME, TOKEN, EXPIRY)}).not.toMatch(/confirmed|rejected|verification_status|LDL|142|Synthetic/); // without ids, times and tokens, which are random`],
  ['e2e/web/STORY-028-health-summary.spec.ts',
    'expect(state.blob).not.toContain(CANARY.text);',
    `expect(state.blob${rm(UUID, TIME, TOKEN, EXPIRY)}).not.toContain(CANARY.text); // without ids, times and tokens, which are random`],
  ['e2e/web/STORY-028-health-summary.spec.ts',
    'expect(logs.filter((l) => l.includes(CANARY.text) || ',
    `expect(logs.filter((l) => l${rm(UUID, TIME)}.includes(CANARY.text) || `],
  ['backend/supabase/functions/tests/STORY-101.withdraw-consent.int.test.ts',
    'const text = JSON.stringify(await db.rows(`select * from public.activity_log`));',
    `// the ids and times of the entries are random and can spell "1950"\n    const text = JSON.stringify(await db.rows(\`select * from public.activity_log\`))${rm(UUID, TIME)};`],
];

const files = new Map();
const problems = [];
for (const [file, from, to] of edits) {
  const text = files.get(file) ?? readFileSync(root + file, 'utf8');
  const found = text.split(from).length - 1;
  if (found !== 1) problems.push(`${file}: expected 1, found ${found}: ${JSON.stringify(from.slice(0, 90))}`);
  else files.set(file, text.split(from).join(to));
}
if (problems.length) {
  process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`);
  process.exit(1);
}
if (check) process.stdout.write(`check ok: ${samples.length} samples pass; ${edits.length} edits in ${files.size} files would apply\n`);
else {
  for (const [file, text] of files) writeFileSync(root + file, text);
  process.stdout.write(`applied: ${edits.length} edits in ${files.size} files\n`);
}
