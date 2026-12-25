-- STORY-088 AC10 (decision Q3 of the S4-10 compliance review, 20 Dec 2026) and the empty-group rule: a SOLE owner who still looks after people with a live consent cannot delete the account.
-- Contract: docs/testing/s4/S4-10.md. request_account_deletion refuses with P0001 `managed_profiles_remain` (DETAIL = the number of people, nothing else: no name, no id) when the caller owns a group where
--   nobody else has an account, and that group has profiles without an account whose consent (managed_adult or parental) is live. Until each is handed over (then the owner has other members and the
--   code is owner_must_transfer) or withdrawn (STORY-101). owner_must_transfer is checked first. When the last account of a group is purged and no profile is left, the group and its invites go too.
begin;
select plan(22);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.as_call(p_who text, q text) returns text language plpgsql as $f$
declare r text; s text; m text;
begin perform pg_temp.act(pg_temp.id(p_who)); execute q into r; reset role; perform set_config('request.jwt.claims', '', true); return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate, m = message_text; reset role; perform set_config('request.jwt.claims', '', true); return 'err:' || s || ':' || m; end $f$;
create function pg_temp.detail_of(p_who text, q text) returns text language plpgsql as $f$
declare d text;
begin perform pg_temp.act(pg_temp.id(p_who)); execute q; reset role; perform set_config('request.jwt.claims', '', true); return null;
exception when others then get stacked diagnostics d = pg_exception_detail; reset role; perform set_config('request.jwt.claims', '', true); return d; end $f$;
create function pg_temp.svc(q text) returns text language plpgsql as $f$
declare r text; s text; m text;
begin set local role service_role; execute q into r; reset role; return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate, m = message_text; reset role; return 'err:' || s || ':' || m; end $f$;
create function pg_temp.open_requests(p_acct text) returns int language sql as $f$ select count(*)::int from public.deletion_requests where account_id = pg_temp.id(p_acct) and completed_at is null and cancelled_at is null $f$;
create function pg_temp.live_consents(p_acct text) returns int language sql as $f$ select count(*)::int from public.consent_records where account_id = pg_temp.id(p_acct) and kind in ('privacy_notice', 'family_visibility') and withdrawn_at is null $f$;

-- a third family: owner a7 alone, looking after one adult (d1) and one child (d2), both with a live consent; a8 will be a member later
insert into auth.users (id, email) values (pg_temp.id('a7'), 'o3@example.test'), (pg_temp.id('a8'), 'm3@example.test');
insert into public.accounts (id, display_name) values (pg_temp.id('a7'), 'Sole Owner'), (pg_temp.id('a8'), 'Later Member');
insert into public.groups (id, name, created_by) values (pg_temp.id('b3'), 'Fixture family three', pg_temp.id('a7'));
insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by) values (pg_temp.id('d3'), pg_temp.id('b3'), pg_temp.id('a7'), 'Sole Owner', '1972-01-01', null);
insert into public.memberships (account_id, group_id, role, own_profile_id) values (pg_temp.id('a7'), pg_temp.id('b3'), 'owner', pg_temp.id('d3'));
insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at)
  select pg_temp.id(a), k.kind, 'self', k.tv, 'button', '2026-12-01 09:00:00+00' from (values ('a7'), ('a8')) x (a), (values ('privacy_notice', 'privacy-0a1b2c3d'), ('family_visibility', 'family-4e5f6a7b')) k (kind, tv);
insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship, approved_at, approved_by) values
  (pg_temp.id('d1'), pg_temp.id('b3'), null, 'Dora Dependant', '1948-02-02', pg_temp.id('a7'), 'parent', null, null),
  (pg_temp.id('d2'), pg_temp.id('b3'), null, 'Dev Dependant', '2017-03-03', pg_temp.id('a7'), 'child', '2026-12-02 10:00:00+00', pg_temp.id('a7'));
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at) values
  (pg_temp.id('a7'), pg_temp.id('d1'), 'managed_adult', 'caregiver_on_behalf', 'managed-7fd51e33', 'oral', '2026-12-01 10:00:00+00'),
  (pg_temp.id('a7'), pg_temp.id('d2'), 'parental', 'parent', 'parental-a8bb4b97', 'button', '2026-12-01 10:00:00+00');
do $f$ begin if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'age_confirmed_at') then
  update public.accounts set age_confirmed_at = '2026-12-01 09:00:00+00' where id in (pg_temp.id('a7'), pg_temp.id('a8')); end if; end $f$;
insert into public.invites (group_id, token_hash, role, created_by) values (pg_temp.id('b3'), decode(md5('s410-a') || md5('s410-b'), 'hex'), 'member', pg_temp.id('a7'));

-- ---------- refused, and nothing changes
select is(pg_temp.as_call('a7', $$select public.request_account_deletion('app')$$), 'err:P0001:managed_profiles_remain', 'STORY-088 AC10 a sole owner who looks after people with a live consent is refused: managed_profiles_remain');
select is(pg_temp.detail_of('a7', $$select public.request_account_deletion('app')$$), '2', 'STORY-088 AC10 the refusal carries the number of people and nothing else (no name, no id)');
select is(pg_temp.open_requests('a7') + pg_temp.live_consents('a7') - 2, 0, 'STORY-088 AC10 and nothing changed: no request, both consents live');
select is(pg_temp.as_call('a7', $$select public.my_deletion_status()->>'state'$$), 'none', 'STORY-088 AC10 and the status is still none');

-- ---------- withdrawn people do not block, people with a live consent do
select is((pg_temp.svc($$select public.withdraw_managed_consent(pg_temp.id('a7'), pg_temp.id('d1'), now())$$)) like 'err:%', false, 'STORY-101 one person is withdrawn (7-day undo starts)');
select is(pg_temp.detail_of('a7', $$select public.request_account_deletion('app')$$), '1', 'STORY-088 AC10 one person left: still refused, and the count follows');
select is(pg_temp.as_call('a7', $$select public.request_account_deletion('app')$$), 'err:P0001:managed_profiles_remain', 'STORY-088 AC10 still managed_profiles_remain');
select is((pg_temp.svc($$select public.undo_managed_consent_withdrawal(pg_temp.id('a7'), pg_temp.id('d1'), 'oral', true, 'managed-7fd51e33', now())$$)) like 'err:%', false, 'STORY-101 the withdrawal of the first person is undone');
select is(pg_temp.detail_of('a7', $$select public.request_account_deletion('app')$$), '2', 'STORY-088 AC10 an undone withdrawal blocks again: two people');

-- ---------- owner_must_transfer comes first when someone else has an account (the hand-over happened)
insert into public.memberships (account_id, group_id, role, own_profile_id) values (pg_temp.id('a8'), pg_temp.id('b3'), 'member', null);
select is(pg_temp.as_call('a7', $$select public.request_account_deletion('app')$$), 'err:P0001:owner_must_transfer', 'STORY-088 AC10 with another account in the family the code is owner_must_transfer, as before');
delete from public.memberships where account_id = pg_temp.id('a8');

-- ---------- a caregiver (not the owner) is not blocked by this rule: the people stay with the family
select is(pg_temp.as_call('a2', $$select public.request_account_deletion('app') is not null$$), 'true', 'STORY-088 AC10 a caregiver who is not the owner may ask (their managed people stay with the family)');

-- ---------- both withdrawn: allowed
select pg_temp.svc($$select public.withdraw_managed_consent(pg_temp.id('a7'), pg_temp.id('d1'), now())$$);
select pg_temp.svc($$select public.withdraw_managed_consent(pg_temp.id('a7'), pg_temp.id('d2'), now())$$);
select is(pg_temp.as_call('a7', $$select public.request_account_deletion('app') is not null$$), 'true', 'STORY-088 AC10 when every person is handed over or withdrawn the owner may ask');
select is(pg_temp.open_requests('a7'), 1, 'STORY-088 and one request is open');

-- ---------- purge: the group stays while a withdrawn person is still waiting for their own purge, then goes with the last one
update public.deletion_requests set requested_at = now() - interval '8 days', due_by = now() + interval '22 days' where account_id = pg_temp.id('a7');
select is(pg_temp.svc($$select public.purge_account(pg_temp.id('a7'), now())$$), 'true', 'STORY-088 AC5 the account is purged on day 8');
select is((select count(*)::int from public.groups where id = pg_temp.id('b3')), 1, 'STORY-088 the family row stays while the two withdrawn people still wait for their purge');
select is((select count(*)::int from public.profiles where group_id = pg_temp.id('b3')), 2, 'STORY-088 and so do the two profiles (STORY-101 removes them on its own timeline)');
update public.consent_records set granted_at = least(granted_at, now() - interval '9 days'), withdrawn_at = now() - interval '8 days' where subject_profile_id in (pg_temp.id('d1'), pg_temp.id('d2'));
select is(pg_temp.svc($$select public.purge_profile(pg_temp.id('d1'), now())$$), 'true', 'STORY-101 AC12 the first person is purged');
select is((select count(*)::int from public.groups where id = pg_temp.id('b3')), 1, 'STORY-088 the family row stays while one person is left');
select is(pg_temp.svc($$select public.purge_profile(pg_temp.id('d2'), now())$$), 'true', 'STORY-101 AC12 the last person is purged');
select is((select count(*)::int from public.groups where id = pg_temp.id('b3')), 0, 'STORY-088 with no account and no person left the family row is gone');
select is((select count(*)::int from public.invites where group_id = pg_temp.id('b3')), 0, 'STORY-088 and its invites');

-- ---------- control: the other family, which still has a member, is as before
select is(pg_temp.as_call('a5', $$select public.request_account_deletion('web') is not null$$) , 'err:P0001:owner_must_transfer', 'STORY-088 (control) the other family, which still has a member, is unchanged');
select * from finish();
rollback;
