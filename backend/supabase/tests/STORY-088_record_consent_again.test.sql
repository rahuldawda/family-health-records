-- STORY-088 AC12 (the "Keep my account" path, team lead 20 Dec 2026): cancelling the request does not give consent back, and the family stays hidden until the person goes through the consent screens again, which write NEW
-- records (consent_records stays append-only). This file tests the function those screens call for an existing member. Contract: docs/testing/s4/S4-10.md.
--   public.record_my_consent_again(p_privacy_text_version text, p_family_text_version text) returns boolean      authenticated only; the caller's own account only (no account parameter)
--     true when it wrote the two new records, false when both consents were already live (nothing written: asking twice is safe).
--     Refused, with nothing written: not signed in (42501), the caller is not a member of a family (42501 not_allowed), an open deletion request (P0001 deletion_open), a text version that is not the CURRENT published
--     version of its kind, unknown, or null (P0001 consent_missing). Current = the latest published_at of its kind in consent_text_versions.
--     Writes two rows for the caller, kind privacy_notice and family_visibility: capacity self, method button, the given text versions, granted_at = now(), no subject profile, not withdrawn; earlier rows untouched.
begin;
select plan(30);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.as_call(p_who text, q text) returns text language plpgsql as $f$
declare r text; s text; m text;
begin
  if p_who = 'anon' then set local role anon; else perform pg_temp.act(pg_temp.id(p_who)); end if;
  execute q into r; reset role; perform set_config('request.jwt.claims', '', true); return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate, m = message_text; reset role; perform set_config('request.jwt.claims', '', true); return 'err:' || s || ':' || m; end $f$;
-- what the account can see of OTHER people's rows (profiles, memberships)
create function pg_temp.sees(p_acct text) returns int language plpgsql as $f$
declare n int; begin perform pg_temp.act(pg_temp.id(p_acct));
  select (select count(*) from public.profiles where account_id is distinct from auth.uid()) + (select count(*) from public.memberships where account_id <> auth.uid()) into n;
  reset role; perform set_config('request.jwt.claims', '', true); return n; end $f$;
create function pg_temp.rows_of(p_acct text) returns int language sql as $f$ select count(*)::int from public.consent_records where account_id = pg_temp.id(p_acct) and subject_profile_id is null and kind in ('privacy_notice', 'family_visibility') $f$;
create function pg_temp.live(p_acct text) returns int language sql as $f$ select count(*)::int from public.consent_records where account_id = pg_temp.id(p_acct) and subject_profile_id is null and kind in ('privacy_notice', 'family_visibility') and withdrawn_at is null $f$;

-- the current texts are the newest ALREADY published ones (published_at <= now()); the fixture's own versions are older; two newer texts dated tomorrow are not published yet, so they are not current
update public.consent_text_versions set published_at = now() - interval '1 day' where kind in ('privacy_notice', 'family_visibility'); -- every text there is so far, the seed's drafts included (they are published when the database is created)
insert into public.consent_text_versions (kind, text_version, published_at) values
  ('privacy_notice', 'privacy-aaaaaaaa', now() - interval '1 minute'), ('family_visibility', 'family-bbbbbbbb', now() - interval '1 minute'),
  ('privacy_notice', 'privacy-cccccccc', now() + interval '1 day'), ('family_visibility', 'family-dddddddd', now() + interval '1 day');
-- an account that belongs to no family
insert into auth.users (id, email) values (pg_temp.id('a7'), 'nobody@example.test');
insert into public.accounts (id, display_name) values (pg_temp.id('a7'), 'No Family');

-- ---------- who may call
select is(coalesce(has_function_privilege('authenticated', to_regprocedure('public.record_my_consent_again(text, text)'), 'execute'), false), true, 'STORY-088 AC12 a signed-in caller may call record_my_consent_again');
select is(coalesce(has_function_privilege('anon', to_regprocedure('public.record_my_consent_again(text, text)'), 'execute') or has_function_privilege('public', to_regprocedure('public.record_my_consent_again(text, text)'), 'execute'), true), false, 'STORY-088 AC12 anon and public may not');
select is((select prosecdef and exists (select 1 from unnest(proconfig) c where c in ('search_path=""', 'search_path=')) from pg_proc where oid = to_regprocedure('public.record_my_consent_again(text, text)')), true, 'STORY-088 AC12 it is SECURITY DEFINER with an empty search_path, and it has no account parameter');
select is(pg_temp.as_call('anon', $$select public.record_my_consent_again('privacy-aaaaaaaa', 'family-bbbbbbbb')$$), 'err:42501:permission denied for function record_my_consent_again', 'STORY-088 AC12 anon is refused');

-- ---------- a member with an open request is refused
select is(pg_temp.as_call('a3', $$select public.request_account_deletion('app') is not null$$), 'true', 'STORY-088 AC12 (setup) the member asks to delete the account');
select is(pg_temp.as_call('a3', $$select public.record_my_consent_again('privacy-aaaaaaaa', 'family-bbbbbbbb')$$), 'err:P0001:deletion_open', 'STORY-088 AC12 with the request open it is refused: deletion_open');
select is(pg_temp.rows_of('a3'), 2, 'STORY-088 AC12 and nothing was written');

-- ---------- "Keep my account": the request is cancelled, the consent is not back, the family is hidden
select is(pg_temp.as_call('a3', $$select public.cancel_my_deletion()$$), 'true', 'STORY-088 AC12 (setup) Keep my account cancels the request');
select is(pg_temp.live('a3'), 0, 'STORY-088 AC12 the earlier consent is still withdrawn: cancelling does not restore it');
select is(pg_temp.sees('a3'), 0, 'STORY-088 AC12 and the family stays hidden');

-- ---------- refusals with nothing written
select is(pg_temp.as_call('a7', $$select public.record_my_consent_again('privacy-aaaaaaaa', 'family-bbbbbbbb')$$), 'err:42501:not_allowed', 'STORY-088 AC12 an account that belongs to no family is refused: not_allowed');
select is((select count(*)::int from public.consent_records where account_id = pg_temp.id('a7')), 0, 'STORY-088 AC12 and gets no record');
select is(pg_temp.as_call('a3', $$select public.record_my_consent_again('privacy-0a1b2c3d', 'family-bbbbbbbb')$$), 'err:P0001:consent_outdated', 'STORY-088 AC12 an older published privacy text is not the current one: consent_outdated');
select is(pg_temp.as_call('a3', $$select public.record_my_consent_again('privacy-aaaaaaaa', 'family-4e5f6a7b')$$), 'err:P0001:consent_outdated', 'STORY-088 AC12 nor an older family text');
select is(pg_temp.as_call('a3', $$select public.record_my_consent_again('privacy-cccccccc', 'family-dddddddd')$$), 'err:P0001:consent_missing', 'STORY-088 AC12 nor texts dated in the future: not published yet, so not current (the published ones are still accepted below)');
select is(pg_temp.as_call('a3', $$select public.record_my_consent_again('privacy-deadbeef', 'family-bbbbbbbb')$$), 'err:P0001:consent_missing', 'STORY-088 AC12 nor a text that was never published');
select is(pg_temp.as_call('a3', $$select public.record_my_consent_again('family-bbbbbbbb', 'privacy-aaaaaaaa')$$), 'err:P0001:consent_missing', 'STORY-088 AC12 nor the two kinds swapped');
select is(pg_temp.as_call('a3', $$select public.record_my_consent_again(null, 'family-bbbbbbbb')$$) || pg_temp.as_call('a3', $$select public.record_my_consent_again('privacy-aaaaaaaa', '')$$), 'err:P0001:consent_missingerr:P0001:consent_missing', 'STORY-088 AC12 nor a missing or empty one');
select is(pg_temp.rows_of('a3') + pg_temp.live('a3'), 2, 'STORY-088 AC12 and none of those wrote anything');

-- ---------- the consent screens again: two new records, the family is back
select is(pg_temp.as_call('a3', $$select public.record_my_consent_again('privacy-aaaaaaaa', 'family-bbbbbbbb')$$), 'true', 'STORY-088 AC12 with the current texts it records the consent again and answers true');
select is(pg_temp.rows_of('a3'), 4, 'STORY-088 AC12 two NEW rows: the table is append-only, the two earlier rows are still there');
select is((select count(*)::int from public.consent_records where account_id = pg_temp.id('a3') and subject_profile_id is null and withdrawn_at is not null and granted_at = '2026-12-01 09:00:00+00'), 2, 'STORY-088 AC12 and they keep their withdrawal');
select is((select count(*)::int from public.consent_records where account_id = pg_temp.id('a3') and subject_profile_id is null and withdrawn_at is null and capacity = 'self' and method = 'button' and granted_at = now()
              and ((kind = 'privacy_notice' and text_version = 'privacy-aaaaaaaa') or (kind = 'family_visibility' and text_version = 'family-bbbbbbbb'))), 2, 'STORY-088 AC12 the new rows: both kinds, capacity self, method button, the given texts, granted now, not withdrawn, like the ones the invite writes');
select ok(pg_temp.sees('a3') > 0, 'STORY-088 AC12 the family is visible to the person again');
select is(pg_temp.as_call('a3', $$select public.my_deletion_status()->>'state'$$), 'none', 'STORY-088 AC12 and there is no request any more');
select is((select count(*)::int from public.deletion_requests where account_id = pg_temp.id('a3') and cancelled_at is not null), 1, 'STORY-088 AC12 the cancelled request stays as it was (cancelled, not deleted)');

-- ---------- safe to repeat; only the caller is affected
select is(pg_temp.as_call('a3', $$select public.record_my_consent_again('privacy-aaaaaaaa', 'family-bbbbbbbb')$$), 'false', 'STORY-088 AC12 asking again with both consents live writes nothing and answers false');
select is(pg_temp.rows_of('a3'), 4, 'STORY-088 AC12 still four rows');
select is((select count(*)::int from public.consent_records where account_id <> pg_temp.id('a3') and granted_at = now() and text_version in ('privacy-aaaaaaaa', 'family-bbbbbbbb')), 0, 'STORY-088 AC12 nobody else got a record: the function acts for the caller only');
select is((select count(*)::int from public.consent_records where account_id = pg_temp.id('a2') and subject_profile_id is null and withdrawn_at is null), 2, 'STORY-088 AC12 another member''s consent is as it was');
select * from finish();
rollback;
