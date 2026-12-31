-- STORY-086 AC9: a person's login has exactly one Google account, the one it was made with (docs/security/THREAT_MODEL.md, S5b).
-- Supabase Auth (read in v2.199.0) adds a second identity to an existing user in two cases, and asks the Before User Created hook in neither, because no user is made:
--   1. another Google account carries the same email address (internal/models/linking.go, LinkAccount), and
--   2. /token?grant_type=id_token is called with link_identity and a member's access token (internal/api/token_oidc.go). "Manual linking off" does not cover this one.
-- Whoever holds the second Google account would then be signed in as the member. This trigger refuses the second identity; Auth rolls the sign-in back and gives no session.
-- The first identity of a user is allowed: that is joining. Signing in again only updates the row.
-- A person who really moves to a new Google account: docs/ops/NEW_GOOGLE_ACCOUNT.md.
create function app.one_identity_per_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- two sign-ins at the same moment: the second waits here and then sees the first one's row
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text, 86));
  -- the same identity again is not a second one; the table's own unique key answers for that
  if exists (select 1 from auth.identities i
              where i.user_id = new.user_id and (i.provider, i.provider_id) is distinct from (new.provider, new.provider_id)) then
    raise exception 'a login has one Google account' using errcode = 'P0001'; -- for the Auth log; not a word our functions pass on (STORY-096 AC6)
  end if;
  return new;
end
$$;
revoke all on function app.one_identity_per_user() from public, anon, authenticated;

create trigger one_identity_per_user before insert or update of user_id on auth.identities
  for each row execute function app.one_identity_per_user();
