-- STORY-001 R6 follow-up: two faults of public.find_duplicates, the duplicate check of create-upload. Forward-only.
--  1. p_hashes was text[], so Postgres cast a wrong shape (a bare string, a JSON string, over GET or POST) before the function ran, and its error held the hash: in the answer and in the database log.
--     p_hashes is now text and the function checks the shape itself, like find_duplicate_documents of 20261222075000 (POST only; fixed words, never the value).
--  2. It counted an upload that never finished (status `uploading`), so a report that is not stored could be refused as already saved. Only `ready` documents count now.
-- Unchanged: SECURITY INVOKER (row-level security decides what the caller sees), a boolean and no id, items that are not 64 lower-case hex characters are ignored, null or [] is false.
-- create-upload's call does not change: PostgREST hands the JSON array of the POST body to the text parameter as text.

drop function public.find_duplicates(uuid, text[]);

create function public.find_duplicates(p_profile uuid, p_hashes text)
returns boolean
language plpgsql stable security invoker set search_path = ''
as $$
declare
  j jsonb;
  v_valid text[];
begin
  if upper(coalesce(current_setting('request.method', true), '')) in ('GET', 'HEAD') then
    raise exception 'method_not_allowed' using errcode = 'P0001';
  end if;
  if p_hashes is null then return false; end if;
  if not pg_input_is_valid(p_hashes, 'jsonb') then
    raise exception 'bad_request' using errcode = 'P0001';
  end if;
  j := p_hashes::jsonb;
  if jsonb_typeof(j) <> 'array' then
    raise exception 'bad_request' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(x), '{}') into v_valid from jsonb_array_elements_text(j) x where x ~ '^[0-9a-f]{64}$';
  return exists (
    select 1 from public.documents d
     where d.profile_id = p_profile
       and d.status = 'ready'
       and d.deleted_at is null
       and (d.sha256 = any (v_valid) or d.source_sha256 = any (v_valid)));
end
$$;

revoke all on function public.find_duplicates(uuid, text) from public, anon;
grant execute on function public.find_duplicates(uuid, text) to authenticated;
