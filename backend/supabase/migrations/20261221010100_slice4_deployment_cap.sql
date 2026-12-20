-- Slice 4, PR S4-6: a deployment-wide cap on accounts and groups (security review M6, team-lead default pending the owner's decision).
-- Why: a removal (and an approved leave) now creates a group with an owner who can invite people on the same free-tier project, and each account has its own
-- upload allowance. The two numbers below are the ONLY place the limits live: change them with `create or replace function app.deployment_limits()` in a
-- later migration. Above a limit the answer is the fixed word `deployment_full` (409), and nothing is written.
-- Done with triggers on `accounts` and `groups`, so it holds for every path that creates one: redeem_invite (an account), the move behind remove_member and
-- decide_leave (a group), the bootstrap script (a group), and any later function, without redefining those functions (S4-4 also redefines redeem_invite).
-- An insert that does not create a new row (`on conflict do nothing` for an account that exists) is not counted. A transaction-level advisory lock
-- serialises the count and the insert, so two parallel sign-ups cannot both take the last place.

create function app.deployment_limits()
returns table (max_accounts integer, max_groups integer)
language sql
immutable
set search_path = ''
-- groups: a sanity bound only (security review M7). A removal must never depend on spare room in a cap, so the real limit is the account cap.
as $$ select 60, 1000 $$;
revoke all on function app.deployment_limits() from public, anon, authenticated, service_role;

create function app.accounts_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.accounts a where a.id = new.id) then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('fhr:deployment-cap:accounts', 0));
  if (select count(*) from public.accounts) >= (select l.max_accounts from app.deployment_limits() l) then
    raise exception 'deployment_full' using errcode = 'P0001';
  end if;
  return new;
end
$$;
revoke all on function app.accounts_cap() from public, anon, authenticated, service_role;
create trigger accounts_cap before insert on public.accounts for each row execute function app.accounts_cap();

create function app.groups_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('fhr:deployment-cap:groups', 0));
  if (select count(*) from public.groups) >= (select l.max_groups from app.deployment_limits() l) then
    raise exception 'deployment_full' using errcode = 'P0001';
  end if;
  return new;
end
$$;
revoke all on function app.groups_cap() from public, anon, authenticated, service_role;
create trigger groups_cap before insert on public.groups for each row execute function app.groups_cap();
