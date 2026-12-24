#!/usr/bin/env bash
# STORY-113 and STORY-114 on Android, run by run-maestro.sh after the correction flows: the history holds exactly the changes the flow
# saved, each with its reason (so Cancel and a save without a reason sent nothing), and the stored value is the last one.
# A failure prints the id and the reason codes only, never a value or a reason text. usage: assert-story114.sh <lab_value_id> owner|calm
set -euo pipefail
id="${1:?usage: assert-story114.sh <lab_value_id> owner|calm}"
case "${2:-}" in
  owner)
    history='correct_reading|read_wrong||48|38;correct_reading|other|Made up test words|38|39'
    stored='39|confirmed'
    ;;
  calm)
    history='correct_reading|typed_wrong||48|38'
    stored='38|confirmed'
    ;;
  *) echo "usage: assert-story114.sh <lab_value_id> owner|calm" >&2; exit 2 ;;
esac

query() {
  psql "${SUPABASE_DB_URL:?}" -v ON_ERROR_STOP=1 -v id="${id}" -qtAX
}

got="$(query <<'SQL'
select string_agg(concat_ws('|', action, coalesce(reason_code, ''), coalesce(reason, ''), before->>'value_original', after->>'value_original'), ';' order by at, id)
  from public.change_history where lab_value_id = :'id';
SQL
)"
if [ "${got}" != "${history}" ]; then
  codes="$(query <<'SQL'
select coalesce(string_agg(coalesce(reason_code, 'none'), ',' order by at, id), 'no rows') from public.change_history where lab_value_id = :'id';
SQL
)"
  # which change and which field, by name: enough to find the cause without printing a value or a reason
  IFS=';' read -ra want_rows <<< "${history}"
  IFS=';' read -ra got_rows <<< "${got}"
  names=(action reason_code reason before after)
  differ=""
  for i in "${!want_rows[@]}"; do
    IFS='|' read -ra w <<< "${want_rows[$i]}"
    IFS='|' read -ra g <<< "${got_rows[$i]:-}"
    for j in "${!names[@]}"; do [ "${w[$j]:-}" = "${g[$j]:-}" ] || differ="${differ} change$((i + 1)).${names[$j]}"; done
  done
  echo "::error title=STORY-114 history::lab_value ${id}: not the expected changes (reason codes found: ${codes}; changes: ${#got_rows[@]} of ${#want_rows[@]}; differing:${differ:- none})"
  exit 1
fi

got="$(query <<'SQL'
select value_original || '|' || verification_status from public.lab_values where id = :'id';
SQL
)"
if [ "${got}" != "${stored}" ]; then
  echo "::error title=STORY-114 stored value::lab_value ${id}: the stored value or status is not the expected one"
  exit 1
fi
echo "assert-story114: ok (${2}, lab_value ${id})"
