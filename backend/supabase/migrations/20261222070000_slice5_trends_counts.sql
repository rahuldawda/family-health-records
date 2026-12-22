-- Slice 5 fixes, S5-B7 (STORY-026 states of the Trends tab; docs/design/contracts/S5-B7.md "waiting"). Forward-only.
-- Counts only, so the Trends tab can show "n values are waiting to be checked" without reading a single value: no value, name, id, page or date leaves this function.
-- One row per marker code (null for values the dictionary did not match). SECURITY INVOKER with an empty search_path: the RLS on lab_values and documents applies, and a profile without
-- live consent gives nothing (the same helper as chart_values, decision D1), for every caller. VOLATILE on purpose: PostgREST serves a volatile function by POST only, so the profile id
-- and marker codes never sit in a URL. Rows are the profile's:
--   confirmed_count   confirmed values eligible for the chart (the rule of chart_values: the document is ready or purging, or gone),
--   unverified_count  auto_accepted values eligible for the chart (drawn hollow),
--   pending_count     pending values of a ready document that is not in the trash (waiting to be checked). Rejected values and those of unfinished or trashed uploads are never counted.
-- A marker with no count in any column has no row. No error words are raised.
create function public.trends_counts(p_profile uuid)
returns table (
  marker_code      text,
  confirmed_count  integer,
  unverified_count integer,
  pending_count    integer
)
language plpgsql
volatile
security invoker
set search_path = ''
as $$
begin
  if p_profile is null or not (select app.profile_records_live(p_profile)) then
    return;
  end if;
  return query
    select v.marker_code,
           (count(*) filter (where v.verification_status = 'confirmed'))::integer,
           (count(*) filter (where v.verification_status = 'auto_accepted'))::integer,
           (count(*) filter (where v.verification_status = 'pending'))::integer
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
end
$$;
revoke all on function public.trends_counts(uuid) from public, anon;
grant execute on function public.trends_counts(uuid) to authenticated;
