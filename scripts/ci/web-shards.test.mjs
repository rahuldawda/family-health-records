// web-e2e shards (docs/CI.md): the sixteen shards together run exactly the full test list, and a new spec file can't be left out.
// The last test asks Playwright itself (`--list`, no browser, no server), so it needs the workspace installed (as in lint-types).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { PROJECTS, plan, readTimings, shardOf, specFiles } from '../../apps/web/e2e-shards/plan.mjs';

const root = resolve(import.meta.dirname, '../..');
const web = join(root, 'apps/web');
const specs = specFiles(join(root, 'e2e/web'));
const ci = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
const TOTAL = 16;
/** The step is cut off at 16 min and a slow runner takes 2 to 3 min more than planned. */
const MOST_SECONDS = 12 * 60;

const units = (shards) => shards.flatMap((s) => PROJECTS.flatMap((p) => s.files[p].map((f) => `${p} ${f}`))).sort();
const all = (files) => PROJECTS.flatMap((p) => files.map((f) => `${p} ${f}`)).sort();

test('every spec file of every browser is on exactly one shard', () => {
  assert.ok(specs.length > 50);
  assert.deepEqual(units(plan(specs, readTimings(), TOTAL)), all(specs));
});

test('no shard is planned over 12 min (docs/CI.md, "Refresh the timings"; if they are fresh, make the slow tests faster or add shards)', () => {
  assert.ok(Math.max(...plan(specs, readTimings(), TOTAL).map((s) => s.seconds)) <= MOST_SECONDS);
});

test('a new spec file is planned although timings.json does not know it, in a folder too', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fhr-specs-'));
  mkdirSync(join(dir, 'support'));
  mkdirSync(join(dir, 'deeper'));
  for (const f of ['old.spec.ts', 'zz-new.spec.ts', 'deeper/other.test.ts', 'support/seed.ts']) writeFileSync(join(dir, f), '');
  const files = specFiles(dir);
  assert.deepEqual(files, ['deeper/other.test.ts', 'old.spec.ts', 'zz-new.spec.ts']);
  assert.deepEqual(units(plan(files, { chromium: { 'old.spec.ts': 100 } }, TOTAL)), all(files));
  assert.deepEqual(units(plan(files, {}, 2)), all(files));
});

test('a wrong shard value stops the run instead of running nothing', () => {
  for (const bad of ['0/16', '17/16', '3', '3/0', 'a/b', '3/16 ']) assert.throws(() => shardOf(bad, specs, readTimings()), /FHR_E2E_SHARD/, bad);
});

test('CI: sixteen shards, each passing its number; the required check keeps its name', () => {
  assert.match(ci, /shard: \[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16\]\n/);
  assert.match(ci, /FHR_E2E_SHARD: \$\{\{ matrix\.shard \}\}\/\$\{\{ strategy\.job-total \}\}\n\s+run: pnpm --filter @fhr\/web exec playwright test\n/);
  assert.doesNotMatch(ci, /playwright test[^\n]*--shard/);
  assert.match(ci, /\n {2}web-e2e:\n {4}name: web-e2e\n/);
});

test("Playwright's own list: the union of the sixteen shards is the full list, no test twice", () => {
  const list = (shard) => {
    const env = { ...process.env, ...(shard ? { FHR_E2E_SHARD: shard } : {}) };
    if (!shard) delete env.FHR_E2E_SHARD;
    const out = execFileSync(join(web, 'node_modules/.bin/playwright'), ['test', '--list', '--reporter=json'], { cwd: web, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const ids = [];
    const walk = (suite, path) => {
      for (const spec of suite.specs ?? []) for (const t of spec.tests) ids.push(`${t.projectName} ${spec.file}:${spec.line} ${[...path, spec.title].join(' › ')}`);
      for (const child of suite.suites ?? []) walk(child, [...path, child.title]);
    };
    for (const suite of JSON.parse(out).suites) walk(suite, [suite.title]);
    return ids;
  };
  const full = list(undefined).sort();
  const sharded = Array.from({ length: TOTAL }, (_, i) => list(`${i + 1}/${TOTAL}`)).flat().sort();
  assert.ok(full.length > 2000);
  assert.equal(new Set(full).size, full.length);
  assert.deepEqual(sharded, full);
});
