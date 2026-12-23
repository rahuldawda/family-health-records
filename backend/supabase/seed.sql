-- Local and CI seed only (`supabase db reset` runs it; `supabase db push` to the hosted project never does).
-- Compliance's DRAFT consent text versions, so a local join can complete. They must NOT be published on the hosted project:
-- the final versions arrive in a later migration, once the owner has filled the placeholders in the texts.
insert into public.consent_text_versions (kind, text_version) values
  ('privacy_notice', 'privacy-841f8df9'),
  ('family_visibility', 'family-2f7d3c75'),
  ('managed_adult', 'managed-985a8bdb'),
  ('parental', 'parental-2ce4c48d')
on conflict do nothing;

-- Older privacy and family-visibility versions that pgTAP and a few integration tests name. Published a day BEFORE the drafts above, never tied with them: a join is accepted only with the
-- current text (STORY-110), which is the app's draft. A test that needs one of these to be current says so itself. Local and CI only, like the rest of this file.
insert into public.consent_text_versions (kind, text_version, published_at) values
  ('privacy_notice', 'privacy-0a1b2c3d', now() - interval '1 day'),
  ('family_visibility', 'family-4e5f6a7b', now() - interval '1 day')
on conflict do nothing;
