-- Slice 4, S4-8 follow-up (security review of #44, L1): the purge CLAIMS a document before it deletes the object, so a restore can no longer win after the file is gone.
-- Order of the job: claim_for_purge (row locked, re-checked, status `purging`), delete the object, purge_document. A restore of a `purging` row is refused for every role.
-- Forward-only. Contract: docs/testing/s4/S4-8.md "The claim". No name, value or id in any error.

-- ---------- a third status. `uploading` and `ready` are unchanged; clients still insert only `uploading` (the insert policy) and cannot update `status`.
alter table public.documents drop constraint documents_status_check;
alter table public.documents add constraint documents_status_check check (status in ('uploading', 'ready', 'purging'));

-- ---------- the restore guard: as in 20261221126000, and a restore needs `ready`
create or replace function app.documents_trash_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or new.deleted_at is not distinct from old.deleted_at and new.deleted_by is not distinct from old.deleted_by then
    return new;
  end if;
  if old.deleted_at is null and new.deleted_at is not null then
    if old.status <> 'ready' or not app.can_write_profile(old.profile_id) then raise exception 'not_allowed' using errcode = '42501'; end if;
    if not public.rate_limit_hit(sha256(convert_to('doc_trash:' || v_uid::text, 'UTF8')), 30, 3600) then raise exception 'rate_limited' using errcode = 'P0001'; end if;
    new.deleted_at := now();
    new.deleted_by := v_uid;
  elsif old.deleted_at is not null and new.deleted_at is null then
    -- a document the purge job has claimed (`purging`) is never restored, by anyone (security review of #44, L1 follow-up)
    if old.status <> 'ready' or not app.can_write_profile(old.profile_id) or not ((select app.my_role()) = 'owner' or coalesce(old.uploaded_by = v_uid, false)) then raise exception 'not_allowed' using errcode = '42501'; end if;
    if old.deleted_at <= now() - interval '30 days' then raise exception 'restore_expired' using errcode = '42501'; end if;
    if not public.rate_limit_hit(sha256(convert_to('doc_trash:' || v_uid::text, 'UTF8')), 30, 3600) then raise exception 'rate_limited' using errcode = 'P0001'; end if;
    new.deleted_by := null;
  else
    new.deleted_at := old.deleted_at;
    new.deleted_by := old.deleted_by;
  end if;
  return new;
end
$$;
-- (the trigger and the revoke of 20261221126000 stay as they are)

-- ---------- the claim. Locks the row, re-checks that it is in the trash, 30 days or more, and `ready` or `purging`; sets `purging` and answers true. Claiming a `purging` row answers true again (the retry
-- of a night that failed after the claim). Anything else: false and nothing changes (a restore that won, a row already gone).
create function public.claim_for_purge(p_document_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  select d.status into v_status from public.documents d
   where d.id = p_document_id and d.deleted_at is not null and d.deleted_at <= now() - interval '30 days' and d.status in ('ready', 'purging') for update;
  if not found then return false; end if;
  if v_status = 'ready' then update public.documents set status = 'purging' where id = p_document_id; end if;
  return true;
end
$$;
revoke all on function public.claim_for_purge(uuid) from public, anon, authenticated;
grant execute on function public.claim_for_purge(uuid) to service_role;

-- ---------- the list includes the claimed rows (a failed run is retried the next night); trash_overdue_count already counts every document in the trash, `purging` included
create or replace function public.list_documents_due_for_purge()
returns table (id uuid, storage_provider text, object_key uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.storage_provider, d.object_key from public.documents d
   where d.deleted_at is not null and d.deleted_at <= now() - interval '30 days' and d.status in ('ready', 'purging')
   order by d.deleted_at, d.id limit 200
$$;

-- ---------- purge_document acts only on a claimed row: a `ready` row, due or not, answers false
create or replace function public.purge_document(p_document_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_doc   public.documents%rowtype;
  v_group uuid;
begin
  select * into v_doc from public.documents d
   where d.id = p_document_id and d.deleted_at is not null and d.deleted_at <= now() - interval '30 days' and d.status = 'purging' for update;
  if not found then return false; end if;
  select p.group_id into v_group from public.profiles p where p.id = v_doc.profile_id;
  delete from public.lab_values where document_id = v_doc.id and verification_status in ('pending', 'rejected');
  update public.lab_values set source_deleted = true, page_no = null where document_id = v_doc.id;
  insert into public.activity_log (group_id, actor_account_id, action, profile_id, document_id) values (v_group, null, 'purge', v_doc.profile_id, v_doc.id);
  delete from public.documents where id = v_doc.id;
  return true;
end
$$;
