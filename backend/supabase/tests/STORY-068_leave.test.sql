-- STORY-068 AC1-AC6, AC7 (database level), AC8, AC9 and the matrix cells 11-16 (slice 4, PR S4-5): leaving the family with the owner's approval.
-- Contract: docs/testing/SLICE4_ACCEPTANCE.md section S4-5.
--   table public.leave_requests(id, account_id, group_id, status 'pending' | 'approved' | 'declined', decided_by, decided_at, ...); RLS forced; clients only SELECT:
--     the requester sees their own rows, the owner of the group sees the group's rows, nobody else sees any.
--   public.request_leave(p_actor uuid, p_now timestamptz default now()) returns uuid     -- service_role only; a second call while one is pending returns the same id
--     errors (P0001): not_found (the actor is in no family), owner_must_transfer (the owner; AC8, the app says "Make someone else the owner first")
--   public.decide_leave(p_actor uuid, p_request_id uuid, p_approve boolean, p_now timestamptz default now()) returns jsonb {status: 'approved' | 'declined'}   -- service_role only
--     errors: not_found (unknown request, or a request of another family: cell 15), forbidden (the actor is not the owner of that family: cells 12-14, also for the requester),
--     not_pending (already decided)
--   Approval, in one transaction (AC3-AC6, AC9): the leaver's own profile (and so every document, page and value on it, whoever uploaded them) leaves the family; the leaver gets a new
--     group (groups.created_by = the leaver) in which they are the owner with that profile as own_profile_id; the old membership ends; storage object keys are not touched;
--     documents the leaver uploaded for OTHER profiles stay where they are, uploaded_by unchanged; managed profiles the leaver created stay in the old family;
--     one `leave` entry in the OLD group: actor = the leaver, ids only (no target, invite, document, role, and nothing else set but the profile id may be null).
--   Declined: nothing moves; the request is 'declined' with decided_by and decided_at. A failing log write fails the whole approval.
-- Fixture: STORY-058 and the documents fixture. Pending requests are made here from M (G1), M2 (G2), C and V (G1).
begin;
select plan(74);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql

create function pg_temp.msg(q text) returns text language plpgsql as $$ declare m text; begin execute q; return 'no error'; exception when others then get stacked diagnostics m = message_text; return m; end $$;
create function pg_temp.req(p_actor uuid) returns text language plpgsql as $$
declare m text; r uuid; begin set local role service_role; r := public.request_leave(p_actor); reset role; return r::text; exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.decide(p_actor uuid, p_req uuid, p_approve boolean, p_now timestamptz default '2026-12-21 10:00:00+00') returns text language plpgsql as $$
declare m text; r jsonb; begin set local role service_role; r := public.decide_leave(p_actor, p_req, p_approve, p_now); reset role; return r->>'status'; exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.n(p_account uuid, q text) returns int language plpgsql as $$
declare r int; begin perform pg_temp.act(p_account); execute q into r; reset role; return r; end $$;
create function pg_temp.status_of(p_req uuid) returns text language sql as $$ select status from public.leave_requests where id = p_req $$;

-- documents M uploaded for OTHER profiles in G1 (AC4): P_X (seeded as the table owner, so the uploader is kept as given), with a page
insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes) values
  ('00000000-0000-0000-0000-0000000000da', '00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000a3', repeat('d', 64), repeat('e', 64), 'application/pdf', 2000);
insert into public.document_pages (document_id, page_no) values ('00000000-0000-0000-0000-0000000000da', 1);
delete from public.activity_log;
create temp table _keys as select id, object_key from public.documents;

select has_table('public', 'leave_requests', 'STORY-068 public.leave_requests exists');
select is((select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.leave_requests'::regclass), true, 'STORY-068 RLS is enabled and forced on leave_requests');
select is(has_table_privilege('authenticated', 'public.leave_requests', 'INSERT') or has_table_privilege('authenticated', 'public.leave_requests', 'UPDATE') or has_table_privilege('authenticated', 'public.leave_requests', 'DELETE') or has_table_privilege('anon', 'public.leave_requests', 'SELECT'), false, 'STORY-068 a client can only read leave_requests, and anon not even that');
select is(has_function_privilege('authenticated', 'public.decide_leave(uuid,uuid,boolean,timestamptz)', 'EXECUTE') or has_function_privilege('authenticated', 'public.request_leave(uuid,timestamptz)', 'EXECUTE') or has_function_privilege('anon', 'public.decide_leave(uuid,uuid,boolean,timestamptz)', 'EXECUTE'), false, 'STORY-068 no client can call the two functions directly (the Edge Functions pass the verified account)');
select is(has_function_privilege('service_role', 'public.decide_leave(uuid,uuid,boolean,timestamptz)', 'EXECUTE') and has_function_privilege('service_role', 'public.request_leave(uuid,timestamptz)', 'EXECUTE'), true, 'STORY-068 service_role can');

-- ---------- AC1 a caregiver, member or viewer requests to leave: one pending row, the owner sees it
create temp table _rq as select
  pg_temp.req('00000000-0000-0000-0000-0000000000a3')::uuid as m, pg_temp.req('00000000-0000-0000-0000-0000000000a6')::uuid as m2,
  pg_temp.req('00000000-0000-0000-0000-0000000000a2')::uuid as c, pg_temp.req('00000000-0000-0000-0000-0000000000a4')::uuid as v;
select is((select count(*)::int from public.leave_requests where status = 'pending'), 4, 'STORY-068 AC1 a member, a caregiver, a viewer and the other family''s member each have one pending request');
select is((select account_id::text || group_id::text from public.leave_requests where id = (select m from _rq)), '00000000-0000-0000-0000-0000000000a3' || '00000000-0000-0000-0000-0000000000b1', 'STORY-068 AC1 M''s request names M and G1');
select is(pg_temp.req('00000000-0000-0000-0000-0000000000a3'), (select m::text from _rq), 'STORY-068 AC1 asking again while one is pending returns the same request and adds none');
select is((select count(*)::int from public.leave_requests where account_id = '00000000-0000-0000-0000-0000000000a3'), 1, 'STORY-068 AC1 still one row for M');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a1', 'select count(*)::int from public.leave_requests'), 3, 'STORY-068 AC1 the owner sees the three requests of G1 and not the other family''s');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select count(*)::int from public.leave_requests'), 1, 'STORY-068 AC1 M sees only their own request');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a2', 'select count(*)::int from public.leave_requests where account_id <> ''00000000-0000-0000-0000-0000000000a2'''), 0, 'STORY-068 AC1 a caregiver does not see anyone else''s request');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a4', 'select count(*)::int from public.leave_requests where account_id <> ''00000000-0000-0000-0000-0000000000a4'''), 0, 'STORY-068 AC1 nor does a viewer');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a5', 'select count(*)::int from public.leave_requests where group_id = ''00000000-0000-0000-0000-0000000000b1'''), 0, 'STORY-068 AC1 the other family''s owner sees none of G1''s');
select is(pg_temp.req('00000000-0000-0000-0000-0000000000f9'), 'not_found', 'STORY-068 AC1 someone who is in no family gets not_found and no row');

-- ---------- AC8 the owner cannot leave
select is(pg_temp.req('00000000-0000-0000-0000-0000000000a1'), 'owner_must_transfer', 'STORY-068 AC8 the owner is refused until ownership is transferred');
select is((select count(*)::int from public.leave_requests where account_id = '00000000-0000-0000-0000-0000000000a1'), 0, 'STORY-068 AC8 and no row was written');
select is(pg_temp.req('00000000-0000-0000-0000-0000000000a5'), 'owner_must_transfer', 'STORY-068 AC8 so is the other family''s owner');

-- ---------- cells 12-15: who may decide; each refusal changes nothing
create temp table _before as select (select string_agg(id::text || status, ',' order by id) from public.leave_requests) as reqs, (select string_agg(account_id::text || group_id::text || role, ',' order by account_id) from public.memberships) as mem,
  (select string_agg(id::text || group_id::text, ',' order by id) from public.profiles) as prof, (select count(*)::int from public.activity_log) as log;
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a2', (select m from _rq), true), 'forbidden', 'STORY-068 cell 12 Caregiver approves M''s request: forbidden');
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a2', (select m from _rq), false), 'forbidden', 'STORY-068 cell 12 and cannot decline it either');
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a3', (select m from _rq), true), 'forbidden', 'STORY-068 cell 13 Member approves their own request: forbidden (no self-approval)');
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a3', (select m from _rq), false), 'forbidden', 'STORY-068 cell 13 nor declines it');
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a4', (select m from _rq), true), 'forbidden', 'STORY-068 cell 14 Viewer approves M''s request: forbidden');
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a4', (select v from _rq), true), 'forbidden', 'STORY-068 cell 14 and their own');
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a1', (select m2 from _rq), true), 'not_found', 'STORY-068 cell 15 Owner approves M2''s request (another family): not_found');
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a2', (select m2 from _rq), true), 'not_found', 'STORY-068 cell 15 Caregiver: not_found, not forbidden');
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a3', (select m2 from _rq), true), 'not_found', 'STORY-068 cell 15 Member: not_found');
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a4', (select m2 from _rq), true), 'not_found', 'STORY-068 cell 15 Viewer: not_found');
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a5', (select m from _rq), true), 'not_found', 'STORY-068 cell 15 O2 approves M''s request: not_found');
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f8', true), 'not_found', 'STORY-068 cell 15 an unknown request id is the same answer');
select is((select (reqs || mem || prof || log::text) from _before), (select (select string_agg(id::text || status, ',' order by id) from public.leave_requests) || (select string_agg(account_id::text || group_id::text || role, ',' order by account_id) from public.memberships) || (select string_agg(id::text || group_id::text, ',' order by id) from public.profiles) || (select count(*)::text from public.activity_log)), 'STORY-068 cells 12-15 not one request, membership, profile or log entry changed');

-- ---------- AC9 same transaction: a failing log write fails the whole approval
create function pg_temp.boom() returns trigger language plpgsql as $$ begin raise exception 'log write failed' using errcode = 'P0001'; end $$;
create trigger zz_boom before insert on public.activity_log for each row execute function pg_temp.boom();
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a5', (select m2 from _rq), true), 'log write failed', 'STORY-068 AC9 when the log insert fails the approval fails');
drop trigger zz_boom on public.activity_log;
select is(pg_temp.status_of((select m2 from _rq)) || (select group_id::text from public.profiles where id = '00000000-0000-0000-0000-0000000000c6'), 'pending' || '00000000-0000-0000-0000-0000000000b2', 'STORY-068 AC9 and the request is still pending and M2''s profile is still in G2 (Error edge: a failure leaves everything in place)');

-- ---------- cell 11, AC3-AC6, AC9: the owner approves M's request
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a1', (select m from _rq), true), 'approved', 'STORY-068 cell 11 the owner approves M''s request');
select is((select status || ':' || decided_by::text || ':' || (decided_at = '2026-12-21 10:00:00+00')::text from public.leave_requests where id = (select m from _rq)), 'approved:00000000-0000-0000-0000-0000000000a1:true', 'STORY-068 cell 11 the request is approved, by the owner, at that time');
select isnt((select group_id from public.profiles where id = '00000000-0000-0000-0000-0000000000c3'), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-068 AC3 P_M is no longer in G1');
create temp table _ng as select group_id as g from public.profiles where id = '00000000-0000-0000-0000-0000000000c3';
select is((select count(*)::int from public.documents where id in ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d2') and profile_id = '00000000-0000-0000-0000-0000000000c3'), 2, 'STORY-068 AC3 D_M_M and D_M_C (one uploaded by M, one by C) are still on P_M, so they went with it');
select is((select count(*)::int from public.document_pages where document_id in ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d2')) || '/' || (select count(*)::int from public.lab_values where profile_id = '00000000-0000-0000-0000-0000000000c3'), '2/2', 'STORY-068 AC3 with their pages and their lab values');
select is((select count(*)::int from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a3' and group_id = '00000000-0000-0000-0000-0000000000b1'), 0, 'STORY-068 AC3 M''s membership in G1 ended');
-- AC4 documents M uploaded for other profiles
select is((select profile_id::text || uploaded_by::text from public.documents where id = '00000000-0000-0000-0000-0000000000da'), '00000000-0000-0000-0000-0000000000c7' || '00000000-0000-0000-0000-0000000000a3', 'STORY-068 AC4 the document M uploaded for P_X stays on P_X with uploaded_by = M');
select is((select group_id from public.profiles where id = '00000000-0000-0000-0000-0000000000c7'), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-068 AC4 and P_X is still in G1');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a1', 'select count(*)::int from public.documents where id = ''00000000-0000-0000-0000-0000000000da'''), 1, 'STORY-068 AC4 the owner still reads it');
-- AC5 access follows the move
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a2', 'select count(*)::int from public.profiles where id = ''00000000-0000-0000-0000-0000000000c3'''), 0, 'STORY-068 AC5 the caregiver can no longer select P_M');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a1', 'select count(*)::int from public.documents where profile_id = ''00000000-0000-0000-0000-0000000000c3'''), 0, 'STORY-068 AC5 nor the owner its documents');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a4', 'select count(*)::int from public.document_pages where document_id in (''00000000-0000-0000-0000-0000000000d1'', ''00000000-0000-0000-0000-0000000000d2'')') + pg_temp.n('00000000-0000-0000-0000-0000000000a4', 'select count(*)::int from public.lab_values where profile_id = ''00000000-0000-0000-0000-0000000000c3'''), 0, 'STORY-068 AC5 nor a viewer the pages and values');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select count(*)::int from public.profiles where group_id = ''00000000-0000-0000-0000-0000000000b1'''), 0, 'STORY-068 AC5 M can no longer select any G1 profile');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select count(*)::int from public.documents where profile_id <> ''00000000-0000-0000-0000-0000000000c3'''), 0, 'STORY-068 AC5 or any G1 document');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select count(*)::int from public.activity_log') + pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select count(*)::int from public.memberships where group_id = ''00000000-0000-0000-0000-0000000000b1'''), 0, 'STORY-068 AC5 nor G1''s log or memberships');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select count(*)::int from public.documents where profile_id = ''00000000-0000-0000-0000-0000000000c3'''), 2, 'STORY-068 AC5 (control) M still reads their own two documents');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select count(*)::int from public.profiles where id = ''00000000-0000-0000-0000-0000000000c3'''), 1, 'STORY-068 AC5 (control) and their own profile');
-- AC6 a new group, M its owner; the storage objects are untouched
select is((select role::text || ':' || (own_profile_id = '00000000-0000-0000-0000-0000000000c3')::text || ':' || (group_id = (select g from _ng))::text from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a3'), 'owner:true:true', 'STORY-068 AC6 M is the owner of a new group, with P_M as the own profile');
select is((select created_by from public.groups where id = (select g from _ng)), '00000000-0000-0000-0000-0000000000a3'::uuid, 'STORY-068 AC6 the new group was created by M');
select is((select count(*)::int from public.memberships where group_id = (select g from _ng)), 1, 'STORY-068 AC6 and holds only M');
select is((select count(*)::int from public.documents d join _keys k on k.id = d.id where d.object_key = k.object_key), (select count(*)::int from _keys), 'STORY-068 AC6 every document keeps its object_key: no object is copied or renamed');
-- AC9 the entry
select is((select count(*)::int from public.activity_log where action = 'leave'), 1, 'STORY-068 AC9 one leave entry');
select is((select format('%s|%s|%s', actor_account_id, group_id, (target_account_id is null and invite_id is null and document_id is null and old_role is null and new_role is null)) from public.activity_log where action = 'leave'), '00000000-0000-0000-0000-0000000000a3|00000000-0000-0000-0000-0000000000b1|t', 'STORY-068 cell 16 it is in G1, names M as the actor, and holds no other id or role');
select is((select count(*)::int from public.activity_log l where l::text ~* 'mina|member|1985|owner'), 0, 'STORY-068 cell 16 and no name, date of birth or role word (STORY-070 AC12)');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a1', 'select count(*)::int from public.activity_log where action = ''leave'''), 1, 'STORY-068 AC9 the family''s log shows it to the owner');

-- ---------- a request that is already decided
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a1', (select m from _rq), true), 'not_pending', 'STORY-068 a decided request cannot be decided again');
select is((select count(*)::int from public.activity_log where action = 'leave'), 1, 'STORY-068 and writes no second entry');

-- ---------- AC7 the owner declines V's request: nothing moves
create temp table _bv as select (select group_id from public.profiles where id = '00000000-0000-0000-0000-0000000000c4') as pg, (select group_id from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a4') as mg, (select count(*)::int from public.activity_log) as log;
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a1', (select v from _rq), false), 'declined', 'STORY-068 cell 11 AC7 the owner declines V''s request');
select is((select status || ':' || decided_by::text from public.leave_requests where id = (select v from _rq)), 'declined:00000000-0000-0000-0000-0000000000a1', 'STORY-068 AC7 it is declined, by the owner');
select is((select pg from _bv) || '|' || (select mg from _bv), (select group_id::text from public.profiles where id = '00000000-0000-0000-0000-0000000000c4') || '|' || (select group_id::text from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a4'), 'STORY-068 AC7 V''s profile and membership are where they were');
select is((select count(*)::int from public.documents where id = '00000000-0000-0000-0000-0000000000d5' and profile_id = '00000000-0000-0000-0000-0000000000c4'), 1, 'STORY-068 AC7 and V''s document is still on P_V in G1');
select is((select count(*)::int from public.activity_log), (select log from _bv), 'STORY-068 AC7 a decline writes no leave entry');
select is(pg_temp.req('00000000-0000-0000-0000-0000000000a4') <> (select v::text from _rq), true, 'STORY-068 AC7 after a decline V may ask again, and gets a new request');

-- ---------- empty and managed profiles: C leaves, with no documents of their own, and the profiles C created stay
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a1', (select c from _rq), true), 'approved', 'STORY-068 the owner approves C''s request (a caregiver with no documents of their own)');
select is((select count(*)::int from public.documents d join public.profiles p on p.id = d.profile_id where p.id = '00000000-0000-0000-0000-0000000000c2'), 0, 'STORY-068 Empty edge: P_C has no documents, so only the profile moved');
select isnt((select group_id from public.profiles where id = '00000000-0000-0000-0000-0000000000c2'), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-068 Empty edge: P_C is out of G1');
select is((select string_agg(id::text || ':' || group_id::text, ',' order by id) from public.profiles where id in ('00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000c8', '00000000-0000-0000-0000-0000000000c9', '00000000-0000-0000-0000-0000000000ca')),
  '00000000-0000-0000-0000-0000000000c7:00000000-0000-0000-0000-0000000000b1,00000000-0000-0000-0000-0000000000c8:00000000-0000-0000-0000-0000000000b1,00000000-0000-0000-0000-0000000000c9:00000000-0000-0000-0000-0000000000b1,00000000-0000-0000-0000-0000000000ca:00000000-0000-0000-0000-0000000000b1', 'STORY-068 the managed profiles C created (P_X, P_Y, P_K, P_K2) stay in G1 (working assumption, B-Q6)');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a1', 'select count(*)::int from public.documents where profile_id = ''00000000-0000-0000-0000-0000000000c7'''), 3, 'STORY-068 and their documents are still readable by the owner');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a2', 'select count(*)::int from public.profiles where group_id = ''00000000-0000-0000-0000-0000000000b1'''), 0, 'STORY-068 C can no longer read any G1 profile, including the ones they created');

-- ---------- a profile taken over by handover is the person's own profile and moves like any other (S4-Q4): P_X gets a login (a7), then leaves
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a7', 'handed@example.test');
insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a7', 'Handed Over');
update public.profiles set account_id = '00000000-0000-0000-0000-0000000000a7' where id = '00000000-0000-0000-0000-0000000000c7';
insert into public.memberships (account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000b1', 'member', '00000000-0000-0000-0000-0000000000c7');
do $f$ begin if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'age_confirmed_at') then update public.accounts set age_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000a7'; end if; end $f$;
create temp table _h as select pg_temp.req('00000000-0000-0000-0000-0000000000a7')::uuid as r;
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a1', (select r from _h), true), 'approved', 'STORY-068 S4-Q4 the owner approves the leave of the person who took P_X over by handover');
select is((select count(*)::int from public.documents d join public.profiles p on p.id = d.profile_id where p.id = '00000000-0000-0000-0000-0000000000c7' and p.group_id <> '00000000-0000-0000-0000-0000000000b1'), 3, 'STORY-068 S4-Q4 P_X and all three of its documents (including the ones C, O and M uploaded) went with the person');

select * from finish();
rollback;
