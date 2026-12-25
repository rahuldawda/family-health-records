-- STORY-013 AC-6 (chart data: only auto_accepted and confirmed values) and the security cases of docs/security/S5-B6-plan.md section 4 (slice 5, PR S5-B6).
-- Contract: public.chart_values(p_profile uuid, p_markers text[] default null), SECURITY INVOKER, called as `authenticated`. Seeded inside the test; the shared fixtures are not edited.
-- Team lead decision D1 (21 Dec 2026): a profile without live consent returns nothing for every caller, the owner and the creator too.
-- Document D_M_M (d1, P_M, by M) holds: g1 confirmed LDL, g2 auto_accepted LDL, g3 pending HDL, g4 rejected HDL, g5 confirmed LDL (same day as g1), g6 confirmed Hb.
begin;
select plan(65);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql

delete from public.lab_values where document_id is not null or profile_id is not null;
insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, marker_code, value_original, unit_original, value_normalised, unit_normalised, ref_range_text, ref_low, ref_high, flag, confidence,
                               origin, verification_status, verified_by, verified_at, taken_on, source_summary) values
  ('00000000-0000-0000-0000-00000000c0a1', pg_temp.id('d1'), pg_temp.id('c3'), 1, 'CANARY-RAW LDL 187', '13457-7', '187', 'mg/dL', 187, 'mg/dL', '< 100', null, 100, 'H', 0.97, 'parser', 'confirmed', pg_temp.id('a1'), '2026-12-02 10:00:00+00', '2026-11-20', '{"note":"CANARY-SUMMARY"}'),
  ('00000000-0000-0000-0000-00000000c0a2', pg_temp.id('d1'), pg_temp.id('c3'), 1, 'LDL 150', '13457-7', '150', 'mg/dL', 150, 'mg/dL', '< 100', null, 100, null, 0.99, 'parser', 'auto_accepted', null, null, '2026-05-01', null),
  ('00000000-0000-0000-0000-00000000c0a3', pg_temp.id('d1'), pg_temp.id('c3'), 1, 'HDL 45', '2085-9', '45', 'mg/dL', 45, 'mg/dL', '> 40', 40, null, null, 0.55, 'parser', 'pending', null, null, '2026-11-20', null),
  ('00000000-0000-0000-0000-00000000c0a4', pg_temp.id('d1'), pg_temp.id('c3'), 1, 'noise', '2085-9', '9', 'mg/dL', 9, 'mg/dL', null, null, null, null, 0.2, 'parser', 'rejected', pg_temp.id('a1'), '2026-12-02 10:00:00+00', '2026-11-20', null),
  ('00000000-0000-0000-0000-00000000c0a5', pg_temp.id('d1'), pg_temp.id('c3'), 1, 'LDL 190', '13457-7', '190', 'mg/dL', 190, 'mg/dL', '< 100', null, 100, 'H', 0.97, 'parser', 'confirmed', pg_temp.id('a1'), '2026-12-02 10:00:00+00', '2026-11-20', null),
  ('00000000-0000-0000-0000-00000000c0a6', pg_temp.id('d1'), pg_temp.id('c3'), 1, 'Hb 13.1', '718-7', '13.1', 'g/dL', 13.1, 'g/dL', '12 - 16', 12, 16, null, 0.98, 'parser', 'confirmed', pg_temp.id('a1'), '2026-12-02 10:00:00+00', '2026-11-20', null);
-- one confirmed value on every other profile, on a ready document of that profile (P_O has d? none: use the profile only, document_id null, as a purged one)
insert into public.lab_values (id, document_id, profile_id, raw_text, marker_code, value_normalised, unit_normalised, verification_status, verified_by, verified_at, taken_on, source_deleted)
  select ('00000000-0000-0000-0000-00000000c1' || substr(p.id::text, 35, 2))::uuid, null, p.id, 'Synthetic', '13457-7', 100, 'mg/dL', 'confirmed', pg_temp.id('a1'), '2026-12-02 10:00:00+00', '2026-11-01', true
    from public.profiles p;
delete from public.activity_log;

-- number of rows chart_values gives to an account for a profile, or the SQLSTATE of an error (as the signed-in account, never the service role)
create function pg_temp.cv(p_acct text, p_profile uuid, p_markers text[] default null) returns text language plpgsql as $f$
declare n int; s text;
begin
  perform pg_temp.act(pg_temp.id(p_acct));
  select count(*)::int into n from public.chart_values(p_profile, p_markers);
  reset role; perform set_config('request.jwt.claims', '', true);
  return n::text;
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; perform set_config('request.jwt.claims', '', true); return s;
end $f$;
-- the message of the error, as the account
create function pg_temp.cverr(p_acct text, p_markers text[]) returns text language plpgsql as $f$
declare m text;
begin
  perform pg_temp.act(pg_temp.id(p_acct));
  perform count(*) from public.chart_values(pg_temp.id('c3'), p_markers);
  reset role; perform set_config('request.jwt.claims', '', true);
  return 'no error';
exception when others then get stacked diagnostics m = message_text; reset role; perform set_config('request.jwt.claims', '', true); return m;
end $f$;
-- ids of the rows the account gets, as one sorted text
create function pg_temp.cvids(p_acct text, p_profile uuid) returns text language plpgsql as $f$
declare r text;
begin
  perform pg_temp.act(pg_temp.id(p_acct));
  select string_agg(right(id::text, 4), ',' order by id) into r from public.chart_values(p_profile);
  reset role; perform set_config('request.jwt.claims', '', true);
  return coalesce(r, 'none');
end $f$;
create function pg_temp.cvflags(p_acct text, p_id text) returns text language plpgsql as $f$
declare r text;
begin
  perform pg_temp.act(pg_temp.id(p_acct));
  select concat_ws('|', verification_status, source_deleted::text) into r from public.chart_values(pg_temp.id('c3')) where id = ('00000000-0000-0000-0000-00000000c0' || p_id)::uuid;
  reset role; perform set_config('request.jwt.claims', '', true);
  return coalesce(r, 'absent');
end $f$;

-- ---------- (1) status: AC-6
select is(pg_temp.cvids('a1', pg_temp.id('c3')) , 'c0a1,c0a2,c0a5,c0a6,c1c3', 'STORY-013 AC-6 the owner gets exactly the confirmed and auto_accepted values (and the purged-document value) of P_M');
select is(pg_temp.cvids('a2', pg_temp.id('c3')) , 'c0a1,c0a2,c0a5,c0a6,c1c3', 'STORY-013 AC-6 the caregiver gets the same');
select is(pg_temp.cvids('a3', pg_temp.id('c3')) , 'c0a1,c0a2,c0a5,c0a6,c1c3', 'STORY-013 AC-6 the member gets the same');
select is(pg_temp.cvids('a4', pg_temp.id('c3')) , 'c0a1,c0a2,c0a5,c0a6,c1c3', 'STORY-013 AC-6 the viewer gets the same');
select is(pg_temp.cvflags('a3', 'a3'), 'absent', 'STORY-013 AC-6 a pending value is not returned');
select is(pg_temp.cvflags('a3', 'a4'), 'absent', 'STORY-013 AC-6 a rejected value is not returned');
update public.lab_values set verification_status = 'confirmed', verified_by = pg_temp.id('a1'), verified_at = now() where id = '00000000-0000-0000-0000-00000000c0a3';
update public.lab_values set verification_status = 'rejected', verified_by = pg_temp.id('a1'), verified_at = now() where id = '00000000-0000-0000-0000-00000000c0a2';
select is(pg_temp.cvflags('a3', 'a3'), 'confirmed|false', 'STORY-013 AC-6 a pending value confirmed in the same transaction appears');
select is(pg_temp.cvflags('a3', 'a2'), 'absent', 'STORY-013 AC-6 an auto_accepted value rejected in the same transaction disappears');
update public.lab_values set verification_status = 'auto_accepted', verified_by = null, verified_at = null where id = '00000000-0000-0000-0000-00000000c0a2';
alter table public.lab_values disable trigger lab_values_never_back_to_pending; -- STORY-113 AC3: a test reset
update public.lab_values set verification_status = 'pending', verified_by = null, verified_at = null where id = '00000000-0000-0000-0000-00000000c0a3';
alter table public.lab_values enable trigger lab_values_never_back_to_pending;
-- two values of one marker on one day both come back
select is(pg_temp.cv('a3', pg_temp.id('c3'), array['13457-7']), '4', 'STORY-013 AC-6 two LDL values of the same day both come back (g1 and g5, with the older g2 and the purged-document value)');

-- ---------- (2) shape
select is((select prosecdef from pg_proc where oid = 'public.chart_values(uuid,text[])'::regprocedure), false, 'STORY-013 shape: chart_values is SECURITY INVOKER');
select ok((select proconfig::text[] @> array['search_path=""'] from pg_proc where oid = 'public.chart_values(uuid,text[])'::regprocedure), 'STORY-013 shape: chart_values has an empty search_path');
select is((select provolatile from pg_proc where oid = 'public.chart_values(uuid,text[])'::regprocedure), 's', 'STORY-013 shape: chart_values is stable');
select is((select prosecdef from pg_proc where oid = 'app.profile_records_live(uuid)'::regprocedure), true, 'STORY-013 shape: profile_records_live is SECURITY DEFINER');
select ok((select proconfig::text[] @> array['search_path=""'] from pg_proc where oid = 'app.profile_records_live(uuid)'::regprocedure), 'STORY-013 shape: profile_records_live has an empty search_path');
select is((select count(*)::int from pg_matviews where definition ~* '(lab_values|documents|document_pages)'), 0, 'STORY-013 shape: no materialized view reads lab_values, documents or document_pages');
select is((select count(*)::int from pg_views v join pg_class c on c.relname = v.viewname and c.relnamespace = 'public'::regnamespace
            where v.schemaname = 'public' and v.definition ~* '(lab_values|documents|document_pages)' and not coalesce(c.reloptions::text[] @> array['security_invoker=true'], false)), 0,
          'STORY-013 shape: every public view over those tables is security_invoker');
select is((select array_agg(n order by o) from (select unnest(proargnames) n, generate_subscripts(proargnames, 1) o from pg_proc where oid = 'public.chart_values(uuid,text[])'::regprocedure) x
            where o > 2),
          array['id','profile_id','document_id','page_no','marker_code','value_normalised','unit_normalised','value_original','unit_original','ref_low','ref_high','ref_range_text','flag','taken_on','verification_status','source_deleted'],
          'STORY-013 shape: the result columns are exactly the list (no raw_text, source_summary, bbox, confidence, origin, verified_by, verified_at)');
select is(has_table_privilege('authenticated', 'public.lab_values', 'insert,select') and not has_table_privilege('authenticated', 'public.lab_values', 'update,delete,truncate'), true,
          'STORY-013 privileges: no client write privilege on lab_values changed');

-- ---------- (3) privileges
select is(has_function_privilege('anon', 'public.chart_values(uuid,text[])', 'execute'), false, 'STORY-013 privileges: anon has no EXECUTE on chart_values');
select is(has_function_privilege('authenticated', 'public.chart_values(uuid,text[])', 'execute'), true, 'STORY-013 privileges: authenticated has EXECUTE on chart_values');
select is(has_function_privilege('anon', 'app.profile_records_live(uuid)', 'execute'), false, 'STORY-013 privileges: anon has no EXECUTE on profile_records_live');
select is(has_function_privilege('authenticated', 'app.profile_records_live(uuid)', 'execute'), true, 'STORY-013 privileges: authenticated has EXECUTE on profile_records_live');
create function pg_temp.as_anon(q text) returns text language plpgsql as $f$
declare s text;
begin set local role anon; execute q; reset role; return 'ok'; exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return s; end $f$;
select is(pg_temp.as_anon('select count(*) from public.chart_values(''00000000-0000-0000-0000-0000000000c3'')'), '42501', 'STORY-013 privileges: anon calling chart_values gets 42501');

-- ---------- (4) matrix: every role views every visible profile (STORY-058 cells 1-4)
select is(pg_temp.cv('a1', pg_temp.id('c1')), '1', 'STORY-013 cell 1 owner gets rows for P_O');
select is(pg_temp.cv('a2', pg_temp.id('c1')), '1', 'STORY-013 cell 2 caregiver gets rows for P_O');
select is(pg_temp.cv('a3', pg_temp.id('c1')), '1', 'STORY-013 cell 3 member gets rows for P_O');
select is(pg_temp.cv('a4', pg_temp.id('c1')), '1', 'STORY-013 cell 4 viewer gets rows for P_O');
select is((select string_agg(pg_temp.cv(a, pg_temp.id(c)), ',' order by a, c) from unnest(array['a1','a2','a3','a4']) a, unnest(array['c1','c2','c3','c4','c7','ca']) c where c <> 'c3'), '1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1',
          'STORY-013 cells 1-4 O, C, M and V each get rows for P_O, P_C, P_V, P_X and P_K2 (P_M above)');

-- ---------- (5) cross-group: nothing, and no error
select is((select string_agg(pg_temp.cv(a, pg_temp.id('c5')), ',' order by a) from unnest(array['a1','a2','a3','a4']) a), '0,0,0,0', 'STORY-013 cell 6 O, C, M and V get 0 rows for P_O2 of the other family');
select is((select string_agg(pg_temp.cv(a, pg_temp.id(c)), ',' order by a, c) from unnest(array['a5','a6']) a, unnest(array['c7','c8','c9','ca']) c), '0,0,0,0,0,0,0,0', 'STORY-013 cells 7-10 O2 and M2 get 0 rows for P_X, P_Y, P_K and P_K2, and no error');
select is(pg_temp.cv('a3', gen_random_uuid()), '0', 'STORY-013 a random uuid gives 0 rows, no error');
select is(pg_temp.cv('a3', null), '0', 'STORY-013 a null profile gives 0 rows, no error');

-- ---------- (6) hidden profiles (D1)
select is((select string_agg(pg_temp.cv(a, pg_temp.id(c)), ',' order by a, c) from unnest(array['a1','a2','a3','a4']) a, unnest(array['c8','c9']) c), '0,0,0,0,0,0,0,0',
          'STORY-013 D1 P_Y (withdrawn) and P_K (waiting) give 0 rows to M and V and to O and C (the owner and the creator too)');
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at) values
  (pg_temp.id('a2'), pg_temp.id('c8'), 'managed_adult', 'caregiver_on_behalf', 'managed-7fd51e33', 'oral', '2026-12-10 10:00:00+00');
select is((select string_agg(pg_temp.cv(a, pg_temp.id('c8')), ',' order by a) from unnest(array['a1','a2','a3','a4']) a), '1,1,1,1', 'STORY-013 D1 cell 16 P_Y with a live managed_adult record: all four now get its rows');
select is(pg_temp.cv('a1', pg_temp.id('c9')), '0', 'STORY-013 D1 P_K is still waiting for approval: 0 rows');

-- ---------- (7) removed member
delete from public.memberships where account_id = pg_temp.id('a3');
select is((select string_agg(pg_temp.cv('a3', pg_temp.id(c)), ',' order by c) from unnest(array['c1','c2','c3','c4','c7','ca']) c), '0,0,0,0,0,0', 'STORY-013 cell 12 a removed member gets 0 rows for every profile');

-- ---------- (12) role change (M's membership is gone, so use V and C)
update public.memberships set role = 'viewer' where account_id = pg_temp.id('a2');
select is(pg_temp.cv('a2', pg_temp.id('c1')), '1', 'STORY-013 a caregiver changed to viewer still reads (viewers may view)');
delete from public.memberships where account_id = pg_temp.id('a2');
select is(pg_temp.cv('a2', pg_temp.id('c1')), '0', 'STORY-013 a caregiver whose membership ended gets 0 rows on the next statement');

-- ---------- (8) trash, (9) purge, (10) unfinished upload: on D_M_M, read by the owner and the viewer
select is(pg_temp.cvflags('a1', 'a1'), 'confirmed|false', 'STORY-013 setup: before the trash the confirmed value is not source deleted');
select is(pg_temp.as_upd('a1', $$update public.documents set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d1'$$), 'rows:1', 'STORY-013 setup: the owner moves D_M_M to the trash');
select is((select string_agg(pg_temp.cvflags(a, 'a1') || '/' || pg_temp.cvflags(a, 'a2'), ',' order by a) from unnest(array['a1','a4']) a), 'confirmed|true/auto_accepted|true,confirmed|true/auto_accepted|true',
          'STORY-083 AC1 the trashed document''s confirmed and auto_accepted values come back with source_deleted true (owner and viewer)');
select is(pg_temp.cvflags('a1', 'a3'), 'absent', 'STORY-083 AC1 the pending value of the trashed document is not returned');
select is(pg_temp.as_upd('a1', $$update public.documents set deleted_at = null where id = '00000000-0000-0000-0000-0000000000d1'$$), 'rows:1', 'STORY-013 setup: the owner restores D_M_M');
select is(pg_temp.cvflags('a1', 'a1') || '/' || pg_temp.cvflags('a1', 'a2'), 'confirmed|false/auto_accepted|false', 'STORY-083 AC2 restored: the flag is false again');
-- purge: the document is gone, the kept values have no page link and are labelled
update public.lab_values set document_id = null, page_no = null, source_deleted = true where id in ('00000000-0000-0000-0000-00000000c0a1', '00000000-0000-0000-0000-00000000c0a2');
select is(pg_temp.cvflags('a1', 'a1'), 'confirmed|true', 'STORY-083 AC8 a confirmed value of a purged document comes back, source deleted');
select is(pg_temp.cvflags('a4', 'a2'), 'auto_accepted|true', 'STORY-083 AC8 an auto_accepted value of a purged document comes back with both flags');
-- unfinished upload
update public.documents set status = 'uploading' where id = pg_temp.id('d1');
select is(pg_temp.cvflags('a1', 'a5'), 'absent', 'STORY-013 AC-6 a value on an uploading document is not returned');
update public.documents set status = 'purging' where id = pg_temp.id('d1');
select is(pg_temp.cvflags('a1', 'a5'), 'confirmed|false', 'STORY-013 AC-6 a value on a document the purge job has claimed is still returned');
update public.documents set status = 'ready' where id = pg_temp.id('d1');

-- ---------- (11) markers
select is(pg_temp.cv('a1', pg_temp.id('c3'), array['718-7']), '1', 'STORY-013 markers: a list returns only those markers');
select is(pg_temp.cv('a1', pg_temp.id('c3'), array['718-7', '13457-7']), '5', 'STORY-013 markers: two markers');
select is(pg_temp.cv('a1', pg_temp.id('c3'), array['no-such-marker']), '0', 'STORY-013 markers: an unknown marker gives 0 rows, no error');
select is(pg_temp.cverr('a1', array_fill('x'::text, array[11])), 'invalid_markers', 'STORY-013 markers: one entry over the maximum (8) raises invalid_markers exactly');
select is(pg_temp.cverr('a1', array[''])           , 'invalid_markers', 'STORY-013 markers: an empty string raises invalid_markers exactly');
select is(pg_temp.cverr('a1', array[repeat('m', 101)]), 'invalid_markers', 'STORY-013 markers: a 101-character entry raises invalid_markers exactly');
select is(pg_temp.cverr('a1', array['CANARY-MARKER', '']), 'invalid_markers', 'STORY-013 markers: an entry CANARY-MARKER beside a bad one is not echoed');
select is(pg_temp.cverr('a1', array['CANARY-MARKER', null]), 'invalid_markers', 'STORY-013 markers: a null entry raises invalid_markers, no canary text');
select is(pg_temp.cverr('a1', '{}'::text[]), 'invalid_markers', 'STORY-013 markers: an empty list raises invalid_markers');
select is(pg_temp.cverr('a1', array_fill('CANARY-MARKER'::text, array[11])), 'invalid_markers', 'STORY-013 markers: 11 canary entries raise exactly invalid_markers (no canary text)');
select is(pg_temp.cverr('a1', array['13457-7']), 'no error', 'STORY-013 markers: one good entry raises nothing');
-- the error is raised before any lookup: also for a profile of another family
select is(pg_temp.cverr('a5', array['']), 'invalid_markers', 'STORY-013 markers: the check does not depend on the profile');

-- ---------- the helper
select is((select pg_temp.cv('a1', pg_temp.id('c3'))::int > 0), true, 'STORY-013 setup: chart_values still answers for the owner');
select pg_temp.act(pg_temp.id('a5'));
select is((select app.profile_records_live(pg_temp.id('c1'))), false, 'STORY-013 helper: another family''s profile answers false');
select is((select app.profile_records_live(gen_random_uuid())), false, 'STORY-013 helper: a missing profile answers false, no error');
select is((select app.profile_records_live(null)), false, 'STORY-013 helper: null answers false');
select is((select app.profile_records_live(pg_temp.id('c5'))), true, 'STORY-013 helper: the caller''s own profile answers true');
reset role;
select * from finish();
rollback;
