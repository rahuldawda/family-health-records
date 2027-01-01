-- STORY-096 (no health data in logs): the message of a failed statement can hold a typed value, so connections of authenticator (PostgREST: the app, the Edge Functions,
-- the purge jobs) must not write ERROR or WARNING messages to the Postgres log. The migration only warns when it is refused; this test is where that fails.
begin;
select plan(2);

select is(
  (select array_agg(s) from pg_roles r, unnest(r.rolconfig) s where r.rolname = 'authenticator' and s like 'log_min_messages=%'),
  array['log_min_messages=log'],
  'STORY-096 authenticator logs LOG, FATAL and PANIC only');
-- a setting for the role in one database would win over the one above
select is(
  (select count(*)::int from pg_db_role_setting d, unnest(d.setconfig) s where d.setrole = 'authenticator'::regrole and d.setdatabase <> 0 and s like 'log_min_messages=%'),
  0, 'STORY-096 and no setting for a single database overrides it');

select * from finish();
rollback;
