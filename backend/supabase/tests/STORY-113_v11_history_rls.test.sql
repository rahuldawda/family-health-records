-- v1.1 (OD-039): STORY-113 AC8, the row "Move to Trash with a reason" (the cells of STORY-060).
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql
\ir fixtures/corrections_v11.psql

create temp table cells (n int, who text, doc text, allowed boolean, label text);
insert into cells values
  (1, 'a1', 'f1', true, 'Owner, own profile'), (2, 'a1', 'd3', true, 'Owner, managed person'), (3, 'a1', 'd1', true, 'Owner, the member'),
  (4, 'a2', 'f2', true, 'Caregiver, own profile'), (5, 'a2', 'd4', true, 'Caregiver, managed person'), (6, 'a2', 'd1', true, 'Caregiver, the member'),
  (7, 'a3', 'd1', true, 'Member, own profile, own upload'), (8, 'a3', 'd2', true, 'Member, own profile, uploaded by the caregiver'),
  (9, 'a3', 'd3', false, 'Member, another person'), (10, 'a3', 'f1', false, 'Member, the owner''s profile'),
  (11, 'a4', 'd5', false, 'Viewer, own profile'), (12, 'a4', 'd1', false, 'Viewer, another person'), (13, 'a5', 'd1', false, 'the owner of another family');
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

select * from finish();
rollback;
