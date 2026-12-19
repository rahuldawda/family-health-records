import { describe, expect, it } from 'vitest';
import { describeOpsWorkflowShape, loadWorkflow, readRepoFile, triggers } from './helpers/workflow.ts';

describe('STORY-098 backup workflow', () => {
  describeOpsWorkflowShape({ story: 'STORY-098', file: 'backup.yml', jobName: 'backup', heartbeatRun: /node\s+ops\/heartbeat\.ts\s+backup\b/ });

  it('STORY-098 AC1 backup.yml runs nightly at 02:05 UTC (cron "5 2 * * *")', () => {
    expect(triggers(loadWorkflow('backup.yml').doc).schedule.map((s: any) => s.cron.trim())).toEqual(['5 2 * * *']);
  });

  it('STORY-098 AC1 backup.yml runs ops/backup.sh with the pooler URL, the public age recipients and the B2 backup key only', () => {
    const { text } = loadWorkflow('backup.yml');
    expect(text).toMatch(/ops\/backup\.sh/);
    expect(text).toMatch(/secrets\.SUPABASE_DB_POOLER_URL/);
    expect(text).toMatch(/vars\.BACKUP_AGE_RECIPIENTS/);
    expect(text).toMatch(/secrets\.B2_BACKUP_KEY_ID/);
    expect(text).toMatch(/secrets\.B2_BACKUP_APPLICATION_KEY/);
    expect(text).toMatch(/vars\.B2_S3_ENDPOINT/);
  });

  it('STORY-098 AC1 no decryption key for stored dumps is in the workflow (OD-001)', () => {
    const { text } = loadWorkflow('backup.yml');
    expect(text).not.toMatch(/AGE-SECRET-KEY|AGE_IDENTITY|AGE_PRIVATE|BACKUP_AGE_KEY|age\s+(-d|--decrypt)/);
    expect(text).not.toMatch(/B2_USAGE|R2_USAGE/);
  });

  it('STORY-098 AC1 the pipeline in ops/backup.sh is pg_dump piped straight into age, then a header guard, then an upload to bucket db-backups', () => {
    const src = readRepoFile('ops/backup.sh').replace(/\\\n\s*/g, ' ');
    expect(src).toMatch(/^#!\/usr\/bin\/env bash|^#!\/bin\/bash/);
    expect(src).toMatch(/set\s+-[a-z]*e[a-z]*u?[a-z]*|set\s+-o\s+errexit/);
    expect(src).toMatch(/pipefail/);
    expect(src).toMatch(/pg_dump[^|\n]*\|\s*age\b/);
    expect(src).toMatch(/db-backups/);
    expect(src).toMatch(/age-encryption\.org\/v1/);
  });

  it('STORY-098 AC3 ops/backup.sh never redirects pg_dump or age output to a file (the run-time check is in STORY-098.backup-script.test.ts)', () => {
    const src = readRepoFile('ops/backup.sh').replace(/\\\n\s*/g, ' ');
    for (const line of src.split('\n')) {
      if (/^\s*#/.test(line)) continue;
      if (/\b(pg_dump|age)\b/.test(line)) expect(line, line).not.toMatch(/[^|&2>]>\s*(?!\/dev\/null|&|\()\S|>>\s*(?!\/dev\/null)\S|\btee\b/);
    }
  });
});
