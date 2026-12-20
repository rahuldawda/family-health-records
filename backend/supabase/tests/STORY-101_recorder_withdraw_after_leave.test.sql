-- STORY-101 / security review M5: a person who recorded a managed adult's or a child's consent can still WITHDRAW it after they have left or been removed from the
-- family (public.withdraw_managed_consent, 20261221020200), but cannot read the profile, undo the withdrawal, or read their old records about the profiles. Not a protected test.
-- The leaving itself is simulated with plain updates (the move is S4-5 and S4-6): C (a2, who recorded consent for P_X, P_K and P_K2) now owns a new family b3.
begin;
select plan(17);
\ir fixtures/rls_fixture.psql

create function pg_temp.wd(p_actor uuid, p_profile uuid, p_now timestamptz default '2026-12-20 10:00:00+00') returns text language plpgsql as $$
declare r jsonb; m text;
begin set local role service_role; r := public.withdraw_managed_consent(p_actor, p_profile, p_now); reset role; return case when r ? 'undo_until' then 'ok' else r::text end;
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.undo(p_actor uuid, p_profile uuid) returns text language plpgsql as $$
declare m text;
begin set local role service_role; perform public.undo_managed_consent_withdrawal(p_actor, p_profile, 'oral', true, '2026-12-20 12:00:00+00'); reset role; return 'ok';
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.n(p_account uuid, q text) returns int language plpgsql as $$
declare r int; begin perform pg_temp.act(p_account); execute q into r; reset role; return r; end $$;

insert into public.groups (id, name, created_by) values ('00000000-0000-0000-0000-0000000000b3', 'C new family', '00000000-0000-0000-0000-0000000000a2');
update public.profiles set group_id = '00000000-0000-0000-0000-0000000000b3' where id = '00000000-0000-0000-0000-0000000000c2';
update public.memberships set group_id = '00000000-0000-0000-0000-0000000000b3', role = 'owner' where account_id = '00000000-0000-0000-0000-0000000000a2';
delete from public.activity_log;

-- what the person outside can and cannot see
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a2', 'select count(*)::int from public.profiles where id in (''00000000-0000-0000-0000-0000000000c7'', ''00000000-0000-0000-0000-0000000000ca'')'), 0, 'STORY-101 M5 C, outside, cannot read the profiles they recorded consent for');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a2', 'select count(*)::int from public.consent_records where subject_profile_id is not null'), 0, 'STORY-101 M5 and no longer reads their own records about them');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a2', 'select count(*)::int from public.consent_records where subject_profile_id is null'), 2, 'STORY-101 M5 (control) their own privacy and family records are still theirs');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a1', 'select count(*)::int from public.consent_records where subject_profile_id = ''00000000-0000-0000-0000-0000000000c7'''), 0, 'STORY-101 M5 (control) the owner still does not read other people''s records through the own-records policy (the owner policy covers family members only)');
-- people with no claim are refused exactly as before
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a6', '00000000-0000-0000-0000-0000000000c7'), 'not_found', 'STORY-101 M5 another family''s member, who recorded nothing: not_found');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000ca'), 'not_found', 'STORY-101 M5 another family''s owner: not_found');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c1'), 'not_found', 'STORY-101 M5 C on someone''s profile they recorded nothing for: not_found');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c9'), 'invalid_target', 'STORY-101 M5 C on a child still waiting for the owner: invalid_target, as in the family');
select is((select count(*)::int from public.consent_records where withdrawn_at is not null), 1, 'STORY-101 M5 none of those refusals changed a record (only the fixture''s own withdrawn one for P_Y is withdrawn)');
-- the withdrawal itself
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7'), 'ok', 'STORY-101 M5 C, outside the family, withdraws the consent they recorded for P_X');
select is((select count(*)::int from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000c7' and kind = 'managed_adult' and withdrawn_at is null), 0, 'STORY-101 M5 the record is withdrawn');
select is((select format('%s|%s|%s|%s', group_id, actor_account_id, profile_id, (invite_id is null and document_id is null and target_account_id is null)) from public.activity_log where action = 'consent_withdraw'),
  '00000000-0000-0000-0000-0000000000b1|00000000-0000-0000-0000-0000000000a2|00000000-0000-0000-0000-0000000000c7|t', 'STORY-101 M5 one ids-only entry, in the PROFILE''s family');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7'), 'not_found', 'STORY-101 M5 a second call: the outsider has no live record any more, not_found');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000ca'), 'ok', 'STORY-101 M5 and an approved child''s parental consent can be withdrawn by the parent the same way');
-- but not undone from outside, and the family can undo
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7'), 'not_found', 'STORY-101 M5 C cannot undo the withdrawal from outside the family');
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7'), 'ok', 'STORY-101 M5 (control) the owner of the family can undo it within 7 days');
select is(has_function_privilege('authenticated', 'app.managed_consent_withdraw_target(uuid,uuid)', 'EXECUTE') or has_function_privilege('service_role', 'app.managed_consent_withdraw_target(uuid,uuid)', 'EXECUTE'), false, 'STORY-101 M5 the new helper is executable by no role');

select * from finish();
rollback;
