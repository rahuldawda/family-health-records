// Repository hygiene gates (the `security` CI job):
//  1. every path listed in the protected-tests list exists and is tracked (protected-test integrity);
//  2. nothing under private-fixtures/, no environment file, no key or keystore file is tracked;
//  3. every fixtures/**/expected.json carries "synthetic": true (TEST_STRATEGY section 13);
//  4. README.md is about this project: it names every app and package (apps/*, packages/*, ops)
//     and is no longer the starter-kit text, so it can't drift silently as the layout grows.
// Usage: node scripts/ci/check-repo-hygiene.mjs [--root <dir>]
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const LIST = '.claude/protected-tests.txt';
const rootArg = process.argv.indexOf('--root');
const root = resolve(rootArg > 0 ? process.argv[rootArg + 1] : '.');
const errors = [];

const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean);

let protectedCount = 0;
if (!existsSync(resolve(root, LIST))) {
  errors.push(`${LIST} is missing`);
} else {
  const paths = readFileSync(resolve(root, LIST), 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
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

const readmePath = resolve(root, 'README.md');
if (!existsSync(readmePath)) {
  errors.push('README.md is missing');
} else {
  const readme = readFileSync(readmePath, 'utf8');
  if (/starter kit/i.test(readme)) errors.push('README.md still describes the starter kit; rewrite it for the project');
  const dirs = ['apps', 'packages'].flatMap((d) => (existsSync(resolve(root, d)) ? readdirSync(resolve(root, d)).map((n) => `${d}/${n}`) : []));
  for (const dir of [...dirs, 'ops']) {
    const pkg = resolve(root, dir, 'package.json');
    if (!existsSync(pkg)) continue;
    const name = JSON.parse(readFileSync(pkg, 'utf8')).name;
    if (name && !readme.includes(name)) errors.push(`README.md does not mention the package ${name} (${dir}); add it to the layout table`);
  }
}

if (errors.length) {
  console.error(`check-repo-hygiene: ${errors.length} problem(s)`);
  for (const e of errors) console.error(`  ${e}`);
  process.exit(1);
}
console.log(`check-repo-hygiene: ok (${protectedCount} protected tests present, ${tracked.length} tracked files checked)`);
