-- Owner decision O1 (22 Dec 2026): "Auto-accept is fine if the app is confident of what it has read. If there is doubt (accuracy floor), manual confirmation remains."
-- The floors are in packages/core/src/extraction/thresholds.json, chosen from the golden run (docs/architecture/auto-accept-floors.md).
-- This migration does NOT turn auto-accept on, whatever its file name says: the server switch of 20261222050000 (P-M1) stays off (security review of PR #125, C1: a merge
-- applies migrations to the hosted project, and the open findings must be closed first). It adds the gate below, which holds once the switch is on.
-- To turn it on later: a NEW migration holding `update app.settings set auto_accept_enabled = true;`, after the owner's decision (conditions in
-- docs/architecture/auto-accept-floors.md, section 6). To turn it off again without a deploy, the service role sets it to false (existing auto_accepted values stay, drawn
-- as unverified).
-- Who may insert a value is unchanged: any signed-in writer for the profile (app.can_write_profile) may add values to an open upload (status `uploading`), not only the
-- account that started it (security M3). Clients cannot read or write app.settings.
-- Security review of PR #120, finding 1 (team lead decision A, and M1 of the second review): the server does not take the client's `auto_accepted` on its word. A BEFORE INSERT trigger
-- DOWNGRADES a signed-in client's `auto_accepted` insert to `pending` (never a refusal, so an upload never fails over it) unless EVERY check holds. The first check that fails leaves a
-- fixed reason word in source_summary ({"auto_accept_downgrade": "<word>"}) and in the database log (RAISE LOG, the word only): switch_off, source_not_digital, no_text_layer,
-- no_marker, no_value, no_unit, inequality, low_confidence. Never a value, a name or an id.
--   1. the switch is on;  2. the document is a PDF (mime_type application/pdf) and not marked handwritten;  3. the page the value sits on has a document_pages row with
--   text_source = 'text_layer' (not 'ocr', not 'embedded_ocr', not missing; the client sends the pages before the values);  4. marker_code, value_normalised and unit_normalised are
--   not null;  5. value_original carries no leading inequality (< > or their signs);  6. confidence is not null and at least 0.99, the digital floor of
--   packages/core/src/extraction/thresholds.json (a core test keeps the two equal);  7. origin = 'parser' (any other origin is left to the insert policy, which refuses it, as before).
-- What the server cannot prove: how a page was read. text_source and confidence are the client's own report, so these checks stop a bug or an old build, not a writer who sends
-- false ones. A client that labels a scanner's OCR layer `text_layer` passes check 3.
-- Left to the device: whether the unit is one the dictionary accepts for that marker (the dictionary lives in packages/core, the database has no copy) and the lookalike holds.
-- Only inserts by a signed-in caller are checked (with no caller, the service role or an owner seed, nothing changes). An UPDATE can never end `auto_accepted` (the review guard of 20261222050000 refuses it).
alter table public.document_pages
  drop constraint document_pages_text_source_check,
  add constraint document_pages_text_source_check check (text_source in ('text_layer', 'embedded_ocr', 'ocr'));
create function app.lab_values_auto_accept_gate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text;
begin
  if new.verification_status is distinct from 'auto_accepted' or new.origin is distinct from 'parser' or (select auth.uid()) is null then
    return new;
  end if;
  if not app.auto_accept_enabled() then
    v_reason := 'switch_off';
  elsif not exists (select 1 from public.documents d where d.id = new.document_id and d.mime_type = 'application/pdf' and not d.is_handwritten) then
    v_reason := 'source_not_digital';
  elsif not exists (select 1 from public.document_pages g where g.document_id = new.document_id and g.page_no = new.page_no and g.text_source = 'text_layer') then
    v_reason := 'no_text_layer';
  elsif new.marker_code is null then
    v_reason := 'no_marker';
  elsif new.value_normalised is null then
    v_reason := 'no_value';
  elsif new.unit_normalised is null then
    v_reason := 'no_unit';
  elsif new.value_original ~ '^\s*[<>\u2264\u2265]' then
    v_reason := 'inequality';
  elsif new.confidence is null or new.confidence < 0.99::real then
    v_reason := 'low_confidence';
  end if;
  if v_reason is not null then
    new.verification_status := 'pending';
    if (new.source_summary is null or jsonb_typeof(new.source_summary) = 'object') and octet_length(coalesce(new.source_summary::text, '')) < 8000 then
      new.source_summary := coalesce(new.source_summary, '{}'::jsonb) || jsonb_build_object('auto_accept_downgrade', v_reason);
    end if;
    raise log 'auto_accept_downgrade: %', v_reason;
  end if;
  return new;
end
$$;
revoke all on function app.lab_values_auto_accept_gate() from public, anon, authenticated;
create trigger lab_values_a_auto_accept_gate before insert on public.lab_values
  for each row execute function app.lab_values_auto_accept_gate();
