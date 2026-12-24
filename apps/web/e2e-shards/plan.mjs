// Which spec files each web-e2e shard runs (docs/CI.md, "web-e2e shards"). Playwright's own `--shard` splits by test COUNT in file order,
// which put the slow upload and review files together (one WebKit shard hit the 16 min limit with no failing test). Here the unit is one
// spec file in one browser project, weighted by its measured seconds (timings.json), heaviest first onto the lightest shard.
// The list of files comes from the disk, never from timings.json: a new spec file is planned at once, with a default weight.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export const PROJECTS = ['chromium', 'firefox', 'webkit'];
/** Playwright's default testMatch. */
const SPEC = /\.(spec|test)\.[cm]?[jt]sx?$/;

export const specFiles = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && SPEC.test(e.name))
  .map((e) => relative(dir, join(e.parentPath, e.name)).split(sep).join('/'))
  .sort();

export const readTimings = () => JSON.parse(readFileSync(new URL('./timings.json', import.meta.url), 'utf8')).seconds;

/** A file not measured yet counts as the 90th percentile of its project: better a light shard than a cut-off one. */
const unknownWeight = (seconds) => {
  const known = Object.values(seconds).sort((a, b) => a - b);
  return known[Math.floor(known.length * 0.9)] ?? 60;
};

/** `total` shards, each `{ seconds, files: { project: [file] } }`. Same input, same plan: every shard job computes it for itself. */
export function plan(files, timings, total) {
  const units = PROJECTS.flatMap((project) => {
    const seconds = timings[project] ?? {};
    const fallback = unknownWeight(seconds);
    return files.map((file) => ({ project, file, seconds: seconds[file] ?? fallback }));
  }).sort((a, b) => b.seconds - a.seconds || a.project.localeCompare(b.project) || (a.file < b.file ? -1 : 1));
  const shards = Array.from({ length: total }, () => ({ seconds: 0, files: Object.fromEntries(PROJECTS.map((p) => [p, []])) }));
  for (const unit of units) {
    const lightest = shards.reduce((best, s) => (s.seconds < best.seconds ? s : best));
    lightest.seconds += unit.seconds;
    lightest.files[unit.project].push(unit.file);
  }
  return shards;
}

/** The shard named by "3/12"; anything else throws, so a typo can never run a part of the suite and pass. */
export function shardOf(spec, files, timings) {
  const m = /^([1-9]\d*)\/([1-9]\d*)$/.exec(spec);
  const [index, total] = m ? [Number(m[1]), Number(m[2])] : [0, 0];
  if (!m || index > total) throw new Error(`FHR_E2E_SHARD must be "index/total", got ${JSON.stringify(spec)}`);
  return plan(files, timings, total)[index - 1];
}
