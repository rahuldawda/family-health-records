// PreToolUse guard. Exit code 2 blocks the tool call; settings.json sets onFailure "block",
// so a crash also blocks. This is a guardrail for agents, not a security boundary: CI and the
// GitHub ruleset on main are the real gates.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const tool = input.tool_name || '';
const ti = input.tool_input || {};
const cwd = input.cwd || process.cwd();
const projectRoot = process.env.CLAUDE_PROJECT_DIR || cwd;
const isSubagent = Boolean(input.agent_id);
const win = process.platform === 'win32';
const norm = (p) => { const s = p.split('\\').join('/').replace(/^\.\//, ''); return win ? s.toLowerCase() : s; };
const block = (msg) => { process.stderr.write(`Blocked by pre-guard: ${msg}\n`); process.exit(2); };

// Repo-relative path within whichever checkout (main folder or a git worktree) holds the file.
const repoRel = (p) => {
  const abs = resolve(cwd, p);
  let dir = dirname(abs);
  while (!existsSync(join(dir, '.git'))) {
    const up = dirname(dir);
    if (up === dir) return norm(relative(projectRoot, abs));
    dir = up;
  }
  return norm(relative(dir, abs));
};

// The protected set is the union of the frozen protected-tests.txt and every protected-tests.d/*.txt (one file per story, same line format).
// The same rule as scripts/ci/protected-list.mjs, which CI uses (docs/CI.md, "Protected list: one file per story").
// It is read from the main folder AND from the checkout (git worktree) that holds the cwd or the file: a story branch protects its tests in its own
// .claude/protected-tests.d/ before they reach main, and agents work in their own worktrees (21 Dec 2026: an edit to a branch-protected test passed).
const checkoutRoot = (p) => {
  let dir = resolve(cwd, p);
  while (!existsSync(join(dir, '.git'))) {
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
  return dir;
};
const listsIn = (root, set) => {
  if (!root) return;
  const base = join(root, '.claude');
  const dir = join(base, 'protected-tests.d');
  const files = [join(base, 'protected-tests.txt')];
  if (existsSync(dir)) files.push(...readdirSync(dir).filter((n) => n.endsWith('.txt')).sort().map((n) => join(dir, n)));
  for (const f of files) {
    if (!existsSync(f)) continue;
    for (const l of readFileSync(f, 'utf8').split(/\r?\n/)) {
      const t = l.trim();
      if (t && !t.startsWith('#')) set.add(norm(t));
    }
  }
};
const protectedTests = (() => {
  const set = new Set();
  listsIn(projectRoot, set);
  listsIn(checkoutRoot('.'), set);
  const fp = ti.file_path || ti.notebook_path;
  if (fp) listsIn(checkoutRoot(dirname(resolve(cwd, fp))), set);
  return [...set];
})();

const SECRET_PATTERNS = [
  [/-----BEGIN (RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/, 'a private key'],
  [/AKIA[0-9A-Z]{16}/, 'an AWS access key'],
  [/AIza[0-9A-Za-z_\-]{35}/, 'a Google API key'],
  [/sb_secret_[0-9A-Za-z_\-]{16,}/, 'a Supabase secret key'],
  [/eyJ[A-Za-z0-9_\-]{20,}\.eyJ[A-Za-z0-9_\-]{20,}\.[A-Za-z0-9_\-]{20,}/, 'a JWT'],
  [/(sk|rk)_(live|test)_[0-9A-Za-z]{16,}/, 'an API secret key'],
  [/gh[pousr]_[0-9A-Za-z]{30,}/, 'a GitHub token'],
  [/AGE-SECRET-KEY-[0-9A-Z-]{20,}/, 'an age secret key'],
];

if (tool === 'Bash' || tool === 'PowerShell') {
  const cmd = String(ti.command || '');
  const c = win ? cmd.toLowerCase() : cmd;
  if (/--no-verify\b/.test(c)) block('skipping git hooks (--no-verify) is not allowed.');
  if (/\bgit\b[^\n;|&]*\bpush\b/.test(c)) {
    if (/(\s-f\b|--force\b|--force-with-lease\b|\s\+\S)/.test(c)) block('force-push is not allowed.');
    if (/[\s:/](main|master)(\s|$)/.test(c)) block('pushing to main is not allowed; open a PR.');
    const branch = (spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd, encoding: 'utf8' }).stdout || '').trim();
    if (branch === 'main' || branch === 'master') block('you are on main; push from a feature branch and open a PR.');
  }
  if (/\bgit\s+add\b[^\n]*private-fixtures/.test(c)) block('private-fixtures must never be committed.');
  const writes = /(>|\bsed\s+-i|\b(cp|mv|rm|tee|truncate)\b|set-content|add-content|out-file|remove-item|move-item|copy-item|new-item|\bgit\s+(checkout|restore|rm|mv)\b)/;
  if (writes.test(c)) {
    if (/(^|[\s'"/\\])\.env(\.(?!example)[\w.-]+)?([\s'"]|$)/.test(c)) block('commands must not write .env files.');
    if (/private-fixtures/.test(c)) block('private-fixtures is read-only for agents.');
    if (protectedTests.some((p) => c.includes(p) || c.includes(p.split('/').join('\\')))) block('that command touches an approved acceptance test.');
    if (isSubagent && /\.claude[\\/]/.test(c)) block('only the team lead may change files under .claude/.');
  }
  process.exit(0);
}

const filePath = ti.file_path || ti.notebook_path;
if (!filePath) process.exit(0);
const rel = repoRel(filePath);

if (/(^|\/)\.env(\.|$)/.test(rel) && !/\.env\.example$/.test(rel)) block(`${rel} is an environment file; secrets live in GitHub encrypted secrets.`);
if (/\.(keystore|jks|p12|pem|key)$/.test(rel)) block(`${rel} looks like a key file.`);
if (/^private-fixtures\//.test(rel)) block('private-fixtures holds real health data and is read-only for agents.');
if (isSubagent && /^\.claude\//.test(rel)) block('only the team lead may change files under .claude/.');
if (protectedTests.includes(rel)) block(`${rel} is an approved acceptance test. Ask the qa-lead and team lead to change it.`);

const content = [ti.content, ti.new_string, ti.new_source].filter(Boolean).join('\n');
for (const [re, what] of SECRET_PATTERNS) {
  if (re.test(content)) block(`the new content in ${rel} appears to contain ${what}. Use GitHub encrypted secrets.`);
}
process.exit(0);
