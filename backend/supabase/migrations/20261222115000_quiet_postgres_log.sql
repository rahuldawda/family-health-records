-- STORY-096 (no health data in logs): the message of a failed statement can hold a typed value (invalid input syntax for type numeric: "<value>"), and Postgres
-- writes that message to its server log. All app traffic, the Edge Functions and the purge jobs reach the database through PostgREST, which logs in as authenticator.
-- 'log' keeps LOG, FATAL and PANIC (our RAISE LOG lines, lost connections) and drops ERROR and WARNING from the server log. The caller still gets every error.
-- New connections only. Supabase lists log_min_messages among the settings that postgres may change for a role:
-- https://supabase.com/docs/guides/database/custom-postgres-config.md (read 1 Jan 2027).
-- If the project refuses it, the deploy goes on with a warning (docs/OWNER_SETUP.md section 4a says how to check). No other error is caught.
do $$
begin
  alter role authenticator set log_min_messages = 'log';
exception when insufficient_privilege then
  raise warning 'quiet_postgres_log: not allowed to set log_min_messages for authenticator; see docs/OWNER_SETUP.md section 4a';
end
$$;
