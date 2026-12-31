// SQL for the synthetic family the integration and e2e tests need. Only the columns named in ADR-003 are used, so every
// other column must be nullable or defaulted (docs/testing/SLICE2_ACCEPTANCE.md section 4.0). Everything here is
// fictional; example.test is a reserved test domain.
import { createHash, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { assertLocalDatabase } from './local-only.ts';
import { CONSENT_VERSIONS } from '../../packages/core/src/consent-versions.ts';

export const IDS = {
  owner: '00000000-0000-0000-0000-0000000000a1',
  group: '00000000-0000-0000-0000-0000000000b1',
  ownerProfile: '00000000-0000-0000-0000-0000000000c1',
} as const;
export const FAMILY = { name: 'Test family', inviterFirstName: 'Olive', ownerDisplayName: 'Olive Owner' } as const;
// Text versions are <label>-<8 hex> and must be published in consent_text_versions (STORY-091); the seed publishes them.
export const TEXT_VERSIONS: { privacy_notice: string; family_visibility: string } = { privacy_notice: CONSENT_VERSIONS.privacy_notice, family_visibility: CONSENT_VERSIONS.family_visibility };
/** An earlier, still published, pair (backend/supabase/seed.sql): only for a test that needs a person who agreed to an older text (STORY-110). */
export const OLDER_TEXT_VERSIONS = { privacy_notice: 'privacy-0a1b2c3d', family_visibility: 'family-4e5f6a7b' } as const;

/** 32 random bytes, base64url, 43 characters: the shape the real invite token has (THREAT_MODEL 6.2). */
export const randomToken = (): string => randomBytes(32).toString('base64url');
export const tokenHash = (token: string): Buffer => createHash('sha256').update(token, 'utf8').digest();
const sqlToken = (t: string) => {
  if (!/^[A-Za-z0-9_-]+$/.test(t)) throw new Error('token must be base64url');
  return t;
};

export interface Db {
  exec(sql: string): Promise<void>;
  rows(sql: string): Promise<string[][]>;
}

/** Remove everything the tests created, in dependency order. Never touches data outside example.test users. */
export const resetSql = () => `
  do $$ begin if exists (select 1 from auth.users where email is null or lower(email) not like '%@example.test') then
    raise exception 'reset refused: this database holds accounts that are not test accounts'; end if; end $$;
  truncate public.consent_records, public.invite_claims, public.invites, public.memberships, public.profiles, public.groups, public.accounts cascade;
  delete from auth.users where email like '%@example.test';
  do $$ begin if to_regclass('public.rate_limit_hits') is not null then delete from public.rate_limit_hits; end if; end $$;
  -- STORY-072 (slice 4): test-only. An account created while the harness runs has already chosen a look, so the older flows are not stopped by CM-1.
  -- Only after the migration that adds accounts.ui_mode_chosen_at; the STORY-072, 073 and 101 specs reset the column themselves.
  do $$ begin
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'ui_mode_chosen_at') then
      create schema if not exists e2e;
      create or replace function e2e.choose_look() returns trigger language plpgsql as $f$ begin new.ui_mode_chosen_at := coalesce(new.ui_mode_chosen_at, now()); return new; end $f$;
      drop trigger if exists e2e_choose_look on public.accounts;
      create trigger e2e_choose_look before insert on public.accounts for each row execute function e2e.choose_look();
    end if;
  end $$;
  -- STORY-090 (slice 5, S5-B5): test-only. An account created while the harness runs has already read the current disclaimer, so the older flows are not stopped by the "Please read" step.
  -- The version is the one the app ships (CONSENT_VERSIONS.disclaimer, imported), if it is published; until it is (before the migration) the trigger writes nothing.
  -- The STORY-090 specs and seeds clear or avoid this themselves.
  -- Scoped: installed only when E2E_ACK_DISCLAIMER is '1' (the browser and Maestro harness set it); otherwise dropped, so the functions int tests, which count consent_records, see the database as before.
  drop trigger if exists e2e_acknowledge_disclaimer on public.accounts;
  do $$ begin
    if ${process.env.E2E_ACK_DISCLAIMER === '1' ? 'true' : 'false'} and to_regclass('public.consent_text_versions') is not null then
      create schema if not exists e2e;
      create or replace function e2e.acknowledge_disclaimer() returns trigger language plpgsql security definer set search_path = '' as $f$
      declare v text;
      begin
        select t.text_version into v from public.consent_text_versions t where t.kind = 'disclaimer' and t.text_version = '${(CONSENT_VERSIONS as Record<string, string>).disclaimer}' and t.published_at <= now();
        if v is not null then
          insert into public.consent_records (account_id, kind, capacity, text_version, method) values (new.id, 'disclaimer', 'self', v, 'button');
        end if;
        return null;
      end $f$;
      drop trigger if exists e2e_acknowledge_disclaimer on public.accounts;
      create trigger e2e_acknowledge_disclaimer after insert on public.accounts for each row execute function e2e.acknowledge_disclaimer();
    end if;
  end $$;`;

/** An owner (consented) with a family and their own profile. `agreedTo` is the current texts unless a test passes OLDER_TEXT_VERSIONS. */
export const seedFamilySql = (agreedTo: { privacy_notice: string; family_visibility: string } = TEXT_VERSIONS) => `
  insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', '${TEXT_VERSIONS.privacy_notice}'), ('family_visibility', '${TEXT_VERSIONS.family_visibility}') on conflict do nothing;
  insert into auth.users (id, email) values ('${IDS.owner}', 'owner-seed@example.test');
  insert into public.accounts (id, display_name, age_confirmed_at) values ('${IDS.owner}', '${FAMILY.ownerDisplayName}', now());
  insert into public.groups (id, name, created_by) values ('${IDS.group}', '${FAMILY.name}', '${IDS.owner}');
  insert into public.profiles (id, group_id, account_id, full_name, date_of_birth) values ('${IDS.ownerProfile}', '${IDS.group}', '${IDS.owner}', '${FAMILY.ownerDisplayName}', '1975-04-01');
  insert into public.memberships (account_id, group_id, role, own_profile_id) values ('${IDS.owner}', '${IDS.group}', 'owner', '${IDS.ownerProfile}');
  insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values
    ('${IDS.owner}', 'privacy_notice', 'self', '${agreedTo.privacy_notice}', 'button', now()),
    ('${IDS.owner}', 'family_visibility', 'self', '${agreedTo.family_visibility}', 'button', now());`;

export interface InviteSeed {
  token: string;
  role?: 'caregiver' | 'member' | 'viewer';
  /** SQL timestamp expression, default 7 days from now. */
  expiresAt?: string;
  used?: boolean;
}
export const seedInviteSql = (o: InviteSeed) => `
  insert into public.invites (group_id, token_hash, role, created_by, expires_at, used_at, used_by)
  values ('${IDS.group}', sha256(convert_to('${sqlToken(o.token)}', 'UTF8')), '${o.role ?? 'member'}', '${IDS.owner}',
          ${o.expiresAt ?? `now() + interval '7 days'`}, ${o.used ? 'now()' : 'null'}, ${o.used ? `'${IDS.owner}'` : 'null'});`;

/** STORY-100: a joined member who has already done FS-1 (the harness seeds members that way; the flows that test FS-1 itself do not). */
export const confirmAboutYouSql = (accountId: string) => `
  update public.profiles set date_of_birth = '1980-01-15' where account_id = '${accountId}';
  update public.accounts set age_confirmed_at = now() where id = '${accountId}';`;

/** Counts of the rows STORY-091 AC3 says must not exist before consent. `email` filters auth users and claims. */
export const countsSql = (email: string) => `
  select (select count(*) from auth.users where email = '${email}'),
         (select count(*) from public.accounts where id <> '${IDS.owner}'),
         (select count(*) from public.profiles where id <> '${IDS.ownerProfile}'),
         (select count(*) from public.memberships where account_id <> '${IDS.owner}'),
         (select count(*) from public.invite_claims),
         (select count(*) from public.consent_records where account_id <> '${IDS.owner}'),
         (select count(*) from public.invites where used_at is not null);`;

/** What to say about a failed psql run: the ERROR, DETAIL and HINT lines (data values in a DETAIL line are cut out), else the last 20 lines. The first line alone is often a NOTICE. */
export function psqlWhy(stderr: string | null | undefined): string {
  const lines = (stderr ?? '').split('\n').map((l) => l.trimEnd()).filter((l) => l !== '');
  const key = lines.filter((l) => /^(ERROR|DETAIL|HINT):/.test(l)).map((l) => (l.startsWith('DETAIL:') ? l.replace(/\([^)]*\)/g, '(...)') : l));
  return (key.length > 0 ? key : lines.slice(-20)).join(' | ') || 'no message on stderr';
}

/** A Db that shells out to psql (the e2e package has no Node Postgres driver; psql is on the CI runner). */
export function psqlDb(url: string): Db {
  assertLocalDatabase(url); // every seeder and the specs connect here; resetSql empties the family tables
  const run = (sql: string) => {
    const psql = () => spawnSync('psql', [url, '-X', '-q', '-t', '-A', '-F', '\t', '-v', 'ON_ERROR_STOP=1', '-c', sql], { encoding: 'utf8' });
    let r = psql();
    // Only the reset, and only this error: a request of the app that is still under way and the TRUNCATE can lock each other out. Postgres has undone the whole reset, so it can run again.
    for (let n = 1; n < 3 && r.status !== 0 && /^\s*truncate public\./m.test(sql) && /^ERROR:\s+deadlock detected$/m.test(r.stderr ?? ''); n += 1) {
      console.error(`::warning title=Test reset ran again::the reset and a request that was still under way locked each other out (deadlock detected); run ${n + 1} of 3`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, n * 1000);
      r = psql();
    }
    if (r.status !== 0) throw new Error(`psql failed: ${psqlWhy(r.stderr)}`);
    return r.stdout;
  };
  return {
    exec: async (sql) => { run(sql); },
    rows: async (sql) => run(sql).split('\n').filter(Boolean).map((l) => l.split('\t')),
  };
}
