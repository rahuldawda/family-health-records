-- STORY-097 AC6: job_heartbeats holds only (job, last_run_at); nobody but the service role can touch it. public.ping() is the keep-alive RPC.
-- Run with `supabase test db`. Roles are switched with set local role; the service role is never the only role tested.
begin;
select plan(24);

-- table shape
select has_table('public', 'job_heartbeats', 'STORY-097 job_heartbeats exists');
select columns_are('public', 'job_heartbeats', array['job', 'last_run_at'], 'STORY-097 job_heartbeats has only job and last_run_at');
select col_type_is('public', 'job_heartbeats', 'job', 'text', 'STORY-097 job is text');
select col_type_is('public', 'job_heartbeats', 'last_run_at', 'timestamp with time zone', 'STORY-097 last_run_at is timestamptz');
select col_is_pk('public', 'job_heartbeats', 'job', 'STORY-097 job is the primary key (so upsert keeps one row per job)');
select col_not_null('public', 'job_heartbeats', 'last_run_at', 'STORY-097 last_run_at is not null');

-- RLS on, no policies, no client privileges
select is((select relrowsecurity from pg_class where oid = 'public.job_heartbeats'::regclass), true, 'STORY-097 RLS is enabled on job_heartbeats');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'job_heartbeats'), 0, 'STORY-097 job_heartbeats has no policies');
select is(has_table_privilege('anon', 'public.job_heartbeats', 'SELECT'), false, 'STORY-097 anon has no SELECT privilege on job_heartbeats');
select is(has_table_privilege('authenticated', 'public.job_heartbeats', 'SELECT'), false, 'STORY-097 authenticated has no SELECT privilege on job_heartbeats');
select is(has_table_privilege('anon', 'public.job_heartbeats', 'INSERT, UPDATE, DELETE'), false, 'STORY-097 anon cannot write job_heartbeats');
select is(has_table_privilege('authenticated', 'public.job_heartbeats', 'INSERT, UPDATE, DELETE'), false, 'STORY-097 authenticated cannot write job_heartbeats');

-- service role can upsert (this is how ops-heartbeat writes)
set local role service_role;
select lives_ok($$insert into public.job_heartbeats (job, last_run_at) values ('keep-alive', now()) on conflict (job) do update set last_run_at = excluded.last_run_at$$, 'STORY-097 service_role can insert a heartbeat');
select lives_ok($$insert into public.job_heartbeats (job, last_run_at) values ('keep-alive', now()) on conflict (job) do update set last_run_at = excluded.last_run_at$$, 'STORY-097 service_role can upsert the same job again');
select is((select count(*)::int from public.job_heartbeats where job = 'keep-alive'), 1, 'STORY-097 an upsert keeps exactly one row per job');
reset role;

-- anon and authenticated: denied, with a JWT claim set the way PostgREST does it
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$select * from public.job_heartbeats$$, '42501', null, 'STORY-097 anon cannot read job_heartbeats');
select throws_ok($$insert into public.job_heartbeats (job, last_run_at) values ('backup', now())$$, '42501', null, 'STORY-097 anon cannot insert into job_heartbeats');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000001"}', true);
select throws_ok($$select * from public.job_heartbeats$$, '42501', null, 'STORY-097 authenticated cannot read job_heartbeats');
select throws_ok($$update public.job_heartbeats set last_run_at = now()$$, '42501', null, 'STORY-097 authenticated cannot update job_heartbeats');
reset role;

-- public.ping()
select has_function('public', 'ping', array[]::text[], 'STORY-097 public.ping() exists');
select function_returns('public', 'ping', array[]::text[], 'integer', 'STORY-097 ping() returns integer');
select is((select prosecdef from pg_proc where oid = 'public.ping()'::regprocedure), false, 'STORY-097 ping() is not SECURITY DEFINER (it can read nothing the caller cannot)');
select is(has_function_privilege('anon', 'public.ping()', 'EXECUTE'), true, 'STORY-097 anon may execute ping()');

set local role anon;
select is(public.ping(), 1, 'STORY-097 ping() returns 1 for anon, who has no table privileges (so it reads no table)');
reset role;

select * from finish();
rollback;
