import { describe, expect, it } from 'vitest';
import { describeOpsWorkflowShape, loadWorkflow, triggers } from './helpers/workflow.ts';

describe('STORY-099 usage workflow', () => {
  describeOpsWorkflowShape({ story: 'STORY-099', file: 'usage.yml', jobName: 'usage', heartbeatRun: /node\s+ops\/heartbeat\.ts\s+usage\b/ });

  it('STORY-099 AC6 usage.yml runs once a day', () => {
    const crons = triggers(loadWorkflow('usage.yml').doc).schedule.map((s: any) => s.cron.trim());
    expect(crons).toHaveLength(1);
    expect(crons[0]).toMatch(/^\d{1,2} \d{1,2} \* \* \*$/);
  });

  it('STORY-099 AC6 usage.yml runs ops/usage.ts and ops/bucket-private.ts with the read-only usage keys and JOB_SECRET only', () => {
    const { text } = loadWorkflow('usage.yml');
    expect(text).toMatch(/ops\/usage\.ts/);
    expect(text).toMatch(/ops\/bucket-private\.ts/);
    expect(text).toMatch(/secrets\.B2_USAGE_KEY_ID/);
    expect(text).toMatch(/secrets\.B2_USAGE_APPLICATION_KEY/);
    expect(text).toMatch(/secrets\.R2_USAGE_ACCESS_KEY_ID/);
    expect(text).toMatch(/secrets\.R2_USAGE_SECRET_ACCESS_KEY/);
    expect(text).not.toMatch(/secrets\.B2_BACKUP_|B2_BACKUP_(KEY_ID|APPLICATION_KEY)|SUPABASE_DB_POOLER_URL|R2_ACCESS_KEY_ID|B2_DOCS_KEY_ID|service_role/);
  });

  it('STORY-099 AC6 the job may open issues, so it asks for issues: write on the job and nothing wider', () => {
    const { doc } = loadWorkflow('usage.yml');
    for (const job of Object.values(doc.jobs ?? {})) expect(job.permissions).toEqual({ issues: 'write' });
  });
});
