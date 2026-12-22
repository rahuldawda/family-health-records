-- STORY-026 states of the Trends tab (slice 5 fixes, S5-B7 backend): public.trends_counts(p_profile) gives counts only, per marker, through the caller's RLS.
-- Seeded inside the test; shared fixtures are not edited. P_M (c3): document d1 (ready) holds LDL confirmed x2, LDL auto_accepted x1, HDL pending x2, HDL rejected x1, an unmatched pending x1.
-- d2 (P_M, trashed) and d4 (P_M, uploading) each hold a pending LDL that must not be counted. P_O2's profile c5 belongs to the other family.
begin;
select plan(34);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql

delete from public.lab_values;
insert into public.lab_values (document_id, profile_id, page_no, raw_text, marker_code, value_original, unit_original, value_normalised, unit_normalised, origin, verification_status, verified_by, verified_at, taken_on) values
  (pg_temp.id('d1'), pg_temp.id('c3'), 1, 'CANARY-RAW 1', '13457-7', 'CANARY-187', 'mg/dL', 187, 'mg/dL', 'parser', 'confirmed', pg_temp.id('a1'), now(), '2026-11-20'),
  (pg_temp.id('d1'), pg_temp.id('c3'), 1, 'CANARY-RAW 2', '13457-7', '150', 'mg/dL', 150, 'mg/dL', 'parser', 'confirmed', pg_temp.id('a1'), now(), '2026-05-01'),
  (pg_temp.id('d1'), pg_temp.id('c3'), 1, 'CANARY-RAW 3', '13457-7', '140', 'mg/dL', 140, 'mg/dL', 'parser', 'auto_accepted', null, null, '2026-04-01'),
  (pg_temp.id('d1'), pg_temp.id('c3'), 1, 'CANARY-RAW 4', '2085-9', '45', 'mg/dL', 45, 'mg/dL', 'parser', 'pending', null, null, '2026-11-20'),
  (pg_temp.id('d1'), pg_temp.id('c3'), 1, 'CANARY-RAW 5', '2085-9', '46', 'mg/dL', 46, 'mg/dL', 'parser', 'pending', null, null, '2026-11-20'),
  (pg_temp.id('d1'), pg_temp.id('c3'), 1, 'CANARY-RAW 6', '2085-9', '9', 'mg/dL', 9, 'mg/dL', 'parser', 'rejected', pg_temp.id('a1'), now(), '2026-11-20'),
  (pg_temp.id('d1'), pg_temp.id('c3'), 1, 'CANARY-RAW 7', null, 'x', null, null, null, 'parser', 'pending', null, null, null),
  (pg_temp.id('d2'), pg_temp.id('c3'), 1, 'CANARY-RAW 8', '13457-7', '99', 'mg/dL', 99, 'mg/dL', 'parser', 'pending', null, null, null),
  (pg_temp.id('d4'), pg_temp.id('c3'), 1, 'CANARY-RAW 9', '13457-7', '98', 'mg/dL', 98, 'mg/dL', 'parser', 'pending', null, null, null),
  (pg_temp.id('d6'), pg_temp.id('c5'), 1, 'CANARY-RAW 10', '13457-7', '97', 'mg/dL', 97, 'mg/dL', 'parser', 'pending', null, null, null);
update public.documents set deleted_at = now() where id = pg_temp.id('d2');
update public.documents set status = 'uploading' where id = pg_temp.id('d4');
delete from public.activity_log;

-- the rows the account gets for a profile, as one text, or the SQLSTATE of an error
create function pg_temp.tc(p_acct text, p_profile uuid) returns text language plpgsql as $f$
declare r text; s text;
begin
  perform pg_temp.act(pg_temp.id(p_acct));
  select coalesce(string_agg(concat_ws(':', coalesce(marker_code, '-'), confirmed_count, unverified_count, pending_count), ' ' order by marker_code nulls last), 'none') into r from public.trends_counts(p_profile);
  reset role; perform set_config('request.jwt.claims', '', true);
  return r;
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; perform set_config('request.jwt.claims', '', true); return s;
end $f$;

-- ---------- counts: confirmed, unverified (auto_accepted) and pending per marker; rejected, trashed and unfinished uploads never
select is(pg_temp.tc('a1', pg_temp.id('c3')), '13457-7:2:1:0 2085-9:0:0:2 -:0:0:1', 'STORY-026 counts per marker: confirmed, unverified, pending (rejected, trashed and uploading documents leave none)');
-- ---------- role visibility: every role of the family reads the same counts of every visible profile
select is(pg_temp.tc('a2', pg_temp.id('c3')), '13457-7:2:1:0 2085-9:0:0:2 -:0:0:1', 'STORY-026 the caregiver gets the same counts');
select is(pg_temp.tc('a3', pg_temp.id('c3')), '13457-7:2:1:0 2085-9:0:0:2 -:0:0:1', 'STORY-026 the member gets the same counts');
select is(pg_temp.tc('a4', pg_temp.id('c3')), '13457-7:2:1:0 2085-9:0:0:2 -:0:0:1', 'STORY-026 the viewer gets the same counts');
select is(pg_temp.tc('a3', pg_temp.id('c1')), '-:0:0:0', 'STORY-026 a profile with a report and no values gives one zero row (it carries the report count)');
-- ---------- other family
select is(pg_temp.tc('a1', pg_temp.id('c5')), 'none', 'STORY-026 the owner of family 1 gets nothing for family 2''s profile');
select is(pg_temp.tc('a3', pg_temp.id('c5')), 'none', 'STORY-026 the member of family 1 gets nothing for family 2''s profile');
select is(pg_temp.tc('a5', pg_temp.id('c3')), 'none', 'STORY-026 the owner of family 2 gets nothing for family 1''s profile');
select is(pg_temp.tc('a5', pg_temp.id('c5')), '13457-7:0:0:1', 'STORY-026 control: the owner of family 2 gets the counts of the own profile');
select is(pg_temp.tc('a3', gen_random_uuid()), 'none', 'STORY-026 a random uuid gives no rows, no error');
select is(pg_temp.tc('a3', null), 'none', 'STORY-026 a null profile gives no rows, no error');
-- ---------- no consent gives nothing, the owner and the creator too
update public.lab_values set profile_id = pg_temp.id('c8'), document_id = pg_temp.id('d1') where raw_text = 'CANARY-RAW 4';
select is((select string_agg(pg_temp.tc(a, pg_temp.id('c8')), ',' order by a) from unnest(array['a1', 'a2', 'a3', 'a4']) a), 'none,none,none,none', 'STORY-026 P_Y (consent withdrawn) gives nothing to every role, the owner too');
select is(pg_temp.tc('a1', pg_temp.id('c9')), 'none', 'STORY-026 P_K (child waiting for approval) gives nothing');
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at) values
  (pg_temp.id('a2'), pg_temp.id('c8'), 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb', 'oral', '2026-12-10 10:00:00+00');
select isnt(pg_temp.tc('a1', pg_temp.id('c8')), 'none', 'STORY-026 control: with a live record the same profile answers');
-- ---------- the report count: ready, non-trashed documents of the person, the same number on every row
create function pg_temp.rc(p_acct text, p_profile uuid) returns text language plpgsql as $f$
declare r text;
begin
  perform pg_temp.act(pg_temp.id(p_acct));
  select coalesce(string_agg(distinct report_count::text, ',') || '/' || count(*), 'none') into r from public.trends_counts(p_profile);
  reset role; perform set_config('request.jwt.claims', '', true); return r;
end $f$;
-- P_M has d1 (ready) and d2 (in the trash); P_X has d3 (ready) and d4 (made uploading here); P_Y has d7, P_K d8 (no live consent)
select is(pg_temp.rc('a1', pg_temp.id('c3')), '1/3', 'STORY-026 report_count: one ready, non-trashed document of P_M (the trashed one is not counted), on all three rows');
select is(pg_temp.rc('a2', pg_temp.id('c3')), '1/3', 'STORY-026 report_count: the caregiver sees the same count');
select is(pg_temp.rc('a3', pg_temp.id('c3')), '1/3', 'STORY-026 report_count: the member sees the same count');
select is(pg_temp.rc('a4', pg_temp.id('c3')), '1/3', 'STORY-026 report_count: the viewer sees the same count');
select is(pg_temp.rc('a5', pg_temp.id('c3')), 'none', 'STORY-026 report_count: nothing for another family''s profile');
update public.documents set status = 'uploading' where id = pg_temp.id('d4');
select is(pg_temp.rc('a1', pg_temp.id('c7')), '1/1', 'STORY-026 report_count: reports but no values give one row with the count and zero value counts; an uploading document is not counted');
select is(pg_temp.rc('a1', pg_temp.id('c9')), 'none', 'STORY-026 report_count: nothing for P_K without live consent, although it has a document');
update public.documents set deleted_at = null, status = 'uploading' where id = pg_temp.id('d2');
select is(pg_temp.rc('a1', pg_temp.id('c3')), '1/3', 'STORY-026 report_count: a document of P_M that is still uploading is not counted');
update public.documents set status = 'ready' where id = pg_temp.id('d2');
select is(pg_temp.rc('a1', pg_temp.id('c3')), '2/3', 'STORY-026 report_count: out of the trash and ready, it counts');

-- ---------- counts only
select is((select array_agg(n order by o) from (select unnest(proargnames) n, generate_subscripts(proargnames, 1) o from pg_proc where oid = 'public.trends_counts(uuid)'::regprocedure) x where o > 1),
          array['marker_code', 'confirmed_count', 'unverified_count', 'pending_count', 'report_count'], 'STORY-026 counts only: the result columns are the marker code and four counts');
select is((select string_agg(format_type(t, null), ',') from (select unnest(proallargtypes) t from pg_proc where oid = 'public.trends_counts(uuid)'::regprocedure) x offset 0), 'uuid,text,integer,integer,integer,integer', 'STORY-026 counts only: the column types are text and integers');
delete from public.activity_log;
create function pg_temp.as_text(p_acct text) returns text language plpgsql as $f$
declare r text;
begin
  perform pg_temp.act(pg_temp.id(p_acct));
  select string_agg(t::text, ' ') into r from public.trends_counts(pg_temp.id('c3')) t;
  reset role; perform set_config('request.jwt.claims', '', true); return r;
end $f$;
select is(pg_temp.as_text('a1') ~ 'CANARY', false, 'STORY-026 counts only: no value text, raw text or canary in the answer');
-- ---------- shape and POST
select is((select prosecdef from pg_proc where oid = 'public.trends_counts(uuid)'::regprocedure), false, 'STORY-026 shape: SECURITY INVOKER');
select ok((select proconfig::text[] @> array['search_path=""'] from pg_proc where oid = 'public.trends_counts(uuid)'::regprocedure), 'STORY-026 shape: empty search_path');
select is((select provolatile from pg_proc where oid = 'public.trends_counts(uuid)'::regprocedure), 's', 'STORY-026 shape: stable, an RPC like chart_values (the client calls it by POST; PostgREST cannot enforce POST for a stable function)');
select is(has_function_privilege('anon', 'public.trends_counts(uuid)', 'execute'), false, 'STORY-026 privileges: anon has no EXECUTE');
select is(has_function_privilege('authenticated', 'public.trends_counts(uuid)', 'execute'), true, 'STORY-026 privileges: authenticated has EXECUTE');
create function pg_temp.as_anon(q text) returns text language plpgsql as $f$
declare s text;
begin set local role anon; execute q; reset role; return 'ok'; exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return s; end $f$;
select is(pg_temp.as_anon('select count(*) from public.trends_counts(''00000000-0000-0000-0000-0000000000c3'')'), '42501', 'STORY-026 privileges: anon gets 42501');
select is((select count(*)::int from public.activity_log), 0, 'STORY-026 a read writes no log entry');

update public.documents set deleted_at = now() where profile_id = pg_temp.id('c3');
delete from public.lab_values where profile_id = pg_temp.id('c3');
select is(pg_temp.rc('a1', pg_temp.id('c3')), 'none', 'STORY-026 report_count: no reports and no values give no rows (the client reads 0)');

select * from finish();
rollback;
