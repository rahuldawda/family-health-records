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
  constraint emergency_cards_contact_needs_tick check ((contact_name is null and contact_relationship is null and contact_phone is null) or contact_told_at is not null)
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
    if new.contact_told_at is not null then new.contact_told_at := coalesce(old.contact_told_at, now()); end if;
  end if;
  return new;
end
$$;
revoke all on function app.emergency_cards_guard() from public, anon, authenticated;
create trigger emergency_cards_guard before insert or update on public.emergency_cards
  for each row execute function app.emergency_cards_guard();
