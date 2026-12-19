// Licence check for production dependencies (the `security` CI job): every installed package must
// carry an SPDX licence from the allowlist. Needs `pnpm install` first.
// Usage: node scripts/ci/check-licenses.mjs
import { execFileSync } from 'node:child_process';

// Permissive licences only. Anything else (GPL, AGPL, LGPL, MPL, SSPL, unknown) fails the job
// until the team lead adds a reviewed entry here with a reason.
export const ALLOWED = new Set([
  'MIT', 'MIT-0', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'Apache-2.0', 'BlueOak-1.0.0',
  'Python-2.0', 'CC0-1.0', 'Unlicense', 'CC-BY-4.0', 'Zlib',
]);

/** Reviewed exceptions: package name -> reason. Empty on purpose. */
export const EXCEPTIONS = new Map([]);

/** True when an SPDX expression is satisfied by the allowlist. Handles OR, AND and parentheses. */
export function allowed(expr) {
  const tokens = expr.replace(/[()]/g, ' $& ').split(/\s+/).filter(Boolean);
  let pos = 0;
  const parseOr = () => { let v = parseAnd(); while (tokens[pos] === 'OR') { pos++; const r = parseAnd(); v = v || r; } return v; };
  const parseAnd = () => { let v = parseAtom(); while (tokens[pos] === 'AND') { pos++; const r = parseAtom(); v = v && r; } return v; };
  const parseAtom = () => {
    const t = tokens[pos++];
    if (t === '(') { const v = parseOr(); pos++; return v; }
    return ALLOWED.has(String(t).replace(/\+$/, ''));
  };
  try { return parseOr(); } catch { return false; }
}

function main() {
  const raw = execFileSync('pnpm', ['licenses', 'list', '--prod', '--json'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, shell: process.platform === 'win32' });
  const byLicense = JSON.parse(raw || '{}');
  const bad = [];
  let total = 0;
  for (const [license, pkgs] of Object.entries(byLicense)) {
    for (const p of pkgs) {
      total++;
      if (!allowed(license) && !EXCEPTIONS.has(p.name)) bad.push(`${p.name}@${(p.versions || []).join(',')}: ${license}`);
    }
  }
  if (bad.length) {
    console.error(`check-licenses: ${bad.length} package(s) outside the allowlist:`);
    for (const b of bad) console.error(`  ${b}`);
    process.exit(1);
  }
  console.log(`check-licenses: ok (${total} production packages, ${Object.keys(byLicense).length} licences)`);
}

if (import.meta.main) main();
