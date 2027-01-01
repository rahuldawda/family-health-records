-- Family Health Records: publish the signed-off texts and make the first owner's invite link.
-- Run once, in the Supabase SQL Editor, after the backend of the same main is deployed.
-- The result is ONE secret link (works once, 7 days). The first person who joins with it becomes the owner.
create or replace function pg_temp.first_owner(p_family text, p_name text) returns text
language plpgsql set search_path = '' as $$
declare
  v_token text;
  v_group uuid;
  v_profile uuid;
begin
  perform pg_advisory_xact_lock(hashtext('first_owner'));
  if p_family is null or p_name is null or btrim(p_family) in ('', 'FAMILY NAME') or btrim(p_name) in ('', 'YOUR NAME')
     or length(btrim(p_family)) > 200 or length(btrim(p_name)) > 200
     or p_family ~ '[[:cntrl:]]' or p_name ~ '[[:cntrl:]]' then
    raise exception 'Fill in the family name and your name in the last line. Nothing was changed.';
  end if;
  if (select count(*) from supabase_migrations.schema_migrations where version in ('20261222114000', '20261222115000')) <> 2 then
    raise exception 'The new version of the database is not there yet. Nothing was changed.';
  end if;
  if exists (select 1 from public.groups) then
    raise exception 'A family already exists. Nothing was changed.';
  end if;
  insert into public.consent_text_versions (kind, text_version) values
    ('privacy_notice', 'privacy-6ea4c30d'),
    ('family_visibility', 'family-2de4dd76'),
    ('managed_adult', 'managed-086e0dea'),
    ('parental', 'parental-fab506db')
  on conflict do nothing;
  if (select count(*) from (select distinct on (kind) kind, text_version from public.consent_text_versions order by kind, published_at desc, text_version desc) t
      where t.text_version in ('privacy-6ea4c30d', 'family-2de4dd76', 'managed-086e0dea', 'parental-fab506db', 'disclaimer-ca2e694a')) <> 5 then
    raise exception 'The published texts are not the expected ones. Nothing was changed.';
  end if;
  -- two random version 4 UUIDs (244 random bits), hashed to the 32 bytes that a token has; only the token's SHA-256 is stored
  v_token := translate(rtrim(encode(sha256((gen_random_uuid()::text || gen_random_uuid()::text)::bytea), 'base64'), '='), '+/', '-_');
  insert into public.groups (name, created_by) values (btrim(p_family), null) returning id into v_group;
  insert into public.profiles (group_id, account_id, full_name) values (v_group, null, btrim(p_name)) returning id into v_profile;
  insert into public.invites (group_id, token_hash, role, claim_profile_id, created_by, expires_at)
    values (v_group, sha256(v_token::bytea), 'owner', v_profile, null, now() + interval '7 days');
  return 'https://fhr-web.pages.dev/join#t=' || v_token;
end $$;
select pg_temp.first_owner('FAMILY NAME', 'YOUR NAME') as secret_invite_link;
