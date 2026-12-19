// Generates twice into temp dirs and compares SHA-256 of every file, and against the committed ../reports.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fixgen-'));
const walk = (d, base = d, out = {}) => {
  for (const f of fs.readdirSync(d).sort()) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p, base, out);
    else if (f !== 'README.md') out[path.relative(base, p).replaceAll('\\', '/')] = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  }
  return out;
};
const run = (name) => {
  const out = path.join(tmp, name);
  execFileSync(process.execPath, [path.join(here, 'generate.mjs'), '--out', out], { stdio: 'ignore' });
  return walk(out);
};
const a = run('run1'), b = run('run2'), committed = walk(path.join(here, '..', 'reports'));
let bad = 0;
const cmp = (x, y, label) => {
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (x[k] !== y[k]) { console.error(`MISMATCH (${label}): ${k}`); bad++; }
};
cmp(a, b, 'run1 vs run2'); cmp(a, committed, 'run1 vs committed');
const digest = crypto.createHash('sha256').update(JSON.stringify(a)).digest('hex');
console.log(`files: ${Object.keys(a).length}, tree digest: ${digest}`);
fs.rmSync(tmp, { recursive: true, force: true });
if (bad) { console.error('NOT DETERMINISTIC'); process.exit(1); }
console.log('DETERMINISTIC: two fresh runs and the committed output are byte-identical');
