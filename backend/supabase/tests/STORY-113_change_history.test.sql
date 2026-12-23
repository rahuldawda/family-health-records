-- STORY-113 AC1 to 7, 10, 12 to 14, ADR-012 e78f0fec sections 1, 2, 3 and 5, security H1. Red until the migration exists.
-- WAITS (not asserted here): H2 trigger on change_history, H3 removal of hidden rows, the version raised by system changes (Low), the codes of erase_change_entry (compliance chooses;
-- 'wrong_person' is the ADR's proposal), edit_report (no signature in the ADR yet). The reason rule for a report's details is in STORY-113_report_details_reason.test.sql.
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql

select pg_temp.mk(1, 'd3'), pg_temp.mk(2, 'd3'), pg_temp.mk(3, 'd3', 'auto_accepted'), pg_temp.mk(4, 'd3', 'pending'), pg_temp.mk(5, 'd3', 'pending'), pg_temp.mk(6, 'd3', 'auto_accepted'),
       pg_temp.mk(7, 'd1'), pg_temp.mk(8, 'd1'), pg_temp.mk(9, 'd1', 'pending'),
       pg_temp.mk(11, 'd1', 'auto_accepted');
update public.documents set doc_type = 'lab_report', doc_date = '2026-01-15' where id = pg_temp.id('d3');
delete from public.activity_log;

-- ---------- AC2: no reason, no change (value 1, the caregiver)
create temp table refusals (label text, got text);
insert into refusals values
  ('no code', pg_temp.correct('a2', 1, 0, '182', null)),
  ('other, no text', pg_temp.correct('a2', 1, 0, '182', 'other')),
  ('other, empty text', pg_temp.correct('a2', 1, 0, '182', 'other', ''));
select is(got, 'reason_required', 'STORY-113 AC2 ' || label || ' is refused with reason_required') from refusals;
truncate refusals;
insert into refusals values
  ('a code that does not exist', pg_temp.correct('a2', 1, 0, '182', 'because')),
  ('a code of another action', pg_temp.correct('a2', 1, 0, '182', 'not_result')),
  ('two characters', pg_temp.correct('a2', 1, 0, '182', 'other', 'ab')),
  ('two characters after trimming', pg_temp.correct('a2', 1, 0, '182', 'other', '   ab   ')),
  ('201 characters', pg_temp.correct('a2', 1, 0, '182', 'other', repeat('x', 201))),
  ('a line break', pg_temp.correct('a2', 1, 0, '182', 'other', E'CanaryReason\nsecond line')),
  ('a tab', pg_temp.correct('a2', 1, 0, '182', 'other', E'CanaryReason\tx')),
  ('a C1 control character', pg_temp.correct('a2', 1, 0, '182', 'other', 'CanaryReason' || chr(133))),
  ('a bidirectional override', pg_temp.correct('a2', 1, 0, '182', 'other', 'CanaryReason' || chr(8238)));
select is(got, 'invalid_reason', 'STORY-113 AC2 ' || label || ' is refused with invalid_reason') from refusals;
truncate refusals;
-- ADR-012 lists neither word for these two; the story says they are refused. The zero-width space is NOT in the edit guard's list today: the build must add it.
insert into refusals values
  ('only spaces', pg_temp.correct('a2', 1, 0, '182', 'other', '     ')),
  ('only invisible characters', pg_temp.correct('a2', 1, 0, '182', 'other', repeat(chr(8203), 5)));
select ok(got in ('reason_required', 'invalid_reason'), 'STORY-113 AC2 ' || label || ' is refused (got ' || got || ')') from refusals;
select is(pg_temp.val(1), 'confirmed|1820|1820', 'STORY-113 AC2 after every refusal the value is as before');
select is(pg_temp.entries(1), '0', 'STORY-113 AC2 and there is no entry');
select is(pg_temp.q($$select count(*) from public.activity_log$$), '0', 'STORY-113 AC10 and nothing in Activity');

-- ---------- AC1, AC7: what is stored
select is(pg_temp.correct('a2', 1, 0, '182', 'read_wrong'), 'ok', 'STORY-113 AC1 the caregiver corrects 1820 to 182 with a fixed reason and no text');
select is(pg_temp.val(1), 'confirmed|182|182', 'STORY-113 AC1 the value is 182');
select is(pg_temp.entries(1), '1', 'STORY-113 AC1 one entry');
select is(pg_temp.last(1, 'action'), 'correct_reading', 'STORY-113 AC1 the kind of change');
select is(pg_temp.last(1, 'actor_account_id'), pg_temp.id('a2')::text, 'STORY-113 AC1 who');
select is(pg_temp.last(1, '(at = now())'), 'true', 'STORY-113 AC1 the server''s time');
select is(pg_temp.last(1, 'profile_id'), pg_temp.id('c7')::text, 'STORY-113 AC1 the person');
select is(pg_temp.last(1, 'document_id'), pg_temp.id('d3')::text, 'STORY-113 AC1 the report');
select is(pg_temp.last(1, 'reason_code'), 'read_wrong', 'STORY-113 AC1 the reason code');
select is(pg_temp.last(1, '(reason is null)'), 'true', 'STORY-113 AC1 and no text');
select matches(pg_temp.last(1, 'before'), '1820', 'STORY-113 AC1 the old content');
select matches(pg_temp.last(1, 'after'), '[^0-9]182[^0-9]', 'STORY-113 AC1 the new content');
select is(pg_temp.q(format('select raw_text from public.lab_values where id = %L', pg_temp.vid(1))), 'Synthetic row 1820', 'STORY-113 AC7 the text read from the page never changes');
select is(pg_temp.q(format('select version from public.lab_values where id = %L', pg_temp.vid(1))), '1', 'ADR-012 3 the version went up by one');

-- ---------- AC6: two people at once
select is(pg_temp.correct('a1', 1, 0, '128', 'read_wrong'), 'changed_meanwhile', 'STORY-113 AC6 a save made from the old screen is refused');
select is(pg_temp.val(1) || ' ' || pg_temp.entries(1), 'confirmed|182|182 1', 'STORY-113 AC6 the value stays 182, one entry');
select is(pg_temp.correct('a1', 1, 1, '128', 'other', 'abc'), 'ok', 'STORY-113 AC6 and AC2 after reading again it saves; three characters are enough');
select is(pg_temp.entries(1), '2', 'STORY-113 AC7 two entries');
select is(pg_temp.q(format($$select count(*) from public.change_history where lab_value_id = %L and before::text ~ '1820'$$, pg_temp.vid(1))), '1', 'STORY-113 AC7 the first entry still holds the first old value');
select is(pg_temp.last(1, 'reason'), 'abc', 'STORY-113 AC1 the typed words of Something else');
select is(pg_temp.correct('a1', 2, 0, '182', 'other', repeat('y', 200)), 'ok', 'STORY-113 AC2 200 characters are accepted');

-- ---------- H1 (security): every changed value needs its own reason, also inside one request. This whole file is one transaction, and a reason was just given above.
select ok(pg_temp.refused_no_reason(pg_temp.patch('a1', 3, $$value_original = '999', value_normalised = 999, verification_status = 'confirmed'$$)), 'H1 a later direct change of another value is refused');
select ok(pg_temp.refused_no_reason(pg_temp.patch('a1', 1, $$value_original = '999', value_normalised = 999$$)), 'H1 and a second change of the SAME value without its own reason');
select ok(pg_temp.refused_no_reason(pg_temp.call('a2', format($$select public.correct_reading(%L::uuid, 0, '182', 'mg/dL', 182, 'mg/dL', 'CHOL', 'read_wrong', null);
    update public.lab_values set value_original = '999', value_normalised = 999, verification_status = 'confirmed' where id = %L$$, pg_temp.vid(7), pg_temp.vid(8)))),
  'H1 one request: the function for value A and a direct write of value B is refused');
select is(pg_temp.val(8) || ' ' || pg_temp.entries(8), 'confirmed|1820|1820 0', 'H1 value B is unchanged and nothing is logged for it with value A''s reason');
-- (an auto-accepted second value: a confirmed one can't be rejected directly anyway)
select ok(pg_temp.refused_no_reason(pg_temp.call('a2', format($$select public.delete_reading(%L::uuid, 0, 'twice', null);
    update public.lab_values set verification_status = 'rejected' where id = %L$$, pg_temp.vid(7), pg_temp.vid(11)))), 'H1 the same after a deletion with a reason');
select is(pg_temp.val(11) || ' ' || pg_temp.entries(11), 'auto_accepted|1820|1820 0', 'H1 and the second value is unchanged');
select ok(pg_temp.refused_no_reason(pg_temp.call('a2', format($$select public.delete_report(%L::uuid, 'twice', null);
    update public.documents set deleted_at = now() where id = %L$$, pg_temp.id('d5'), pg_temp.id('d2')))), 'H1 the reason of one report does not trash a second one');
select ok(pg_temp.refused_no_reason(pg_temp.call('a2', format($$select public.delete_report(%L::uuid, 'twice', null);
    update public.lab_values set value_original = '999', value_normalised = 999, verification_status = 'confirmed' where id = %L$$, pg_temp.id('d5'), pg_temp.vid(8)))), 'H1 nor does a report''s reason change a value');

-- ---------- AC3: no way around it
select ok(pg_temp.refused_no_reason(pg_temp.patch('a1', 6, $$verification_status = 'rejected'$$)), 'STORY-113 AC3 a direct rejection of a value in the charts is refused');
select ok(pg_temp.refused_no_reason(pg_temp.patch_trash('a1', 'd2')), 'STORY-113 AC3 a direct move to Trash is refused');
select is(pg_temp.q(format('select (deleted_at is null) from public.documents where id = %L', pg_temp.id('d2'))), 'true', 'STORY-113 AC3 and the report is not in Trash');
select is(pg_temp.patch('a2', 6, $$verification_status = 'confirmed'$$), 'ok', 'STORY-113 "Yes, it matches" on an auto-accepted value changes no value and asks no reason');
select is(pg_temp.entries(6), '0', 'STORY-113 and writes no entry');
-- R4 and R5: inside Values to check no reason, but a record
select is(pg_temp.patch('a2', 4, $$value_original = '182', value_normalised = 182, verification_status = 'confirmed'$$), 'ok', 'STORY-113 R4 a pending value is changed with no reason');
select is(pg_temp.entries(4) || ' ' || pg_temp.last(4, '(reason_code is null and reason is null)'), '1 true', 'STORY-113 R4 one entry, no code and no text');
select matches(pg_temp.last(4, 'before'), '1820', 'STORY-113 R4 with the old content');
select is(pg_temp.patch('a2', 5, $$verification_status = 'rejected'$$), 'ok', 'STORY-113 R5 "Not a test result" asks no reason');
select is(pg_temp.entries(5), '1', 'STORY-113 R5 one entry');
-- never back to pending, for any role
select isnt(pg_temp.patch('a1', 6, $$verification_status = 'pending'$$), 'ok', 'STORY-113 AC3 a client cannot set a confirmed value back to pending');
select isnt(pg_temp.call('a1', format($$insert into public.lab_values (id, document_id, profile_id, page_no, raw_text) select id, document_id, profile_id, 1, raw_text from public.lab_values where id = %L
    on conflict (id) do update set verification_status = 'pending'$$, pg_temp.vid(6))), 'ok', 'STORY-113 AC3 nor by an upsert on the same id');
select throws_ok(format($$set local role service_role; update public.lab_values set verification_status = 'pending' where id = %L$$, pg_temp.vid(6)), null, null, 'STORY-113 AC3 the service role cannot either');
reset role;
select throws_ok(format($$update public.lab_values set verification_status = 'pending' where id = %L$$, pg_temp.vid(6)), null, null, 'STORY-113 AC3 nor the table owner');
select is(pg_temp.val(6), 'confirmed|1820|1820', 'STORY-113 AC3 the value is still confirmed');
select is(pg_temp.correct('a1', 6, 1, '182', null), 'reason_required', 'STORY-113 AC3 and still needs a reason');

-- ---------- AC4: both or neither
create function public.zz_history_fails() returns trigger language plpgsql as $f$ begin raise exception 'history_write_failed'; end $f$;
select is(pg_temp.run($q$create trigger zz_history_fails before insert on public.change_history for each row execute function public.zz_history_fails()$q$), 'ok', 'STORY-113 AC4 (setup) the history write is made to fail');
select is(pg_temp.correct('a1', 6, 1, '182', 'read_wrong'), 'history_write_failed', 'STORY-113 AC4 when the entry cannot be stored the call fails');
select is(pg_temp.val(6), 'confirmed|1820|1820', 'STORY-113 AC4 and the value is not changed');
select is(pg_temp.patch('a2', 9, $$value_original = '182', value_normalised = 182, verification_status = 'confirmed'$$), 'history_write_failed', 'STORY-113 AC4 the same for a change that needs no reason');
select is(pg_temp.run('drop trigger zz_history_fails on public.change_history'), 'ok', 'STORY-113 AC4 (cleanup)');

-- ---------- R3, R6: a report
select is(pg_temp.delrep('a2', 'd3', null), 'reason_required', 'STORY-113 R3 moving a report to Trash needs a reason');
select is(pg_temp.delrep('a2', 'd3', 'read_wrong'), 'invalid_reason', 'STORY-113 R3 a value code is not a report code');
select is(pg_temp.delrep('a2', 'd3', 'other', 'ab'), 'invalid_reason', 'STORY-113 R3 too short');
select is(pg_temp.delrep('a2', 'd3', 'other', 'CanaryReason two'), 'ok', 'STORY-113 R3 with a reason it moves');
select is(pg_temp.q(format('select (deleted_at is not null and deleted_by = %L) from public.documents where id = %L', pg_temp.id('a2'), pg_temp.id('d3'))), 'true', 'STORY-113 R3 the report is in Trash, by the caller');
select is(pg_temp.doc_entries('d3', 'delete_report'), '1', 'STORY-113 AC1 one entry for the report');
select is(pg_temp.q($$select count(*) from public.change_history where action = 'correct_reading' and reason_code is null and actor_account_id is null$$), '0', 'STORY-113 AC13 the "source deleted" mark writes no entry');
select is(pg_temp.q(format($$select reason from public.change_history where document_id = %L and action = 'delete_report'$$, pg_temp.id('d3'))), 'CanaryReason two', 'STORY-113 AC1 with the typed words');
select is(pg_temp.call('a1', format('update public.documents set deleted_at = null where id = %L', pg_temp.id('d3'))), 'ok', 'STORY-113 R6 restoring asks no reason');
select is(pg_temp.doc_entries('d3', 'restore_report'), '1', 'STORY-113 R6 and is recorded');

-- ---------- AC10: neither text is anywhere else
select is(pg_temp.q($$select count(*) from public.activity_log a where to_jsonb(a)::text ~* 'CanaryReason|1820|98765'$$), '0', 'STORY-113 AC10 nothing of the reason or the value in Activity');
select pg_temp.mk(10, 'd1');
truncate refusals;
insert into refusals values
  ('refused reason', pg_temp.correct('a2', 10, 0, '98765', 'other', E'CanaryReason\n')),
  ('value too large', pg_temp.correct('a2', 10, 0, '9876500000000000', 'other', 'CanaryReason')),
  ('stale screen', pg_temp.correct('a2', 10, 7, '98765', 'other', 'CanaryReason')),
  ('viewer', pg_temp.correct('a4', 10, 0, '98765', 'other', 'CanaryReason'));
select ok(got in ('invalid_reason', 'invalid_value', 'changed_meanwhile', 'not_allowed'), 'STORY-113 AC10 ' || label || ': the message is a fixed word with no value or reason (got ' || got || ')') from refusals;

-- ---------- AC12, AC13: the entries outlive the report
select is(pg_temp.delrep('a1', 'd3', 'mistake'), 'ok', 'STORY-113 AC12 (setup) the report goes to Trash');
update public.documents set deleted_at = now() - interval '31 days' where id = pg_temp.id('d3');
create temp table n_before as select pg_temp.q('select count(*) from public.change_history') as n;
select is(pg_temp.purge_job('d3'), 'true', 'STORY-113 AC12 (setup) purged');
select is(pg_temp.q('select count(*) from public.change_history'), (select n from n_before), 'STORY-113 AC12, AC13 the purge removes no entry and writes none');
select matches(pg_temp.q(format($$select before::text from public.change_history where document_id = %L and action = 'delete_report' limit 1$$, pg_temp.id('d3'))), 'lab_report', 'STORY-113 AC12 the entry still holds the type');
select matches(pg_temp.q(format($$select before::text from public.change_history where document_id = %L and action = 'delete_report' limit 1$$, pg_temp.id('d3'))), '2026-01-15', 'STORY-113 AC12 and the date');

-- ---------- AC14: the administrator erases an entry
create temp table e1 as select pg_temp.q(format('select id from public.change_history where lab_value_id = %L limit 1', pg_temp.vid(1))) as id;
select isnt(pg_temp.call('a1', format($$select public.erase_change_entry(%L::uuid, 'wrong_person')$$, (select id from e1))), 'ok', 'STORY-113 AC14 the family owner cannot erase');
select lives_ok(format($$set local role service_role; select public.erase_change_entry(%L::uuid, 'wrong_person')$$, (select id from e1)), 'STORY-113 AC14 the service role can');
reset role;
select is(pg_temp.q(format($$select (before is null and after is null and reason is null and reason_code is null and actor_account_id is not null and at is not null and action is not null and erased_at is not null)
    from public.change_history where id = %L$$, (select id from e1))), 'true', 'STORY-113 AC14 content and reason are gone; who, when and kind stay');

select * from finish();
rollback;
