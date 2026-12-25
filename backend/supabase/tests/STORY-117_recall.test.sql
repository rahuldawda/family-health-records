-- STORY-117: the way back after a fault (migration 20261222111000). One test per limit of public.recall_auto_accepted. Synthetic data only.
begin;
select plan(29);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.v(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-00000000' || p)::uuid $f$;
update public.documents set doc_type = 'lab_report', doc_date = date '2026-03-12' where id in (pg_temp.id('d3'), pg_temp.id('d1'));

-- a value put in by the owner of the database (no caller): accepted at p_at
create function pg_temp.seed(p_val text, p_doc text, p_profile text, p_status text, p_at timestamptz, p_marker text default '13457-7') returns void language sql as $f$
  insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, marker_code, value_original, value_normalised, unit_original, unit_normalised, confidence, verification_status, taken_on)
  values (pg_temp.v(p_val), pg_temp.id(p_doc), pg_temp.id(p_profile), 1, 'CANARY-RAW', p_marker, '187', 187, 'mg/dL', 'mg/dL', 0.99, p_status, date '2026-03-12');
  update app.auto_accepted set accepted_at = p_at where lab_value_id = pg_temp.v(p_val);
$f$;
create function pg_temp.st(p_val text) returns text language sql as $f$ select verification_status from public.lab_values where id = pg_temp.v(p_val) $f$;
-- one signed-in statement: 'rows:n' or the refusal
create function pg_temp.as_upd(p_acct text, q text) returns text language plpgsql as $f$
declare r text; n bigint;
begin
  perform pg_temp.act(pg_temp.id(p_acct));
  begin execute q; get diagnostics n = row_count; r := 'rows:' || n;
  exception when others then r := sqlstate || ':' || sqlerrm; end;
  reset role; perform set_config('request.jwt.claims', '', true);
  return r;
end $f$;
-- a call as a role (with the signed-in account, when given): the count, or the refusal
create function pg_temp.recall(p_role text, p_from timestamptz, p_to timestamptz, p_marker text default null, p_acct text default null) returns text language plpgsql as $f$
declare r text;
begin
  perform set_config('request.jwt.claims', case when p_acct is null then '' else json_build_object('sub', pg_temp.id(p_acct), 'role', p_role)::text end, true);
  execute format('set local role %I', p_role);
  begin r := public.recall_auto_accepted(p_from, p_to, p_marker)::text;
  exception when others then r := sqlstate || ':' || sqlerrm; end;
  reset role; perform set_config('request.jwt.claims', '', true);
  return r;
end $f$;

select pg_temp.seed('a001', 'd3', 'c7', 'auto_accepted', '2026-12-26 10:00+00');
select pg_temp.seed('a002', 'd3', 'c7', 'auto_accepted', '2026-12-26 11:00+00', '2093-3');
select pg_temp.seed('a003', 'd3', 'c7', 'confirmed', '2026-12-26 10:00+00');
select pg_temp.seed('a004', 'd3', 'c7', 'rejected', '2026-12-26 10:00+00');
select pg_temp.seed('a005', 'd3', 'c7', 'auto_accepted', '2026-12-20 10:00+00');
select pg_temp.seed('a006', 'd3', 'c7', 'auto_accepted', '2026-12-28 00:00+00');
insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, verification_status)
  select pg_temp.v('a007'), d.id, d.profile_id, 1, 'CANARY-RAW', 'auto_accepted' from public.documents d where d.id = pg_temp.id('d1');
update app.auto_accepted set accepted_at = '2026-12-26 10:00+00' where lab_value_id = pg_temp.v('a007');
update public.documents set deleted_at = now() where id = pg_temp.id('d1'); -- in Trash

-- ---------- no client role, and nobody with a signed-in caller
select is(pg_temp.recall('anon', '2026-12-25+00', '2026-12-28+00'), '42501:permission denied for function recall_auto_accepted', 'STORY-117 recall: anon cannot call it');
select is(pg_temp.recall('authenticated', '2026-12-25+00', '2026-12-28+00', null, 'a1'), '42501:permission denied for function recall_auto_accepted', 'STORY-117 recall: a signed-in owner cannot call it');
select is(pg_temp.recall('postgres', '2026-12-25+00', '2026-12-28+00', null, 'a1'), '42501:not_allowed', 'STORY-117 recall: refused when a signed-in caller is named');
select is(pg_temp.recall('service_role', '2026-12-25+00', '2026-12-28+00'), '42501:permission denied for function recall_auto_accepted', 'STORY-117 recall: the server role (a server key) cannot call it');
select ok(not has_function_privilege('public', 'public.recall_auto_accepted(timestamptz, timestamptz, text)', 'execute'), 'STORY-117 recall: PUBLIC has no execute');
-- ---------- the period is required
select is(pg_temp.recall('postgres', null, '2026-12-28+00'), 'P0001:bad_request', 'STORY-117 recall: no start is refused');
select is(pg_temp.recall('postgres', '2026-12-25+00', null), 'P0001:bad_request', 'STORY-117 recall: no end is refused');
select is(pg_temp.recall('postgres', '-infinity', 'infinity'), 'P0001:bad_request', 'STORY-117 recall: an endless period is refused');
select is(pg_temp.recall('postgres', '2026-12-28+00', '2026-12-25+00'), 'P0001:bad_request', 'STORY-117 recall: a period backwards is refused');
select is((select count(*)::int from public.lab_values where verification_status = 'pending' and id::text like '%a00_'), 0, 'STORY-117 recall: a refused call moved nothing');
-- ---------- one test only
select is(pg_temp.recall('postgres', '2026-12-25+00', '2026-12-28+00', '2093-3'), '1', 'STORY-117 recall: with a marker, only that test; a count comes back');
select is(pg_temp.st('a002') || '|' || pg_temp.st('a001'), 'pending|auto_accepted', 'STORY-117 recall: the other test stays');
-- ---------- the whole period
select is(pg_temp.recall('postgres', '2026-12-25+00', '2026-12-28+00'), '1', 'STORY-117 recall: the accepted value of the period goes back');
select is(pg_temp.st('a001'), 'pending', 'STORY-117 recall: it is in Values to check');
select is(pg_temp.st('a003'), 'confirmed', 'STORY-117 recall: a value a person confirmed or changed is not touched');
select is(pg_temp.st('a004'), 'rejected', 'STORY-117 recall: a value a person set aside is not touched');
select is(pg_temp.st('a005') || '|' || pg_temp.st('a006'), 'auto_accepted|auto_accepted', 'STORY-117 recall: before the start and at the end stay (the end is not in the period)');
select is(pg_temp.st('a007'), 'auto_accepted', 'STORY-117 recall: a value of a report in Trash is not moved (a waiting one would be purged)');
select is((select value_original || ' ' || value_normalised || ' ' || taken_on || ' ' || version from public.lab_values where id = pg_temp.v('a001')), '187 187 2026-03-12 1', 'STORY-117 recall: nothing else of the value changes; the version rises');
-- ---------- the record
select is((select count(*)::int from public.change_history where action = 'recall_reading'), 2, 'STORY-117 recall: one history entry per value');
select is((select (before->>'verification_status') || '|' || (after->>'verification_status') || '|' || (after->>'value_original') || '|' || coalesce(actor_account_id::text, '-') || '|' || coalesce(reason_code, '-')
             from public.change_history where lab_value_id = pg_temp.v('a001')), 'auto_accepted|pending|187|-|-', 'STORY-117 recall: the entry says from, to and the value; no person, no reason');
select is(pg_temp.recall('postgres', '2026-12-25+00', '2026-12-28+00'), '0', 'STORY-117 recall: a second call finds nothing');
-- ---------- the way back stays shut for everything else
select throws_ok($$update public.lab_values set verification_status = 'pending' where id = pg_temp.v('a005')$$, '42501', 'invalid_transition', 'STORY-117 recall: by hand, even the database owner cannot move one back');
select set_config('app.recalling', 'on', true);
select throws_ok($$update public.lab_values set verification_status = 'pending' where id = pg_temp.v('a003')$$, '42501', 'invalid_transition', 'STORY-117 recall: a confirmed value cannot go back even with the setting');
select set_config('app.recalling', '', true);
select ok(not has_column_privilege('service_role', 'public.lab_values', 'verification_status', 'update') and not has_table_privilege('service_role', 'app.auto_accepted', 'insert, update, delete')
          and not has_table_privilege('authenticated', 'app.auto_accepted', 'select, insert, update, delete'), 'STORY-117 recall: no client and not the server role can write the status or the time itself');
-- ---------- a person then decides
update public.documents set status = 'ready' where id = pg_temp.id('d3');
select is(pg_temp.as_upd('a1', $$update public.lab_values set verification_status = 'confirmed' where id = '00000000-0000-0000-0000-00000000a001'$$), 'rows:1', 'STORY-117 recall: the owner can confirm a recalled value');

-- ---------- the time is the server's
update app.settings set auto_accept_enabled = true;
update public.documents set status = 'uploading' where id = pg_temp.id('d3');
insert into public.document_pages (document_id, page_no, text_source) values (pg_temp.id('d3'), 1, 'text_layer') on conflict do nothing;
select is(pg_temp.as_upd('a1', $$insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, marker_code, value_original, value_normalised, unit_normalised, confidence, verification_status)
  values ('00000000-0000-0000-0000-00000000a010', '00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic', '13457-7', '1', 1, 'mg/dL', 0.99, 'auto_accepted'),
         ('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic', '13457-7', '1', 1, 'mg/dL', 0.5, 'auto_accepted')$$), 'rows:2', 'STORY-117 recall setup: a client saves two values');
select ok((select accepted_at = now() from app.auto_accepted where lab_value_id = pg_temp.v('a010')), 'STORY-117 recall: an accepted value gets the server time');
select is((select count(*)::int from app.auto_accepted where lab_value_id = pg_temp.v('a011')), 0, 'STORY-117 recall: a value the gate held gets none');
select * from finish();
rollback;
