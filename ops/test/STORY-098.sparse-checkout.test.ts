// Every script or file a workflow runs must be inside its job's sparse checkout. backup.yml and restore-test.yml called
// scripts/ci/disable-ms-apt.sh without checking scripts/ci out, and no run had ever reached that step.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { posix, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const root = resolve(import.meta.dirname, '../..');
const read = (f: string) => readFileSync(resolve(root, f), 'utf8');
const isFile = (f: string) => existsSync(resolve(root, f)) && statSync(resolve(root, f)).isFile();

interface Step { uses?: string; run?: string; with?: Record<string, unknown>; 'working-directory'?: string }

/** Cone mode (the default of actions/checkout): the listed folders with all below them, and the files of the root. */
const inside = (path: string, listed: string[]) => !path.includes('/') || listed.some((d) => path === d || path.startsWith(`${d}/`));

/** Repository paths named in a text, followed into the scripts they name and their relative imports. */
function needed(text: string, seen = new Set<string>()): Set<string> {
  for (const m of text.matchAll(/(?:\.\/)?((?:\.github|apps|backend|deploy|docs|e2e|fixtures|ops|packages|scripts)\/[A-Za-z0-9_.\/-]*[A-Za-z0-9_-])/g)) {
    const path = m[1]!;
    if (seen.has(path) || !existsSync(resolve(root, path))) continue;
    seen.add(path);
    if (isFile(path) && /\.(sh|ts|mjs)$/.test(path)) {
      const code = read(path).replace(/^\s*(#|\/\/).*$/gm, '');
      needed(code, seen);
      for (const i of code.matchAll(/from '(\.{1,2}\/[^']+)'/g)) needed(posix.join(posix.dirname(path), i[1]!), seen);
    }
  }
  return seen;
}

/** The paths a job runs or reads that its sparse checkout leaves out. */
export function missing(steps: Step[]): string[] {
  const checkouts = steps.filter((s) => s.uses?.startsWith('actions/checkout@'));
  if (checkouts.length === 0 || checkouts.some((s) => !s.with?.['sparse-checkout'])) return [];
  const listed = checkouts.flatMap((s) => String(s.with!['sparse-checkout']).split('\n').map((l) => l.trim().replace(/\/$/, '')).filter(Boolean));
  const paths = new Set<string>();
  for (const s of steps) {
    const text = [s.run, s.uses?.startsWith('./') ? s.uses : '', s['working-directory'], s.with?.['node-version-file']].filter(Boolean).join('\n');
    needed(text, paths);
    const file = s.with?.['node-version-file'];
    if (typeof file === 'string') paths.add(file);
  }
  return [...paths].filter((p) => !inside(p, listed)).sort();
}

describe('STORY-098 workflows with a sparse checkout', () => {
  const files = readdirSync(resolve(root, '.github/workflows')).filter((f) => /\.ya?ml$/.test(f));

  it('STORY-098 AC1 every file a job runs is checked out, in every workflow', () => {
    let sparseJobs = 0;
    for (const f of files) {
      const doc = parse(read(`.github/workflows/${f}`)) as { jobs: Record<string, { steps?: Step[] }> };
      for (const [name, job] of Object.entries(doc.jobs)) {
        if (job.steps?.some((s) => s.with?.['sparse-checkout'])) sparseJobs += 1;
        expect(missing(job.steps ?? []), `${f}, job ${name}`).toEqual([]);
      }
    }
    expect(sparseJobs).toBeGreaterThanOrEqual(5);
  });

  it('STORY-098 AC1 the check sees the fault it was written for, and a script that another script runs', () => {
    const checkout = (list: string): Step => ({ uses: 'actions/checkout@x', with: { 'sparse-checkout': list } });
    expect(missing([checkout('ops\n.nvmrc\n'), { run: 'bash scripts/ci/disable-ms-apt.sh' }])).toEqual(['scripts/ci/disable-ms-apt.sh']);
    expect(missing([checkout('ops'), { run: 'bash ops/restore-test.sh' }])).toContain('backend/supabase/migrations');
    expect(missing([checkout('ops\nscripts/ci'), { run: 'bash scripts/ci/disable-ms-apt.sh\nnode ops/heartbeat.ts backup' }])).toEqual([]);
  });
});
