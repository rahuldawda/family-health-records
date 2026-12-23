// Runs the release-only text gates and fails unless every check in every named file PASSED (STORY-112 AC5). Vitest alone ends green
// when a test is skipped, and runs the other files silently when one name is wrong.
// Usage: node scripts/ci/run-release-gates.mjs test/<file>.test.ts...   (paths as seen from ops/; the caller sets FHR_RELEASE_GATES=1)
//   --report <file> --exit <code>   judge a vitest JSON report instead of running vitest (the self-test)
// Exit 0 all passed, 1 something failed or did not run, 2 usage error. Prints test names and file names only.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The one test that is skipped BY DESIGN in a release run: the note a pull request shows in place of the placeholder gates.
const SKIPPED_BY_DESIGN = /^STORY-091 \[release only: set FHR_RELEASE_GATES=1\] placeholder gates are skipped here/;

/** Why this report does not prove that every gate ran and passed. An empty list means it does. */
export function gateProblems(report, files) {
  const problems = [];
  for (const file of files) {
    const run = (report?.testResults ?? []).find((r) => String(r.name).replaceAll('\\', '/').endsWith(`/${file}`));
    if (!run) { problems.push(`${file}: did not run`); continue; }
    const checks = run.assertionResults ?? [];
    if (run.status !== 'passed') problems.push(`${file}: the file failed`);
    if (!checks.some((c) => c.status === 'passed')) problems.push(`${file}: nothing passed`);
    for (const c of checks) {
      if (c.status === 'passed' || (c.status === 'skipped' && SKIPPED_BY_DESIGN.test(c.title))) continue;
      problems.push(`${file}: ${c.status}: ${c.title}`);
    }
  }
  return problems;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const option = (name) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : undefined);
  const given = option('--report');
  let code = Number(option('--exit') ?? 0);
  const files = args;
  if (files.length === 0 || files.some((f) => f.startsWith('-'))) {
    console.error('usage: run-release-gates.mjs test/<file>.test.ts...');
    process.exit(2);
  }
  const temp = mkdtempSync(join(tmpdir(), 'release-gates-'));
  let report;
  try {
    const path = given ?? join(temp, 'report.json');
    if (!given) {
      const ops = fileURLToPath(new URL('../../ops', import.meta.url));
      const vitest = ['exec', 'vitest', 'run', ...files, '--reporter=default', '--reporter=json', `--outputFile.json=${path}`];
      code = spawnSync('pnpm', vitest, { cwd: ops, stdio: 'inherit' }).status ?? 1;
    }
    report = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    report = undefined; // no readable report: every file counts as not run
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  const problems = gateProblems(report, files);
  if (code !== 0) problems.push(`vitest ended with exit code ${code}`);
  for (const p of problems) console.error(p);
  if (problems.length) {
    console.error('::error title=Release gate::a release-only check failed, was skipped or did not run (names above)');
    process.exit(1);
  }
  console.log(`release gates: every check passed in ${files.join(', ')}`);
}
