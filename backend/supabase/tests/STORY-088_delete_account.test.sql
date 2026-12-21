-- STORY-088 AC1 (database half), AC5, AC9 (dates), AC10, AC11, AC12 (slice 4, PR S4-10): asking to delete the account, the 7-day change of mind, what the job may touch and when.
-- Contract: docs/testing/s4/S4-10.md. Functions (names the tests rely on; migration versions from 20261221160000):
--   public.request_account_deletion(p_channel text) returns jsonb      authenticated; the caller's own account only (no account parameter); withdraws the two live consents and opens ONE request, in one call
--   public.my_deletion_status() returns jsonb                          authenticated; {state: 'none' | 'cancellable' | 'locked', requested_at, cancel_until, delete_by, backups_gone_by}
--   public.cancel_my_deletion() returns boolean                        authenticated; true when a request within its 7 days was cancelled; P0001 cancel_window_closed from day 7; false when there is none
--   public.list_account_deletions_due(p_now) returns table (account_id), public.purge_account(p_account, p_now) returns boolean, public.deletions_overdue(p_now) returns integer   service_role only
--   public.deletion_requests (id, account_id, requested_at, due_by, completed_at, cancelled_at, channel): no privilege for clients
-- The injected clock is the p_now parameter; requests are dated by the table owner (no signed-in caller) so the timeline can be set exactly.
begin;
select plan(58);
\ir fixtures/rls_fixture.psql
-- the shared fixture withdraws the consent of one managed adult (P_Y); this file counts overdue deletions, so that person's consent is made live again here
update public.consent_records set withdrawn_at = null where subject_profile_id is not null;

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
-- calls `q` as the account (or as the role name 'anon'); returns the text of the answer, or 'err:' || the SQLSTATE || ':' || the message
create function pg_temp.as_call(p_who text, q text) returns text language plpgsql as $f$
declare r text; s text; m text;
begin
  if p_who = 'anon' then set local role anon; else perform pg_temp.act(pg_temp.id(p_who)); end if;
  execute q into r; reset role; perform set_config('request.jwt.claims', '', true); return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate, m = message_text; reset role; perform set_config('request.jwt.claims', '', true); return 'err:' || s || ':' || m; end $f$;
create function pg_temp.svc(q text) returns text language plpgsql as $f$
declare r text; s text; m text;
begin set local role service_role; execute q into r; reset role; return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate, m = message_text; reset role; return 'err:' || s || ':' || m; end $f$;
create function pg_temp.open_requests(p_acct text) returns int language sql as $f$ select count(*)::int from public.deletion_requests where account_id = pg_temp.id(p_acct) and completed_at is null and cancelled_at is null $f$;
create function pg_temp.live_consents(p_acct text) returns int language sql as $f$ select count(*)::int from public.consent_records where account_id = pg_temp.id(p_acct) and kind in ('privacy_notice', 'family_visibility') and withdrawn_at is null $f$;
create function pg_temp.sees_rows(p_acct text) returns int language plpgsql as $f$
declare n int; begin perform pg_temp.act(pg_temp.id(p_acct)); select (select count(*) from public.profiles where account_id is distinct from auth.uid()) + (select count(*) from public.memberships where account_id <> auth.uid()) + (select count(*) from public.documents) + (select count(*) from public.lab_values) into n; reset role; perform set_config('request.jwt.claims', '', true); return n; end $f$;
-- a request made by the table owner at a chosen time (no caller): the account's consent is withdrawn too, as the function does
create function pg_temp.seed_request(p_acct text, p_at timestamptz) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', '', true);
  update public.consent_records set withdrawn_at = greatest(p_at, granted_at) where account_id = pg_temp.id(p_acct) and kind in ('privacy_notice', 'family_visibility') and withdrawn_at is null;
  insert into public.deletion_requests (account_id, requested_at, due_by, channel) values (pg_temp.id(p_acct), p_at, p_at + interval '30 days', 'app');
end $f$;
create function pg_temp.fn_privilege(p_role text, p_sig text) returns boolean language sql as $f$ select coalesce(has_function_privilege(p_role, to_regprocedure(p_sig), 'execute'), false) $f$;

-- ---------- who may do what
select is((select bool_and(pg_temp.fn_privilege('authenticated', f)) from unnest(array['public.request_account_deletion(text)', 'public.my_deletion_status()', 'public.cancel_my_deletion()']) f), true, 'STORY-088 a signed-in account may ask, read its status and cancel');
select is((select bool_or(pg_temp.fn_privilege('anon', f) or pg_temp.fn_privilege('public', f)) from unnest(array['public.request_account_deletion(text)', 'public.my_deletion_status()', 'public.cancel_my_deletion()']) f), false, 'STORY-088 anon and PUBLIC may not');
select is((select bool_or(pg_temp.fn_privilege('authenticated', f) or pg_temp.fn_privilege('anon', f) or pg_temp.fn_privilege('public', f)) from unnest(array['public.list_account_deletions_due(timestamptz)', 'public.purge_account(uuid,timestamptz)', 'public.deletions_overdue(timestamptz)']) f), false, 'STORY-088 the job''s functions are not for clients');
select is((select bool_and(pg_temp.fn_privilege('service_role', f)) from unnest(array['public.list_account_deletions_due(timestamptz)', 'public.purge_account(uuid,timestamptz)', 'public.deletions_overdue(timestamptz)']) f), true, 'STORY-088 the service role may call them');
select is((select bool_or(has_table_privilege(r, 'public.deletion_requests', p)) from unnest(array['anon', 'authenticated']) r, unnest(array['select', 'insert', 'update', 'delete']) p), false, 'STORY-088 clients have no privilege on deletion_requests at all');
select is((select pronargs::int from pg_proc where oid = to_regprocedure('public.request_account_deletion(text)')), 1, 'STORY-088 the request names a channel and nothing else: no account can be named, so only the own account can be asked for');
select is((select bool_and(prosecdef and exists (select 1 from unnest(proconfig) c where c in ('search_path=""', 'search_path='))) from pg_proc where oid = any (array[to_regprocedure('public.request_account_deletion(text)'), to_regprocedure('public.my_deletion_status()'), to_regprocedure('public.cancel_my_deletion()'), to_regprocedure('public.purge_account(uuid,timestamptz)')])), true, 'STORY-088 the functions are SECURITY DEFINER with an empty search_path');
select is(pg_temp.as_call('anon', $$select public.request_account_deletion('app')$$) like 'err:42501%', true, 'STORY-088 anon asking is refused (42501)');
select is(pg_temp.as_call('anon', $$select public.my_deletion_status()$$) like 'err:42501%', true, 'STORY-088 anon reading the status is refused');
select is(pg_temp.as_call('a2', $$select public.purge_account('00000000-0000-0000-0000-0000000000a3', now())$$) like 'err:42501%', true, 'STORY-088 a signed-in caller cannot purge anyone (42501)');

-- ---------- AC1: one call withdraws the consent and opens one request
select is(pg_temp.as_call('a2', $$select public.my_deletion_status()->>'state'$$), 'none', 'STORY-088 before asking the status is "none"');
select is(pg_temp.live_consents('a2'), 2, 'STORY-088 AC1 setup: the caregiver has two live consents');
select is((select (pg_temp.as_call('a2', $$select public.request_account_deletion('app')$$)::jsonb ->> 'requested_at')::timestamptz = now()), true, 'STORY-088 AC1 asking answers with the time of the request');
select is(pg_temp.open_requests('a2'), 1, 'STORY-088 AC1 one open request exists for the caregiver');
select is(pg_temp.live_consents('a2'), 0, 'STORY-088 AC1 the same call withdrew both consents (STORY-091 AC5: "Withdraw consent and delete my account")');
select is((select channel from public.deletion_requests where account_id = pg_temp.id('a2')), 'app', 'STORY-088 the channel is recorded');
select is(pg_temp.sees_rows('a2'), 0, 'STORY-088 AC12 the account sees no group data once asked: no other profile, no other membership, no document, no value');
-- AC9: the dates the screen shows come from the server
select is((select (r ->> 'cancel_until')::timestamptz = now() + interval '7 days' and (r ->> 'delete_by')::timestamptz = now() + interval '23 days' and (r ->> 'backups_gone_by')::timestamptz = now() + interval '30 days'
             from (select pg_temp.as_call('a2', $$select public.request_account_deletion('app')$$)::jsonb as r) x), true, 'STORY-088 AC9, AC11 the answer carries cancel_until (+7 days), delete_by (+23 days) and backups_gone_by (+30 days), from the request time');
select is((select due_by = requested_at + interval '30 days' from public.deletion_requests where account_id = pg_temp.id('a2')), true, 'STORY-088 AC9 the row says due_by = requested_at + 30 days (ADR-003)');
select is(pg_temp.open_requests('a2'), 1, 'STORY-088 asking twice does not open a second request');
select is(pg_temp.as_call('a2', $$select public.my_deletion_status()->>'state'$$), 'cancellable', 'STORY-088 AC12 the status of a request younger than 7 days is "cancellable"');
select is(pg_temp.as_call('a2', $$select public.my_deletion_status()->>'delete_by'$$)::timestamptz, now() + interval '23 days', 'STORY-088 AC12 and gives the date the sign-in screen shows (from the server)');

-- bad channel, and the owner
select is(pg_temp.as_call('a3', $$select public.request_account_deletion('mail')$$), 'err:P0001:bad_request', 'STORY-088 a channel other than app or web is refused: bad_request');
select is(pg_temp.as_call('a3', $$select public.request_account_deletion(null)$$), 'err:P0001:bad_request', 'STORY-088 and so is none');
select is(pg_temp.open_requests('a3') + pg_temp.live_consents('a3') - 2, 0, 'STORY-088 a refused call changed nothing: no request, both consents still live');
select is(pg_temp.as_call('a1', $$select public.request_account_deletion('web')$$), 'err:P0001:owner_must_transfer', 'STORY-088 AC10 the owner of a family with other members is refused: owner_must_transfer');
select is(pg_temp.open_requests('a1') + pg_temp.live_consents('a1') - 2, 0, 'STORY-088 AC10 and nothing changed: no request, consents live');
select is(pg_temp.as_call('a5', $$select public.request_account_deletion('web')$$), 'err:P0001:owner_must_transfer', 'STORY-088 AC10 the other family''s owner too (a member remains)');
delete from public.memberships where account_id = pg_temp.id('a6');
select is(pg_temp.as_call('a5', $$select public.request_account_deletion('web')$$) like 'err:%', false, 'STORY-088 AC10 the owner of a family with no other member may ask');
select is((select channel from public.deletion_requests where account_id = pg_temp.id('a5')), 'web', 'STORY-088 AC2 a request from the web is recorded as web');

-- ---------- AC12: cancel within 7 days, and what it does not undo
select is(pg_temp.as_call('a2', $$select public.cancel_my_deletion()$$), 'true', 'STORY-088 AC12 "Keep my account" within 7 days cancels the request');
select is((select count(*)::int from public.deletion_requests where account_id = pg_temp.id('a2') and cancelled_at = now() and completed_at is null), 1, 'STORY-088 AC12 the row says when it was cancelled');
select is(pg_temp.as_call('a2', $$select public.my_deletion_status()->>'state'$$), 'none', 'STORY-088 AC12 the status is "none" again');
select is(pg_temp.live_consents('a2'), 0, 'STORY-088 AC12 the consent is not brought back by cancelling: consent_records stays append-only, the person goes through the consent screens again');
select is((select count(*)::int from public.consent_records where account_id = pg_temp.id('a2') and kind in ('privacy_notice', 'family_visibility')), 2, 'STORY-088 AC12 and no consent record was added or removed by it');
select is(pg_temp.sees_rows('a2'), 0, 'STORY-088 AC12 until new consent is given the account still sees no group data');
select is(pg_temp.as_call('a2', $$select public.cancel_my_deletion()$$), 'false', 'STORY-088 cancelling with no open request does nothing and says false');
select is(pg_temp.as_call('a2', $$select public.request_account_deletion('app')$$) like 'err:%', false, 'STORY-088 a new request is possible after cancelling');
select is((select count(*)::int from public.deletion_requests where account_id = pg_temp.id('a2')), 2, 'STORY-088 and is a new row (the cancelled one stays as it was)');

-- ---------- AC11, AC12: the timeline, with the table owner dating the requests. M (a3) at t = 20 Dec 2026 10:00; V (a4) 7 days minus a minute earlier; C2... see below
select pg_temp.seed_request('a3', '2026-12-10 10:00:00+00'::timestamptz);                    -- 10 days before the clock below
delete from public.deletion_requests where account_id = pg_temp.id('a2');
select pg_temp.seed_request('a4', '2026-12-13 10:01:00+00'::timestamptz);                    -- 7 days minus a minute before 20 Dec 10:00
update public.deletion_requests set requested_at = now() - interval '7 days' + interval '1 minute', due_by = now() + interval '23 days' + interval '1 minute' where account_id = pg_temp.id('a4');
update public.deletion_requests set requested_at = now() - interval '8 days', due_by = now() + interval '22 days' where account_id = pg_temp.id('a3');
select is(pg_temp.as_call('a4', $$select public.my_deletion_status()->>'state'$$), 'cancellable', 'STORY-088 AC12 at 7 days minus a minute the request can still be cancelled');
select is(pg_temp.as_call('a3', $$select public.my_deletion_status()->>'state'$$), 'locked', 'STORY-088 AC12 from day 8 there is no "Keep my account": the status is "locked"');
select is(pg_temp.as_call('a3', $$select public.cancel_my_deletion()$$), 'err:P0001:cancel_window_closed', 'STORY-088 AC12 and cancelling is refused: cancel_window_closed');
select is(pg_temp.open_requests('a3'), 1, 'STORY-088 AC12 the locked request is still open');
select is(pg_temp.svc($$select count(*) from public.list_account_deletions_due(now())$$), '1', 'STORY-088 AC11 at 7 days minus a minute only the 8-day-old request is due, the younger one is not');
select is(pg_temp.svc($$select account_id::text from public.list_account_deletions_due(now())$$), '00000000-0000-0000-0000-0000000000a3', 'STORY-088 AC11 and it is the right one');
select is(pg_temp.svc($$select public.purge_account('00000000-0000-0000-0000-0000000000a4', now())$$), 'false', 'STORY-088 AC11 the job asked to purge it at 7 days minus a minute does nothing');
select is((select count(*)::int from public.accounts where id = pg_temp.id('a4')), 1, 'STORY-088 AC11 and the account is all there');
select is(pg_temp.svc($$select count(*) from public.list_account_deletions_due(now() + interval '1 minute')$$), '2', 'STORY-088 AC11 a minute later (day 7) it is due');
select is(pg_temp.svc($$select public.purge_account('00000000-0000-0000-0000-0000000000a1', now() + interval '30 days')$$), 'false', 'STORY-088 the job never purges an account that has no request, however late the clock');
update public.deletion_requests set cancelled_at = now() where account_id = pg_temp.id('a4');
select is(pg_temp.svc($$select count(*) from public.list_account_deletions_due(now() + interval '60 days') where account_id = '00000000-0000-0000-0000-0000000000a4'$$), '0', 'STORY-088 AC12 a cancelled request is never due');
select is(pg_temp.svc($$select public.purge_account('00000000-0000-0000-0000-0000000000a4', now() + interval '60 days')$$), 'false', 'STORY-088 AC12 and is never purged');

-- ---------- AC5: nothing is left past 23 days
select is(pg_temp.svc($$select public.deletions_overdue(now())$$), '0', 'STORY-088 AC5 at day 8 no request is overdue');
select is(pg_temp.svc($$select public.deletions_overdue(now() + interval '15 days' - interval '1 minute')$$), '0', 'STORY-088 AC5 at 23 days minus a minute after the request, none is overdue (the job that runs then processes it)');
select is(pg_temp.svc($$select public.deletions_overdue(now() + interval '15 days' + interval '1 minute')$$), '1', 'STORY-088 AC5 a minute past 23 days the request that was not processed is overdue, and the job reports it');
select is(pg_temp.svc($$select public.deletions_overdue(now() + interval '15 days' + interval '1 minute')$$)::int, (select count(*)::int from public.deletion_requests where completed_at is null and cancelled_at is null and requested_at + interval '23 days' < now() + interval '15 days' + interval '1 minute'), 'STORY-088 AC5 and counts exactly the open, uncancelled ones past 23 days');
select set_config('s410.overdue', pg_temp.svc($$select public.deletions_overdue(now() + interval '60 days')$$), true);
select is(pg_temp.svc($$select public.purge_account('00000000-0000-0000-0000-0000000000a3', now())$$), 'true', 'STORY-088 AC5 the due request is processed');
select is(pg_temp.svc($$select public.deletions_overdue(now() + interval '60 days')$$)::int, current_setting('s410.overdue')::int - 1, 'STORY-088 AC5 and a processed request is no longer overdue, whatever the clock');
select is(pg_temp.svc($$select count(*) from public.list_account_deletions_due(now() + interval '60 days') where account_id = '00000000-0000-0000-0000-0000000000a3'$$), '0', 'STORY-088 AC5 and no longer listed');

select * from finish();
rollback;
