// Shared helpers for the ops workflow tests. Owned by qa-lead; protected with the tests that import it.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { parse } from 'yaml';

export const repoRoot = resolve(import.meta.dirname, '../../..');

export function readRepoFile(rel: string): string {
  return readFileSync(resolve(repoRoot, rel), 'utf8');
}

export interface Step { name?: string; uses?: string; run?: string; if?: string; env?: Record<string, string>; [k: string]: unknown }
export interface Job { environment?: string | { name: string }; if?: string; steps?: Step[]; permissions?: unknown; [k: string]: unknown }
export interface Workflow { on?: Record<string, unknown> | string[] | string; permissions?: unknown; jobs?: Record<string, Job>; [k: string]: unknown }

export function loadWorkflow(file: string): { text: string; doc: Workflow } {
  const text = readRepoFile(`.github/workflows/${file}`);
  // YAML 1.1 would turn the key `on` into boolean true; the yaml package defaults to 1.2, so `on` stays a string.
  return { text, doc: parse(text) as Workflow };
}

export function triggers(doc: Workflow): Record<string, any> {
  const on = doc.on;
  if (on && typeof on === 'object' && !Array.isArray(on)) return on as Record<string, any>;
  throw new Error('workflow must use the mapping form of `on:` (schedule and workflow_dispatch)');
}

export function jobsOf(doc: Workflow): Job[] {
  return Object.values(doc.jobs ?? {});
}

export function envName(job: Job): string | undefined {
  return typeof job.environment === 'string' ? job.environment : job.environment?.name;
}

/** The five scheduled ops workflows share this shape (ADR-005, ADR-008). Registers vitest tests. */
export function describeOpsWorkflowShape(opts: {
  story: string;
  file: string;
  jobName: 'keep-alive' | 'backup' | 'restore-test' | 'usage' | 'purge';
  /** the command that ends the job and records the heartbeat */
  heartbeatRun: RegExp;
}) {
  const { story, file, jobName, heartbeatRun } = opts;
  const t = (s: string) => `${story} ${file} ${s}`;

  it(t('has a schedule and workflow_dispatch and no pull_request, push or pull_request_target trigger'), () => {
    const on = triggers(loadWorkflow(file).doc);
    expect(Array.isArray(on.schedule) && on.schedule.length >= 1).toBe(true);
    expect(on.schedule.every((s: any) => typeof s.cron === 'string' && s.cron.trim().split(/\s+/).length === 5)).toBe(true);
    expect('workflow_dispatch' in on).toBe(true);
    for (const forbidden of ['pull_request', 'pull_request_target', 'push']) expect(forbidden in on).toBe(false);
  });

  it(t('sets top-level permissions to an empty mapping'), () => {
    expect(loadWorkflow(file).doc.permissions).toEqual({});
  });

  it(t('runs every job in GitHub environment ops and skips the job until a repository variable is set'), () => {
    const jobs = jobsOf(loadWorkflow(file).doc);
    expect(jobs.length).toBeGreaterThanOrEqual(1);
    for (const job of jobs) {
      expect(envName(job)).toBe('ops');
      expect(typeof job.if).toBe('string');
      expect(job.if as string).toMatch(/\bvars\./);
    }
  });

  it(t('pins every third-party action to a 40-character commit SHA'), () => {
    const uses = jobsOf(loadWorkflow(file).doc).flatMap((j) => (j.steps ?? []).map((s) => s.uses).filter(Boolean)) as string[];
    for (const u of uses) {
      if (u.startsWith('./')) continue;
      expect(u, `unpinned action ${u}`).toMatch(/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/);
    }
  });

  it(t('uploads no workflow artifact, never echoes a secret and never turns on shell tracing'), () => {
    const { text } = loadWorkflow(file);
    expect(text).not.toMatch(/upload-artifact/);
    expect(text).not.toMatch(/echo[^\n]*\$\{\{\s*secrets\./);
    expect(text).not.toMatch(/\bset\s+-[a-z]*x|bash\s+-[a-z]*x/);
  });

  it(t(`ends by sending the "${jobName}" heartbeat, only when everything before it succeeded`), () => {
    const jobs = jobsOf(loadWorkflow(file).doc);
    const last = jobs[jobs.length - 1]!;
    const steps = last.steps ?? [];
    const final = steps[steps.length - 1]!;
    expect(final.run ?? '').toMatch(heartbeatRun);
    expect(final.if ?? '').not.toMatch(/always\(\)|failure\(\)|cancelled\(\)/);
    const { text } = loadWorkflow(file);
    expect(text).toMatch(/secrets\.JOB_SECRET/);
    expect(text).toMatch(/vars\.SUPABASE_URL/);
  });
}
