-- Security review of PR #15 (docs/security/reviews/slice-4-s4-3.md): M3, M4, L13, L14. Each finding has refusal cases and a case that is still allowed.
-- Backend-written (not one of the qa-lead's protected files). Shared fixture, synthetic data only. Run with `supabase test db`.
-- Profiles by suffix: c1 P_O, c3 P_M, c4 P_V, c7 P_X; c5 P_O2 (other family). Accounts: a1 O, a2 C, a3 M, a4 V, a5 O2.
begin;
select plan(36);
\ir fixtures/rls_fixture.psql
-- S5-A10 (P-M1): the server switch for auto_accepted values is off by default; this file tests the rest of the insert policy, so the service role turns it on
update app.settings set auto_accept_enabled = true;

create function pg_temp.docs(p_actor uuid, p_profile uuid, p_id uuid default gen_random_uuid(), p_status text default 'uploading') returns text language plpgsql as $$
declare s text;
begin
  perform pg_temp.act(p_actor);
  begin
    insert into public.documents (id, profile_id, sha256, source_sha256, mime_type, size_bytes, status) values (p_id, p_profile, repeat('a', 64), repeat('b', 64), 'application/pdf', 5, p_status);
    s := 'ok';
  exception when others then get stacked diagnostics s = returned_sqlstate;
  end;
  reset role;
  return s;
end $$;
create function pg_temp.page(p_actor uuid, p_doc uuid, p_no int, p_extra text default '') returns text language plpgsql as $$
declare s text;
begin
  perform pg_temp.act(p_actor);
  begin insert into public.document_pages (document_id, page_no, text) values (p_doc, p_no, 'synthetic'); s := 'ok';
  exception when others then get stacked diagnostics s = returned_sqlstate; end;
  reset role;
  return s;
end $$;
create function pg_temp.val(p_actor uuid, p_doc uuid, p_profile uuid, p_origin text, p_status text, p_extra_col text default 'raw_text', p_extra_val text default '''x''') returns text language plpgsql as $$
declare s text;
begin
  perform pg_temp.act(p_actor);
  begin
    execute format('insert into public.lab_values (profile_id, document_id, page_no, origin, verification_status, %s) values (%L, %L, 1, %L, %L, %s)', p_extra_col, p_profile, p_doc, p_origin, p_status, p_extra_val);
    s := 'ok';
  exception when others then get stacked diagnostics s = returned_sqlstate; end;
  reset role;
  return s;
end $$;

-- ids: D1 is O's open upload on P_X; D2 is a finished (ready) document of C on P_X, made by the superuser; D3 is M's open upload on P_M
\set d1 '00000000-0000-0000-0000-0000000004d1'
\set d2 '00000000-0000-0000-0000-0000000004d2'
\set d3 '00000000-0000-0000-0000-0000000004d3'
\set d5 '00000000-0000-0000-0000-0000000004d5'
\set px '00000000-0000-0000-0000-0000000000c7'
\set pm '00000000-0000-0000-0000-0000000000c3'
\set o '00000000-0000-0000-0000-0000000000a1'
\set c '00000000-0000-0000-0000-0000000000a2'
\set m '00000000-0000-0000-0000-0000000000a3'
\set v '00000000-0000-0000-0000-0000000000a4'
\set o2 '00000000-0000-0000-0000-0000000000a5'
select is(pg_temp.docs(:'o', :'px', :'d1'), 'ok', 'control: the owner starts an upload for P_X');
select is(pg_temp.docs(:'m', :'pm', :'d3'), 'ok', 'control: the member starts an upload for the own profile');
insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status)
  values (:'d2', :'px', :'c', repeat('a', 64), repeat('b', 64), 'application/pdf', 5, 'ready'),
         (:'d5', '00000000-0000-0000-0000-0000000000c5', '00000000-0000-0000-0000-0000000000a5', repeat('a', 64), repeat('b', 64), 'application/pdf', 5, 'uploading');

-- ---------- M3 pages: only into an uploading document, by someone who may write for its profile
select is(pg_temp.page(:'o', :'d1', 1), 'ok', 'M3 allowed: a page into the owner''s own open upload');
select is(pg_temp.page(:'c', :'d1', 2), 'ok', 'M3 allowed: a caregiver adds a page to an open upload of another uploader on a profile she may write for (role matrix)');
select is(pg_temp.page(:'o', :'d2', 1), '42501', 'M3 refused: a page added to a ready document');
select is(pg_temp.page(:'c', :'d2', 2), '42501', 'M3 refused: even by the document''s own uploader');
select is(pg_temp.page(:'m', :'d1', 3), '42501', 'M3 refused: a member for a document on a profile she may not write for');
select is(pg_temp.page(:'v', :'d1', 4), '42501', 'M3 refused: a viewer');
select is(pg_temp.page(:'o', :'d5', 1), '42501', 'M3 refused: a document of another family');
select is(pg_temp.page(:'o', :'d1', 1), '23505', 'a repeated page number is a plain duplicate-key error, which carries no row data for a client');

-- ---------- M3 values: only the caller's own upload in progress; auto_accepted only from the parser; nothing typed by hand
select is(pg_temp.val(:'o', :'d1', :'px', 'parser', 'auto_accepted'), 'ok', 'M3 allowed: the parser''s value, auto_accepted, on the caller''s open upload');
select is(pg_temp.val(:'o', :'d1', :'px', 'gemini_nano', 'pending'), 'ok', 'M3 allowed: a Gemini Nano suggestion waits for review (pending)');
select is(pg_temp.val(:'o', :'d1', :'px', 'parser', 'pending'), 'ok', 'M3 allowed: a parser value waiting for review');
select is(pg_temp.val(:'o', :'d1', :'px', 'gemini_nano', 'auto_accepted'), '42501', 'M3 refused: a Gemini Nano value cannot skip review');
select is(pg_temp.val(:'o', :'d1', :'px', 'manual', 'pending'), '42501', 'M3 refused: a value typed by hand (until STORY-060)');
select is(pg_temp.val(:'o', :'d1', :'px', 'manual', 'auto_accepted'), '42501', 'M3 refused: a typed value that goes straight to the charts');
select is(pg_temp.val(:'o', :'d2', :'px', 'parser', 'pending'), '42501', 'M3 refused: a value on a ready document');
select is(pg_temp.val(:'c', :'d1', :'px', 'parser', 'pending'), 'ok', 'M3 allowed: a caregiver adds a value to an open upload of another uploader on a profile she may write for (role matrix)');
select is(pg_temp.val(:'m', :'d1', :'px', 'parser', 'pending'), '42501', 'M3 refused: a member for a profile she may not write for');
select is(pg_temp.val(:'o', :'d1', :'pm', 'parser', 'pending'), '42501', 'M3 refused: a value whose profile is not the document''s');
select is((select count(*)::int from public.lab_values where profile_id = :'px'), 4, 'M3 only the four allowed values exist');

-- ---------- M4 caps
select is(pg_temp.val(:'o', :'d1', :'px', 'parser', 'pending', 'raw_text, source_summary', $$'x', '{"k": "$$ || repeat('x', 9000) || $$"}'::jsonb$$), 'ok', 'M4 a client''s source_summary over 8 KB is not stored: the column is the server''s (20261222098000, L-b)');
select is(pg_temp.val(:'o', :'d1', :'px', 'parser', 'pending', 'raw_text, source_summary', $$'x', '{"k": "short"}'::jsonb$$), 'ok', 'M4 allowed: a small source_summary');
select is(pg_temp.page(:'o', :'d1', 1001), '23514', 'M4 refused: page number 1001');
select is(pg_temp.page(:'o', :'d1', 1000), 'ok', 'M4 allowed: page number 1000');

-- ---------- M4 hourly limits: 50 documents, 2,000 pages, 5,000 values per account. The counter is pre-filled to one below the limit.
create function pg_temp.prefill(p_prefix text, p_account uuid, p_hits int) returns void language sql as $$
  insert into public.rate_limit_hits (key_hash, window_start, hits)
  values (sha256(convert_to(p_prefix || p_account::text, 'UTF8')), to_timestamp(floor(extract(epoch from now()) / 3600) * 3600), p_hits)
  on conflict (key_hash, window_start) do update set hits = excluded.hits $$;
select pg_temp.prefill('doc_write:documents:', :'c', 49);
select pg_temp.prefill('doc_write:document_pages:', :'o', 1999);
select pg_temp.prefill('doc_write:lab_values:', :'o', 4999);
create function pg_temp.msg(p_sql text) returns text language plpgsql as $$ declare m text; begin execute p_sql; return 'ok'; exception when others then get stacked diagnostics m = message_text; return m; end $$;
-- the caregiver's 50th document of the hour goes through; the 51st is refused by the limit with a fixed code and no row data
select is(pg_temp.docs(:'c', :'px'), 'ok', 'M4 the 50th document of the hour is allowed');
select pg_temp.act(:'c');
select is(pg_temp.msg($$insert into public.documents (profile_id, sha256, source_sha256, mime_type, size_bytes) values ('00000000-0000-0000-0000-0000000000c7', repeat('a', 64), repeat('b', 64), 'application/pdf', 5)$$), 'rate_limited', 'M4 the 51st document in the hour answers rate_limited, with no row data');
reset role;
select is(pg_temp.page(:'o', :'d1', 5), 'ok', 'M4 the 2,000th page of the hour is allowed');
select pg_temp.act(:'o');
select is(pg_temp.msg($$insert into public.document_pages (document_id, page_no, text) values ('00000000-0000-0000-0000-0000000004d1', 6, 'synthetic')$$), 'rate_limited', 'M4 the 2,001st page answers rate_limited');
reset role;
select is(pg_temp.val(:'o', :'d1', :'px', 'parser', 'pending'), 'ok', 'M4 the 5,000th value of the hour is allowed');
select pg_temp.act(:'o');
select is(pg_temp.msg($$insert into public.lab_values (profile_id, document_id, page_no, raw_text) values ('00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000004d1', 1, 'x')$$), 'rate_limited', 'M4 the 5,001st value answers rate_limited');
reset role;
-- another account is not affected; the service role is not counted
select is(pg_temp.docs(:'o', :'px'), 'ok', 'M4 allowed: another account''s documents are counted separately');

-- ---------- L13: the object key is chosen by the server
select pg_temp.act(:'o');
insert into public.documents (id, profile_id, sha256, source_sha256, mime_type, size_bytes, object_key)
  values ('00000000-0000-0000-0000-0000000004d9', :'px', repeat('a', 64), repeat('b', 64), 'application/pdf', 5, '00000000-0000-0000-0000-00000000beef');
reset role;
select isnt((select object_key from public.documents where id = '00000000-0000-0000-0000-0000000004d9'), '00000000-0000-0000-0000-00000000beef'::uuid, 'L13 a key sent by the client is replaced by a random one');
select is((select count(*)::int from public.documents where object_key = '00000000-0000-0000-0000-00000000beef'), 0, 'L13 and no row carries the key the client chose');

-- ---------- L14: the helper answers for the caller's family only
select pg_temp.act(:'o2');
select is(app.document_is_of_profile(:'d1', :'px'), false, 'L14 the other family''s owner is told nothing about this family''s document and profile');
reset role;
select pg_temp.act(:'o');
select is(app.document_is_of_profile(:'d1', :'px'), true, 'L14 allowed: the family''s own owner gets the true answer');
reset role;

select * from finish();
rollback;
