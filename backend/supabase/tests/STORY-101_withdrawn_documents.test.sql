-- STORY-101 AC6 (rows in profile-scoped tables) and AC7 (no new documents) for a withdrawn profile. This is the part of STORY-101 that needs the documents tables of PR S4-3.
-- Whichever of S4-3 and S4-4 merges second makes it run for real: until the tables exist the whole file SKIPS (one skipped check, with the reason). The first run after both
-- are merged must show no skip: look for "# SKIP" in the `supabase test db` output. Contract: docs/testing/SLICE4_ACCEPTANCE.md section S4-4.
-- Fixtures: shared RLS fixture and the documents fixture of S4-3 (fixtures/rls_documents.psql, the same file on both branches). P_X (c7) has documents d3 (by C) and d4 (by O).
begin;
select to_regclass('public.documents') is not null and to_regprocedure('public.withdraw_managed_consent(uuid,uuid,timestamptz)') is not null as ready \gset
\if :ready
select plan(20);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql

create function pg_temp.wd(p_actor uuid, p_profile uuid, p_now timestamptz default '2026-12-20 10:00:00+00') returns text language plpgsql as $$
declare r jsonb; m text;
begin set local role service_role; r := public.withdraw_managed_consent(p_actor, p_profile, p_now); reset role; return r::text;
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.undo(p_actor uuid, p_profile uuid, p_now timestamptz) returns text language plpgsql as $$
declare m text;
begin set local role service_role; perform public.undo_managed_consent_withdrawal(p_actor, p_profile, 'oral', true, 'managed-985a8bdb', p_now); reset role; return 'no error';
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.as_try(p_account uuid, q text) returns text language plpgsql as $$
declare s text;
begin perform pg_temp.act(p_account); execute q; reset role; return 'ok';
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return s; end $$;
-- what an account reads of P_X: documents, pages and values (the last digit of the ids), as 'docs|pages|values'
create function pg_temp.px(p_account uuid) returns text language plpgsql as $$
declare d text; g text; v text;
begin
  perform pg_temp.act(p_account);
  select coalesce(string_agg(right(id::text, 1), '' order by id), '') into d from public.documents where profile_id = '00000000-0000-0000-0000-0000000000c7';
  select coalesce(string_agg(right(document_id::text, 1), '' order by document_id), '') into g from public.document_pages where document_id in (select id from public.documents where profile_id = '00000000-0000-0000-0000-0000000000c7');
  select coalesce(string_agg(right(id::text, 1), '' order by id), '') into v from public.lab_values where profile_id = '00000000-0000-0000-0000-0000000000c7';
  reset role;
  return d || '|' || g || '|' || v;
end $$;
create function pg_temp.add_doc(p_account uuid, p_id text) returns text language sql as $$
  select pg_temp.as_try(p_account, format($f$insert into public.documents (id, profile_id, sha256, source_sha256, mime_type, size_bytes) values ('%s', '00000000-0000-0000-0000-0000000000c7', repeat('a', 64), repeat('b', 64), 'application/pdf', 10)$f$, p_id)) $$;

-- before: everyone reads P_X's two documents, and the owner and the caregiver can add one
select is(pg_temp.px('00000000-0000-0000-0000-0000000000a3'), '34|34|34', 'STORY-101 AC6 (before) M reads both documents of P_X, their pages and their values');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000ee01'), 'ok', 'STORY-101 AC7 (control, before) the caregiver can add a document for P_X');

select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7') ~ 'undo_until', true, 'STORY-101 the owner withdraws P_X''s consent');
-- AC6
select is(pg_temp.px('00000000-0000-0000-0000-0000000000a3'), '||', 'STORY-101 AC6 M reads no document, page or value of P_X from the next statement');
select is(pg_temp.px('00000000-0000-0000-0000-0000000000a4'), '||', 'STORY-101 AC6 V reads none');
select is(pg_temp.px('00000000-0000-0000-0000-0000000000a1'), '341|34|34', 'STORY-101 AC6 the owner still reads them (documents d3, d4 and the one added before)');
select is(pg_temp.px('00000000-0000-0000-0000-0000000000a2'), '341|34|34', 'STORY-101 AC6 and the creator C');
select is(pg_temp.px('00000000-0000-0000-0000-0000000000a5'), '||', 'STORY-101 AC6 another family never could');
select is((select count(*)::int from public.documents where profile_id = '00000000-0000-0000-0000-0000000000c7'), 3, 'STORY-101 AC6 nothing was deleted by the withdrawal itself: the rows are only hidden for seven days (S4-10 deletes them)');
-- AC7
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000ee02'), '42501', 'STORY-101 AC7 the owner cannot add a document for the withdrawn profile');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000ee03'), '42501', 'STORY-101 AC7 nor the caregiver');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000ee04'), '42501', 'STORY-101 AC7 nor a member');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a1', $$insert into public.document_pages (document_id, page_no) values ('00000000-0000-0000-0000-0000000000d3', 2)$$), '42501', 'STORY-101 AC7 nor a page on an existing document of the profile');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a1', $$insert into public.lab_values (id, document_id, profile_id, raw_text) values ('00000000-0000-0000-0000-0000000000ef', '00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 'Synthetic')$$), '42501', 'STORY-101 AC7 nor a value');
select is((select count(*)::int from public.documents where id::text like '00000000-0000-0000-0000-00000000ee0%' and id::text not like '%ee01'), 0, 'STORY-101 AC7 none of the refused documents exists');

-- undo restores the profile: documents readable again, adding works again
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7', '2026-12-22 10:00:00+00'), 'no error', 'STORY-101 AC10 the owner undoes the withdrawal on 22 Dec');
select is(pg_temp.px('00000000-0000-0000-0000-0000000000a3'), '341|34|34', 'STORY-101 AC10 M reads the documents of P_X again');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000ee05'), 'ok', 'STORY-101 AC10 and the caregiver can add a document for P_X again');

-- a withdrawn child: same rule through the parental consent
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ca') ~ 'undo_until', true, 'STORY-101 AC2 the owner withdraws the approved child P_K2''s consent');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a2', $$insert into public.documents (id, profile_id, sha256, source_sha256, mime_type, size_bytes) values ('00000000-0000-0000-0000-00000000ee06', '00000000-0000-0000-0000-0000000000ca', repeat('a', 64), repeat('b', 64), 'application/pdf', 10)$$), '42501', 'STORY-101 AC7 no document can be added for the withdrawn child either');

select * from finish();
rollback;
\else
select plan(1);
select skip('STORY-101 AC6 AC7 on documents: the documents tables (S4-3) or the withdraw function (S4-4) are not merged yet', 1);
select * from finish();
rollback;
\endif
