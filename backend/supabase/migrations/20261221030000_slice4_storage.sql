-- Slice 4, PR S4-7: the database side of signed storage links, provider routing and the download log (STORY-063, STORY-099 AC5, STORY-070 AC2, ADR-004 decision 2).
-- Forward-only. Design: ADR-004, ADR-003 addendum slice 4 (docs/adr/ADR-003-addendum-slice4-documents.md). Every function is SECURITY DEFINER with an empty search_path.
-- Errors are P0001 with a fixed code. Nothing here puts an object key, a hash or a name into an error; the Edge Functions never log them either.

-- ---------- the measure STORY-099 AC5 asks for: bytes recorded on a provider, live, trashed and still-uploading rows, every family together (it is a measure of the
-- provider's bucket). Rows in `uploading` count: an in-flight upload uses space, and counting it keeps two parallel uploads from both fitting under the threshold.
-- A purged document has no row and is not counted. Never null. service_role only: the routing function and ops-usage call it.
create function public.storage_bytes_in_use(p_provider text)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_provider is null or p_provider not in ('r2', 'b2') then raise exception 'invalid_provider' using errcode = 'P0001'; end if;
  return coalesce((select sum(d.size_bytes) from public.documents d where d.storage_provider = p_provider), 0)::bigint;
end
$$;
revoke all on function public.storage_bytes_in_use(text) from public, anon, authenticated;
grant execute on function public.storage_bytes_in_use(text) to service_role;

-- ---------- no row can claim more than 5 GiB (the S3 single-PUT limit): a claimed size feeds the routing measure, and a number near 2^53 would make every upload answer 503
-- (security review M1). Today's largest legitimate value, the owner's cap and the 64 MiB hash limit, are far below it.
alter table public.documents add constraint documents_size_bytes_max check (size_bytes <= 5368709120);

-- ---------- complete-upload asks, with the caller's own JWT, whether the caller may finish an upload: the person who started it, or the owner, and in both cases only for a
-- profile they may still write for (security review L1). Answers false for a document that does not exist or is in another family.
create function public.can_i_complete_upload(p_document_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.documents d
                  where d.id = p_document_id and app.can_write_profile(d.profile_id)
                    and (d.uploaded_by = (select auth.uid()) or (select app.my_role()) = 'owner'))
$$;
revoke all on function public.can_i_complete_upload(uuid) from public, anon;
grant execute on function public.can_i_complete_upload(uuid) to authenticated;

-- ---------- complete-upload: the object was checked, now the row is ready. Only an `uploading` row changes, and only its status. Returns false when nothing changed
-- (already ready, no such row, or older than 24 hours: the nightly expiry may already be deleting its object, security review L2), so the function can answer. service_role only:
-- validated here, so no constraint can fire with a row in the message.
create function public.mark_upload_ready(p_document_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  update public.documents set status = 'ready' where id = p_document_id and status = 'uploading' and created_at > now() - interval '24 hours';
  get diagnostics v_n = row_count;
  return v_n = 1;
end
$$;
revoke all on function public.mark_upload_ready(uuid) from public, anon, authenticated;
grant execute on function public.mark_upload_ready(uuid) to service_role;

-- ---------- sign-download: one `view` entry per issued link (STORY-070 AC2): the actor, the document, its profile, its group; ids and the action word only.
-- The caller's access was decided by RLS in the Edge Function; this checks once more that the actor's family is the document's family, so a bug there cannot
-- write another family's log. Raises not_found otherwise.
create function public.log_document_view(p_actor uuid, p_document_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_profile uuid;
  v_group   uuid;
begin
  select d.profile_id, p.group_id into v_profile, v_group
    from public.documents d join public.profiles p on p.id = d.profile_id
   where d.id = p_document_id;
  if v_group is null or v_group is distinct from app.group_of(p_actor) then raise exception 'not_found' using errcode = 'P0001'; end if;
  insert into public.activity_log (group_id, actor_account_id, action, profile_id, document_id) values (v_group, p_actor, 'view', v_profile, p_document_id);
end
$$;
revoke all on function public.log_document_view(uuid, uuid) from public, anon, authenticated;
grant execute on function public.log_document_view(uuid, uuid) to service_role;

-- ---------- expire-uploads (ADR-004 decision 2.6): rows still `uploading` after 24 hours. Two steps so the object goes before the row: the job lists them, deletes the
-- objects, then deletes the rows. The listing carries the object keys to the job's memory only; it never leaves the job.
create function public.list_expired_uploads(p_now timestamptz default now(), p_limit integer default 200)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'storage_provider', x.storage_provider, 'object_key', x.object_key)), '[]'::jsonb)
    from (select d.id, d.storage_provider, d.object_key from public.documents d
           where d.status = 'uploading' and d.created_at < p_now - interval '24 hours'
           order by d.created_at limit greatest(1, least(coalesce(p_limit, 200), 1000))) x
$$;
revoke all on function public.list_expired_uploads(timestamptz, integer) from public, anon, authenticated;
grant execute on function public.list_expired_uploads(timestamptz, integer) to service_role;

-- Deletes the rows listed (only if they are still `uploading` and still older than 24 hours), their pages (cascade) and the values that came with them, and the `upload`
-- entry of each: an upload that never completed never existed for the family (team lead, 20 Dec 2026). Returns how many rows went.
create function public.delete_expired_uploads(p_ids uuid[], p_now timestamptz default now())
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  select coalesce(array_agg(d.id), '{}') into v_ids from public.documents d
   where d.id = any (coalesce(p_ids, '{}')) and d.status = 'uploading' and d.created_at < p_now - interval '24 hours';
  delete from public.activity_log where action = 'upload' and document_id = any (v_ids);
  delete from public.lab_values where document_id = any (v_ids);
  delete from public.documents where id = any (v_ids);
  return coalesce(array_length(v_ids, 1), 0);
end
$$;
revoke all on function public.delete_expired_uploads(uuid[], timestamptz) from public, anon, authenticated;
grant execute on function public.delete_expired_uploads(uuid[], timestamptz) to service_role;
