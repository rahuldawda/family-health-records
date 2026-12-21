-- STORY-088 AC4, AC7, AC8, AC9 (the request row after the purge), edge cases "no reports" and "storage"-independent atomicity (slice 4, PR S4-10): what the job deletes for one account and what it leaves.
-- Contract: docs/testing/s4/S4-10.md. public.list_objects_for_account(p_account uuid) returns table (storage_provider text, object_key uuid) lists every file the account's own profile holds, Trash included;
-- public.purge_account(p_account, p_now) returns boolean deletes, in one transaction, the own profile's values, documents (pages with them), the profile, the auth user with its audit rows (L12), the account and
-- the membership, and closes the request (completed_at = p_now, account_id = null). The Edge Function deletes the files before it calls this (STORY-088.deletion-sequence.int.test.ts).
-- Fixture: STORY-058 plus the documents fixture. The caregiver C (a2) is deleted: she uploaded D_M_C d2, D_X_C d3, D_V_C d5 and the documents of P_Y, P_K, P_K2 for other people, and owns P_C (c2).
begin;
select plan(54);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.svc(q text) returns text language plpgsql as $f$
declare r text; s text; m text;
begin set local role service_role; execute q into r; reset role; return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate, m = message_text; reset role; return 'err:' || s || ':' || m; end $f$;
create function pg_temp.n(q text) returns int language plpgsql as $f$ declare r int; begin execute q into r; return r; end $f$;
-- a document of P_C: d.f1 ready with a page and a confirmed value; d.f2 in the Trash with a page and a pending value
insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status, deleted_at) values
  (pg_temp.id('f1'), pg_temp.id('c2'), pg_temp.id('a2'), repeat('b', 64), repeat('1', 64), 'application/pdf', 1010, 'ready', null),
  (pg_temp.id('f2'), pg_temp.id('c2'), pg_temp.id('a2'), repeat('c', 64), repeat('2', 64), 'application/pdf', 1011, 'ready', now() - interval '3 days');
insert into public.document_pages (document_id, page_no) values (pg_temp.id('f1'), 1), (pg_temp.id('f2'), 1);
insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, verification_status, verified_by, verified_at) values
  ('00000000-0000-0000-0000-000000000ef1', pg_temp.id('f1'), pg_temp.id('c2'), 1, 'Synthetic own value', 'confirmed', pg_temp.id('a2'), now()),
  ('00000000-0000-0000-0000-000000000ef2', pg_temp.id('f2'), pg_temp.id('c2'), 1, 'Synthetic own pending value', 'pending', null, null);
-- a value on another person's document that C confirmed (STORY-083 AC7 has its own file)
update public.lab_values set verification_status = 'confirmed', verified_by = pg_temp.id('a2'), verified_at = now() where id = '00000000-0000-0000-0000-0000000000e3';
-- Auth: sign-in audit rows of C and of M (the audit table is Auth's; its rows name the user in the payload)
insert into auth.audit_log_entries (id, payload) values
  ('00000000-0000-0000-0000-00000000b0a1', '{"actor_id": "00000000-0000-0000-0000-0000000000a2", "action": "login"}'),
  ('00000000-0000-0000-0000-00000000b0a2', '{"action": "token_refreshed", "traits": {"user_id": "00000000-0000-0000-0000-0000000000a2"}}'),
  ('00000000-0000-0000-0000-00000000b0a3', '{"actor_id": "00000000-0000-0000-0000-0000000000a3", "action": "login"}');
-- the log: entries by C, by M, and one about C's own profile
delete from public.activity_log;
insert into public.activity_log (id, group_id, actor_account_id, action, profile_id, document_id, at) values
  ('00000000-0000-0000-0000-00000000a901', pg_temp.id('b1'), pg_temp.id('a2'), 'upload', pg_temp.id('c7'), pg_temp.id('d3'), '2026-12-02 10:00:00+00'),
  ('00000000-0000-0000-0000-00000000a902', pg_temp.id('b1'), pg_temp.id('a2'), 'view', pg_temp.id('c3'), pg_temp.id('d2'), '2026-12-03 10:00:00+00'),
  ('00000000-0000-0000-0000-00000000a903', pg_temp.id('b1'), pg_temp.id('a3'), 'view', pg_temp.id('c7'), pg_temp.id('d3'), '2026-12-04 10:00:00+00'),
  ('00000000-0000-0000-0000-00000000a904', pg_temp.id('b1'), pg_temp.id('a2'), 'upload', pg_temp.id('c2'), pg_temp.id('f1'), '2026-12-05 10:00:00+00'),
  ('00000000-0000-0000-0000-00000000a905', pg_temp.id('b1'), pg_temp.id('a1'), 'role_change', null, null, '2026-12-06 10:00:00+00');
-- the request: made 8 days before the clock the job runs on
insert into public.deletion_requests (account_id, requested_at, due_by, channel) values (pg_temp.id('a2'), now() - interval '8 days', now() + interval '22 days', 'app');
update public.consent_records set withdrawn_at = now() - interval '8 days' where account_id = pg_temp.id('a2') and kind in ('privacy_notice', 'family_visibility');

-- what must be left alone, as fingerprints taken before
select set_config('s410.docs', (select md5(string_agg((to_jsonb(d) - 'uploaded_by')::text, '|' order by d.id)) from public.documents d where d.uploaded_by = pg_temp.id('a2') and d.profile_id <> pg_temp.id('c2')), true);
select set_config('s410.docs_n', (select count(*) from public.documents d where d.uploaded_by = pg_temp.id('a2') and d.profile_id <> pg_temp.id('c2'))::text, true);
select set_config('s410.pages', (select md5(string_agg(to_jsonb(p)::text, '|' order by p.document_id, p.page_no)) from public.document_pages p join public.documents d on d.id = p.document_id where d.profile_id <> pg_temp.id('c2')), true);
select set_config('s410.vals', (select md5(string_agg((to_jsonb(v) - 'verified_by')::text, '|' order by v.id)) from public.lab_values v where v.profile_id <> pg_temp.id('c2')), true);
select set_config('s410.log', (select md5(string_agg((to_jsonb(a) - 'actor_account_id')::text, '|' order by a.id)) from public.activity_log a), true);
select set_config('s410.others', (select md5(string_agg(to_jsonb(x)::text, '|' order by x.id)) from (select id, group_id, full_name, account_id from public.profiles where id <> pg_temp.id('c2') union all select id, group_id, 'm', account_id from public.memberships where account_id <> pg_temp.id('a2')) x), true);
select set_config('s410.objects', (select string_agg(object_key::text, ',' order by object_key::text) from public.documents where profile_id = pg_temp.id('c2')), true);

-- ---------- the objects the Edge Function must delete first: every file of the own profile, the Trash included, and no other
select is(pg_temp.svc($$select count(*) from public.list_objects_for_account('00000000-0000-0000-0000-0000000000a2')$$), '2', 'STORY-088 AC4 two files are listed: the ready document and the one in the Trash');
select is(pg_temp.svc($$select string_agg(object_key::text, ',' order by object_key::text) from public.list_objects_for_account('00000000-0000-0000-0000-0000000000a2')$$), current_setting('s410.objects'), 'STORY-088 AC4 they are the object keys of the documents of P_C, with their providers');
select is(pg_temp.svc($$select count(*) from public.list_objects_for_account('00000000-0000-0000-0000-0000000000a2') l join public.documents d on d.object_key = l.object_key where d.profile_id <> '00000000-0000-0000-0000-0000000000c2'$$), '0', 'STORY-088 AC7 the files C uploaded for other people are not listed: they stay');
select is(pg_temp.svc($$select count(*) from public.list_objects_for_account('00000000-0000-0000-0000-0000000000ff')$$), '0', 'STORY-088 an account that does not exist has no files');
select is(pg_temp.svc($$select storage_provider from public.list_objects_for_account('00000000-0000-0000-0000-0000000000a2') l order by object_key limit 1$$) in ('r2', 'b2'), true, 'STORY-088 each file comes with the provider it is kept at');
select is((select bool_or(has_function_privilege(r, to_regprocedure('public.list_objects_for_account(uuid)'), 'execute')) from unnest(array['anon', 'authenticated', 'public']) r), false, 'STORY-088 the file list is not for clients');

-- ---------- atomic: a failure half way leaves the account exactly as it was
create function pg_temp.block_auth_delete() returns trigger language plpgsql as $f$ begin raise exception 'blocked on purpose'; end $f$;
create trigger s410_block before delete on auth.users for each row execute function pg_temp.block_auth_delete();
select is(pg_temp.svc($$select public.purge_account('00000000-0000-0000-0000-0000000000a2', now())$$) like 'err:%', true, 'STORY-088 AC4 if a step fails the whole purge fails');
select is(pg_temp.n($$select count(*)::int from public.documents where profile_id = '00000000-0000-0000-0000-0000000000c2'$$), 2, 'STORY-088 AC4 and the own documents are still there (nothing is half deleted)');
select is(pg_temp.n($$select count(*)::int from public.deletion_requests where account_id = '00000000-0000-0000-0000-0000000000a2' and completed_at is null$$), 1, 'STORY-088 AC4 and the request is not marked complete');
select is(pg_temp.n($$select count(*)::int from auth.audit_log_entries where payload->>'actor_id' = '00000000-0000-0000-0000-0000000000a2' or payload->'traits'->>'user_id' = '00000000-0000-0000-0000-0000000000a2'$$), 2, 'STORY-088 AC4 and the audit rows are still there');
drop trigger s410_block on auth.users;

-- ---------- the purge
select is(pg_temp.svc($$select public.purge_account('00000000-0000-0000-0000-0000000000a2', now())$$), 'true', 'STORY-088 AC4 the purge of C answers true');
select is(pg_temp.n($$select count(*)::int from auth.users where id = '00000000-0000-0000-0000-0000000000a2'$$), 0, 'STORY-088 AC4 the auth user is deleted');
select is(pg_temp.n($$select count(*)::int from auth.audit_log_entries where payload->>'actor_id' = '00000000-0000-0000-0000-0000000000a2' or payload->'traits'->>'user_id' = '00000000-0000-0000-0000-0000000000a2'$$), 0, 'STORY-088 AC4 and her Auth audit rows (L12), both the actor form and the traits form');
select is(pg_temp.n($$select count(*)::int from auth.audit_log_entries where id = '00000000-0000-0000-0000-00000000b0a3'$$), 1, 'STORY-088 AC4 another person''s audit rows are left alone');
select is(pg_temp.n($$select count(*)::int from public.accounts where id = '00000000-0000-0000-0000-0000000000a2'$$), 0, 'STORY-088 AC4 the accounts row is deleted');
select is(pg_temp.n($$select count(*)::int from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a2'$$), 0, 'STORY-088 AC4 and the membership');
select is(pg_temp.n($$select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000c2'$$), 0, 'STORY-088 AC4 and her own profile');
select is(pg_temp.n($$select count(*)::int from public.profiles where account_id is null and id = '00000000-0000-0000-0000-0000000000c2'$$), 0, 'STORY-088 AC4 (I11) it is not left behind with account_id null');
select is(pg_temp.n($$select count(*)::int from public.documents where profile_id = '00000000-0000-0000-0000-0000000000c2'$$), 0, 'STORY-088 AC4 every document on it is deleted, the one in the Trash too');
select is(pg_temp.n($$select count(*)::int from public.document_pages where document_id in ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2')$$), 0, 'STORY-088 AC4 with their pages');
select is(pg_temp.n($$select count(*)::int from public.lab_values where profile_id = '00000000-0000-0000-0000-0000000000c2'$$), 0, 'STORY-088 AC4 and every value on it, confirmed or not (it is her own health data)');
select is(pg_temp.n($$select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2'$$), 0, 'STORY-088 AC9 her consent records go with her (what stays is only what AC9 lists; OPEN with counsel: DATA_INVENTORY 6.3)');
select is(pg_temp.n($$select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' or (account_id is null and subject_profile_id is null)$$), 0, 'STORY-088 AC9 and none of her own is left over with a blank account');
select is(pg_temp.n($$select count(*)::int from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000c7' and kind = 'managed_adult' and withdrawn_at is null$$), 1, 'STORY-088 AC7 the consent she recorded for the managed adult P_X is kept, still live (OPEN with counsel: DATA_INVENTORY 6.3): without it the person''s profile and every document on it would drop out of the family when she is deleted');
select is(pg_temp.n($$select count(*)::int from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000c7' and account_id is null$$), 1, 'STORY-088 AC7 and it no longer names her (account_id null)');
select is(pg_temp.svc($$select public.purge_account('00000000-0000-0000-0000-0000000000a2', now())$$), 'false', 'STORY-088 AC4 a second run does nothing');

-- ---------- AC9: what the request row keeps
select is((select count(*)::int from public.deletion_requests), 1, 'STORY-088 AC9 one request row, kept');
select is((select completed_at from public.deletion_requests), now(), 'STORY-088 AC9 it says when it was completed');
select is((select requested_at from public.deletion_requests), now() - interval '8 days', 'STORY-088 AC9 and when it was requested');
select is((select account_id from public.deletion_requests), null, 'STORY-088 AC9 it no longer names the account');
select is((select count(*)::int from public.deletion_requests r where r.cancelled_at is not null), 0, 'STORY-088 AC9 it was not cancelled');
select is((select count(*)::int from information_schema.columns where table_schema = 'public' and table_name = 'deletion_requests' and column_name not in ('id', 'account_id', 'requested_at', 'due_by', 'completed_at', 'cancelled_at', 'channel')), 0, 'STORY-088 AC9 the table has no column that could hold a name, an email or a hash of one');
select is((to_jsonb((select r from public.deletion_requests r)) - 'id')::text !~* 'a2|caregiver|carol|@', true, 'STORY-088 AC9 and nothing in the row names the person');

-- ---------- AC7: what C uploaded for other people stays, with a blank uploader
select is((select count(*) from public.documents d where d.uploaded_by is null and d.profile_id <> pg_temp.id('c2'))::text, current_setting('s410.docs_n'), 'STORY-088 AC7 every document C uploaded for another profile is still there, with uploaded_by null ("former member")');
select is((select md5(string_agg((to_jsonb(d) - 'uploaded_by')::text, '|' order by d.id)) from public.documents d where d.uploaded_by is null and d.profile_id <> pg_temp.id('c2')), current_setting('s410.docs'), 'STORY-088 AC7 and nothing else of them changed');
select is((select md5(string_agg(to_jsonb(p)::text, '|' order by p.document_id, p.page_no)) from public.document_pages p join public.documents d on d.id = p.document_id where d.profile_id <> pg_temp.id('c2')), current_setting('s410.pages'), 'STORY-088 AC7 their pages are untouched');
select is((select md5(string_agg((to_jsonb(v) - 'verified_by')::text, '|' order by v.id)) from public.lab_values v where v.profile_id <> pg_temp.id('c2')), current_setting('s410.vals'), 'STORY-088 AC7 the values on other people''s profiles are untouched, all but who verified them');
select is((select verified_by from public.lab_values where id = '00000000-0000-0000-0000-0000000000e3'), null, 'STORY-088 AC7 a value C confirmed keeps its status and loses only the name of who confirmed it (verified_by null)');
select is((select verification_status from public.lab_values where id = '00000000-0000-0000-0000-0000000000e3'), 'confirmed', 'STORY-088 AC7 it is still confirmed');

-- ---------- AC8: the log keeps everything but the actor
select is((select count(*)::int from public.activity_log where id in ('00000000-0000-0000-0000-00000000a901', '00000000-0000-0000-0000-00000000a902', '00000000-0000-0000-0000-00000000a904') and actor_account_id is null), 3, 'STORY-088 AC8 C''s three entries are still there, with actor_account_id null ("former member")');
select is((select md5(string_agg((to_jsonb(a) - 'actor_account_id')::text, '|' order by a.id)) from public.activity_log a), current_setting('s410.log'), 'STORY-088 AC8 and every other column of every entry is as it was (document, profile, group, time, action)');
select is((select actor_account_id from public.activity_log where id = '00000000-0000-0000-0000-00000000a903'), pg_temp.id('a3'), 'STORY-088 AC8 M''s entry still names M');
select is((select count(*)::int from public.activity_log), 5, 'STORY-088 AC8 no entry was deleted');

-- ---------- nobody else was touched
select is((select md5(string_agg(to_jsonb(x)::text, '|' order by x.id)) from (select id, group_id, full_name, account_id from public.profiles where id <> pg_temp.id('c2') union all select id, group_id, 'm', account_id from public.memberships) x), current_setting('s410.others'), 'STORY-088 the other profiles (the managed ones too) and the other memberships are as they were');
select is(pg_temp.n($$select count(*)::int from public.accounts where id <> '00000000-0000-0000-0000-0000000000a2'$$), 5, 'STORY-088 the five other accounts are all there');
select is(pg_temp.n($$select count(*)::int from public.groups$$), 2, 'STORY-088 both families are still there');
select is(pg_temp.n($$select count(*)::int from public.documents where profile_id = '00000000-0000-0000-0000-0000000000c5'$$), 1, 'STORY-088 the other family''s document is still there');

select pg_temp.act(pg_temp.id('a1'));
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000c7'), 1, 'STORY-088 AC7 the owner still sees P_X after C is deleted');
select is((select count(*)::int from public.documents where profile_id = '00000000-0000-0000-0000-0000000000c7'), 2, 'STORY-088 AC7 and both documents on it');
reset role;

-- ---------- a person with no reports: account and person are deleted
insert into public.deletion_requests (account_id, requested_at, due_by, channel) values (pg_temp.id('a6'), now() - interval '9 days', now() + interval '21 days', 'web');
select is(pg_temp.svc($$select count(*) from public.list_objects_for_account('00000000-0000-0000-0000-0000000000a6')$$), '0', 'STORY-088 edge: the other family''s member has no files to delete');
select is(pg_temp.svc($$select public.purge_account('00000000-0000-0000-0000-0000000000a6', now())$$), 'true', 'STORY-088 edge: a user with no reports: the purge answers true');
select is(pg_temp.n($$select count(*)::int from public.accounts where id = '00000000-0000-0000-0000-0000000000a6'$$) + pg_temp.n($$select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000c6'$$) + pg_temp.n($$select count(*)::int from auth.users where id = '00000000-0000-0000-0000-0000000000a6'$$), 0, 'STORY-088 edge: account, person and auth user are gone');
select is((select count(*)::int from public.documents d where not exists (select 1 from public.profiles p where p.id = d.profile_id)), 0, 'STORY-088 no document is left on a profile that no longer exists');
select is((select count(*)::int from public.deletion_requests where completed_at is not null and account_id is null), 2, 'STORY-088 AC9 both requests are closed and name nobody');

select * from finish();
rollback;
