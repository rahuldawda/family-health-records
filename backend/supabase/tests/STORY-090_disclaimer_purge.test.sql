-- STORY-090 / STORY-088 (S5-B5): the disclaimer record is not consent, it stays live until the account is purged, and the purge removes it with everything else the account holds.
-- Security ruling, 21 Dec 2026: the row records that the notice was shown; it is never withdrawn; `purge_account` (migration 20261221160000, "delete from public.consent_records where account_id = p_account and
-- subject_profile_id is null") deletes it. After the purge no consent_records row of ANY kind keeps the account's id. Fixture: STORY-058. Account a4 (the viewer) is purged; a3 (the member) is left alone.
begin;
select plan(7);
\ir fixtures/rls_fixture.psql
create function pg_temp.svc(q text) returns text language plpgsql as $f$
declare r text; s text; m text;
begin set local role service_role; execute q into r; reset role; return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate, m = message_text; reset role; return 'err:' || s || ':' || m; end $f$;

insert into public.consent_text_versions (kind, text_version, published_at) values ('disclaimer', 'disclaimer-bbbbbbb2', now() - interval '2 seconds') on conflict do nothing;
insert into public.consent_records (account_id, kind, capacity, text_version, method) values
  ('00000000-0000-0000-0000-0000000000a4', 'disclaimer', 'self', 'disclaimer-bbbbbbb2', 'button'),
  ('00000000-0000-0000-0000-0000000000a3', 'disclaimer', 'self', 'disclaimer-bbbbbbb2', 'button');
-- the viewer asks to be deleted, eight days ago, and withdrew her consent then (the withdrawal touches the two consent kinds only)
insert into public.deletion_requests (account_id, requested_at, due_by, channel) values ('00000000-0000-0000-0000-0000000000a4', now() - interval '8 days', now() + interval '22 days', 'app');
update public.consent_records set withdrawn_at = now() - interval '8 days' where account_id = '00000000-0000-0000-0000-0000000000a4' and kind in ('privacy_notice', 'family_visibility');

select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a4'), 3, 'STORY-090 before the purge the account holds three records: the two consents and the disclaimer');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a4' and kind = 'disclaimer' and withdrawn_at is null), 1, 'STORY-090 the disclaimer record is still live although her consent was withdrawn: it is not consent and is never withdrawn');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a4' and kind <> 'disclaimer' and withdrawn_at is null), 0, 'STORY-088 no live account-level consent is left (the disclaimer does not count as one)');
select is(app.subject_has_consent('00000000-0000-0000-0000-0000000000a4'), false, 'STORY-090 with her consents withdrawn she has no consent, whatever the disclaimer row says');

select is(pg_temp.svc($$select public.purge_account('00000000-0000-0000-0000-0000000000a4', now())$$), 'true', 'STORY-088 the purge runs');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a4'), 0, 'STORY-088 after the purge no consent_records row of any kind, the disclaimer included, keeps her account id');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a3' and kind = 'disclaimer'), 1, 'STORY-090 another account''s disclaimer record is untouched');
select * from finish();
