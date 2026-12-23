# S5-A12 plan: join the parser to the upload (STORY-108)

Author: document-processing-engineer, 23 Dec 2026. Branch `feat/s5-a12-save-values` (on `feat/s5-a9-duplicates` with `feat/auto-accept-floors` merged in, then `fix/a120-switch-off` and main).
Today no client writes `lab_values`: `parseDocument` has no caller in an app. This PR calls it inside the upload job, for digital PDFs, on the device.

## 1. Order of the upload

`prepareUpload` (nothing is created): strip, optimise, page texts, **read values from the stored copy**, hashes, same-file check.
`commit` (the person confirmed): `createUpload`, `savePages`, **`saveValues`**, PUT, `complete`.

- Values go in while the document is `uploading`: the only window the insert policy gives.
- After the pages, because the server's auto-accept gate reads `document_pages.text_source` of the value's page.
- Before the PUT, so a refused or failed values write costs no file transfer.
- Person, date and type are the confirmed ones (`commit(values)`): `profile_id` and `taken_on` come from them. A later change of the date moves `taken_on` by the existing trigger.

## 2. One request, and retries

- **One POST with every row of the report.** PostgREST runs an array insert as one statement, so all rows are stored or none. The insert itself needs no new function (section 7a lists what migration `20261222107000` adds beside it).
- A failed save is retried with a new document. The abandoned one stays `uploading`: the chart read and the review queue leave such values out, and the nightly job removes it with its values. So a retry cannot show a value twice.
- Outcomes of the values write:

  | Answer | Save | The person |
  |---|---|---|
  | stored | completes | counts, from the rows the server returns (the gate may turn `auto_accepted` into `pending`) |
  | `rate_limited` | fails, nothing shows | `upload.saveLimit` |
  | offline, 5xx, 401, 408, 429 | fails, as a failed page write does | `upload.saveFailed` |
  | any other refusal (it would fail again), or more than 5,000 rows | completes without values | `upload.values.notSaved` |

### The last step without a clear answer (condition 1)

`complete` may work and its answer be lost. "Nothing was added" would then be untrue, and a second Save could make a second report.

- No answer at all: the failure is `save_unknown` and UP-7 says `upload.saveUnknown` (the request may have worked or still be running).
- An error answer: the job reads the document's status. `ready` is a success; a status that cannot be read is `save_unknown`; anything else is `save_failed`.
- The next Save first settles the earlier document. **Same answers:** `complete` again. **Changed answers (person, date, type, lab or doctor):** read only. If the first one is ready, no second report is made: the saved screen names the person it was saved for and says the later changes were not used. If it is not ready, it is left to expire and the new answers are saved. If the status cannot be read, the save stops as `save_unknown`.
- The options for "changed answers, first one ready": (a) tell the person and do nothing (**built**); (b) update the saved report to the new answers (v1 has no edit of a report, and a change of person is not an update); (c) ask the person which to keep. (b) and (c) are product choices.
- With changed answers the job first gives the earlier upload up (`abandon_upload`, section 7a), so a `complete` still running cannot finish after it; if it cannot be given up and is not ready, the save stops as `save_unknown`.
- Android and web keep this only while the check screen is open. Closing the app forgets it; the repeat warning (S5-A9) then covers the same file.

## 3. Parsing failures

Parsing never fails an upload. The report is always saved and UP-9 says which case happened (section 8). A page counts as unread when the parser cannot read it, or it has no text and holds an image. A row whose fields do not fit the columns is not cut: it is left out and said.

**After "not read" or "not saved" (condition 3).** In v1 nothing reads the file again, and every sentence sends the person to their own copy. Deleting and adding it again would give the same result for "unreadable"; for "not saved" it could work once the cause is gone, and whether a person may delete depends on a pending owner answer (STORY-108 A12-Q2). A later "read again" would need: the stored file downloaded to the device, a server path that inserts values into a `ready` document (the insert policy refuses it today), and the picked file's Producer and Creator, which are not kept after the strip, so such a reading could not be auto-accepted. Not built.

## 4. Page numbers, box, confidence, source

- Parsed from the **stored** bytes (after page removal), so `page_no` is the page of the stored copy and matches `document_pages` (STORY-015 AC5). The web e2e pins this on a fixture with removed pages.
- `bbox` is the row box of the parser, `[x, y, width, height]` in 0..1. `origin = parser`.
- **Source per page:** a born-digital page is written `text_layer`, otherwise `embedded_ocr`. A value and its page agree.
- **From the database (PR 120's branch, merged in):** `document_pages.text_source` accepts `embedded_ocr`, and the gate lowers a value on such a page or under the confidence floor to `pending`.

### When a page is judged a scan

`pdf/graphics.ts` (`pageImages`) is used by web and Android alike and reports, from the content streams of the stored copy, where each image is painted and whether any text is drawn invisibly. A page is `embedded-ocr` when any of these holds:

- the Producer or Creator of the picked file names a scanner or OCR tool;
- the images together (their true union, so strips and tiles add up and overlaps are not counted twice) cover 80% or more of the page;
- text is drawn in an invisible rendering mode (`Tr` 3 or 7);
- any value row, or its value, lies on an image (half of its box or more): the whole page is then held;
- it cannot be told: an operator that is not in the PDF list, `Do`, `cm` or `Tr` with the wrong operands, a string or an inline image with no certain end, an ExtGState soft mask, a Type3 font, a tiling pattern, another stream filter, a form nested too deeply, a turned, cropped or user-unit page that holds an image, or too much work (more than 200 images, 2,000,000 tokens or 100 MB of drawn forms on one page; more than 100,000 rows times images);
- the picked file has a picture in an annotation (the strip removes it), or its Info or XMP metadata cannot be read.

**Unknown is never auto-accepted and never removed.** A page that paints an image, or cannot be told, is not removed whatever the removal thresholds say (they are all null today, so nothing is removed by signals in a release).

**Not covered:** a scan whose picture is not an image object (drawn as vector outlines or shadings) with visible text over it and no tool named; transparent or white text with no picture. Only OCR of a rendering would settle these. Security's L4 (label `text_layer` when an app has no layout port) is left: a protected STORY-006 test pins it, both apps have the port and no value is saved without it.

**Evidence, synthetic fixtures only.** Over the 33 digital fixtures with a text layer (42 pages, 160 expected values), no page is unknown; the parser reads 161 rows, auto-accepts 127 and sends 34 to review, on the web text and on the Android (PDFium character) dumps alike, before and after these checks, and none of the 127 is wrong. No fixture paints an image, so this says nothing about logos or letterheads, and nothing about accuracy on real reports.

### Auto-accept is off (condition 2)

Both switches are off: `autoAcceptOn: false` in `thresholds.json` (every value goes to "to check") and `app.settings.auto_accept_enabled`, left false by `20261222080000`. The server's one downgrades whatever a client sends. Turning it on later is `autoAcceptOn: true` and a new migration with `update app.settings set auto_accept_enabled = true;`, under the conditions of `auto-accept-floors.md` section 6. The tests prove the fixed code with both on.

### What makes a value wait, switch on (final security review)

| Finding | Rule |
|---|---|
| H-A | Another specimen (the clinical word list, `specimen-words.json`) holds the rows. A sample label counts anywhere in a line of any length, above or below the table; what it names lasts until a sample line names blood. No heading ends it, however specific (strict by decision, 23 Dec 2026: the cost is a few taps, the other cost is a wrong value in a chart nobody checked). Possible later improvement, once real reports have been looked at: a LATER page that names no specimen could end a hold named only by a heading, for urine only (never another fluid), at Lipid, Liver, Thyroid or CBC headings (clinical view, authored judgement, unverified) |
| H-B | A row with a loose line within three text heights above or below that may be the other half of its name is held, also when other cells follow that line; if it shares a marker word the row gets no marker |
| M-A | Two names that are not equal (titles, case and order ignored), read after a patient label, "Name:", "Pt. Name:" or a title: every value waits |
| M-B | The same marker with different values: those wait. Rows after "previous", "control" or "last visit" results wait to the end of the file |
| M-C | Only a confirmed `lab_report` auto-accepts (app and server) |
| M-D | Outside the clinical "possible" range, or a marker or unit with no range: waits. The ranges are OHDSI DataQualityDashboard v1.4.1 limits, later withdrawn upstream as too narrow; they only hold a value, never change or refuse it. A doctor's review is open. NON_HDL_C, MCV, MCHC, EAG, vitamin D, ESR and urine markers have no range, so they always wait |

Limits: where only a heading named urine or a fluid, a specific panel heading on a later page ends it even if the specimen is the same (a second urine page headed "Kidney Function Test", say); HGB's range stops only above 100 g/dL, so a g/L number printed as g/dL between about 20 and 100 is not caught (13.2 printed as 132 is). The word lists were not checked against real Indian reports.

**Recorded, not fixed (L-d):** Android page removal reads an unexpected error of the PDF walker as "claims nothing". It has no effect while the removal thresholds are null; fix it before they are set.

## 5. What is not read in v1

Photos, scans and PDFs without a text layer; a confirmed type `bill` or `insurance_policy` (A12-Q1); a document marked handwritten. Types still read, for the team lead to confirm: `prescription`, `imaging_report`, `discharge_summary`, `consultation_note`, `vaccination`, `other`.

## 6. Offline, time, memory

- Reading is on the device and needs no network. Save already needs a connection.
- Layout and parsing hand control back between pages; on web the image walk runs in the editor worker. Measured in Node on a cloud machine, **not on a phone**: parser 189 ms for one page of 5,000 rows, 56 ms for all 33 fixtures.

## 7. Privacy

No value, name, date or hash in a log or an error. Android records two more save steps (`values_failed`, `values_network`), registered codes with no data; the web logs the existing codes. Rows go only in the POST body to our own backend.

## 7a. Database (migration `20261222107000`)

Insert only, signed-in callers only; `20261222080000` and the review guard are unchanged.

- `source_summary` from a client is dropped; `taken_on` is the document's date.
- Refused as `invalid_value`: NaN, Infinity, 1e15 or more, more than six decimals, control or direction characters, a date before 1900 or after tomorrow.
- `auto_accepted` on a document that is not a `lab_report` is stored `pending` (`not_lab_report`).
- `abandon_upload(document)`: the uploader or the owner gives up an open upload before saving again with other answers; it can no longer become ready and the nightly job removes it. This closes the residual of section 2.

## 8. Strings and test ids

English is section 3 of `docs/design/contracts/S5-A12.md` (design-manager).

| Key (`upload.`) | State | Test id |
|---|---|---|
| `savedTo` | UP-9 always (new on web) | `upload-saved-to` |
| `savedEarlier`: "This report was saved the first time you tried. What you changed after that was not saved." | changed answers after a lost answer | `upload-saved-earlier` |
| `values.read` | saved | `upload-values-read` |
| `values.allInTrends`, `values.someInTrends` | dated, all or some accepted | `upload-values-trends` |
| `values.waiting` + `values.waitingTrends` (dated only); `values.waitingTrendsMaybe` in its place when a waiting value cannot be drawn (core `canBeDrawn`, contract rule 8, @53ffaec4) | any wait | `upload-values-waiting` |
| `values.noDate` | saved without a date | `upload-values-no-date` |
| `values.none` | no lab rows | `upload-values-none` |
| `values.unreadable` | layout or every page failed | `upload-values-unreadable` |
| `values.notSaved` | server refused the rows | `upload-values-not-saved` |
| `savedNotRead` | not read | `upload-values-not-read` |
| `values.pagesUnread`, `values.rowsUnread`, `values.ownCopy` | partly read | `upload-values-pages-unread`, `upload-values-rows-unread`, `upload-values-own-copy` |
| `values.dateHelp` | UP-7, date empty and values read | `upload-values-date-help` |
| `saveFailed`, `saveLimit`, `saveUnknown` | UP-7 | `upload-save-failed` |

"Check them" (`upload-check-values`) is not rendered until S5-A11 is merged. The report screen lines (contract section 5) are S5-B9's.

## 9. Tests

- Unit: `STORY-108.job-values`, `STORY-108.value-lines`, `STORY-108.scanned-pages`, `STORY-108.picture-pages`, `STORY-108.hostile-pages`, `STORY-108.drawable` (core); `STORY-108.saved-screen-values` (web); `STORY-108.value-lines` (mobile). qa-lead's own tests are in docs/testing/s5/S5-A12.md.
- Integration: `backend/supabase/functions/tests/STORY-108.job-to-database.int.test.ts` (every digital fixture with results, exact rows).
- Web e2e: `e2e/web/STORY-108-values-to-database.spec.ts`.
- Database: `backend/supabase/tests/STORY-108_value_insert_checks.test.sql`.
- Amendments for the qa-lead, unapplied, in `docs/testing/s5-protected-amendments/`: `amend-a12-not-read-sentence.mjs`, `amend-a12-empty-read-sentence.mjs`, `amend-a12-auto-accept-off.mjs` and `amend-a12-switch-fails-closed.mjs`.
- The qa-lead writes the acceptance tests.
