-- STORY-070 AC1 (slice 4, PR S4-3): a document insert writes one `upload` entry in the activity log: actor, document id, profile id, group id, timestamp, and nothing else.
-- A new file, because STORY-070_activity_log.test.sql is protected. Contract: docs/testing/SLICE4_ACCEPTANCE.md section S4-3. Shared fixture and documents fixture
-- (which empties the log after seeding). The entry is written in the same transaction (STORY-070 edge case: for uploads the action fails if the log write fails).
begin;
select plan(23);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql

create function pg_temp.as_try(p_account uuid, q text) returns text language plpgsql as $$
declare s text;
begin perform pg_temp.act(p_account); execute q; reset role; return 'ok';
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return s; end $$;
create function pg_temp.add_doc(p_account uuid, p_id text, p_profile text, p_extra_cols text default '', p_extra_vals text default '') returns text language sql as $$
  select pg_temp.as_try(p_account, format($f$insert into public.documents (id, profile_id, sha256, source_sha256, mime_type, size_bytes%s) values ('%s', '%s', repeat('a', 64), repeat('b', 64), 'application/pdf', 10%s)$f$, p_extra_cols, p_id, p_profile, p_extra_vals)) $$;
-- the entries about one document as one comparable line: action, actor, group, profile, document, and a check that every other column is null
create function pg_temp.entries(p_doc text) returns text language plpgsql as $$
declare r text;
begin
  select coalesce(string_agg(format('%s|%s|%s|%s|%s|%s', action, actor_account_id, group_id, profile_id, document_id,
      (target_account_id is null and invite_id is null and old_role is null and new_role is null)), ';' order by id), 'none') into r
    from public.activity_log where document_id = p_doc::uuid;
  return r;
end $$;

select is((select count(*)::int from public.activity_log), 0, 'STORY-070 AC1 the log is empty before the first upload (the fixture inserted as the table owner and cleared it)');

-- ---------- one entry per upload, with the actor, group, profile and document
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000dd01', '00000000-0000-0000-0000-0000000000c7'), 'ok', 'STORY-070 AC1 the owner uploads for P_X');
select is(pg_temp.entries('00000000-0000-0000-0000-00000000dd01'), 'upload|00000000-0000-0000-0000-0000000000a1|00000000-0000-0000-0000-0000000000b1|00000000-0000-0000-0000-0000000000c7|00000000-0000-0000-0000-00000000dd01|t', 'STORY-070 AC1 exactly one entry: upload, by the owner, in G1, about P_X and this document, no other id or role');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000dd02', '00000000-0000-0000-0000-0000000000c3'), 'ok', 'STORY-070 AC1 the caregiver uploads for P_M');
select is(pg_temp.entries('00000000-0000-0000-0000-00000000dd02'), 'upload|00000000-0000-0000-0000-0000000000a2|00000000-0000-0000-0000-0000000000b1|00000000-0000-0000-0000-0000000000c3|00000000-0000-0000-0000-00000000dd02|t', 'STORY-070 AC1 the actor is the caregiver and the profile is P_M (a person is not the actor just because the profile is theirs)');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000dd03', '00000000-0000-0000-0000-0000000000c3'), 'ok', 'STORY-070 AC1 the member uploads for the own profile');
select is(pg_temp.entries('00000000-0000-0000-0000-00000000dd03'), 'upload|00000000-0000-0000-0000-0000000000a3|00000000-0000-0000-0000-0000000000b1|00000000-0000-0000-0000-0000000000c3|00000000-0000-0000-0000-00000000dd03|t', 'STORY-070 AC1 one entry by the member');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-00000000dd04', '00000000-0000-0000-0000-0000000000c5'), 'ok', 'STORY-070 AC1 the other family''s owner uploads for P_O2');
select is(pg_temp.entries('00000000-0000-0000-0000-00000000dd04'), 'upload|00000000-0000-0000-0000-0000000000a5|00000000-0000-0000-0000-0000000000b2|00000000-0000-0000-0000-0000000000c5|00000000-0000-0000-0000-00000000dd04|t', 'STORY-070 AC1 the group id is the profile''s group (G2), not a fixed one');

-- ---------- a spoofed uploader does not become the actor
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000dd05', '00000000-0000-0000-0000-0000000000c7', ', uploaded_by', ', ''00000000-0000-0000-0000-0000000000a1''') in ('ok', '42501', '23514', 'P0001'), true, 'STORY-070 AC1 a caregiver naming the owner as the uploader is overwritten or refused');
select is((select count(*)::int from public.activity_log where document_id = '00000000-0000-0000-0000-00000000dd05' and actor_account_id = '00000000-0000-0000-0000-0000000000a1'), 0, 'STORY-070 AC1 and no entry blames the owner');

-- ---------- timestamp is the time of the upload, in the database''s clock
select is((select count(*)::int from public.activity_log where document_id = '00000000-0000-0000-0000-00000000dd01' and abs(extract(epoch from (at - now()))) < 60), 1, 'STORY-070 AC1 the entry''s time is the time of the upload');

-- ---------- refused uploads write nothing
create temp table _n1 as select count(*)::int as n from public.activity_log;
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-00000000dd06', '00000000-0000-0000-0000-0000000000c4'), '42501', 'STORY-070 AC1 a viewer''s upload is refused');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000dd07', '00000000-0000-0000-0000-0000000000c7'), '42501', 'STORY-070 AC1 a member''s upload for P_X is refused');
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000dd08', '00000000-0000-0000-0000-0000000000c5'), '42501', 'STORY-070 AC1 and an upload into another family');
select is((select count(*)::int from public.activity_log), (select n from _n1), 'STORY-070 AC1 none of the refused uploads left an entry');

-- ---------- pages and values are part of the upload, not uploads of their own
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a1', $$insert into public.document_pages (document_id, page_no) values ('00000000-0000-0000-0000-00000000dd01', 1)$$), 'ok', 'STORY-070 AC1 a page is added to the new document');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a1', $$insert into public.lab_values (id, document_id, profile_id, page_no, raw_text) values ('00000000-0000-0000-0000-0000000000ee', '00000000-0000-0000-0000-00000000dd01', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic')$$), 'ok', 'STORY-070 AC1 and a value');
select is(pg_temp.entries('00000000-0000-0000-0000-00000000dd01'), 'upload|00000000-0000-0000-0000-0000000000a1|00000000-0000-0000-0000-0000000000b1|00000000-0000-0000-0000-0000000000c7|00000000-0000-0000-0000-00000000dd01|t', 'STORY-070 AC1 the document still has exactly its one upload entry');

-- ---------- same transaction: a failing log write fails the upload
create function pg_temp.boom() returns trigger language plpgsql as $$ begin raise exception 'log write failed' using errcode = 'P0001'; end $$;
create trigger zz_boom before insert on public.activity_log for each row execute function pg_temp.boom();
select is(pg_temp.add_doc('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000dd09', '00000000-0000-0000-0000-0000000000c7'), 'P0001', 'STORY-070 AC1 when the log insert fails, the upload fails with it');
select is((select count(*)::int from public.documents where id = '00000000-0000-0000-0000-00000000dd09'), 0, 'STORY-070 AC1 and no document row is left');
drop trigger zz_boom on public.activity_log;

-- ---------- ids only: the entry holds no name, hash, file or text
select is((select count(*)::int from public.activity_log where action = 'upload' and (document_id is null or profile_id is null or group_id is null or actor_account_id is null)), 0, 'STORY-070 AC1 every upload entry names its actor, document, profile and group');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a1', $$insert into public.activity_log (group_id, action) values ('00000000-0000-0000-0000-0000000000b1', 'upload')$$) <> 'ok', true, 'STORY-070 AC7 (control) a client still cannot write the log itself');

select * from finish();
rollback;
