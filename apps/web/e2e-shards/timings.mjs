// Rebuilds timings.json from web-e2e shard job logs (docs/CI.md, "web-e2e shards"):
//   gh api repos/<owner>/<repo>/actions/jobs/<id>/logs > logs/<run>-<id>.log     (the twelve shard jobs of a few green runs)
//   node apps/web/e2e-shards/timings.mjs logs/*.log
// Seconds per project and file: the median over the runs (the file name starts with the run id).
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';

// A skipped test (`-`) prints no time: it counts as 0, so a file that is skipped in one project is not taken for unknown.
const LINE = /[✓✘-]\s+\d+ \[(\w+)\] › (?:\.\.\/)*e2e\/web\/([^:]+):\d+:\d+ › .*?(?: \((\d+(?:\.\d+)?)(ms|s|m)\))?$/;
const UNIT = { ms: 0.001, s: 1, m: 60 };

const runs = new Map();
for (const path of process.argv.slice(2)) {
  const run = basename(path).split('-')[0];
  const sums = runs.get(run) ?? new Map();
  runs.set(run, sums);
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    // eslint-disable-next-line no-control-regex
    const m = LINE.exec(line.replace(/\u001b\[[0-9;]*m/g, '').trimEnd());
    if (!m) continue;
    const key = `${m[1]} ${m[2]}`;
    sums.set(key, (sums.get(key) ?? 0) + (m[3] ? Number(m[3]) * UNIT[m[4]] : 0));
  }
}
const values = new Map();
for (const sums of runs.values()) for (const [key, s] of sums) values.set(key, [...(values.get(key) ?? []), s]);
if (values.size === 0) throw new Error('no test lines found in the given logs');
const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const seconds = {};
for (const key of [...values.keys()].sort()) {
  const [project, file] = key.split(' ');
  (seconds[project] ??= {})[file] = Math.round(median(values.get(key)));
}
writeFileSync(new URL('./timings.json', import.meta.url), `${JSON.stringify({ runs: [...runs.keys()].sort(), seconds }, null, 1)}\n`);
