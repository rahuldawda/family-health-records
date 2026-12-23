# S5-A12 plan: join the parser to the upload (STORY-108)

Author: document-processing-engineer, 23 Dec 2026. Branch `feat/s5-a12-save-values` (on `feat/s5-a9-duplicates` with `feat/auto-accept-floors` merged in).
Today no client writes `lab_values`: `parseDocument` has no caller in an app. This PR calls it inside the upload job, for digital PDFs, on the device.

## 1. Order of the upload

`prepareUpload` (nothing is created): strip, optimise, page texts, **read values from the stored copy**, hashes, same-file check.
`commit` (the person confirmed): `createUpload`, `savePages`, **`saveValues`**, PUT, `complete`.

- Values go in while the document is `uploading`: the only window the insert policy gives.
- After the pages, because the server's auto-accept gate reads `document_pages.text_source` of the value's page.
- Before the PUT, so a refused or failed values write costs no file transfer.
- Person, date and type are the confirmed ones (`commit(values)`): `profile_id` and `taken_on` come from them. A later change of the date moves `taken_on` by the existing trigger.

## 2. One request, and retries

- **One POST with every row of the report.** PostgREST runs an array insert as one statement, so all rows are stored or none. No new database function and no migration.
- A failed save is retried as before with a new document. The abandoned one stays `uploading`: the chart read and the review queue leave such values out, and the nightly job removes it with its values. So a retry
  cannot show a value twice, and nothing half saved is visible.
- One gap, closed here: if `complete` succeeded but its answer was lost, a retry would make a second ready document with the same values. `commit` now remembers the document it uploaded and, when the person presses
  Save again with the same answers, asks `complete` for that one first (it answers `ready` for a ready document).
- Outcomes of the values write:
  | Answer | Save | The person |
  |---|---|---|
  | stored | completes | counts, from the rows the server returns |
  | offline, 5xx, 401, 408, 429, `rate_limited` | fails, as a failed page write does; nothing shows | "We could not save this. Nothing was added. Try again." |
  | any other refusal (it would fail again) | completes without values | "The report is saved, but its values could not be saved." |
- Counts come from the server's answer (`return=representation`, `verification_status` only), because the gate may turn `auto_accepted` into `pending`.

## 3. Parsing failures

Parsing never fails an upload. The report is always saved, and UP-9 says which of these happened:

| State | When | UP-9 |
|---|---|---|
| `saved` | rows stored | "N values were read from this report." and, if any wait, "M to check. They are not on the charts yet." |
| `none` | text read, no lab rows | "No values were read from this report. You can open it any time." |
| `unreadable` | the page layout or every page failed | "The report is saved, but its values could not be read." |
| `not_saved` | the server refused the rows | "The report is saved, but its values could not be saved." |
| `not_read` | photo, scan (no text), bill, handwritten | "The app has not read the values in this file yet." |

With `saved` or `none`, pages that could not be read are counted and said: "N pages could not be read." A page counts when the parser cannot read it, or it has no text and holds an image (a scanned page inside a digital PDF).
A row whose fields do not fit the columns (value or flag text over the limit) is not cut: it is left out and the UP-9 line "Some rows could not be read." is shown.

## 4. Page numbers, box, confidence, source

- Parsed from the **stored** bytes (after page removal), so `page_no` is the page of the stored copy and matches `document_pages` (STORY-015 AC5). Nothing is renumbered.
- `bbox` is the row box of the parser, `[x, y, width, height]` in 0..1. `confidence`, `marker_code`, printed and normalised value and unit, printed range and flag as `extractValues` gives them. `origin = parser`.
- **Source per page, written truthfully:** `pageSource('digital', page, metadata)` (text-source.ts): `digital` is written `text_layer`, otherwise `embedded_ocr`. A value and its page always agree.
  It needs two things no adapter gave until now, both added in core so that web and Android use one definition:
  - `images`: where each image is painted on the page, from the content streams of the stored copy (`pdf/graphics.ts`, `pageImages`). Unknown (unreadable stream, tiling pattern) reports nothing, which reads as `embedded-ocr`.
  - `metadata`: Producer and Creator of the **picked** file (the strip does not keep them).
- **Needs from the database (backend, not in this PR):** `document_pages.text_source` must accept `embedded_ocr`, and the gate's `low_confidence` check. Until that is merged in, a PDF with an OCR layer cannot be saved.
- Evidence for Android auto-accept: the parser over the PDFium character dumps of the 33 digital fixtures with a text layer (160 expected values) auto-accepts 127 and none of them is wrong. A test pins "none wrong".

## 5. What is not read in v1

Photos, scans and PDFs without a text layer; a confirmed type `bill`; a document marked handwritten. They are saved as before.

## 6. Offline, time, memory

- Reading is on the device and needs no network. Save already needs a connection; a drop during it fails the save and nothing shows.
- Layout and parsing hand control back between pages; on web the image walk runs in the editor worker. Measured in Node on this cloud machine, not on a phone: parser 189 ms for one page of 5,000 rows, 56 ms for all 33 fixtures. Phone time is **not measured**.
- A report with more than 5,000 rows (the hourly insert limit) is saved without values (`not_saved`).

## 7. Privacy

No value, name, date or hash in a log or an error. The job logs one new registered code (`values_failed`) with no data. Rows go only in the POST body to our own backend; the URL holds the column name in `select`.

## 8. Strings and states needed from design (interim English is in the PR)

`upload.values.read` (count), `upload.values.toCheck` (count), `upload.values.none`, `upload.values.unreadable`, `upload.values.notSaved`, `upload.values.pagesUnread` (count), `upload.values.rowsUnread`; not read reuses `upload.savedNotRead`.
The addendum's A-5 line "They are not on the charts yet" for all values is no longer true since O1: auto-accepted values are on the charts. No "Check them" button until S5-A11 is merged.

## 9. Tests

Unit (core, both apps) named STORY-108; an integration test that runs the real job against the database and reads back the rows of a fixture's `expected.json`; a web e2e (Chromium). The qa-lead writes acceptance tests.
