#!/usr/bin/env node
// STORY-087 AC10: corrections.json of a saved download is exactly the expected list (order and keys; `at` as an instant). Prints entry numbers and key names only, never a value or a reason.
//   node scripts/ci/assert-export-corrections.mjs <expected.json> <corrections.json>
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const fail = (why) => { console.log(`::error title=STORY-087 AC10::${why}`); process.exit(1); };
const read = (path, what) => {
  let list;
  try { list = JSON.parse(readFileSync(path, 'utf8')); } catch { fail(`${what} cannot be read as JSON`); }
  if (!Array.isArray(list)) fail(`${what} is not a list`);
  return list.map((e) => (typeof e?.at === 'string' ? { ...e, at: Date.parse(e.at) } : e));
};

const [expectedPath, actualPath] = process.argv.slice(2);
const want = read(expectedPath, 'the expected list');
const got = read(actualPath, 'corrections.json');
if (got.length !== want.length) fail(`${got.length} entries, expected ${want.length}`);
for (const [i, w] of want.entries()) {
  const g = got[i] ?? {};
  const keys = [...new Set([...Object.keys(w), ...Object.keys(g)])].filter((k) => !isDeepStrictEqual(w[k], g[k]));
  if (keys.length) fail(`entry ${i + 1} differs in: ${keys.join(', ')}`);
}
console.log(`STORY-087 AC10: corrections.json is as expected (${got.length} entries)`);
