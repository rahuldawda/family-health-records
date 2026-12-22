-- S5-B3 (STORY-051 AC3, security R4): what a phone may keep of the emergency cards.
-- SECURITY INVOKER: row-level security still applies on top of the filter below.
-- Returns the caller's own card and the cards of profiles they manage while they may still write for them.
-- It also carries the person's name and birth date (the phone keeps no age), for in-scope rows only.
-- Writes nothing, logs nothing.
create function public.my_offline_emergency_cards()
returns table (
  profile_id uuid,
  profile_name text,
  birth_date date,
  blood_group text,
  allergies text[],
  conditions text[],
  medicines text[],
  contact_name text,
  contact_relationship text,
  contact_phone text,
  contact_told_at timestamptz,
  updated_at timestamptz
)
language sql stable security invoker set search_path = ''
as $$
  select c.profile_id, p.full_name, p.date_of_birth, c.blood_group, c.allergies, c.conditions, c.medicines,
         c.contact_name, c.contact_relationship, c.contact_phone, c.contact_told_at, c.updated_at
    from public.emergency_cards c
    join public.profiles p on p.id = c.profile_id
   where p.account_id = (select auth.uid())
      or (p.managed_by = (select auth.uid()) and app.can_write_profile(p.id))
$$;

revoke all on function public.my_offline_emergency_cards() from public, anon;
grant execute on function public.my_offline_emergency_cards() to authenticated;
