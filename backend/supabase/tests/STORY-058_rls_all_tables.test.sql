-- STORY-058 #13 (coverage guard), generic: every table in schema public has RLS enabled and is not owned by a client role;
-- every table except memberships and profiles also has RLS forced. A forgotten table fails this test.
-- Run with `supabase test db`.
begin;
select plan(5);

create temp view _public_tables as
select c.oid, c.relname::text as relname, c.relrowsecurity, c.relforcerowsecurity, pg_get_userbyid(c.relowner)::text as owner
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition;

select cmp_ok((select count(*)::int from _public_tables), '>=', 1, 'STORY-058 the guard sees at least one table in public (it is not vacuous)');

select is(
  (select coalesce(string_agg(relname, ', ' order by relname), '') from _public_tables where not relrowsecurity),
  '',
  'STORY-058 every table in public has RLS enabled (lists offenders)');

select is(
  (select coalesce(string_agg(relname, ', ' order by relname), '') from _public_tables
    where not relforcerowsecurity and relname not in ('memberships', 'profiles')),
  '',
  'STORY-058 every table in public except memberships and profiles has RLS forced (lists offenders)');

select is(
  (select coalesce(string_agg(relname, ', ' order by relname), '') from _public_tables
    where owner in ('anon', 'authenticated', 'service_role', 'authenticator')),
  '',
  'STORY-058 no table in public is owned by a client role (lists offenders)');

-- the guard itself must work: a table created without RLS is caught
create table public._guard_probe (id int);
select is(
  (select coalesce(string_agg(relname, ', ' order by relname), '') from _public_tables where not relrowsecurity),
  '_guard_probe',
  'STORY-058 the same RLS check flags a public table created without RLS (the guard is not blind)');

select * from finish();
rollback;
