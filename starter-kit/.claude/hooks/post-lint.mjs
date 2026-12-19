// PostToolUse: lint the edited file if ESLint is installed. Exit 2 shows the problems to the agent.
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const file = input.tool_input?.file_path;
if (!file || !/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(file)) process.exit(0);
const win = process.platform === 'win32';
const eslint = join(root, 'node_modules', '.bin', win ? 'eslint.cmd' : 'eslint');
if (!existsSync(eslint)) process.exit(0);
const r = win
  ? spawnSync(`"${eslint}" "${file}"`, { cwd: root, encoding: 'utf8', shell: true })
  : spawnSync(eslint, [file], { cwd: root, encoding: 'utf8' });
if (r.status !== 0) {
  process.stderr.write(`ESLint found problems in ${file}:\n${(r.stdout || '') + (r.stderr || '')}`.slice(0, 4000));
  process.exit(2);
}
process.exit(0);
