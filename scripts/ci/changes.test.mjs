// Self-test for scripts/ci/changes.mjs. Run: node --test scripts/ci/changes.test.mjs
// The `changes` CI job runs it before trusting the script.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { decide, DOC_INPUTS, JOBS } from './changes.mjs';

const packages = [
  { name: '@fhr/backend', path: 'backend/supabase' },
  { name: '@fhr/core', path: 'packages/core' },
  { name: '@fhr/e2e', path: 'e2e' },
  { name: '@fhr/i18n', path: 'packages/i18n' },
  { name: '@fhr/mobile', path: 'apps/mobile' },
  { name: '@fhr/ops', path: 'ops' },
  { name: '@fhr/ui', path: 'packages/ui' },
  { name: '@fhr/web', path: 'apps/web' },
];
const protectedTests = ['packages/core/test/a.test.ts'];
const ran = (r) => JOBS.filter((j) => r.run[j]);
const ALL = JOBS;

test('docs only: lint-types and security', () => {
  const r = decide(['docs/CI.md', 'README.md', 'apps/web/README.md'], packages, [], protectedTests);
  assert.deepEqual(ran(r), ['lint-types', 'security']);
});

test('agent configuration only (not the protected-test list): lint-types and security', () => {
  assert.deepEqual(ran(decide(['.claude/agents/qa-lead.md', '.claude/hooks/x.mjs'], packages, [], protectedTests)), ['lint-types', 'security']);
});

test('web-only change: unit and web-e2e, plus the two always-on jobs', () => {
  const r = decide(['apps/web/src/main.tsx'], packages, ['@fhr/web'], protectedTests);
  assert.deepEqual(ran(r), ['lint-types', 'unit', 'web-e2e', 'security']);
});

test('packages/core change: unit and golden, nothing that needs a browser, emulator or database', () => {
  const r = decide(['packages/core/src/index.ts'], packages, ['@fhr/core'], protectedTests);
  assert.deepEqual(ran(r), ['lint-types', 'unit', 'golden', 'security']);
});

test('i18n change reaches both apps through the dependency graph', () => {
  const r = decide(['packages/i18n/src/en.json'], packages, ['@fhr/i18n', '@fhr/web', '@fhr/mobile'], protectedTests);
  assert.deepEqual(ran(r), ['lint-types', 'unit', 'web-e2e', 'android', 'security']);
});

test('backend migration: every job that starts the local backend', () => {
  const r = decide(['backend/supabase/migrations/1.sql'], packages, ['@fhr/backend'], protectedTests);
  assert.deepEqual(ran(r), ['lint-types', 'unit', 'db', 'functions', 'web-e2e', 'android', 'security']);
});

test('shared e2e support code (stand-in provider, seed) runs functions, web-e2e and android', () => {
  assert.deepEqual(ran(decide(['e2e/support/standin-oidc.ts'], packages, ['@fhr/e2e'], protectedTests)), ['lint-types', 'functions', 'web-e2e', 'android', 'security']);
});

test('packages/core is used by both apps, so web-e2e and android follow through the graph', () => {
  const r = decide(['packages/core/src/index.ts'], packages, ['@fhr/core', '@fhr/web', '@fhr/mobile'], protectedTests);
  assert.deepEqual(ran(r), ['lint-types', 'unit', 'golden', 'web-e2e', 'android', 'security']);
});

test('Maestro flow runs android only; Playwright spec runs web-e2e only', () => {
  assert.deepEqual(ran(decide(['e2e/mobile/a.yaml'], packages, ['@fhr/e2e'], protectedTests)), ['lint-types', 'android', 'security']);
  assert.deepEqual(ran(decide(['e2e/web/a.spec.ts'], packages, ['@fhr/e2e'], protectedTests)), ['lint-types', 'web-e2e', 'security']);
});

test('fixtures feed unit and golden', () => {
  assert.deepEqual(ran(decide(['fixtures/reports/x/expected.json'], packages, [], protectedTests)), ['lint-types', 'unit', 'golden', 'security']);
});

for (const f of [
  'pnpm-lock.yaml', 'package.json', 'turbo.json', 'tsconfig.base.json', 'eslint.config.mjs', '.nvmrc',
  '.github/workflows/ci.yml', '.github/dependabot.yml', '.claude/protected-tests.txt', '.claude/protected-tests.d/story-087.txt', 'scripts/ci/timing.sh',
  'ops/vitest.config.ts', 'apps/web/playwright.config.ts', 'ops/test/helpers/workflow.ts', 'e2e/package.json',
  'packages/core/test/a.test.ts', // listed in the protected-test list
  'something-new-at-the-root.txt', // unknown: fail safe
]) {
  test(`runs everything: ${f}`, () => {
    assert.deepEqual(ran(decide([f, 'docs/a.md'], packages, ['@fhr/web'], protectedTests)), ALL);
  });
}

test('a package missing from the job table runs everything', () => {
  assert.deepEqual(ran(decide(['apps/new/a.ts'], [...packages, { name: '@fhr/new', path: 'apps/new' }], ['@fhr/new'], protectedTests)), ALL);
});

test('an empty change list runs everything', () => {
  assert.deepEqual(ran(decide([], packages, [], protectedTests)), ALL);
});

// Unit tests read files that belong to no package they depend on; a PR that changes only those must still run them.
test('backend change runs unit: the core and ops tests read backend files', () => {
  const r = decide(['backend/supabase/functions/_shared/authed.ts'], packages, ['@fhr/backend'], protectedTests);
  assert.equal(r.run.unit, true);
});

test('compliance documents run unit, although they are under docs/: tests compare with them', () => {
  const r = decide(['docs/compliance/DISCLAIMER.md'], packages, [], protectedTests);
  assert.deepEqual(ran(r), ['lint-types', 'unit', 'security']);
});

test('consent versions also run functions: the shared seed imports them', () => {
  const r = decide(['packages/core/src/consent-versions.ts'], packages, ['@fhr/core'], protectedTests);
  assert.equal(r.run.functions, true);
});

// Turborepo hashes a package's own files and its declared dependencies only. Our tests and type checks read more
// than that (other packages, fixtures, docs, tsconfig.base.json), so a replayed result can hide a failure.
test('no task that gives a pass or fail verdict is cached', () => {
  const { tasks } = JSON.parse(readFileSync(new URL('../../turbo.json', import.meta.url), 'utf8'));
  for (const name of Object.keys(tasks).filter((n) => n !== 'build' && n !== 'dev')) {
    assert.equal(tasks[name].cache, false, `turbo.json task "${name}" must set "cache": false`);
  }
});

test('a document that a test reads runs the job of that test, although the change is documentation only', () => {
  const guide = decide(['docs/INSTALL_GUIDE.md'], packages, [], protectedTests);
  assert.deepEqual(ran(guide), ['lint-types', 'unit', 'security']);
  assert.match(guide.reason, /tests read docs\/INSTALL_GUIDE\.md/);
  assert.deepEqual(ran(decide(['docs/compliance/consent-texts/x.md', 'docs/a.md'], packages, [], protectedTests)), ['lint-types', 'unit', 'web-e2e', 'security']);
});

test('every document an ops test names is in DOC_INPUTS', () => {
  // docs/STATUS.md is read by a release-only test of STORY-091 alone, so a pull request has nothing to run for it.
  const releaseOnly = new Set(['docs/STATUS.md']);
  const dir = new URL('../../ops/test/', import.meta.url);
  const named = readdirSync(dir).filter((f) => f.endsWith('.ts'))
    .flatMap((f) => [...readFileSync(new URL(f, dir), 'utf8').matchAll(/['"](docs\/[A-Za-z0-9_./-]+)['"]/g)].map((m) => m[1]));
  assert.ok(named.includes('docs/compliance/consent-texts'), String(named));
  for (const path of named) {
    if (releaseOnly.has(path)) continue;
    const probe = /\.[a-z]+$/.test(path) ? path : `${path}/x.md`;
    assert.ok(DOC_INPUTS.some(([re]) => re.test(probe)), `${path} is read by an ops test and is not in DOC_INPUTS (scripts/ci/changes.mjs)`);
  }
});
