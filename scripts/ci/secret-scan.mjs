// Secret-pattern scan over the tracked tree (the `security` CI job). No licence, no download.
// The first seven patterns are the ones in .claude/hooks/pre-guard.mjs; keep the two lists in step.
// It prints the file, line and pattern name, never the matched text.
// Usage: node scripts/ci/secret-scan.mjs [--root <dir>]
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const PATTERNS = [
  [/-----BEGIN (RSA |EC |OPENSSH |PGP |DSA |ENCRYPTED )?PRIVATE KEY( BLOCK)?-----/, 'a private key'],
  [/AKIA[0-9A-Z]{16}/, 'an AWS access key'],
  [/AIza[0-9A-Za-z_-]{35}/, 'a Google API key'],
  [/sb_secret_[0-9A-Za-z_-]{16,}/, 'a Supabase secret key'],
  [/eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/, 'a JWT'],
  [/(sk|rk)_(live|test)_[0-9A-Za-z]{16,}/, 'an API secret key'],
  [/gh[pousr]_[0-9A-Za-z]{30,}/, 'a GitHub token'],
  [/github_pat_[0-9A-Za-z_]{40,}/, 'a GitHub fine-grained token'],
  [/GOCSPX-[0-9A-Za-z_-]{20,}/, 'a Google OAuth client secret'],
  [/xox[abprs]-[0-9A-Za-z-]{10,}/, 'a Slack token'],
  // age identities, including post-quantum ones (security review M7): the key that opens every backup.
  [/AGE-SECRET-KEY-[0-9A-Z-]{20,}/, 'an age secret key'],
  [/postgres(ql)?:\/\/[^\s:@/]+:(?!postgres@|password@|\$|<|\{|%)[^\s@/]{8,}@(?!127\.0\.0\.1|localhost|[^\s/]*\.(test|invalid|example)[:/])[^\s/]+/, 'a database URL with a password'],
];

const BINARY = /\.(pdf|png|jpe?g|webp|gif|ico|woff2?|ttf|otf|zip|gz|keystore|jks|apk|aab)$/i;

export function scanText(text) {
  const hits = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    for (const [re, name] of PATTERNS) if (re.test(lines[i])) hits.push({ line: i + 1, name });
  }
  return hits;
}

function main() {
  const rootArg = process.argv.indexOf('--root');
  const root = resolve(rootArg > 0 ? process.argv[rootArg + 1] : '.');
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    .split('\0').filter(Boolean);
  let scanned = 0;
  const findings = [];
  for (const f of files) {
    if (BINARY.test(f)) continue;
    let text;
    try { text = readFileSync(resolve(root, f), 'utf8'); } catch { continue; }
    scanned++;
    for (const h of scanText(text)) findings.push(`${f}:${h.line}: looks like ${h.name}`);
  }
  if (findings.length) {
    console.error(`secret-scan: ${findings.length} finding(s). Matched text is not printed.`);
    for (const f of findings) console.error(`  ${f}`);
    process.exit(1);
  }
  console.log(`secret-scan: ok (${scanned} tracked text files, ${PATTERNS.length} patterns)`);
}

if (import.meta.main) main();
