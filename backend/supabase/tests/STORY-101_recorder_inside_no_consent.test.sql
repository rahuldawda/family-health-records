-- STORY-101, security re-check of PR #29, L29: a recorder who is still a member of the family, but has withdrawn their OWN consent (so app.group_of is null for them),
-- can still withdraw the consent they recorded. Not a protected test.
begin;
select plan(3);
\ir fixtures/rls_fixture.psql
create function pg_temp.wd(p_actor uuid, p_profile uuid) returns text language plpgsql as $$
declare r jsonb; m text;
begin set local role service_role; r := public.withdraw_managed_consent(p_actor, p_profile, '2026-12-20 10:00:00+00'); reset role; return case when r ? 'undo_until' then 'ok' else r::text end;
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
update public.consent_records set withdrawn_at = '2026-12-10 10:00:00+00' where account_id = '00000000-0000-0000-0000-0000000000a2' and kind = 'privacy_notice';
select is(app.group_of('00000000-0000-0000-0000-0000000000a2'), null::uuid, 'STORY-101 L29 C has withdrawn their own consent: group_of is null although the membership is still in G1');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7'), 'ok', 'STORY-101 L29 C can still withdraw the consent they recorded for P_X');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c7'), 'forbidden', 'STORY-101 L29 (control) a member who recorded nothing is still forbidden inside the family');
select * from finish();
rollback;
