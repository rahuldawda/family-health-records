# Security review, plan stage: slices 5 and 6

Reviewer: security-engineer · 20 Dec 2026 · Reviewed: `docs/stories/SLICE5_6_PLAN.md` at `f97949d` (branch `docs/s5-plan`, PR #34), against
`docs/security/THREAT_MODEL.md`, `docs/architecture/DOCUMENT_PIPELINE.md`, ADR-003 (slice 4 addendum), ADR-004, ADR-006 and the code on `main` at
`631d0a3`. No code for slices 5 and 6 exists yet, so this review says what each PR must design in and which drafts security reviews before build.
Standards: OWASP MASVS v2 with the MASTG testing profiles (MASVS v2.0.0 replaced L1/L2 with profiles), ASVS 5.0 level 2 for the web app and API.

## Verdict

**Approved for build with the changes below.** One High (P-H1) blocks S6-B2 only: as written, the plan builds O4 on an API that implements the
opposite of O4. Every other PR may start in its slot; the PRs in "Plan-stage sign-off" need their migration, ADR or design note reviewed by
security before the build commits land, not after.

## Decisions needed (team lead)

1. **P-H1, Doctor Mode exit with the app lock off (S6-B2).** O4 = A was decided on 20 Dec 2026, but `packages/core/src/app-lock.ts` and a protected
   STORY-078 test encode O4 = B. Options: **A)** S6-B2 may change `app-lock.ts`, and the team lead amends the STORY-078 test (it is protected); **B)** keep
   the existing API, which ships the behaviour the owner turned down. Recommendation: **A**.
   Sub-question, the phone has no screen lock at all, so nothing can be asked: **a)** "Show Doctor" is not offered and says it needs a phone screen lock
   (fails closed); **b)** Doctor Mode opens and leaves at once (O4 = B on those phones). Recommendation: **a**. If the team lead reads O4 as not covering
   this case, it goes to the owner.
2. **P-M1, server-side guard on `auto_accepted` (S5-A10).** O1 keeps auto-accept off, but only `thresholds.json` on the device enforces that; the
   database accepts `auto_accepted` from any writer. Options: **A)** S5-A10's migration adds a server setting (default off) that the insert policy checks,
   switched on together with the O1 floors; **B)** rely on `thresholds.json`. Recommendation: **A**.

## Findings against the plan and the code on `main`

| ID | Severity | Where | Problem | Fix |
| --- | --- | --- | --- | --- |
| P-H1 | **High** (design; no exposure today, as no Doctor Mode screen exists) | `packages/core/src/app-lock.ts:60` (`if (!enabled) { doctorMode = false; return; }`), `:67` (`else doctorMode = false;`); `packages/core/test/STORY-078.lock-timer.test.ts:176` ("with app lock off ... leaving Doctor Mode is immediate"); plan row S6-B2 ("`app-lock.ts` only through its existing API") | With the app lock off, leaving Doctor Mode, and the 10-minute idle, return straight to the full app with every family profile. O4 = A says leaving always asks for the phone's screen lock. Built as planned, S6-B2 fails O4 and THREAT_MODEL E2 / SR-14, and the "Low" residual risk R4 no longer holds. | Amend the S6-B2 row: it changes `app-lock.ts`. With the app lock off, `exitDoctorMode` and `tick()` set a pending `exit_doctor` that only a device-credential prompt clears (BiometricPrompt with `DEVICE_CREDENTIAL`, as SR-13); until then only Doctor Mode or a blank "Unlock to continue" screen shows. The team lead amends line 176 to the O4 = A rule and adds the idle case. Decision 1 above. |
| P-M1 | Medium (integrity, patient safety) | `backend/supabase/migrations/20261220185000_slice4_documents.sql:312` | Any writer, or a modified client, can insert `auto_accepted` values, which S5-B6's chart read shows with no review. O1 makes "nothing auto-accepted" the rule, but the server does not hold it. | Decision 2. Add `and (verification_status = 'pending' or app.auto_accept_enabled())` in S5-A10's migration; the setting is a row only the service role writes, default off; pgTAP: an `auto_accepted` insert is refused while it is off. |
| P-M2 | Medium (combined policies) | plan rows S5-A10 and S4-8 (TL-1) | Column grants belong to the role, not to a policy, and permissive UPDATE policies combine with OR. Once `authenticated` may UPDATE `deleted_at` (S4-8) and `doc_type` etc. (S5-A10), anyone who passes *either* policy can change *every* granted column: a member could trash through the edit policy, or restore (STORY-060 #20 denies that). The same holds for `lab_values.verification_status`: an edit could set `auto_accepted`, or move `rejected` back to `confirmed` with no `confirm` entry. | State changes (trash, restore, confirm, reject) go through SECURITY DEFINER functions with an empty `search_path` and `auth.uid()` as the actor; direct UPDATE stays for metadata and value edits only. A `BEFORE UPDATE` trigger compares OLD and NEW and refuses any change outside the columns the path may touch; `profile_id`, `document_id`, `uploaded_by`, `origin`, `raw_text` and `object_key` are never granted. Allowed transitions: `pending` to `confirmed` or `rejected`, and `confirmed` to `confirmed` (an edit, logged as `edit`); never to `auto_accepted` or `pending`. pgTAP covers every cross-combination (an edit user trashing, a trash user editing, a restore through each policy) and runs with S4-8's migration applied. |
| P-M3 | Medium (stored hostile files) | plan rows S5-A3, S5-A5, S5-B10, S5-A11 | SR-40 stripping runs on the uploader's device, and the server cannot check it: a modified client can PUT an unstripped PDF straight to its presigned URL. Every other member then opens it in DF-4, the review crop and Doctor Mode. | Treat every stored file as untrusted when it is shown, not only at intake: the display path uses the same hardened engine settings as intake (below), with no annotation or link layer, and Android renders it in the isolated process (P-M5). Intake hardening alone is not enough. |
| P-M4 | Medium (removed pages survive) | plan row S5-A4 (page removal), ADR-010 | Editors that delete a page from the page tree and then save, or save incrementally, leave the removed page's objects and the original revision in the file. A page the user saw as removed would then still be in storage. | Write the output by copying the kept pages into a new document and saving it in full (no incremental save). An independent check reads the output and requires the page count to equal the kept count, with no page or content-stream objects outside the page tree. Text and values come from kept pages only. The golden STORY-007 tests assert this on a fixture whose removed page holds a known string. |
| P-M5 | Medium (native parser in the app process) | plan row S5-A5 (ADR-010 Android) | PDFium is C++ parsing untrusted input in the process that holds the session tokens and the cache key handles. The `PdfRenderer` reference itself advises running untrusted files in an isolated process (DOCUMENT_PIPELINE section 17). | ADR-010 decides on an `android:isolatedProcess="true"` service for parsing, rendering and rewriting: it gets a file descriptor and returns bitmaps, text and the rewritten file, and has no network and no permissions. ADR-010 also names the PDFium revision and how updates reach us (PDFium gets security fixes often); an abandoned wrapper is excluded (see the library table). If the isolated process is turned down, the ADR records why. |
| P-M6 | Medium (privacy: location) | plan rows S6-A1, S6-A2, S5-A6 (images) | O2 = B means scans and photos are not recompressed, so a phone photo keeps its EXIF, GPS coordinates included, in storage, in every member's download and in any later share. | Strip EXIF, XMP and the GPS block from JPEG, PNG and WebP losslessly (drop the metadata segments, no re-encode) before hashing the stored copy; the source hash stays the hash of the file as picked. Strip the PDF Info dictionary and XMP at the SR-40 rewrite as well (lab software often writes the patient name into `/Title`). Golden test: a fixture with a GPS tag comes out without it. |
| P-M7 | Medium (hashes and search terms in provider logs) | plan rows S5-A9 (TL-5 B: "an RLS read of `documents` by `sha256`"), S6-B3, S6-B4 | A PostgREST read written as `GET /documents?sha256=eq.<hash>`, or a search RPC called with GET, puts the hash or the search term in the request URL. Whether Supabase's API logs keep the query string is **UNVERIFIED** (supabase.com was not reachable from this session); it is safer to assume they do. STORY-021 AC7 says search terms are never logged. | Hashes, search terms and filter values travel in POST bodies only: the duplicate check is an RPC `find_duplicates(p_hashes text[])` (SECURITY INVOKER, ids only in the answer), and search is an RPC called with POST. The backend-engineer verifies the Supabase log fields in the S6-B3 migration draft, with the URL and the date. |
| P-L1 | Low (shared PC cache) | `backend/supabase/functions/sign-download/index.ts:31-32`; plan rows S5-A11, S5-B10 | The web keeps nothing (OD-007), but a signed GET of a document is an ordinary response that the browser may write to its disk cache on a shared PC. | Web clients fetch documents with `fetch(url, { cache: 'no-store' })`, render from memory and revoke Blob URLs. `sign-download` also adds `response-cache-control: no-store` if R2 and B2 honour it (**UNVERIFIED**; S5-B10 checks against MinIO and the provider docs). |
| P-L2 | Low (doc drift) | THREAT_MODEL SR-42, section 6.8 | `pdfjs-dist` 6.5.438 has no `isEvalSupported` option: the string is not in `build/pdf.mjs`, and the worker has no `eval` or `new Function` (tarball inspected 20 Dec 2026). SR-42 as worded cannot be tested. | SR-42 becomes: PDF.js pinned; `enableScripting` false; `enableXfa` false; `pdf.sandbox.*` and `wasm/quickjs-eval.*` not copied to `public/vendor`; the CSP has no `'unsafe-eval'` (the real control); worker served from our origin. Security updates THREAT_MODEL in this review's follow-up PR; S5-A3's tests use the new wording. |
| P-L3 | Low (regression guard) | `apps/mobile/src/kit.tsx:159` (`Sheet` uses RN `Modal`, a separate Android window); `apps/mobile/modules/fhr-secure-window/.../FhrSecureWindowModule.kt:23` (flag on the activity window only) | FLAG_SECURE is per window. React Native 0.88.2 copies the activity's FLAG_SECURE onto the Modal's dialog when it opens (`ReactModalHostView.kt:338-343`), so sheets on secure screens are covered today, but only through framework internals. Slices 5 and 6 add sheets that show records (CM-4, DF-2, edit details, review "change it"). | S5-0b adds a check that runs on a secure screen with a sheet open and asserts FLAG_SECURE on every app window (`adb shell dumpsys window windows`, in the Maestro or instrumented run). A sheet must never open before the screen's `show()` has resolved. |

## Plan-stage sign-off: what security reviews before build

| PR | Risk | Before build | Design in now (each item is a test or a review check) |
| --- | --- | --- | --- |
| **S5-0a** | Medium (every later PR logs through it) | the logger's field list and the deny-list | The logger takes typed fields only: `code` and `stage` from string-literal enums, `count`, `ms`, `bytes`, `page` (index), a local random `jobId`. Unknown keys are dropped, and no field takes free text or an `Error.message` (PostgREST, PDF.js and Tesseract messages can carry content). The STORY-096 AC5 deny-list includes crash and analytics SDKs, and a check fails the build if a new dependency declares an install script that is not allowed (Tesseract.js 7.0.0 has `postinstall: opencollective-postinstall`; keep it blocked). ESLint `no-restricted-globals`/`no-restricted-imports` in `packages/core/src/extraction/**` and `insights/**`: `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `navigator.sendBeacon`, `importScripts`, `node:http(s)`, `node:net`, `node:dns`, `node:fs`, `node:child_process`. |
| **S5-0b** | Medium | the secure-screen list; the error mapping | Every slice 5 and 6 screen that shows a record is in `SECURE_SCREENS`, Doctor Mode and the emergency card included; the upload and scan-confirm screens too. Clients drop PostgREST `details` and `hint` and keep `code` only; the error boundary logs a code, never `error.message` or props. P-L3's window check. |
| S5-A1 | Low | none | Pure core; covered by the S5-0a lint. |
| S5-A2 | Medium | none (PR-stage review) | The golden log-capture run captures the logger sink **and** global `console.*`, because PDF.js calls `console.warn("Warning: ...")` at its default `VerbosityLevel.WARNINGS` (1) with document-derived text. It fails on any expected value, marker, patient or lab name from the fixtures. Global `fetch` and `WebSocket` are stubbed to throw during the run. Every adapter sets `verbosity: 0` (ERRORS). |
| **S5-A3** | **High** (hostile input, web) | **ADR-010 draft** | PDF.js options: `data` (never `url`), `enableScripting: false`, `enableXfa: false`, `isEvalSupported` dropped (P-L2), `maxImageSize` and `canvasMaxAreaInBytes` set (both default to -1, unlimited, in 6.5.438), `cMapUrl`, `standardFontDataUrl` and `wasmUrl` on our origin; no `AnnotationLayer` and no link service. Decide either `'wasm-unsafe-eval'` in `script-src` (needed for Tesseract in S6-A1 anyway) or `useWasm: false` with the JS fallbacks; `img-src` gains `blob:` only if `PageImage` uses Blob URLs; `worker-src 'self'` stays (no Blob workers). SR-40 stripping is a **rebuild**: a new document with the kept pages' contents and resources only. Dropped: catalog `/Names` (JavaScript, EmbeddedFiles), `/OpenAction`, `/AA`, `/AcroForm`, `/XFA`, `/Info`, `/Metadata`, and per page `/AA` and `/Annots` (FileAttachment, RichMedia, Screen, Movie, Sound, 3D, Link and Widget annotations carry actions or files). A second parser (not the writer) then reads the output and refuses it if any name in that set appears after decoding `#xx` name escapes and object streams; grepping bytes is not enough. Hostile fixtures (THREAT_MODEL 6.8) plus a `/J#61vaScript` name and an action inside an object stream. Page cap 200 and the size cap before parsing; a per-page time-out. e2e fails on any `securitypolicyviolation` event. |
| S5-A4 | Medium | none (PR-stage review) | P-M4 (rebuild, full save, independent page-count check). |
| **S5-A5** | **High** (native parser, Android) | **ADR-010 Android section** | P-M5 (isolated process, PDFium revision and update path). 16 KB page alignment of every `.so`. Temp files are named with random UUIDs in `noBackupFilesDir` or `cacheDir`, deleted at job end, on sign-out and by a sweep at app start. No file name, text or page content in `Log.*`, and R8 strips `Log.d/v/i`. Out-of-memory is caught in the service, so the app does not crash. |
| **S5-A6** | **High** (new API fields, CSP, first real uploads) | **migration draft**; `create-upload` field validation | Every new body field is validated against an allow-list and length (labels from the TL-6 system list), and an error names the field, never its value. The cap value (TL-7) is enforced before any parse. Write order as ADR-003 M3: pages and values only while `uploading`, inserts on the caller's JWT, never the service role (the "Failing row contains" rule of the slice 4 addendum). `connect-src` lists the exact storage endpoints, with no wildcard. P-M6 metadata strip. Blob URLs revoked at job end. Text is uploaded for kept pages only. |
| S5-A7 | Medium | none (PR-stage review) | The picked `content://` stream is copied with a byte cap counted while copying (never trust `OpenableColumns.SIZE`), the display name is ignored, magic bytes are sniffed, and the copy is deleted at job end (SR-20). FLAG_SECURE on upload screens. |
| S5-A8 | Low-Medium | none (PR-stage review) | The patient name read from the report is compared on the device and is **not stored** (no column, no `source_summary` key); only the match result is kept. It is never logged. |
| **S5-A9** | Medium | the duplicate-read shape | P-M7: a POST RPC, SECURITY INVOKER, `search_path = ''`, returning ids only; hashes never logged. Hidden profiles stay hidden (RLS), so a duplicate on a consent-withdrawn profile is not revealed. |
| **S5-A10** | **Highest** (the review queue's write paths) | **migration draft**, read together with S4-8's | P-M1, P-M2. `verified_by` and `verified_at` are set by trigger from `auth.uid()` and `now()`, never by the client. Edits only on `ready`, non-trashed documents. `edit` and `confirm` entries are ids and the action word only. TL-4 check. Revoke `EXECUTE` from `public` and `anon` on every new function (Postgres grants it to PUBLIC by default). Any definer function that writes health tables validates its input before a check constraint can fire. The full local db suite runs before push. |
| S5-A11 | Medium | none (PR-stage review) | All writes go through S5-A10's policies and functions, never a service role. The crop is made in memory from one signed download per document (`sign-download` allows 300 links an hour), never written to disk on the web (P-L1), and only to the encrypted cache on Android. `raw_text` and AI suggestions are rendered as plain text, with no HTML sink. A viewer gets no write controls, and the server refuses them anyway (STORY-014 AC6). |
| **S6-A1** | **High** (second engine on hostile images) | **ADR-010 addendum** | Tesseract.js: `workerPath`, `corePath` and `langPath` on our origin (the defaults point at `cdn.jsdelivr.net`, verified in 7.0.0's source), `workerBlobURL: false` (default true, which needs `worker-src blob:`), `logger` a no-op, no `debug`. The vendored WASM and `traineddata` are copied by a script that checks SHA-256 against pinned values. Image pixel cap before decode (decompression bombs). ML Kit bundled vs Play services: whether Play services sends usage telemetry is **UNVERIFIED** (Google's developer site was not reachable from here); compliance-reviewer checks ML Kit's data-disclosure page before the addendum is accepted. |
| S6-A2 | Medium | design note in the ADR-010 addendum | The ML Kit scanner is Google's activity, so FLAG_SECURE cannot cover it (accepted, Low: it shows the paper the person is holding). Result URIs are treated like picked files (copied, then the scanner's files deleted). Camera permission need is **UNVERIFIED**; the data inventory lists the scanner. |
| **S6-A3** | **High** (exported entry point) | the intake design | MIME filter `application/pdf`, `image/jpeg`, `image/png`, `image/webp` only, never `*/*`. `content://` only: refuse `file://` and our own authorities (stops a confused-deputy upload of our own private files). Check the `EXTRA_STREAM` type (a non-Uri parcelable must not crash the app), cap the count for `SEND_MULTIPLE`, copy with a byte cap, use a random name, sniff magic bytes. While locked, nothing is shown until unlock; when signed out, the copy is deleted. While Doctor Mode is open, an incoming share or deep link waits until the Doctor Mode exit has passed the lock. Prefer our own small Kotlin module to a third-party share-intent library; if one is used, it goes through a `chore/` PR with the library checks below. |
| **S6-A4** | Medium | **migration draft** | The idempotency key is a random UUID from the device, unique per `(uploaded_by, key)`, so a replay returns the document only to the same uploader, and the key is never derived from the file hash. Queued source copies on Android are encrypted with the ADR-006 file key (or kept only as URI grants) and wiped on sign-out and on an account change; job records hold ids and states only. The web keeps the queue in memory only. |
| S6-A5 | Low | none | Covered by S5-0a and S5-A2 rules. |
| S6-A6 | Medium | none (PR-stage review; compliance lists the model download) | Prompts and outputs are never logged. The grounding check (DOCUMENT_PIPELINE 11.2) is tested with adversarial recorded outputs (an injected value, a wrong line, an instruction in the document text). Results are always `pending`, never `auto_accepted` (already in the insert policy). `genai-prompt` version **UNVERIFIED** here. |
| S5-B1 | Low | none | |
| **S5-B2** | Medium | **migration draft** | `emergency_cards`: RLS enabled and forced, column grants, an `edit` entry with every UPDATE (same rule as ADR-003's slice 4 addendum), unique `profile_id`. PostgREST upsert needs both INSERT and UPDATE policies, so test it both ways. Length caps on the contact's name and phone (a third person's data, DATA_INVENTORY). EXECUTE revoked from `anon`. |
| S5-B3 | Medium | none (PR-stage review) | **No lock-screen card**: the card route sits inside the lock gate. There is no app shortcut, widget, notification or deep link that opens it while locked (STORY-050 and STORY-051 put lock-screen access out of scope; making it reachable without the lock would be an owner decision, because anyone holding the phone would see health data). Responders use Android's own emergency information (CONSENT C7 text). FLAG_SECURE. |
| S5-B4 | Low | none | The chosen profile id is not health data (ADR-003 addendum), but keep it in `sessionStorage`, or key it by account and clear it at sign-out, so a shared PC does not keep it. |
| **S5-B5** | Low | **migration draft** | The acknowledgement is written by a definer function for `auth.uid()` (or a consent record), not by widening UPDATE on `accounts`. |
| **S5-B6** | **High** (every chart and the summary read through it) | **migration draft** | A view with `security_invoker = true` (pgTAP asserts it in `pg_class.reloptions`), or a SECURITY INVOKER function with `search_path = ''`; **never a materialized view** (materialized views do not apply RLS). `auto_accepted` and `confirmed` only. The trash rule matches S4-8: say whether values of a trashed document are charted, and test it per role. Hidden (consent-withdrawn) profiles return nothing. Anon gets nothing. |
| **S5-B7** | Medium | **ADR-011 draft** | Licence, telemetry, CVEs and package identity for each library (table below); exact pins; tooltips and labels as text, no HTML sinks; no network. |
| S5-B8, S5-B9 | Low | none | Reads through RLS only; one person per summary. |
| S5-B10 | Medium | none (PR-stage review) | P-M3 and P-L1 on the display path: canvas only, no annotation layer, `no-store` fetch. Edit controls follow S5-A10 and are refused by the server for a viewer. |
| **S6-B1** | Medium | **migration draft** | The Doctor Mode `view` entry is written by a definer RPC that takes only `p_profile`, uses `auth.uid()` as the actor, checks that the caller can read the profile (no entries for another family's ids), is rate-limited, and writes ids only. Being client-initiated, it can be skipped by a modified client; this is recorded as residual (Low) against SR-41. Doctor Mode holds toasts, update prompts, deep links and shares until exit. One profile on every screen. FLAG_SECURE. |
| **S6-B2** | **High** | **design note (P-H1) and the amended test** | P-H1. "Home and return" asks for the lock before anything else draws. Web: the 10-minute idle sign-out revokes the session (`signOut`), blanks the React tree **before** navigating, and a `pageshow` handler with `event.persisted` wipes and reloads, so Back cannot bring records back from the back-forward cache. |
| **S6-B3** | **High** (SQL over all page text) | **migration draft** | SECURITY INVOKER, `search_path = ''`, parameters only, **no dynamic SQL** (no `EXECUTE` or `format()` with terms; that also keeps terms out of `pg_stat_statements`). Escape `%`, `_` and `\` for LIKE/ILIKE, cap the term length and the result count, and set `statement_timeout` on the function. A POST RPC (P-M7). Recent searches are not stored on the web, and on Android only in the encrypted cache. `pg_trgm` on the free plan and the index size against 0.5 GB are **UNVERIFIED**; note that the per-page text cap (200,000 characters) times 1,000 pages lets one document reach about 200 MB, so the index amplifies a quota attack. |
| **S6-B4** | Medium | **migration draft** | As S6-B3; filter values as typed array parameters; column names from a fixed allow-list if anything is dynamic. |
| S6-B5 | Low | none | Restore and purge are enforced by S4-8's functions; the screen only hides controls. |

## Library check (20 Dec 2026)

Versions and licences from the npm registry (`https://registry.npmjs.org/<name>`), and known advisories from npm's bulk advisory endpoint
(`https://registry.npmjs.org/-/npm/v1/security/advisories/bulk`), both read 20 Dec 2026. The endpoint was checked against a known case first:
`pdfjs-dist` 4.1.392 returns GHSA-wgrm-67xf-hhpq (CVE-2024-4367). The OSV API (`api.osv.dev`) was not reachable from this session. "No advisory"
means none in that endpoint on that date, not a review of the code. "No network APIs" means a grep of the published JS for `fetch(`,
`XMLHttpRequest`, `sendBeacon`, `WebSocket` and `importScripts` found none.

| Package | Version (published) | Licence | Advisories | Notes |
| --- | --- | --- | --- | --- |
| `pdfjs-dist` | 6.5.438 (1 Nov 2026) | Apache-2.0 | none | No `isEvalSupported`, no `eval` in the worker (P-L2). It bundles the WASM decoders `jbig2`, `openjpeg` (BSD-2) and `qcms`, plus `quickjs-eval.wasm` (MIT) for PDF scripting, which must not be shipped. `maxImageSize` and `canvasMaxAreaInBytes` default to -1. |
| `pdf-lib` | 1.17.1 (6 Nov 2021) | MIT | none | Last release over five years ago: no security fixes are coming. Not recommended. |
| `@cantoo/pdf-lib` | 2.11.1 (15 Sep 2026) | MIT | none | A maintained fork. Its extra dependencies (`node-html-better-parser`, `culori`, `fflate`) widen the surface; ADR-010 checks them. |
| `tesseract.js` | 7.0.0 (15 Dec 2025) | Apache-2.0 | none | Defaults to the jsDelivr CDN for worker, core and language data; `workerBlobURL: true` by default; has a `postinstall` script. Depends on `tesseract.js-core ^7.0.0`, while that package's `latest` tag is 6.1.2: pin 7.0.0 explicitly. |
| `uplot` | 1.6.32 (14 Mar 2025) | MIT | none | No network APIs; no dependencies. |
| `chart.js` | 4.6.3 (6 Dec 2026) | MIT | none | No network APIs. |
| `recharts` | 3.11.3 | MIT | none | No network APIs; 10 runtime dependencies (Redux toolkit, immer and others). |
| `victory-native` | 45.0.0 (16 Dec 2026) | MIT | none | Peer `react-native-skia >=2.15.5` (unscoped). |
| `react-native-skia` | 3.14.0 (3 Dec 2026) | MIT | none | Repository `github.com/wcandillon/react-native-skia`. The scoped `@shopify/react-native-skia` is at 2.14.0 (1 Oct 2026). Two names for one project is a supply-chain trap: ADR-011 confirms the rename from the project's own repository before choosing either. |
| `react-native-svg` | 15.16.2 (30 Nov 2026) | MIT | none | |
| `d3-color` | below 3.1.0 | ISC | **GHSA-36jr-mh4h-2g58 (high, ReDoS)** | If any d3 package is used, the lockfile must resolve `d3-color` 3.1.0 or later. |
| `com.github.barteksc:pdfium-android` | 1.9.0 (last update 28 Jun 2018, Maven Central metadata) | not checked | not checked | Abandoned, so an old PDFium: excluded. |
| `io.legere:pdfiumandroid` | 3.0.4-alpha01 (26 Jul 2026, Maven Central metadata) | **UNVERIFIED** | **UNVERIFIED** | An alpha; ADR-010 checks its licence, PDFium revision and 16 KB support before it is considered. |
| ML Kit (text recognition, document scanner, `genai-prompt`) | **UNVERIFIED** | | | Google's Maven repository (`dl.google.com`) was not reachable from this session; ADR-010 re-checks. |

Every new dependency arrives in its `chore/` PR with: an exact pin, the licence on the allow-list (MIT, ISC, BSD-2/3, Apache-2.0), the advisory check
output pasted, no install script unless the team lead allows it, the SBOM diff, and the tracking-SDK deny-list check passing.

## Threats to design in now (cross-cutting)

- **No health data leaves the device except the decided fields (DOCUMENT_PIPELINE 14).** OCR and the parser run in workers and modules with no network
  code. On the web the CSP `connect-src` is the backstop: it blocks any CDN fetch, so a misconfigured Tesseract path fails closed. In Node, the core lint
  and the stubbed globals enforce it. e2e records every request during an upload and allows only Supabase and the storage endpoints.
- **Third-party libraries log on their own.** The `no-console` rule does not cover `node_modules`. Set PDF.js `verbosity: 0`, give Tesseract a no-op
  `logger`, and capture global `console.*` in the golden run.
- **Stored files are hostile at display time too** (P-M3).
- **Every new SQL object:** RLS enabled and forced, `security_invoker` views, definer functions with `search_path = ''`, EXECUTE revoked from
  `public` and `anon`, no materialized views over health tables, health-bearing parameters in POST bodies, error codes only.
- **Doctor Mode** is a closed route stack: nothing from outside (share, deep link, notification, update prompt) navigates out of it without the lock.

## Not verified today

Supabase log fields (query strings) and `pg_trgm` on the free plan (supabase.com not reachable); ML Kit telemetry and versions (developers.google.com
and dl.google.com not reachable); R2 and B2 support for `response-cache-control` on presigned GET; the `react-native-skia` rename; whether pnpm 12 blocks
dependency install scripts by default (check `pnpm-workspace.yaml` settings in the `chore/` PRs).

## Sources (read 20 Dec 2026)

- npm registry metadata: `https://registry.npmjs.org/pdfjs-dist`, `/pdf-lib`, `/@cantoo/pdf-lib`, `/tesseract.js`, `/tesseract.js-core`, `/uplot`,
  `/chart.js`, `/recharts`, `/victory-native`, `/react-native-skia`, `/@shopify/react-native-skia`, `/react-native-svg`.
- npm bulk advisories: `https://registry.npmjs.org/-/npm/v1/security/advisories/bulk`; GHSA-wgrm-67xf-hhpq and GHSA-36jr-mh4h-2g58 as returned.
- Tarballs inspected: `https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-6.5.438.tgz` (`build/pdf.mjs`, `build/pdf.worker.mjs`, `wasm/`),
  `https://registry.npmjs.org/tesseract.js/-/tesseract.js-7.0.0.tgz` (`src/constants/defaultOptions.js`, `src/worker/browser/defaultOptions.js`,
  `src/worker-script/browser/getCore.js`, `src/worker-script/index.js`, `package.json`), and the uplot, chart.js, victory-native and recharts tarballs.
- Maven Central metadata: `https://repo1.maven.org/maven2/com/github/barteksc/pdfium-android/maven-metadata.xml`,
  `https://repo1.maven.org/maven2/io/legere/pdfiumandroid/maven-metadata.xml`.
- React Native 0.88.2 `ReactAndroid/.../views/modal/ReactModalHostView.kt` (in the repository's `node_modules`), lines 236-243 and 338-343.
- OWASP MASVS (profiles in v2): https://mas.owasp.org/MASVS/ ; ASVS 5.0: https://asvs.owasp.org/ (as cited in THREAT_MODEL [S1]-[S3]).

## Follow-up reads (20 Dec 2026)

### S4-8 trash, restore and purge (`feat/s4-8-trash-be` @ `0b96361`): APPROVED as the answer to P-M2 for trash and restore
A single BEFORE UPDATE guard (`app.documents_trash_guard`) does what P-M2 asked of definer functions. It applies the rules for any policy that let
the row through, stamps `deleted_at = now()` and `deleted_by = auth.uid()`, refuses re-dating, and refuses a restore at 30 days or more, the same
`<=` bound as the purge list. Clients get `UPDATE (deleted_at)` only, effects and log entries come from a definer AFTER trigger in the same
statement, and `purge_document` re-checks the due date under `FOR UPDATE`. Conditions for S5-A10:
1. No other trigger on `documents` writes `deleted_at`, `deleted_by`, `status` or `replaced_by`, and S5-A10 grants none of them. Its pgTAP runs the
   STORY-060 trash and restore cells again with the edit policy in place.
2. Confirm and reject follow the same pattern: one BEFORE UPDATE guard on `lab_values` for the transitions (P-M2) and for `verified_by` and
   `verified_at`.
Low, not blocking: rate-limit trash and restore toggles in the guard, as `app.write_rate_limit` does, because each toggle writes an activity entry
that is kept 12 months. Question for the team lead: `sign-download` checks `status = 'ready'` and not `deleted_at`, so a trashed document can still
be downloaded. That is fine if the Trash screen (STORY-081) previews documents; otherwise refuse it.

### S5-0a logger and seams (`feat/s5-0a-seams` @ `2fa6a1a`): no High; fix the first item in this PR
- Medium: `event` and `errorCode` accept any `[a-z0-9_.]` string, so a call like ``log(`ldl_${value}`)`` passes the checks. Require literal arguments,
  either with a lint rule (`no-restricted-syntax` on a template literal or a concatenation as an argument of `log`) or with a closed `EventCode` type.
- Low: `packages/i18n/src/eslint/no-console-bypass.ts` blanks `eslint-disable*` directives but not rule-config comments such as
  `/* eslint no-console: "off", no-restricted-globals: "off" */`. With an alias (`const c = console`), that also gets past the text scan in the
  STORY-096 test. Blank config comments that name these rules too, and add that case to the test.
- Low: the deny-list does not name `expo-insights` (Expo's usage reporting to EAS). It also does not scan the `npm:` and `jsr:` specifiers that Edge
  Functions import inline (`functions/_shared/http.ts:2`). Add both.
- S6-A1 note: ML Kit can pull in `com.google.android.datatransport` (Google's telemetry transport). This is **UNVERIFIED**; the ADR-010 addendum
  checks the resolved dependency tree.
The field list (`appVersion`, `count`, `durationMs`, `errorCode`) is closed, the two copies match, values are checked by type, and getters and
Proxies cannot throw through the logger: all good.

### S5-0a fix check (`900ec7e`): the Medium is resolved
The lint rule `fhr/log-registry` (literal codes from `packages/core/src/log-codes.json`, with any change to the registry reviewed by security) is an
acceptable answer, and the tests cover templates, variables, concatenation, spreads and one bad conditional branch. The three Lows are fixed.
New Low: the rule checks only calls whose callee is the identifier `log`. It misses `import { log as l }`, `const l = log`, `core.log(...)`, `log` passed
as a callback, a product-side `createLogger` or `formatLogLine`, and a computed key that evaluates to `errorCode`. Forbid those outside the logger
modules and tests (`no-restricted-imports` for the renaming and for `createLogger`/`formatLogLine`, and the rule reporting `log` used as a value).
This can land in the same PR or the next one; it does not block the merge.

### S4-8 final review, PR #44 (`feat/s4-8-trash-be` @ `284b2b2`): APPROVED
Checked against the built code. No High or Medium.
- **Guard** (`app.documents_trash_guard`, now SECURITY DEFINER for the rate-limit counter): `auth.uid()` still comes from the JWT setting, so the
  "no signed-in caller" branch is reached only by the service role or the owner. Permission is checked before the limit, so a refused attempt uses
  nothing (pgTAP covers it). The limit is 30 an hour, shared by trash and restore, with P0001 `rate_limited` and no row data; it is per row, so a
  bulk PATCH past the limit fails as a whole. EXECUTE is revoked from clients, and the effects trigger is unchanged from the design.
- **Purge** (`purge-trash`, `_shared/purge.ts`): `x-job-secret` is checked first. For each document the object is deleted (a 60-second presigned
  DELETE in the provider on the row; 404 counts as gone) before `purge_document`, which re-checks that the row is due under `FOR UPDATE`. The
  log has registered codes and counts only (`purge.done`, `purge.failures`, `purge_step_failed`). The answer carries whole numbers only, and an
  unreadable overdue count makes the run red. Ids and keys travel in POST bodies, and the signed URL is not logged.
- **`sign-download`** answers 404 for a trashed document (`deleted_at !== null`), the same as for a missing one, with an int test.
- **`packages/core/src/trash.ts`** is a UI helper only. The database decides.
Low (fix when convenient, not blocking):
- L1: `purge_document` answering false after the object was deleted counts as neither processed nor a failure (`_shared/purge.ts`, the
  `if (await deps.purge(d.id)) processed++` line). It heals the next night, because the row is still due and a 404 counts as gone, but count it as a
  failure so that night's run is red.
- L2: `canRestore('member' | 'caregiver', uploadedByMe)` ignores the guard's other conditions (can write for the profile, live consent, under 30
  days). The Trash screen (S6-B5) would offer a Restore that the server refuses with `not_allowed`. Pass `daysLeftInTrash` and the profile write
  right in.
- Info: the purge's presigned DELETE needs a storage key with delete rights. If the same key also signs uploads and downloads, a bug in those paths
  could sign a DELETE too. For the hosted setup, prefer a separate delete-capable key for `purge-trash` if the providers' key scoping allows it
  (not verified here).
