-- S5-A9 (STORY-009, TL-5): "is this file already saved anywhere in my family?", asked BEFORE create-upload so that "Skip" leaves no row.
-- SECURITY INVOKER: row-level security decides what the caller sees (documents_select_visible and the profiles policy), so this adds no visibility.
-- Both hashes travel in a POST body (S5-A6 R6). The answer never holds a hash. No unique constraint or index on sha256/source_sha256, ever
-- (a 23505 on a group-wide key would reveal a match on a profile the caller cannot see; "Save anyway" needs duplicates).
-- Input: a JSON array of at most 2 entries (sha256 and source_sha256 of one file), else `bad_request` with no value in the message. Entries that are not 64 lower-case hex are dropped.
-- The argument is `text`, not `text[]` or `jsonb`: PostgREST casts an argument to its type before the function runs, and a failed cast echoes the value in the answer and
-- the Postgres log. A JSON value or a query string is valid text, so the checks below decide, and none of them puts the value in a message.
-- A GET or HEAD request is refused with `method_not_allowed` before any hash is read.
-- Output: {"matches": [{document_id, profile_id, doc_date, saved_on, in_trash, deleted_at}, ...]}, at most 10, not in Trash first, newest first. Only status 'ready' rows.
create function public.find_duplicate_documents(p_hashes text)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  j jsonb;
  v_valid text[];
begin
  -- POST only, as a server rule: a STABLE function is also served by PostgREST over GET, with the hashes in the URL, where gateways log them.
  -- PostgREST sets the GUC `request.method` per request; no value (direct SQL, the service role in tests) is allowed.
  if upper(coalesce(current_setting('request.method', true), '')) in ('GET', 'HEAD') then
    raise exception 'method_not_allowed' using errcode = 'P0001';
  end if;
  if p_hashes is null then return jsonb_build_object('matches', '[]'::jsonb); end if;
  if not pg_input_is_valid(p_hashes, 'jsonb') then
    raise exception 'bad_request' using errcode = 'P0001';
  end if;
  j := p_hashes::jsonb;
  if jsonb_typeof(j) <> 'array' or jsonb_array_length(j) > 2 then
    raise exception 'bad_request' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(x), '{}') into v_valid from jsonb_array_elements_text(j) x where x ~ '^[0-9a-f]{64}$';
  if cardinality(v_valid) = 0 then return jsonb_build_object('matches', '[]'::jsonb); end if;
  return jsonb_build_object('matches', coalesce((
    select jsonb_agg(m.j order by m.ord_trash, m.ord_date desc, m.ord_created desc)
      from (
        select jsonb_build_object(
                 'document_id', d.id, 'profile_id', d.profile_id, 'doc_date', d.doc_date,
                 'saved_on', d.created_at::date, 'in_trash', d.deleted_at is not null, 'deleted_at', d.deleted_at) as j,
               (d.deleted_at is not null) as ord_trash,
               coalesce(d.doc_date, d.created_at::date) as ord_date,
               d.created_at as ord_created
          from public.documents d
         where d.status = 'ready'
           and (d.sha256 = any (v_valid) or d.source_sha256 = any (v_valid))
         order by (d.deleted_at is not null), coalesce(d.doc_date, d.created_at::date) desc, d.created_at desc
         limit 10) m), '[]'::jsonb));
end
$$;

revoke all on function public.find_duplicate_documents(text) from public, anon;
grant execute on function public.find_duplicate_documents(text) to authenticated;
