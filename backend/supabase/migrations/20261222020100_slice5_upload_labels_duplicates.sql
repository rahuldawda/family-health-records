-- S5-A6 (STORY-006 AC10, STORY-007 AC6, security R1 and R6): labels hold the system word `not_optimised` only, and the duplicate check moves out of the URL.
-- Forward-only. `handwritten` comes from documents.is_handwritten and is never stored as a label (decision B); "source deleted" and "unverified values" are derived too.

-- R1.4: never rewrite or delete existing labels. If a row would break the new rule, stop with a fixed word (no value, no id).
do $$
begin
  if exists (select 1 from public.documents where not (labels <@ array['not_optimised']::text[] and cardinality(labels) <= 1)) then
    raise exception 'labels_not_system' using errcode = 'P0001';
  end if;
end $$;

-- the old rule (at most 20 entries, 500 characters) is one unnamed check on the column: drop it by what it says, whatever its name
do $$
declare c text;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.documents'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) ~ '\mlabels\M' loop
    execute format('alter table public.documents drop constraint %I', c);
  end loop;
end $$;

alter table public.documents add constraint documents_labels_check
  check (labels <@ array['not_optimised']::text[] and cardinality(labels) <= 1);

-- R6: both hashes travel in a POST body. SECURITY INVOKER: row-level security decides which profiles the caller can see, so another family's profile answers false.
create function public.find_duplicates(p_profile uuid, p_hashes text[])
returns boolean
language sql stable security invoker set search_path = ''
as $$
  select coalesce((
    select exists (
      select 1 from public.documents d
       where d.profile_id = p_profile
         and d.deleted_at is null
         and (d.sha256 = any (h.valid) or d.source_sha256 = any (h.valid)))
      from (select coalesce(array_agg(x), '{}') as valid from unnest(p_hashes) x where x ~ '^[0-9a-f]{64}$') h), false)
$$;

revoke all on function public.find_duplicates(uuid, text[]) from public, anon;
grant execute on function public.find_duplicates(uuid, text[]) to authenticated;
