-- S5-A12 (STORY-108), final security review of the app's first writes of lab_values. Nothing of 20261222080000 is changed here; these sit beside it.
-- 1. The switch is not touched: it is off after 20261222080000 and is turned on by a later migration, after the owner's decision (docs/architecture/auto-accept-floors.md, 6).
--    The device has its own switch (`autoAcceptOn` in packages/core/src/extraction/thresholds.json), on since OD-036; this server switch is the one that decides.
-- 2. L-b: a signed-in client's insert passes the checks the review guard applies to an edit, plus the raw text and the printed bounds; `source_summary` is the server's alone and
--    `taken_on` is the document's date. A row that fails is refused (`invalid_value`); the app never sends one.
-- 3. M-C: only a lab report's values stay `auto_accepted`; any other document can quote an older result.
-- 4. L-c: `abandon_upload` gives up an open upload, so that it cannot become ready after the person has saved again with other answers.
-- Only inserts by a signed-in caller are checked (with no caller, the service role or an owner seed, nothing changes). Triggers fire in name order: checks, then the gate, then the type.
create function app.lab_values_client_checks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_bad constant text := '[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]';
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  new.source_summary := null;
  new.taken_on := (select d.doc_date from public.documents d where d.id = new.document_id);
  if new.value_normalised in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric) or new.ref_low in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or new.ref_high in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     -- the same data-sanity bound as the review guard (not a clinical range): below 1e15 and at most six decimals
     or abs(new.value_normalised) >= 1e15 or abs(new.ref_low) >= 1e15 or abs(new.ref_high) >= 1e15 or scale(new.value_normalised) > 6 or scale(new.ref_low) > 6 or scale(new.ref_high) > 6
     or new.raw_text ~ c_bad or new.value_original ~ c_bad or new.unit_original ~ c_bad or new.unit_normalised ~ c_bad or new.marker_code ~ c_bad or new.ref_range_text ~ c_bad or new.flag ~ c_bad
     or (new.taken_on is not null and (new.taken_on < date '1900-01-01' or new.taken_on > current_date + 1)) then
    raise exception 'invalid_value' using errcode = 'P0001';
  end if;
  return new;
end
$$;
revoke all on function app.lab_values_client_checks() from public, anon, authenticated;
create trigger lab_values_0_client_checks before insert on public.lab_values
  for each row execute function app.lab_values_client_checks();

create function app.lab_values_lab_report_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- only the parser's: any other origin is left to the insert policy, which refuses it
  if new.verification_status = 'auto_accepted' and new.origin = 'parser' and (select auth.uid()) is not null
     and not exists (select 1 from public.documents d where d.id = new.document_id and d.doc_type = 'lab_report') then
    new.verification_status := 'pending';
    new.source_summary := coalesce(new.source_summary, '{}'::jsonb) || jsonb_build_object('auto_accept_downgrade', 'not_lab_report');
    raise log 'auto_accept_downgrade: %', 'not_lab_report';
  end if;
  return new;
end
$$;
revoke all on function app.lab_values_lab_report_only() from public, anon, authenticated;
create trigger lab_values_b_lab_report_only before insert on public.lab_values
  for each row execute function app.lab_values_lab_report_only();

-- Who may give an upload up is who may finish it (can_i_complete_upload). `created_at` is moved past the 24 hours: mark_upload_ready then refuses it, whichever of the two runs first
-- wins the row, and the nightly expiry removes the object, the row and what came with it. Answers {abandoned}: false for a ready, unknown or someone else's document.
create function public.abandon_upload(p_document_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  update public.documents d set created_at = now() - interval '25 hours'
   where d.id = p_document_id and d.status = 'uploading' and app.can_write_profile(d.profile_id)
     and (d.uploaded_by = (select auth.uid()) or (select app.my_role()) = 'owner');
  get diagnostics v_n = row_count;
  return jsonb_build_object('abandoned', v_n = 1);
end
$$;
revoke all on function public.abandon_upload(uuid) from public, anon;
grant execute on function public.abandon_upload(uuid) to authenticated;
