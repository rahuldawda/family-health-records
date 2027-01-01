-- STORY-125, ADR-014 part 3: one call that answers many waiting values of ONE report. Forward-only: one function added, nothing else changes.
-- Every row is its own save, with the rules of the single call: the same guard, rights, history, activity entries and hourly limit, and the version the person saw. A row that is refused is undone
-- alone and the others stay saved; the answer says for each row whether it was saved. All-or-nothing was refused: one row that somebody else answered would undo the person's other 92.
-- Limits: at most 100 rows a call (the longest real report so far has about 118, which the app sends as two calls; a call stays far below the server's 8 s limit, and a lost answer leaves at most 100 rows to ask about), and every row
-- that is saved is one of the 600 edits an hour. When that is used up, the rows after it are answered `rate_limited` without a try.
-- An answer that was lost can be sent again as it was: a row this person already saved with the same content says so (ok) and is not saved twice.
create function public.answer_readings(p_document_id uuid, p_answers jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_ids     uuid[];
  v_item    jsonb;
  v_answer  text;
  v_row     public.lab_values%rowtype;
  v_range   text;
  v_version integer;
  v_code    text;
  v_state   text;
  v_out     jsonb := '[]'::jsonb;
begin
  if v_uid is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  -- the report is held for the call, so it cannot go to Trash between two rows
  perform 1 from public.documents d where d.id = p_document_id and d.status = 'ready' and d.deleted_at is null and app.can_write_profile(d.profile_id) for share;
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p_answers) is distinct from 'array' or jsonb_array_length(p_answers) not between 1 and 100 or octet_length(p_answers::text) > 200000 then
    raise exception 'bad_request' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements(p_answers) x where coalesce(x->>'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    raise exception 'bad_request' using errcode = 'P0001';
  end if;
  select array_agg(distinct (x->>'id')::uuid) into v_ids from jsonb_array_elements(p_answers) x;
  if cardinality(v_ids) <> jsonb_array_length(p_answers) then raise exception 'bad_request' using errcode = 'P0001'; end if;
  -- all rows first, in one order, so that two people who save the same report wait for each other and never lock each other out
  perform 1 from public.lab_values v where v.id = any (v_ids) and v.document_id = p_document_id order by v.id for update;

  for v_item in select x from jsonb_array_elements(p_answers) with ordinality t (x, n) order by n loop
    v_code := case when v_code = 'rate_limited' then v_code end;
    v_version := null;
    if v_code is null then
      begin
        v_answer := v_item->>'answer';
        select * into v_row from public.lab_values v where v.id = (v_item->>'id')::uuid and v.document_id = p_document_id;
        if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
        if v_row.version is distinct from (v_item->>'version')::integer then
          -- this person's own answer, sent again because the first reply was lost? Everything that is stored is compared: an answer with another number or limit was not saved, and is told so (security review L1)
          if v_row.verified_by = v_uid and v_row.version = (v_item->>'version')::integer + 1
             and (case v_answer
                   when 'same' then v_row.verification_status = 'confirmed' and not exists (select 1 from public.change_history h where h.lab_value_id = v_row.id and h.at = v_row.verified_at)
                   when 'not_result' then v_row.verification_status = 'rejected'
                   when 'change' then v_row.verification_status = 'confirmed' and v_row.marker_code = v_item->>'marker_code' and v_row.value_original = v_item->>'value_original'
                                      and v_row.unit_original is not distinct from v_item->>'unit_original'
                                      and v_row.value_normalised is not distinct from (v_item->>'value_normalised')::numeric and v_row.unit_normalised is not distinct from v_item->>'unit_normalised'
                                      and (not v_item ? 'ref_range_text' or (v_row.ref_range_text is not distinct from nullif(btrim(v_item->>'ref_range_text'), '')
                                           and v_row.ref_low is not distinct from (v_item->>'ref_low')::numeric and v_row.ref_high is not distinct from (v_item->>'ref_high')::numeric))
                   when 'own' then v_row.verification_status = 'confirmed' and v_row.own_test_name = btrim(normalize(v_item->>'own_test_name', nfc)) and v_row.value_original = v_item->>'value_original'
                                   and v_row.unit_original = btrim(coalesce(v_item->>'unit_original', '')) and v_row.ref_range_text is not distinct from nullif(btrim(v_item->>'ref_range_text'), '')
                                   and v_row.ref_low is not distinct from (v_item->>'ref_low')::numeric and v_row.ref_high is not distinct from (v_item->>'ref_high')::numeric
                   else false end) then
            v_version := v_row.version;
          else
            raise exception 'changed_meanwhile' using errcode = 'P0001';
          end if;
        elsif v_answer = 'same' then
          update public.lab_values set verification_status = 'confirmed' where id = v_row.id returning version into v_version;
        elsif v_answer = 'not_result' then
          update public.lab_values set verification_status = 'rejected' where id = v_row.id returning version into v_version;
        elsif v_answer = 'own' then
          v_version := public.save_own_test(v_row.id, v_row.version, v_item->>'own_test_name', v_item->>'value_original', v_item->>'unit_original', v_item->>'ref_range_text',
                                            (v_item->>'ref_low')::numeric, (v_item->>'ref_high')::numeric);
        elsif v_answer = 'change' then
          -- this call carries no reason, so it changes waiting values only
          if v_row.verification_status <> 'pending' then raise exception 'reason_required' using errcode = 'P0001'; end if;
          if not coalesce(app.marker_ok(v_item->>'marker_code'), false) or coalesce(app.blank(v_item->>'value_original'), true) then raise exception 'invalid_value' using errcode = 'P0001'; end if;
          -- the printed range is changed only when it is sent
          v_range := nullif(btrim(v_item->>'ref_range_text'), '');
          if v_item ? 'ref_range_text' and not app.range_ok(v_range, (v_item->>'ref_low')::numeric, (v_item->>'ref_high')::numeric) then raise exception 'invalid_range' using errcode = 'P0001'; end if;
          perform set_config('app.change_reason', jsonb_build_object('table', 'lab_values', 'row', v_row.id, 'action', 'correct_reading', 'code', null, 'reason', null)::text, true);
          update public.lab_values
             set marker_code = v_item->>'marker_code', value_original = v_item->>'value_original', unit_original = v_item->>'unit_original',
                 value_normalised = (v_item->>'value_normalised')::numeric, unit_normalised = v_item->>'unit_normalised', verification_status = 'confirmed',
                 ref_range_text = case when v_item ? 'ref_range_text' then v_range else v_row.ref_range_text end,
                 ref_low = case when v_item ? 'ref_range_text' then (v_item->>'ref_low')::numeric else v_row.ref_low end,
                 ref_high = case when v_item ? 'ref_range_text' then (v_item->>'ref_high')::numeric else v_row.ref_high end
           where id = v_row.id
          returning version into v_version;
          perform set_config('app.change_reason', '', true);
        else
          raise exception 'bad_request' using errcode = 'P0001';
        end if;
      exception when others then
        -- this row alone is undone. Only a word of this list leaves the function: another message could quote what was sent
        get stacked diagnostics v_code = message_text, v_state = returned_sqlstate;
        if v_code not in ('not_allowed', 'changed_meanwhile', 'invalid_transition', 'reason_required', 'invalid_name', 'invalid_value', 'invalid_unit', 'invalid_range', 'rate_limited', 'bad_request') then
          v_code := case when v_state like '22%' then 'invalid_value' else 'failed' end;
        end if;
      end;
    end if;
    v_out := v_out || jsonb_build_array(case when v_code is null then jsonb_build_object('id', v_item->>'id', 'ok', true, 'version', v_version)
                                                                 else jsonb_build_object('id', v_item->>'id', 'ok', false, 'code', v_code) end);
  end loop;
  return v_out;
end
$$;
revoke all on function public.answer_readings(uuid, jsonb) from public, anon;
grant execute on function public.answer_readings(uuid, jsonb) to authenticated;
