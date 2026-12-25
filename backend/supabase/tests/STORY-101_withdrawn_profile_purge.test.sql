-- STORY-101 AC12 and AC13 (slice 4, PR S4-10, with STORY-088): a managed adult's or a child's profile whose consent was withdrawn and not undone is deleted by the job: nothing before 7 days, by 23 days
-- at the latest, with every document (rows; files first, by the Edge Function), the open invites bound to it, and every activity entry whose subject is the profile, the withdrawal and undo entries included.
-- Contract: docs/testing/s4/S4-10.md. service_role only: public.list_profile_deletions_due(p_now) returns table (profile_id), public.list_objects_for_profile(p_profile uuid) returns table (storage_provider, object_key),
-- public.purge_profile(p_profile uuid, p_now timestamptz) returns boolean, public.deletions_overdue(p_now) returns integer (counts accounts and profiles). The withdrawal itself is S4-4's
-- public.withdraw_managed_consent(p_actor, p_profile, p_now); the clock is injected through p_now. Fixture: STORY-058 plus the documents fixture; P_X (c7) is the managed adult whose consent C (a2) recorded.
begin;
select plan(36);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.svc(q text) returns text language plpgsql as $f$
declare r text; s text; m text;
begin set local role service_role; execute q into r; reset role; return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate, m = message_text; reset role; return 'err:' || s || ':' || m; end $f$;
create function pg_temp.n(q text) returns int language plpgsql as $f$ declare r int; begin execute q into r; return r; end $f$;
create function pg_temp.t0() returns timestamptz language sql immutable as $f$ select '2026-12-10 10:00:00+00'::timestamptz $f$;
create function pg_temp.fn_privilege(p_role text, p_sig text) returns boolean language sql as $f$ select coalesce(has_function_privilege(p_role, to_regprocedure(p_sig), 'execute'), false) $f$;

-- other people's rows that must survive: an entry about P_M, one about P_X's neighbour; and for P_X: entries of several kinds and an open invite that survived the withdrawal (inserted by the owner of the table)
delete from public.activity_log;
insert into public.activity_log (group_id, actor_account_id, action, profile_id, document_id, at) values
  (pg_temp.id('b1'), pg_temp.id('a2'), 'upload', pg_temp.id('c7'), pg_temp.id('d3'), '2026-12-01 10:00:00+00'),
  (pg_temp.id('b1'), pg_temp.id('a3'), 'view', pg_temp.id('c7'), pg_temp.id('d4'), '2026-12-02 10:00:00+00'),
  (pg_temp.id('b1'), pg_temp.id('a2'), 'upload', pg_temp.id('c3'), pg_temp.id('d2'), '2026-12-03 10:00:00+00'),
  (pg_temp.id('b1'), pg_temp.id('a1'), 'role_change', null, null, '2026-12-04 10:00:00+00');
select pg_temp.svc($$select public.withdraw_managed_consent('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7', '2026-12-10 10:00:00+00')$$);
insert into public.invites (id, group_id, token_hash, role, claim_profile_id, created_by) values
  ('00000000-0000-0000-0000-00000000c0a1', pg_temp.id('b1'), sha256('stray-invite-for-px'), 'member', pg_temp.id('c7'), pg_temp.id('a1')),
  ('00000000-0000-0000-0000-00000000c0a2', pg_temp.id('b1'), sha256('invite-for-nobody'), 'member', null, pg_temp.id('a1'));
select set_config('s410.p.objects', (select string_agg(object_key::text, ',' order by object_key::text) from public.documents where profile_id = pg_temp.id('c7')), true);
select set_config('s410.p.entries_other', (select count(*)::text from public.activity_log where profile_id is distinct from pg_temp.id('c7')), true);
select set_config('s410.p.docs_other', (select md5(string_agg(to_jsonb(d)::text, '|' order by d.id)) from public.documents d where d.profile_id <> pg_temp.id('c7')), true);

-- ---------- who may call
select is((select bool_and(pg_temp.fn_privilege('service_role', f)) from unnest(array['public.list_profile_deletions_due(timestamptz)', 'public.list_objects_for_profile(uuid)', 'public.purge_profile(uuid,timestamptz)']) f), true, 'STORY-101 AC12 the service role may call the three functions');
select is((select bool_or(pg_temp.fn_privilege('authenticated', f) or pg_temp.fn_privilege('anon', f) or pg_temp.fn_privilege('public', f)) from unnest(array['public.list_profile_deletions_due(timestamptz)', 'public.list_objects_for_profile(uuid)', 'public.purge_profile(uuid,timestamptz)']) f), false, 'STORY-101 AC12 clients may not');

-- ---------- AC12: nothing before 7 days
select is(pg_temp.svc($$select count(*) from public.list_profile_deletions_due('2026-12-17 09:59:00+00') where profile_id = '00000000-0000-0000-0000-0000000000c7'$$), '0', 'STORY-101 AC12 at 7 days minus a minute the profile is not due');
select is(pg_temp.svc($$select public.purge_profile('00000000-0000-0000-0000-0000000000c7', '2026-12-17 09:59:00+00')$$), 'false', 'STORY-101 AC12 and the job asked to purge the profile then does nothing');
select is(pg_temp.n($$select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000c7'$$) + pg_temp.n($$select count(*)::int from public.documents where profile_id = '00000000-0000-0000-0000-0000000000c7'$$), 3, 'STORY-101 AC12 the profile and its two documents are all there');
select is(pg_temp.svc($$select count(*) from public.list_profile_deletions_due('2026-12-17 10:00:00+00') where profile_id = '00000000-0000-0000-0000-0000000000c7'$$), '1', 'STORY-101 AC12 from day 7 it is due');
select is(pg_temp.svc($$select string_agg(profile_id::text, ',' order by profile_id::text) from public.list_profile_deletions_due('2026-12-25 10:00:00+00')$$), '00000000-0000-0000-0000-0000000000c7,00000000-0000-0000-0000-0000000000c8', 'STORY-101 AC12 only profiles whose consent was withdrawn are due: P_X, and P_Y of the fixture (withdrawn on 5 Dec)');

-- ---------- the files first
select is(pg_temp.svc($$select string_agg(object_key::text, ',' order by object_key::text) from public.list_objects_for_profile('00000000-0000-0000-0000-0000000000c7')$$), current_setting('s410.p.objects'), 'STORY-101 AC12 the files of the profile are listed, with their providers: the two documents of P_X');
select is(pg_temp.svc($$select count(*) from public.list_objects_for_profile('00000000-0000-0000-0000-0000000000ff')$$), '0', 'STORY-101 AC12 a profile that does not exist has none');

-- ---------- 23 days: the overdue count the job reports
select set_config('s410.p.over_before', pg_temp.svc($$select public.deletions_overdue('2027-01-02 09:59:00+00')$$), true);
select is(pg_temp.svc($$select public.deletions_overdue('2027-01-02 10:01:00+00')$$)::int - current_setting('s410.p.over_before')::int, 1, 'STORY-101 AC12 a minute past 23 days after the withdrawal the profile that was not deleted is counted as overdue (the job reports it)');

-- ---------- the purge
select is(pg_temp.svc($$select public.purge_profile('00000000-0000-0000-0000-0000000000c7', '2026-12-18 10:00:00+00')$$), 'true', 'STORY-101 AC12 at day 8 the purge of P_X answers true');
select is(pg_temp.n($$select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000c7'$$), 0, 'STORY-101 AC12 the profile is deleted');
select is(pg_temp.n($$select count(*)::int from public.documents where profile_id = '00000000-0000-0000-0000-0000000000c7'$$), 0, 'STORY-101 AC12 every document on it, the Trash included');
select is(pg_temp.n($$select count(*)::int from public.document_pages where document_id in ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000d4')$$), 0, 'STORY-101 AC12 with its pages');
select is(pg_temp.n($$select count(*)::int from public.lab_values where profile_id = '00000000-0000-0000-0000-0000000000c7'$$), 0, 'STORY-101 AC12 and every value of the person, confirmed or not');
select is(pg_temp.n($$select count(*)::int from public.invites where id = '00000000-0000-0000-0000-00000000c0a1'$$), 0, 'STORY-101 AC12 (I14) the open invite bound to the profile is deleted, not only unbound');
select is(pg_temp.n($$select count(*)::int from public.invites where id = '00000000-0000-0000-0000-00000000c0a2'$$), 1, 'STORY-101 AC12 an invite that is not bound to it stays');
select is(pg_temp.n($$select count(*)::int from public.activity_log where profile_id = '00000000-0000-0000-0000-0000000000c7'$$), 0, 'STORY-101 AC13 every activity entry whose subject is the profile is deleted: its uploads, its views and the withdrawal');
select is(pg_temp.n($$select count(*)::int from public.activity_log where action in ('consent_withdraw', 'consent_undo') and profile_id = '00000000-0000-0000-0000-0000000000c7'$$), 0, 'STORY-101 AC13 the withdrawal and undo entries too');
select is(pg_temp.n($$select count(*)::int from public.activity_log$$)::text, current_setting('s410.p.entries_other'), 'STORY-101 AC13 and no entry about anyone else was deleted');
select is((select md5(string_agg(to_jsonb(d)::text, '|' order by d.id)) from public.documents d where d.profile_id <> pg_temp.id('c7')), current_setting('s410.p.docs_other'), 'STORY-101 AC12 the other profiles'' documents are untouched');
select is(pg_temp.n($$select count(*)::int from public.profiles where id in ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000c5')$$), 3, 'STORY-101 AC12 the other people are all there');
select is(pg_temp.svc($$select public.purge_profile('00000000-0000-0000-0000-0000000000c7', '2026-12-30 10:00:00+00')$$), 'false', 'STORY-101 AC12 a second run does nothing');
select is(pg_temp.n($$select count(*)::int from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000c7'$$), 0, 'STORY-101 AC12 no consent record still points at the deleted profile (what is kept of the record itself is OPEN: DATA_INVENTORY 6.3)');

-- ---------- what is never purged
select is(pg_temp.svc($$select public.purge_profile('00000000-0000-0000-0000-0000000000c9', '2027-12-10 10:00:00+00')$$), 'false', 'STORY-101 AC12 a profile whose consent was never withdrawn (P_K, a child waiting) is never purged, however late the clock');
select is(pg_temp.svc($$select public.purge_profile('00000000-0000-0000-0000-0000000000ca', '2027-12-10 10:00:00+00')$$), 'false', 'STORY-101 AC12 nor an approved child (P_K2)');
select is(pg_temp.svc($$select public.purge_profile('00000000-0000-0000-0000-0000000000c3', '2027-12-10 10:00:00+00')$$), 'false', 'STORY-101 AC12 nor a person with a login (P_M): their deletion is the account''s (STORY-088)');
select is(pg_temp.svc($$select public.purge_profile('00000000-0000-0000-0000-0000000000ff', '2027-12-10 10:00:00+00')$$), 'false', 'STORY-101 AC12 nor a profile that does not exist');

-- ---------- an undone withdrawal is not purged: P_K2 is withdrawn and undone within 7 days
select pg_temp.svc($$select public.withdraw_managed_consent('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000ca', '2026-12-10 10:00:00+00')$$);
select pg_temp.svc($$select public.undo_managed_consent_withdrawal('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000ca', 'button', true, 'parental-a8bb4b97', '2026-12-12 10:00:00+00')$$);
select is(pg_temp.svc($$select count(*) from public.list_profile_deletions_due('2027-12-10 10:00:00+00') where profile_id = '00000000-0000-0000-0000-0000000000ca'$$), '0', 'STORY-101 AC12 a withdrawal that was undone within 7 days is never due');
select is(pg_temp.svc($$select public.purge_profile('00000000-0000-0000-0000-0000000000ca', '2027-12-10 10:00:00+00')$$), 'false', 'STORY-101 AC12 and never purged');
select is(pg_temp.n($$select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000ca'$$) + pg_temp.n($$select count(*)::int from public.documents where profile_id = '00000000-0000-0000-0000-0000000000ca'$$), 2, 'STORY-101 AC12 P_K2 and its document are still there');
select is(pg_temp.n($$select count(*)::int from public.activity_log where profile_id = '00000000-0000-0000-0000-0000000000ca' and action in ('consent_withdraw', 'consent_undo')$$), 2, 'STORY-101 AC13 its withdrawal and undo entries stay: they are deleted only with a deleted profile');

-- ---------- the fixture's P_Y (withdrawn 5 Dec 2026, never undone) is due like any other, and a deletion is only for the withdrawn
select is(pg_temp.svc($$select count(*) from public.list_profile_deletions_due('2026-12-20 10:00:00+00') where profile_id = '00000000-0000-0000-0000-0000000000c8'$$), '1', 'STORY-101 AC12 P_Y, withdrawn on 5 Dec, is due on 20 Dec');
select is(pg_temp.svc($$select public.purge_profile('00000000-0000-0000-0000-0000000000c8', '2026-12-20 10:00:00+00')$$), 'true', 'STORY-101 AC12 and is purged: its document goes with it');
select is(pg_temp.n($$select count(*)::int from public.documents where id = '00000000-0000-0000-0000-0000000000d7'$$), 0, 'STORY-101 AC12 D_Y_C is gone');
select is(pg_temp.n($$select count(*)::int from public.documents d where not exists (select 1 from public.profiles p where p.id = d.profile_id)$$), 0, 'STORY-101 AC12 no document is left on a profile that no longer exists');

select * from finish();
rollback;
