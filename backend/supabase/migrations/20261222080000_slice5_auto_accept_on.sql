-- Owner decision O1 (22 Dec 2026): "Auto-accept is fine if the app is confident of what it has read. If there is doubt (accuracy floor), manual confirmation remains."
-- The floors are in packages/core/src/extraction/thresholds.json, chosen from the golden run (docs/architecture/auto-accept-floors.md). This turns the server switch of
-- 20261222050000 (P-M1) on: from here the insert policy admits `auto_accepted` values with origin `parser`. It admits nothing else: a Gemini Nano value, a `confirmed` or
-- `rejected` insert, and every value of a client that is not the document's open upload are refused exactly as before, and clients still cannot read or write app.settings.
-- The floor itself is enforced on the device by routeValue (core); this switch is the server's own off button.
-- To turn auto-accept off again without a deploy: the service role runs `update app.settings set auto_accept_enabled = false;` (existing auto_accepted values stay, drawn as unverified).
-- Security review of PR #120, finding 1 (team lead decision A): the server no longer trusts the client's word. A BEFORE INSERT trigger DOWNGRADES a signed-in client's `auto_accepted` insert to
-- `pending` (never a refusal, so an upload never fails over it) unless EVERY check holds. The first check that fails leaves a fixed reason word in source_summary ({"auto_accept_downgrade": "<word>"}) and in the
-- database log (RAISE LOG, the word only): switch_off, source_not_digital, no_text_layer, no_marker, no_value, no_unit, inequality. Never a value, a name or an id.
--   1. the switch is on;  2. the document is a digital PDF: mime_type application/pdf, not handwritten;  3. the page the value sits on has a document_pages row with text_source = 'text_layer' (so a scan
--   or an OCR page is not digital; the client sends the pages before the values);  4. marker_code, value_normalised and unit_normalised are not null;  5. value_original carries no inequality (< > or their
--   signs);  6. origin = 'parser' (any other origin is left to the insert policy, which refuses it, as before).
-- Left to the device: whether the unit is one the dictionary accepts for that marker (the dictionary lives in packages/core, the database has no copy), the confidence floor and the lookalike holds.
-- Only inserts by a signed-in caller are checked (with no caller, the service role or an owner seed, nothing changes). An UPDATE can never end `auto_accepted` (the review guard of 20261222050000 refuses it).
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

update app.settings set auto_accept_enabled = true;
