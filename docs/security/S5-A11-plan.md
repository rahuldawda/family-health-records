# S5-A11 plan-stage security requirements: Values to check

Owner: security-engineer · 22 Dec 2026 · Plan row: `docs/stories/SLICE5_6_PLAN.md` S5-A11 (STORY-014 AC1, 2, 3, 4, 5, 7, 8; STORY-013 AC8;
STORY-096 AC3, review flow). UI contract: `docs/design/contracts/S5-A11.md` (DRAFT, 22 Dec 2026). Team lead decision (brief, 22 Dec 2026): contract
question 1 is **A**. A confirm is held on the device while the Undo snackbar shows, and is written when the snackbar ends, when the next answer is
given or when the screen is left. Read with `docs/security/S5-A10-plan.md` and the migration `20261222050000_slice5_edit_confirm.sql` (PR #102,
`feat/s5-a10-edit-confirm`), `docs/security/S5-B10-plan.md` (on `feat/s5-b10-report-page`; the same download and held-file rules), the slice 5-6 plan
review (row S5-A11, P-M2, P-M3, P-M7, P-L1, P-L3), `docs/security/S5-A7-plan.md` R3 and the Android `PageImage` (`feat/s5-a7-android-upload` @
`b0ab5a5`).

Every MUST is testable and blocks the merge. Risk: Medium. The review screens decide what reaches the charts: a wrong write path lets a person who
may not answer confirm or change values, or puts an unchecked number on a chart.

**Migration: none needed.** Every write goes through S5-A10's grants, policy and guard. Decision A needs no server change; the refused option C would
have needed one. The team lead also decided contract question 4 as A (no range fields in VR-3 or VR-4), so nothing new is granted.

Team lead answers applied here (contract and `docs/testing/s5/S5-A11.md`, 22 Dec 2026): only "Yes, it matches" and "Not a test result" are held;
VR-3 and VR-4 saves are written at once and show "Value changed." with no Undo; a held answer that fails after the person left shows
`review-last-failed`; the hold lives in `packages/core/src/review/held-answer.ts` (`createAnswerHold`).

**Decision needed (team lead): how the Android crop is drawn** (section 2.2). The contract says "a file in the app's private folder", because the
Android `PageImage` draws only such files. Recommendation **A**: no crop file at all; the screen shows the page picture that `render` already makes,
clipped to the crop rectangle. Options and reasons in 2.2.

## 0. Facts relied on
| Fact | Source | Status |
| --- | --- | --- |
| Clients may UPDATE `value_original, unit_original, value_normalised, unit_normalised, marker_code, verification_status` on `lab_values` under `lab_values_update_writer` (`app.can_write_profile`); `app.lab_values_review_guard` allows only `pending` or `auto_accepted` to `confirmed` or `rejected`, and `confirmed` to `confirmed` with a changed value; anything back to `pending` is 42501 `invalid_transition`; it sets `verified_by` and `verified_at`, refuses a trashed or source-deleted value (`not_allowed`), and counts 600 an hour shared with document edits | `20261222050000_slice5_edit_confirm.sql:18-24, 141-209` on `feat/s5-a10-edit-confirm` | read |
| One `confirm` entry per status change and one `edit` entry per value change, written by a definer AFTER trigger in the same statement | same file, `lab_values_review_effects` | read |
| `origin` is one of `parser`, `gemini_nano`, `manual`; it is not granted for UPDATE | `20261220185000_slice4_documents.sql:95`; A10 grants | read |
| Android `PageImage` draws only `file://<privateDir>/<plain name>`; the web one draws `blob:`, `data:image/` or our own path, never `https:` | `apps/mobile/src/pages/PageImage.tsx:11-19` (A7 branch); `apps/web/src/pages/PageImage.tsx:7-12` | read |
| `fhr-pdf` `render(path, pageIndex, width)` returns the page as an `engine-*.png` in the app's cache folder; there is no crop or region argument | `FhrPdfModule.kt:44-60` | read |
| React Native 0.88.2's networking keeps a 10 MB OkHttp disk cache in `cacheDir/http-cache`; OkHttp 4.9.2 stores any 200 GET without `no-store`; RN's `fetch` adds `_=<time>` to a GET URL when given `cache: 'no-store'` | see `docs/security/S5-B10-plan.md` section 0 (sources and dates there) | read 22 Dec 2026 |
| Whether Fresco (RN's Android image pipeline) writes anything to disk for a `file://` image | not checked in its source | **UNVERIFIED**; SEC-A11-03 checks the folders instead |

## 1. Assets and trust boundaries
| Asset | Class | Where it may exist |
| --- | --- | --- |
| The stored file and its page picture | health data | as in S5-B10 R3: web memory; Android one held `engine-*` copy and one `engine-*.png` for the visit |
| The crop (the row from the paper) | health data | web: a canvas and a `data:image/` string in memory; Android: see 2.2 |
| Values, units, ranges, `raw_text`, marker, the AI origin | health data | PostgREST answers; screen memory; the PATCH body |
| The held answer (decision A: a status word and a value id) and the VR-3 or VR-4 typed values | health data | the hold's memory, one at a time; the typed values in the sheet until Save or Cancel |
| Ids (`valueId`, `documentId`) | not health data on their own | the web route, Android screen params, the PATCH URL |

Boundaries: the app and PostgREST (RLS, the A10 guard); the app and `sign-download` and storage (as S5-B10); on Android the app and the isolated
PDFium service; the device and its logs, crash reports, storage, URL, tab title and recents thumbnail; the app and any AI service (there is none).

## 2. R1. The crop is made on the device and kept in memory (MUST; STORY-014 AC4)
### 2.1 What is possible where
| Step | Web | Android |
| --- | --- | --- |
| Download | memory only (`ArrayBuffer`); `fetch` with `cache: 'no-store'` (P-L1) | **must touch disk once**: the held `engine-*` copy that PDFium reads by file descriptor (S5-B10 R3.2, residual 3.4). The GET sends `cache-control: no-store` as a header and never the `cache` option (S5-B10 R2.5) |
| Page picture | memory: PDF.js renders into a canvas (or `createImageBitmap` for JPEG, PNG and WebP files) | **on disk**: `render` writes `engine-*.png`, tracked and swept; today there is no in-memory return |
| Crop | memory: `drawImage` of the rectangle from `extraction/crop.ts` into a second canvas, then `toDataURL('image/png')` for `PageImage` | **no new file with option A** (2.2) |
| Display | `PageImage` with the `data:` string; no Blob URL. If one is ever used, the maker revokes it when the value changes and at the end of the visit | `PageImage` with the page picture's `file://` path |

So "never on disk" holds on the web. On Android it holds for the crop itself (with 2.2 A), but not for the held file and the page picture: they are
the S5-B10 residual 3.4, which lasts one visit to the review.

### 2.2 The Android crop (decision needed)
- **A) Recommended: a clipped view, no crop file.** `extraction/crop.ts` returns the crop rectangle in page fractions (the stored box plus the margin,
  kept inside the page). The VR-2 screen puts `PageImage` (page picture, `highlight` = the row) inside a `View` with `overflow: 'hidden'`, sized
  and offset so only that rectangle shows. Bigger and Smaller change the scale. No bitmap is cut, no new file is written, and `PageImage` is
  unchanged (the plan forbids forking it). The full page is in the app's memory anyway, and it is the same document.
- B) A cut PNG: a new `fhr-pdf` function that renders a region and writes `engine-crop-*.png`. That is a second health-data file per value. It must
  be tracked in `temps`, deleted when the value changes, and swept like the others; it also changes S5-A5's native module. Not needed.
- C) A `data:image/` crop for the Android `PageImage`: refused here. It changes `PageImage`'s address rule (S5-A7 R4: the app shows only files it
  copied), and Fresco's handling of `data:` addresses is **UNVERIFIED**.

### 2.3 Rules
1. `extraction/crop.ts` is pure core: numbers in, a rectangle out. No `fetch`, storage, timers, canvas or logger imports (the S5-0a lint covers
   `extraction/**`). It refuses a box that is not four finite fractions inside the page; the screen then shows `review-crop-failed` and
   "Check against your paper", and answers stay allowed (STORY-014 edge).
2. **One download per report per visit** (contract question 8): security confirms. Checking 25 values in 2 reports makes 2 `sign-download` calls
   (2 `view` entries). The link is used once, right away, and never stored, logged or put in state (S5-B10 R2.3). No prefetch of the next report's
   file before the person reaches it.
3. **Nothing about the crop is stored:** not in `localStorage`, `sessionStorage`, IndexedDB, Cache Storage, a service worker, the offline cache,
   `AsyncStorage` or any file outside 2.1's table. Dropped at the end of the visit (back to Home, VR-1 done, or another tab), at lock, at sign-out, at
   the web idle sign-out, and on Android swept at start.
4. **Nothing about the crop is logged:** not its rectangle, its alt text ("Row from the paper: <raw text>"), its size in pixels or its data string.
   Render and crop failures map to `review-crop-failed` with no engine message.
5. The crop's `alt` holds `raw_text`. It is fine in the accessibility tree of a FLAG_SECURE screen, and it never goes into a log, an error,
   `document.title` or the URL.

## 3. R2. The confirm and edit writes (MUST; P-M7, A10 2.11)
1. Every answer is **one PATCH with the caller's JWT** to `rest/v1/lab_values?id=eq.<uuid>`, with `Prefer: return=representation` and
   `select=id,verification_status` so the app sees whether one row changed. The URL holds the id and column names only. Values travel in the
   JSON body only:
   - "Yes, it matches": `{ "verification_status": "confirmed" }`;
   - "Not a test result": `{ "verification_status": "rejected" }`;
   - VR-3 Save: the four value columns and `"verification_status": "confirmed"`;
   - VR-4 Save value: the same plus `marker_code`.
   No other key: never `verified_by`, `verified_at`, `origin`, `raw_text`, `ref_*` (not granted; refused anyway). If the team lead later wants an
   RPC instead, it is called by POST; supabase-js `rpc()` never gets `{ get: true }` (S5-A9 3.2.6).
2. **Reads by id or by status only:** the queue is `GET lab_values?profile_id=eq.<uuid>&verification_status=eq.pending&select=...` (plus the
   document's `ready` and not-in-Trash check, by id). Never a filter on a marker, value, unit, raw text or date in a URL.
3. No service role and no Edge Function in the path. The server is the guard: a Viewer, or a Member on another person, gets no controls (STORY-014 AC7;
   contract 0) **and** gets 42501 from a hand-made PATCH (SEC-A11-07). The app maps codes as contract section 8 says; PostgREST `message`, `details`
   and `hint` are never shown, logged or kept.
4. The client checks VR-3 and VR-4 input first (a number, the dictionary's units for the test, STORY-014 AC8, the length limits). The guard checks
   again (`invalid_value`). Control and direction characters are removed as typed or pasted, as in DF-5.
5. Web route `/values-to-check/<valueId>` (contract question 14): ids only. `document.title` is "Values to check" or "Check this value"
   (the `h1`), never a test, value or name. `history.state` holds no value.
6. Value fields in VR-3 and VR-4: `autocomplete="off"` on the web and `importantForAutofill="no"` on Android, so an autofill service is not offered the
   numbers (SHOULD; tested in SEC-A11-12).

## 4. R3. The held answer and Undo (MUST; team lead decision A)
### 4.1 What is held, where and how long
1. **At most one answer is held at a time,** as `{ accountId, valueId, body }` in the memory of `createAnswerHold` (core, with `send` and the timers
   injected; no storage import). Only the two status answers are held (`confirmed`, `rejected`); a VR-3 or VR-4 Save is written at once and never
   held. Never in `AsyncStorage`, MMKV, SQLite, the offline cache, navigation state persistence, `history.state` or browser storage. A persisted
   held answer would be an unencrypted health-data record that outlives the session.
2. It is written (the PATCH of section 3) at the first of: the snackbar ending (Android 8 s, 15 s with TalkBack; web 15 s, paused on hover or
   focus); the next answer (the held one is sent **first**, then the new one is held); leaving the review screens; the app going to the background
   (Android `AppState` leaving `active`; web `visibilitychange` to `hidden`, with `fetch(..., { keepalive: true })`). Backgrounding counts as leaving:
   it shortens Undo, but it closes most of the kill window in 4.2.
3. **Undo drops the held answer and sends nothing.** Nothing changed on the server, so nothing is logged. This is honest: the answer was never saved.
4. **Sign-out and the end of the session.** A sign-out the person starts flushes the held answer first (`flush('signout')`), with the same
   account's token, and waits for it with a short time limit **before** the session is ended. After `session.end`, on a 401, at the idle sign-out
   (the token is already gone) and whenever the current session's account is not the held `accountId`, the answer is **dropped, never sent**. An
   answer is never written under another account or after the session ended.
5. **Offline or failed at write time:** not queued (NAVIGATION 11.2 rule 6) and not retried later. The answer is dropped; after the person left,
   `review-last-failed` shows the fixed words "We could not save your last answer. It is still waiting." (no value or name in them), and the value
   is waiting again. `invalid_transition` (someone else answered) and `not_allowed` (the report went to Trash) are `review-gone` while the screen
   is open and silent after it was left.

### 4.2 If the app is killed while an answer is held
A kill (low memory, a swipe from recents, a crash, `am force-stop`, a closed tab or a reload) loses the held answer. That is **safe**:
- the value stays `pending`: it is not chart-eligible, it is in the queue again next time, and the person sees it again;
- no partial write is possible: the PATCH is one statement, the guard and the log trigger run in it, and nothing was sent;
- Activity is right: no `confirm` entry without a change, and no change without an entry;
- the cost is one answer of work, at most (4.1.1), and only when the kill falls between the answer and the next flush point.

The opposite failure must not happen: an answer the person undid must never reach the server. 4.1.3 and SEC-A11-05 cover it.

## 5. R4. The on-device AI label, and no cloud AI (MUST; STORY-014 AC5, CLAUDE.md)
1. The chip "Suggested by on-device AI - please check" (`review-ai`) shows when, and only when, the value's stored `origin` is `gemini_nano`
   (contract question 9: build it now; agreed). It is derived from the server's column, never from a client guess. `origin` is not granted for
   UPDATE, so a review can't add or remove the label.
2. S5-A11 adds **no AI of any kind**: no model, no AICore or ML Kit GenAI call, no cloud AI SDK, no new network host. Gemini Nano is S6-A6. The CSP
   `connect-src` and the Android network calls stay those of `main`: Supabase and the two storage origins.
3. The words say "on-device" because S6-A6 runs on the phone (STORY-019 AC6: no network during processing). If a future suggestion
   source were not on the device, this label would be false and that feature would be refused anyway (no cloud AI on health data).
4. Integrity, residual (Low): a modified client of a writer can insert values with any allowed `origin`. It can therefore hide or fake the label on
   its own family's pending values. Every such value is still `pending`, and a person checks it against the picture of the paper.
5. Add the cloud AI SDKs to the STORY-096 AC5 deny-list (Low: the list has crash, analytics and ad SDKs only). The deny-list test is protected, so
   this needs either an amendment script under `docs/testing/s5-protected-amendments/` or a new unprotected test. Its owner checks each package name at
   its registry before adding it (OpenAI, Anthropic and Google's cloud Gemini client libraries for npm and Maven); no names are given here unchecked.
6. `raw_text`, the value, unit and range as read are plain text: no `dangerouslySetInnerHTML`, no Markdown or HTML rendering, no `Linking` or
   `autoLink`, and no `dataDetectorType` on Android `Text`. A hostile `raw_text` (`<img src=x onerror=...>`, `javascript:`) shows as characters.

## 6. R5. Logs, errors, FLAG_SECURE (MUST; STORY-096 AC3, SR-16, SR-50)
1. No log line, `throw`, error boundary, missing-key fallback, crash breadcrumb or logcat line holds a value, unit, range, marker, raw text, person
   name, report date, alt text, crop data, signed URL or id. Registered codes only (`fhr/log-registry`); new codes (for example
   `review.save_failed`) go through security's review of the registry.
2. Counts the screens show ("25 values to check in 2 reports") are not health data on screen. They are still not logged with a person id.
3. `valuesToCheck`, `checkValue`, `unreadableRow` and `reportChecked` are FLAG_SECURE (already in `secure-screens.ts:14, 28`). The S5-0b window check
   runs with the VR-3 sheet and the VR-3 unit list open (P-L3: sheets are separate windows).
4. Tests use synthetic fixtures only (`fixtures/reports`); STORY-013 AC8's seed turns the auto-accept switch on and off as the service role in the
   test's own seed (contract question 13), and never leaves it on.

## 7. Tests the qa-lead writes (ids for the acceptance plan)
| Id | Level and file | What it proves |
| --- | --- | --- |
| SEC-A11-01 | unit `packages/core/test/STORY-014.crop.test.ts` | `crop.ts` with `fetch`, `WebSocket`, `localStorage` and `indexedDB` stubbed to throw: none is called; the box plus margin is clamped inside the page; NaN, negative, over-1 and missing boxes give "no crop" (not an exception with a value in it) |
| SEC-A11-02 | e2e web `e2e/web/STORY-014-values-to-check.spec.ts` | a session over 2 reports makes exactly 2 `sign-download` requests; every crop `<img>` has a `data:image/` src; no Blob URL is left unrevoked (spy on `createObjectURL` and `revokeObjectURL`); after the session the four storages, Cache Storage, `history.state`, `location.href` (ids only) and `document.title` hold no value, raw text, marker or signed link; the console holds none; no `securitypolicyviolation`; every request goes to the Supabase or storage origin |
| SEC-A11-03 | Maestro `e2e/mobile/STORY-014-values-to-check.yaml` with `run-as` steps | during VR-2 the only new files are one held `engine-*` copy and one `engine-*.png` (no crop file with option A); after leaving, lock, sign-out and `am force-stop` plus relaunch: no `engine-*`, nothing new in `cache/http-cache`, `files` or `shared_prefs` |
| SEC-A11-04 | unit `apps/{web,mobile}/test/STORY-014.review-writes.test.tsx` | each answer sends one PATCH to a URL matching `lab_values\?id=eq\.<uuid>(&select=...)?`; body keys exactly as section 3.1 per answer; no value, unit or marker string in any URL; "Skip for now" sends nothing; the queue read filters by `profile_id` and status only |
| SEC-A11-05 | core unit `packages/core/test/STORY-014.held-answer.test.ts` (QA's HOLD file), fake timers | no request until the snackbar ends; Undo then sends nothing, ever; the next answer flushes the held one first; at most one held; a VR-3 save is never held; leaving, backgrounding and a person-started sign-out flush once, before the session ends; after `session.end`, a 401 or an account change the answer is dropped with no request; a failed or offline flush sends nothing later and shows `review-last-failed`; the hold module imports no storage |
| SEC-A11-06 | Maestro, same flow | answer "Yes, it matches", `am force-stop` within 2 s, relaunch and unlock: the value is waiting in VR-1 again; a service-role read shows `pending`, `verified_by` null and no new `confirm` entry |
| SEC-A11-07 | contract `backend/supabase/functions/tests/STORY-014.review-refusals.test.ts` (or pgTAP) | a Viewer's and a Member-on-another-person's hand-made PATCH to `confirmed` gives 42501, with the row and Activity unchanged; a stub of 42501 in the app shows `review-refused` and removes the controls |
| SEC-A11-08 | golden or unit log capture, extend `packages/core/test/golden/STORY-096.log-capture.test.ts` | the review flow over a fixture whose raw text holds `CANARY-ROW`, through every answer and every error code (`invalid_transition`, `not_allowed`, `invalid_value`, `rate_limited`, network, crop failure): no canary, value, marker, id or `X-Amz-` string in any captured channel |
| SEC-A11-09 | component `apps/{web,mobile}/test/STORY-014.ai-label.test.tsx` | `review-ai` with the exact AC5 words for origin `gemini_nano` only (not `parser`, not `manual`); a `raw_text` of `<img src=x onerror=alert(1)>` and `javascript:alert(1)` renders as text: no `img` or `a` element, no link role, no `dataDetectorType` or `autoLink` |
| SEC-A11-10 | source and dependency check `packages/core/test/STORY-014.no-cloud-ai.test.ts` | the PR adds no dependency to any `package.json` or Gradle file; the CSP `connect-src` is unchanged; `review/**` and `extraction/crop.ts` import no AI or network module |
| SEC-A11-11 | unit on `secure-screens.ts` plus the S5-0b window check | the four review screens are secure by name; FLAG_SECURE on every app window with the VR-3 sheet and its unit list open |
| SEC-A11-12 | component, same files as SEC-A11-04 | VR-3 and VR-4 value fields carry `autocomplete="off"` (web) and `importantForAutofill="no"` (Android) |

## 8. What I check at review
- The review controller: where the held answer lives, every flush and drop path, and that Undo has no network call.
- Every PATCH and GET in `review/**`: method, URL, body keys, headers per platform (S5-B10 R2.5).
- The Android crop path against the team lead's answer to 2.2, and the held-file and picture lifecycle (lock, `session.end`, start sweep).
- `crop.ts` imports and return type; how `raw_text` and the AI chip are rendered.
- Every `log(...)`, `throw` and error mapping in `review/**` and `ValuesToCheckSlot`, and the log-code registry diff.
