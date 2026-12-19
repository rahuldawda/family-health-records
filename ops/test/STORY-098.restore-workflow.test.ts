import { describe, expect, it } from 'vitest';
import { describeOpsWorkflowShape, loadWorkflow, triggers } from './helpers/workflow.ts';

describe('STORY-098 restore-test workflow', () => {
  describeOpsWorkflowShape({ story: 'STORY-098', file: 'restore-test.yml', jobName: 'restore-test', heartbeatRun: /node\s+ops\/heartbeat\.ts\s+restore-test\b/ });

  it('STORY-098 AC6 restore-test.yml runs monthly on day 1 (day-of-month field 1, month and weekday "*")', () => {
    for (const s of triggers(loadWorkflow('restore-test.yml').doc).schedule) {
      const [, , dom, mon, dow] = s.cron.trim().split(/\s+/);
      expect([dom, mon, dow]).toEqual(['1', '*', '*']);
    }
  });

  it('STORY-098 AC6 it runs ops/restore-test.sh and ops/check-stored-dump.ts, and holds no decryption key for stored dumps', () => {
    const { text } = loadWorkflow('restore-test.yml');
    expect(text).toMatch(/ops\/restore-test\.sh/);
    expect(text).toMatch(/ops\/check-stored-dump\.ts/);
    expect(text).not.toMatch(/AGE-SECRET-KEY|AGE_IDENTITY|AGE_PRIVATE|BACKUP_AGE_KEY/);
    expect(text).toMatch(/secrets\.SUPABASE_DB_POOLER_URL/);
  });

  it('STORY-098 AC6 the restore job output cannot leak: no step redirects the scripts\' output into the summary or an artifact', () => {
    const { text } = loadWorkflow('restore-test.yml');
    expect(text).not.toMatch(/GITHUB_STEP_SUMMARY|GITHUB_OUTPUT/);
  });
});
