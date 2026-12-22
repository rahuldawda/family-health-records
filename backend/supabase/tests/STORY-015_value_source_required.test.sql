-- STORY-015 AC1 and TL-4 (slice 5, PR S5-A10): a lab value always names its source, a document and a page, unless the source is gone (`source_deleted`, what the purge leaves).
-- The check is `lab_values_source_required check (source_deleted or (document_id is not null and page_no is not null))`. The refusal is SQLSTATE 23514 and names the constraint.
-- The purge, the nightly expiry of unfinished uploads and the account deletion delete values before documents or set both columns first, so they must still work with confirmed values present
-- (docs/security/S5-A10-plan.md case 12). The migration's own guard (it stops with P0001 `values_without_source` when a row would break the rule) cannot be tested from inside one transaction
-- with the migration already applied: the qa-lead runs it on a scratch database against a seeded old schema (see the S5-A10 report) and the PR pastes the output.
begin;
select plan(39);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/edit_confirm.psql

-- one statement as a role ('postgres' = the table owner with no sign-in): 'ok', or 'SQLSTATE|constraint|message'
create function pg_temp.ins(p_role text, q text) returns text language plpgsql as $f$
declare s text; c text; m text;
begin
  perform pg_temp.own();
  if p_role <> 'postgres' then execute format('set local role %I', p_role); end if;
  execute q; reset role; return 'ok';
exception when others then
  get stacked diagnostics s = returned_sqlstate, c = constraint_name, m = message_text; reset role; return s || '|' || coalesce(c, '') || '|' || m; end $f$;
create function pg_temp.svc(q text) returns text language plpgsql as $f$
declare r text; s text; m text;
begin perform pg_temp.own(); set local role service_role; execute q into r; reset role; return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate, m = message_text; reset role; return 'err:' || s || ':' || m; end $f$;
create function pg_temp.vals_without_source() returns int language sql as $f$
  select count(*)::int from public.lab_values where not (source_deleted or (document_id is not null and page_no is not null)) $f$;

-- the fixture rows are the ones the migration's own guard would count: none breaks the rule
select is(pg_temp.vals_without_source(), 0, 'STORY-015 AC1 setup: every value of the fixtures names a document and a page (the shared fixtures give page_no = 1)');
select is((select convalidated from pg_constraint where conrelid = 'public.lab_values'::regclass and conname = 'lab_values_source_required'), true, 'STORY-015 AC1 the check `lab_values_source_required` exists on lab_values and is validated (it covers the rows that were there)');
select is((select pg_get_constraintdef(oid) ~ 'source_deleted' and pg_get_constraintdef(oid) ~ 'document_id IS NOT NULL' and pg_get_constraintdef(oid) ~ 'page_no IS NOT NULL' from pg_constraint where conname = 'lab_values_source_required'), true, 'STORY-015 AC1 and it says: source_deleted, or a document and a page');

-- ---------- the refusals: 23514, naming the constraint, no health text in the message
select is(pg_temp.ins('postgres', $$insert into public.lab_values (profile_id, raw_text) values ('00000000-0000-0000-0000-0000000000c7', 'CANARY-RAW')$$) like '23514|lab_values_source_required|%', true, 'STORY-015 AC1 an insert without a document id and without a page number, source_deleted false, is rejected (23514, constraint lab_values_source_required)');
select is(pg_temp.ins('postgres', $$insert into public.lab_values (profile_id, document_id, raw_text) values ('00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000d3', 'CANARY-RAW')$$) like '23514|lab_values_source_required|%', true, 'STORY-015 AC1 an insert with a document id and no page number is rejected');
select is(pg_temp.ins('postgres', $$insert into public.lab_values (profile_id, page_no, raw_text) values ('00000000-0000-0000-0000-0000000000c7', 1, 'CANARY-RAW')$$) like '23514|lab_values_source_required|%', true, 'STORY-015 AC1 an insert with a page number and no document id is rejected');
select is(pg_temp.ins('service_role', $$insert into public.lab_values (profile_id, raw_text) values ('00000000-0000-0000-0000-0000000000c7', 'CANARY-RAW')$$) like '23514|lab_values_source_required|%', true, 'STORY-015 AC1 the service role is held to it too');
select is(pg_temp.ins('postgres', $$insert into public.lab_values (profile_id, raw_text) values ('00000000-0000-0000-0000-0000000000c7', 'CANARY-RAW')$$) !~ 'CANARY', true, 'STORY-015 AC1 the refusal message holds the constraint name only: no value, no raw text');
select is(pg_temp.ins('postgres', $$insert into public.lab_values (profile_id, document_id, page_no, raw_text) values ('00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000d3', 1, 'Synthetic value')$$), 'ok', 'STORY-015 AC1 an insert with a document and a page is accepted (the check is not too strict)');
select is(pg_temp.ins('service_role', $$insert into public.lab_values (profile_id, raw_text, source_deleted) values ('00000000-0000-0000-0000-0000000000c7', 'Synthetic value', true)$$), 'ok', 'STORY-015 AC1 an insert with source_deleted true and no document and no page is accepted: that is what the purge leaves');
select is(pg_temp.ins('service_role', $$insert into public.lab_values (profile_id, raw_text, source_deleted, page_no) values ('00000000-0000-0000-0000-0000000000c7', 'Synthetic value', true, 3)$$), 'ok', 'STORY-015 AC1 and source_deleted with a page and no document is accepted too');

-- ---------- a client insert: the rule holds on top of the insert policy
update public.documents set status = 'uploading' where id = pg_temp.id('d3');
select is(pg_temp.upd_msg('a1', $$insert into public.lab_values (profile_id, document_id, raw_text) values ('00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000d3', 'Synthetic value')$$) like '23514|%lab_values_source_required%', true, 'STORY-015 AC1 a client insert into an open upload without a page number is rejected by the check (the policy lets it through, the check does not)');
select is(pg_temp.upd_msg('a1', $$insert into public.lab_values (profile_id, document_id, page_no, raw_text) values ('00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000d3', 2, 'Synthetic value')$$), 'rows:1', 'STORY-015 AC1 a client insert with a document and a page is accepted');
select is(pg_temp.as_upd('a1', $$insert into public.lab_values (profile_id, raw_text) values ('00000000-0000-0000-0000-0000000000c7', 'Synthetic value')$$), '42501', 'STORY-015 AC1 a client insert with no document at all is refused by the row policy (42501), as before');
select is(pg_temp.as_upd('a1', $$insert into public.lab_values (profile_id, document_id, raw_text, source_deleted) values ('00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000d3', 'Synthetic value', true)$$), '42501', 'STORY-015 AC1 a client insert with source_deleted true is refused (clients cannot set it): the check cannot be bypassed from a client');
select is(pg_temp.as_upd('a1', $$insert into public.lab_values (profile_id, raw_text, source_deleted) values ('00000000-0000-0000-0000-0000000000c7', 'Synthetic value', true)$$), '42501', 'STORY-015 AC1 nor with source_deleted true and no document');
update public.documents set status = 'ready' where id = pg_temp.id('d3');
delete from public.lab_values where profile_id = pg_temp.id('c7') and raw_text = 'Synthetic value' and verification_status = 'pending' and id <> pg_temp.vid('d3') and id <> pg_temp.vid('d4');

-- ---------- an UPDATE cannot break it either: a value that names its source cannot lose it while the source is not deleted (owner SQL, so no guard hides the check)
select is(pg_temp.ins('postgres', $$update public.lab_values set page_no = null where id = '00000000-0000-0000-0000-0000000000e3'$$) like '23514|lab_values_source_required|%', true, 'STORY-015 AC1 an UPDATE that clears the page number of a live value is rejected');
select is(pg_temp.ins('postgres', $$update public.lab_values set document_id = null where id = '00000000-0000-0000-0000-0000000000e3'$$) like '23514|lab_values_source_required|%', true, 'STORY-015 AC1 an UPDATE that clears the document of a live value is rejected');
select is(pg_temp.ins('postgres', $$update public.lab_values set document_id = null, page_no = null, source_deleted = true where id = '00000000-0000-0000-0000-0000000000e3'$$), 'ok', 'STORY-015 AC1 the same UPDATE together with source_deleted true is accepted (the purge does exactly this)');
update public.lab_values set document_id = pg_temp.id('d3'), page_no = 1, source_deleted = false where id = pg_temp.vid('d3');

-- ---------- the purge: claim_for_purge, then purge_document, with a confirmed and a pending value present
select pg_temp.seed_val('d4', 'confirmed');
insert into public.lab_values (id, document_id, profile_id, page_no, raw_text) values ('00000000-0000-0000-0000-00000000e4b0', pg_temp.id('d4'), pg_temp.id('c7'), 1, 'Synthetic pending');
select pg_temp.owner_trash('d4', now() - interval '40 days', 'a1');
select is(pg_temp.svc($$select public.claim_for_purge('00000000-0000-0000-0000-0000000000d4')$$), 'true', 'STORY-015 TL-4 the purge job claims a document due for the purge that holds a confirmed and a pending value');
select is(pg_temp.svc($$select public.purge_document('00000000-0000-0000-0000-0000000000d4')$$), 'true', 'STORY-015 TL-4 and purges it: the new check does not break the purge');
select is((select row(document_id is null, page_no is null, source_deleted, verification_status, value_original)::text from public.lab_values where id = pg_temp.vid('d4')), '(t,t,t,confirmed,180)', 'STORY-015 TL-4 the confirmed value stays, with no document, no page, source_deleted true and its value');
select is((select count(*)::int from public.lab_values where id = '00000000-0000-0000-0000-00000000e4b0'), 0, 'STORY-015 TL-4 the pending value went with the document');
select is((select count(*)::int from public.documents where id = pg_temp.id('d4')), 0, 'STORY-015 TL-4 and the document is gone: no half state');
-- the same, when the label is wrong: a confirmed value of a trashed document whose source_deleted is false (owner SQL puts it there; the S4-8 trigger would have set it)
select pg_temp.seed_val('d2', 'confirmed');
select pg_temp.owner_trash('d2', now() - interval '40 days', 'a1');
update public.lab_values set source_deleted = false where id = pg_temp.vid('d2');
select is(pg_temp.svc($$select public.claim_for_purge('00000000-0000-0000-0000-0000000000d2') || '/' || public.purge_document('00000000-0000-0000-0000-0000000000d2')$$), 'true/true', 'STORY-015 TL-4 a purge of a document whose confirmed value is wrongly labelled "source present" still succeeds (it sets the label and the page together before the document goes)');
select is((select row(document_id is null, page_no is null, source_deleted)::text from public.lab_values where id = pg_temp.vid('d2')), '(t,t,t)', 'STORY-015 TL-4 and leaves the value as the others: no document, no page, source_deleted true');
select is(pg_temp.vals_without_source(), 0, 'STORY-015 TL-4 after the purges no value breaks the rule');

-- ---------- expire-uploads: delete_expired_uploads removes the values with the unfinished upload
insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status, created_at) values
  ('00000000-0000-0000-0000-0000000000a0', pg_temp.id('c7'), pg_temp.id('a2'), repeat('d', 64), repeat('e', 64), 'application/pdf', 1012, 'uploading', now() - interval '2 days');
insert into public.lab_values (document_id, profile_id, page_no, raw_text, verification_status) values
  ('00000000-0000-0000-0000-0000000000a0', pg_temp.id('c7'), 1, 'Synthetic value', 'pending'), ('00000000-0000-0000-0000-0000000000a0', pg_temp.id('c7'), 1, 'Synthetic value', 'auto_accepted');
select is(pg_temp.svc($$select public.delete_expired_uploads(array['00000000-0000-0000-0000-0000000000a0']::uuid[])$$), '1', 'STORY-015 TL-4 the nightly expiry removes the unfinished upload that holds two values');
select is((select count(*)::int from public.lab_values where document_id = '00000000-0000-0000-0000-0000000000a0'), 0, 'STORY-015 TL-4 and its values: none is left behind with a null document');

-- ---------- the account deletion: the caregiver's own profile P_C with a document holding a confirmed value
select pg_temp.seed_val('f2', 'confirmed');
insert into public.deletion_requests (account_id, requested_at, due_by, channel) values (pg_temp.id('a2'), now() - interval '8 days', now() + interval '22 days', 'app');
update public.consent_records set withdrawn_at = now() - interval '8 days' where account_id = pg_temp.id('a2') and kind in ('privacy_notice', 'family_visibility');
select is(pg_temp.svc($$select public.purge_account('00000000-0000-0000-0000-0000000000a2', now())$$), 'true', 'STORY-015 TL-4 the account deletion of C purges the own profile with its confirmed value: the new check does not break it');
select is((select count(*)::int from public.lab_values where profile_id = pg_temp.id('c2')), 0, 'STORY-015 TL-4 and no value of P_C is left');
select is(pg_temp.vals_without_source(), 0, 'STORY-015 TL-4 after the three paths no value in the table breaks the rule');

-- ---------- the deletion of a managed profile that was withdrawn (purge_profile) is the fourth path that deletes values before documents
select pg_temp.seed_val('d7', 'confirmed');
update public.consent_records set withdrawn_at = now() - interval '8 days' where subject_profile_id = pg_temp.id('c8') and kind = 'managed_adult';
select is(pg_temp.svc($$select public.purge_profile('00000000-0000-0000-0000-0000000000c8', now())$$), 'true', 'STORY-015 TL-4 the deletion of a withdrawn managed profile that holds a confirmed value still works');
select is((select count(*)::int from public.lab_values where profile_id = pg_temp.id('c8')), 0, 'STORY-015 TL-4 and none of its values is left');

-- ---------- a viewer, a member, nobody changes the column list: the check needs no new privilege
select is((select count(*)::int from information_schema.column_privileges where grantee = 'authenticated' and table_schema = 'public' and table_name = 'lab_values' and privilege_type = 'UPDATE' and column_name in ('page_no', 'document_id', 'source_deleted')), 0, 'STORY-015 AC1 clients cannot update page_no, document_id or source_deleted: nobody can move a value to another page or clear its label');
select is((select count(*)::int from information_schema.column_privileges where grantee = 'authenticated' and table_schema = 'public' and table_name = 'lab_values' and privilege_type = 'INSERT' and column_name in ('page_no', 'document_id')), 2, 'STORY-015 AC1 clients keep INSERT on page_no and document_id (the parser path names its source)');
select is(pg_temp.as_upd('a1', $$update public.lab_values set page_no = 2 where id = '00000000-0000-0000-0000-0000000000e3'$$), '42501', 'STORY-015 AC1 an owner cannot change the page of a value (no grant)');
select is(pg_temp.as_upd('a1', $$update public.lab_values set source_deleted = true where id = '00000000-0000-0000-0000-0000000000e3'$$), '42501', 'STORY-015 AC1 an owner cannot set source_deleted on a value (no grant)');
select is(pg_temp.as_upd('a1', $$update public.lab_values set document_id = null where id = '00000000-0000-0000-0000-0000000000e3'$$), '42501', 'STORY-015 AC1 an owner cannot clear the document of a value (no grant)');

select * from finish();
rollback;
