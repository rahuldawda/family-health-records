-- STORY-101 AC10 (decided 23 Dec 2026) and STORY-064: a new record of consent names the text the screen showed, and only the CURRENT published version of its kind is taken.
--   public.undo_managed_consent_withdrawal(p_actor, p_profile_id, p_method, p_attested, p_text_version, p_now)   service_role only
--   public.create_managed_profile(..., p_text_version, ...)                                                      service_role only
-- Current = the newest published_at of the kind that is not after now.
begin;
select plan(16);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.svc(q text) returns text language plpgsql as $f$
declare r text; m text;
begin set local role service_role; execute q into r; reset role; return 'ok';
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $f$;
create function pg_temp.undo(p_version text) returns text language sql as
  $f$ select pg_temp.svc(format('select public.undo_managed_consent_withdrawal(%L, %L, %L, true, %L)', pg_temp.id('a2'), pg_temp.id('c7'), 'oral', p_version)) $f$;
create function pg_temp.create_person(p_dob date, p_version text, p_method text) returns text language sql as
  $f$ select pg_temp.svc(format('select public.create_managed_profile(%L, %L, %L, %L, %L, %L, %L, true)', pg_temp.id('a2'), pg_temp.id('b1'), 'Nani New', p_dob, 'other', p_version, p_method)) $f$;
create function pg_temp.records() returns text language sql as
  $f$ select string_agg(text_version || case when withdrawn_at is null then ' live' else ' withdrawn' end, ', ' order by (withdrawn_at is null), text_version) from public.consent_records where subject_profile_id = pg_temp.id('c7') $f$;

-- v1 is the fixture's text; C recorded P_X with it and then withdrew; v2 is published since, v3 is dated tomorrow
update public.consent_text_versions set published_at = now() - interval '2 days' where kind in ('managed_adult', 'parental');
update public.consent_records set withdrawn_at = now() - interval '1 hour', granted_at = now() - interval '1 day' where subject_profile_id = pg_temp.id('c7');
insert into public.consent_text_versions (kind, text_version, published_at) values
  ('managed_adult', 'managed-10100002', now() - interval '1 minute'), ('managed_adult', 'managed-10100003', now() + interval '1 day'),
  ('parental', 'parental-10100002', now() - interval '1 minute');

select is(to_regprocedure('public.undo_managed_consent_withdrawal(uuid,uuid,text,boolean,timestamptz)')::text, null, 'STORY-101 AC10 the form without a text version no longer exists');
select is((select has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute') from pg_proc p where p.oid = 'public.undo_managed_consent_withdrawal(uuid,uuid,text,boolean,text,timestamptz)'::regprocedure), false,
          'STORY-101 AC10 only the server may run it');
select is(pg_temp.undo('managed-985a8bdb'), 'consent_missing', 'STORY-101 AC10 the older version, the one the withdrawn record has, is refused');
select is(pg_temp.undo(null), 'consent_missing', 'STORY-101 AC10 no version is refused');
select is(pg_temp.undo('managed-10100003'), 'consent_missing', 'STORY-101 AC10 a version not published yet is refused');
select is(pg_temp.undo('managed-deadbeef'), 'consent_missing', 'STORY-101 AC10 an unknown version is refused');
select is(pg_temp.undo('parental-10100002'), 'consent_missing', 'STORY-101 AC10 the current version of the other kind is refused');
select is(pg_temp.records(), 'managed-985a8bdb withdrawn', 'STORY-101 AC10 and none of those wrote anything');
select is(pg_temp.undo('managed-10100002'), 'ok', 'STORY-101 AC10 the current version is taken; the one dated tomorrow does not make it stale');
select is(pg_temp.records(), 'managed-985a8bdb withdrawn, managed-10100002 live', 'STORY-101 AC10 the new record names what was shown; the old record keeps its version');

select is(pg_temp.create_person('1950-01-01', 'managed-985a8bdb', 'oral'), 'consent_missing', 'STORY-064 a new adult needs the current text: an older published one is refused');
select is(pg_temp.create_person('1950-01-01', 'managed-10100003', 'oral'), 'consent_missing', 'STORY-064 and so is one not published yet');
select is(pg_temp.create_person('2016-01-01', 'parental-2ce4c48d', 'button'), 'consent_missing', 'STORY-064 a new child needs the current parental text');
select is((select count(*)::int from public.profiles where full_name = 'Nani New'), 0, 'STORY-064 nothing was written by a refused call');
select is(pg_temp.create_person('1950-01-01', 'managed-10100002', 'oral'), 'ok', 'STORY-064 with the current text the person is added');
select is(pg_temp.create_person('2016-01-01', 'parental-10100002', 'button'), 'ok', 'STORY-064 and so is a child');
select * from finish();
rollback;
