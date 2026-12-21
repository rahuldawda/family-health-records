-- STORY-087 SR-21, security review of PR #51 L-51-1: the export's link counter is taken in one atomic statement, so two calls running at the same time cannot both pass a cap that their sum exceeds.
-- Contract: docs/testing/s4/S4-9-sign-2.md. `app.rate_limit_take(p_key bytea, p_n int, p_limit int, p_window_start timestamptz) returns boolean` (migration 20261221113000), SECURITY DEFINER, empty
-- search_path, EXECUTE for service_role only. It adds p_n to the hits of (p_key, p_window_start) if and only if the total stays within p_limit, and says whether it did. Nothing is written when it says false.
begin;
select plan(25);

create function pg_temp.take(p_role text, p_key text, p_n int, p_limit int, p_window text default '2026-12-20 10:00:00+00') returns text language plpgsql as $f$
declare r boolean; s text;
begin
  execute format('set local role %I', p_role);
  select app.rate_limit_take(convert_to(p_key, 'UTF8'), p_n, p_limit, p_window::timestamptz) into r;
  reset role; return r::text;
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return 'err:' || s; end $f$;
create function pg_temp.hits(p_key text, p_window text default '2026-12-20 10:00:00+00') returns int language sql as $f$
  select coalesce((select hits from public.rate_limit_hits where key_hash = convert_to(p_key, 'UTF8') and window_start = p_window::timestamptz), -1) $f$;

-- ---------- who may call it
select is(coalesce(has_function_privilege('service_role', to_regprocedure('app.rate_limit_take(bytea,integer,integer,timestamptz)'), 'execute'), false), true, 'L-51-1 the service role may call rate_limit_take');
select is(coalesce(has_function_privilege('authenticated', to_regprocedure('app.rate_limit_take(bytea,integer,integer,timestamptz)'), 'execute') or has_function_privilege('anon', to_regprocedure('app.rate_limit_take(bytea,integer,integer,timestamptz)'), 'execute') or has_function_privilege('public', to_regprocedure('app.rate_limit_take(bytea,integer,integer,timestamptz)'), 'execute'), true), false, 'L-51-1 authenticated, anon and PUBLIC may not');
select is(pg_temp.take('authenticated', 'k-auth', 1, 10), 'err:42501', 'L-51-1 a signed-in caller is refused (permission denied)');
select is(pg_temp.take('anon', 'k-anon', 1, 10), 'err:42501', 'L-51-1 anon is refused');
select is(pg_temp.hits('k-auth') + pg_temp.hits('k-anon'), -2, 'L-51-1 and the refused calls wrote no counter row');
select is((select prosecdef and exists (select 1 from unnest(proconfig) c where c in ('search_path=""', 'search_path=')) from pg_proc where oid = to_regprocedure('app.rate_limit_take(bytea,integer,integer,timestamptz)')), true, 'L-51-1 SECURITY DEFINER with an empty search_path');

-- ---------- the counter
select is(pg_temp.take('service_role', 'k1', 5, 10), 'true', 'L-51-1 a first take of 5 within a limit of 10 succeeds');
select is(pg_temp.hits('k1'), 5, 'L-51-1 and the counter says 5');
select is(pg_temp.take('service_role', 'k1', 5, 10), 'true', 'L-51-1 a second take of 5 reaches the limit exactly and succeeds');
select is(pg_temp.hits('k1'), 10, 'L-51-1 the counter says 10');
select is(pg_temp.take('service_role', 'k1', 1, 10), 'false', 'L-51-1 one more is refused');
select is(pg_temp.hits('k1'), 10, 'L-51-1 and a refused take leaves the counter at 10, not 11');
select is(pg_temp.take('service_role', 'k2', 8, 10), 'true', 'L-51-1 setup: 8 of 10 taken');
select is(pg_temp.take('service_role', 'k2', 3, 10), 'false', 'L-51-1 a take that would pass the limit (8 + 3) is refused as a whole, not partly granted');
select is(pg_temp.hits('k2'), 8, 'L-51-1 and takes nothing');
select is(pg_temp.take('service_role', 'k2', 2, 10), 'true', 'L-51-1 a smaller take that still fits succeeds afterwards');

-- ---------- the first take of a key: the insert path is guarded too
select is(pg_temp.take('service_role', 'k3', 11, 10), 'false', 'L-51-1 a first take larger than the whole limit is refused');
select is(pg_temp.hits('k3'), -1, 'L-51-1 and creates no row (an unguarded insert would store 11)');
select is(pg_temp.take('service_role', 'k4', 10, 10), 'true', 'L-51-1 a first take equal to the limit succeeds');

-- ---------- keys and windows are separate counters
select is(pg_temp.take('service_role', 'k1', 1, 10, '2026-12-20 11:00:00+00'), 'true', 'L-51-1 the same key in another window starts from zero');
select is(pg_temp.take('service_role', 'k5', 1, 10), 'true', 'L-51-1 another key starts from zero');
select is(pg_temp.hits('k1'), 10, 'L-51-1 and neither touched the first counter');

-- ---------- nonsense in
select is(pg_temp.take('service_role', 'k6', -3, 10) <> 'true', true, 'L-51-1 a negative take is never granted (it must not lower a counter)');
select is(pg_temp.hits('k6'), -1, 'L-51-1 and creates no row');
select is(pg_temp.take('service_role', 'k1', 0, 10) in ('true', 'false'), true, 'L-51-1 a take of zero is harmless (answers, does not fail)');

select * from finish();
rollback;
