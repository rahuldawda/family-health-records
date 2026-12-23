-- CI-only fixture for the restore test (STORY-098 AC6): ops/restore-test.sh compares the row counts of the restored tables with the
-- source, so the db job gives the tables one clearly synthetic row each before it takes the dump. Applied only by
-- ops/test/run-local-pipeline.sh to the throwaway local stack. Idempotent. No real data: example.test addresses, fixed
-- all-zero-prefix ids, hash-only token. A table without a row here is still compared (0 and 0).
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000f001', 'restore-fixture@example.test') on conflict (id) do nothing;
insert into auth.identities (provider_id, user_id, identity_data, provider) values ('restore-fixture-sub', '00000000-0000-0000-0000-00000000f001', '{"sub":"restore-fixture-sub"}', 'google') on conflict do nothing;
insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-00000000f001', 'Restore Fixture') on conflict (id) do nothing;
insert into public.groups (id, name, created_by) values ('00000000-0000-0000-0000-00000000f002', 'Restore fixture family', '00000000-0000-0000-0000-00000000f001') on conflict (id) do nothing;
insert into public.profiles (id, group_id, account_id, full_name) values ('00000000-0000-0000-0000-00000000f003', '00000000-0000-0000-0000-00000000f002', '00000000-0000-0000-0000-00000000f001', 'Restore Fixture') on conflict (id) do nothing;
insert into public.memberships (id, account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-00000000f004', '00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-00000000f002', 'owner', '00000000-0000-0000-0000-00000000f003') on conflict (id) do nothing;
insert into public.invites (id, group_id, token_hash, role, created_by) values ('00000000-0000-0000-0000-00000000f005', '00000000-0000-0000-0000-00000000f002', sha256(convert_to('restore-fixture-not-a-real-token', 'UTF8')), 'member', '00000000-0000-0000-0000-00000000f001') on conflict (id) do nothing;
insert into public.invite_claims (email, invite_id, expires_at, display_name, google_sub) values ('restore-claim@example.test', '00000000-0000-0000-0000-00000000f005', now() + interval '10 minutes', 'Restore Claim', 'fixture-sub') on conflict (email) do nothing;
insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', 'privacy-00000000'), ('family_visibility', 'family-00000000') on conflict do nothing;
insert into public.consent_records (id, account_id, kind, capacity, text_version, method) values
  ('00000000-0000-0000-0000-00000000f006', '00000000-0000-0000-0000-00000000f001', 'privacy_notice', 'self', 'privacy-00000000', 'button'),
  ('00000000-0000-0000-0000-00000000f007', '00000000-0000-0000-0000-00000000f001', 'family_visibility', 'self', 'family-00000000', 'button') on conflict (id) do nothing;
insert into public.rate_limit_hits (key_hash, window_start, hits) values (sha256(convert_to('restore-fixture', 'UTF8')), date_trunc('hour', now()), 1) on conflict do nothing;
-- Slice 3: the activity log (ids and an action word only, as the real entries are).
insert into public.activity_log (id, group_id, actor_account_id, action, invite_id) values ('00000000-0000-0000-0000-00000000f006', '00000000-0000-0000-0000-00000000f002', '00000000-0000-0000-0000-00000000f001', 'join', '00000000-0000-0000-0000-00000000f005') on conflict (id) do nothing;
-- Slice 4 (S4-3): one synthetic document, page and value, inserted as the table owner (no signed-in caller, so the insert triggers keep the given values).
insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status) values ('00000000-0000-0000-0000-00000000f008', '00000000-0000-0000-0000-00000000f003', '00000000-0000-0000-0000-00000000f001', repeat('0', 64), repeat('0', 64), 'application/pdf', 1, 'ready') on conflict (id) do nothing;
insert into public.document_pages (document_id, page_no, text) values ('00000000-0000-0000-0000-00000000f008', 1, 'Synthetic restore fixture page') on conflict do nothing;
insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-00000000f009', '00000000-0000-0000-0000-00000000f008', '00000000-0000-0000-0000-00000000f003', 1, 'Synthetic restore fixture value', 'parser', 'pending') on conflict (id) do nothing;
-- Slice 4 (S4-10): one closed deletion request (no account, as a completed one is stored).
insert into public.deletion_requests (id, account_id, requested_at, due_by, completed_at, channel) values ('00000000-0000-0000-0000-00000000f00a', null, now() - interval '9 days', now() + interval '21 days', now(), 'app') on conflict (id) do nothing;
-- Slice 4 (S4-5): one synthetic pending leave request (ids only; the account is the fixture's own).
insert into public.leave_requests (id, account_id, group_id) values ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-00000000f002') on conflict (id) do nothing;
-- Slice 5 (S5-B2): one synthetic emergency card (no contact: the contact is a third person's data and needs the tick).
insert into public.emergency_cards (profile_id, blood_group, allergies) values ('00000000-0000-0000-0000-00000000f003', 'O+', array['Synthetic allergy']) on conflict (profile_id) do nothing;
