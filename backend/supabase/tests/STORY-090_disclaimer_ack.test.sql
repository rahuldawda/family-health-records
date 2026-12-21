-- STORY-090 AC2 (S5-B5): the health-disclaimer acknowledgement. Security plan docs/security/S5-B5-plan.md section 4 (cases 1 to 9), acceptance plan docs/testing/s5/S5-B5.md (DS-2 to DS-6).
--   public.record_my_disclaimer_ack(p_text_version text) returns boolean     authenticated only; the caller's own account only; needs an account, not a membership.
--     true: wrote a consent_records row (kind disclaimer, capacity self, method button, granted_at = the server's now()). false: that version was already recorded, nothing written.
--     42501 not_allowed: no account. P0001 disclaimer_version: null, empty, unknown, another kind's, an older or a future-dated version; the message is the code only.
-- The tap time is always the server's (team lead, 21 Dec 2026): the function has no time parameter.
begin;
select plan(44);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.as_call(p_who text, q text) returns text language plpgsql as $f$
declare r text; s text; m text;
begin
  if p_who = 'anon' then set local role anon; else perform pg_temp.act(pg_temp.id(p_who)); end if;
  execute q into r; reset role; perform set_config('request.jwt.claims', '', true); return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate, m = message_text; reset role; perform set_config('request.jwt.claims', '', true); return 'err:' || s || ':' || m; end $f$;
-- how many disclaimer rows the account can read of the given account's
create function pg_temp.sees_rows(p_viewer text, p_of text) returns int language plpgsql as $f$
declare n int; begin perform pg_temp.act(pg_temp.id(p_viewer));
  select count(*) into n from public.consent_records where account_id = pg_temp.id(p_of) and kind = 'disclaimer';
  reset role; perform set_config('request.jwt.claims', '', true); return n; end $f$;
create function pg_temp.sees_profile(p_viewer text, p_of text) returns int language plpgsql as $f$
declare n int; begin perform pg_temp.act(pg_temp.id(p_viewer));
  select count(*) into n from public.profiles where account_id = pg_temp.id(p_of);
  reset role; perform set_config('request.jwt.claims', '', true); return n; end $f$;
create function pg_temp.rows_of(p_acct text) returns int language sql as $f$ select count(*)::int from public.consent_records where account_id = pg_temp.id(p_acct) and kind = 'disclaimer' $f$;
create function pg_temp.sqlstate_as(p_who text, q text) returns text language plpgsql as $f$
declare s text; begin perform pg_temp.act(pg_temp.id(p_who));
  begin execute q; s := 'ok'; exception when others then get stacked diagnostics s = returned_sqlstate; end;
  reset role; perform set_config('request.jwt.claims', '', true); return s; end $f$;

-- The migration publishes the approved text (disclaimer-ca2e694a); it is dated back here so the versions below are the ones that compare.
update public.consent_text_versions set published_at = now() - interval '3 days' where kind = 'disclaimer';
-- Published disclaimer texts: an older one, the current one (a minute ago) and a future-dated one.
insert into public.consent_text_versions (kind, text_version, published_at) values
  ('disclaimer', 'disclaimer-0a0a0a0a', now() - interval '2 days'), ('disclaimer', 'disclaimer-aaaaaaaa', now() - interval '1 minute'), ('disclaimer', 'disclaimer-ffffffff', now() + interval '1 day');
-- an account that belongs to no family
insert into auth.users (id, email) values (pg_temp.id('a7'), 'nobody@example.test');
insert into public.accounts (id, display_name) values (pg_temp.id('a7'), 'No Family');
create temp table log_before as select count(*)::int n from public.activity_log;
grant select on log_before to public;

-- ---------- 1 shape
select is((select prosecdef from pg_proc where oid = to_regprocedure('public.record_my_disclaimer_ack(text)')), true, 'STORY-090 AC2 record_my_disclaimer_ack(text) is SECURITY DEFINER');
select is((select exists (select 1 from unnest(proconfig) c where c in ('search_path=""', 'search_path=')) from pg_proc where oid = to_regprocedure('public.record_my_disclaimer_ack(text)')), true, 'STORY-090 AC2 its search_path is empty');
select is((select pronargs::int || ':' || coalesce(proargnames[1], '') from pg_proc where oid = to_regprocedure('public.record_my_disclaimer_ack(text)')), '1:p_text_version', 'STORY-090 AC2 it takes the text version only: no account parameter, no time parameter');
select is(coalesce(has_function_privilege('anon', to_regprocedure('public.record_my_disclaimer_ack(text)'), 'execute') or has_function_privilege('public', to_regprocedure('public.record_my_disclaimer_ack(text)'), 'execute'), true), false, 'STORY-090 AC2 anon and public have no EXECUTE');
select is(coalesce(has_function_privilege('authenticated', to_regprocedure('public.record_my_disclaimer_ack(text)'), 'execute'), false), true, 'STORY-090 AC2 authenticated has EXECUTE');

-- ---------- 2 allowed for every role, and for an account with no membership
select is(pg_temp.as_call('a1', $$select public.record_my_disclaimer_ack('disclaimer-aaaaaaaa')$$), 'true', 'STORY-090 AC2 the owner records the current version');
select is(pg_temp.as_call('a2', $$select public.record_my_disclaimer_ack('disclaimer-aaaaaaaa')$$), 'true', 'STORY-090 AC2 the caregiver records it');
select is(pg_temp.as_call('a3', $$select public.record_my_disclaimer_ack('disclaimer-aaaaaaaa')$$), 'true', 'STORY-090 AC2 the member records it');
select is(pg_temp.as_call('a4', $$select public.record_my_disclaimer_ack('disclaimer-aaaaaaaa')$$), 'true', 'STORY-090 AC2 the viewer records it');
select is(pg_temp.as_call('a7', $$select public.record_my_disclaimer_ack('disclaimer-aaaaaaaa')$$), 'true', 'STORY-090 AC2 an account with no membership records it');
select is((select count(*)::int from public.consent_records where kind = 'disclaimer' and account_id in (pg_temp.id('a1'), pg_temp.id('a2'), pg_temp.id('a3'), pg_temp.id('a4'), pg_temp.id('a7'))
             and capacity = 'self' and method = 'button' and text_version = 'disclaimer-aaaaaaaa' and subject_profile_id is null and withdrawn_at is null and evidence_document_id is null and granted_at = now()), 5,
          'STORY-090 AC2 each of the five has one row: kind disclaimer, capacity self, method button, the version, granted_at the server''s now(), no subject');
select is((select count(*)::int from public.consent_records where kind = 'disclaimer'), 5, 'STORY-090 AC2 and nobody else got one');

-- ---------- 3 idempotent
select is(pg_temp.as_call('a3', $$select public.record_my_disclaimer_ack('disclaimer-aaaaaaaa')$$), 'false', 'STORY-090 AC5 a second call with the same version answers false');
select is(pg_temp.rows_of('a3'), 1, 'STORY-090 AC5 and adds no row');

-- ---------- 4 refusals: the code only, nothing written
select is(pg_temp.as_call('a6', $$select public.record_my_disclaimer_ack(null)$$), 'err:P0001:disclaimer_version', 'STORY-090 AC4 null is refused with the bare code');
select is(pg_temp.as_call('a6', $$select public.record_my_disclaimer_ack('')$$), 'err:P0001:disclaimer_version', 'STORY-090 AC4 an empty version is refused');
select is(pg_temp.as_call('a6', $$select public.record_my_disclaimer_ack('disclaimer-deadbeef')$$), 'err:P0001:disclaimer_version', 'STORY-090 AC4 an unknown version is refused');
select is(pg_temp.as_call('a6', $$select public.record_my_disclaimer_ack('privacy-0a1b2c3d')$$), 'err:P0001:disclaimer_version', 'STORY-090 AC4 another kind''s version (the privacy notice) is refused');
select is(pg_temp.as_call('a6', $$select public.record_my_disclaimer_ack('disclaimer-0a0a0a0a')$$), 'err:P0001:disclaimer_version', 'STORY-090 AC4 an older published version is refused');
select is(pg_temp.as_call('a6', $$select public.record_my_disclaimer_ack('disclaimer-ffffffff')$$), 'err:P0001:disclaimer_version', 'STORY-090 AC4 a future-dated version is refused');
select is(pg_temp.as_call('a6', $$select public.record_my_disclaimer_ack('disclaimer-canary99')$$), 'err:P0001:disclaimer_version', 'STORY-090 AC4 the message is exactly the code: a canary version string is not in it');
select is(pg_temp.rows_of('a6'), 0, 'STORY-090 AC4 and none of the refusals wrote anything');
select is(pg_temp.as_call('ff', $$select public.record_my_disclaimer_ack('disclaimer-aaaaaaaa')$$), 'err:42501:not_allowed', 'STORY-090 AC2 a signed-in caller with no accounts row is refused: not_allowed');
select is((select count(*)::int from public.consent_records where kind = 'disclaimer' and account_id = pg_temp.id('ff')), 0, 'STORY-090 AC2 and gets no record');

-- ---------- 5 own row only; no client write path
select is(pg_temp.sees_rows('a1', 'a3'), 1, 'STORY-090 AC2 the owner sees the member''s disclaimer record (the owner policy, by design: no health data)');
select is(pg_temp.sees_rows('a3', 'a3'), 1, 'STORY-090 AC2 the person sees their own');
select is(pg_temp.sees_rows('a5', 'a3'), 0, 'STORY-090 AC2 the owner of another family sees nothing of it');
select is(pg_temp.sees_rows('a4', 'a3'), 0, 'STORY-090 AC2 nor does the viewer');
select is(pg_temp.sqlstate_as('a3', $$insert into public.consent_records (account_id, kind, capacity, text_version, method) values (pg_temp.id('a3'), 'disclaimer', 'self', 'disclaimer-aaaaaaaa', 'button')$$), '42501', 'STORY-090 AC2 a client cannot INSERT into consent_records');
select is(pg_temp.sqlstate_as('a3', $$update public.consent_records set granted_at = now() - interval '1 year' where kind = 'disclaimer'$$), '42501', 'STORY-090 AC2 a client cannot UPDATE it (the time cannot be changed)');
select is(pg_temp.sqlstate_as('a3', $$delete from public.consent_records where kind = 'disclaimer'$$), '42501', 'STORY-090 AC2 a client cannot DELETE it');

-- ---------- 6 anon
select is(pg_temp.as_call('anon', $$select public.record_my_disclaimer_ack('disclaimer-aaaaaaaa')$$), 'err:42501:permission denied for function record_my_disclaimer_ack', 'STORY-090 AC2 anon is refused with 42501');

-- ---------- 7 it is not consent
select is(app.subject_has_consent(pg_temp.id('a7')), false, 'STORY-090 AC3 an account whose only record is the disclaimer has no consent');
select is(pg_temp.as_call('a7', $$select public.record_my_disclaimer_ack('disclaimer-aaaaaaaa')$$), 'false', 'STORY-090 AC3 (setup) its disclaimer record is there');
select is(pg_temp.as_call('a3', $$select public.withdraw_my_consent()$$), '', 'STORY-090 AC3 (setup) the member withdraws their consent');
select is(app.subject_has_consent(pg_temp.id('a3')), false, 'STORY-090 AC3 with privacy and family consent withdrawn the live disclaimer record does not count: no consent');
select is(pg_temp.sees_profile('a4', 'a3'), 0, 'STORY-090 AC3 so the member''s profile stays hidden from the family');
select is((select count(*)::int from public.consent_records where account_id = pg_temp.id('a3') and kind = 'disclaimer' and withdrawn_at is null and granted_at = now()), 1, 'STORY-090 AC3 withdraw_my_consent() left the disclaimer record untouched');

-- ---------- 8 new wording
insert into public.consent_text_versions (kind, text_version, published_at) values ('disclaimer', 'disclaimer-bbbbbbbb', now() - interval '1 second');
select is((select count(*)::int from public.consent_records c where c.account_id = pg_temp.id('a3') and c.kind = 'disclaimer'
             and c.text_version = (select t.text_version from public.consent_text_versions t where t.kind = 'disclaimer' and t.published_at <= now() order by t.published_at desc limit 1)), 0, 'STORY-090 AC2 after a new wording the old acknowledgement is not for the current version');
select is(pg_temp.as_call('a3', $$select public.record_my_disclaimer_ack('disclaimer-aaaaaaaa')$$), 'err:P0001:disclaimer_version', 'STORY-090 AC2 the old version is no longer accepted');
select is(pg_temp.as_call('a3', $$select public.record_my_disclaimer_ack('disclaimer-bbbbbbbb')$$), 'true', 'STORY-090 AC2 the new version is recorded');
select is(pg_temp.rows_of('a3'), 2, 'STORY-090 AC2 the first row stays: two rows, append-only');

-- ---------- 9 no activity entry; deletion
select is((select count(*)::int from public.activity_log) - (select n from log_before), 0, 'STORY-090 AC2 nothing was written to the family activity log');
delete from public.accounts where id = pg_temp.id('a7');
select is(pg_temp.rows_of('a7'), 0, 'STORY-090 AC2 deleting the account removes its disclaimer records (cascade)');
select * from finish();
rollback;
