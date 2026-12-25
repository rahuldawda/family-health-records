-- STORY-098 AC8 with STORY-101 AC12 and STORY-100 AC8: a withdrawn profile's purge and an under-18 refusal are CLAIMED before anything is removed, so that the
-- marker for a restore can be written first. A claim is final, clients can neither set nor see it, and one that waits more than a day is reported.
begin;
select plan(25);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.svc(q text) returns text language plpgsql as $f$
declare r text; m text;
begin set local role service_role; execute q into r; reset role; return coalesce(r, 'null');
exception when others then get stacked diagnostics m = message_text; reset role; return 'err:' || m; end $f$;
create function pg_temp.claims(p_kind text, p_id text) returns int language sql as $f$ select count(*)::int from app.deletion_claims where kind = p_kind and subject_id = pg_temp.id(p_id) $f$;

-- ---------- who may
select is((select bool_or(has_function_privilege(r, f, 'execute')) from unnest(array['authenticated', 'anon']) r,
  unnest(array['public.claim_profile_purge(uuid,timestamptz)', 'public.about_you_step(uuid,text,date,timestamptz)', 'public.complete_refusal(uuid,timestamptz)', 'public.list_refusals_due()']) f),
  false, 'STORY-098 AC8 no client can claim, finish or list');
select is((select bool_or(has_table_privilege(r, 'app.deletion_claims', p)) from unnest(array['authenticated', 'anon', 'service_role']) r, unnest(array['select', 'insert', 'update', 'delete']) p),
  false, 'STORY-098 AC8 the claims table has no privilege for any API role');
select is((select relrowsecurity and relforcerowsecurity from pg_class where oid = 'app.deletion_claims'::regclass), true, 'STORY-098 AC8 row security is enabled and forced on the claims');

-- ---------- a withdrawn profile: withdraw, undo within the period, and no claim can exist
select pg_temp.svc($$select public.withdraw_managed_consent('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7', '2026-12-10 10:00:00+00')$$);
select is(pg_temp.svc($$select public.claim_profile_purge('00000000-0000-0000-0000-0000000000c7', '2026-12-17 09:59:00+00')$$), 'false', 'STORY-098 AC8 inside the undo period nothing is claimed, so no marker is written');
select pg_temp.svc($$select public.undo_managed_consent_withdrawal('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7', 'oral', true, 'managed-7fd51e33', '2026-12-12 10:00:00+00')$$);
select is(pg_temp.svc($$select public.claim_profile_purge('00000000-0000-0000-0000-0000000000c7', '2027-12-10 10:00:00+00')$$), 'false', 'STORY-098 AC8 an undone withdrawal is never claimed');
select is(pg_temp.claims('profile', 'c7'), 0, 'STORY-098 AC8 and no claim is left that could remove the restored profile');

-- withdraw again, claim from day 7
select pg_temp.svc($$select public.withdraw_managed_consent('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7', '2026-12-13 10:00:00+00')$$);
select is(pg_temp.svc($$select public.claim_profile_purge('00000000-0000-0000-0000-0000000000c7', '2026-12-20 10:00:00+00')$$), 'true', 'STORY-098 AC8 from day 7 the profile is claimed');
select is(pg_temp.svc($$select public.claim_profile_purge('00000000-0000-0000-0000-0000000000c7', '2026-12-20 11:00:00+00')$$), 'true', 'STORY-098 AC8 claiming again is the same claim');
select is(pg_temp.claims('profile', 'c7'), 1, 'STORY-098 AC8 one claim');
-- a clock that lags would still allow the undo by date: the claim refuses it
select is(pg_temp.svc($$select public.undo_managed_consent_withdrawal('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7', 'oral', true, 'managed-7fd51e33', '2026-12-19 10:00:00+00')$$),
  'err:undo_expired', 'STORY-098 AC8 a claim is final: no undo, whatever the clock says');
select is(pg_temp.svc($$select public.deletions_overdue('2026-12-20 12:00:00+00')$$)::int, 0, 'STORY-098 AC8 a fresh claim is not overdue');
select is(pg_temp.svc($$select public.deletions_overdue('2026-12-21 12:00:00+00')$$)::int - pg_temp.svc($$select public.deletions_overdue('2026-12-20 12:00:00+00')$$)::int, 1, 'STORY-098 AC8 a claim that waited more than a day is counted');
select is(pg_temp.svc($$select public.purge_profile('00000000-0000-0000-0000-0000000000c7', '2026-12-20 10:00:00+00')$$), 'true', 'STORY-098 AC8 the claimed profile is purged');
select is(pg_temp.claims('profile', 'c7'), 0, 'STORY-098 AC8 and the claim goes with it');

-- ---------- the age step: M has not answered yet
-- an account that has not passed the age step has nothing of its own yet: the fixture's documents go
delete from public.lab_values where profile_id = pg_temp.id('c3');
delete from public.documents where profile_id = pg_temp.id('c3');
update public.accounts set age_confirmed_at = null where id = pg_temp.id('a3');
insert into auth.sessions (id, user_id) values ('00000000-0000-0000-0000-00000000e0a3', pg_temp.id('a3'));
select is(pg_temp.svc($$select public.about_you_step('00000000-0000-0000-0000-0000000000a3', 'Mina Member', '2015-01-01', '2026-12-20 10:00:00+00')$$), 'under_18', 'STORY-098 AC8 an under-18 date is answered under_18');
select is((select count(*)::int from public.accounts where id = pg_temp.id('a3')) + (select count(*)::int from public.profiles where id = pg_temp.id('c3')), 2, 'STORY-098 AC8 nothing is removed yet: the marker comes first');
select is(pg_temp.claims('refused', 'a3'), 1, 'STORY-098 AC8 the refusal is claimed');
select is((select count(*)::int from auth.sessions where user_id = pg_temp.id('a3')), 0, 'STORY-098 AC8 and the person is signed out');
select is(pg_temp.svc($$select public.about_you_step('00000000-0000-0000-0000-0000000000a3', 'Mina Member', '1980-01-01', '2026-12-20 10:05:00+00')$$), 'under_18', 'STORY-098 AC8 another date afterwards is still under_18');
select is(pg_temp.svc($$select public.save_about_you('00000000-0000-0000-0000-0000000000a3', 'Mina Member', '1980-01-01', '2026-12-20 10:05:00+00')$$), 'err:under_18', 'STORY-098 AC8 even the older function cannot pass a claimed account');
select is(pg_temp.svc($$select string_agg(account_id::text, ',') from public.list_refusals_due()$$), pg_temp.id('a3')::text, 'STORY-098 AC8 the job sees it');
select is(pg_temp.svc($$select public.complete_refusal('00000000-0000-0000-0000-0000000000a3', '2026-12-20 10:06:00+00')$$), 'true', 'STORY-098 AC8 finishing it');
select is((select count(*)::int from public.accounts where id = pg_temp.id('a3')) + (select count(*)::int from public.profiles where id = pg_temp.id('c3'))
  + (select count(*)::int from auth.users where id = pg_temp.id('a3')), 0, 'STORY-098 AC8 removes the account, its own profile and the sign-in');
select is(pg_temp.claims('refused', 'a3'), 0, 'STORY-098 AC8 and the claim goes with the account');
select is(pg_temp.svc($$select public.complete_refusal('00000000-0000-0000-0000-0000000000a2')$$), 'false', 'STORY-098 AC8 without a claim nothing is finished, and nothing is removed');

select * from finish();
rollback;
