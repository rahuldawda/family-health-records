-- STORY-006 AC10, STORY-007 AC6 and security S5-A6 R1 (TL-6, team lead option B): public.documents.labels holds only the system label `not_optimised` (OD-013), at most once; every other word is refused by a CHECK
-- (23514, and the error text carries the constraint name only, never the word). `handwritten` is NOT a stored label: it is derived from documents.is_handwritten wherever labels are shown or filtered, so the column and
-- the label can never disagree. "Source deleted" and "Unverified values" are derived too and never stored. Clients still cannot UPDATE labels (set at insert only). The new columns that create-upload fills
-- (doc_type, doc_date, lab_or_hospital, doctor, labels, page_count, removed_page_count, is_handwritten) are insertable by the caller (owner, caregiver, own member) and read back unchanged.
-- Migration: version 20261222020100 or later, above main's newest at merge; forward-only. Contract: docs/testing/s5/S5-A6.md. Synthetic data only.
begin;
select plan(23);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.st(q text) returns text language plpgsql as $f$
declare s text; begin execute q; return 'ok'; exception when others then get stacked diagnostics s = returned_sqlstate; return s; end $f$;
create function pg_temp.msg(q text) returns text language plpgsql as $f$
begin execute q; return ''; exception when others then return sqlerrm; end $f$;
create function pg_temp.as_state(p_account uuid, q text) returns text language plpgsql as $f$
declare s text; begin perform pg_temp.act(p_account); execute q; reset role; return 'ok'; exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return s; end $f$;
create function pg_temp.as_rows(p_account uuid, q text) returns text language plpgsql as $f$
declare n int; s text; begin perform pg_temp.act(p_account); execute q; get diagnostics n = row_count; reset role; return 'rows:' || n;
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return s; end $f$;
-- one document for the profile with the given extra columns and values
create function pg_temp.ins(p_profile text, p_cols text default '', p_vals text default '') returns text language sql as $f$
  select format($q$insert into public.documents (profile_id, sha256, source_sha256, mime_type, size_bytes%s) values ('00000000-0000-0000-0000-0000000000%s', md5(random()::text) || md5(random()::text), repeat('b', 64), 'application/pdf', 10%s)$q$, p_cols, p_profile, p_vals) $f$;
create function pg_temp.lab(p text) returns text language sql as $f$ select pg_temp.st(pg_temp.ins('c1', ', labels', ', ' || p)) $f$;

-- ---------- the list
select is(pg_temp.lab($$'{}'$$), 'ok', 'STORY-006 R1 no label is fine');
select is(pg_temp.lab($$'{not_optimised}'$$), 'ok', 'STORY-006 AC10 the system label not_optimised is stored (OD-013)');
select is(pg_temp.lab($$'{handwritten}'$$), '23514', 'STORY-006 R1 handwritten is not a stored label (derived from is_handwritten)');
select is(pg_temp.lab($$'{free text}'$$), '23514', 'STORY-006 R1 a free word is refused');
select is(pg_temp.lab($$'{Not_optimised}'$$), '23514', 'STORY-006 R1 another case of the system word is refused');
select is(pg_temp.lab($$'{not_optimised,not_optimised}'$$), '23514', 'STORY-006 R1 a repeat is refused');
select is(pg_temp.lab($$'{source_deleted}'$$), '23514', 'STORY-006 R1 "source deleted" is derived, never stored');
select is(pg_temp.lab($$'{unverified_values}'$$), '23514', 'STORY-006 R1 "unverified values" is derived, never stored');
select is(pg_temp.lab($$array[null]::text[]$$), '23514', 'STORY-006 R1 a null entry is refused');
select is(pg_temp.lab($$array(select 'not_optimised' from generate_series(1, 21))$$), '23514', 'STORY-006 R1 21 entries are refused');
select ok(pg_temp.msg(pg_temp.ins('c1', ', labels', $$, '{CANARY-label}'$$)) !~ 'CANARY', 'STORY-006 R1 the error text names the constraint, never the word that was refused');
select ok(pg_temp.msg(pg_temp.ins('c1', ', labels', $$, '{CANARY-label}'$$)) ~ 'violates check constraint', 'STORY-006 R1 and it is a check constraint that refuses it');

-- ---------- handwritten stays a column of its own
select is(pg_temp.st(pg_temp.ins('c1', ', is_handwritten, labels', $$, true, '{}'$$)), 'ok', 'STORY-006 R1 is_handwritten true with no label is the normal handwritten document: the column is the only source');
select is(pg_temp.st(pg_temp.ins('c1', ', is_handwritten, labels', $$, true, '{not_optimised}'$$)), 'ok', 'STORY-006 R1 a handwritten document can also be not optimised');

-- ---------- the caller's insert, with every field create-upload sends
select is(pg_temp.as_state(pg_temp.id('a1'), pg_temp.ins('c1', ', doc_type, doc_date, lab_or_hospital, doctor, labels, page_count, removed_page_count, is_handwritten',
  $$, 'lab_report', '2026-06-14', 'Synthetic Lab', 'Dr Synthetic', '{not_optimised}', 3, 2, true$$)), 'ok', 'STORY-006 the owner inserts a document with all the new fields, with the caller''s own rights');
select is((select row(doc_type, doc_date::text, lab_or_hospital, doctor, labels, page_count, removed_page_count, is_handwritten)::text from public.documents where lab_or_hospital = 'Synthetic Lab'),
  '(lab_report,2026-06-14,"Synthetic Lab","Dr Synthetic",{not_optimised},3,2,t)', 'STORY-007 AC6 the kept page count, the removed page count and the fields read back as sent');
select is(pg_temp.as_state(pg_temp.id('a2'), pg_temp.ins('c7', ', labels, removed_page_count', $$, '{not_optimised}', 1$$)), 'ok', 'STORY-006 a caregiver inserts for a managed adult with live consent');
select is(pg_temp.as_state(pg_temp.id('a3'), pg_temp.ins('c3', ', labels', $$, '{not_optimised}'$$)), 'ok', 'STORY-006 a member inserts for their own profile');
select is(pg_temp.as_state(pg_temp.id('a4'), pg_temp.ins('c4', ', labels', $$, '{not_optimised}'$$)), '42501', 'STORY-006 a viewer cannot insert at all');
select is(pg_temp.as_state(pg_temp.id('a3'), pg_temp.ins('c1', ', labels', $$, '{not_optimised}'$$)), '42501', 'STORY-006 a member cannot insert for another person');
select is(pg_temp.as_state(pg_temp.id('a1'), pg_temp.ins('c1', ', labels', $$, '{CANARY}'$$)), '23514', 'STORY-006 R1 through the caller''s own rights a free label is refused by the same check');

-- ---------- set at insert only
select is(pg_temp.as_rows(pg_temp.id('a1'), $$update public.documents set labels = '{}' where lab_or_hospital = 'Synthetic Lab'$$) in ('42501', 'rows:0'), true, 'STORY-006 R1.5 a client cannot update labels (an error, or no row)');
select is((select labels::text from public.documents where lab_or_hospital = 'Synthetic Lab'), '{not_optimised}', 'STORY-006 R1.5 and the labels are unchanged');

select * from finish();
rollback;
