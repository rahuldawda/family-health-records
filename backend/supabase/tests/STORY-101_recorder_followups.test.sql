-- STORY-101, security re-check of PR #29: L27 (list_my_consents_elsewhere), D4 (the family cannot undo a withdrawal made from outside), L28 (a waiting child is declined
-- by the parent's withdrawal from outside). Not a protected test. C (a2, who recorded consent for P_X, P_Y, P_K, P_K2) now owns a new family b3; the leaving is simulated.
begin;
select plan(15);
\ir fixtures/rls_fixture.psql

create function pg_temp.wd(p_actor uuid, p_profile uuid) returns text language plpgsql as $$
declare r jsonb; m text;
begin set local role service_role; r := public.withdraw_managed_consent(p_actor, p_profile, '2026-12-20 10:00:00+00'); reset role; return case when r ? 'undo_until' then 'ok' else r::text end;
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.undo(p_actor uuid, p_profile uuid, p_method text default 'oral') returns text language plpgsql as $$
declare m text;
begin set local role service_role; perform public.undo_managed_consent_withdrawal(p_actor, p_profile, p_method, true, case when p_profile::text like '%c9' or p_profile::text like '%ca' then 'parental-2ce4c48d' else 'managed-985a8bdb' end, '2026-12-20 12:00:00+00'); reset role; return 'ok';
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.lst(p_actor uuid) returns text language plpgsql as $$
declare r text; begin set local role service_role; select coalesce(string_agg(right(profile_id::text, 2) || ':' || kind || ':' || coalesce(first_name, '-'), ',' order by profile_id), 'none') into r from public.list_my_consents_elsewhere(p_actor); reset role; return r; end $$;

-- a second waiting child Cleo (cc) with parental consent by C, and one with a document (cd)
insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship) values
  ('00000000-0000-0000-0000-0000000000cc', '00000000-0000-0000-0000-0000000000b1', null, 'Cleo Kid', '2019-01-01', '00000000-0000-0000-0000-0000000000a2', 'child'),
  ('00000000-0000-0000-0000-0000000000cd', '00000000-0000-0000-0000-0000000000b1', null, 'Dev Kid', '2019-02-02', '00000000-0000-0000-0000-0000000000a2', 'child');
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000cc', 'parental', 'parent', 'parental-2ce4c48d', 'button', '2026-12-01 10:00:00+00'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000cd', 'parental', 'parent', 'parental-2ce4c48d', 'button', '2026-12-01 10:00:00+00');
-- the documents table comes with S4-3: where it exists, Dev has a document
do $f$ begin
  if to_regclass('public.documents') is not null then
    execute $q$insert into public.documents (profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes) values
      ('00000000-0000-0000-0000-0000000000cd', '00000000-0000-0000-0000-0000000000a2', repeat('c', 64), repeat('d', 64), 'application/pdf', 5)$q$;
  end if;
end $f$;
insert into public.groups (id, name, created_by) values ('00000000-0000-0000-0000-0000000000b3', 'C new family', '00000000-0000-0000-0000-0000000000a2');
update public.profiles set group_id = '00000000-0000-0000-0000-0000000000b3' where id = '00000000-0000-0000-0000-0000000000c2';
update public.memberships set group_id = '00000000-0000-0000-0000-0000000000b3', role = 'owner' where account_id = '00000000-0000-0000-0000-0000000000a2';
delete from public.activity_log;

-- L27 the list: live records about profiles outside C's family; a first name for parental records only; P_Y's record is already withdrawn
select is(pg_temp.lst('00000000-0000-0000-0000-0000000000a2'), 'c7:managed_adult:-,c9:parental:Kiran,ca:parental:Kavi,cc:parental:Cleo,cd:parental:Dev', 'STORY-101 L27 C sees what they can withdraw: ids, kind, and the first name of the children only');
select is((select count(*)::int from information_schema.columns where table_schema = 'public' and table_name = 'consent_records' and column_name = 'group_id'), 0, 'STORY-101 L27 (the consent record has no family id to leak; the list returns only profile id, kind, date and first name)');
select is(pg_temp.lst('00000000-0000-0000-0000-0000000000a1'), 'none', 'STORY-101 L27 the owner, who recorded nothing about outside profiles, gets nothing');
select is(pg_temp.lst('00000000-0000-0000-0000-0000000000a6'), 'none', 'STORY-101 L27 nor does another family''s member');
select is(has_function_privilege('authenticated', 'public.list_my_consents_elsewhere(uuid)', 'EXECUTE') or has_function_privilege('anon', 'public.list_my_consents_elsewhere(uuid)', 'EXECUTE'), false, 'STORY-101 L27 service_role only');

-- D4: C withdraws P_X from outside; the owner cannot undo it; the owner can undo a withdrawal made inside the family
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7'), 'ok', 'STORY-101 D4 C withdraws P_X from outside the family');
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7'), 'forbidden', 'STORY-101 D4 the owner''s undo of that withdrawal is forbidden');
select is((select count(*)::int from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000c7' and withdrawn_at is null), 0, 'STORY-101 D4 and nothing was recorded');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ca'), 'ok', 'STORY-101 D4 (control) the owner withdraws P_K2 inside the family');
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ca', 'button'), 'ok', 'STORY-101 D4 (control) and may undo it');
select is(pg_temp.lst('00000000-0000-0000-0000-0000000000a2'), 'c9:parental:Kiran,cc:parental:Cleo,cd:parental:Dev', 'STORY-101 L27 after the withdrawals and the owner''s fresh record the list no longer offers P_X or P_K2');

-- L28: a waiting child, withdrawn from outside, is declined
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000cc'), 'ok', 'STORY-101 L28 C withdraws for Cleo, who was still waiting for the owner');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000cc') || '/' || (select count(*)::int from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000cc'), '0/0', 'STORY-101 L28 the child and the consent records are gone, as in decline_child_profile');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000cd'), 'ok', 'STORY-101 L28 for a waiting child with a document the record is withdrawn');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000cd') || '/' || (select count(*)::int from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000cd' and withdrawn_at is null), case when to_regclass('public.documents') is null then '0/0' else '1/0' end, 'STORY-101 L28 and the profile stays for the deletion job (documents restrict the delete)');

select * from finish();
rollback;
