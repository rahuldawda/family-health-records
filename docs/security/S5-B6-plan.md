# S5-B6 plan-stage security requirements: chart data, range status, display unit

Owner: security-engineer · 21 Dec 2026 · Plan row: `docs/stories/SLICE5_6_PLAN.md` S5-B6 (STORY-013 AC6; STORY-074 AC1-5; STORY-094 AC1, 3-5;
STORY-026 AC1-3, 5, 7; STORY-027 AC3-7; STORY-016 AC8; STORY-083 AC8). Builds on the slice 5-6 plan review (row S5-B6, "Every new SQL object"),
the S4-8 trash design (`20261221126000`, `20261221150000`), the documents migration (`20261220185000`), STORY-058 cells 1-16 and the role matrix in
`docs/PRD.md`. Code read on `main` at `5a9b303`.

Every MUST is testable and blocks the merge. Risk: **High**. Every chart, the health summary (S5-B8) and Doctor Mode (S6-B1) read through this object,
so one mistake here shows the wrong person's values, or values nobody checked.

## 0. Facts relied on
| Fact | Source | Status |
| --- | --- | --- |
| The local stack runs PostgreSQL 17.12, `major_version = 17` | `select version()` on the local Supabase db, `backend/supabase/config.toml` | checked 21 Dec 2026 |
| A plain view returned 2 rows to `authenticated` where the table's RLS allowed 1. A view `with (security_invoker = true)` returned 1, and `pg_class.reloptions` shows `{security_invoker=true}` | a probe in a rolled-back transaction on the local db, as `authenticated` | checked 21 Dec 2026 |
| A materialized view returned 2 rows (no RLS), and `ALTER ... ENABLE ROW SECURITY` on it fails: "not supported for materialized views" | same probe | checked 21 Dec 2026 |
| `lab_values_select_visible` filters by visible profile only. Values of a trashed document stay readable, and trash sets `source_deleted` on confirmed and `auto_accepted` values | `20261220185000_slice4_documents.sql:303`, `20261221126000_slice4_trash_purge.sql` | read |
| The owner and a managed person's creator still see a withdrawn adult (P_Y) and a child waiting for approval (P_K), and their rows (STORY-058 cells 14, 15) | `app.managed_profile_visible` | read |
| Clients call RPCs with POST bodies (`packages/core/src/family-api.ts` `post('rest/v1/rpc/...')`) | code | read |
| The PostgREST and PostgreSQL manuals (docs.postgrest.org, postgresql.org) | not reachable from this session | **UNVERIFIED** here. The probes above stand in for the manual on this stack. The builder cites the manual pages, with URL and date, in the PR |

## 1. Assets and trust boundaries
Assets: every chart-eligible `lab_values` row (value, unit, range, flag, date: health data); which markers are asked for, for whom (a marker list says
what is being watched: treat it as health data); the `source_deleted` and unverified flags, which carry patient-safety meaning.
Boundaries: client and PostgREST (the request), PostgREST and Postgres (RLS under the caller's role), and the core `insights/**` functions that turn
rows into series (the O5 status rule).

## 2. Migration shape (MUST)
1. **Number:** `20261222040000` or later in the S5-B6 range, above `main`'s newest when it merges (TL-8). Forward-only. No clash with an open PR today:
   #92 holds `20261222030000` (in S5-B5's range, see the report), and nothing holds `2026122204xxxx`.
2. **One read function, not a view:** `public.chart_values(p_profile uuid, p_markers text[] default null)` (a single `p_marker text` is fine too) returning a table, `language sql` (or
   `plpgsql` for the input check), `stable`, **`security invoker`**, `set search_path = ''`. Why a function and not a view: a view is read with GET, which
   puts the marker codes and the profile id in the URL. URLs end up in proxy and API logs, and marker codes are health data. The client calls it with POST
   only. If the team lead prefers a view, it **must** be created `with (security_invoker = true)`, and the client must still not filter it by marker in a
   URL.
3. **Never** a SECURITY DEFINER function, a plain (owner-rights) view, a materialized view or a cache table over `lab_values`. Each of them bypasses
   RLS (section 0).
4. **What it returns** (least data, the qa-lead's list): `id`, `profile_id`, `document_id`, `page_no`, `marker_code`, `value_normalised`,
   `unit_normalised`, `value_original`, `unit_original`, `ref_low`, `ref_high`, `ref_range_text`, `flag`, `taken_on`, `verification_status`,
   `source_deleted`. It does **not** return `raw_text`, `source_summary`, `bbox`, `confidence`, `origin`, `verified_by` or `verified_at`. "See on report"
   (S5-B10) reads those for one value by id, through RLS.
5. **Which rows** (all of these, on top of the caller's RLS):
   - `profile_id = p_profile`;
   - `verification_status in ('auto_accepted', 'confirmed')` (STORY-013 AC6);
   - the value's document is not `uploading`: `document_id is null` (purged, kept by REQ-032) or the document's status is `ready` or `purging`. An
     unfinished upload's values are not shown, even if they are `auto_accepted`;
   - trashed documents: their confirmed and `auto_accepted` values **are** returned, with `source_deleted = true` (STORY-083 AC1, AC8; S4-8 sets the
     flag). Pending and rejected values are excluded by the status rule (AC4);
   - **profiles without live consent return nothing, for every caller** (decision D1 below): P_Y and P_K give 0 rows, even to the owner and the
     creator, who can see them only to fix or remove them;
   - `p_markers` null means every marker. Otherwise it holds at most the chart's series maximum (STORY-027 AC7; the core config value, mirrored as a
     constant in SQL), each entry 1 to 100 characters. Anything else raises P0001 `invalid_markers`, with no marker text in the message.
6. **Consent helper (D1):** the invoker function cannot call `app.managed_consent_live` (EXECUTE revoked from `authenticated`). Add
   `app.profile_records_live(p_profile uuid) returns boolean`: `security definer`, `set search_path = ''`, `stable`. It is the consent branch of
   `app.can_write_profile` without the role part. It answers false for another family's profile and for a missing one, never an error. EXECUTE is
   revoked from `public` and `anon` and granted to `authenticated`. It returns a boolean only and takes no actor parameter.
7. **Privileges:** `revoke all on function public.chart_values(uuid, text[]) from public, anon; grant execute ... to authenticated;`. No grant to
   `anon`. Nothing new for `service_role`.
8. **Index:** `lab_values_profile_marker_idx (profile_id, marker_code, taken_on desc)` already serves the read. Add no index over value columns.
9. **Errors:** fixed codes only (`invalid_markers`). Register them in `functions/_shared/errors.ts` `OWN_CODES` so the S5-0b mapping passes them
   through, and add the client key.

## 3. Core and UI rules (MUST)
1. `insights/status.ts` (O5 = B, as decided): the printed flag, else the range printed on the same report (`ref_low`, `ref_high` of that row), never
   any other range, and never a range from the dictionary or a population. An unknown status renders "No range on report" and logs a registered code,
   never the value (STORY-074 edge "Error").
2. `insights/series.ts` and `display-unit.ts` take rows as arguments and make no I/O. Conversion factors come from the dictionary only (STORY-094 AC1).
   A unit that cannot be converted is shown as reported and never converted silently (AC5).
3. The unverified style (`auto_accepted`, STORY-026 AC5) and "source deleted" (STORY-083 AC8) are carried by shape and words, never dropped when a point
   is both.
4. `RangeStatus` renders catalogue strings only, with no interpolation of report text into the status word (STORY-074 AC5).
5. The web keeps chart rows in memory only (ADR-006 item 8). Android follows OD-007: only the own profile may be cached, in the encrypted store (that is
   slice 7; S5-B6 caches nothing).

## 4. pgTAP cases I require (`STORY-013_chart_eligibility.test.sql`; the STORY-083 AC8 case in `STORY-083_source_deleted.test.sql`)
Seed inside the test, rolled back. Do not edit the shared fixture.
1. **Status:** one value of each of the four statuses on D_M_M. Each of O, C, M and V gets exactly the `auto_accepted` and `confirmed` ones.
2. **Shape:** `pg_proc.prosecdef = false` and `proconfig` holds `search_path=""` for `chart_values`. `app.profile_records_live` is definer with the empty
   path. No row in `pg_matviews` reads `lab_values`, `documents` or `document_pages`. No plain view in `public` selects from them (every such view has
   `security_invoker=true` in `reloptions`). The result columns equal the list in 2.4 (so `raw_text` and `source_summary` are absent).
3. **Privileges:** `has_function_privilege('anon', 'public.chart_values(uuid,text[])', 'execute')` is false, and `anon` calling it gets 42501.
   `authenticated` has EXECUTE.
4. **Matrix, view every profile:** O, C, M and V each get rows for P_O, P_C, P_M, P_V, P_X and P_K2 (STORY-058 cells 1-4).
5. **Cross-group:** O, C, M and V asking for P_O2, and O2 and M2 asking for P_X, P_Y, P_K and P_K2, each get 0 rows and no error (cells 6-10). A
   random uuid gives 0 rows.
6. **Hidden profiles (D1):** P_Y and P_K give 0 rows to M and V **and to O and C**. Inside the transaction, give P_Y a live `managed_adult` record: all four
   now get its rows (cell 16).
7. **Removed member:** end M's membership, and M gets 0 rows for every profile (cell 12).
8. **Trash:** trash D_M_M (as M). Its confirmed and `auto_accepted` values come back with `source_deleted = true` for O, C, M and V. Its pending value
   does not. Restore it: the flag is false again.
9. **Purge:** a confirmed value whose document was purged (`document_id` null, `source_deleted` true) comes back. An `auto_accepted` one comes back with
   both flags (STORY-083 AC8).
10. **Unfinished upload:** an `auto_accepted` value on an `uploading` document is not returned.
11. **Markers:** `p_markers` null returns all markers. A list returns only those. Each of these raises `invalid_markers`, and `SQLERRM` equals the code
    exactly (no canary text): one entry over the maximum, an empty string, a 101-character entry, and an entry holding `CANARY-MARKER`.
12. **Role change:** C changed to viewer still reads (viewers may view). C's membership ended: 0 rows in the next statement.

Plus, outside pgTAP: unit tests for `insights/**` per the stories, and an int test that calls `rpc/chart_values` through PostgREST with POST and asserts
that the request URL holds no marker code.

## 5. Decisions for the team lead
**D1, charts for a profile whose consent is not live (P_Y withdrawn, P_K waiting), as seen by the owner and the creator.** RLS lets them read those
rows (STORY-058 cells 14, 15: "so the record can be fixed or the profile removed").
- **A)** `chart_values` returns nothing for them, for everyone (rule 2.5). The stories give those two people sight of the record to fix or remove it,
  not trends, a summary or Doctor Mode. This matches `can_write_profile`'s comment ("seeing a profile whose consent is withdrawn ... is not a licence")
  and the B4 contract (OPEN-2: those rows cannot be chosen).
- **B)** follow RLS: the owner and the creator see trends of a withdrawn adult.
Recommendation: **A**. If the team lead reads CONSENT.md 4.1 as needing B, the owner decides (it changes how withdrawn data is used).

**D2, view or function.** The qa-lead's plan (`docs/testing/s5/S5-B6.md`, D1) recommends a `security_invoker` view. Both apply RLS. The view is read
with GET and filtered in the URL, so the marker codes travel in the URL. Recommendation: the function, called with POST (rule 2.2).

**Clash with the qa-lead's plan:** its case "P_Y and P_K rows: O and C read them" is option B of D1. If the team lead picks A, that row changes to
"0 rows for O and C too". The qa-lead aligns the test in the draft PR.

## 6. What I check at review
The migration against section 2 (invoker, empty `search_path`, revokes, no definer or materialized object, the returned columns). That the client
calls with POST and caches nothing. Every pgTAP case above, run with the full local db suite. The O5 rule in `status.ts`, and that no other range source
exists.
