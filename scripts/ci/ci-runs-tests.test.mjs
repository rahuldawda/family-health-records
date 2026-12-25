// A script test nobody runs guards nothing (security SR1: dev-client-release.test.mjs was in no workflow). Every scripts/ci/*.test.mjs is run by ci.yml.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const ROOT = resolve(import.meta.dirname, '../..');
/** file name: why ci.yml does not run it. Empty on purpose. */
const EXCEPTIONS = {};

const notRun = (files, workflow, exceptions) => {
  const commands = workflow.split('\n').filter((line) => !line.trim().startsWith('#') && /\bnode --test\b/.test(line));
  const run = new Set(commands.flatMap((line) => line.split(/\s+/)));
  return files.filter((file) => !run.has(`scripts/ci/${file}`) && !(file in exceptions));
};

test('every scripts/ci/*.test.mjs is run by ci.yml', () => {
  const files = readdirSync(resolve(ROOT, 'scripts/ci')).filter((f) => f.endsWith('.test.mjs'));
  assert.ok(files.length > 30, `found ${files.length}`);
  assert.deepEqual(notRun(files, readFileSync(resolve(ROOT, '.github/workflows/ci.yml'), 'utf8'), EXCEPTIONS), [], 'add it to a `node --test` line of ci.yml, or to EXCEPTIONS with the reason');
});

test('a file that is only named in a comment, or not at all, is found', () => {
  const workflow = '  # node --test scripts/ci/a.test.mjs\n  run: node --test scripts/ci/b.test.mjs\n  # scripts/ci/c.test.mjs\n';
  assert.deepEqual(notRun(['a.test.mjs', 'b.test.mjs', 'c.test.mjs'], workflow, {}), ['a.test.mjs', 'c.test.mjs']);
  for (const [file, why] of Object.entries(EXCEPTIONS)) assert.ok(why.length > 20, `${file} needs a reason`);
});
