// The Android flows run in parallel parts (docs/CI.md, "Android in parallel parts"). This proves that every flow and driver in e2e/mobile still runs in some part, that ci.yml runs exactly the parts of
// scripts/ci/android-parts.sh, and that the required check `android` passes only when the build and every part passed. Run: node --test scripts/ci/android-parts.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const ROOT = resolve(import.meta.dirname, '../..');
const read = (p) => readFileSync(resolve(ROOT, p), 'utf8');
const mobile = readdirSync(resolve(ROOT, 'e2e/mobile'));
const FLOWS = mobile.filter((f) => f.endsWith('.yaml')).map((f) => f.slice(0, -5));
const DRIVERS = mobile.filter((f) => f.endsWith('.sh')).map((f) => f.slice(0, -3));
// In e2e/mobile but run by no CI job, before the split as after it. An entry that starts to run, or whose file goes, fails the test: keep the list true.
const NOT_RUN = ['STORY-068-leave-group', 'STORY-072-calm-mode-setup', 'STORY-073-calm-shell', 'STORY-090-disclaimer-offline', 'STORY-090-disclaimer-onboarding', 'STORY-101-withdraw-consent'];

const bash = (script) => {
  const r = spawnSync('bash', ['-c', script], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim().split(/\s+/);
};
const PARTS = bash('. scripts/ci/android-parts.sh; echo "$ANDROID_PARTS"');
const GROUPS = Object.fromEntries(PARTS.map((p) => [p, bash(`. scripts/ci/android-parts.sh; android_part_groups ${p}`)]));

const code = (text) => text.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
/** every shell function of the harness: name -> body without comment lines */
export function functionsOf(sources) {
  const found = new Map();
  for (const src of sources) {
    for (const m of code(src).matchAll(/^([A-Za-z_][A-Za-z0-9_]*)\(\) \{(.*\}[ \t]*(?:#.*)?$|[\s\S]*?^\}$)/gm)) found.set(m[1], m[2]);
  }
  return found;
}
/** flow names a piece of shell runs: run_flow "X", the drivers' `flow X`, a path to X.yaml, or a `flows="X Y"` list */
export function flowsIn(body) {
  const names = [];
  for (const re of [/\brun_flow "?([A-Za-z0-9-]+)/g, /(?:^|;)\s*(?:seed [a-z-]+;\s*)?flow ([A-Z][A-Za-z0-9-]+)/gm, /(?:e2e\/mobile|\$\{FLOW_DIR\})\/([A-Za-z0-9-]+)\.yaml/g]) {
    for (const m of body.matchAll(re)) names.push(m[1]);
  }
  for (const m of body.matchAll(/\bflows="([^"]*)"/g)) names.push(...m[1].split(/\s+/).filter((n) => /^STORY-/.test(n)));
  return names;
}
const driversIn = (body) => [...body.matchAll(/e2e\/mobile\/([A-Za-z0-9-]+)\.sh/g)].map((m) => m[1]);

/** What the given groups reach: { flows, drivers }. `boots` holds the code of the groups that are an emulator boot of their own. */
export function reached(groups, functions, boots, driverSource) {
  const flows = new Set();
  const drivers = new Set();
  const seen = new Set();
  const queue = groups.map((g) => boots[g] ?? functions.get(`group_${g}`) ?? '');
  while (queue.length) {
    const body = queue.pop();
    for (const f of flowsIn(body)) flows.add(f);
    for (const d of driversIn(body)) {
      if (!drivers.has(d)) { drivers.add(d); queue.push(code(driverSource(d))); }
    }
    for (const [name, text] of functions) {
      if (!seen.has(name) && new RegExp(`(?<![A-Za-z0-9_.-])${name}(?![A-Za-z0-9_=(-])`).test(body)) { seen.add(name); queue.push(text); }
    }
  }
  return { flows, drivers };
}

export function problems({ parts, functions, boots, driverSource, flows, drivers, notRun }) {
  const out = [];
  const assigned = Object.values(parts).flat();
  const defined = [...functions.keys()].filter((n) => n.startsWith('group_')).map((n) => n.slice(6));
  for (const g of defined) if (assigned.filter((a) => a === g).length !== 1) out.push(`group ${g} must be in exactly one part`);
  for (const g of assigned) if (!defined.includes(g)) out.push(`part lists group ${g}, which run-maestro.sh does not define`);
  const r = reached(assigned, functions, boots, driverSource);
  for (const f of flows) if (!r.flows.has(f) && !notRun.includes(f)) out.push(`flow ${f} is run by no part`);
  for (const d of drivers) if (!r.drivers.has(d)) out.push(`driver ${d}.sh is run by no part`);
  for (const f of notRun) if (!flows.includes(f) || r.flows.has(f)) out.push(`NOT_RUN entry ${f} is stale`);
  return out;
}

const harness = read('scripts/ci/run-maestro.sh');
const functions = functionsOf([harness, ...['s5a7', 's5a8', 's5a9'].map((n) => read(`scripts/ci/${n}-checks.sh`))]);
const boots = { boot_pseudo: code(harness.slice(harness.indexOf('# MODE=pseudo. QUARANTINED'))), boot_engines: code(read('scripts/ci/run-engines-selftest.sh')) };
const real = { parts: GROUPS, functions, boots, driverSource: (d) => read(`e2e/mobile/${d}.sh`), flows: FLOWS, drivers: DRIVERS, notRun: NOT_RUN };

test('every group is in one part and every flow and driver in e2e/mobile is run by some part', () => {
  assert.deepEqual(problems(real), []);
});

test('the check fails for a new flow, a new driver, a group left out of the parts and a group listed twice', () => {
  assert.deepEqual(problems({ ...real, flows: [...FLOWS, 'STORY-999-new'] }), ['flow STORY-999-new is run by no part']);
  assert.ok(problems({ ...real, drivers: [...DRIVERS, 'STORY-999-new'] }).includes('driver STORY-999-new.sh is run by no part'));
  const without = { ...GROUPS, duplicates: GROUPS.duplicates.filter((g) => g !== 'a9_duplicates') };
  const found = problems({ ...real, parts: without });
  assert.ok(found.includes('group a9_duplicates must be in exactly one part'));
  assert.ok(found.includes('flow STORY-009-trash is run by no part'));
  assert.ok(problems({ ...real, parts: { ...GROUPS, core: [...GROUPS.core, 'a7_upload'] } }).includes('group a7_upload must be in exactly one part'));
});

const yml = read('.github/workflows/ci.yml');
const job = (name) => {
  const m = new RegExp(`\\n  ${name}:\\n([\\s\\S]*?)(?=\\n  [A-Za-z0-9_-]+:\\n|\\n  # |$)`).exec(yml);
  assert.ok(m, `job ${name}`);
  return m[1];
};

test('ci.yml runs exactly the parts of android-parts.sh, and no part is allowed to fail quietly', () => {
  const part = job('android-part');
  assert.deepEqual(/\n {8}part: \[([^\]]*)\]/.exec(part)[1].split(',').map((s) => s.trim()), PARTS);
  assert.match(part, /ANDROID_PART: \$\{\{ matrix\.part \}\}/);
  assert.doesNotMatch(job('android-build'), /continue-on-error/);
  assert.equal([...part.matchAll(/continue-on-error: true/g)].length, 1, 'only the quarantined pseudo-locale boot (issue #3)');
});

test('the required check `android` waits for the build and every part, also in a cancelled run', () => {
  const agg = job('android');
  assert.match(agg, /^ {4}name: android\n/m);
  assert.match(agg, /needs: \[changes, android-build, android-part\]/);
  assert.match(agg, /if: \$\{\{ always\(\) \}\}/);
});

test('`android` passes only if the build and the parts succeeded, or changes says Android is not affected', () => {
  const script = job('android').split('        run: |\n')[1].replace(/^ {10}/gm, '');
  const run = (CHANGES, AFFECTED, BUILD, PARTS_RESULT) => spawnSync('bash', ['-eo', 'pipefail', '-c', script], { env: { PATH: process.env.PATH, CHANGES, AFFECTED, BUILD, PARTS: PARTS_RESULT, REASON: '', GITHUB_STEP_SUMMARY: '/dev/null' } }).status;
  assert.equal(run('success', 'true', 'success', 'success'), 0);
  assert.equal(run('success', 'false', 'skipped', 'skipped'), 0);
  assert.equal(run('failure', '', 'success', 'success'), 0, 'changes failed: everything ran, so the results decide');
  for (const bad of ['failure', 'cancelled', 'skipped', '']) {
    assert.notEqual(run('success', 'true', bad, 'success'), 0, `build ${bad}`);
    assert.notEqual(run('success', 'true', 'success', bad), 0, `parts ${bad}`);
    assert.notEqual(run('failure', '', 'success', bad), 0, `changes failed, parts ${bad}`);
    assert.notEqual(run('cancelled', 'false', bad, bad), 0, `changes cancelled, ${bad}`);
  }
});
