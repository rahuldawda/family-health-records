# S5-A7 plan-stage security requirements: add a report on Android

Owner: security-engineer · 21 Dec 2026 · Plan row: `docs/stories/SLICE5_6_PLAN.md` S5-A7 (STORY-001 AC1, 3, 8; STORY-006 AC4; STORY-007 AC7).
Builds on:
- ADR-010 D3, D3.1 and D3.2 (the isolated PDFium service, the strip in Hermes on the app's own copy; S5-A5 merged);
- `docs/security/S5-A6-plan.md` (the same upload contract: fields, cap, write order, page text, hashes in bodies);
- the S5-A5 review `sec-74.md` (`readFile` limited to `files/inbox`, the `engine-*` sweep);
- the S5-A6 review (the JPEG cut at the first EOI, the PNG and WebP allow-lists);
- SR-16, SR-20, SR-50, THREAT_MODEL D5.

Every item is a MUST the qa-lead can test, and each blocks the merge. Android facts are from developer.android.com and were read on
21 Dec 2026. `expo-document-picker` facts are from its published package source, because `docs.expo.dev` is not reachable from this session.

## 0. Facts relied on
| Fact | Source | Status |
| --- | --- | --- |
| The Storage Access Framework picker "doesn't require any system permissions"; the user picks the file | https://developer.android.com/training/data-storage/shared/documents-files (read 21 Dec 2026) | verified |
| The URI grant from opening a document "lasts until the user's device restarts", unless the app calls `takePersistableUriPermission` | same page | verified |
| The photo picker gives access to selected items only, and supports "opt-in EXIF location metadata". On Android 11+ it ships through Google System Updates, it is backported through Google Play services to Android 4.4-10, and it falls back to `ACTION_OPEN_DOCUMENT` | https://developer.android.com/training/data-storage/shared/photopicker (read 21 Dec 2026) | verified. Whether location is removed **by default** is not stated in plain words, so we strip it ourselves (R5) |
| HEIF/HEIC decoding: Android 9.0+, "Device optional"; encoding through MediaCodec or HeifWriter, "not in Bitmap.compress" | https://developer.android.com/media/platform/supported-formats (read 21 Dec 2026) | verified |
| `expo-document-picker` 58.0.5 (latest, the SDK 58 line) opens `Intent.ACTION_OPEN_DOCUMENT`. With `copyToCacheDirectory: true` (the default) it copies the whole file to `cacheDir/DocumentPicker/<generated>.<extension of the display name>`, with **no size limit**, never deletes it, and returns the display `name` to JavaScript | package source: `https://registry.npmjs.org/expo-document-picker/-/expo-document-picker-58.0.5.tgz` (`DocumentPickerModule.kt` lines 26-99, `DocumentDetailsReader.kt`) | verified (code read) |
| The app's manifest already blocks `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `READ_MEDIA_IMAGES`/`VIDEO`/`AUDIO`, `READ_MEDIA_VISUAL_USER_SELECTED`, `MANAGE_EXTERNAL_STORAGE` and `CAMERA`. `ACCESS_MEDIA_LOCATION` is **not** in the list | `apps/mobile/app.config.ts` on `main` at `81b8d99` | verified |

## R1. The picker, with no storage or media permission (MUST; SR-20)
1. Documents: the system document picker (`ACTION_OPEN_DOCUMENT`, through `expo-document-picker` or our own module), with MIME types
   `application/pdf`, `image/jpeg`, `image/png` and `image/webp`. Photos: the system photo picker. Neither needs a permission (section 0).
2. **Never** request `READ_EXTERNAL_STORAGE`, `READ_MEDIA_*`, `MANAGE_EXTERNAL_STORAGE` or `ACCESS_MEDIA_LOCATION`. **Add
   `android.permission.ACCESS_MEDIA_LOCATION` to `BLOCKED_PERMISSIONS`.** Do not use the photo picker's opt-in for EXIF location.
3. **Do not call `takePersistableUriPermission`**: the grant is used once, for the copy (R2), and then dropped.
4. A new picker dependency (`expo-document-picker`, `expo-image-picker` or another) arrives through a `chore/` PR with the usual checks: exact
   pin, licence, advisories, install scripts, deny-list, and the merged-manifest permissions.
5. Tests:
   - the prebuilt merged `AndroidManifest.xml` holds **none** of the permissions in R1.2 (a config test over the release variant);
   - the call site passes only the four MIME types;
   - no call to `takePersistableUriPermission` exists in the app (a source check).

## R2. The picked file becomes one capped, app-private copy, read once (MUST; SR-20, THREAT_MODEL D5)
1. **Do not use the picker's own cache copy** (`copyToCacheDirectory: false`). Its copy has no size limit, so a huge file fills storage before
   any check runs, and it names the file from the display name's extension and is never deleted (section 0).
2. Copy the `content://` stream with a small native method of ours, for example `copyIntake(uri, maxBytes)` in `modules/fhr-pdf` or a
   sibling module:
   - **`content://` only**: refuse `file://`, refuse our own package's authorities (a confused deputy could otherwise make the app upload its own
     private files), and refuse anything else;
   - copy into `files/inbox/` (the only folder `readFile` accepts since S5-A5) under a **random UUID name with no extension**;
   - count bytes **while copying** and stop, delete the partial file and refuse with `too_large` at `maxBytes` (the S5-A6 cap). Never trust
     `OpenableColumns.SIZE`;
   - sniff the magic bytes (`%PDF-`, JPEG, PNG, WebP) on the copy, and refuse anything else (HEIC: R6) with a fixed code;
   - a provider that throws or answers `null` gives `unreadable`, and nothing is left behind.
3. **Read once:** the job reads the inbox copy, the strip runs on that copy (ADR-010 D3: never on bytes from the service), and the source URI is
   never read again.
4. Tests (unit and instrumented):
   - a URI that streams `cap + 1` bytes leaves no file in `files/inbox` and refuses `too_large`;
   - `file:///data/data/<our package>/...` and a `content://<our authority>/...` URI are refused;
   - the copy's name matches `^[0-9a-f-]{36}$`, whatever the display name was (including `../x` and names with slashes);
   - a file whose bytes are a PDF but whose picker MIME says `image/jpeg` is judged by its bytes.

## R3. Every copy is deleted: at job end, on cancel, on error, on sign-out, at start (MUST)
1. **Job end** (saved), **cancel** (at any step), **refusal** and **error**: the inbox copy and every `engine-*` temp file of that job are
   deleted before the next screen shows.
2. **Sign-out and every other way out of the account** (`session.end`, as S5-B3): delete all of `files/inbox/*`, and call `sweepTemps` for the
   `engine-*` files of S5-A5, before the sign-in screen draws.
3. **App start:** sweep `files/inbox/*` and `engine-*` that no running job owns (a crash or a kill leaves them). If any picker library cache is
   ever used, `cacheDir/DocumentPicker/` is swept too.
4. Tests:
   - instrumented or Maestro with `run-as ls`: after a saved, a cancelled and a refused upload, `files/inbox` is empty and no `engine-*` remains;
   - after sign-out, both are empty;
   - kill the app mid-job (`am force-stop`) and relaunch: both are empty before Home draws.

## R4. No file name, path or URI in any log or error (MUST; SR-50)
1. The display name, the `content://` URI (which often carries the file name and folder) and the inbox path are never logged, never put in an
   error message, never sent to the server and never stored. The display name may be **shown** on a FLAG_SECURE upload screen, if the design
   wants it.
2. Errors from the picker, the copy, the engines and the upload are mapped to the fixed reason codes of the S5-A6 flow (`RefusalText`).
3. Tests:
   - log capture (unit) over the job with a file named `CANARY-name.pdf` and a URI with `CANARY-folder`: neither canary appears in any captured
     line or request;
   - on the device, the S5-0b logcat proof after an upload flow, with the canary name added to its refused patterns.

## R5. Image metadata stripped, the same code as the web (MUST; P-M6)
1. JPEG, PNG and WebP go through `cleanImageBytes` in `packages/core/src/extraction/image-clean.ts`, the code approved on #93: JPEG ends at the
   first EOI, and PNG and WebP keep allow-lists. Nothing Android-specific is written for it. The cleaned bytes are hashed (`sha256`) and stored;
   `source_sha256` is the hash of the inbox copy.
2. No Android image API (Bitmap, `ExifInterface` writes) touches the bytes. Decoding for display or for OCR later must not feed back into what is
   stored.
   *Amendment, 22 Dec 2026 (WebP to PNG, accepted by security):* a WebP photo picked on the phone is converted to PNG by the Android decoder (`webpToPng`, for the photo PDF) before it is stored, so what is stored is a PNG that went through the PNG allow-list; no WebP metadata chunk can reach storage. The conversion is a lossless re-encode of pixels the person chose, and it is the only image re-encode on this path.
3. Tests:
   - the S5-A6 GPS fixtures (a JPEG with an APP1 GPS block and an appended second image; a PNG with `eXIf` and `caBX`; a WebP with `EXIF`)
     picked through the Android flow come back from storage with no `Exif`, `GPS` or `caBX` bytes;
   - the stored hash equals the cleaned bytes' hash.

## R6. HEIC on Android: refuse, as the web does (MUST; decided A by the team lead, 21 Dec 2026, until S6-A1)
HEIC is a common camera format, but decoding is "device optional" from Android 9, and Android cannot re-encode to HEIC through
`Bitmap.compress` (section 0). Most browsers can't show HEIC either, so a stored HEIC would not open for family members on the web.
Converting to JPEG on the phone is a lossy re-encode, which O2 = B rules out for scans and photos in the MVP.
1. Refuse HEIC/HEIF (judged by bytes: the `ftyp` box with `heic`, `heix`, `heim`, `heis`, `mif1` or `msf1`) with the fixed code `upload.heic` and the
   same message as the web.
2. Exclude it from the picker's MIME list (R1.1). That is a convenience only; R2.2's byte sniff is the rule.
3. Test: a HEIC fixture picked as `image/jpeg` is refused by bytes, and no inbox file remains.
4. If the team lead later wants HEIC, it is a separate decision: convert to JPEG on the device, accepting the loss (it goes against O2), and
   clean the result through R5. Security has no objection to that path, provided the converted file is cleaned and the original HEIC is never
   stored.

## R7. FLAG_SECURE and the lock (MUST; SR-16)
1. `addReport`, `whoIsThisFor`, `yourPages`, `gettingReady`, `checkBeforeSaving`, `importMany`, `saved` and `notOptimised` are secure (S5-0b's
   `isSecureScreen` makes them so by default). The test asserts it by name.
2. The system pickers are other apps' activities, so FLAG_SECURE cannot cover them. They show the user's own files: accepted, Low.
3. The app lock still applies across the picker. Returning from the picker after the background lock time shows the lock, and the job resumes
   only after unlock (the S5-B3 lock seam). Test: open the picker, wait past the E2E lock time, return; the lock shows, and no upload screen draws
   before unlock.

## R8. The same upload contract as the web (MUST; S5-A6 R2 to R6)
The Android job uses `create-upload` and `complete-upload` exactly as the web does:
- fields validated by the server;
- the write order;
- kept-page text only;
- `find_duplicates` over POST;
- the server cap.

The Android-specific part is only R1 to R7. The upload PUT goes from the app, with no third-party SDK, and nothing in the flow logs a field
value. Test: the S5-A6 int tests already cover the server; add one Android flow e2e that saves a PDF and checks that the stored row and pages
match the web flow's for the same fixture.

## Decision (team lead, 21 Dec 2026)
R6 HEIC: **A**. Refuse it with `upload.heic`, as the web does, until S6-A1. Reason: decoding is optional per device, and converting is a lossy
re-encode, which goes against O2 = B.
