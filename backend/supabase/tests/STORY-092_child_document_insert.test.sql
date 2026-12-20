-- STORY-092 AC3 (slice 4, PR S4-3): a document cannot be added for a child who has no live parental consent or whose profile the owner has not approved, whoever asks.
-- Same rule for the pages and values that would hang on it. Contract: docs/testing/SLICE4_ACCEPTANCE.md section S4-3. Shared fixture and documents fixture:
-- P_K (c9) is a child waiting for approval with a live parental record, P_K2 (ca) an approved child with a live parental record.
begin;
select plan(22);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql

create function pg_temp.as_try(p_account uuid, q text) returns text language plpgsql as $$
declare s text;
begin perform pg_temp.act(p_account); execute q; reset role; return 'ok';
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return s; end $$;
create function pg_temp.add_doc(p_account uuid, p_id text, p_profile text) returns text language sql as $$
  select pg_temp.as_try(p_account, format($f$insert into public.documents (id, profile_id, sha256, source_sha256, mime_type, size_bytes) values ('%s', '%s', repeat('a', 64), repeat('b', 64), 'application/pdf', 10)$f$, p_id, p_profile)) $$;
create function pg_temp.add_val(p_account uuid, p_id text, p_profile text, p_doc text) returns text language sql as $$
  select pg_temp.as_try(p_account, format($f$insert into public.lab_values (id, document_id, profile_id, raw_text) values ('%s', '%s', '%s', 'Synthetic')$f$, p_id, p_doc, p_profile)) $$;

-- ---------- a child waiting for the owner's approval (P_K): refused for everyone, owner and creator included
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000cc01', '00000000-0000-0000-0000-0000000000c9'), '42501', 'STORY-092 AC3 the owner cannot add a document for P_K, who is waiting for approval');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000cc02', '00000000-0000-0000-0000-0000000000c9'), '42501', 'STORY-092 AC3 nor can the caregiver who added the child');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000cc03', '00000000-0000-0000-0000-0000000000c9'), '42501', 'STORY-092 AC3 nor a member');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-00000000cc04', '00000000-0000-0000-0000-0000000000c9'), '42501', 'STORY-092 AC3 nor a viewer');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a1', $$insert into public.document_pages (document_id, page_no) values ('00000000-0000-0000-0000-0000000000d8', 2)$$), '42501', 'STORY-092 AC3 a page cannot be added to the document that exists on P_K (seeded as the table owner)');
select is(pg_temp.add_val('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ea', '00000000-0000-0000-0000-0000000000c9', '00000000-0000-0000-0000-0000000000d8'), '42501', 'STORY-092 AC3 nor a value');
select is((select count(*)::int from public.documents where id::text like '00000000-0000-0000-0000-00000000cc%'), 0, 'STORY-092 AC3 nothing was saved by those attempts');

-- ---------- an approved child with live parental consent (P_K2): allowed for the owner and caregiver, not for a member or viewer
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000cc11', '00000000-0000-0000-0000-0000000000ca'), 'ok', 'STORY-092 AC3 (control) the owner adds a document for the approved child P_K2');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000cc12', '00000000-0000-0000-0000-0000000000ca'), 'ok', 'STORY-092 AC3 (control) the caregiver does too');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000cc13', '00000000-0000-0000-0000-0000000000ca'), '42501', 'STORY-092 AC3 (control) a member cannot, as for any profile that is not their own');

-- ---------- the owner approves P_K: the same insert now works
update public.profiles set approved_at = '2026-12-15 10:00:00+00', approved_by = '00000000-0000-0000-0000-0000000000a1' where id = '00000000-0000-0000-0000-0000000000c9';
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000cc21', '00000000-0000-0000-0000-0000000000c9'), 'ok', 'STORY-092 AC3 once the owner has approved P_K the caregiver can add a document');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000cc22', '00000000-0000-0000-0000-0000000000c9'), 'ok', 'STORY-092 AC3 and the owner');

-- ---------- approval alone is not enough: the parental consent must be live
update public.consent_records set withdrawn_at = '2026-12-16 10:00:00+00' where subject_profile_id = '00000000-0000-0000-0000-0000000000c9' and kind = 'parental';
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000cc31', '00000000-0000-0000-0000-0000000000c9'), '42501', 'STORY-092 AC3 an approved child whose parental consent is withdrawn: the caregiver is refused');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000cc32', '00000000-0000-0000-0000-0000000000c9'), '42501', 'STORY-092 AC3 and the owner is refused');
select is(pg_temp.add_val('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ea', '00000000-0000-0000-0000-0000000000c9', '00000000-0000-0000-0000-00000000cc21'), '42501', 'STORY-092 AC3 and a value on the document that was added before the withdrawal');
-- a new live parental record restores it
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at)
  values ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c9', 'parental', 'parent', 'parental-2ce4c48d', 'button', '2026-12-17 10:00:00+00');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000cc41', '00000000-0000-0000-0000-0000000000c9'), 'ok', 'STORY-092 AC3 a fresh live parental record, with the earlier approval standing, allows it again');

-- ---------- a child with no parental record at all
delete from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000ca';
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000cc51', '00000000-0000-0000-0000-0000000000ca'), '42501', 'STORY-092 AC3 an approved child with no parental record: the owner is refused');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000cc52', '00000000-0000-0000-0000-0000000000ca'), '42501', 'STORY-092 AC3 and the caregiver');

-- ---------- an adult with a live consent is not affected (control), and a managed adult whose consent was withdrawn follows the same rule
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000cc61', '00000000-0000-0000-0000-0000000000c7'), 'ok', 'STORY-092 AC3 (control) a managed adult with a live consent: allowed');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000cc62', '00000000-0000-0000-0000-0000000000c8'), '42501', 'STORY-092 AC3 the same rule for P_Y, a managed adult whose consent is withdrawn: refused even for the owner');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000cc63', '00000000-0000-0000-0000-0000000000c8'), '42501', 'STORY-092 AC3 and for the caregiver who created P_Y');
select is((select count(*)::int from public.documents where id::text like '00000000-0000-0000-0000-00000000cc%' and id::text not like '%cc1%' and id::text not like '%cc2%' and id::text not like '%cc41' and id::text not like '%cc61'), 0, 'STORY-092 AC3 every refused attempt left no document behind');

select * from finish();
rollback;
