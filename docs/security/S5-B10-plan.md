# S5-B10 plan-stage security requirements: the report page, "See on report" and Edit details

Owner: security-engineer · 22 Dec 2026 · Plan row: `docs/stories/SLICE5_6_PLAN.md` S5-B10 (STORY-015 AC2, 3; STORY-028 AC8; STORY-084 AC2;
STORY-008 AC4; the STORY-059 edit-controls tests). UI contract: `docs/design/contracts/S5-B10.md` (DRAFT, 22 Dec 2026). Read with the slice 5-6
plan review (P-M3, P-M7, P-L1, P-L3, row S5-B10), `docs/security/S5-A10-plan.md` and the migration `20261222050000_slice5_edit_confirm.sql`
(PR #102, `feat/s5-a10-edit-confirm`), `docs/security/S5-A7-plan.md` R3 and the Android `PageImage` (`feat/s5-a7-android-upload` @ `b0ab5a5`), and
`backend/supabase/functions/sign-download/index.ts` on this branch (`48a4be0`).

Every MUST is testable and blocks the merge. Risk: Medium. DF-4 shows the whole stored file of any report to every role, and DF-5 writes document
metadata (type, date, lab, doctor: health data) under S5-A10's guard.

**Migration: none needed.** The team lead decided contract question 8 on 22 Dec 2026: the Save reads the report again just before the PATCH and
compares on the device, and the PATCH filters on the id only (5.3 A). The conditional PATCH first proposed would have put the lab, the doctor and the
date in the URL, which P-M7 forbids.

**Decisions needed (team lead):** (1) accept the Low residual in 3.4 (the held file is a plaintext copy in the app's private cache for the length
of a visit); (2) give the app-wide Android HTTP disk cache finding in section 0 to an owner (a `fix/` PR). Item (2) is a Medium against code
already on `main`; it does not block S5-B10, because R2.5 covers S5-B10's own download. (3) Whether `response-cache-control` goes into
`sign-download` in this PR or in a `fix/` PR (R2.6).

## 0. Facts relied on
| Fact | Source | Status |
| --- | --- | --- |
| `sign-download` takes `{document_id}` by POST, reads the row with the caller's JWT, answers 404 for a row that is missing, not `ready` or in Trash, counts 300 links an hour per account (429 after), writes one `view` entry per link and returns `{url, expires_in}` | `backend/supabase/functions/sign-download/index.ts:10-42` | read |
| Link life: `SIGNED_URL_TTL_SECONDS`, 1 to 300, default 300; CI uses 3 | `_shared/storage.ts:34-36`; `docs/CI.md` (table of function env) | read |
| The link sets `response-content-disposition: attachment` and `response-content-type`; no `response-cache-control` yet (P-L1 still open) | `sign-download/index.ts:33-36` | read |
| The Android `PageImage` draws only `file://<privateDir>/<plain name>`; the web one only `blob:`, `data:image/` or a path on our origin. Neither draws an `https:` address | `apps/mobile/src/pages/PageImage.tsx:11-19` (A7 branch); `apps/web/src/pages/PageImage.tsx:7-12` | read |
| `fhr-pdf` `render` writes each page picture to `File.createTempFile("engine-", ".png")` (the app's cache folder), tracks it in `temps`, and sweeps untracked `engine-*` files at start and on `sweepTemps` | `apps/mobile/modules/fhr-pdf/android/.../FhrPdfModule.kt:44-60, 85-88, 135, 156-160` | read |
| React Native 0.88.2 builds its networking client with a **10 MB OkHttp disk cache in `cacheDir/http-cache`** (`createClientBuilder(context)`), and `NetworkingModule` uses that builder; the app sets no `OkHttpClientFactory` | `react-native/ReactAndroid/.../network/OkHttpClientProvider.kt:61-77`, `NetworkingModule.kt:145-175` in the installed package; `grep` of `apps/mobile` | read 22 Dec 2026 |
| OkHttp 4.9.2 (the version RN pins) stores any `200` GET unless the **request or the response** carries `Cache-Control: no-store` | `https://raw.githubusercontent.com/square/okhttp/parent-4.9.2/okhttp/src/main/kotlin/okhttp3/internal/cache/CacheStrategy.kt`, `isCacheable` | read 22 Dec 2026 |
| RN's `fetch` is `whatwg-fetch` 3.6.20: for a GET with `cache: 'no-store'` or `'no-cache'` it **appends `_=<time>` to the URL** | `whatwg-fetch/fetch.js:397-410` in the installed package | read 22 Dec 2026 |
| A presigned SigV4 URL signs its whole query string, so an added `_` parameter should fail with a signature error | AWS SigV4 rules as implemented in `_shared/s3.ts:44-70` (all query keys go into the canonical query) | **inferred**; SEC-B10-03 proves it against MinIO |
| PostgREST 16.8 (local stack) sends no `Cache-Control` on a `200` | `curl -D -` against the local Kong, 22 Dec 2026 | read locally; hosted Supabase **UNVERIFIED** |
| Whether R2 and B2 honour `response-cache-control` on a presigned GET | developers.cloudflare.com was not reachable from this session | **UNVERIFIED** |

**Finding outside this PR (Medium, existing on `main`):** because of the two OkHttp facts above, every PostgREST GET the Android app makes today
(profiles, documents, values, emergency cards) is written in plain text to `cacheDir/http-cache`, outside the SQLCipher cache, and it is not wiped at
sign-out or removal. That breaks THREAT_MODEL D2 and D11 (SR-10: the offline cache holds the own profile only, encrypted, wiped on sign-out).
Fix: install an `OkHttpClientFactory` with no cache (`OkHttpClientProvider.createClientBuilder(context, 0)`, keeping RN's cookie jar) through a
config plugin in `MainApplication`, and delete `cacheDir/http-cache` once at start. Test: after browsing two profiles, `run-as <package> ls
cache/http-cache` is absent or empty. Owner: the Android developer, in a `fix/android-http-cache` PR; it should land before slice 5 ships.
Note for the same owner: the Android export (`packages/core/src/export/sources.ts`, `openFile`) does a GET of a signed link with `cache: 'no-store'`;
by the facts above that URL gets `_=<time>` appended on Android, which should break the signature. SEC-B10-03's MinIO run will show it.

## 1. Assets and trust boundaries
| Asset | Class | Where it may exist |
| --- | --- | --- |
| The stored file (all pages) | health data | storage; the GET response; held bytes for one visit (web: memory; Android: one `engine-*` copy in the cache folder, 3.4); the page picture (web: canvas and a `data:image/` string; Android: `engine-*.png`) |
| The signed link | bearer secret for 300 s or less | the `sign-download` answer; one GET; nowhere else |
| Document metadata (type, date, lab, doctor) and the values on DF-3 | health data | PostgREST answers; screen state; the PATCH body |
| The DF-5 draft | health data | screen memory for the visit only |
| Ids (`documentId`, `valueId`, page number) | not health data on their own | the web route, the Android screen params |

Boundaries: the app and `sign-download` (POST, JWT); the app and the storage provider (one GET); the app and PostgREST (RLS, the A10 guard);
on Android, the app and the isolated PDFium service (P-M5) and the app and every other app (intents, the system viewer); the device and its logs,
crash reports, browser storage, the URL, the tab title and the recent-apps thumbnail.

## 2. R1. Where Android opens the file: inside the app only (MUST; contract question 15)
Security agrees with the contract's recommendation: **"Open file" on Android opens DF-4 at page 1, inside the app.** The other option, the system
viewer through a temporary grant, is refused for the MVP. Why:
- **The file leaves our control.** The receiving app (a PDF viewer, Drive, an office suite) may keep its own copy, add it to its "recent files", index
  it, back it up to its cloud, or offer a cloud AI summary of it (CLAUDE.md: no cloud AI on health data). We can't see or delete any of that.
- **No FLAG_SECURE there.** The other app's windows show in recents and can be screenshotted (SR-16, OD-020).
- **The grant outlives our choice.** A `FLAG_GRANT_READ_URI_PERMISSION` grant lasts as long as the receiving activity's task does, and the app lock
  can't cover the other app.
- **A chooser leaks the file to whatever app the person taps,** including an app that uploads it.
- `Linking.openURL(signedUrl)` is no better: the browser downloads the file to the public Downloads folder (the link says `attachment`), and the link
  goes into browser history.

Rules:
1. No `ACTION_VIEW`, `ACTION_SEND` or chooser for a stored document. No `FileProvider` of ours (no `<provider>` that grants paths in `cache`, `files`
   or `files/inbox`). No `expo-sharing`, `expo-intent-launcher` or `Linking.openURL` with a signed link or a `file://` path. A later "share a report"
   feature is a new decision; the visit summary is the way to share (OD-020).
2. The signed link is never given to `Image`, `WebView`, `Linking` or any native viewer. It goes to one `fetch` (R3) and nowhere else. `PageImage`
   refuses `https:` anyway.
3. DF-4 (`reportPage`) and DF-5 (`editDetails`, and its type sheet) are FLAG_SECURE: both are already in `secure-screens.ts:16, 29`. The S5-0b window
   check (P-L3) runs with DF-4 drawn and with the DF-5 type sheet open.
4. Rendering goes through `fhr-pdf` `render` (the isolated service, P-M5) with the ADR-010 `PageRasteriser` settings: no annotation, link or form
   layer. This is P-M3: a stored file is untrusted when it is **shown**, not only at intake. No `android.graphics.pdf.PdfRenderer` in the app process
   and no `WebView`.
5. The web keeps its new tab for "Open file" (S5-B9, unchanged). DF-4 on the web renders with PDF.js `data` (never `url`), `enableScripting: false`,
   `enableXfa: false`, no `AnnotationLayer`, no link service (S5-A3 settings), into a canvas. No `<a>` and no navigation can come out of a page.

## 3. R2 to R4. The signed link and the bytes it fetches
### R2. Link lifetime and handling (MUST; SR-21, THREAT_MODEL O1)
1. The server rule stays: at most 300 s (`storage.ts:36`), and `sign-download` is the only way to the file. S5-B10 changes neither.
2. The app calls `sign-download` **only when the person asks for a page** (a page entry, "See on report", "Open file", "Try again"). It never calls it to
   prefetch or for a thumbnail (contract question 1: words only; agreed). No automatic retry: a 429, 404 or 503 shows its fixed state and waits for
   "Try again". Each call is one `view` in Activity (STORY-070 AC2), so a loop would flood the 12-month log and use the 300-an-hour budget.
3. **One link, one GET, right away.** The URL lives in a local variable of the fetch function. It is never stored, logged, put in an error, a route,
   `history.state`, a query-cache key, React state, `document.title` or a crash breadcrumb, and it is never fetched twice. If the GET fails
   (403 because it expired, a network error), the app shows `report-page-error`. The next "Try again" asks for a **new** link, which is a new `view`.
4. **Fetch once per visit** (contract question 2): security confirms. The first DF-4 of a visit fetches; later pages, Previous, Next, Bigger and Smaller
   reuse the held bytes, so the 300 s life does not matter after the first GET. A DF-4 opened from TR-3, the trend table or a Home card is its own
   visit. With CI's 3 s TTL, Next after 4 s must work with no second `sign-download` and no second storage GET (SEC-B10-01).
5. GET options. **Web:** `fetch(url, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' })` (P-L1). **Android:**
   `fetch(url, { method: 'GET', credentials: 'omit', headers: { 'cache-control': 'no-store' } })`, and **never the `cache` option**: on Android it
   rewrites the signed URL (section 0). The header is not signed (only `host` is, `s3.ts:44-54`), so the signature still holds; it keeps OkHttp from
   writing the file to `http-cache`. One shared core helper with a platform switch is fine; the tests pin both shapes.
6. Server side, P-L1: `sign-download` adds `'response-cache-control': 'no-store'` to its signed query if MinIO honours it (int test) and the R2 and
   B2 documents say they do (**UNVERIFIED** here; whoever makes the change cites the URLs and the date). This is an Edge Function change, outside
   `apps/*/src/reports/**`: the team lead either allows it in this PR or files a small `fix/` PR. R2.5 is the control either way.

### R3. Where the bytes live (MUST)
1. **Web:** an `ArrayBuffer` in the DF-4 controller's memory for the visit. The picture is a canvas turned into a `data:image/` string for `PageImage`
   (CSP `img-src 'self' data:` already allows it). No Blob URL; if one is ever used, the code that made it revokes it when the picture changes and
   when the visit ends. Nothing in `localStorage`, `sessionStorage`, IndexedDB, Cache Storage or a service worker. The bytes and the picture are
   dropped when the visit ends (back to DF-1, Home or the trend), at sign-out and at the idle sign-out.
2. **Android:** the bytes go from the GET to one `engine-*` copy through `fhr-pdf` (`createTemp`, tracked in `temps`). That copy is the "held file".
   Each `render` makes one `engine-*.png`. The screen deletes the old picture (`removeTemp`) when it draws a new page, so at most one picture is held.
   Bigger and Smaller scale the drawn picture and do not render again.
3. **Deleted** (both the held file and the picture): when the visit ends; when the app locks (contract section 9; after unlock the page is fetched
   again, which is a new `view`); at sign-out and every other way out of the account (`session.end`, S5-A7 R3.2: `sweepTemps`); and at app start
   (the module's own sweep). A kill during a visit leaves files that the next start sweeps.
4. No other copy: no `expo-file-system` download, no `Image` prefetch, no `http-cache` entry (R2.5), no file in `files/`, `Downloads` or the
   external cache.

### 3.4 Residual (Low, for the team lead to accept)
The held file and the page picture are plain files in the app's private cache folder for the length of a visit. They are not wrapped with the
Keystore key that protects the offline cache (SR-10), because the PDFium service needs a readable file descriptor. They are protected by the app
sandbox and Android file-based encryption, live for minutes, and are deleted on the paths above. This is the same model S5-A5 and S5-A7
accepted for engine temps, which live for seconds. The plan review's S5-A11 line, "only to the encrypted cache on Android", should be read as this.
Wrapping the held file would need a decrypt-to-pipe path in `fhr-pdf`; that is worth doing for the slice 7 saved copy, which lives far longer.

## 4. R4. Routes, titles and deep links (MUST)
1. Web route `/reports/<documentId>/page/<n>?row=<valueId>` (contract question 12): ids and a page number only. Never a test name, value, person
   name, lab or date in the path, query, hash or `history.state`.
2. `document.title` on DF-4 is "Page 2 of 3 - <app>" (the `h1`). The report line ("Lab report, 14 Jun 2026. For Asha") and the row label ("Row for
   LDL cholesterol") are **not** in the title: tab titles go into the browser's history database on a shared PC.
3. Inputs are checked before use. `documentId` and `row` must be UUIDs and `n` an integer from 1 to the page count. A `row` that is not a value of this
   document, or that this account can't read (RLS gives no row), draws no frame and shows no error that holds the id. A bad `documentId` shows
   `report-page-gone`. No input ever reaches a URL without `encodeURIComponent`, and none reaches the PostgREST filter except as `id=eq.<uuid>`.
4. Android: `reportPage` and `editDetails` take the same three keys from in-app navigation only. No intent filter or App Link opens them. The app's
   only deep links stay the invite App Links (SR-31). After the lock, the screen is not restored with a held file: it fetches again.

## 5. R5. Edit details: who sees the control, and the server as the guard (MUST)
### 5.1 The control follows the matrix; RLS and the A10 guard decide
1. `report-edit` is rendered only for a role that may write for this person: Owner and Caregiver for anyone; Member for the own person (also on a report
   someone else added, STORY-059 cell 14). It is never rendered for a Viewer, for a Member on another person, in Calm, or for a report in Trash. The
   client works this out from the role and own-profile id it already reads (`useFamilyRole`, both apps) with one core rule that mirrors
   `app.can_write_profile` (today `canEditCard` in `packages/core/src/insights/emergency-entry.ts:50` says exactly that; reuse it or move it to a
   neutral name, do not write a second copy). That is a convenience only.
2. **The server is the guard.** Every write is a PATCH with the caller's JWT and no service role. `documents_update_trash_restore`, the column grants
   (`doc_type`, `doc_date`, `lab_or_hospital`, `doctor`) and `app.documents_edit_guard` decide. A hand-made PATCH from a Viewer or from a Member on
   another person gets 42501 `not_allowed`, and the row is unchanged (SEC-B10-07). The app maps it to `edit-refused` and removes `report-edit` after the
   re-read.
3. The client never sends `labels`, `is_handwritten`, `profile_id`, `deleted_at` or any column that is not granted (contract question 5: no
   "Handwritten" switch; agreed). Sending one would be refused anyway; the test pins the body keys.

### 5.2 The write's shape
1. `PATCH rest/v1/documents?id=eq.<uuid>` with a JSON body holding only the four granted keys that changed, and
   `Prefer: return=representation` with `select=id,doc_type,doc_date,lab_or_hospital,doctor` so the app knows whether one row changed. The URL holds
   the id and the column names only.
2. Undo (contract question 13) is the same PATCH with the earlier values. It writes a second `edit` entry, which is honest. If it fails, the fixed
   words "We could not undo. The new details are kept." are shown.
3. The client checks first (date from 1900 to today on the device, at most 200 characters, control and direction characters removed as typed or
   pasted). The server checks again (A10 2.4).
4. Error texts are the fixed strings of contract section 12. PostgREST `message`, `details` and `hint` are never shown, logged or kept (S5-0b).

### 5.3 "Someone else changed this report" (contract question 8; decided A by the team lead, 22 Dec 2026)
The contract's recommendation, a conditional PATCH that also matches the four values DF-5 was opened with, is
`PATCH documents?id=eq.X&doc_date=eq.2026-06-14&lab_or_hospital=eq.<lab>&doctor=eq.<doctor>`. That puts the lab, the doctor and the date in the
request URL, and P-M7 forbids it: whether Supabase's API logs keep the query string is still **UNVERIFIED**, so we assume they do. Options:
- **A) Decided, no migration:** at Save, read the row by id (`GET documents?id=eq.<uuid>&select=doc_type,doc_date,lab_or_hospital,doctor,deleted_at,status`),
  compare with the values DF-5 opened with **on the device**, and if they match, PATCH by id only. A mismatch shows `edit-conflict`; Trash and gone
  map as in contract section 12. A write between the read and the PATCH (milliseconds, about 15 people) is last-write-wins, and both writes are in
  Activity. Accepted as Low.
- B) Atomic: a SECURITY INVOKER RPC `update_document_details(p_id, p_expected jsonb, p_new jsonb)` called by POST, or a `version` column bumped by
  the edit guard. Either needs a migration slot (none is planned for S5-B10).
- Not acceptable: the conditional filter with lab, doctor or date in the URL. A filter on `doc_type` alone would be allowed (a word from nine), but it
  catches little.

## 6. R6. No health data in logs, errors or crash reports (MUST; STORY-096, SR-50)
1. No log line, `throw`, error boundary, i18n missing-key fallback, crash breadcrumb or Android logcat line holds a test name, value, unit, person
   name, lab, doctor, date, raw text, file name, page text, signed URL, object key or id. Registered codes from `packages/core/src/log-codes.json` only
   (`fhr/log-registry`). Any new code (for example `report_page.render_failed` or `report_edit.failed`) goes through security's review of the registry.
2. Render and download failures carry no engine message: PDF.js and PDFium errors can quote document text. They map to `report-page-error`.
3. The DF-4 `alt` text and the row label hold the type, date and test name. They are fine on a FLAG_SECURE screen and in the accessibility tree, and
   never go into a log or the tab title.
4. Tests use synthetic fixtures only (`fixtures/reports`), never `private-fixtures/`.

## 7. Tests the qa-lead writes (ids for the acceptance plan)
| Id | Level and file | What it proves |
| --- | --- | --- |
| SEC-B10-01 | unit `packages/core/test/STORY-015.report-page-fetch.test.ts` | one `sign-download` per visit: page 1, Next, Previous, Bigger, Smaller and a second DF-4 from DF-3 make one call and one storage GET; a DF-4 from TR-3 is a new visit; with a 3 s TTL, Next after 4 s makes no new call; 429, 404 and 503 make no automatic retry (call count stays 1 until "Try again") |
| SEC-B10-02 | same file | web GET init is exactly `{ method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }`; the URL passed equals the signed link byte for byte; the link is not in the returned object, any thrown error or the captured log |
| SEC-B10-03 | unit `apps/mobile/test/STORY-015.report-page-fetch.test.ts` and int against MinIO | Android GET sends header `cache-control: no-store`, has no `cache` option, and the URL reaching `fetch` equals the signed link (no `_=`); int: that request succeeds against MinIO, and the same link with `&_=1` appended is refused (proves section 0's inference) |
| SEC-B10-04 | Maestro `e2e/mobile/STORY-015-source-link.yaml` with `run-as` steps | after DF-4, Next, Bigger and back to DF-1: no `engine-*` file in `cache`, nothing new in `cache/http-cache`, nothing new in `files`; the same after lock with DF-4 open, after sign-out, and after `am force-stop` mid-visit plus relaunch (before Home draws) |
| SEC-B10-05 | config and source checks `apps/mobile/test/STORY-015.no-external-viewer.test.ts` | merged release manifest has no `<provider>` of ours granting cache or files paths; `apps/mobile/src/reports/**` has no `Linking.openURL`, `IntentLauncher`, `expo-sharing`, `ACTION_VIEW`, `WebView` or `PdfRenderer`; Maestro: tapping `report-open` lands on `report-page` and `dumpsys activity` shows our activity on top |
| SEC-B10-06 | unit on `secure-screens.ts` plus the S5-0b window check | `reportPage` and `editDetails` are secure by name; FLAG_SECURE on every app window with DF-4 drawn and with `edit-type-sheet` open (P-L3) |
| SEC-B10-07 | contract `backend/supabase/functions/tests/STORY-059.edit-details.test.ts` (or pgTAP if QA prefers) | a Viewer's and a Member-on-another-person's hand-made PATCH of `doc_type` gives 42501 `not_allowed`, the row is unchanged and no `edit` entry is written; an Owner's PATCH of `labels` or `is_handwritten` is refused |
| SEC-B10-08 | unit `apps/{web,mobile}/test/STORY-008.edit-details-write.test.tsx` | Save sends one PATCH whose URL matches `documents\?id=eq\.<uuid>(&select=...)?` and holds no lab, doctor or date string; body keys are a subset of the four granted keys; the 5.3 A read is by id only; Undo has the same shape; a 42501 stub shows `edit-refused` and removes `report-edit` |
| SEC-B10-09 | golden or unit log capture, extend `packages/core/test/golden/STORY-096.log-capture.test.ts` | DF-3, DF-4 and DF-5 flows with a fixture whose lab is `CANARY-LAB`, doctor `CANARY-DR` and a known value, through every error (404, 429, 503, failed GET, render failure, 42501, each P0001, network): no canary, value, id or `X-Amz-` string in any captured channel; codes only |
| SEC-B10-10 | e2e web `e2e/web/STORY-015-source-link.spec.ts` | `location.href` holds ids only; `document.title` on DF-4 is "Page n of m - ..." with no test or person name; `history.state`, the four storages and Cache Storage hold no signed link, name or value; every `<img>` under `report-page-region` has a `data:` src; no `securitypolicyviolation`; a `row` of another document or another family, a non-UUID `row` and `n` = 0 or past the end draw no frame and show no id |
| SEC-B10-11 | e2e web, same spec | P-M3 on the display path: the hostile fixture (OpenAction, a JavaScript action, a link and a file-attachment annotation) opens in DF-4 with no `<a>` inside the region, no new tab, no navigation and no console error text |
| SEC-B10-12 | component `apps/{web,mobile}/test/STORY-059.edit-controls.test.tsx` (contract section 13) | `report-edit` present and absent exactly per the matrix, Calm and Trash included. Listed here so the security review reads it with SEC-B10-07 |
| SEC-B10-13 | int `backend/supabase/functions/tests/STORY-063.sign-download-cache.test.ts` (only if R2.6 is done) | the presigned GET's response from MinIO carries `Cache-Control: no-store` |

## 8. What I check at review
- Every `sign-download` call site and the GET helper: when it is called, the options per platform, and where the URL goes (nowhere).
- The held-file lifecycle in the DF-4 controller: `createTemp`, `removeTemp`, the lock and `session.end` hooks, and the one-picture rule.
- That `apps/mobile/src/reports/**` has no intent, viewer or `Linking` path, and the merged manifest diff.
- The DF-5 PATCH, the 5.3 read, Undo, and the role helper against `app.can_write_profile`.
- Every `log(...)`, `throw` and error mapping in `reports/**`, `trends/**` and `summary/**` that this PR touches, and the log-code registry diff.
