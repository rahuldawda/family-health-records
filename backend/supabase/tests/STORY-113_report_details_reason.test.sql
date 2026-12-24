-- STORY-113 AC2 and AC3 for a report's details (OD-037 "they should enter a reason for making any change"; ADR-012 90b5cad4 section 2 "Reports too"; team lead, 23 Dec 2026): the first check of a new
-- report's details (type, date, lab, doctor) needs no reason; `documents.details_checked_at` marks it; a change after it does. Red until the migration exists.
-- WAITS: a successful change WITH a reason goes through `edit_report`, which has no signature yet; the app screen that would call it waits for the owner (STORY-119, the date of a report).
-- NOT DECIDED, so not asserted: whether the details given at upload already count as the first check; what reports that exist before the migration get; which history entry the first check writes.
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql

create function pg_temp.edit(p_account text, p_doc text, p_set text) returns text language sql as $f$
  select pg_temp.call(p_account, format('update public.documents set %s where id = %L', p_set, pg_temp.id(p_doc))) $f$;
create function pg_temp.details(p_doc text) returns text language sql as $f$
  select concat_ws('|', doc_type, coalesce(doc_date::text, 'no date'), coalesce(lab_or_hospital, 'no lab'), coalesce(doctor, 'no doctor')) from public.documents where id = pg_temp.id(p_doc) $f$;
create function pg_temp.checked(p_doc text) returns text language sql as $f$
  select pg_temp.q(format('select (details_checked_at is not null)::text from public.documents where id = %L', pg_temp.id(p_doc))) $f$;

select has_column('public', 'documents', 'details_checked_at', 'STORY-113 documents.details_checked_at marks the first check');
select col_type_is('public', 'documents', 'details_checked_at', 'timestamp with time zone', 'STORY-113 and it is a time');
select is(pg_temp.checked('d3'), 'false', 'STORY-113 a new report is not yet checked');

-- ---------- the first check: no reason (the caregiver on a managed person's report; the owner on another; the member on their own)
select is(pg_temp.edit('a2', 'd3', $$doc_type = 'lab_report', doc_date = '2026-01-15', lab_or_hospital = 'Sample Path Labs', doctor = 'Dr. Example'$$), 'ok', 'STORY-113 AC2 the first check of a new report needs no reason');
select is(pg_temp.details('d3'), 'lab_report|2026-01-15|Sample Path Labs|Dr. Example', 'STORY-113 and what was checked is stored');
select is(pg_temp.checked('d3'), 'true', 'STORY-113 and the report is marked as checked');
select is(pg_temp.edit('a1', 'd5', $$doc_date = '2026-02-01'$$), 'ok', 'STORY-113 AC2 the same for the owner, one field only');
select is(pg_temp.checked('d5'), 'true', 'STORY-113 and it counts as the check');
select is(pg_temp.edit('a3', 'd1', $$lab_or_hospital = 'Second Lab'$$), 'ok', 'STORY-113 AC2 the same for a member on their own report');

-- ---------- after it: no reason, no change, for each field and for each role that may edit
create temp table refusals (label text, got text);
insert into refusals values
  ('the type', pg_temp.edit('a2', 'd3', $$doc_type = 'prescription'$$)),
  ('the date', pg_temp.edit('a2', 'd3', $$doc_date = '2025-01-15'$$)),
  ('removing the date', pg_temp.edit('a2', 'd3', $$doc_date = null$$)),
  ('the lab', pg_temp.edit('a2', 'd3', $$lab_or_hospital = 'Third Lab'$$)),
  ('the doctor', pg_temp.edit('a2', 'd3', $$doctor = 'Dr. Another'$$)),
  ('the date, by the owner', pg_temp.edit('a1', 'd3', $$doc_date = '2025-01-15'$$)),
  ('the lab, by the member on their own report', pg_temp.edit('a3', 'd1', $$lab_or_hospital = 'Third Lab'$$));
select is(got, 'reason_required', 'STORY-113 AC3 after the first check, ' || label || ' is not changed without a reason') from refusals;
select is(pg_temp.details('d3'), 'lab_report|2026-01-15|Sample Path Labs|Dr. Example', 'STORY-113 AC3 the details are as checked');
select is(pg_temp.edit('a2', 'd3', $$doc_date = '2026-01-15', lab_or_hospital = 'Sample Path Labs'$$), 'ok', 'STORY-113 writing the same details again is not a change');

-- ---------- the free first check cannot be had a second time
select pg_temp.edit('a1', 'd3', $$details_checked_at = null$$); -- a caller tries to take the mark away
select is(pg_temp.checked('d3'), 'true', 'STORY-113 AC3 a signed-in caller cannot take the mark away');
select is(pg_temp.edit('a1', 'd3', $$details_checked_at = null, doc_date = '2025-01-15'$$), 'reason_required', 'STORY-113 AC3 nor in the same write as a change');
select is(pg_temp.details('d3'), 'lab_report|2026-01-15|Sample Path Labs|Dr. Example', 'STORY-113 AC3 and nothing changed');
select is(pg_temp.q(format($$select (details_checked_at is not null)::text from public.documents where id = %L$$, pg_temp.id('d5'))), 'true', 'STORY-113 (setup) the second report is checked too');
select is(pg_temp.call('a1', format($$update public.documents set doc_date = '2024-01-01' where id in (%L, %L)$$, pg_temp.id('d3'), pg_temp.id('d5'))), 'reason_required', 'STORY-113 H1 nor for two checked reports in one write');
select is(pg_temp.details('d3') || ' ' || (select doc_date::text from public.documents where id = pg_temp.id('d5')), 'lab_report|2026-01-15|Sample Path Labs|Dr. Example 2026-02-01', 'STORY-113 H1 neither changed');

select * from finish();
rollback;
