// A failed migration must not put a stored row into the public log of deploy-backend (ops/migration-log.ts). Every row here is made up.
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { publicLine } from '../migration-log.ts';

const ROOT = resolve(import.meta.dirname, '../..'), SCRIPT = resolve(ROOT, 'ops/migration-log.ts');
const FILES = readdirSync(resolve(ROOT, 'backend/supabase/migrations')).filter((f) => f.endsWith('.sql')).sort(), FILE = FILES.at(-1)!;
const run = (text: string) => spawnSync(process.execPath, [SCRIPT], { input: text, encoding: 'utf8' });

describe('STORY-097 the migration step keeps rows out of the public log', () => {
  it('STORY-097 a failed migration shows its file, the code and the statement number, and nothing of the row, the message or a notice', () => {
    const r = run([
      'Connecting to remote database...', 'NOTICE (00000): checking Madeup Person', `Applying migration ${FILE}...`,
      'ERROR: check constraint "c" of relation "t" is violated by some row with Madeup Person (SQLSTATE 23514)',
      'Failing row contains (7, Madeup Person,', 'O+, 2001-02-03).', 'Key (email)=(madeup@example.com) already exists.',
      'At statement: 3', "insert into t values ('Madeup Person')", '             ^', '',
    ].join('\n'));
    expect(r.status).toBe(0);
    expect(r.stdout).toBe([
      'Connecting to remote database...', `Applying migration ${FILE}...`, 'ERROR (SQLSTATE 23514); the message is not shown, it can hold a stored row', 'At statement: 3', '6 other line(s) not shown', '',
    ].join('\n'));
    expect(r.stderr).toBe('');
  });
  it('STORY-097 the one-line error of CLI 3.8.0 shows the code and the statement number only', () => {
    const line = JSON.stringify({ target: { kind: 'linked' }, _tag: 'Error', error: { code: 'DbPushApplyError', message: 'ERROR: invalid input syntax for type integer: "Madeup Person" (SQLSTATE 22P02)\nAt statement: 1\ndo $$ begin end $$' } });
    expect(run(`${line}\n`).stdout).toBe('ERROR (SQLSTATE 22P02) at statement 1; the message is not shown, it can hold a stored row\n');
  });
  it('STORY-097 a good run reads as before, and a line that only starts like a known one is not shown', () => {
    const on = 'project family-health-records (abcdefghijklmnopqrst) · production';
    const good = [`Target: ${on}`, `Confirmed by --yes: Apply 1 migration on ${on}`, `Applying migration ${FILE}...`, 'Finished supabase db push.', 'Remote database is up to date.', `supabase/migrations/${FILE}`];
    expect(run(`${good.join('\n')}\n`).stdout).toBe(`${good.join('\n')}\n`);
    for (const bad of [`Applying migration ${FILE}... Madeup`, 'At statement: 3 Madeup', `Madeup ${FILE}`, '20270101000000_Madeup_Person.sql', 'Applying migration 20270101000000_Madeup_Person.sql...', 'At statement: 98450', `Target: ${on} Madeup`, 'Key (email)=(madeup@example.com) already exists.']) expect(publicLine(bad, new Set(FILES)), bad).toBeNull();
    expect(publicLine('failed to connect to postgres: host=db user=x', new Set(FILES))).toBe('failed to connect to postgres');
  });
  it('STORY-097 deploy sends both outputs of db push through the filter, and a failed push still fails the step', () => {
    const wf = parse(readFileSync(resolve(ROOT, '.github/workflows/deploy-backend.yml'), 'utf8')) as { jobs: Record<string, { steps: { run?: string }[] }> };
    const step = Object.values(wf.jobs).flatMap((j) => j.steps).filter((s) => /supabase\s+db\s+push/.test(s.run ?? ''));
    expect(step).toHaveLength(1);
    expect(step[0]!.run!.trim().split('\n')).toEqual(['set -euo pipefail', 'supabase db push --remote --workdir backend --yes 2>&1 | node ops/migration-log.ts']);
    expect((step[0] as { env?: Record<string, string> }).env?.PGSSLMODE).toBe('require'); // the filter would hide the CLI's warning about a connection without TLS
    const stub = step[0]!.run!.replace(/supabase db push[^|]*\|/, '(echo "Failing row contains (Madeup)"; exit 3) 2>&1 |');
    const r = spawnSync('bash', ['-c', stub], { cwd: ROOT, encoding: 'utf8' });
    expect([r.status, r.stdout]).toEqual([3, '1 other line(s) not shown\n']);
  });
});
