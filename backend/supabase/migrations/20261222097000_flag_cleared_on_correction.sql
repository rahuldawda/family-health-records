-- STORY-014, clinical ruling of 23 Dec 2026 ("High/Low after a person corrects a misread value"): the stored flag was read from the row that the person has just corrected,
-- so when a signed-in person changes the NUMBER the flag is cleared, and High or Low then comes from the range printed on the same report. A change of unit or test alone, and a
-- confirmation, keep it. Ranges are never touched. Writes with no signed-in caller keep what they give. No new grant: the trigger sets the column.
-- The function of 20261222050000 with the flag rule added before the server-set columns; the trigger itself is unchanged.
create or replace function app.lab_values_review_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_vals    boolean;
  v_status  boolean;
  v_doc_ok  boolean;
  v_number  boolean;
  c_digits constant text := '[+-]?[0-9]+(?:\.[0-9]+)?';
  c_plain constant text := '^\s*[+-]?[0-9]+(\.[0-9]+)?\s*$';
  c_bad constant text := '[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]';
begin
  if v_uid is null then
    return new;
  end if;
  v_vals := new.value_original is distinct from old.value_original or new.unit_original is distinct from old.unit_original
         or new.value_normalised is distinct from old.value_normalised or new.unit_normalised is distinct from old.unit_normalised
         or new.marker_code is distinct from old.marker_code;
  v_status := new.verification_status is distinct from old.verification_status;
  if new.verification_status is null then
    raise exception 'invalid_transition' using errcode = '42501';
  end if;
  if not v_vals and not v_status then
    if new is not distinct from old then
      -- a client that sent the row as it is
      if old.source_deleted or old.document_id is null or not app.can_write_profile(old.profile_id) then raise exception 'not_allowed' using errcode = '42501'; end if;
      raise exception 'invalid_transition' using errcode = '42501';
    end if;
    if new.taken_on is distinct from old.taken_on and new.taken_on is not null and (new.taken_on < date '1900-01-01' or new.taken_on > current_date + 1) then
      raise exception 'invalid_value' using errcode = 'P0001';
    end if;
    return new;
  end if;

  select exists (select 1 from public.documents d where d.id = old.document_id and d.status = 'ready' and d.deleted_at is null) into v_doc_ok;
  if old.source_deleted or old.document_id is null or not v_doc_ok or not app.can_write_profile(old.profile_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not ((old.verification_status in ('pending', 'auto_accepted') and new.verification_status in ('confirmed', 'rejected'))
          or (old.verification_status = 'confirmed' and new.verification_status = 'confirmed' and v_vals))
     or (v_vals and new.verification_status <> 'confirmed')
     or (new.verification_status = 'rejected' and v_vals) then
    raise exception 'invalid_transition' using errcode = '42501';
  end if;
  if char_length(new.value_original) > 100 or char_length(new.unit_original) > 50 or char_length(new.unit_normalised) > 50 or char_length(new.marker_code) > 100
     or new.value_normalised in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     -- a data-sanity bound, not a clinical range (security review F1): below 1e15 and at most six decimals
     or abs(new.value_normalised) >= 1e15 or scale(new.value_normalised) > 6
     or new.value_original ~ c_bad or new.unit_original ~ c_bad or new.unit_normalised ~ c_bad or new.marker_code ~ c_bad
     or (new.taken_on is not null and (new.taken_on < date '1900-01-01' or new.taken_on > current_date + 1)) then
    raise exception 'invalid_value' using errcode = 'P0001';
  end if;
  if not public.rate_limit_hit(sha256(convert_to('doc_edit:' || v_uid::text, 'UTF8')), 600, 3600) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  -- the number changed: the printed one, compared as a number when both texts are plain numbers, or the normalised one with no change of unit or test to explain it
  if old.value_original ~ c_plain and new.value_original ~ c_plain then
    -- the digits are cut out: \s above also matches a no-break space, which a cast refuses with an error that quotes the value (security review F1)
    v_number := substring(old.value_original from c_digits)::numeric <> substring(new.value_original from c_digits)::numeric;
  else
    v_number := new.value_original is distinct from old.value_original;
  end if;
  v_number := v_number or (old.value_normalised is not null and new.value_normalised is distinct from old.value_normalised
                           and new.unit_original is not distinct from old.unit_original and new.unit_normalised is not distinct from old.unit_normalised
                           and new.marker_code is not distinct from old.marker_code);
  if v_number then
    new.flag := null;
  end if;
  new.verified_by := v_uid;
  new.verified_at := now();
  return new;
end
$$;
revoke all on function app.lab_values_review_guard() from public, anon, authenticated;
