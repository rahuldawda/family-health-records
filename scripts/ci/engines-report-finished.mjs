// Is this the FINISHED report of the engine self-test (apps/mobile/modules/fhr-pdf/selftest.ts)? While it runs, the same file holds only {"stage": ..., "atMs": ...}; the app
// replaces it with the whole report as its last act, after which the screen shows "done". Reads stdin. Exit 0 finished, 1 not (yet). Prints nothing.
// Whether the numbers pass is check-engines-report.mjs's job.
import { readFileSync } from 'node:fs';

export const SECTIONS = ['runtime', 'smoke', 'h1', 'fixtures', 'timing', 'memory', 'caps'];

export function isFinished(text) {
  let report;
  try { report = JSON.parse(text); } catch { return false; } // empty, or read while it was being written
  if (typeof report !== 'object' || report === null || 'stage' in report) return false;
  return SECTIONS.every((s) => report[s] !== undefined && report[s] !== null);
}

if (import.meta.main) process.exit(isFinished(readFileSync(0, 'utf8')) ? 0 : 1);
