-- STORY-117, security Low: the way back after a fault. Values that were accepted without a person in a given period go back to "Values to check", where a person decides.
-- Forward-only. Database owner only (the SQL editor): no client role and not the server role can call it, so a leaked server key cannot empty the charts. It returns a count and nothing else. Steps: docs/architecture/auto-accept-floors.md section 6.
-- It is the ONE exception to "no way back to Values to check" (ADR-012, lab_values_never_back_to_pending), and only for a value no person has confirmed or changed
-- (`auto_accepted`: a confirmation or a correction makes it `confirmed`).

-- ---------- when a value was accepted by itself. lab_values has no time of its own, and a report's time is lost when the report is purged. Server-only, beside app.settings:
-- ids and a time, no client reads or writes it, and the pinned column list of lab_values does not change. The row goes with its value.
create table app.auto_accepted (
  lab_value_id uuid primary key references public.lab_values (id) on delete cascade,
  accepted_at  timestamptz not null default now()
);
alter table app.auto_accepted enable row level security;
alter table app.auto_accepted force row level security;
revoke all on table app.auto_accepted from public, anon, authenticated, service_role;
insert into app.auto_accepted (lab_value_id, accepted_at)
  select v.id, d.created_at from public.lab_values v join public.documents d on d.id = v.document_id where v.verification_status = 'auto_accepted';

create function app.lab_values_note_accepted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into app.auto_accepted (lab_value_id) values (new.id);
  return null;
end
$$;
revoke all on function app.lab_values_note_accepted() from public, anon, authenticated;
-- AFTER the gate: a downgraded value is `pending` by now and gets no row
create trigger lab_values_note_accepted after insert on public.lab_values for each row
  when (new.verification_status = 'auto_accepted') execute function app.lab_values_note_accepted();

-- ---------- the history says it happened
alter table public.change_history drop constraint change_history_action_check;
alter table public.change_history add constraint change_history_action_check
  check (action in ('correct_reading', 'delete_reading', 'restore_reading', 'edit_report', 'delete_report', 'restore_report', 'recall_reading'));

-- the rule of 20261222108000, with the recall let through: a setting that only the function below sets (a client has no way to), no signed-in caller, from auto_accepted only
create or replace function app.lab_values_never_back_to_pending()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.verification_status <> 'pending' and new.verification_status = 'pending'
     and not (old.verification_status = 'auto_accepted' and (select auth.uid()) is null and current_setting('app.recalling', true) is not distinct from 'on') then
    raise exception 'invalid_transition' using errcode = '42501';
  end if;
  return new;
end
$$;

-- ---------- the recall. The period is [p_from, p_to) of accepted_at; p_marker_code narrows it to one test. A value whose report is in Trash or gone is NOT moved: a waiting
-- value goes with its report at the purge and is shown on no screen, so it would be lost. Those stay in the charts and are counted by the check query of section 6.
create function public.recall_auto_accepted(p_from timestamptz, p_to timestamptz, p_marker_code text default null)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if (select auth.uid()) is not null then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to) or p_from >= p_to or p_marker_code = '' then
    raise exception 'bad_request' using errcode = 'P0001';
  end if;
  -- the reports are held first: a move to Trash at the same moment either commits before (and its values are left) or waits for this call
  perform 1 from public.documents d
   where d.deleted_at is null and d.id in (select v.document_id from public.lab_values v join app.auto_accepted a on a.lab_value_id = v.id
                                            where v.verification_status = 'auto_accepted' and a.accepted_at >= p_from and a.accepted_at < p_to)
   order by d.id for share;
  perform set_config('app.recalling', 'on', true);
  with moved as (
    -- the status is checked again on the locked row: a person's confirmation that commits first wins
    update public.lab_values v
       set verification_status = 'pending', version = v.version + 1
      from public.documents d, app.auto_accepted a
     where d.id = v.document_id and d.deleted_at is null and not v.source_deleted
       and a.lab_value_id = v.id and v.verification_status = 'auto_accepted' and a.accepted_at >= p_from and a.accepted_at < p_to
       and (p_marker_code is null or v.marker_code = p_marker_code)
    returning v.id, v.profile_id, v.document_id, v.value_original, v.unit_original, v.value_normalised, v.unit_normalised, v.marker_code, v.flag, d.doc_type, d.doc_date
  ), logged as (
    insert into public.change_history (profile_id, document_id, lab_value_id, action, before, after)
    select m.profile_id, m.document_id, m.id, 'recall_reading', c.content || '{"verification_status": "auto_accepted"}', c.content || '{"verification_status": "pending"}'
      from moved m
     cross join lateral (select jsonb_build_object('value_original', m.value_original, 'unit_original', m.unit_original, 'value_normalised', m.value_normalised,
                                                   'unit_normalised', m.unit_normalised, 'marker_code', m.marker_code, 'flag', m.flag, 'doc_type', m.doc_type, 'doc_date', m.doc_date) as content) c
    returning 1
  )
  select count(*)::integer into v_count from logged;
  perform set_config('app.recalling', '', true);
  return v_count;
end
$$;
revoke all on function public.recall_auto_accepted(timestamptz, timestamptz, text) from public, anon, authenticated, service_role;
