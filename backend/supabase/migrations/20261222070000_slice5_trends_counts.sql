-- Slice 5 fixes, S5-B7 (STORY-026 states of the Trends tab; docs/design/contracts/S5-B7.md "waiting"). Forward-only.
-- Counts only, so the Trends tab can show "n values are waiting to be checked" without reading a single value: no value, name, id, page or date leaves this function.
-- One row per marker code (null for values the dictionary did not match). SECURITY INVOKER with an empty search_path: the RLS on lab_values and documents applies, and a profile without
-- live consent gives nothing (the same helper as chart_values, decision D1), for every caller. Called with POST (an RPC body), like chart_values, so the profile id never sits in a URL (the client's rule: PostgREST 16.8 also answers a GET, checked 22 Dec 2026). Rows are the profile's:
--   confirmed_count   confirmed values eligible for the chart (the rule of chart_values: the document is ready or purging, or gone),
--   unverified_count  auto_accepted values eligible for the chart (drawn hollow),
--   pending_count     pending values of a ready document that is not in the trash (waiting to be checked). Rejected values and those of unfinished or trashed uploads are never counted.
--   report_count     the same number on every row: the person's ready, non-trashed documents. When there are reports but no counted values, one row (marker_code null, zero counts) carries it.
-- No rows at all means: no live consent, or no reports and no values (the client reads report_count as 0). No error words are raised.
create function public.trends_counts(p_profile uuid)
returns table (
  marker_code      text,
  confirmed_count  integer,
  unverified_count integer,
  pending_count    integer,
  report_count     integer
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_reports integer;
begin
  if p_profile is null or not (select app.profile_records_live(p_profile)) then
    return;
  end if;
  -- the person's reports: ready documents that are not in the trash, under the caller's RLS (a count, nothing else of them)
  select count(*)::integer into v_reports from public.documents d where d.profile_id = p_profile and d.status = 'ready' and d.deleted_at is null;
  return query
    select v.marker_code,
           (count(*) filter (where v.verification_status = 'confirmed'))::integer,
           (count(*) filter (where v.verification_status = 'auto_accepted'))::integer,
           (count(*) filter (where v.verification_status = 'pending'))::integer,
           v_reports
      from public.lab_values v
     where v.profile_id = p_profile
       and (
         (v.verification_status in ('auto_accepted', 'confirmed')
          and (v.document_id is null
               or exists (select 1 from public.documents d where d.id = v.document_id and d.status in ('ready', 'purging'))))
         or
         (v.verification_status = 'pending'
          and exists (select 1 from public.documents d where d.id = v.document_id and d.status = 'ready' and d.deleted_at is null))
       )
     group by v.marker_code
     order by v.marker_code nulls last;
  -- no value rows but reports: one row with no marker and zero counts, so the report count still reaches the client
  if not found and v_reports > 0 then
    return query select null::text, 0, 0, 0, v_reports;
  end if;
end
$$;
revoke all on function public.trends_counts(uuid) from public, anon;
grant execute on function public.trends_counts(uuid) to authenticated;
