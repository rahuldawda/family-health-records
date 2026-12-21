# S5-B5 plan-stage security requirements: disclaimer step and About

Owner: security-engineer · 21 Dec 2026 · Plan row: `docs/stories/SLICE5_6_PLAN.md` S5-B5 (STORY-090 AC2, AC4). Migration range `20261222031000`+ (moved
from `20261222030000` because #92 holds that slot; team lead, 21 Dec 2026). Builds on ADR-003 (`consent_records`), the slice 2 consent migrations,
`docs/compliance/consent-texts/README.md` (how a text version is published), and `record_my_consent_again` (`20261221160000_slice4_delete_account.sql`)
as the pattern. Code read on `main` at `5a9b303`.

Every MUST is testable and blocks the merge. Risk: Low. The acknowledgement is not health data, but it is a legal record (when a person was told the app
is not a medical device). It must be true, append-only and their own.

## 0. Column or consent record? A consent record, which the schema already plans for
- `consent_records.kind` and `consent_text_versions.kind` already allow `'disclaimer'`
  (`20261219130000_slice2_accounts_invites_consent.sql:94, :106`). ADR-003 says "`disclaimer` records when the health disclaimer was acknowledged,
  STORY-090", and the STORY-091 pgTAP already accepts such a row.
- A record keeps **which text** was acknowledged (`text_version` = `<label>-<8 hex>` of the published string) and when, and it is append-only. A
  column on `accounts` would keep only a time, lose the version when the wording changes, and need a second mechanism to ask again.
- The disclaimer is **not consent** and must never act as consent. `app.subject_has_consent` and every visibility rule look only at
  `privacy_notice` and `family_visibility` (and `managed_adult` and `parental`), and `withdraw_my_consent` touches only `privacy_notice` and
  `family_visibility`. Both must stay that way (pgTAP case 7).
- **Decision: a `consent_records` row with `kind = 'disclaimer'`, `capacity = 'self'`, `method = 'button'`.** No new column. If the
  backend-engineer prefers a column, that is a change to ADR-003 for the team lead, not this PR's call.

## 1. Assets and trust boundaries
Assets: the acknowledgement record (account, text version, time); the published disclaimer text and its version.
Boundaries: the client and the write function (the caller's JWT only); the published-versions table (written by migrations only); the owner's read of
the family's consent records (`consent_records_select_owner`). The owner will see members' disclaimer records too, which is acceptable (no health data)
and should be stated in the PR.

## 2. Migration shape (MUST)
1. **Number:** `20261222031000` or later, above `main`'s newest when it merges (TL-8). Forward-only.
2. **Publish the text version:** the migration inserts one row `('disclaimer', '<label>-<hash>')` into `public.consent_text_versions`. The hash is of
   the exact catalogue string the compliance-reviewer approved, computed as `docs/compliance/consent-texts/README.md` says. Also:
   - the string and its version go into `packages/core/src/consent-versions.ts` (`CONSENT_VERSIONS.disclaimer`) and a file in
     `docs/compliance/consent-texts/`, so the release-texts test (`ops/test/STORY-091.release-texts.test.ts`) checks that they match;
   - **no draft or placeholder wording is published** (README rule 6). Until the compliance wording is final, the migration does not insert the row,
     and the function below refuses every version (fail closed: the step cannot be completed, so the PR cannot merge as "done").
3. **One write path:** `public.record_my_disclaimer_ack(p_text_version text) returns boolean`, `security definer`, `set search_path = ''`, acting on
   `auth.uid()` only (no account parameter). EXECUTE is revoked from `public` and `anon` and granted to `authenticated`. Behaviour:
   - no signed-in caller, or no `accounts` row: 42501 `not_allowed`;
   - `p_text_version` null, empty, unknown, or not the **current** published `disclaimer` version (the newest `published_at <= now()`, the same rule as
     `record_my_consent_again`): P0001 `disclaimer_version`, with the value never in the message;
   - if the caller already has a `disclaimer` record with that exact `text_version`: return false and write nothing (idempotent, no duplicates; lock
     the caller's `accounts` row first so two taps queue);
   - else insert `(account_id = auth.uid(), kind 'disclaimer', capacity 'self', text_version, method 'button')`. `granted_at` is the server's
     `now()`, never a client value. Return true.
   - It does **not** depend on membership. The first-run step may come before or after joining a family (the onboarding order is the design's), so the
     function needs only an account row.
4. **Read:** the app learns "acknowledged the current version?" from its own `consent_records` rows (the existing `consent_records_select_own` policy)
   plus the current version in `CONSENT_VERSIONS`. No new read function is needed. If one is added, it is `security invoker` or returns a boolean only
   for the caller.
5. **No client INSERT or UPDATE on `consent_records`** (unchanged), and no withdrawal of a disclaimer record by any client path.
6. **Account deletion:** the record goes with the account (`on delete cascade`), like the other consent records. Nothing new is needed.
7. **No activity entry** (not a family action) and no log beyond a registered code such as `disclaimer.ack` (no version string, no account id).

## 3. Client rules (MUST)
1. The step's "I understand" sends the version the step **displayed** (from `CONSENT_VERSIONS.disclaimer`), never a version from the server.
2. **Offline queue (decided 21 Dec 2026; supersedes the earlier "never skips the step offline").** The approved contract (2534ffd) lets the step
   finish offline, with the acknowledgement queued until it is sent. Security accepts this, on these conditions:
   - **Web:** `localStorage` is acceptable, like `fhr.session` (ADR-006 "Web session storage"). Use one key, `fhr.disclaimerAck`, whose value is
     `{accountId, textVersion, ackedAt}`: no name, no health data, no other field. It is read only when `accountId` equals the signed-in account and
     `textVersion` equals `CONSENT_VERSIONS.disclaimer`; anything else is deleted. It is removed as soon as the server answers true or false. It is
     also removed in the session store's `clear()`, so sign-out, account deletion, a refused refresh and every other way out remove it (the S5-B4
     note's list of exit paths). sessionStorage would also be acceptable, but it loses the queued acknowledgement when the tab closes, so
     `localStorage` is the better fit here;
   - **Android:** the same three fields, in `expo-secure-store` (where the session tokens are), cleared with the session;
   - **`ackedAt` is for the UI only.** It is never sent: the record's `granted_at` is the server's `now()` when the call arrives (rule 2.3). A
     client-chosen time would let a record claim an earlier acknowledgement than really happened;
   - the queued call is `record_my_disclaimer_ack(textVersion)` and nothing else. A `disclaimer_version` refusal (the wording changed meanwhile)
     deletes the queued item and shows the step again.
   - **Tests:** after the step offline, the key holds exactly those three fields. After sign-out the key is gone. A key for another account is
     ignored and deleted. The record's `granted_at` is the server time, not the stored `ackedAt`.
3. **Joining (decided 21 Dec 2026):** a new person's acknowledgement in the join sequence is recorded by the same `record_my_disclaimer_ack` call right
   after the join succeeds, queued like any other, with no change to `redeem-invite`. This meets rule 2.3: the function needs only an account row, not a
   membership, and it acts on `auth.uid()`. Keeping `redeem-invite` unchanged keeps the invite path's review intact.
4. When `CONSENT_VERSIONS.disclaimer` changes (a new wording), people who acknowledged an older version see the step again at the next launch.
5. About (AC4) shows the bundled string, with no network fetch. It is reachable signed out too if the design puts it there, because it holds no data.

## 4. pgTAP cases I require (`STORY-090_disclaimer_ack.test.sql`)
1. **Shape:** `record_my_disclaimer_ack(text)` is `prosecdef`, its `proconfig` holds `search_path=""`, it has no account parameter, `anon` and
   `public` have no EXECUTE, and `authenticated` has it.
2. **Allowed for every role:** O, C, M and V each record the current version. Each gets one row: `kind 'disclaimer'`, `capacity 'self'`, `method
   'button'`, `account_id` = the caller, `granted_at` = the statement's `now()`. An account with no membership can record it too.
3. **Idempotent:** a second call with the same version returns false and adds no row.
4. **Version rule:** null, `''`, an unknown version, a version of another kind (`privacy_notice`'s), an older published disclaimer version and a
   future-dated one each raise `disclaimer_version`, write nothing, and `SQLERRM` equals the code exactly (a canary version string is not in it).
5. **Own row only:** after M records, O2 (another family) and V see nothing of M's record. O sees it (owner policy, by design). No client can INSERT,
   UPDATE or DELETE `consent_records` directly (42501).
6. **anon:** calling the function gives 42501.
7. **Not consent:** an account whose only live record is `disclaimer` (privacy and family consent withdrawn) still fails `app.subject_has_consent`,
   so its profile stays hidden. `withdraw_my_consent()` leaves the `disclaimer` record untouched.
8. **New wording:** inside the transaction, publish a newer disclaimer version. The old acknowledgement no longer counts as current (the client's
   check), and recording the new one adds a second row while the first stays.
9. **Deletion:** deleting the account removes its disclaimer records (cascade).

## 5. What I check at review
The migration against section 2, especially that the published version matches the approved string and that nothing is published from a draft. The
function's checks and order. That `subject_has_consent` and `withdraw_my_consent` are unchanged. The client never sends a server-chosen version,
and browser storage holds only the queued `fhr.disclaimerAck` item (rule 3.2), removed on every way out.
