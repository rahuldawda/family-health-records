-- STORY-087 AC11: "Last export" and the 3-month reminder count an export only when its file was saved. `export` is written before the first file is fetched (SR-17) and stays as it is: it says that an
-- export was started, so an export that failed or was stopped looked like a copy that exists. The app now writes a second entry, `export_saved`, when the file is saved. Forward-only.
-- The entry holds the family, the actor and the action word only (STORY-070 AC8). It is the app's word: the server cannot see the file.

-- ---------- `export_saved` joins the action words: the CURRENT list plus this one, read from the constraint itself (as in 20261221110000), so no earlier word is lost.
do $$
declare
  v_def   text;
  v_words text[];
begin
  select pg_get_constraintdef(c.oid) into v_def from pg_constraint c
   where c.conrelid = 'public.activity_log'::regclass and c.conname = 'activity_log_action_check';
  select coalesce(array_agg(distinct m[1]), '{}') into v_words from regexp_matches(v_def, '''([a-z_]+)''::text', 'g') m;
  if cardinality(v_words) < 14 or not ('export' = any (v_words)) then raise exception 'activity_log_action_check not understood'; end if;
  v_words := array_append(array_remove(v_words, 'export_saved'), 'export_saved');
  alter table public.activity_log drop constraint activity_log_action_check;
  execute format('alter table public.activity_log add constraint activity_log_action_check check (action in (%s))',
                 (select string_agg(quote_literal(w), ', ' order by w) from unnest(v_words) w));
end
$$;

-- ---------- the only way to write the entry; the same rules as record_export(): no parameter, the caller is the actor, their own family, the owner only, 42501 for everyone else.
create function public.record_export_saved()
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
  insert into public.activity_log (group_id, actor_account_id, action) values (v_group, v_uid, 'export_saved');
end
$$;
revoke all on function public.record_export_saved() from public, anon;
grant execute on function public.record_export_saved() to authenticated;
