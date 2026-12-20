-- Slice 4, PR S4-8: the document trash life cycle and the purge (STORY-060 cells 9-16, 18, 20; STORY-061; STORY-083 AC1-4; STORY-070 AC5; STORY-082 AC1-8).
-- Forward-only. Design: docs/adr/ADR-003-addendum-slice4-trash.md. Contract: docs/testing/s4/S4-8.md.
-- Trash and restore are plain UPDATEs of documents.deleted_at by the signed-in account, as the stories and the apps say. The rules live in ONE place, a BEFORE UPDATE trigger, so a
-- later UPDATE policy for other columns (S5-A10) cannot open a second path to trash or restore: permissive policies combine with OR, a trigger does not (security plan review, P-M2).
-- No error here carries a name, a value or a file name.

-- ---------- privileges and the row policy. Clients may update deleted_at and nothing else; the row policy only says "a profile the caller may write for": the transition rules are the trigger's.
grant update (deleted_at) on table public.documents to authenticated;
create policy documents_update_trash_restore on public.documents
  for update to authenticated
  using (app.can_write_profile(profile_id))
  with check (app.can_write_profile(profile_id));

create index documents_trashed_idx on public.documents (deleted_at) where deleted_at is not null;

-- ---------- the transition rules (signed-in callers only; with no signed-in caller, the service role or the table owner, the given values are kept so a test or a repair can date a trash)
--   trash   (deleted_at null -> set): the document is `ready` and the caller may write for its profile (owner, caregiver: any profile; member: own profile; viewer: never).
--           deleted_at becomes now() and deleted_by the caller, whatever the client sent (a back-dated value would force an early purge).
--   restore (set -> null): the owner, any document; a caregiver or member, only a document they uploaded; a viewer never; and never once the document has been in the trash for 30 days
--           (it is due for the purge, and its file may already be gone). deleted_by is cleared.
--   a document already in the trash keeps its deleted_at and deleted_by.
-- Trash and restore together are limited to 30 an hour per account (team lead, 21 Dec 2026), because each writes an activity entry kept for 12 months; over the limit: P0001 `rate_limited`.
-- The count is taken after the permission checks, so a refused attempt uses nothing; SECURITY DEFINER because the counter is service-role only.
-- A refusal is SQLSTATE 42501 with a fixed word.
create function app.documents_trash_guard()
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
    if not app.can_write_profile(old.profile_id) or not ((select app.my_role()) = 'owner' or coalesce(old.uploaded_by = v_uid, false)) then raise exception 'not_allowed' using errcode = '42501'; end if;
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
revoke all on function app.documents_trash_guard() from public, anon, authenticated;
create trigger documents_trash_guard before update on public.documents
  for each row execute function app.documents_trash_guard();

-- ---------- the labels and the log, in the same statement (AFTER UPDATE, SECURITY DEFINER because clients may not write lab_values or activity_log).
-- Trash: confirmed and auto_accepted values of the document get source_deleted = true (STORY-083 AC1). Restore: they get false (AC2). Pending and rejected values are left alone while the
-- document is trashed (they are deleted at the purge). One `delete` or `restore` entry: group, actor (null when there is no signed-in caller), profile, document, nothing else.
-- A failing log write fails the UPDATE, so no trash without its entry.
create function app.documents_trash_effects()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group uuid;
  v_trash boolean := old.deleted_at is null and new.deleted_at is not null;
begin
  update public.lab_values set source_deleted = v_trash
   where document_id = new.id and verification_status in ('confirmed', 'auto_accepted') and source_deleted is distinct from v_trash;
  select p.group_id into v_group from public.profiles p where p.id = new.profile_id;
  insert into public.activity_log (group_id, actor_account_id, action, profile_id, document_id)
  values (v_group, (select auth.uid()), case when v_trash then 'delete' else 'restore' end, new.profile_id, new.id);
  return null;
end
$$;
revoke all on function app.documents_trash_effects() from public, anon, authenticated;
create trigger documents_trash_effects after update of deleted_at on public.documents
  for each row when (old.deleted_at is distinct from new.deleted_at) execute function app.documents_trash_effects();

-- ---------- the purge (STORY-082). Three functions, service_role only. The job lists what is due, deletes each object in the provider recorded on the row, then calls purge_document;
-- purge_document re-checks that the row is still due, so a row restored or re-dated in between is never deleted (and a restore after 30 days is refused above).
create function public.list_documents_due_for_purge()
returns table (id uuid, storage_provider text, object_key uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.storage_provider, d.object_key from public.documents d
   where d.deleted_at is not null and d.deleted_at <= now() - interval '30 days'
   order by d.deleted_at, d.id limit 200
$$;
revoke all on function public.list_documents_due_for_purge() from public, anon, authenticated;
grant execute on function public.list_documents_due_for_purge() to service_role;

-- True when the row was purged. False (nothing changed) when it is not in the trash, not yet 30 days old, or already gone. Pending and rejected values are deleted; confirmed and
-- auto_accepted values stay, source_deleted = true and no page (STORY-083 AC3; document_id goes null through its foreign key); the pages go with the row; one `purge` entry with a null actor.
create function public.purge_document(p_document_id uuid)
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
   where d.id = p_document_id and d.deleted_at is not null and d.deleted_at <= now() - interval '30 days' for update;
  if not found then return false; end if;
  select p.group_id into v_group from public.profiles p where p.id = v_doc.profile_id;
  delete from public.lab_values where document_id = v_doc.id and verification_status in ('pending', 'rejected');
  update public.lab_values set source_deleted = true, page_no = null where document_id = v_doc.id;
  insert into public.activity_log (group_id, actor_account_id, action, profile_id, document_id) values (v_group, null, 'purge', v_doc.profile_id, v_doc.id);
  delete from public.documents where id = v_doc.id;
  return true;
end
$$;
revoke all on function public.purge_document(uuid) from public, anon, authenticated;
grant execute on function public.purge_document(uuid) to service_role;

-- The job's health check (STORY-082 AC8): documents that have been in the trash more than 31 days. Should always be 0 after a daily run.
create function public.trash_overdue_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.documents d where d.deleted_at is not null and d.deleted_at < now() - interval '31 days'
$$;
revoke all on function public.trash_overdue_count() from public, anon, authenticated;
grant execute on function public.trash_overdue_count() to service_role;
