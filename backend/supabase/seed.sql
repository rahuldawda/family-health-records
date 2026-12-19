-- Local and CI seed only (`supabase db reset` runs it; `supabase db push` to the hosted project never does).
-- Compliance's DRAFT consent text versions, so a local join can complete. They must NOT be published on the hosted project:
-- the final versions arrive in a later migration, once the owner has filled the placeholders in the texts.
insert into public.consent_text_versions (kind, text_version) values
  ('privacy_notice', 'privacy-1977e04a'),
  ('family_visibility', 'family-7e1ef741')
on conflict do nothing;
