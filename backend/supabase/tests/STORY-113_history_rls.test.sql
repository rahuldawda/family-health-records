-- STORY-113 AC5, AC8, AC9, AC11; ADR-012 e78f0fec sections 1 and 2; PRD role matrix. Red until the migration exists.
-- WAITS: H2 (a trigger that keeps the table append-only against the table owner too). AC11 is checked here by the foreign key rules; the walk through purge_account, purge_profile,
-- decline_child_profile and the under-18 refusal is added with the build.
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql

-- ---------- AC8: correct and move to Trash, per role (the cells of STORY-059 and STORY-060)
create temp table cells (n int, who text, doc text, allowed boolean, label text);
insert into cells values
  (1, 'a1', 'f1', true, 'Owner, own profile'), (2, 'a1', 'd3', true, 'Owner, managed person'), (3, 'a1', 'd1', true, 'Owner, the member'),
  (4, 'a2', 'f2', true, 'Caregiver, own profile'), (5, 'a2', 'd4', true, 'Caregiver, managed person'), (6, 'a2', 'd1', true, 'Caregiver, the member'),
  (7, 'a3', 'd1', true, 'Member, own profile, own upload'), (8, 'a3', 'd2', true, 'Member, own profile, uploaded by the caregiver'),
  (9, 'a3', 'd3', false, 'Member, another person'), (10, 'a3', 'f1', false, 'Member, the owner''s profile'),
  (11, 'a4', 'd5', false, 'Viewer, own profile'), (12, 'a4', 'd1', false, 'Viewer, another person'), (13, 'a5', 'd1', false, 'the owner of another family');
select pg_temp.mk(n, doc) from cells;
create temp table got as select c.*, pg_temp.correct(c.who, c.n, 0, '182', 'read_wrong') as r from cells c order by c.n;
select is(r, case when allowed then 'ok' else 'not_allowed' end, 'STORY-113 AC8 correct: ' || label) from got order by n;
select is(pg_temp.val(n) || ' ' || pg_temp.entries(n), 'confirmed|1820|1820 0', 'STORY-113 AC8 refused: value unchanged, no entry: ' || label) from got where not allowed order by n;
-- the version is checked after the permission (security, Low): a stranger learns nothing from the answer
select is(pg_temp.correct('a5', 9, 99, '182', 'read_wrong'), 'not_allowed', 'STORY-113 AC8 another family with a wrong version is told not_allowed, not changed_meanwhile');
-- Trash, one cell at a time so every cell starts from a report that is not in Trash
create function pg_temp.trash_cell(p_who text, p_doc text) returns text language plpgsql as $f$
declare r text; t boolean;
begin
  r := pg_temp.delrep(p_who, p_doc, 'mistake');
  select deleted_at is not null into t from public.documents where id = pg_temp.id(p_doc);
  if t then perform pg_temp.owner_untrash(p_doc); end if;
  return r || '|' || t::text;
end $f$;
select is(pg_temp.trash_cell(who, doc), case when allowed then 'ok|true' else 'not_allowed|false' end, 'STORY-113 AC8 Trash: ' || label) from cells order by n;

-- ---------- AC9: who reads
delete from public.lab_values where id in (select pg_temp.vid(n) from cells);
select pg_temp.mk(20, 'd3');
select is(pg_temp.correct('a2', 20, 0, '182', 'read_wrong'), 'ok', 'STORY-113 AC9 (setup) one change on the managed person P_X');
create function pg_temp.reads(p_who text, p_profile text) returns text language sql as $f$
  select pg_temp.qa(p_who, format('select count(*) from public.change_history where profile_id = %L and lab_value_id = %L', pg_temp.id(p_profile), pg_temp.vid(20))) $f$;
select is(pg_temp.reads('a1', 'c7'), '1', 'STORY-113 AC9 the owner reads it');
select is(pg_temp.reads('a2', 'c7'), '1', 'STORY-113 AC9 the caregiver reads it');
select is(pg_temp.reads('a3', 'c7'), '1', 'STORY-113 AC9 the member reads it');
select is(pg_temp.reads('a4', 'c7'), '1', 'STORY-113 AC9 the viewer reads it');
select is(pg_temp.reads('a5', 'c7'), '0', 'STORY-113 AC9 the owner of another family gets no entry');
select is(pg_temp.reads('a6', 'c7'), '0', 'STORY-113 AC9 nor a member of another family');
select is(pg_temp.qa('a5', 'select count(*) from public.change_history'), '0', 'STORY-113 AC9 and no count of the first family');
select is(pg_temp.q($$select has_table_privilege('anon', 'public.change_history', 'select')$$), 'false', 'STORY-113 AC9 nobody signed in: no access');
-- withdrawn consent (P_Y) and a child waiting for approval (P_K): the history is seen by exactly those who see the values
select pg_temp.mk(21, 'd7'), pg_temp.mk(22, 'd8');
select is(pg_temp.run(format($q$insert into public.change_history (profile_id, document_id, lab_value_id, action, actor_account_id, reason_code)
  values (%L, %L, %L, 'correct_reading', %L, 'read_wrong')$q$, pg_temp.id(v.p), pg_temp.id(v.d), pg_temp.vid(v.n), pg_temp.id('a2'))), 'ok', 'STORY-113 AC9 (setup) an entry of the hidden person ' || v.p)
  from (values ('c8', 'd7', 21), ('c9', 'd8', 22)) v (p, d, n);
select is(pg_temp.q(format('select count(*) from public.change_history where profile_id in (%L, %L)', pg_temp.id('c8'), pg_temp.id('c9'))), '2', 'STORY-113 AC9 (setup) the two entries exist');
select is(pg_temp.qa(a.who, format('select count(*) from public.change_history where lab_value_id = %L', pg_temp.vid(v.n))), pg_temp.qa(a.who, format('select count(*) from public.lab_values where id = %L', pg_temp.vid(v.n))),
          'STORY-113 AC9 hidden person ' || v.p || ', account ' || a.who || ': the history is hidden exactly when the value is')
  from (values ('a1'), ('a2'), ('a3'), ('a4')) a (who), (values ('c8', 21), ('c9', 22)) v (p, n) order by v.n, a.who;

-- ---------- AC5: append-only
create function pg_temp.write_as(p_role text, p_sql text) returns text language plpgsql as $f$
declare s text;
begin perform pg_temp.act(pg_temp.id('a1')); if p_role <> 'authenticated' then execute format('set local role %I', p_role); end if; execute p_sql; reset role; perform set_config('request.jwt.claims', '', true); return 'ok';
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; perform set_config('request.jwt.claims', '', true); return s; end $f$;
select is(pg_temp.write_as(r.role, w.sql), '42501', 'STORY-113 AC5 ' || r.role || ' cannot ' || w.label)
  from (values ('authenticated'), ('service_role'), ('anon')) r (role),
       (values ('add an entry', format($$insert into public.change_history (profile_id, action) values (%L, 'correct_reading')$$, pg_temp.id('c7'))),
               ('change an entry', $$update public.change_history set reason = 'rewritten'$$),
               ('delete an entry', $$delete from public.change_history$$),
               ('empty the table', $$truncate public.change_history$$)) w (label, sql);
select is(pg_temp.reads('a1', 'c7'), '1', 'STORY-113 AC5 the entry is still there');

-- ---------- AC10, AC11: shape
select is(pg_temp.q($$select confdeltype from pg_constraint where conrelid = 'public.change_history'::regclass and contype = 'f' and confrelid = 'public.profiles'::regclass$$), 'c', 'STORY-113 AC11 the history is deleted with the person');
select is(pg_temp.q($$select confdeltype from pg_constraint where conrelid = 'public.change_history'::regclass and contype = 'f' and confrelid = 'public.accounts'::regclass$$), 'n', 'STORY-113 AC11 when the account that made a change is deleted the entry stays, without the id');
select is(pg_temp.q($$select count(*) from pg_constraint where conrelid = 'public.change_history'::regclass and contype = 'f' and confrelid in ('public.documents'::regclass, 'public.lab_values'::regclass)$$), '0', 'STORY-113 AC12 no foreign key to the report or the value');

select * from finish();
rollback;
