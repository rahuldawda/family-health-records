-- STORY-083 AC8 (slice 5, PR S5-B6): the chart read carries "source deleted" and "unverified" as two separate flags, and loses neither when a point is both.
-- Contract: public.chart_values (see STORY-013_chart_eligibility.test.sql). Document D_X_C (d3, on P_X): v1 confirmed, v2 auto_accepted. Trash, then purge, as in STORY-083_source_deleted.test.sql.
begin;
select plan(9);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
create function pg_temp.claim_job(p_doc text) returns void language plpgsql as $f$ begin set local role service_role; perform public.claim_for_purge(pg_temp.id(p_doc)); reset role; perform set_config('request.jwt.claims', '', true); end $f$;

delete from public.lab_values where document_id = pg_temp.id('d3');
insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, marker_code, value_original, unit_original, value_normalised, unit_normalised, ref_low, ref_high, verification_status, verified_by, verified_at, taken_on) values
  ('00000000-0000-0000-0000-00000000b0a1', pg_temp.id('d3'), pg_temp.id('c7'), 1, 'Synthetic LDL', '13457-7', '187', 'mg/dL', 187, 'mg/dL', null, 100, 'confirmed', pg_temp.id('a1'), '2026-12-02 10:00:00+00', '2026-11-20'),
  ('00000000-0000-0000-0000-00000000b0a2', pg_temp.id('d3'), pg_temp.id('c7'), 1, 'Synthetic HDL', '2085-9', '45', 'mg/dL', 45, 'mg/dL', 40, null, 'auto_accepted', null, null, '2026-11-20');
delete from public.activity_log;
create function pg_temp.flags(p_acct text, p_id text) returns text language plpgsql as $f$
declare r text;
begin
  perform pg_temp.act(pg_temp.id(p_acct));
  select concat_ws('|', verification_status, source_deleted::text, (document_id is null)::text, (page_no is null)::text) into r from public.chart_values(pg_temp.id('c7')) where id = ('00000000-0000-0000-0000-00000000b0' || p_id)::uuid;
  reset role; perform set_config('request.jwt.claims', '', true);
  return coalesce(r, 'absent');
end $f$;

select is(pg_temp.flags('a4', 'a1') || '/' || pg_temp.flags('a4', 'a2'), 'confirmed|false|false|false/auto_accepted|false|false|false', 'STORY-083 AC8 setup: live document, no value is source deleted (viewer reads)');
select is(pg_temp.as_upd('a1', $$update public.documents set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d3'$$), 'rows:1', 'STORY-083 AC8 setup: the owner trashes D_X_C');
select is(pg_temp.flags('a4', 'a1'), 'confirmed|true|false|false', 'STORY-083 AC8 trashed: the confirmed value carries source_deleted true');
select is(pg_temp.flags('a4', 'a2'), 'auto_accepted|true|false|false', 'STORY-083 AC8 trashed: the auto_accepted value carries both flags, unverified AND source deleted');
select is(pg_temp.flags('a3', 'a2'), 'auto_accepted|true|false|false', 'STORY-083 AC8 trashed: a member reads the same two flags');
select pg_temp.owner_trash('d3', now() - interval '31 days');
select pg_temp.claim_job('d3');
select is(pg_temp.purge('d3'), 'true', 'STORY-083 AC8 setup: the purge removes D_X_C');
select is(pg_temp.flags('a1', 'a1'), 'confirmed|true|true|true', 'STORY-083 AC8 purged: the confirmed value is returned, source deleted, no page link');
select is(pg_temp.flags('a1', 'a2'), 'auto_accepted|true|true|true', 'STORY-083 AC8 purged: the auto_accepted value is returned with both flags, no page link');
select is(pg_temp.flags('a5', 'a2'), 'absent', 'STORY-083 AC8 the other family reads neither');
select * from finish();
rollback;
