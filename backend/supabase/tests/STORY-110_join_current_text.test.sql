-- STORY-110 AC10, OD-032: a join or a handover takes only the current privacy and family-visibility texts. public.redeem_invite answers consent_outdated for a version that was
-- published and has since been replaced, and consent_missing for one never published (unknown, the other kind, empty, null or dated in the future). Missing wins over outdated.
begin;
select plan(9);

create function pg_temp.zz_fill_sub() returns trigger language plpgsql as $$ begin new.google_sub := coalesce(new.google_sub, 'sub-' || split_part(new.email, '@', 1)); return new; end $$;
create trigger zz_fill_sub before insert on public.invite_claims for each row execute function pg_temp.zz_fill_sub();
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test'), ('00000000-0000-0000-0000-0000000000a2', 'sister@example.test');
insert into auth.identities (provider_id, user_id, identity_data, provider)
  select 'sub-' || split_part(email, '@', 1), id, '{}'::jsonb, 'google' from auth.users where email like '%@example.test';
-- every text so far (the seed's too) is older than the pair published here; one more pair is dated tomorrow
update public.consent_text_versions set published_at = now() - interval '2 days' where kind in ('privacy_notice', 'family_visibility');
insert into public.consent_text_versions (kind, text_version, published_at) values
  ('privacy_notice', 'privacy-11000001', now() - interval '1 day'), ('family_visibility', 'family-11000001', now() - interval '1 day'),
  ('privacy_notice', 'privacy-11000002', now() - interval '1 minute'), ('family_visibility', 'family-11000002', now() - interval '1 minute'),
  ('privacy_notice', 'privacy-11000003', now() + interval '1 day');
insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a1', 'Olive Owner');
insert into public.groups (id, name, created_by) values ('00000000-0000-0000-0000-0000000000b1', 'Test family', '00000000-0000-0000-0000-0000000000a1');
insert into public.profiles (id, group_id, account_id, full_name) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'Olive Owner');
insert into public.memberships (account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner', '00000000-0000-0000-0000-0000000000c1');
insert into public.invites (id, group_id, token_hash, role, created_by, expires_at) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', now() + interval '1 day');
insert into public.invite_claims (email, invite_id, expires_at, display_name) values ('sister@example.test', '00000000-0000-0000-0000-0000000000d1', now() + interval '10 minutes', 'Sita Sister');

create function pg_temp.join_with(p text, f text) returns text language sql as
  $f$ select coalesce(pg_temp.err(format('select public.redeem_invite(sha256(convert_to(%L, %L)), %L, %L, %L, %L)', 'tok', 'UTF8', '00000000-0000-0000-0000-0000000000a2', p, f, 'button')), 'ok') $f$;
create function pg_temp.err(q text) returns text language plpgsql as $f$
declare m text;
begin execute q; return null; exception when others then get stacked diagnostics m = message_text; return m; end $f$;

select is(pg_temp.join_with('privacy-11000001', 'family-11000002'), 'consent_outdated', 'STORY-110 AC10 join: a replaced privacy text is consent_outdated');
select is(pg_temp.join_with('privacy-11000002', 'family-11000001'), 'consent_outdated', 'STORY-110 AC10 join: and so is a replaced family text');
select is(pg_temp.join_with('privacy-deadbeef', 'family-11000002'), 'consent_missing', 'STORY-110 AC10 join: an unknown version is consent_missing');
select is(pg_temp.join_with('privacy-11000003', 'family-11000002'), 'consent_missing', 'STORY-110 AC8 join: one dated in the future is consent_missing');
select is(pg_temp.join_with('family-11000002', 'privacy-11000002') || ' ' || pg_temp.join_with(null, 'family-11000002'), 'consent_missing consent_missing', 'STORY-110 AC10 join: swapped kinds and no version are consent_missing');
select is(pg_temp.join_with('privacy-11000001', 'family-deadbeef'), 'consent_missing', 'STORY-110 join: a version never published wins over a replaced one');
select is((select count(*)::int from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a2') + (select count(*)::int from public.accounts where id = '00000000-0000-0000-0000-0000000000a2'), 0,
          'STORY-110 AC10 join: a refused join writes nothing');
select is(pg_temp.join_with('privacy-11000002', 'family-11000002'), 'ok', 'STORY-110 AC10 join: the current texts are accepted with the same invite and claim');
select is(has_function_privilege('anon', 'app.require_current_consent_text(text[],text[])', 'execute') or has_function_privilege('authenticated', 'app.require_current_consent_text(text[],text[])', 'execute'), false,
          'STORY-110 no client can call the shared text-version check');
select * from finish();
rollback;
