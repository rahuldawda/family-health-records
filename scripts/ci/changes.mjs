// Decides which of the eight required CI jobs do real work on a pull request or a push to main (docs/CI.md, "Affected-only jobs").
// Every required job still reports; one that is not needed prints a "not affected" note and passes.
//
// Usage:
//   node scripts/ci/changes.mjs --all                         run everything (nightly, manual run)
//   node scripts/ci/changes.mjs --since-last-green            push to main: diff from the last green run on main (last-green.mjs) to HEAD
//   node scripts/ci/changes.mjs --base <ref> --head <ref>     pull request: diff base..head, ask Turborepo for the affected packages
// Writes lint_types=true|false ... and reason=... to $GITHUB_OUTPUT, and a table to $GITHUB_STEP_SUMMARY.
// Fails safe: anything this script cannot classify, and any error, means "run everything".
import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { lastGreen } from './last-green.mjs';
import { readProtected } from './protected-list.mjs';

export const JOBS = ['lint-types', 'unit', 'db', 'functions', 'golden', 'web-e2e', 'android', 'security'];
// Run for every non-docs change: cheap (about 0.5 and 1.3 min) and cross-cutting (lint, types, hygiene, secrets, audit).
const ALWAYS = ['lint-types', 'security'];

// Jobs per workspace package. Turborepo adds the dependents (a change in @fhr/i18n marks @fhr/web and
// @fhr/mobile as affected too). A workspace package missing from this table runs everything.
export const PACKAGE_JOBS = {
  '@fhr/core': ['unit', 'golden'],
  '@fhr/i18n': ['unit'],
  '@fhr/ui': ['unit'],
  '@fhr/web': ['unit', 'web-e2e'],
  '@fhr/mobile': ['unit', 'android'],
  '@fhr/ops': ['unit', 'db', 'functions'],
  // web-e2e and android start the local backend (migrations, Auth config, Edge Functions) too.
  // unit: core and ops tests read backend files (logger registry, console and storage rules, deploy scripts).
  '@fhr/backend': ['unit', 'db', 'functions', 'web-e2e', 'android'],
  // @fhr/e2e is split by folder (EXTRA_JOBS); only its package.json runs both jobs.
  '@fhr/e2e': [],
};

// A change to any of these runs all eight jobs: lockfile, root config, CI itself, the protected-test list,
// the CI scripts and the test harnesses (test runner and Playwright configs, shared test helpers).
export const RUN_ALL = [
  /^pnpm-lock\.yaml$/,
  /^pnpm-workspace\.yaml$/,
  /^package\.json$/,
  /^turbo\.json$/,
  /^tsconfig\.base\.json$/,
  /^eslint\.config\.mjs$/,
  /^\.nvmrc$/,
  /^\.npmrc$/,
  /^\.gitignore$/,
  /^\.gitattributes$/,
  /^\.github\//,
  /^\.claude\/protected-tests\.txt$/,
  /^\.claude\/protected-tests\.d\//,
  /^scripts\/ci\//,
  /(^|\/)vitest[^/]*\.config\.[cm]?[jt]s$/,
  /(^|\/)playwright[^/]*\.config\.[cm]?[jt]s$/,
  /(^|\/)test\/helpers\//,
  /^e2e\/package\.json$/,
];

// Not product code: documentation and agent configuration. A PR with only these runs lint-types and security.
// (RUN_ALL is checked first, so the protected-test list is not treated as agent configuration.)
export const DOCS = [/^docs\//, /\.md$/i, /^\.claude\//, /^LICENSE/];

// Documents that a test reads on every pull request: a change to one runs those jobs, although it is documentation. turbo.json caches no test result, so none is replayed.
export const DOC_INPUTS = [
  [/^docs\/INSTALL_GUIDE\.md$/, ['unit']],
  [/^docs\/compliance\/consent-texts\//, ['unit', 'web-e2e']],
  // the other compliance documents: unit tests compare what the apps and the release say with them (the first matching line wins)
  [/^docs\/compliance\//, ['unit']],
];

// Files that feed specific jobs without belonging to a package that says so.
export const EXTRA_JOBS = [
  [/^fixtures\//, ['unit', 'golden']],
  [/^e2e\/web\//, ['web-e2e']],
  [/^e2e\/mobile\//, ['android']],
  // Shared by the Playwright and Maestro runs, the stand-in OIDC provider (functions, web-e2e, android) and the backend contract tests.
  [/^e2e\/support\//, ['functions', 'web-e2e', 'android']],
];

const allRun = (value) => Object.fromEntries(JOBS.map((j) => [j, value]));

/**
 * @param {string[]} files changed paths relative to the repository root
 * @param {{name: string, path: string}[]} packages workspace packages (turbo ls)
 * @param {string[]} affected names of affected packages, dependents included (turbo ls --affected)
 * @param {string[]} protectedTests paths from the protected-test list
 * @returns {{run: Record<string, boolean>, reason: string}}
 */
export function decide(files, packages, affected, protectedTests = []) {
  const everything = (reason) => ({ run: allRun(true), reason });
  if (files.length === 0) return everything('no changed files found, so everything runs');
  const protectedSet = new Set(protectedTests);
  const inPackage = (f) => packages.some((p) => p.path !== '.' && (f === p.path || f.startsWith(`${p.path}/`)));
  const run = allRun(false);
  const other = new Set();
  const tested = new Set();
  let code = false;
  for (const f of files) {
    if (RUN_ALL.some((re) => re.test(f))) return everything(`everything runs: ${f} is a lockfile, root config, CI or test-harness file`);
    if (protectedSet.has(f)) return everything(`everything runs: ${f} is a protected test`);
    const read = DOC_INPUTS.find(([re]) => re.test(f));
    if (read) { read[1].forEach((j) => { run[j] = true; }); tested.add(f); continue; }
    if (DOCS.some((re) => re.test(f))) { other.add('docs or agent configuration'); continue; }
    code = true;
    // The shared seed that the function tests use imports the consent versions. The package's own jobs still
    // come from Turborepo's affected list below, so this only adds one.
    if (f === 'packages/core/src/consent-versions.ts') run.functions = true;
    const extra = EXTRA_JOBS.find(([re]) => re.test(f));
    if (extra) { extra[1].forEach((j) => { run[j] = true; }); continue; }
    if (inPackage(f)) continue; // covered by Turborepo's affected list below
    return everything(`everything runs: ${f} is outside every workspace package and is not a known file`);
  }
  ALWAYS.forEach((j) => { run[j] = true; });
  if (!code) {
    const reason = tested.size ? `documentation only, and tests read ${[...tested].join(', ')}: the jobs of those tests run too` : 'documentation and agent configuration only: lint-types and security run';
    return { run, reason };
  }
  for (const name of affected) {
    const jobs = PACKAGE_JOBS[name];
    if (!jobs) return everything(`everything runs: workspace package ${name} has no entry in PACKAGE_JOBS`);
    jobs.forEach((j) => { run[j] = true; });
  }
  const names = [...affected].sort();
  return { run, reason: `affected packages: ${names.length ? names.join(', ') : 'none'}` };
}

function git(args) {
  const r = spawnSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr.trim()}`);
  return r.stdout;
}

function turboLs(extraArgs, env) {
  const r = spawnSync('pnpm', ['exec', 'turbo', 'ls', ...extraArgs, '--output', 'json'], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    shell: process.platform === 'win32',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status !== 0) throw new Error(`turbo ls failed: ${r.stderr.trim()}`);
  const start = r.stdout.indexOf('{'); // turbo prints a version banner before the JSON
  return JSON.parse(r.stdout.slice(start)).packages.items;
}

function emit({ run, reason }) {
  if (process.env.GITHUB_OUTPUT) {
    const lines = JOBS.map((j) => `${j.replaceAll('-', '_')}=${run[j]}`);
    lines.push(`reason=${reason.replace(/[\r\n]+/g, ' ')}`);
    appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join('\n')}\n`);
  }
  const table = [
    '### Which jobs run (scripts/ci/changes.mjs)',
    '',
    reason,
    '',
    '| Job | This run |',
    '| --- | --- |',
    ...JOBS.map((j) => `| ${j} | ${run[j] ? 'runs' : 'not affected (passes without work)'} |`),
    '',
  ].join('\n');
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n`);
  console.log(table);
}

const isAncestorOfHead = (sha) => spawnSync('git', ['merge-base', '--is-ancestor', sha, 'HEAD']).status === 0;

async function main(argv) {
  if (argv.includes('--all')) return emit({ run: allRun(true), reason: 'nightly or manual run: the full suite runs' });
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
  let base = arg('--base');
  const head = arg('--head') ?? 'HEAD';
  let since = '';
  if (argv.includes('--since-last-green')) {
    base = await lastGreen(JOBS, isAncestorOfHead);
    if (!base) return emit({ run: allRun(true), reason: 'no green run on main to compare with, so everything runs' });
    since = ` (compared with ${base.slice(0, 12)}, the last green run on main)`;
  }
  if (!base) throw new Error('--base <ref>, --since-last-green or --all is required');
  const files = git(['diff', '--name-only', '--no-renames', '-z', base, head]).split('\0').filter(Boolean);
  const packages = turboLs([], {});
  const affected = turboLs(['--affected'], { TURBO_SCM_BASE: base, TURBO_SCM_HEAD: head }).map((p) => p.name);
  const protectedTests = readProtected('.'); // the frozen list plus every file in the .d directory
  const decision = decide(files, packages, affected, protectedTests);
  emit({ ...decision, reason: `${decision.reason}${since}` });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    await main(process.argv.slice(2));
  } catch (e) {
    // Fail safe: say so and run everything. Exit 0 so the dependent jobs still start and report.
    console.error(`::warning::changes.mjs failed (${e.message}); running everything`);
    emit({ run: allRun(true), reason: `changes.mjs failed, so everything runs: ${e.message}` });
  }
}
