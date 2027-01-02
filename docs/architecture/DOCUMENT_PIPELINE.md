# Document pipeline (slice 0 discovery draft)

Owner: document-processing-engineer. Status: DRAFT for team lead review and owner approval.
Written 19 Dec 2026. Covers REQ-001 to REQ-012 (processing parts) and REQ-032 (source deletion).
Items marked (OPEN) are not decided and must not be built as if they were.
External facts were checked on 19 Dec 2026 and are listed with URL and date in section 17. Anything I could not verify is marked UNVERIFIED.

## 0. Principles (fixed by the owner or CLAUDE.md)

- All reading happens on the device. No cloud AI, no server-side processing of health content. Only these leave the device: the optimised file (to storage through a signed URL), and the structured values (pending and confirmed) plus per-page text (`document_pages.text`) to Supabase. The per-page text and pending values are stored server-side so review works across devices and REQ-012 search works; this is decided (OD-005, 19 Dec 2026), and it widens what the provider holds. No other images, crops or OCR intermediates leave the device.
- Automatic PDF optimisation; only blank pages are removed automatically (graph and summary pages stay, OD-041); only the optimised copy is kept (REQ-004).
- A page that holds any candidate lab value is never removed.
- Confidence decides: auto-accept, review or reject. Thresholds live in one file and come from golden-test results, not guesses.
- Handwriting is stored and labelled, never read (REQ-011).
- Gemini Nano is optional, foreground only, always routed to review, never the only path (REQ-010).
- Bias everywhere: when unsure, keep the page, send the value to review, flag the duplicate. Never silently drop or silently accept.

## 1. End-to-end flow

```
file picked / shared / scanned
  -> [A] Intake        : copy to app-private temp, sha256 of source, sniff type, page count
  -> [A2] Active content: strip JavaScript and embedded files (THREAT_MODEL SR-40); runs first; on failure the file is refused and never stored
  -> [B] Inspect       : per page: text layer? embedded images? ink coverage?
  -> [C] Page classify : blank | graph | summary | cover | disclaimer | values | summary_with_values
  -> [D] Text source   : text layer (digital) or OCR (scanned/image), per page
  -> [E] Page removal  : only if the rule in section 4 allows; record removed count
  -> [F] Optimise      : digital: drop pages only; scanned: recompress images to the floor; keep text layers
  -> [G] Verify        : output opens, page count right, text still extracts, sizes recorded
  -> [H] Document type + metadata suggestions (REQ-005, REQ-007)
  -> [I] Parse         : rows -> marker/value/unit/range/flag + page + bbox (REQ-008, REQ-009)
  -> [J] Confidence    : per field, per value -> band
  -> [K] Duplicate check (REQ-006)
  -> [L] (optional) Nano suggestions for pages the parser could not read (REQ-010)
  -> review UI (user confirms type/date/person/lab/doctor, reviews values)
  -> upload optimised file; write confirmed values
```

Order note: classification (C) and text reading (D) run before removal (E) because page protection depends on value candidates. Parsing (I) runs on surviving pages only; removed pages are value-free by construction. Step (G) re-reads the output and checks that the candidate values found on the kept pages of the original are all still there.

Steps A to K form one resumable job per file (section 12). Nothing is uploaded until the user saves.

## 2. Package boundaries

`packages/core` is pure TypeScript: no Node, DOM or React Native imports, no I/O. It talks to the world through the ports below. Adapters live in `modules/` (Kotlin, Android) and `apps/web`. They contain no medical or parsing logic. All golden tests run in Node.

### 2.1 Ports (interface sketches; names are working names)

```ts
// Opaque handle: bytes stay platform-side (file path / blob). Core never holds whole files.
export type FileRef = { id: string; uri: string; byteLength: number };

export interface PdfInspector {
  inspect(file: FileRef): Promise<PdfInfo>;   // cheap, no rendering; throws PipelineError('encrypted'|'corrupt'|'unsupported')
  extractText(file: FileRef, page: number): Promise<PositionedText>; // empty items => no text layer
}
export type PdfInfo = {
  pageCount: number;
  pages: Array<{
    widthPt: number; heightPt: number; rotation: 0 | 90 | 180 | 270;
    textItemCount: number;               // 0 => likely scanned
    images: Array<{ widthPx: number; heightPx: number; filter: string; byteLength: number; coversFraction: number }>;
  }>;
};

export interface PageRasteriser {
  // Bounded memory: implementation caps the bitmap and releases it.
  renderPage(file: FileRef, page: number, opts: { maxLongEdgePx: number; gray: boolean }): Promise<Raster>;
}
export type Raster = { width: number; height: number; pixels: Uint8ClampedArray; channels: 1 | 4 };

export interface OcrEngine {
  readonly id: 'mlkit-latin' | 'mlkit-devanagari' | 'tesseract-eng' | 'tesseract-eng-hin';
  recognise(raster: Raster, opts: { languages: Array<'en' | 'hi'> }): Promise<OcrResult>;
}
export type OcrResult = {
  blocks: Array<{ lines: Array<{ text: string; bbox: Box; conf?: number;
                                 words: Array<{ text: string; bbox: Box; conf?: number }> }> }>;
};

export interface PdfEditor {
  removePages(file: FileRef, pagesToRemove: number[]): Promise<FileRef>;       // keeps text layers of kept pages
  recompressImages(file: FileRef, plan: RecompressPlan): Promise<FileRef>;     // scanned PDFs only
  buildPdfFromImages(images: FileRef[], plan: RecompressPlan): Promise<FileRef>; // camera / photo input
}
export interface ImageCodec {
  decodeToRaster(img: FileRef, maxLongEdgePx: number): Promise<Raster>;
  encodeJpeg(r: Raster, quality: number): Promise<Uint8Array>;
}
export interface Hasher { sha256(file: FileRef): Promise<string> }

export interface CapabilityProbe {
  nano(): Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>; // always 'unavailable' on web
  ocrEngines(): OcrEngine['id'][];
  memoryClass(): { totalMb: number; availableMb: number; lowRam: boolean };
}
export interface NanoSuggester {           // Android adapter only; absent on web
  suggest(req: NanoRequest, signal: AbortSignal): Promise<unknown>; // raw; core validates
}
export interface Clock { now(): number }   // injected for deterministic tests and timeouts
```

### 2.2 Core functions (pure)

```ts
classifyPages(evidence: PageEvidence[], cfg: Thresholds): PageClass[];
planRemoval(classes: PageClass[], cands: ValueCandidates[], cfg: Thresholds): RemovalPlan;
planRecompress(info: PdfInfo, floor: LegibilityFloor): RecompressPlan | null; // null => digital, do nothing
suggestDocType(text: PageText[], dict: Dictionary): Suggestion<DocType>;
suggestMetadata(text: PageText[], profiles: ProfileHint[]): MetadataSuggestions;
parsePage(text: PositionedText, dict: Dictionary, ctx: ParseContext): ParsedRow[];
scoreValue(row: ParsedRow, ev: Evidence, cfg: Thresholds): ScoredValue;       // includes band
duplicateSignals(doc: DocFingerprint, known: DocFingerprint[]): DuplicateVerdict;
buildNanoRequest(page: PositionedText, unresolved: UnresolvedRow[]): NanoRequest;
validateNanoResult(raw: unknown, page: PositionedText, dict: Dictionary): ScoredValue[]; // grounded, band 'review'
```

The orchestrator (a state machine in core, section 12) calls ports and these functions.

### 2.3 Adapter plan

| Port | Android | Web |
|---|---|---|
| OcrEngine | ML Kit Text Recognition v2 (Latin; Devanagari model optional), Kotlin module | Tesseract.js in a Web Worker, WASM and language data served from our own origin |
| PageRasteriser | `android.graphics.pdf.PdfRenderer` (API 21+) | PDF.js canvas render in a worker |
| PdfInspector.extractText | OPEN, see 2.4 | PDF.js `getTextContent` |
| PdfEditor | OPEN, see 2.4 | OPEN: pdf-lib (JS) vs PDFium-wasm |
| Camera scan | ML Kit Document Scanner (edge detection, multi-page, JPEG and/or PDF output) | file picker / `<input capture>`; no edge detection on web in MVP (OPEN) |
| NanoSuggester | ML Kit GenAI Prompt API | none |

### 2.4 OPEN: Android PDF text extraction and PDF rewriting

`PdfRenderer` renders bitmaps. In the reference I read (https://developer.android.com/reference/android/graphics/pdf/PdfRenderer, 19 Dec 2026) the method list has `openPage`, `getPageCount`, `write`, form type and linearisation (API 35), and no text-extraction method. The class text says it enables "selecting, searching" from Android V, so richer page APIs may exist on API 35+ (UNVERIFIED, and unavailable on older phones). So Android needs another engine for text layers and page deletion. Candidates:

1. A bundled PDFium build called from a Kotlin module. PDFium is BSD-3 plus Apache-2.0 (licence file, 19 Dec 2026). I did NOT verify a specific maintained Android wrapper, its licence, or 16 KB page-size support.
2. `pdfjs-dist` (Apache-2.0) in a hidden offline WebView: one codebase with web, but speed and memory on low-end phones are UNVERIFIED.
3. `pdf-lib` (MIT) for page removal in JS. Last release appears to be about Nov 2021 (UNVERIFIED), so maintenance risk.

Recommendation: spike S1 in slice 1 on three reference phones comparing 1 and 2 on the digital fixtures (time, peak memory, text-position correctness). Ports are fixed now; the engine is open. MuPDF is excluded (section 17).

## 3. PDF optimisation (REQ-004)

### 3.1 Digital vs scanned (per page, then per document)

A page is `text` if its text layer has at least `minTextItems` non-blank items in a plausible reading order. A page is `scan` if one image covers more than `fullPageImageFraction` of it and the text layer is empty or an invisible OCR layer. A document is `digital` if all kept pages are `text`, `scanned` if all are `scan`, else `mixed` (handled per page). Producer metadata is a hint only. PDFs from scanner apps often carry an invisible OCR layer: treat as `scan` for recompression, keep the layer, and mark `textLayerOrigin = 'embedded-ocr'` because that text is less reliable than born-digital text (feeds section 9).

### 3.2 Rules

1. A digital page is never rasterised. Its content, fonts and text are untouched. Digital optimisation = remove pages, plus a lossless rewrite (equal objects kept once, streams packed; no object streams, so that the SR-40 check can read the output). Pictures on digital pages, such as a letterhead, are re-encoded to the floor of ADR-015 (OD-058, STORY-126).
2. Scanned pages: re-encode the page image to the legibility floor (ADR-015); keep the original if that saves little. Keep any embedded OCR layer. We do not add a text layer in MVP; extracted text goes to the app's search index instead (section 7).
3. Photos and camera pages: downscale to the floor, encode JPEG, one PDF page per image.
4. Never upscale. Never convert colour to bi-level unless tests show no loss.
5. Strip EXIF location/device data from images and author/producer from PDF info.
6. Password-protected PDFs: not processed; user may store unprocessed with a label. (Asking for the password: `PdfRenderer` accepts one via `LoadParams` from API 35; low priority, OPEN.)

### 3.3 The legibility floor

For PDFs the floor in use is in ADR-015 (draft): 250 ppi and JPEG quality 80, measured by eye, with Tesseract and with bar code readers on synthetic pages. What the golden fixtures say is in the ADR: a later text recognition should read the picked file, not the smaller one.

The floor is the lowest image quality (resolution, JPEG quality, colour mode) at which extraction accuracy on the golden fixtures stays within tolerance of the unoptimised original, with margin. Measured, not guessed:

1. The fixture generator emits each scanned fixture at several degradation profiles (scan DPI, skew, noise, phone-photo lighting) with the same expected.json (request in 15.5).
2. Run the pipeline over a grid of resolution x JPEG quality x colour mode, per OCR engine. Candidate grid values are chosen in the spike; none are fixed here.
3. Per cell: field precision and recall (value, unit, ref range), OCR confidence distribution, file size.
4. Choose the smallest cell where, for every OCR engine, precision and recall are within the owner-approved tolerance AND the share moved from auto-accept to review is within a second tolerance AND no correct value becomes a wrong auto-accepted value (zero tolerance).
5. Add one grid step of margin; store as `legibilityFloor` in `thresholds.json`; re-run on OCR engine upgrades.
6. Runtime guard: an image already at or below the floor is left alone (no double lossy encoding).
7. Human check: a sheet of digit crops (1/7, 0/6, decimal points, `<` and minus signs) at the chosen floor, reviewed by a person. The fixtures must contain these glyph cases.

### 3.4 Verification before upload

1. Output opens with the platform reader and page 1 renders.
2. Page count = original minus removed.
3. Digital: extracted text of every kept page equals the original's. Scanned: OCR token overlap on a sample of kept pages is above `verifyMinOverlap`.
4. Candidate values before == after on every kept page.
5. Output not larger than input; otherwise keep the input bytes for kept pages.
6. Record `bytesBefore`, `bytesAfter`, `removedPageCount`, `removedPageKinds[]`, `verifyResult`. `removed_page_count` is stored on the document; the rest stay local unless the team lead extends the schema (OPEN).

Active-content stripping (A2) always runs before any other step and is not covered by the fallback below. If it fails, the file is refused and never stored.

If compression or page-removal verification fails: retry with page removal only; if that fails too, upload the original unmodified, labelled "not optimised". The UI label is "Not optimised". This is the one exception to "only the optimised copy is kept" (OD-013, decided 19 Dec 2026).

## 4. Automatic page removal (REQ-004)

### 4.1 Page kinds

`values`, `summary_with_values`, `summary`, `graph`, `blank`, `cover`, `disclaimer` (same vocabulary as the fixtures), plus `unknown`. Removable: `blank`, `graph`, `summary`, `cover`, `disclaimer`. Never removable: `values`, `summary_with_values`, `unknown`.

### 4.2 Hard rule

A page with any candidate lab value is kept. Candidate = any of:

- a dictionary marker name, synonym or misspelling on the same line or row as a number;
- a number followed by a unit from the unit table, even with no marker name;
- a reference-range pattern (`a - b`, `< a`, `> a`, `a to b`) beside a number;
- a number in a column whose header is a known result header;
- on scans, any such pattern at any OCR confidence (low confidence still counts);
- text extraction or OCR failed or returned too little to decide: keep (absence cannot be proved).

The candidate detector is deliberately more permissive than the parser. It exists to protect pages: its false-positive rate does not matter, its false-negative rate must be zero on the golden set.

### 4.3 Signals for removable pages (at least two independent signals AND zero candidates)

Not used in the product (OD-041): only a page proven blank is removed (`packages/core/src/pdf/blank.ts`, `removal.blankOnly`). The table below is what was tried; every rule for the other kinds also removed pages with patient information.

| Kind | Signals |
|---|---|
| blank | ink coverage below `blankInkMax` after border and noise crop; no text items; no OCR words above the confidence floor; no image content beyond noise. Scanner shadows and punch holes do not count as content. |
| graph | large image or vector-drawing area above `graphAreaMin`; few text tokens, only axis-like numbers (years, dates, scale ticks); no marker+number+unit row; title words ("trend", "graph", "chart", "histogram") support but are not required. Imaging pictures (X-ray) are a different document type and the whole document is kept. |
| summary | headings such as "summary", "interpretation", "comments", "advice", "key findings", "end of report"; prose sentences, no result rows; zero candidates. |
| cover | first page, mostly letterhead and demographics, no candidate rows. |
| disclaimer | boilerplate (terms, accreditation statements, branch addresses), no candidates; phrase list lives in the dictionary package. |

### 4.4 Protecting summary-looking pages that hold values

Typical traps: an "abnormal values summary" table, a cover page with a small result box, a report summary listing HbA1c, a graph page with the number printed beside it, a trend page with a table of earlier values. Protection is by construction: classification never overrides 4.2. A summary-looking page with even one candidate is `summary_with_values` and kept. A page labelled summary whose neighbours are `values` pages and whose text is mostly numbers is also kept. The golden fixtures contain these pages (`kind = summary_with_values`, `must_keep = true`); removing any `must_keep` page fails CI with zero tolerance.

Previous-visit comparison tables are kept (they hold values); which column belongs to which date is handled in 6.6.

### 4.5 Conservative limits

- Ties keep the page.
- If more than `maxRemovedFraction` of a document would be removed, remove nothing and show a note (value OPEN, from golden tests).
- A document is never reduced to zero pages. Page order never changes.

### 4.6 What the user sees

The result card: "Optimised 4.2 MB to 1.1 MB. Removed 2 pages (1 blank, 1 chart). 3 pages kept." with "Show removed pages" (thumbnails from the on-device temp copy) and "Keep this page", which re-runs optimisation with that page included. Both work until the user saves or the upload completes. After upload the original is gone from the app and removed pages cannot be recovered. In bulk import the summary lists removed counts per file and any file where the engine kept everything because it was unsure. The removal preview is optional and the counts are always shown (OD-013, decided 19 Dec 2026).

Share path (REQ-002): the source file stays wherever the user had it (WhatsApp, Gmail, Files). The app deletes only its own temp copy.

## 5. Document type and metadata suggestions (REQ-005, REQ-007)

### 5.1 Type

Rule-based scoring over the kept pages' text, no ML:

- Lab report: dictionary marker hits with numbers, "reference range", "result", "specimen", "sample collected", accreditation words.
- Prescription: "Rx", "tab/cap/syp", dosage patterns (`1-0-1`, OD/BD/TDS), registration number; handwritten pages lean prescription or other. From printed prescriptions the pipeline suggests medicines (name, dose, frequency) for the user to confirm, with manual entry always available (OD-016, decided 19 Dec 2026). Handwriting is never read.
- Scan or imaging report: "impression", "findings", USG/CT/MRI/X-ray, radiologist.
- Discharge summary: "discharge", "date of admission", "hospital course".
- Consultation note: "chief complaint", "history", "assessment/plan".
- Vaccination: vaccine names, dose, batch, certificate wording.
- Bill: invoice or bill number, total, GST. Insurance policy: policy number, sum insured, premium.

Output `Suggestion<DocType> { value, scoreTop, scoreSecond, evidence }` where evidence is keyword names only, never content. If `scoreTop - scoreSecond` is under `typeMargin`, show the top two. The user can always change it. Keyword lists are data files owned by the clinical-data-specialist; Hindi keywords come with i18n in v1.1.

### 5.2 Metadata

- Date: forms `dd/mm/yyyy`, `dd-mm-yy`, `dd Mon yyyy`, `dd.mm.yyyy`, month names; day-first by default, ambiguity flagged when both parts are 12 or less. Label priority: collected/sampling over reported over registered over printed. Document date = collection date; reported date kept separately if different.
- Person: fuzzy match of the name field against the family's profiles (honorifics, initials, order). Preselect only if the best score clears `personAutoSuggest` and the runner-up is far below. Name/age/sex mismatch against the chosen profile gives a warning, not a block.
- Lab or hospital: top of page 1 and footer, normalised through a lab-name list (data file) so spelling variants group together for duplicate checks.
- Doctor: "Referred by", "Ref. by", "Dr.", "Consultant". The signing pathologist is not the referring doctor; only the referring/consulting doctor is suggested.

Metadata is never auto-accepted in MVP: always shown for confirmation, preselected when confident.

## 6. Reading text and parsing

### 6.1 Text layer vs OCR (per page)

1. Born-digital text layer usable (3.1): use it, `source = 'digital'`.
2. Embedded OCR layer: use it after a sanity check (garbage ratio, vocabulary hit rate). If poor, run our OCR and keep whichever yields more dictionary-matching rows. `source = 'embedded-ocr'`.
3. Otherwise render and OCR: `source = 'ocr'`.
4. Never OCR a clean digital page. Never OCR a page already judged blank by cheap signals.
5. English first. The Devanagari model runs only if a quick script probe finds Devanagari or the user toggles it (Hindi is v1.1). Lab values on Indian reports are almost always Latin digits.
6. Orientation: use the engine's orientation output if present; otherwise test 0/90/180/270 on a low-resolution sample and pick the best dictionary-hit rate.
7. REQ-012: OCR runs on every kept scanned page, not only value pages, so search covers prose pages too (cost counted in section 12).

### 6.2 Row detection

On `PositionedText` (items with text and box): cluster items into lines by baseline overlap; find columns from header tokens ("Test", "Result", "Unit", "Reference", "Flag", "Method", aliases from the dictionary) and consistent x-positions; a row is a line with a marker-like left cell and a numeric or qualitative value cell. Layouts to handle are exactly the fixtures' `layout_tags`: ruled and borderless tables, value+unit in one cell, wrapped marker names, panel headers, range printed under the value, two-column pages, side-by-side previous results, footnotes. A coverage matrix per tag is reported on every PR (15.3).

### 6.3 Per-row extraction

`ParsedRow`: `raw_name`, `marker_code?`, `value_text`, `value?`, `unit_text`, `unit?`, `ref_range_text`, `ref_low?`, `ref_high?`, `flag_printed?`, `flag_computed?`, `page`, `bbox` (row and cells), `panel?`, `source`.

- Value: decimals, Indian lakh grouping (`1,23,456`), qualitative results (Positive, Nil, Trace, Reactive) kept as text with `value = null`; comparators (`<0.5`) kept in `value_text` and flagged censored.
- Unit: matched to the dictionary unit table including OCR variants (`mg/dl`, `ug/dL` for `µg/dL`, `10^3/uL`, `cumm`, `lakhs/cumm`).
- Range: verbatim text always kept and shown (the lab's own range); parsed low/high where possible. Sex- or age-specific ranges: parsed first match flagged ambiguous, goes to review.
- Flag: printed flag read as is; computed flag from value vs printed range. Disagreement lowers confidence.

### 6.4 Bounding boxes

Every value has page index and page-normalised box (0..1, origin top-left) for the row and the value cell. The review UI crops the source row from the rendered page (REQ-008). Adapters normalise rotation and cropbox offsets so core sees one convention.

### 6.5 Dictionary, units, conversion, context rules (REQ-009)

Content comes from `packages/core/src/markers/dictionary-v0.json` (clinical-data-specialist), compiled into `packages/core/src/markers/`. The pipeline uses it as follows:

1. Normalise (case, punctuation, Unicode, common OCR confusions).
2. Exact synonym, then misspelling list, then bounded fuzzy match. Short names ("TG", "T3", "T4", "Hb") are exact-only.
3. Context rules before accepting: panel header, specimen (serum vs urine), neighbouring rows, unit compatibility, "free" vs "total". HDL, LDL, VLDL, total and non-HDL cholesterol never merge; vitamin D2/D3/25-OH stay apart; free T3/T4 vs total T3/T4 stay apart. These are the fixtures' `must_not_merge` pairs, asserted in CI.
4. Unresolved ambiguity goes to review with both candidates. Never guess.
5. Conversion only with a dictionary factor declared for that marker (with citation). Original value and unit are always stored; the normalised value is derived. Missing or unconvertible unit: charted only if the dictionary default unit applies and confidence is high, else review.
6. Plausibility: the value must lie in the marker's physiologically possible span for the unit (not the lab's range). Impossible values (for example a lost decimal point) never auto-accept.

### 6.6 Other rules

- Extra columns of previous results: assigned to dates if headers show dates; otherwise review with a "previous result?" hint. Only the current-visit column becomes values for the document date.
- A marker repeated across pages (addendum, correction): both kept, flagged in review.
- Look-alikes (age, phone, pin code, report number, dates, doses) are rejected by the gate: a value row needs a dictionary marker or unit-plus-range evidence.

## 7. Search text (REQ-012)

The pipeline outputs per page `searchText` (the text used for reading, normalised). It is stored in `document_pages.text` in Supabase under the same RLS as documents, and in the local encrypted cache. This is decided (OD-005, 19 Dec 2026): the web app and other devices need it for review and family-wide search, and the provider then holds health text. compliance-reviewer lists it in the data inventory. Typo tolerance (trigram or similar) is a backend/UI concern outside this pipeline.

## 8. Duplicate detection (REQ-006)

Checked after extraction, before saving, against the same profile's documents (server query under RLS, or the local cache offline):

1. Same file: sha256 of the ORIGINAL input compared with a stored source hash. Because only the optimised file is stored and optimisation is not guaranteed byte-deterministic, the existing `documents.sha256` is not enough: ADR-003 adds `documents.source_sha256` (hash of the original) next to it. Also compare the optimised output's hash.
2. Same content: same document date + same normalised lab + Jaccard similarity of `(marker_code, normalised value)` pairs above `dupJaccard`, with at least `dupMinValues` values. Missing date or lab falls back to values-only with a stricter bar.
3. Partial overlap (same date and lab, subset of values, for example a re-issued report with an addendum): "similar", never "duplicate".
4. Different date with identical values: soft hint only.

Outcome: warning showing the existing document with "Save anyway", "Replace the old one" (uses REQ-032: confirmed values keep the "source deleted" label) or "Cancel". In bulk import duplicates are listed in the summary and skipped by default (the user can include them). Requests carry hashes and codes only, never text.

## 9. Confidence model (REQ-008)

### 9.1 Inputs (per value, each in [0,1] unless noted)

| Input | Meaning |
|---|---|
| `src` | source prior: `digital`, `embedded-ocr`, `ocr`, `nano` (digital highest) |
| `ocr` | OCR confidence of the tokens forming name, value, unit, range (minimum and mean); 1.0 for born-digital text |
| `dict` | marker match quality: exact, misspelling, fuzzy, context-resolved vs ambiguous |
| `unit` | unit present, allowed for the marker, converted or not |
| `range` | printed range present and parseable; value-vs-range and printed-vs-computed flag agreement |
| `plaus` | physiological plausibility |
| `layout` | row structure quality: alignment, single-line vs reconstructed, number of competing parses |
| `page` | page quality: skew, blur proxy, contrast, page mean OCR confidence |
| `hand` | handwriting probability of the page (section 10) |

### 9.2 Combination

1. Per-field scores (`name`, `value`, `unit`, `range`, `flag`) come from small readable functions in core. No learned black box in MVP.
2. Hard gates override everything: `hand` above `handwritingCap` gives `reject` with manual entry (value NOT read); plausibility failure gives `review` at best; unresolved marker or missing required unit gives `review`; `src = nano` gives `review` always.
3. Value score = minimum of the field scores, scaled by source and page factors. The minimum, not a mean, because one wrong digit makes the value wrong and a mean hides it.
4. Calibration: a monotone map (isotonic or binned) from raw score to estimated probability of correctness, fitted per source type on golden data. Thresholds apply to the calibrated score.

### 9.3 Bands

- `auto-accept`: calibrated score at least `autoAccept[source]`. Goes to charts directly (REQ-008), still marked "automatic" so the user can audit it. Decided (OD-006, 19 Dec 2026): only confident values from digital PDFs auto-accept, and the UI draws them as unverified until confirmed. OCR values do not auto-accept. Stored as `verification_status = auto_accepted` (ADR-003); other values are `pending`, `confirmed`, `rejected`, and the origin is `parser`, `gemini_nano` or `manual`.
- `review`: between `review[source]` and auto-accept; waits beside the source-row crop.
- `reject`: below the review floor or gated. Not shown as a value; shown as an "unreadable row" with the crop and manual entry. Counted and visible, never silently dropped.

Document level: counts per band and the worst band for the "all done" state. Metadata fields are scored separately and never auto-accepted.

### 9.4 How thresholds are set (procedure, no invented numbers)

All thresholds live in `packages/core/src/extraction/thresholds.json`, keyed by OCR engine and source type, with `version`, the golden-run id and a hash of the fixture set. Until calibrated the values are `null`, and null means fail-safe: everything to review, nothing auto-accepted, no page removed by a signal whose threshold is null.

A script (`packages/core/scripts/calibrate`) produces the file; a PR reviews the diff; nobody edits it by hand.

1. Run all fixtures (all degradation profiles) through the stages with thresholds disabled; record per expected value: matched or not, per-field correctness, raw score and inputs.
2. Compute precision and recall per field (marker_code, value, unit, ref range, flag, page, bbox overlap) per source type.
3. Fit calibration on one half and evaluate on a held-out half. Split by fixture (never by page), fixed seed.
4. Auto-accept threshold: the lowest score at which the lower bound of the 95 percent Wilson interval for value-level precision on held-out digital values is at or above the approved floor (9.5). With few fixtures the interval is wide and the threshold comes out high; that is correct. Ties and borderline cases go to review. If no threshold reaches the floor, auto-accept stays off for that source.
5. Review/reject boundary: the threshold that keeps recall (true values reaching auto-accept or review) at or above the approved recall floor. Reviewer workload (values per document to review) is reported, not optimised at the cost of recall.
6. Page removal thresholds (`blankInkMax`, `graphAreaMin`, text-count cuts, signal count, `maxRemovedFraction`): the most permissive setting that removes zero `must_keep` pages across all fixtures and degradation profiles, then back off one step. Removal recall is a secondary metric.
7. Legibility floor: 3.3.
8. Recalibrate on new fixtures, a new OCR engine version, or a dictionary change that affects matching. CI fails if `thresholds.json` is older than the code or data it depends on (hash check).
9. The owner may sanity-check calibration on real reports kept locally (gitignored, never committed); only aggregate counts are reported back.

### 9.5 Target floors (OD-006: proposed after the first golden run, only ever raised)

| Quantity | Starting point | Reason |
|---|---|---|
| Auto-accept value precision, digital PDFs (lower 95% bound) | Set from the first golden run with a very high starting point (for example 99.5 percent, an illustration, not a measurement); later changes may only raise it | A wrong auto-accepted value silently pollutes a trend; a review costs seconds |
| Auto-accept on scans and OCR | Off in MVP (OD-006) | No evidence yet |
| Recall into auto-accept plus review | Proposed after the first golden run (illustration: 98 percent on digital); only ever raised | Lost rows still appear as unreadable hints |
| Removal of `must_keep` pages | 0 (follows from REQ-004, not a proposal) | Acceptance criterion |
| Values auto-read from handwriting | 0 | REQ-011 |

The percentages are discussion starters, not measurements.

## 10. Handwriting detection and labelling (REQ-011)

Goal: never read handwriting, always say so. Signals (one strong or several weak):

- On a scanned or photographed page: low mean OCR confidence AND low dictionary-word hit rate AND high variance in glyph height, baseline and stroke width (heuristics over OCR output and grayscale analysis; no ML in MVP, OPEN whether a small on-device classifier is needed if heuristics fail the golden test).
- Type suggestion `prescription`, no text layer, low OCR confidence.
- Prescription-pad layout with few recognisable printed tokens.
- The detector only suggests the "handwritten" label. The user can change it at any time, in both directions; handwritten documents are never read.

Behaviour: `handwritten = true` on the page and document. The page is stored and labelled; only its printed parts, if any, are searchable. The pipeline emits no medicine names, doses or values from handwritten pages, and the confidence model caps them at `reject` with manual entry. Printed header text (lab, doctor, date) may still be suggested with a low band. Metrics: recall of the handwritten label (priority: a miss risks "reading" handwriting) and false-positive rate (costs the user one tap).

## 11. Gemini Nano fallback (REQ-010)

### 11.1 Status and fit (verified 19 Dec 2026)

- The ML Kit GenAI Prompt API (artifact `com.google.mlkit:genai-prompt`, `1.0.0` shown on the get-started page) has "core direct model access" at General Availability. Prefix and session caching, structured output and function calling are Experimental and need `@OptIn(ExperimentalGenAiApi::class)`. Requires Android API 26+ and Kotlin 2.0+. Sources: https://developers.google.com/ml-kit/genai/prompt/android and https://developers.google.com/ml-kit/genai/prompt/android/get-started.
- Availability: `checkStatus()` returns AVAILABLE, DOWNLOADABLE, DOWNLOADING or UNAVAILABLE; check it before showing related UI; `download()` fetches the model when DOWNLOADABLE. Not supported on devices with an unlocked bootloader. Same page.
- Context window: input plus output must fit; `getTokenLimit()` is typically 4,000 tokens; use `countTokens()`. Same page.
- Structured output needs KSP configuration and extra dependencies, described on a separate guide I did not read. UNVERIFIED: the exact mechanism.
- Foreground only and quotas: reported by a web search over Google's ML Kit GenAI docs (page not fetched directly): inference is allowed only when the app is the top foreground application, otherwise `ErrorCode.BACKGROUND_USE_BLOCKED`, including from a foreground service; AICore enforces a per-app inference quota, and `PER_APP_BATTERY_USE_QUOTA_EXCEEDED` can occur for a longer-duration quota. Re-verify at slice 1 from the official quota section.
- Devices: the overview (https://developers.google.com/ml-kit/genai) says custom generation support is listed by Gemini Nano version (2, 3, 4) and that availability varies by RAM, OS version, AICore update and language. I could NOT retrieve the device table. UNVERIFIED whether the family's phones are supported.
- Privacy: AICore has no direct internet access and does not store inputs or outputs (https://developer.android.com/ai/gemini-nano).
- Conclusion: REQ-010 is feasible as written ("on phones that support it", parser works alone elsewhere, suggestions go to review). The brief's "alpha" description is out of date for the core API; structured output is still Experimental, so Nano stays behind `NanoSuggester` and must survive API changes. No escalation.

### 11.2 Design

- Capability: `CapabilityProbe.nano()` at app start and when review opens. Only `available` shows "Ask the phone's AI". `downloadable` offers an optional, user-initiated model download (the one network use here; the model comes from Google via AICore). compliance-reviewer to list this in the data inventory and consent text.
- When it runs: foreground only, after the parser has finished, only on pages the parser flagged unresolved (rows detected but fields not extractable, low parse coverage, unknown layout). Never in the background and never in bulk import: in bulk, such pages are marked `needsNano` and the user can run them one document at a time from review.
- Input: text only, one page region at a time, chunked to fit under the token limit after `countTokens()`, plus the short allowed marker and unit list. No image input in MVP (OPEN).
- Output: core validates against a strict schema whether or not the platform structured-output API is used: rows with `raw_name`, `value_text`, `unit_text`, `ref_range_text`, `flag`, `source_line_index`. Non-conforming output is discarded (one retry at most).
- Grounding check, the main safety control: each suggested name, value and unit must appear (after normalisation) in the supplied source line at the cited index; otherwise it is discarded. Nano restructures text it was given and cannot introduce values.
- Every Nano result has `src = 'nano'`, band `review`, label "suggested by phone AI", and the source crop beside it.
- Timeouts: per page `nanoTimeoutMs` (OPEN, measure on target phones), abort via `AbortSignal`, one retry, then leave rows as unreadable with manual entry. Background-blocked or quota errors stop Nano for the session with a plain message.
- Never the only path: the normal pipeline result exists first; Nano only adds suggestions for rows that would otherwise be rejected or unparsed. Turning Nano off changes nothing else.
- Unsupported phones and web: no Nano button; review bands and manual entry handle messy layouts. No cloud fallback (owner decision). iOS later: same as web.
- Prompts and outputs are never logged.
- Evaluation: Nano cannot run in Node CI. Grounding validator and schema tests run in Node on recorded synthetic outputs including adversarial ones (invented value, wrong line, malformed JSON). Model quality runs on a supported physical phone, reported separately: grounded-suggestion precision, discard rate, recall gain on messy fixtures. If the gain is small the owner may drop REQ-010 later; that is a product decision.

## 12. Orchestration, performance and memory (REQ-001, REQ-003)

### 12.1 Job state machine (core, persisted locally)

`queued -> inspecting -> classifying -> optimising -> verifying -> extracting -> ready_for_review -> uploading -> done`, plus `failed(reason)` and `paused`. Each transition writes a small record (file id, state, page cursor, reason code, timings; no content). Steps are idempotent per page, so a restart resumes at the stored cursor. Temp files live in app-private storage and are deleted on completion or abandonment. This gives REQ-003 resume-after-close by design.

### 12.2 Budgets

| Requirement | Budget | Notes |
|---|---|---|
| REQ-001 5-page paper report becomes one document in under 1 minute | I read it as: from the picked or scanned pages to the review screen ready, on the reference phone (Q6, OPEN) | Stage budgets are set after the spike (inspect, render, OCR per page, parse and score, recompress, verify). CI reports relative stage timings; android-qa measures absolute times on reference phones |
| REQ-003 200 PDFs in one pass, progress, resume | Throughput is queue-bound; steady memory and a responsive UI matter more than per-file latency | Concurrency 1 when `lowRam`, else 2; per-file and overall progress; failures do not stop the batch; final summary of done, flagged, failed, skipped duplicates; no Nano in batches |

I give no device-time numbers before measuring. Cheap signals run first, OCR runs only on kept scanned pages, and digital pages are never rendered except where a vector or coverage check needs it.

### 12.3 Memory on low-end phones

- One page rendered at a time and released (`PdfRenderer` allows only one open page anyway); bitmaps capped by `maxLongEdgePx` (value from the spike); gray rendering for OCR; no list of full-document bitmaps.
- Core holds `FileRef`s; adapters stream bytes; hashing is chunked.
- Very long PDFs: above `maxPagesPerDoc` (OPEN) OCR runs in chunks; inspect first, process kept pages only.
- `CapabilityProbe.memoryClass()` before each job; on `lowRam` shrink render size and concurrency.
- ML Kit Document Scanner needs at least 1.7 GB RAM and otherwise throws `MlKitException` with `UNSUPPORTED` (https://developers.google.com/ml-kit/vision/doc-scanner/android, 19 Dec 2026). On such phones fall back to the camera or photo picker plus our own pipeline, without edge detection.
- Web: PDF.js and Tesseract.js in Web Workers, pool of at most 2, file size and page limits with a clear message (limits OPEN).
- Android background execution for batches (foreground service vs scheduled work) is the android-developer's call (OPEN, not verified here). OCR does not need the foreground; Nano does.

## 13. Failure modes

| Failure | Behaviour |
|---|---|
| Active-content stripping fails (SR-40) | File refused and never stored, not even as "Not optimised"; listed as failed with a plain reason |
| Corrupt or truncated PDF | Rejected at intake, listed as failed with a plain reason; nothing stored |
| Encrypted PDF | Not processed; user chooses skip or store unprocessed with a label |
| No text and no images | Treated as empty; user warned, never silently dropped |
| ML Kit OCR model not yet downloaded (Play services variant) | Docs say requests before download finish return no results (https://developers.google.com/ml-kit/vision/text-recognition/v2/android). Treat as "OCR not ready", never as "blank page"; page kept; retry later. Declaring the dependency in the manifest pre-downloads it; bundled avoids it |
| OCR returns nothing on a page with an image | Page kept and flagged `unreadable`; manual entry available |
| Removal signals conflict | Keep |
| Compression or page-removal output fails verification | Removal-only retry, then original unmodified labelled "Not optimised" (3.4, OD-013); only after A2 succeeded |
| Out of memory | Pause with reduced settings and retry once; then fail with reason; no crash loop |
| App killed mid-job | Resume from the cursor |
| Disk full | Pause and tell the user |
| Upload fails after optimisation | Optimised file stays in temp; retry with backoff; new signed URL |
| Wrong rotation or mirrored photo | Orientation probe; if unresolved, review with a warning |
| Hindi or mixed-language page | Devanagari path; lower confidence; values still need dictionary or unit-plus-range evidence |
| Multi-patient PDF | Name-mismatch warning; splitting by page range is not an MVP requirement (OPEN) |
| Nano unavailable, over quota or backgrounded | Fall back to the parser-only result |
| `thresholds.json` or dictionary missing or null | Everything to review; no auto-accept; no signal-based removal |
| Exception on a page | Page kept; other pages continue; reason code stored; error text carries no content |

## 14. Privacy

- Leaves the device: the optimised file (R2/B2, signed URL); pending and confirmed values, metadata and per-page text (`document_pages.text`) to Supabase (OD-005, decided 19 Dec 2026, see section 0); hashes for duplicate checks. No other images, crops, OCR intermediates or prompts go anywhere else.
- ML Kit Text Recognition and Document Scanner run on device; models arrive via Google Play services (or are bundled, for text recognition). That is a model download, not content upload. UNVERIFIED: whether Play services collects usage telemetry for these APIs: compliance-reviewer to check before store submission. Bundled text recognition costs about 4 MB per script per architecture and is available immediately; the Play services variant about 260 KB and may need a download first (same docs page). Recommendation: bundled for Latin, so OCR works offline from first launch (Q8).
- Logs, crash reports, errors, analytics: only job id, state, page index, reason code, durations, counts and sizes. Never file names, text, values, marker or patient names, prompts. A lint rule plus a golden-run test that greps logger output for any expected string from the synthetic fixtures guard this.
- Temp files in app-private storage, deleted at job end and on sign-out. Web: Blob URLs revoked; no persistent copies.
- Tesseract.js worker, WASM core and language data are served from our own origin (the old public language-data host is described as deprecated), so no third-party CDN sees user IPs and the app works offline once cached.
- Fixtures are synthetic only. Real reports stay in the local gitignored folder named in CLAUDE.md.

## 15. Golden test design

### 15.1 Inputs

`fixtures/reports/<fixture_id>/expected.json` with `fixture_id, description, layout_tags, source_type, document{type,date,lab_name,doctor,patient_name,handwritten}, pages[{page,kind,must_keep}], expected_removed_pages[], values[{marker_code,raw_name,value_text,value,unit,ref_range_text,ref_low,ref_high,flag,page,panel}], must_not_merge[]`, plus the fixture's PDF or image files.

### 15.2 Test layers (Vitest in `packages/core/test/golden/`, names carry STORY ids)

1. Page classification: predicted kind vs `pages[].kind` (confusion matrix, per-kind recall).
2. Removal: removed set vs `expected_removed_pages`. HARD GATE: no `must_keep` page and no page holding an expected value is removed, for any fixture and degradation profile.
3. Optimisation: output opens, page count, text equality (digital), candidate-value set equality, size ratio, verification outcomes.
4. Text reading: digital through the PDF.js text layer; scanned and images through Tesseract.js in Node (the reproducible engine). ML Kit cannot run in Node: Android OCR runs in instrumented tests on the same fixtures (android-qa) and is reported separately with its own `thresholds.json` entry.
5. Parse: match predicted to expected values by `(page, marker_code, normalised value_text)`, then by row/box proximity for mismatches, so a wrong value on the right row counts as wrong, not as one missing plus one extra.
6. Confidence: per-band counts, calibration data, auto-accept precision with Wilson lower bound, review and reject rates, expected calibration error.
7. Dictionary: every `must_not_merge` pair stays separate; synonym and misspelling coverage.
8. Type and metadata: exact-match rate for `document.type`, `date`, `lab_name`, `doctor`, `patient_name` (normalised).
9. Duplicates: generated pairs (same file, re-saved file, same content different layout, addendum) with known verdicts.
10. Handwriting: recall and false-positive rate on `handwritten` fixtures; no values emitted from them.
11. Nano: schema and grounding validator on recorded synthetic outputs (11.2).
12. Privacy: logger output of a golden run contains no expected strings.

### 15.3 Metrics posted on every PR (CI comment, compared with main)

- Per field precision and recall, split by source type and by layout tag.
- Page removal: `must_keep` violations (must be 0), removal recall and precision.
- Auto-accept: count, precision (point and Wilson lower bound), review and reject rates; correct-vs-wrong by band.
- Optimisation: median and p95 size ratio, fixtures that failed verification.
- Timing: median per stage (relative, warning only; CI is noisy).
- Fixture coverage matrix (layout tag x source type), so gaps are visible.

### 15.4 Gates

- Blocked: any `must_keep` removal; any drop in per-field precision or recall (zero tolerance on digital fixtures, a tolerance fixed at calibration for OCR fixtures); auto-accept precision lower bound under the approved floor; a wrong value newly entering auto-accept; failing privacy test; stale `thresholds.json`.
- Trading recall for precision is allowed only if the floors still hold and the PR says so.
- Changes to fixtures or expected.json need clinical-data-specialist review, so expectations are not bent to make tests pass.
- Anti-overfitting: a held-out fixture subset (fixed seed, never used for tuning) runs as a separate report.

### 15.5 Requests to the fixture generator

1. Degradation profiles per scanned fixture, same expected.json (needed for 3.3).
2. Optional per-value `bbox` (normalised), per-page `value_count`, and per-fixture `has_text_layer` and `embedded_ocr`.
3. Cases: previous-result columns, comparator values (`<0.5`), Indian lakh numbers, qualitative results, wrapped marker names, two-column layout, rotated pages, a locked PDF, a corrupt PDF, a 30-page PDF, a graph page with a printed value, a summary page that is a table of abnormal results, a cover page with a small result box.
4. Duplicate pair sets and labelled synthetic handwritten prescription images.

## 16. Requirement coverage

| REQ | Where |
|---|---|
| REQ-001 upload, camera scan, multi-page, under 1 min | 2.3, 3.2, 12.2 |
| REQ-002 share to app | 4.6 (share path), 12.1 intake; the share target itself belongs to android-developer |
| REQ-003 200 PDFs, progress, resume | 12.1, 12.2 |
| REQ-004 optimisation, removal, sizes, count | 3, 4 |
| REQ-005 document type | 5.1 |
| REQ-006 duplicates | 8 |
| REQ-007 metadata suggestions | 5.2 |
| REQ-008 extraction, confidence, crops, page links | 6, 9 |
| REQ-009 dictionary, conversion, context | 6.5 |
| REQ-010 Gemini Nano | 11 |
| REQ-011 handwriting | 10 |
| REQ-012 search text | 6.1 item 7, 7 |
| REQ-032 source deleted label | 8 (Replace flow); schema owned by team lead |

## 17. Sources checked (all accessed 19 Dec 2026)

| Topic | Source | Result |
|---|---|---|
| Prompt API status | https://developers.google.com/ml-kit/genai/prompt/android | Core GA; structured output, caching, function calling Experimental; `com.google.mlkit:genai-prompt` |
| Prompt API setup and limits | https://developers.google.com/ml-kit/genai/prompt/android/get-started | minSdk 26, Kotlin 2.0+, 1.0.0, `checkStatus()` states, `download()`, about 4,000 tokens, unlocked bootloader unsupported, per-app quota |
| Gemini Nano / AICore | https://developer.android.com/ai/gemini-nano | Local processing; AICore has no direct internet, stores no inputs |
| GenAI overview | https://developers.google.com/ml-kit/genai | Device support listed by Nano version; table not retrieved; availability varies by RAM, OS, AICore |
| Foreground-only, quota codes | Web search snippet of Google ML Kit GenAI docs; page not fetched | `BACKGROUND_USE_BLOCKED`, `PER_APP_BATTERY_USE_QUOTA_EXCEEDED`; re-verify |
| ML Kit Text Recognition v2 | https://developers.google.com/ml-kit/vision/text-recognition/v2/android | On device; Latin, Devanagari, Chinese, Japanese, Korean; bundled `com.google.mlkit:text-recognition(-devanagari):16.0.1` or Play services `com.google.android.gms:play-services-mlkit-text-recognition:19.0.2` (Devanagari 16.0.2); minSdk 23; block/line/element/symbol with boxes; page mentions a confidence score but not at which levels (UNVERIFIED) |
| ML Kit Document Scanner | https://developers.google.com/ml-kit/vision/doc-scanner/android | `com.google.android.gms:play-services-mlkit-document-scanner:16.0.0`; models via Play services; API 21+; 1.7 GB RAM minimum; JPEG, PDF or both; page limit; gallery import option |
| Android PdfRenderer | https://developer.android.com/reference/android/graphics/pdf/PdfRenderer | API 21; one open page at a time; `write` and form/linearisation info from API 35; run untrusted files in an isolated process |
| PDFium licence | https://pdfium.googlesource.com/pdfium/+/refs/heads/main/LICENSE | BSD-3 and Apache-2.0 |
| PDF.js | https://registry.npmjs.org/pdfjs-dist/latest | `pdfjs-dist` 6.5.438, Apache-2.0 |
| pdf-lib | https://registry.npmjs.org/pdf-lib/latest | 1.17.1, MIT; release about Nov 2021 inferred from registry metadata; maintenance UNVERIFIED |
| Tesseract.js | https://registry.npmjs.org/tesseract.js/latest | 7.0.0, Apache-2.0, `tesseract.js-core ^7.0.0` |
| Tesseract.js language data | search results incl. https://github.com/naptha/tessdata | `langPath` ends with `/`, files `<lang>.traineddata.gz`; the old public host is described as deprecated, so self-host. Fast vs best variants and sizes not verified |
| MuPDF licence | https://mupdf.readthedocs.io/en/1.27.0/license.html and https://mupdf.com/r/Licensing (via search) | Dual: AGPL or paid commercial licence from Artifex. AGPL copyleft would reach our app; commercial is paid and breaks the $0 rule. Excluded. Flag for the team lead: check that no PDF dependency pulls in MuPDF. Not an escalation, nothing here needs it |
| PDF image filters | https://kb.itextpdf.com/itext/supported-pdf-image-formats and https://mapsoft.com/posts/image-formats-comparison.html (secondary, not ISO 32000) | DCT (JPEG), JPX, JBIG2, CCITT Fax are PDF image filters; WebP is not a native PDF compression type; JPX only partially supported in Edge per Microsoft docs. So output uses JPEG (DCT) and Flate only. Lossy JBIG2 can change characters (UNVERIFIED here), so it is excluded for medical values; bi-level CCITT/JBIG2 lossless is a later option (OPEN) |

Not verified: Gemini Nano device table; the structured-output guide; ML Kit telemetry; Expo/React Native background task options; a maintained Android PDFium wrapper; Tesseract.js bundle size against Cloudflare Pages limits.

## 18. Open questions

- Q1 (team lead): spike S1, Android PDF text extraction and page removal engine (2.4). Recommendation: decide between PDFium via Kotlin and a hidden-WebView PDF.js after measuring.
- Q6 (owner): the family's phone models, for Nano support and the reference low-end phone for the 1-minute budget.
- Q8 (compliance-reviewer): list the AICore/Play services model download in the data inventory; bundled vs Play services OCR (recommend bundled; not an owner decision).
- Q9 (clinical-data-specialist): fixture additions in 15.5.

---

## Appendix A. Draft ADR: image legibility floor for scanned PDFs and photos (Proposed)

Status: Proposed, not accepted. Date: 19 Dec 2026. Deciders: owner and team lead. Author: document-processing-engineer.

Context. REQ-004 requires compressing scanned PDFs while keeping text legible. Infrastructure is $0 (R2 free tier, about 9 GB before overflow to B2), so size matters, but a misread digit in a medical value is worse than a larger file. Compression that hurts OCR also hurts the human reading the source crop.

Decision (proposed). The floor is the output of an experiment, not a number chosen here:
1. Grid search over resolution, JPEG quality and colour mode on all scanned fixtures at all degradation profiles, for each OCR engine (ML Kit and Tesseract.js).
2. Accept the smallest setting where per-field recall and precision stay within owner-approved tolerances of the unoptimised baseline, with zero newly wrong auto-accepted values, plus one grid step of margin.
3. Store it as `legibilityFloor` in `thresholds.json` with the run id; recheck on OCR engine upgrades.
4. Output JPEG (DCT) only; no lossy JBIG2; no WebP in PDFs.
5. Never recompress twice, never upscale, never touch text or vector content of digital pages.
6. Human check of a digit-crop sheet at the chosen floor.

Options considered. (a) A fixed quality setting from general practice: rejected, no evidence on Indian lab report scans. (b) Per-document adaptive quality chosen by running OCR on candidate encodings on the phone: more accurate per file but multiplies OCR time and risks the 1-minute budget; a possible later refinement. (c) No recompression: simplest, but a storage budget risk. (d) Bi-level conversion (CCITT/JBIG2): smaller for black-and-white scans, but lossy JBIG2 can alter characters; rejected for MVP.

Consequences. Needs degradation profiles in the fixtures (15.5) and owner-approved tolerances (9.5). Floor regressions show up in the golden report.

Evidence required before Accepted: the grid table, the digit-crop sheet, size savings (median and p95), OCR deltas per engine, and reference-phone timing.
