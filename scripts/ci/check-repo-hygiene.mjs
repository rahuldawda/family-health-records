// Repository hygiene gates (the `security` CI job):
//  1. every path in the protected-tests lists (the frozen list and every file in the .d directory) exists and is tracked (protected-test integrity);
//  2. nothing under private-fixtures/, no environment file, no key or keystore file is tracked;
//  3. every fixtures/**/expected.json carries "synthetic": true (TEST_STRATEGY section 13);
//  4. migration file names: 14-digit versions, no two files with the same version (scripts/ci/check-migrations.mjs);
//  5. README.md is about this project: it names every package (apps/*, packages/*, ops, backend/supabase)
//     and is no longer the starter-kit text, so it can't drift silently as the layout grows.
// Usage: node scripts/ci/check-repo-hygiene.mjs [--root <dir>]
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { checkAgainstBase, checkMigrations } from './check-migrations.mjs';
import { LIST, readProtected } from './protected-list.mjs';

const rootArg = process.argv.indexOf('--root');
const root = resolve(rootArg > 0 ? process.argv[rootArg + 1] : '.');
const errors = [];

const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean);

let protectedCount = 0;
if (!existsSync(resolve(root, LIST))) {
  errors.push(`${LIST} is missing`);
} else {
  // The union of the frozen list and every ${DIR}/*.txt; a path that is in several files counts once.
  const paths = readProtected(root);
  protectedCount = paths.length;
  for (const p of paths) {
    if (!existsSync(resolve(root, p))) errors.push(`protected test is missing: ${p}`);
    else if (!tracked.includes(p)) errors.push(`protected test is not tracked by git: ${p}`);
  }
}

for (const f of tracked) {
  if (/^private-fixtures\//.test(f)) errors.push(`tracked file under private-fixtures/: ${f}`);
  if (/(^|\/)\.env(\.|$)/.test(f) && !/\.env\.example$/.test(f)) errors.push(`tracked environment file: ${f}`);
  if (/\.(keystore|jks|p12|pem|key)$/.test(f)) errors.push(`tracked key or keystore file: ${f}`);
  // The age backup identity and any database dump (security review M7).
  if (/(backup-key|backup-identity)[^/]*$|\.dump(\.age)?$/.test(f)) errors.push(`tracked backup key or dump: ${f}`);
  if (/^fixtures\/.*\/expected\.json$/.test(f)) {
    try {
      if (JSON.parse(readFileSync(resolve(root, f), 'utf8')).synthetic !== true) errors.push(`fixture is not marked "synthetic": true: ${f}`);
    } catch { errors.push(`fixture expected.json is not valid JSON: ${f}`); }
  }
}

errors.push(...checkMigrations(tracked.filter((f) => /^backend\/supabase\/migrations\/[^/]+$/.test(f))));
const order = checkAgainstBase(root, execFileSync);
errors.push(...order.errors);
for (const w of order.warnings) console.warn(`::warning title=Migration order::${w}`);

// Docs consistency rather than security, but cheap, and this job runs on every PR.
const readmePath = resolve(root, 'README.md');
if (!existsSync(readmePath)) {
  errors.push('README.md is missing');
} else {
  const readme = readFileSync(readmePath, 'utf8');
  if (/starter kit/i.test(readme)) errors.push('README.md still describes the starter kit; rewrite it for the project');
  // Every tracked apps/* or packages/* folder must be a package; every package must be named in the README.
  const topDirs = new Set(tracked.map((f) => f.match(/^((?:apps|packages)\/[^/]+)\//)?.[1]).filter(Boolean));
  for (const dir of topDirs) {
    if (!tracked.includes(`${dir}/package.json`)) errors.push(`${dir} has files but no package.json; make it a package or move it`);
  }
  const pkgs = tracked.filter((f) => /^(apps|packages)\/[^/]+\/package\.json$/.test(f) || f === 'ops/package.json' || f === 'backend/supabase/package.json');
  for (const pkg of pkgs) {
    let name;
    try { name = JSON.parse(readFileSync(resolve(root, pkg), 'utf8')).name; } catch { errors.push(`${pkg} is not valid JSON`); continue; }
    if (name && !readme.includes('`' + name + '`')) errors.push(`README.md does not mention the package \`${name}\` (${pkg.replace(/\/package\.json$/, '')}); add it to the layout table`);
  }
}

if (errors.length) {
  console.error(`check-repo-hygiene: ${errors.length} problem(s)`);
  for (const e of errors) console.error(`  ${e}`);
  process.exit(1);
}
console.log(`check-repo-hygiene: ok (${protectedCount} protected tests present, ${tracked.length} tracked files checked)`);
