-- Slice 1 walking skeleton: what the ops jobs need and nothing else (STORY-097, STORY-099, STORY-058).
-- Forward-only. Contract: docs/testing/SLICE1_ACCEPTANCE.md section 6.

-- job_heartbeats: one row per scheduled job, written by the ops-heartbeat Edge Function with the
-- service role. Holds only the job name and the time of its last run (no health data).
create table public.job_heartbeats (
  job         text        primary key,
  last_run_at timestamptz not null
);

alter table public.job_heartbeats enable row level security;
alter table public.job_heartbeats force row level security;
-- No policies on purpose: with RLS on and no policy, a non-bypass role sees and changes nothing.
-- service_role has BYPASSRLS, so it is not affected by FORCE.

-- Supabase's default privileges hand every new public table to anon and authenticated; take them back.
revoke all on table public.job_heartbeats from public, anon, authenticated;
grant select, insert, update, delete on table public.job_heartbeats to service_role;

-- public.ping(): the keep-alive RPC (ADR-005 item 1). Returns 1, reads no table, runs with the
-- caller's rights (not SECURITY DEFINER), callable with the publishable key.
create function public.ping()
returns integer
language sql
stable
security invoker
set search_path = ''
as $$ select 1 $$;

revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated, service_role;

-- public.db_size_bytes(): database size for the daily usage job (ops-usage, STORY-099 AC6).
-- Executable by service_role only, so no client role can read it through the Data API.
create function public.db_size_bytes()
returns bigint
language sql
stable
security invoker
set search_path = ''
as $$ select pg_catalog.pg_database_size(pg_catalog.current_database()) $$;

revoke all on function public.db_size_bytes() from public, anon, authenticated;
grant execute on function public.db_size_bytes() to service_role;
