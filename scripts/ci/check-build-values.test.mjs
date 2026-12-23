// Self-test for scripts/ci/check-build-values.mjs and the two workflows that build for production. Run: node --test scripts/ci/check-build-values.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { missingValues, REQUIRED } from './check-build-values.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const script = fileURLToPath(new URL('./check-build-values.mjs', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
const full = (target) => Object.fromEntries(Object.keys(REQUIRED[target]).map((n) => [n, 'x-value']));
const run = (target, env) => spawnSync(process.execPath, [script, target], { env, encoding: 'utf8' });

test('every required value present passes; each one unset or blank is named', () => {
  for (const target of ['web', 'mobile']) {
    assert.deepEqual(missingValues(target, full(target)), []);
    for (const name of Object.keys(REQUIRED[target])) {
      for (const bad of [undefined, '', '  ']) assert.match(missingValues(target, { ...full(target), [name]: bad }).join(), new RegExp(`^${name} \\(repository (variable|secret) `));
    }
  }
});
test('the command fails with the names and never prints a value', () => {
  const bad = run('mobile', { ...full('mobile'), EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: '' });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /title=Build value missing::.*EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID \(repository variable GOOGLE_WEB_CLIENT_ID\)/);
  assert.doesNotMatch(bad.stdout + bad.stderr, /x-value/);
  assert.equal(run('web', full('web')).status, 0);
  assert.equal(run('ios', {}).status, 2);
});

function sources(dir, out = []) {
  for (const e of readdirSync(join(root, dir))) {
    const p = `${dir}/${e}`;
    if (['node_modules', 'android', 'ios', 'test', 'dist'].includes(e)) continue;
    if (statSync(join(root, p)).isDirectory()) sources(p, out); else if (/\.(ts|tsx)$/.test(e)) out.push(p);
  }
  return out;
}
// APP_VERSION is defined by vite.config.ts itself; E2E_* switches are never set in a production build.
const readBy = (dirs, prefix) => [...new Set(dirs.flatMap((d) => sources(d)).flatMap((f) => read(f).match(new RegExp(`\\b${prefix}_[A-Z0-9_]*[A-Z0-9]\\b`, 'g')) ?? []))]
  .filter((n) => !n.startsWith(`${prefix}_E2E`) && n !== 'VITE_APP_VERSION');
test('every value the app sources read is required of the build', () => {
  for (const [target, dirs, prefix] of [['web', ['apps/web/src'], 'VITE'], ['mobile', ['apps/mobile/src', 'apps/mobile/modules'], 'EXPO_PUBLIC']]) {
    const names = readBy(dirs, prefix);
    assert.ok(names.length >= 3, `${target}: ${names}`);
    assert.deepEqual(names.filter((n) => !Object.hasOwn(REQUIRED[target], n)), [], target);
  }
});

/** The steps of a workflow that hold `marker` in their text. */
const steps = (workflow, marker) => read(workflow).split(/\n {6}- /).filter((s) => s.includes(marker));
test('release.yml and deploy-web.yml hand every required value to the check and to each build step', () => {
  for (const [workflow, marker, target, count] of [
    ['.github/workflows/release.yml', 'check-build-values.mjs mobile', 'mobile', 1],
    ['.github/workflows/release.yml', 'run prebuild:android', 'mobile', 1],
    ['.github/workflows/release.yml', 'gradlew assembleRelease', 'mobile', 1],
    ['.github/workflows/deploy-web.yml', 'check-build-values.mjs web', 'web', 1],
    ['.github/workflows/deploy-web.yml', 'pnpm --filter @fhr/web build', 'web', 1],
  ]) {
    const found = steps(workflow, marker);
    assert.equal(found.length, count, `${workflow}: ${marker}`);
    for (const [name, from] of Object.entries(REQUIRED[target])) {
      const [kind, source] = from.split(' ');
      assert.ok(found[0].includes(`${name}: \${{ ${kind === 'secret' ? 'secrets' : 'vars'}.${source} }}`), `${workflow}, ${marker}: ${name}`);
    }
  }
});
test('the release build runs the release-only text gates', () => {
  const [gate] = steps('.github/workflows/release.yml', 'STORY-091.release-texts');
  assert.match(gate ?? '', /FHR_RELEASE_GATES: "1"/);
  assert.match(gate ?? '', / test\/STORY-111\.install-guide\.test\.ts/);
});
test('a production web deploy runs the release-only text gates before it builds, and nothing lets them fail quietly', () => {
  const [gate] = steps('.github/workflows/deploy-web.yml', 'STORY-091.release-texts');
  assert.match(gate ?? '', /FHR_RELEASE_GATES: "1"/);
  assert.match(gate ?? '', /if: inputs\.target == 'production'\n/);
  assert.doesNotMatch(gate ?? '', /continue-on-error|\|\| true/);
  const text = readFileSync(new URL('../../.github/workflows/deploy-web.yml', import.meta.url), 'utf8');
  assert.ok(text.indexOf('STORY-091.release-texts') < text.indexOf('run: pnpm --filter @fhr/web build'));
});
test('both release-only text gates name the sign-off test too, and both files exist (vitest runs the other one silently when a name is wrong)', () => {
  for (const workflow of ['.github/workflows/release.yml', '.github/workflows/deploy-web.yml']) {
    const [gate] = steps(workflow, 'STORY-091.release-texts');
    for (const file of ['test/STORY-091.release-texts.test.ts', 'test/STORY-091.release-signoffs.test.ts']) {
      assert.ok(gate?.includes(` ${file}`), `${workflow}: ${file}`);
      assert.ok(existsSync(new URL(`../../ops/${file}`, import.meta.url)), file);
    }
  }
});
test('a preview web deploy says in the job summary what is not signed off', () => {
  const [step] = steps('.github/workflows/deploy-web.yml', 'consent-signoffs.mjs summary');
  assert.match(step ?? '', /if: inputs\.target != 'production'\n/);
});
