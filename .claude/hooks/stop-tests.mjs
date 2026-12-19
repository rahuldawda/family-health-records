// Stop / SubagentStop (coding agents only): if code changed, run the root `test:changed` script
// once before the agent finishes. Exit 2 keeps it working and shows the failures. If the tests
// still fail on the second stop, the agent is allowed to stop: CI remains the real gate.
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
if (input.stop_hook_active) process.exit(0);
const dir = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
const pkgPath = join(dir, 'package.json');
if (!existsSync(pkgPath) || !existsSync(join(dir, 'node_modules'))) process.exit(0);
const scripts = JSON.parse(readFileSync(pkgPath, 'utf8')).scripts || {};
if (!scripts['test:changed']) process.exit(0); // defined by the team lead in slice 1

const git = (args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' }).stdout || '';
const changed = (git(['diff', '--name-only', 'HEAD']) + git(['ls-files', '--others', '--exclude-standard']))
  .split(/\r?\n/).filter(Boolean).filter((f) => !/\.(md|txt)$/i.test(f) && !f.startsWith('docs/'));
if (changed.length === 0) process.exit(0);

const r = spawnSync('pnpm -s run test:changed', { cwd: dir, encoding: 'utf8', shell: true });
if (r.status !== 0) {
  const out = ((r.stdout || '') + (r.stderr || '')).split('\n').slice(-60).join('\n');
  process.stderr.write(`Tests failed for your changes. Fix them before finishing:\n${out}`);
  process.exit(2);
}
process.exit(0);
