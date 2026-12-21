-- STORY-083 AC1-4: confirmed and auto-accepted values survive their document's trash and purge, labelled "source deleted" (slice 4, PR S4-8; TL-1 = A, 20 Dec 2026).
-- AC5 (replacement), AC6 (medicines and policies), AC7 (account deletion; S4-10) and AC8 (trend flags; the trends PR) are not here. Working assumption for pending Q12: the label is set
-- at trash, not at purge (AC1 as written). Contract: docs/testing/s4/S4-8.md ("names the tests rely on" for the purge calls).
-- Document D_X_C (d3, on P_X) holds four values: v1 confirmed, v2 auto_accepted, v3 pending, v4 rejected. D_X_O (d4, also on P_X) holds one confirmed value v5, to show a trash touches its own
-- document's values only.
begin;
select plan(33);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
-- the job claims a document before it deletes the object, and the purge acts only on a claimed row (S4-8 claim fix); the claim itself is tested in STORY-082_purge_claim.test.sql
create function pg_temp.claim_job(p_doc text) returns void language plpgsql as $f$ begin set local role service_role; perform public.claim_for_purge(pg_temp.id(p_doc)); reset role; perform set_config('request.jwt.claims', '', true); end $f$;

delete from public.lab_values where document_id in (pg_temp.id('d3'), pg_temp.id('d4'));
insert into public.lab_values (id, document_id, profile_id, page_no, bbox, raw_text, marker_code, value_original, unit_original, value_normalised, unit_normalised, ref_range_text, ref_low, ref_high, flag, confidence,
                               origin, verification_status, verified_by, verified_at, taken_on) values
  ('00000000-0000-0000-0000-00000000a0a1', pg_temp.id('d3'), pg_temp.id('c7'), 1, '{0.1,0.2,0.3,0.05}', 'Synthetic LDL 187', '13457-7', '187', 'mg/dL', 187, 'mg/dL', '< 100', null, 100, 'H', 0.97, 'parser', 'confirmed', pg_temp.id('a1'), '2026-12-02 10:00:00+00', '2026-11-20'),
  ('00000000-0000-0000-0000-00000000a0a2', pg_temp.id('d3'), pg_temp.id('c7'), 1, '{0.1,0.3,0.3,0.05}', 'Synthetic HDL 45', '2085-9', '45', 'mg/dL', 45, 'mg/dL', '> 40', 40, null, null, 0.99, 'parser', 'auto_accepted', null, null, '2026-11-20'),
  ('00000000-0000-0000-0000-00000000a0a3', pg_temp.id('d3'), pg_temp.id('c7'), 1, '{0.1,0.4,0.3,0.05}', 'Synthetic TG 210', '2571-8', '210', 'mg/dL', 210, 'mg/dL', '< 150', null, 150, 'H', 0.55, 'parser', 'pending', null, null, '2026-11-20'),
  ('00000000-0000-0000-0000-00000000a0a4', pg_temp.id('d3'), pg_temp.id('c7'), 1, '{0.1,0.5,0.3,0.05}', 'Synthetic noise', null, '7', null, null, null, null, null, null, null, 0.2, 'parser', 'rejected', pg_temp.id('a1'), '2026-12-02 10:00:00+00', '2026-11-20'),
  ('00000000-0000-0000-0000-00000000a0a5', pg_temp.id('d4'), pg_temp.id('c7'), 1, null, 'Synthetic Hb 13.1', '718-7', '13.1', 'g/dL', 13.1, 'g/dL', '12 - 16', 12, 16, null, 0.98, 'parser', 'confirmed', pg_temp.id('a1'), '2026-12-02 10:00:00+00', '2026-11-20');
delete from public.activity_log;

create function pg_temp.sd(p_value text) returns boolean language sql as $f$ select source_deleted from public.lab_values where id = ('00000000-0000-0000-0000-00000000a0' || p_value)::uuid $f$;
-- a value's columns that STORY-083 AC3 says survive, as one text
create function pg_temp.kept(p_value text) returns text language sql as $f$
  select concat_ws('|', profile_id, raw_text, marker_code, value_original, unit_original, value_normalised, unit_normalised, ref_range_text, ref_low, ref_high, flag, confidence, origin, verification_status, verified_by, verified_at, taken_on)
    from public.lab_values where id = ('00000000-0000-0000-0000-00000000a0' || p_value)::uuid $f$;
select set_config('s48.kept1', pg_temp.kept('a1'), true), set_config('s48.kept2', pg_temp.kept('a2'), true), set_config('s48.kept5', pg_temp.kept('a5'), true);

select is(pg_temp.sd('a1') or pg_temp.sd('a2') or pg_temp.sd('a3') or pg_temp.sd('a4') or pg_temp.sd('a5'), false, 'STORY-083 setup: no value is labelled "source deleted" while its document is live');

-- ---------- AC1: the move to the trash labels the confirmed and the auto-accepted value, in the same statement
select is(pg_temp.as_upd('a1', $$update public.documents set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d3'$$), 'rows:1', 'STORY-083 AC1 setup: the owner moves D_X_C to the trash');
select is(pg_temp.sd('a1'), true, 'STORY-083 AC1 the confirmed value is "source deleted"');
select is(pg_temp.sd('a2'), true, 'STORY-083 AC1 the auto-accepted value is "source deleted" (team lead decision 19 Dec 2026)');
select is(pg_temp.sd('a3'), false, 'STORY-083 AC1 the pending value is not labelled (it is not kept)');
select is(pg_temp.sd('a4'), false, 'STORY-083 AC1 the rejected value is not labelled (it is not kept)');
select is(pg_temp.sd('a5'), false, 'STORY-083 AC1 a value of another document of the same person is not touched');
select is(pg_temp.kept('a1'), current_setting('s48.kept1'), 'STORY-083 AC1 labelling changes nothing else of the confirmed value');
-- ... and every group member reads them: the viewer, the member of another profile, the caregiver; the other family does not
select pg_temp.act(pg_temp.id('a4'));
select is((select count(*)::int from public.lab_values where id in ('00000000-0000-0000-0000-00000000a0a1', '00000000-0000-0000-0000-00000000a0a2')), 2, 'STORY-083 AC1 a viewer reads both kept values');
reset role;
select pg_temp.act(pg_temp.id('a3'));
select is((select count(*)::int from public.lab_values where id in ('00000000-0000-0000-0000-00000000a0a1', '00000000-0000-0000-0000-00000000a0a2')), 2, 'STORY-083 AC1 a member reads both kept values, though the profile is not the member''s own');
reset role;
select pg_temp.act(pg_temp.id('a5'));
select is((select count(*)::int from public.lab_values where id in ('00000000-0000-0000-0000-00000000a0a1', '00000000-0000-0000-0000-00000000a0a2')), 0, 'STORY-083 AC1 the other family reads neither');
reset role;
-- the database sets the label; a client cannot (not even the owner, not even to undo it)
select is(pg_temp.as_upd('a1', $$update public.lab_values set source_deleted = false where id = '00000000-0000-0000-0000-00000000a0a1'$$), '42501', 'STORY-083 permissions: the owner cannot clear the label by hand');
select is(pg_temp.as_upd('a1', $$update public.lab_values set source_deleted = true where id = '00000000-0000-0000-0000-00000000a0a5'$$), '42501', 'STORY-083 permissions: the owner cannot set the label by hand either');
select is(pg_temp.sd('a1') and not pg_temp.sd('a5'), true, 'STORY-083 permissions: the labels are as the database set them');

-- ---------- AC2: the restore takes the label off again
select is(pg_temp.as_upd('a1', $$update public.documents set deleted_at = null where id = '00000000-0000-0000-0000-0000000000d3'$$), 'rows:1', 'STORY-083 AC2 setup: the owner restores D_X_C');
select is(pg_temp.sd('a1') or pg_temp.sd('a2'), false, 'STORY-083 AC2 the confirmed and the auto-accepted value are no longer "source deleted"');
select is(pg_temp.kept('a1'), current_setting('s48.kept1'), 'STORY-083 AC2 and nothing else of them changed');
-- trash, restore, trash again: the label follows the state, however often it flips
select pg_temp.as_upd('a1', $$update public.documents set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d3'$$);
select is(pg_temp.sd('a1') and pg_temp.sd('a2'), true, 'STORY-083 AC1 and AC2: trashed a second time, both are labelled again');

-- ---------- AC3: the purge keeps the confirmed and auto-accepted values with the label and no page link, and deletes the others. A value that was kept but whose label was missing
-- (a document trashed before this PR existed) is labelled by the purge. The purge is the STORY-082 function, called as the service role; it acts only on a document trashed 30 days ago.
select pg_temp.owner_trash('d3', now() - interval '31 days');
update public.lab_values set source_deleted = false where id = '00000000-0000-0000-0000-00000000a0a2';
select pg_temp.claim_job('d3');
select is(pg_temp.purge('d3'), 'true', 'STORY-083 AC3 setup: the purge removes D_X_C');
select is((select count(*)::int from public.documents where id = pg_temp.id('d3')), 0, 'STORY-083 AC3 the document row is gone');
select is((select count(*)::int from public.document_pages where document_id = pg_temp.id('d3')), 0, 'STORY-083 AC3 and its pages');
select is((select count(*)::int from public.lab_values where id in ('00000000-0000-0000-0000-00000000a0a1', '00000000-0000-0000-0000-00000000a0a2')), 2, 'STORY-083 AC3 the confirmed and the auto-accepted value remain');
select is(pg_temp.sd('a1') and pg_temp.sd('a2'), true, 'STORY-083 AC3 both are "source deleted" (the purge makes sure, even where the trash did not label it)');
select is((select document_id is null and page_no is null from public.lab_values where id = '00000000-0000-0000-0000-00000000a0a1'), true, 'STORY-083 AC3 the confirmed value has no page link: document_id and page_no are null');
select is((select document_id is null and page_no is null from public.lab_values where id = '00000000-0000-0000-0000-00000000a0a2'), true, 'STORY-083 AC3 the auto-accepted value has no page link');
select is(pg_temp.kept('a1'), current_setting('s48.kept1'), 'STORY-083 AC3 the confirmed value keeps its raw text, marker, original and normalised value and unit, printed range, flag, confidence, status, verifier and date');
select is(pg_temp.kept('a2'), current_setting('s48.kept2'), 'STORY-083 AC3 the auto-accepted value keeps all of them too');
select is((select count(*)::int from public.lab_values where id in ('00000000-0000-0000-0000-00000000a0a3', '00000000-0000-0000-0000-00000000a0a4')), 0, 'STORY-083 AC4 the pending and the rejected value are deleted at the purge');
select is((select count(*)::int from public.lab_values where id = '00000000-0000-0000-0000-00000000a0a5' and document_id = pg_temp.id('d4') and page_no = 1 and not source_deleted), 1, 'STORY-083 AC3 a value of another document is untouched by the purge');

-- ---------- AC4: while the document is in the trash, a pending or rejected value is not labelled and not deleted: the restore brings it back as it was
select pg_temp.as_upd('a1', $$update public.documents set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d4'$$);
insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, verification_status) values
  ('00000000-0000-0000-0000-00000000a0a6', pg_temp.id('d4'), pg_temp.id('c7'), 1, 'Synthetic pending on D_X_O', 'pending'),
  ('00000000-0000-0000-0000-00000000a0a7', pg_temp.id('d4'), pg_temp.id('c7'), 1, 'Synthetic rejected on D_X_O', 'rejected');
select is(pg_temp.sd('a6') or pg_temp.sd('a7'), false, 'STORY-083 AC4 a pending and a rejected value on a trashed document carry no "source deleted" label');
select is((select count(*)::int from public.lab_values where id in ('00000000-0000-0000-0000-00000000a0a6', '00000000-0000-0000-0000-00000000a0a7')), 2, 'STORY-083 AC4 and are not deleted before the purge: a restore needs them');
select is(pg_temp.as_upd('a1', $$update public.documents set deleted_at = null where id = '00000000-0000-0000-0000-0000000000d4'$$), 'rows:1', 'STORY-083 AC4 setup: restore D_X_O');
select is((select count(*)::int from public.lab_values where document_id = pg_temp.id('d4')), 3, 'STORY-083 AC4 after the restore all three values of D_X_O are there and linked to it');

select * from finish();
rollback;
