-- STORY-083 AC7 (slice 4, PR S4-10; TL-1 = A): confirmed and auto-accepted values on other people's profiles survive the deletion of the account that uploaded the document or confirmed the value.
-- The file is separate from STORY-083_source_deleted.test.sql (S4-8) on purpose. Needs public.purge_account (STORY-088_purge_account.test.sql has the contract).
-- Caregiver C (a2) uploaded D_X_C (d3) on P_X and D_M_C (d2) on P_M, confirmed one value and has one auto-accepted and one pending value beside it; d2 is in the Trash with a kept value ("source deleted").
begin;
select plan(18);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.svc(q text) returns text language plpgsql as $f$
declare r text; s text; m text;
begin set local role service_role; execute q into r; reset role; return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate, m = message_text; reset role; return 'err:' || s || ':' || m; end $f$;

delete from public.lab_values where document_id in (pg_temp.id('d2'), pg_temp.id('d3'));
insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, marker_code, value_original, unit_original, value_normalised, unit_normalised, confidence, origin, verification_status, verified_by, verified_at, taken_on, source_deleted) values
  ('00000000-0000-0000-0000-00000000b3a1', pg_temp.id('d3'), pg_temp.id('c7'), 1, 'Synthetic LDL 187', '13457-7', '187', 'mg/dL', 187, 'mg/dL', 0.97, 'parser', 'confirmed', pg_temp.id('a2'), '2026-12-02 10:00:00+00', '2026-11-20', false),
  ('00000000-0000-0000-0000-00000000b3a2', pg_temp.id('d3'), pg_temp.id('c7'), 1, 'Synthetic HDL 45', '2085-9', '45', 'mg/dL', 45, 'mg/dL', 0.99, 'parser', 'auto_accepted', null, null, '2026-11-20', false),
  ('00000000-0000-0000-0000-00000000b3a3', pg_temp.id('d3'), pg_temp.id('c7'), 1, 'Synthetic TG 210', '2571-8', '210', 'mg/dL', 210, 'mg/dL', 0.55, 'parser', 'pending', null, null, '2026-11-20', false),
  ('00000000-0000-0000-0000-00000000b3a4', pg_temp.id('d2'), pg_temp.id('c3'), 1, 'Synthetic Hb 13.1', '718-7', '13.1', 'g/dL', 13.1, 'g/dL', 0.98, 'parser', 'confirmed', pg_temp.id('a2'), '2026-12-02 10:00:00+00', '2026-11-20', false);
update public.documents set deleted_at = now() - interval '2 days', deleted_by = pg_temp.id('a2') where id = pg_temp.id('d2');
update public.lab_values set source_deleted = true where id = '00000000-0000-0000-0000-00000000b3a4';
insert into public.deletion_requests (account_id, requested_at, due_by, channel) values (pg_temp.id('a2'), now() - interval '8 days', now() + interval '22 days', 'app');
select set_config('s410.v', (select md5(string_agg((to_jsonb(v) - 'verified_by')::text, '|' order by v.id)) from public.lab_values v where v.id::text like '00000000-0000-0000-0000-00000000b3a%'), true);
select set_config('s410.v_all', (select count(*)::text from public.lab_values), true);

select is(pg_temp.svc($$select public.purge_account('00000000-0000-0000-0000-0000000000a2', now())$$), 'true', 'STORY-083 AC7 setup: the uploader and confirmer is deleted');
select is((select count(*)::int from public.lab_values where id::text like '00000000-0000-0000-0000-00000000b3a%'), 4, 'STORY-083 AC7 all four values are still there');
select is((select verification_status from public.lab_values where id = '00000000-0000-0000-0000-00000000b3a1'), 'confirmed', 'STORY-083 AC7 the confirmed value on another person''s profile is still confirmed');
select is((select verification_status from public.lab_values where id = '00000000-0000-0000-0000-00000000b3a2'), 'auto_accepted', 'STORY-083 AC7 the auto-accepted value is still auto-accepted');
select is((select verification_status from public.lab_values where id = '00000000-0000-0000-0000-00000000b3a3'), 'pending', 'STORY-083 AC7 and the pending value is still pending (it was never the uploader''s to keep or lose)');
select is((select md5(string_agg((to_jsonb(v) - 'verified_by')::text, '|' order by v.id)) from public.lab_values v where v.id::text like '00000000-0000-0000-0000-00000000b3a%'), current_setting('s410.v'), 'STORY-083 AC7 raw text, marker, original and normalised value and unit, confidence, status, date, document link and "source deleted" label are all unchanged');
select is((select verified_by from public.lab_values where id = '00000000-0000-0000-0000-00000000b3a1'), null, 'STORY-083 AC7 the only change: who confirmed it is blank (verified_by, on delete set null)');
select is((select verified_at from public.lab_values where id = '00000000-0000-0000-0000-00000000b3a1'), '2026-12-02 10:00:00+00'::timestamptz, 'STORY-083 AC7 and when it was confirmed is kept');
select is((select document_id from public.lab_values where id = '00000000-0000-0000-0000-00000000b3a1'), pg_temp.id('d3'), 'STORY-083 AC7 the value is still linked to its document, which is still there');
select is((select count(*)::int from public.documents where id = pg_temp.id('d3') and uploaded_by is null), 1, 'STORY-083 AC7 the document stays with the profile it is on, uploaded_by null');
select is((select source_deleted from public.lab_values where id = '00000000-0000-0000-0000-00000000b3a4'), true, 'STORY-083 AC7 a kept value of a document in the Trash keeps its "source deleted" label');
select is((select count(*)::int from public.documents where id = pg_temp.id('d2') and deleted_at is not null and uploaded_by is null), 1, 'STORY-083 AC7 the document in the Trash is still in the Trash, with no uploader');
select is((select count(*)::text from public.lab_values where profile_id <> pg_temp.id('c2')), current_setting('s410.v_all'), 'STORY-083 AC7 no value of anybody else''s profile was deleted: the count is as before (C''s own profile had none)');
select is((select count(*)::int from public.lab_values v where not exists (select 1 from public.profiles p where p.id = v.profile_id)), 0, 'STORY-083 AC7 no value is left on a profile that no longer exists');

-- the uploader's account is gone and the values are still readable by the family
select pg_temp.act(pg_temp.id('a4'));
select is((select count(*)::int from public.lab_values where id::text like '00000000-0000-0000-0000-00000000b3a%'), 4, 'STORY-083 AC7 the viewer still reads all four values of the family');
reset role;
select pg_temp.act(pg_temp.id('a5'));
select is((select count(*)::int from public.lab_values where id::text like '00000000-0000-0000-0000-00000000b3a%'), 0, 'STORY-083 AC7 and the other family reads none');
reset role;
select is(pg_temp.svc($$select count(*) from public.lab_values where verification_status in ('confirmed', 'auto_accepted') and id::text like '00000000-0000-0000-0000-00000000b3a%'$$), '3', 'STORY-083 AC7 the three kept values (two confirmed, one auto-accepted) are all there for the trend queries');
select is((select count(*)::int from public.lab_values where verified_by is not null and verified_by = pg_temp.id('a2')), 0, 'STORY-083 AC7 nothing still names the deleted account as the verifier');

select * from finish();
rollback;
