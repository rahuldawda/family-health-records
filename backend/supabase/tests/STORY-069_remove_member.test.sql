-- STORY-069 AC1, AC3, AC4, AC5, AC6, the matrix cells 7-12 and STORY-058 cell 12 (slice 4, PR S4-6): the owner removes a member; access ends at once; the person's own
-- profile and its documents go with them, like an approved leave (STORY-068, S4-Q4). Contract: docs/testing/SLICE4B_ACCEPTANCE.md section S4-6.
--   public.remove_member(p_actor uuid, p_target uuid, p_now timestamptz default now()) returns void     -- service_role only; p_target is an ACCOUNT id
--     errors (P0001): not_found (the target is not a member of the actor's family, or the actor is in no family: also another family's member and an unknown id: cell 11),
--     forbidden (the actor is not the owner: cells 8-10), invalid_target (the owner removing themself, AC3)
--   Effect, one transaction (AC1, AC4, AC5): the target's membership in the family ends; their own profile, and so its documents, pages and values, leave the family; they get a new group
--     (groups.created_by = the target) where they are the owner with that profile as own_profile_id; object keys untouched; documents they uploaded for other profiles stay on those
--     profiles with uploaded_by unchanged; managed profiles they created stay; one `remove` entry in the OLD group, ids only: actor = the owner, target_account_id = the removed person,
--     no invite, document or role, nothing that looks like a name. A failing log write fails the removal.
-- Shared fixture and documents fixture. The same move as STORY-068's approval, tested again here because it is a second entry point to it.
begin;
select plan(55);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql

create function pg_temp.rm(p_actor uuid, p_target uuid, p_now timestamptz default '2026-12-21 10:00:00+00') returns text language plpgsql as $$
declare m text; begin set local role service_role; perform public.remove_member(p_actor, p_target, p_now); reset role; return 'ok'; exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.n(p_account uuid, q text) returns int language plpgsql as $$
declare r int; begin perform pg_temp.act(p_account); execute q into r; reset role; return r; end $$;
create function pg_temp.world() returns text language sql as $$
  select (select string_agg(account_id::text || group_id::text || role, ',' order by account_id) from public.memberships) || '|' || (select string_agg(id::text || group_id::text, ',' order by id) from public.profiles) || '|' || (select count(*)::text from public.activity_log) $$;

insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes) values
  ('00000000-0000-0000-0000-0000000000da', '00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000a3', repeat('d', 64), repeat('e', 64), 'application/pdf', 2000);
delete from public.activity_log;
create temp table _keys as select id, object_key from public.documents;
create temp table _w as select pg_temp.world() as w;

select has_function('public', 'remove_member', array['uuid', 'uuid', 'timestamp with time zone'], 'STORY-069 public.remove_member exists');
select is(has_function_privilege('authenticated', 'public.remove_member(uuid,uuid,timestamptz)', 'EXECUTE') or has_function_privilege('anon', 'public.remove_member(uuid,uuid,timestamptz)', 'EXECUTE'), false, 'STORY-069 no client can call it directly');
select is(has_function_privilege('service_role', 'public.remove_member(uuid,uuid,timestamptz)', 'EXECUTE'), true, 'STORY-069 service_role can');

-- ---------- cells 8-11 and AC3, AC6: every refusal changes nothing
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a3'), 'forbidden', 'STORY-069 cell 8 Caregiver removes M: forbidden');
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a4'), 'forbidden', 'STORY-069 cell 9 Member removes V: forbidden');
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a3'), 'forbidden', 'STORY-069 cell 10 Viewer removes M: forbidden');
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a3'), 'forbidden', 'STORY-069 AC6 a member cannot remove themself either (that is leaving, STORY-068)');
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1'), 'forbidden', 'STORY-069 AC6 a caregiver cannot remove the owner');
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a6'), 'not_found', 'STORY-069 cell 11 Owner removes M2 (another family): not_found');
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a6'), 'not_found', 'STORY-069 cell 11 Caregiver removes M2: not_found, not forbidden');
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a6'), 'not_found', 'STORY-069 cell 11 Member removes M2: not_found');
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a6'), 'not_found', 'STORY-069 cell 11 Viewer removes M2: not_found');
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000a3'), 'not_found', 'STORY-069 cell 11 O2 removes M: not_found');
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f9'), 'not_found', 'STORY-069 cell 11 an unknown account id is the same answer');
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000f9', '00000000-0000-0000-0000-0000000000a3'), 'not_found', 'STORY-069 cell 11 and an unknown actor');
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1'), 'invalid_target', 'STORY-069 AC3 the owner cannot remove themself: refused');
select is(pg_temp.world(), (select w from _w), 'STORY-069 cells 8-11 AC3 no membership, profile or log entry changed after any refusal');

-- ---------- AC4 same transaction: a failing log write fails the removal
create function pg_temp.boom() returns trigger language plpgsql as $$ begin raise exception 'log write failed' using errcode = 'P0001'; end $$;
create trigger zz_boom before insert on public.activity_log for each row execute function pg_temp.boom();
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3'), 'log write failed', 'STORY-069 AC4 when the log insert fails the removal fails');
drop trigger zz_boom on public.activity_log;
select is(pg_temp.world(), (select w from _w), 'STORY-069 AC4 and the membership and profile are exactly as they were (Error edge)');

-- ---------- cell 7, AC1, AC5: the owner removes M
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3'), 'ok', 'STORY-069 cell 7 the owner removes M');
select is((select count(*)::int from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a3' and group_id = '00000000-0000-0000-0000-0000000000b1'), 0, 'STORY-069 AC1 M''s G1 membership ended');
create temp table _ng as select group_id as g from public.profiles where id = '00000000-0000-0000-0000-0000000000c3';
select isnt((select g from _ng), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-069 AC5 P_M is out of G1 (handled like an approved leave)');
select is((select role::text || ':' || (own_profile_id = '00000000-0000-0000-0000-0000000000c3')::text || ':' || (group_id = (select g from _ng))::text from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a3'), 'owner:true:true', 'STORY-069 AC5 M is the owner of a new group with P_M as the own profile');
select is((select created_by from public.groups where id = (select g from _ng)), '00000000-0000-0000-0000-0000000000a3'::uuid, 'STORY-069 AC5 the new group was created by M');
select is((select count(*)::int from public.documents where id in ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d2') and profile_id = '00000000-0000-0000-0000-0000000000c3'), 2, 'STORY-069 AC5 D_M_M and D_M_C went with P_M, whoever uploaded them');
select is((select count(*)::int from public.documents d join _keys k on k.id = d.id where d.object_key = k.object_key), (select count(*)::int from _keys), 'STORY-069 AC5 every object key is unchanged');
select is((select profile_id::text || uploaded_by::text from public.documents where id = '00000000-0000-0000-0000-0000000000da'), '00000000-0000-0000-0000-0000000000c7' || '00000000-0000-0000-0000-0000000000a3', 'STORY-069 AC5 the document M uploaded for P_X stays on P_X, uploaded_by unchanged');
select is((select group_id from public.profiles where id = '00000000-0000-0000-0000-0000000000c7'), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-069 AC5 and P_X is still in G1');
-- AC4 the entry
select is((select count(*)::int from public.activity_log where action = 'remove'), 1, 'STORY-069 AC4 one remove entry');
select is((select format('%s|%s|%s|%s', actor_account_id, target_account_id, group_id, (invite_id is null and document_id is null and old_role is null and new_role is null)) from public.activity_log where action = 'remove'),
  '00000000-0000-0000-0000-0000000000a1|00000000-0000-0000-0000-0000000000a3|00000000-0000-0000-0000-0000000000b1|t', 'STORY-069 cell 12 it is in G1: the owner removed M, with no other id or role');
select is((select count(*)::int from public.activity_log l where l::text ~* 'mina|member@|1985|owner'), 0, 'STORY-069 cell 12 and no name, date of birth or role word (STORY-070 AC12)');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a2', 'select count(*)::int from public.activity_log where action = ''remove'''), 1, 'STORY-069 AC4 the family reads the entry');
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3'), 'not_found', 'STORY-069 removing the same person again is not_found (they are no longer in this family)');
select is((select count(*)::int from public.activity_log where action = 'remove'), 1, 'STORY-069 and writes no second entry');

-- ---------- STORY-058 cell 12 / AC1: M's next request for any G1 row returns 0 rows, in every table
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select count(*)::int from public.profiles where group_id = ''00000000-0000-0000-0000-0000000000b1'''), 0, 'STORY-058 cell 12 M selects G1 profiles: 0 rows');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select count(*)::int from public.documents where profile_id <> ''00000000-0000-0000-0000-0000000000c3'''), 0, 'STORY-058 cell 12 documents of other profiles: 0 rows (the fixture''s five, the one M uploaded for P_X included)');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select count(*)::int from public.document_pages where document_id not in (''00000000-0000-0000-0000-0000000000d1'', ''00000000-0000-0000-0000-0000000000d2'')'), 0, 'STORY-058 cell 12 pages of other documents: 0 rows');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select count(*)::int from public.lab_values where profile_id <> ''00000000-0000-0000-0000-0000000000c3'''), 0, 'STORY-058 cell 12 values of other profiles: 0 rows');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select count(*)::int from public.memberships where group_id = ''00000000-0000-0000-0000-0000000000b1'''), 0, 'STORY-058 cell 12 G1''s memberships: 0 rows');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select count(*)::int from public.activity_log'), 0, 'STORY-058 cell 12 and the activity log: 0 rows');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select count(*)::int from public.groups where id = ''00000000-0000-0000-0000-0000000000b1'''), 0, 'STORY-058 cell 12 and G1 itself');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select count(*)::int from public.documents where profile_id = ''00000000-0000-0000-0000-0000000000c3'''), 2, 'STORY-058 cell 12 (control) M still reads their own page''s two documents in the new group');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a1', 'select count(*)::int from public.documents where profile_id = ''00000000-0000-0000-0000-0000000000c3'''), 0, 'STORY-069 AC5 and the owner no longer reads them');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a4', 'select count(*)::int from public.profiles where id = ''00000000-0000-0000-0000-0000000000c3'''), 0, 'STORY-069 AC5 nor does a viewer read P_M');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a4', 'select count(*)::int from public.memberships where account_id = ''00000000-0000-0000-0000-0000000000a3'' and group_id = ''00000000-0000-0000-0000-0000000000b1'''), 0, 'STORY-069 AC1 and M is not in the members list any more');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select count(*)::int from public.profiles'), 1, 'STORY-058 cell 12 in all, M reads exactly one profile: their own');

-- ---------- a caregiver is removed: the managed profiles they created stay, and the caregiver ends in their own new family
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2'), 'ok', 'STORY-069 cell 7 the owner removes C, a caregiver');
select is((select string_agg(id::text || ':' || group_id::text, ',' order by id) from public.profiles where id in ('00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000c8', '00000000-0000-0000-0000-0000000000c9', '00000000-0000-0000-0000-0000000000ca')),
  '00000000-0000-0000-0000-0000000000c7:00000000-0000-0000-0000-0000000000b1,00000000-0000-0000-0000-0000000000c8:00000000-0000-0000-0000-0000000000b1,00000000-0000-0000-0000-0000000000c9:00000000-0000-0000-0000-0000000000b1,00000000-0000-0000-0000-0000000000ca:00000000-0000-0000-0000-0000000000b1', 'STORY-069 AC5 the managed profiles C created stay in G1');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a2', 'select count(*)::int from public.profiles where id in (''00000000-0000-0000-0000-0000000000c7'', ''00000000-0000-0000-0000-0000000000c9'')'), 0, 'STORY-058 cell 12 C, removed, can no longer read the profiles they created');
select is((select count(*)::int from public.documents d join public.profiles p on p.id = d.profile_id where p.id = '00000000-0000-0000-0000-0000000000c2' and p.group_id <> '00000000-0000-0000-0000-0000000000b1'), 0, 'STORY-069 Empty edge: P_C had no documents, and the profile alone moved out of G1');
select isnt((select group_id from public.profiles where id = '00000000-0000-0000-0000-0000000000c2'), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-069 Empty edge: P_C is out of G1');

-- ---------- a profile taken over by handover goes with the person (S4-Q4)
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a7', 'handed@example.test');
insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a7', 'Handed Over');
update public.profiles set account_id = '00000000-0000-0000-0000-0000000000a7' where id = '00000000-0000-0000-0000-0000000000c7';
insert into public.memberships (account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000b1', 'viewer', '00000000-0000-0000-0000-0000000000c7');
do $f$ begin if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'age_confirmed_at') then update public.accounts set age_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000a7'; end if; end $f$;
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a7'), 'ok', 'STORY-069 S4-Q4 the owner removes the person who took P_X over by handover');
select is((select count(*)::int from public.documents d join public.profiles p on p.id = d.profile_id where p.id = '00000000-0000-0000-0000-0000000000c7' and p.group_id <> '00000000-0000-0000-0000-0000000000b1'), 3, 'STORY-069 S4-Q4 P_X and its three documents went with the person');

-- ---------- the other family is untouched by all of it
select is((select count(*)::int from public.memberships where group_id = '00000000-0000-0000-0000-0000000000b2'), 2, 'STORY-069 G2 still has its two members');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a5', 'select count(*)::int from public.documents'), 1, 'STORY-069 and O2 still reads D_2 and nothing else');

select * from finish();
rollback;
