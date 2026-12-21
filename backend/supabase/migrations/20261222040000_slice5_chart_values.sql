-- Slice 5, PR S5-B6 (STORY-013 AC6, STORY-083 AC8, STORY-094, STORY-026, STORY-027; security note docs/security/S5-B6-plan.md section 2). Forward-only.
-- The chart read: one SECURITY INVOKER function, called with POST (an RPC), so marker codes and the profile id never sit in a URL. It runs with the caller's
-- rights, so the RLS on lab_values, documents and profiles applies. No view, no materialized view, no cache table, no SECURITY DEFINER read.

-- ---------- the consent helper (team lead decision D1, 21 Dec 2026)
-- True when the person the profile is about has live consent for records to be used: the consent branch of app.can_write_profile, without its role part.
-- The invoker function cannot call app.managed_consent_live (no EXECUTE for authenticated). A profile whose consent is withdrawn (P_Y) or whose child waits for
-- the owner's approval (P_K) answers false, also for the owner and the creator, who may see it only to fix or remove it.
-- Another family's profile and a missing one answer false, never an error, so it cannot be used to probe. Takes no actor, returns a boolean only.
create function app.profile_records_live(p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case
             when p.account_id is not null then app.subject_has_consent(p.account_id)
             else exists (select 1 from public.consent_records c
                           where c.subject_profile_id = p.id and c.kind = 'managed_adult' and c.withdrawn_at is null)
               or (p.approved_at is not null and exists (select 1 from public.consent_records c
                           where c.subject_profile_id = p.id and c.kind = 'parental' and c.withdrawn_at is null))
           end
      from public.profiles p
     where p.id = p_profile and p.group_id = (select app.my_group_id())
  ), false)
$$;
revoke all on function app.profile_records_live(uuid) from public, anon;
grant execute on function app.profile_records_live(uuid) to authenticated;

-- ---------- the chart read
-- Rows: the profile's confirmed and auto_accepted values (pending and rejected never; STORY-013 AC6), not those of an unfinished upload, trashed documents'
-- values included with source_deleted = true (STORY-083 AC1, AC8), purged documents' values included (document_id null). Nothing at all for a profile
-- without live consent. Columns are the least the chart needs: no raw_text, source_summary, bbox, confidence, origin, verified_by or verified_at.
-- p_markers: null = every marker; else 1 to 10 entries (the series maximum, mirrored from the core chart config), each 1 to 100 characters.
-- Anything else raises P0001 `invalid_markers`, with no marker text in the message.
-- The document check reads `documents` under the caller's RLS: a document the caller cannot see leaves the value out (safe side).
create function public.chart_values(p_profile uuid, p_markers text[] default null)
returns table (
  id                  uuid,
  profile_id          uuid,
  document_id         uuid,
  page_no             integer,
  marker_code         text,
  value_normalised    numeric,
  unit_normalised     text,
  value_original      text,
  unit_original       text,
  ref_low             numeric,
  ref_high            numeric,
  ref_range_text      text,
  flag                text,
  taken_on            date,
  verification_status text,
  source_deleted      boolean
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if p_markers is not null and (
       cardinality(p_markers) not between 1 and 10
       or array_ndims(p_markers) <> 1
       or exists (select 1 from unnest(p_markers) m where m is null or char_length(m) not between 1 and 100)
     ) then
    raise exception 'invalid_markers' using errcode = 'P0001';
  end if;
  if p_profile is null or not (select app.profile_records_live(p_profile)) then
    return;
  end if;
  return query
    select v.id, v.profile_id, v.document_id, v.page_no, v.marker_code, v.value_normalised, v.unit_normalised, v.value_original, v.unit_original,
           v.ref_low, v.ref_high, v.ref_range_text, v.flag, v.taken_on, v.verification_status, v.source_deleted
      from public.lab_values v
     where v.profile_id = p_profile
       and v.verification_status in ('auto_accepted', 'confirmed')
       and (v.document_id is null
            or exists (select 1 from public.documents d where d.id = v.document_id and d.status in ('ready', 'purging')))
       and (p_markers is null or v.marker_code = any (p_markers))
     order by v.marker_code, v.taken_on, v.id;
end
$$;
revoke all on function public.chart_values(uuid, text[]) from public, anon;
grant execute on function public.chart_values(uuid, text[]) to authenticated;
