-- Slice 4, PR S4-5: leaving the family with the owner's approval (STORY-068). Forward-only; no earlier migration is edited.
-- Contract: docs/testing/SLICE4B_ACCEPTANCE.md section S4-5. The move itself is app.move_member_to_new_group (20261221010000, S4-6): an approval calls it
-- and writes a `leave` entry instead of a `remove` entry. Same rules as the S4-6 functions: SECURITY DEFINER, empty search_path, service_role only,
-- fixed error words, no row data in any error or in the log.

-- ---------- leave_requests (ADR-003): one row per ask. `pending` -> `approved` or `declined`; a declined person may ask again.
create table public.leave_requests (
  id           uuid primary key default gen_random_uuid(),
  account_id   uuid not null references public.accounts (id) on delete cascade,
  group_id     uuid not null references public.groups (id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  requested_at timestamptz not null default now(),
  decided_by   uuid references public.accounts (id) on delete set null,
  decided_at   timestamptz,
  constraint leave_requests_decided_check check ((status = 'pending') = (decided_at is null))
);
-- one open request per person: asking again while one is pending returns it
create unique index leave_requests_one_pending on public.leave_requests (account_id) where status = 'pending';
-- the foreign keys: cascade from an account or a group, set null on the decider
create index leave_requests_account_idx on public.leave_requests (account_id);
-- the owner's list of what waits
create index leave_requests_group_status_idx on public.leave_requests (group_id, status);
create index leave_requests_decided_by_idx on public.leave_requests (decided_by) where decided_by is not null;

alter table public.leave_requests enable row level security;
alter table public.leave_requests force row level security;
-- Clients read, nothing else. The functions below are SECURITY DEFINER, so service_role needs no write privilege on the table at all.
revoke all on table public.leave_requests from public, anon, authenticated, service_role;
grant select on table public.leave_requests to authenticated, service_role;

-- the requester reads their own rows (including "declined"), whichever group they are in now; the owner reads the family's
create policy leave_requests_select_own on public.leave_requests
  for select to authenticated
  using (account_id = (select auth.uid()));
create policy leave_requests_select_owner on public.leave_requests
  for select to authenticated
  using (group_id = (select app.my_group_id()) and (select app.my_role()) = 'owner');

-- A request is moot once the person is no longer in the family it was made to (the owner removed them, STORY-069): the pending row goes with the move.
-- An approval sets its own row to `approved` before the move, so this never touches it.
create function app.leave_requests_on_move()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.leave_requests where account_id = new.account_id and status = 'pending';
  return null;
end
$$;
revoke all on function app.leave_requests_on_move() from public, anon, authenticated, service_role;
create trigger leave_requests_on_move after update of group_id on public.memberships
  for each row when (old.group_id is distinct from new.group_id) execute function app.leave_requests_on_move();

-- ---------- request_leave (STORY-068 AC1, AC8)
-- Order of checks: the actor is in a family (not_found), the actor is not its owner (owner_must_transfer), at most five new requests a day (rate_limited).
-- A second call while one is pending returns the same id and writes nothing. The family is the actor's membership, not app.group_of: someone who withdrew
-- consent or has not yet confirmed their age can still ask to leave.
create function public.request_leave(p_actor uuid, p_now timestamptz default now())
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_group uuid;
  v_role  text;
  v_id    uuid;
begin
  select m.group_id, m.role into v_group, v_role from public.memberships m where m.account_id = p_actor for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if v_role = 'owner' then raise exception 'owner_must_transfer' using errcode = 'P0001'; end if;

  select r.id into v_id from public.leave_requests r where r.account_id = p_actor and r.status = 'pending';
  if found then return v_id; end if;
  if not public.rate_limit_hit(sha256(convert_to('request_leave:' || p_actor::text, 'UTF8')), 5, 86400, p_now) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.leave_requests (account_id, group_id, requested_at) values (p_actor, v_group, coalesce(p_now, now())) returning id into v_id;
  return v_id;
end
$$;
revoke all on function public.request_leave(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.request_leave(uuid, timestamptz) to service_role;

-- ---------- decide_leave (STORY-068 AC2, AC3-AC7, AC9; cells 11-16)
-- Order of checks: the actor's family (not_found), the request is one of that family's (not_found: another family's request and an unknown id are the same
-- answer for everyone), the actor is the owner (forbidden: the requester included, so nobody approves their own), the request is pending (not_pending).
-- Approve: the request is marked, the requester moves out with their own profile (app.move_member_to_new_group), and one `leave` entry goes into the OLD
-- family: the person leaving is the actor, nothing else is set. All in this one transaction: a failing log write leaves the request pending and everything in place.
-- A requester who became the owner in the meantime cannot be approved (owner_must_transfer); the owner can still decline.
create function public.decide_leave(p_actor uuid, p_request_id uuid, p_approve boolean, p_now timestamptz default now())
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_group     uuid := app.group_of(p_actor);
  v_req       public.leave_requests%rowtype;
  v_actor_role text;
  v_req_role  text;
  v_at        timestamptz := coalesce(p_now, now());
begin
  if v_group is null or p_request_id is null or p_approve is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  -- LOCK ORDER (security review L19): memberships first, then the request, the same as remove_member (which locks memberships and then, through the move's
  -- trigger, deletes the pending request). Locking the request first deadlocked against a removal of the same person. So: read the request WITHOUT a lock to
  -- learn whose it is, lock the two memberships in one statement ordered by account id, then lock the request and check it again, because it may have been
  -- decided or deleted while we waited for the memberships.
  select * into v_req from public.leave_requests r where r.id = p_request_id and r.group_id = v_group;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform 1 from public.memberships m where m.group_id = v_group and m.account_id in (p_actor, v_req.account_id) order by m.account_id for update;
  select * into v_req from public.leave_requests r where r.id = p_request_id and r.group_id = v_group for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select m.role into v_actor_role from public.memberships m where m.account_id = p_actor and m.group_id = v_group;
  if v_actor_role is distinct from 'owner' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if v_req.status <> 'pending' then raise exception 'not_pending' using errcode = 'P0001'; end if;

  if not p_approve then
    update public.leave_requests set status = 'declined', decided_by = p_actor, decided_at = v_at where id = v_req.id;
    return jsonb_build_object('status', 'declined');
  end if;

  select m.role into v_req_role from public.memberships m where m.account_id = v_req.account_id and m.group_id = v_group;
  if v_req_role is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if v_req_role = 'owner' then raise exception 'owner_must_transfer' using errcode = 'P0001'; end if;
  update public.leave_requests set status = 'approved', decided_by = p_actor, decided_at = v_at where id = v_req.id;
  perform app.move_member_to_new_group(v_req.account_id);
  insert into public.activity_log (group_id, actor_account_id, action, at) values (v_group, v_req.account_id, 'leave', v_at);
  return jsonb_build_object('status', 'approved');
end
$$;
revoke all on function public.decide_leave(uuid, uuid, boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.decide_leave(uuid, uuid, boolean, timestamptz) to service_role;
