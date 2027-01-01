// The restore test runs in a public repository, and GitHub prints the throwaway database server's own log into the job log. By default that server writes a row
// that fails a check into its log, which would be real data. Measured on Postgres 16 with a made-up row: 2 lines held it without these settings, 0 with them (1 Jan 2027).
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeSandbox, runBash } from './helpers/fakes.ts';

const TARGET = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', SOURCE = 'postgresql://postgres.ref:pw@pooler.test:5432/postgres';
const COUNTS = 'accounts 2\nauth.identities 5\nauth.users 6\n';

describe('STORY-098 the restore test keeps rows out of the public log', () => {
  it('STORY-098 AC6 every session on the restore target tells its server to log neither messages nor statements, and the source session is left alone', () => {
    const sb = makeSandbox(), repo = join(sb.root, 'repo'), seen = join(sb.root, 'options.log');
    mkdirSync(join(repo, 'backend/supabase/migrations'), { recursive: true });
    writeFileSync(join(repo, 'backend/supabase/migrations/20261219000000_init.sql'), '-- synthetic\n');
    for (const name of ['psql', 'pg_restore', 'pg_dump']) {
      renameSync(join(sb.bin, name), join(sb.bin, `${name}.fake`));
      writeFileSync(join(sb.bin, name), `#!/usr/bin/env bash\nprintf '%s\\n' "${name}|$PGOPTIONS|$(printf '%s' "$*" | tr '\\n' ' ')" >> "${seen}"\nexec "${join(sb.bin, `${name}.fake`)}" "$@"\n`);
      chmodSync(join(sb.bin, name), 0o755);
    }
    const r = runBash(resolve(import.meta.dirname, '../restore-test.sh'), [], { ...sb.env, SUPABASE_DB_POOLER_URL: SOURCE, RESTORE_TARGET_URL: TARGET, REPO_ROOT: repo, FAKE_SOURCE_COUNTS: COUNTS, FAKE_RESTORED_COUNTS: COUNTS, FAKE_MIGRATION_VERSION: '20261219000000' });
    expect(r.stdout).toBe('PASS\n');
    const calls = readFileSync(seen, 'utf8').trim().split('\n').map((l) => { const [program, options, ...args] = l.split('|'); return { program, options: options!, args: args.join('|') }; });
    const onTarget = calls.filter((c) => c.args.includes(TARGET)), onSource = calls.filter((c) => c.args.includes(SOURCE));
    // the server's own background work is quiet too, before the first row arrives: the options of a session do not reach autovacuum
    expect(onTarget[0]!.args).toContain("alter system set log_min_messages = 'panic'");
    expect(onTarget[1]!.args).toContain('pg_reload_conf()');
    expect(onTarget.map((c) => c.program)).toEqual(['psql', 'psql', 'psql', 'pg_restore', 'psql', 'psql']);
    for (const c of onTarget) for (const s of ['log_min_messages=panic', 'log_min_error_statement=panic', 'log_statement=none', 'log_min_duration_statement=-1']) expect(c.options).toContain(`-c ${s}`);
    expect(onSource.map((c) => c.options)).toEqual(['', '']);
  });
});
