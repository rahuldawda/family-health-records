-- STORY-115 AC3 to AC14 (server part), ADR-012 e78f0fec section 4. Red until the migration exists.
-- WAITS: the function that removes a deleted value of a purged report after 30 days has no name in the ADR, so the second half of the two purge orders is not here yet; H3 (the same for a
-- report that still exists) is not decided.
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql
\ir fixtures/corrections_v11.psql

-- ---------- AC2, AC3: a reason
select pg_temp.mk(1, 'd3'), pg_temp.mk(2, 'd3', 'auto_accepted'), pg_temp.mk(3, 'd3', 'pending'), pg_temp.mk(4, 'd3');
select is(pg_temp.del('a2', 1, 0, null), 'reason_required', 'STORY-115 AC3 a confirmed value is not deleted without a reason');
select is(pg_temp.del('a2', 2, 0, null), 'reason_required', 'STORY-115 AC3 nor an auto-accepted one');
select is(pg_temp.del('a2', 1, 0, 'typed_wrong'), 'invalid_reason', 'STORY-115 AC2 a correction code is not a deletion code');
select is(pg_temp.del('a2', 1, 0, 'other', 'ab'), 'invalid_reason', 'STORY-115 AC2 too short');
select is(pg_temp.del('a2', 1, 0, 'other', repeat('x', 201)), 'invalid_reason', 'STORY-115 AC2 too long');
select is(pg_temp.del('a2', 1, 0, 'other', 'Canary' || chr(7)), 'invalid_reason', 'STORY-115 AC2 a control character');
select is(pg_temp.val(1) || ' ' || pg_temp.entries(1), 'confirmed|1820|1820 0', 'STORY-115 AC2 after the refusals: unchanged, no entry');
select is(pg_temp.del('a2', v.n, 0, v.code), 'ok', 'STORY-115 AC3 deleted with the reason ' || v.code) from (values (1, 'read_wrong'), (2, 'not_result'), (4, 'other_person')) v (n, code);
select is(pg_temp.del('a2', 3, 0, null), 'ok', 'STORY-113 R5 a value still waiting needs no reason');
select is(pg_temp.val(1), 'rejected|1820|1820', 'STORY-115 AC4 a deleted value is hidden, not removed');
select is(pg_temp.last(1, 'action') || ' ' || pg_temp.last(1, 'reason_code'), 'delete_reading read_wrong', 'STORY-115 AC3 the entry');
select matches(pg_temp.last(1, 'before'), '1820', 'STORY-115 AC3 holds the value as it was');
select is(pg_temp.qa('a1', format('select count(*) from public.chart_values(%L) where id in (%L, %L, %L, %L)', pg_temp.id('c7'), pg_temp.vid(1), pg_temp.vid(2), pg_temp.vid(3), pg_temp.vid(4))), '0', 'STORY-115 AC4 in no chart');
select is(pg_temp.qa('a1', format($$select coalesce(sum(confirmed_count + unverified_count + pending_count), 0) from public.trends_counts(%L) where marker_code = 'CHOL'$$, pg_temp.id('c7'))), '0', 'STORY-115 AC4 in no count');
select isnt(pg_temp.del('a2', 1, 1, 'twice'), 'ok', 'STORY-115 AC14 deleting it again is refused');

-- ---------- AC5: restore brings back exactly what was
select is(pg_temp.undel('a2', 1), 'ok', 'STORY-115 AC5 the caregiver restores a value of a report she added, with no reason');
select is(pg_temp.val(1), 'confirmed|1820|1820', 'STORY-115 AC5 confirmed again, same value');
select is(pg_temp.undel('a2', 2), 'ok', 'STORY-115 AC5 restore an auto-accepted value');
select is(pg_temp.val(2), 'auto_accepted|1820|1820', 'STORY-115 AC5 still unverified');
select is(pg_temp.undel('a2', 3), 'ok', 'STORY-115 AC5 restore a value deleted while waiting');
select is(pg_temp.val(3), 'pending|1820|1820', 'STORY-115 AC5 it waits again, in no chart');
select is(pg_temp.last(1, 'action'), 'restore_reading', 'STORY-113 R6 the restore is recorded');
select is(pg_temp.age(4, 29), 'ok', 'STORY-115 AC5 (setup) deleted 29 days ago');
select is(pg_temp.undel('a1', 4), 'ok', 'STORY-115 AC5 on day 29 it can be restored');
select is(pg_temp.del('a2', 4, 2, 'twice'), 'ok', 'STORY-115 AC5 (setup) deleted again');
select is(pg_temp.age(4, 31), 'ok', 'STORY-115 AC5 (setup) 31 days ago');
select is(pg_temp.undel('a1', 4), 'restore_expired', 'STORY-115 AC5 after 30 days not even the owner restores it');
select is(pg_temp.val(4), 'rejected|1820|1820', 'STORY-115 AC5 it stays deleted');
select cmp_ok(pg_temp.entries(4), '>=', '3', 'STORY-115 AC5 and its history stays');
select pg_temp.mk(5, 'd3', 'pending');
update public.lab_values set verification_status = 'rejected' where id = pg_temp.vid(5);
select is(pg_temp.undel('a1', 5), 'restore_expired', 'ADR-012 4 a rejected value with no usable entry cannot be restored');

-- ---------- AC11: who deletes
create temp table dcells (n int, who text, doc text, allowed boolean, label text);
insert into dcells values
  (31, 'a1', 'f1', true, 'Owner, own profile'), (32, 'a1', 'd3', true, 'Owner, managed person'), (33, 'a1', 'd1', true, 'Owner, the member'),
  (34, 'a2', 'f2', true, 'Caregiver, own profile'), (35, 'a2', 'd4', true, 'Caregiver, managed person'), (36, 'a2', 'd1', true, 'Caregiver, the member'),
  (37, 'a3', 'd1', true, 'Member, own upload'), (38, 'a3', 'd2', true, 'Member, own profile, uploaded by the caregiver'),
  (39, 'a3', 'd3', false, 'Member, another person'), (40, 'a4', 'd5', false, 'Viewer, own profile'), (41, 'a4', 'd1', false, 'Viewer'), (42, 'a5', 'd1', false, 'another family');
select pg_temp.mk(n, doc) from dcells;
create temp table dgot as select c.*, pg_temp.del(c.who, c.n, 0, 'twice') as r from dcells c order by c.n;
select is(r, case when allowed then 'ok' else 'not_allowed' end, 'STORY-115 AC11 delete: ' || label) from dgot order by n;

-- ---------- AC6 to AC10: who restores. Every value is deleted by the owner; the answer depends on who ADDED the report, not on who deleted or whose it is.
create temp table rcells (who text, doc text, allowed boolean, label text);
insert into rcells values
  ('a1', 'd1', true, 'AC6 Owner, a member''s upload'), ('a1', 'd3', true, 'AC6 Owner, a caregiver''s upload'), ('a1', 'f1', true, 'AC6 Owner, own upload'),
  ('a2', 'd3', true, 'AC7 Caregiver, own upload for another person'), ('a2', 'd2', true, 'AC7 Caregiver, own upload for the member'),
  ('a2', 'd4', false, 'AC7 Caregiver, the owner''s upload'), ('a2', 'd1', false, 'AC7 Caregiver, the member''s upload'),
  ('a3', 'd1', true, 'AC8 Member, own upload'), ('a3', 'd2', false, 'AC8 Member, own profile, added by someone else'), ('a3', 'd3', false, 'AC8 Member, another person'),
  ('a4', 'd5', false, 'AC9 Viewer'), ('a5', 'd1', false, 'AC9 another family');
-- ---------- AC13: a deleted value does not come back with its report
select pg_temp.mk(60, 'd6'), pg_temp.mk(61, 'd6');
select is(pg_temp.del('a5', 60, 0, 'twice'), 'ok', 'STORY-115 AC13 (setup) one of two values is deleted');
select pg_temp.owner_trash('d6', now(), 'a5');
select pg_temp.owner_untrash('d6');
select is(pg_temp.val(60) || ' ' || pg_temp.val(61), 'rejected|1820|1820 confirmed|1820|1820', 'STORY-115 AC13 after Trash and restore of the report it stays deleted');

create function pg_temp.setup_cells(p_base int) returns setof text language plpgsql as $f$
declare c record; i int := p_base;
begin
  for c in select * from rcells loop
    i := i + 1;
    perform pg_temp.mk(i, c.doc);
    return next is(pg_temp.del('a1', i, 0, 'twice'), 'ok', 'STORY-115 (setup) delete ' || c.label);
  end loop;
end $f$;
create function pg_temp.run_cells(p_base int, p_round text, p_owner_only boolean default false) returns setof text language plpgsql as $f$
declare c record; i int := p_base;
begin
  for c in select * from rcells loop
    i := i + 1;
    return next is(pg_temp.undel(c.who, i), case when c.allowed and (not p_owner_only or c.who = 'a1') then 'ok' else 'not_allowed' end, 'STORY-115 ' || c.label || ', ' || p_round);
  end loop;
end $f$;
select * from pg_temp.setup_cells(100);
select * from pg_temp.run_cells(100, 'report present');

-- two more rounds with the reports purged (order A: the value is deleted first, then the report is purged inside the value's 30 days). Order B: values 400+, deleted after the purge.
select * from pg_temp.setup_cells(200);
select * from pg_temp.setup_cells(300);
select pg_temp.mk(401, 'd3'), pg_temp.mk(402, 'd4');
select pg_temp.owner_trash(d, now() - interval '31 days') from (select distinct doc from rcells) x (d) where not pg_temp.is_trashed(d);
select is(pg_temp.purge_job(x.d), 'true', 'STORY-115 (setup) purge ' || x.d) from (select distinct doc as d from rcells order by 1) x;
select is(pg_temp.q(format('select count(*) from public.lab_values where id in (select pg_temp.vid(200 + g) from generate_series(1, 12) g) and source_deleted')), '12',
          'STORY-115 AC13 order A: the purge keeps every value deleted less than 30 days ago, marked "source deleted"');
select is(pg_temp.q(format('select report_added_by from public.lab_values where id = %L', pg_temp.vid(202))), pg_temp.id('a2')::text, 'ADR-012 4 the purge keeps who added the report');
select * from pg_temp.run_cells(200, 'report purged (AC7, AC8)');
select is(pg_temp.val(201), 'confirmed|1820|1820', 'STORY-115 AC13 it comes back as it was');
select is(pg_temp.q(format('select source_deleted from public.lab_values where id = %L', pg_temp.vid(201))), 'true', 'STORY-115 AC13 marked "source deleted"');
select is(pg_temp.run($q$update public.lab_values set report_added_by = null where id in (select ('00000000-0000-0000-0000-0000000e' || lpad((300 + g)::text, 4, '0'))::uuid from generate_series(1, 12) g)$q$), 'ok', 'STORY-115 AC10 (setup) who added the report is no longer known');
select * from pg_temp.run_cells(300, 'adder unknown (AC10)', true);
select is(pg_temp.del('a2', 401, 0, 'twice'), 'ok', 'STORY-115 AC12 order B: deleted after the report was purged');
select is(pg_temp.undel('a2', 401), 'ok', 'STORY-115 AC7 order B: the caregiver who added the report restores it');
select is(pg_temp.del('a2', 402, 0, 'twice'), 'ok', 'STORY-115 AC12 order B: a value of a report the owner added');
select is(pg_temp.undel('a2', 402), 'not_allowed', 'STORY-115 AC10 order B: deleting does not give restoring');
select isnt(pg_temp.call('a2', format($$insert into public.lab_values (document_id, profile_id, page_no, raw_text, report_added_by) values (%L, %L, 1, 'x', %L)$$, pg_temp.id('d7'), pg_temp.id('c8'), pg_temp.id('a2'))), 'ok',
            'ADR-012 4 a client cannot set report_added_by (refused; a forced null on an open upload is checked with the build)');

select * from finish();
rollback;
