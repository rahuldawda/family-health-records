-- Slice 5, PR S5-B2: the emergency card (STORY-050 AC1-AC6, docs/compliance/EMERGENCY_CONTACT.md). One card per profile, readable by whoever can read the profile, writable by whoever may write for it
-- (the role matrix row "Upload, edit": owner and caregiver any profile, member their own, viewer never; nobody for a hidden or unapproved profile). Forward-only.
-- Contract: docs/testing/s5/S5-B2.md. The contact (name, relationship, phone) is a third person's data: it lives here and nowhere else, needs the tick (contact_told_at) and is never logged.
-- No client DELETE (saving an empty card clears it; the card goes with its profile by the cascade). No activity entry is written. Errors carry codes, never a field.

create table public.emergency_cards (
  profile_id           uuid primary key references public.profiles (id) on delete cascade,
  blood_group          text check (blood_group in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown')),
  allergies            text[] not null default '{}',
  conditions           text[] not null default '{}',
  medicines            text[] not null default '{}',
  contact_name         text,
  contact_relationship text,
  contact_phone        text,
  -- the time the person who saved the card ticked "the contact knows they are named here"; any contact field needs it (compliance 1)
  contact_told_at      timestamptz,
  created_at           timestamptz not null default now(),
  created_by           uuid references public.accounts (id) on delete set null,
  updated_at           timestamptz not null default now(),
  updated_by           uuid references public.accounts (id) on delete set null,
  constraint emergency_cards_contact_needs_tick check ((contact_name is null and contact_relationship is null and contact_phone is null) or contact_told_at is not null),
  -- size and format limits on the server, so a direct REST call cannot fill the free database or store free text as a phone (security review M-81-1). The error carries the constraint name only.
  -- A list has at most 30 items of 1 to 200 characters each, none null (items are joined with chr(1), which no item may contain).
  constraint emergency_cards_allergies_size check (cardinality(allergies) = 0 or (cardinality(allergies) <= 30 and array_position(allergies, null) is null and array_to_string(allergies, chr(1)) ~ ('^[^' || chr(1) || ']{1,200}(' || chr(1) || '[^' || chr(1) || ']{1,200})*$'))),
  constraint emergency_cards_conditions_size check (cardinality(conditions) = 0 or (cardinality(conditions) <= 30 and array_position(conditions, null) is null and array_to_string(conditions, chr(1)) ~ ('^[^' || chr(1) || ']{1,200}(' || chr(1) || '[^' || chr(1) || ']{1,200})*$'))),
  constraint emergency_cards_medicines_size check (cardinality(medicines) = 0 or (cardinality(medicines) <= 30 and array_position(medicines, null) is null and array_to_string(medicines, chr(1)) ~ ('^[^' || chr(1) || ']{1,200}(' || chr(1) || '[^' || chr(1) || ']{1,200})*$'))),
  constraint emergency_cards_contact_name_size check (char_length(contact_name) between 1 and 100),
  constraint emergency_cards_contact_relationship_size check (char_length(contact_relationship) between 1 and 100),
  -- digits with spaces, plus, minus and brackets, 1 to 20 characters, at least one digit: core's rule (EC-3) and a ceiling
  constraint emergency_cards_contact_phone_format check (contact_phone ~ '^[0-9 +()-]{1,20}$' and contact_phone ~ '[0-9]')
);
create index emergency_cards_created_by_idx on public.emergency_cards (created_by) where created_by is not null;
create index emergency_cards_updated_by_idx on public.emergency_cards (updated_by) where updated_by is not null;

alter table public.emergency_cards enable row level security;
alter table public.emergency_cards force row level security;
revoke all on table public.emergency_cards from public, anon, authenticated, service_role;
grant select on table public.emergency_cards to authenticated;
-- the card columns only: not created_*, updated_* (the guard sets them), and the profile of a card never changes
grant insert (profile_id, blood_group, allergies, conditions, medicines, contact_name, contact_relationship, contact_phone, contact_told_at) on table public.emergency_cards to authenticated;
grant update (blood_group, allergies, conditions, medicines, contact_name, contact_relationship, contact_phone, contact_told_at) on table public.emergency_cards to authenticated;

-- read: whatever the profiles policy shows the caller (a hidden profile's card is hidden too)
create policy emergency_cards_select_visible on public.emergency_cards
  for select to authenticated
  using (profile_id in (select p.id from public.profiles p));
create policy emergency_cards_insert_writer on public.emergency_cards
  for insert to authenticated
  with check (app.can_write_profile(profile_id));
create policy emergency_cards_update_writer on public.emergency_cards
  for update to authenticated
  using (app.can_write_profile(profile_id))
  with check (app.can_write_profile(profile_id));

-- For a signed-in caller the database says who saved and when, whatever the client sends; with no signed-in caller (the table owner, a migration) the given values stand.
-- contact_told_at: set to now() when a contact is saved and the tick is new (null before); kept as it was while it stays a value; null clears it.
create function app.emergency_cards_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then return new; end if;
  if tg_op = 'INSERT' then
    new.created_by := v_uid; new.updated_by := v_uid; new.created_at := now(); new.updated_at := now();
    if new.contact_told_at is not null then new.contact_told_at := now(); end if;
  else
    new.profile_id := old.profile_id; new.created_by := old.created_by; new.created_at := old.created_at;
    new.updated_by := v_uid; new.updated_at := now();
    if (new.contact_name is distinct from old.contact_name or new.contact_relationship is distinct from old.contact_relationship or new.contact_phone is distinct from old.contact_phone)
       and (new.contact_name is not null or new.contact_relationship is not null or new.contact_phone is not null) then
      -- a changed contact needs a fresh tick: the client must send its own new time (the echo of the old one is not an attestation about the new person); the stored time is the database's (security review M-81-2)
      if new.contact_told_at is null or new.contact_told_at is not distinct from old.contact_told_at then raise exception 'contact_tick_needed' using errcode = 'P0001'; end if;
      new.contact_told_at := now();
    elsif new.contact_told_at is not null then new.contact_told_at := coalesce(old.contact_told_at, now());
    end if;
  end if;
  -- no contact, no tick: clearing the contact clears the time of the tick too
  if new.contact_name is null and new.contact_relationship is null and new.contact_phone is null then new.contact_told_at := null; end if;
  return new;
end
$$;
revoke all on function app.emergency_cards_guard() from public, anon, authenticated;
create trigger emergency_cards_guard before insert or update on public.emergency_cards
  for each row execute function app.emergency_cards_guard();

-- ---------- every save leaves one ids-only entry (security review M-81-3; the rule of the slice 4 addendum: no UPDATE without its log entry). The new action word joins the live list, as the export log migration did:
-- the list is read from the constraint itself, so no earlier word is lost whatever other migration added words.
do $$
declare
  v_def   text;
  v_words text[];
begin
  select pg_get_constraintdef(c.oid) into v_def from pg_constraint c
   where c.conrelid = 'public.activity_log'::regclass and c.conname = 'activity_log_action_check';
  select coalesce(array_agg(distinct m[1]), '{}') into v_words from regexp_matches(v_def, '''([a-z_]+)''::text', 'g') m;
  if cardinality(v_words) < 13 then raise exception 'activity_log_action_check not understood'; end if;
  v_words := array_append(array_remove(v_words, 'emergency_edit'), 'emergency_edit');
  alter table public.activity_log drop constraint activity_log_action_check;
  execute format('alter table public.activity_log add constraint activity_log_action_check check (action in (%s))',
                 (select string_agg(quote_literal(w), ', ' order by w) from unnest(v_words) w));
end
$$;

-- the entry: group, actor (the caller), the profile, the action word. Never a field of the card. Written in the same transaction, so a failing log write fails the save.
create function app.emergency_cards_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  -- the actor is the signed-in caller, never a column the row carries: an automatic update (the key that clears created_by when an account is deleted) or a service-role write names nobody and leaves no entry
  if v_uid is null then return null; end if;
  insert into public.activity_log (group_id, actor_account_id, action, profile_id)
  select p.group_id, v_uid, 'emergency_edit', new.profile_id from public.profiles p where p.id = new.profile_id;
  return null;
end
$$;
revoke all on function app.emergency_cards_log() from public, anon, authenticated;
create trigger emergency_cards_log after insert or update on public.emergency_cards
  for each row execute function app.emergency_cards_log();
