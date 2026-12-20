-- Slice 4, PR S4-9 (log migration): the owner's "Export everything I can see" writes one `export` entry in the family's activity log, before the export starts
-- (STORY-087, THREAT_MODEL SR-17). Forward-only. Contract: docs/testing/s4/S4-9-log.md. The entry holds the family, the actor and the action word only (STORY-070 AC8).

-- ---------- `export` joins the action words. The new list is the CURRENT list plus `export`, read from the constraint itself, so no earlier word is lost whichever other
-- migration added words before this one (the consent withdrawal words of S4-4, for one).
do $$
declare
  v_def   text;
  v_words text[];
begin
  select pg_get_constraintdef(c.oid) into v_def from pg_constraint c
   where c.conrelid = 'public.activity_log'::regclass and c.conname = 'activity_log_action_check';
  select coalesce(array_agg(distinct m[1]), '{}') into v_words from regexp_matches(v_def, '''([a-z_]+)''::text', 'g') m;
  if cardinality(v_words) < 13 then raise exception 'activity_log_action_check not understood'; end if;
  v_words := array_append(array_remove(v_words, 'export'), 'export');
  alter table public.activity_log drop constraint activity_log_action_check;
  execute format('alter table public.activity_log add constraint activity_log_action_check check (action in (%s))',
                 (select string_agg(quote_literal(w), ', ' order by w) from unnest(v_words) w));
end
$$;

-- ---------- the only way to write the entry. No parameter: the actor is the caller (auth.uid()) and the family is the caller's own family, so nobody can log an export for
-- someone else, and direct inserts into the log stay refused. Only the owner of a family may call it (the export is "everything I can see": the owner's, STORY-087); anyone else, and
-- anon, gets 42501 and nothing is written.
create function public.record_export()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_group uuid;
begin
  if v_uid is not null then
    select m.group_id into v_group from public.memberships m
     where m.account_id = v_uid and m.role = 'owner' and m.group_id = app.group_of(v_uid);
  end if;
  if v_group is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  insert into public.activity_log (group_id, actor_account_id, action) values (v_group, v_uid, 'export');
end
$$;
revoke all on function public.record_export() from public, anon;
grant execute on function public.record_export() to authenticated;
