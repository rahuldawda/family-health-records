import { describe, expect, it } from 'vitest';
import { describeOpsWorkflowShape, loadWorkflow, readRepoFile, triggers } from './helpers/workflow.ts';

describe('STORY-097 keep-alive workflow', () => {
  describeOpsWorkflowShape({
    story: 'STORY-097', file: 'keep-alive.yml', jobName: 'keep-alive',
    heartbeatRun: /node\s+ops\/keepalive\.ts/, // the keep-alive script is also the heartbeat sender (pings, then calls ops-heartbeat)
  });

  it('STORY-097 AC1 keep-alive.yml runs daily at 03:17 UTC (cron "17 3 * * *")', () => {
    const on = triggers(loadWorkflow('keep-alive.yml').doc);
    expect(on.schedule.map((s: any) => s.cron.trim())).toEqual(['17 3 * * *']);
  });

  it('STORY-097 AC5 the workflow passes the script no database credential and no service-role or secret key', () => {
    const { text } = loadWorkflow('keep-alive.yml');
    expect(text).toMatch(/secrets\.JOB_SECRET/);
    expect(text).toMatch(/vars\.SUPABASE_PUBLISHABLE_KEY/);
    expect(text).not.toMatch(/POOLER|DB_URL|DATABASE_URL|DB_PASSWORD|service_role|SERVICE_ROLE|sb_secret|SECRET_KEY/i);
  });

  it('STORY-097 AC5 ops/keepalive.ts and ops/heartbeat.ts hold no database credential and read no table', () => {
    for (const f of ['ops/keepalive.ts', 'ops/heartbeat.ts']) {
      const src = readRepoFile(f);
      expect(src, f).not.toMatch(/postgres(ql)?:\/\//i);
      expect(src, f).not.toMatch(/POOLER|DB_URL|DATABASE_URL|DB_PASSWORD|service_role|SERVICE_ROLE|sb_secret/);
      expect(src, f).not.toMatch(/\/rest\/v1\/(?!rpc\/ping\b)/); // the only REST path it may use is rpc/ping
    }
  });
});
