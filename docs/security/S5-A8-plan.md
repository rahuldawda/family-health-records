# S5-A8 plan-stage security requirements: suggested type, date, person, lab and doctor

Owner: security-engineer · 21 Dec 2026 · Plan row: `docs/stories/SLICE5_6_PLAN.md` S5-A8 (STORY-008 AC1-3; STORY-011 AC1-7). Read with the UI contract
`docs/design/contracts/S5-A8.md` (team lead decisions of 21 Dec 2026), DOCUMENT_PIPELINE 5.1 and 5.2, `docs/security/S5-A6-plan.md` R2 (the
`create-upload` field rules), the slice 5-6 plan review (row S5-A8), and the code on `main` at `5a9b303`.

Every MUST is testable and blocks the merge. Risk: Low-Medium. The suggesters read the most identifying text on a report (the patient's name, age and
sex, the doctor, the lab). Everything happens on the device, so the risk is a leak through logs, storage, requests or test output.

## 1. Assets and trust boundaries
| Asset | Class | Where it may exist |
| --- | --- | --- |
| Page text the suggesters read (page 1 header and footer) | health data | memory of the upload job only |
| The patient name, age and sex printed on the report | personal and health data | memory only, never stored or sent |
| The family's people (names, birth dates, sex) used for matching | personal data | memory, from the RLS reads the app already makes |
| The match result (a profile id, "unique or not") and the scores | derived from health data | memory only |
| Suggested type, date, lab, doctor as confirmed by the user | health data | `create-upload` body, then `documents` (S5-A6 R2) |

Boundaries: the extraction code in `packages/core/src/extraction/**` (pure, no I/O) and the upload screens; the device and `create-upload` (only the
confirmed fields cross); the device and the logger, crash reports and the test runner's output.

## 2. MUST rules
1. **Patient-name matching stays on the device.** `extraction/metadata.ts` gets the people list as an argument and returns
   `{ profileId | null, unique: boolean }`. It makes no network call, imports no client, logger or storage module, and stays inside the core rules
   (no `fetch`, timers or globals; the stubbed globals in the core tests prove it).
2. **The name, age and sex read from the report are never stored or sent.** There is no column for them, and they never go in `source_summary`, in a
   `create-upload` body, in a PostgREST request, in the upload job state, in an Android temp file, in `localStorage`, `sessionStorage`, IndexedDB,
   Cache Storage, the URL, `history.state` or `document.title`. Only the `profile_id` the user confirmed leaves the device (the slice 5-6 plan review,
   row S5-A8).
3. **Nothing extracted is logged.** Do not log the name, the age or sex, the date, the lab, the doctor, the type evidence, a score or a page snippet. That
   holds for every level and channel (`log`, `console.*`, thrown `Error` messages, crash reports, React error boundaries, i18n missing-key fallbacks).
   Registered codes from `packages/core/src/log-codes.json` and counts only (`fhr/log-registry`). A new code needs security's review of the registry change.
   Suggester failure is a code (for example `suggest.failed`), never the exception's message.
4. **Errors carry no content.** Exceptions thrown inside the suggesters are caught at the job boundary and turned into "no suggestion" (contract
   section 4, Error). Their `message` is never shown, logged or sent.
5. **The banner names family people only.** `upload.nameMismatch` ("The name on this report looks like Asha. Is it for Ravi?") interpolates the
   display names of two **allowed profiles** from the RLS list. It never interpolates the string read from the report. No banner when the match is not
   unique (contract OPEN-8) or when the best match is a profile the user may not add for.
6. **The match pool is the people the user may add for** (STORY-011 edge "Permissions"; contract section 0): the UP-2 list after its consent and role
   filter. A hidden profile (P_Y, a child waiting for approval) and, for a member, every profile but the own one are not compared. That way the banner
   cannot reveal that the report names a hidden or out-of-scope person. The server still refuses a wrong profile (`create-upload` 403/404, S5-A6 R2.4).
7. **Suggestions are never saved without "Save report"** (STORY-011 AC5). Nothing reaches the server before Save. Saved values go through
   `create-upload` with the S5-A6 R2 rules, so each field must already be **sanitised before it is prefilled**: NFC and trimmed, cut at 200 characters
   with the cut shown in the field, C0 and C1 controls and the bidirectional controls U+202A-U+202E and U+2066-U+2069 removed, and a date only from
   1900-01-01 to today (a future date counts as not found, contract OPEN-6). A prefilled value can then never cause a refusal with a field code at Save.
8. **Type evidence is keyword names only** (DOCUMENT_PIPELINE 5.1: "evidence is keyword names only, never content"). Keyword and lab-name lists are data
   files with no personal data. The lab-name list holds organisation names only, never a person's name.
9. **Golden tests use the synthetic fixtures only** (`fixtures/reports`, the harness's `FIXTURES`). The STORY-008 and STORY-011 golden files must not
   add a path or environment variable that reads `private-fixtures/`. Any local run against real reports is a separate manual script. It prints per-field
   counts and accuracy only, never a value, because a test failure message (`expected X, received Y`) would print a real name to the terminal and CI logs.
10. **Android:** the confirm step (UP-7) and the person and type sheets are in `SECURE_SCREENS`. The draft is not kept across a lock or process death
    (S5-A7). If a later PR persists the job (S6-A4), the suggestions go into the encrypted, wiped store only, and the read patient name never does.

## 3. Tests the qa-lead writes
- **Unit, `packages/core/test/STORY-011.person-match.test.ts`:** a report name `CANARY-ZEBRA` with no matching profile gives `null`, and so does a name
  that matches only a profile left out of the pool (hidden, or not the member's own). Two equal matches give `unique: false`. The function's return
  value, serialised, does not contain the report's name.
- **Unit, purity:** with `fetch`, `WebSocket`, `localStorage` and `indexedDB` stubbed to throw (as the golden log-capture test does), the type and
  metadata suggesters run on every fixture and nothing is called.
- **Golden log capture, extend `packages/core/test/golden/STORY-096.log-capture.test.ts`:** run `doc-type` and `metadata` over every fixture with all
  channels captured. No fixture's `meta.patientName`, lab, doctor or date string appears in the captured output. Also a fixture where the suggester is
  forced to throw: nothing is captured but a registered code.
- **e2e web (`e2e/web/STORY-011-metadata-confirm.spec.ts`) and mobile (`STORY-011-metadata-confirm.yaml`):** with a synthetic report whose printed
  patient name is a canary that is **not** a profile name, Playwright records every request URL and body and every console message, and after Save
  reads the four storages, `location.href`, `history.state` and `document.title`. The canary is in none of them. A report whose lab line holds U+202E
  and a newline prefills a clean value, and Save succeeds. A "Mr. FIXTURE PARENT" report uploaded as Fixture Child shows the banner with the two
  profile names only.
- **Int (`create-upload`):** already in S5-A6 R2.4. Re-run it with values produced by the suggesters on every fixture: no 400.
- **Android:** the Maestro or instrumented FLAG_SECURE window check (S5-0b, P-L3) on UP-7 with the type sheet open.

## 4. What I check at review
- `extraction/{doc-type,metadata}.ts` imports and the return types (no name field leaves `metadata.ts`).
- Every `log(...)`, `throw` and error handler in `upload/**` on both apps, and the registry diff.
- The interpolation of `upload.nameMismatch`, and that the pool is filtered before matching, not after.
- The prefill sanitiser against S5-A6 R2, and that the golden files read only `fixtures/reports`.
- The e2e request and storage capture, and that it fails when I plant the canary in a log line.

**TL note, 22 Dec 2026:** security 2.2 covers what the suggesters and the confirm form read and send. The storage upload and the `document_pages` request carry the file and its page text by design (S5-A6), so the web canary test (`e2e/web/STORY-011-metadata-confirm.spec.ts`) checks every URL, console line, browser store, address, history state, title and request body except those two.
