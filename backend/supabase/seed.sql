-- Local and CI seed only (`supabase db reset` runs it; `supabase db push` to the hosted project never does).
-- Compliance's DRAFT consent text versions, so a local join can complete. They must NOT be published on the hosted project:
-- the final versions arrive in a later migration, once the owner has filled the placeholders in the texts.
insert into public.consent_text_versions (kind, text_version) values
  ('privacy_notice', 'privacy-841f8df9'),
  ('family_visibility', 'family-2f7d3c75'),
  ('managed_adult', 'managed-985a8bdb'),
  ('parental', 'parental-2ce4c48d')
on conflict do nothing;

-- The test harness's own privacy and family-visibility versions (the integration helpers and the e2e flows send these). Published here so a run on a fresh database does not depend on an
-- earlier test file having inserted them: without them the first join answers redeem-invite 400 consent_missing. Local and CI only, like the rest of this file.
-- They are dated a year back, so that the versions the app shows (above) are always the current ones and nobody who agreed to those is asked to agree again (STORY-110).
insert into public.consent_text_versions (kind, text_version, published_at) values
  ('privacy_notice', 'privacy-0a1b2c3d', now() - interval '1 year'),
  ('family_visibility', 'family-4e5f6a7b', now() - interval '1 year')
on conflict do nothing;
