# ADR-010: Document engines (PDF inspect, rasterise, edit, hash, pick; Android text and page removal)

Status: Proposed · Date: 20 Dec 2026 · Author: document-processing-engineer · Reviewers: security-engineer (required before acceptance), qa-lead, team lead accepts
Resolves: TL-11 (docs/stories/SLICE5_6_PLAN.md). Gates: S5-A3 (web engines), S5-A5 (Android engines). The Tesseract.js and ML Kit part is the ADR-010 addendum for S6-A1/A2, not here.

## Context
DOCUMENT_PIPELINE 2.3 and 2.4 leave two ports open: `PdfEditor` on the web (pdf-lib or PDFium-wasm) and `PdfInspector.extractText` plus `PdfEditor` on Android (spike S1 never ran). The security review of the slice 5/6 plan (docs/security/reviews/slice-5-6-plan.md) adds requirements this ADR must meet: P-M3 (stored files are hostile when shown), P-M4 (a removed page must not survive in the file), P-M5 (a native parser needs an isolated process, a named PDFium revision and an update path), P-M6 (strip the PDF Info and XMP). Binding acceptance criteria: STORY-001 AC9 and AC10 (SR-42), STORY-006 AC8 to AC10 and STORY-007 (SR-40, canary page removed). Rules: no cloud service, no paid licence, allowed licences MIT, ISC, BSD-2/3, Apache-2.0, 0BSD.

How the facts below were obtained (all 20 Dec 2026): package metadata from the npm registry and Maven Central; the library files were installed with `--ignore-scripts` into a scratch folder outside the repository and run on one synthetic hostile PDF (no real data). "Measured" means I ran it here. "UNVERIFIED" means I could not read the official source today. GitHub pages of third-party repositories, MDN, the HTML and CSP specifications, `dl.google.com` (so Google Maven and ML Kit) and `pdfium.googlesource.com` were not reachable from this session.

## Evidence

### E1. The test fixture (synthetic)
Three pages. Page 2 holds the string `CANARY-REMOVED-PAGE`. The catalog has `/OpenAction` (JavaScript), `/Names` with `/JavaScript` and `/EmbeddedFiles`, and `/AA`. Page 1 has `/AA` with a JavaScript action and two annotations (a Link with a `/Launch` action and a FileAttachment with an embedded file). The Info dictionary has a title and an author. Goal: keep pages 1 and 3, drop page 2, leave none of the active names, no canary, no Info. A check passes only if two independent views agree: a raw scan of the output (including every inflated stream) for the names and canaries, and a parse with PDF.js (page count, text of each kept page, `hasJSActions`, `getAttachments`, metadata). The scripts are scratch files and are not committed; S5-A3's STORY-006 AC8 golden fixture reproduces this fixture in the repository.

### E2. Results (measured, Node 26, 20 Dec 2026)
| Engine and method | Removed page gone | Kept text equal | Catalog JavaScript, OpenAction, embedded files gone | Page `/AA`, Launch, attachment annotation gone | Info gone |
| --- | --- | --- | --- | --- | --- |
| PDF.js 6.5.438 `extractPages` (new document) | yes | yes | OpenAction gone; `/JavaScript` and the embedded file still in the output | no | no (title and author kept) |
| pdf-lib 1.17.1 or @cantoo/pdf-lib 2.11.1, `copyPages` into a new document | yes | yes | yes (new catalog) | no (annotations and page `/AA` copied) | yes unless set (Producer and dates are written) |
| the same, then delete `/Annots` and `/AA` on each copied page | yes | yes | yes | references gone, but the objects were still written: `/JavaScript`, `/Launch`, `/FileAttachment`, `/EmbeddedFile` and the embedded text were found in the output | set to empty |
| the same, then a reachability sweep (delete every object not reachable from the root and Info) and a full save | yes | yes | yes | **yes: 6 orphan objects removed; the raw scan and the PDF.js parse find nothing** | yes |
| PDFium wasm (@embedpdf/pdfium 2.15.1): `FPDF_ImportPages` into a new document, `FPDF_SaveAsCopy` | yes | yes | yes | no (annotations and `/AA` copied) | yes |
| the same after `FPDFPage_RemoveAnnot` on every annotation | yes | yes | yes | annotations gone, but page `/AA` with its JavaScript remains: PDFium's public C API has no call to delete a page dictionary key | yes |

This confirms P-M4 in practice: deleting references is not enough; the output must be a fresh full save that holds only reachable objects. It also shows that PDF.js alone and PDFium alone cannot meet SR-40 (STORY-006 AC8).

### E3. Libraries
| Package | Version (published) | Licence | Size | Install scripts, dependencies, notes |
| --- | --- | --- | --- | --- |
| `pdfjs-dist` | 6.5.438 (1 Nov 2026), https://registry.npmjs.org/pdfjs-dist/6.5.438 | Apache-2.0 | `pdf.min.mjs` 464 KB (136 KB gzip); `pdf.worker.min.mjs` 1.24 MB (378 KB gzip); wasm: jbig2 104 KB, openjpeg 221 KB, qcms 97 KB, quickjs-eval 469 KB | No scripts; optional `@napi-rs/canvas` (Node only). No `isEvalSupported` option exists in this version (0 hits in the typings, `pdf.mjs` and `pdf.worker.mjs`); 0 hits for `eval(` and `Function(` in `pdf.mjs`, `pdf.worker.mjs` and both `*_nowasm_fallback.js`. `useWasm` exists (default true). The scripting sandbox (`pdf.sandbox.mjs`, `quickjs-eval.*`) is used only when scripting is enabled and is never shipped. npm advisory endpoint: none for 6.5.438 (4.1.392 returns GHSA-wgrm-67xf-hhpq, the CVE-2024-4367 case). |
| `@cantoo/pdf-lib` | 2.11.1 (15 Sep 2026), https://registry.npmjs.org/@cantoo/pdf-lib/2.11.1 | MIT | `pdf-lib.min.js` 617 KB (253 KB gzip) | No scripts. A fork of pdf-lib; 2.8.2 to 2.11.1 were published between 12 Aug and 15 Sep 2026 (registry times). Dependencies: `tslib` 2.9.1 (0BSD), `culori` 4.0.2 (MIT), `fflate` 0.8.4 (MIT), `node-html-better-parser` 1.5.9 (MIT), which pulls `html-entities` 2.6.1 (MIT). No advisory in the npm endpoint. Maintenance beyond the release dates: UNVERIFIED (GitHub not reachable). |
| `pdf-lib` | 1.17.1 (6 Nov 2021), https://registry.npmjs.org/pdf-lib/1.17.1 | MIT | 525 KB min (207 KB gzip) | No scripts; no release for five years, so no security fixes. Same results as the fork in E2. |
| `@embedpdf/pdfium` | 2.15.1 (16 Sep 2026) | MIT wrapper; bundled PDFium under its own BSD-style licence (file `LICENSE.pdfium`) | `pdfium.wasm` 4.6 MB | No scripts. Low-level C API. A package constant points the wasm at `cdn.jsdelivr.net`; it would have to be overridden. WebAssembly needs `wasm-unsafe-eval` in the CSP (from the CSP specification as I know it; UNVERIFIED today, the specification was not reachable). |
| `@hyzyla/pdfium` | 3.0.1 (3 Dec 2026) | MIT; PDFium `chromium/8046` (BSD-3-Clause, Apache-2.0) per its `THIRD_PARTY_NOTICES.md` | 14.2 MB unpacked | No scripts. Single maintainer. Not run: E2 shows that the engine, not the wrapper, is the limit. |
| `@neslinesli93/qpdf-wasm` | 0.3.1 (3 Nov 2026) | ISC wrapper | 1.4 MB | Not evaluated beyond metadata; it is a rewriter and I did not verify that it can remove active content. Not considered further. |
| `io.legere:pdfiumandroid` (+ `-core`, `-api`) | 2.0.3 and 3.0.4-alpha01, both on Maven Central, 26 Jul 2026 | Apache-2.0 (POM) | AAR 9.8 MB; `libpdfium.so` 4.7 MB arm64-v8a, 3.1 MB armeabi-v7a, 4.4 MB x86 and x86_64; minSdk 24 | Depends on `guava` 33.6.0-android and `kotlin-stdlib`. The binding offers text (`nativeTextGetText`, `nativeTextGetCharBox`), `nativeDeletePage`, `nativeSaveAsCopy` and page rendering; no page import. Measured: the LOAD segments of the arm64-v8a and x86_64 libraries are aligned to 0x4000 (16 KB); the 32-bit libraries to 0x1000. The 3.0.4-alpha01 native libraries have the same sizes as 2.0.3. **PDFium revision: UNVERIFIED** (not in the README, the CHANGELOG or the library strings). Single maintainer. |
| `com.tom-roush:pdfbox-android` | 2.0.27.0, last Maven update 2 Jan 2023 | not checked | | Excluded: no release for nearly four years. |
| `com.github.barteksc:pdfium-android` | 1.9.0 (28 Jun 2018) | not checked | | Excluded: abandoned. |
| `androidx.pdf` (Jetpack) | 1.0.0-beta01 (26 Aug 2026), https://developer.android.com/jetpack/androidx/releases/pdf | UNVERIFIED (Google Maven not reachable) | | A viewer and annotation library; the release notes mention a backport to minSdk 28 and text selection. I found no page deletion or save-without-annotations API. Not an editor; excluded for the edit and text-position needs. |
| Android `PdfRenderer` | platform, API 21; more calls from API 35 | platform | 0 | https://developer.android.com/reference/android/graphics/pdf/PdfRenderer (read 20 Dec 2026): no text extraction method listed; the class text recommends running the renderer in a separate, isolated process with minimal permissions for files from untrusted sources. |
| `android:isolatedProcess` | platform | | | https://developer.android.com/guide/topics/manifest/service-element (read 20 Dec 2026): the service runs in a special process isolated from the rest of the system, with no permissions of its own; the only communication is the Service API (binding and starting). |
| 16 KB pages | | | | https://developer.android.com/guide/practices/page-sizes (read 20 Dec 2026): apps targeting API 35 and higher must support 16 KB pages on 64-bit devices on Google Play, and from 1 Feb 2027 updates that do not are refused. The APK is distributed outside Play (ADR-009), but the alignment is cheap to keep. |

## Decision

### D1. Web
| Port | Engine | Settings and rules |
| --- | --- | --- |
| `PdfInspector` (page count, per-page text with positions, images, encryption) | `pdfjs-dist` 6.5.438, exact pin (added by `chore/s5-deps-pdf`), in a same-origin module Web Worker | `verbosity: 0`; never import or ship the scripting sandbox or `quickjs-eval.*`; `useWasm: false` (see D2); finite `maxImageSize` and `canvasMaxAreaInBytes`, chosen from golden results; cMaps, standard fonts and ICC data copied from the package into our own origin by the build, nothing fetched from a CDN. A `PasswordException` means the file is refused (design A-4) and nothing is stored. |
| `PageRasteriser` | PDF.js `render` into a canvas | `annotationMode: AnnotationMode.DISABLE`, no annotation or text layer, so a stored hostile file has no link layer (P-M3). The same settings are used at intake and when a stored file is displayed (DF-4, review crop, Doctor Mode). Thumbnails and crops are drawn from the canvas; no `blob:` image URL is needed. |
| `PdfEditor` (SR-40 strip and page removal) | `@cantoo/pdf-lib` 2.11.1, exact pin, in `packages/core` as pure TypeScript (bytes in, bytes out, no I/O), used by both apps | The algorithm below. `pdf-lib` 1.17.1 is not used (unmaintained; same behaviour). |
| `Hasher` | WebCrypto `crypto.subtle.digest('SHA-256')`, no dependency | Reads the whole file into memory, so a maximum file size is needed (open question 1). On Android the port is implemented with `expo-crypto`, because Hermes has no `crypto.subtle` (comment in `packages/core/src/google-nonce.ts`). |
| File picking | a plain `<input type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp">` behind the app's own button | Works in the three e2e browsers; no dependency. The File System Access API picker is not used (its support in Firefox and Safari is UNVERIFIED today, MDN not reachable). Validation is by content, not by name or MIME: check `File.size` against the cap before reading, then sniff the first bytes (`%PDF-`, JPEG, PNG, WebP) in core (STORY-001 AC4). HEIC is not decodable in every browser; whether the web accepts it is open question 2. A cancelled picker creates nothing. |

**The SR-40 algorithm (normative for web and Android, in core):**
1. Refuse encrypted files (PDF.js reports it first). Load the source with pdf-lib without `ignoreEncryption`.
2. Create a new document and `copyPages` only the kept pages, in order. A digital page keeps its content streams, fonts and images byte for byte (never rasterised). The new catalog holds only `/Pages`, so `/OpenAction`, `/Names`, `/AA`, `/AcroForm`, outlines and XMP are dropped by construction.
3. Rebuild each copied page dictionary from an allow-list of keys (Type, Parent, MediaBox, CropBox, Rotate, UserUnit, Resources, Contents). Annotations, page `/AA`, thumbnails, `/PieceInfo` and anything else are not carried.
4. Info: empty Title, Author, Subject, Keywords, Creator and Producer, and no dates (pdf-lib writes its own Producer and dates unless overridden). This also covers P-M6 for PDFs.
5. Sweep: walk the object graph from the root and Info and delete every indirect object that was not reached. Save in full (`useObjectStreams: false`, no incremental update).
6. Verify with a second engine before anything is stored: open the output with PDF.js; the page count equals the kept pages; the text of each kept page equals the source's (digital pages); `hasJSActions` is false and `getAttachments` is empty; a raw scan of the output and of every inflatable stream finds none of `/JS`, `/JavaScript`, `/Launch`, `/OpenAction`, `/EmbeddedFile`, `/EmbeddedFiles`, `/FileAttachment`, `/Filespec`, `/AA`, `/RichMedia`, `/SubmitForm`, `/ImportData`, `/GoToR`; the golden fixture's canary string from a removed page is absent (STORY-007). Any failure refuses the file (STORY-006 AC9). If only compression or page removal fails after a clean strip, the stripped copy is stored as "Not optimised" (OD-013, AC10).
7. Known losses, for the design to state: links, form fields, outlines and digital signatures are not kept (any rewrite breaks a signature anyway).

What E2 measured is the copy, the removal of annotations and `/AA`, the sweep, the full save, the empty Info and the PDF.js and raw-scan checks, on the one fixture. The page-key allow-list, the longer name list in step 6 and files that are not like the fixture are not yet run; they are the first thing S5-A3's golden tests prove.

### D2. CSP and SR-42 (apps/web/public/_headers)
- `worker-src 'self'` is already present and is enough: the PDF.js worker is a file on our origin; no `blob:` is added.
- `connect-src 'self'` already covers fetching cMaps, fonts and wasm from our origin.
- With `useWasm: false`, PDF.js uses its JavaScript fallbacks for JBIG2 and JPEG 2000 and no `wasm-unsafe-eval` is added now. The cost (slower decoding of those two image types; how ICC colour handling behaves without wasm, which I did not test) is measured in S5-A3 on the golden scans. Tesseract.js (S6-A1) will add `'wasm-unsafe-eval'` to `script-src` in its own change, as THREAT_MODEL 6.9 already plans; PDF.js may then switch `useWasm` on.
- `script-src` keeps no `unsafe-eval`. The worker bundle contains no `eval(` or `Function(` (measured).
- **STORY-001 AC9 needs a wording change (qa-lead):** `isEvalSupported` does not exist in pdfjs-dist 6.5.438, so a test cannot assert it is `false`. Proposed assertions: the loader enables no scripting, the worker is a same-origin module worker, the version is an exact pin at or above 4.2.67 (the CVE-2024-4367 fix named in THREAT_MODEL), the built worker has no `eval(` or `Function(`, and the CSP has no `unsafe-eval`. AC10 (the canary global stays unset) is unchanged.

### D3. Android
| Port | Engine | Rules |
| --- | --- | --- |
| `PdfInspector` (page count, text with boxes, images) and `PageRasteriser` | PDFium through `io.legere:pdfiumandroid` **2.0.3** (the stable line, not the alpha), Apache-2.0, in a Kotlin service declared `android:isolatedProcess="true"` | The service receives a file descriptor and returns page bitmaps, positioned text runs and counts. It has no network, no permissions and no access to the session or cache keys (P-M5). The adapter groups PDFium characters into the same `PositionedText` runs the web adapter produces from PDF.js, so the parser (S5-A2) sees one shape. `PdfRenderer` is not used, so text coordinates and the rendered page come from one engine; it stays a rendering fallback only. Out-of-memory is caught inside the service. |
| `PdfEditor` (SR-40 strip, page removal) | the same core code as the web (`@cantoo/pdf-lib`, algorithm above), run in the app's JavaScript runtime on bytes returned by the isolated service | Reason (measured, E2): the binding's `nativeDeletePage` plus `nativeSaveAsCopy` keep the catalog, so `/OpenAction`, `/Names` with JavaScript and embedded files, and the Info dictionary would stay; and PDFium's C API cannot remove a page's `/AA`. A PDFium-only rewrite cannot meet SR-40, while one TypeScript implementation with one golden fixture set can. Parsing in JavaScript is memory safe, unlike native parsing. |
| `Hasher` | `expo-crypto` | |

**Not yet known, and the reason this ADR is Proposed:**
- (a) Whether `@cantoo/pdf-lib` runs acceptably in Hermes (time, peak memory, and that it loads at all with its `culori`, `fflate` and `node-html-better-parser` imports) is UNVERIFIED and cannot be measured here. **This is a gate in S5-A5:** the D4 measurements decide between this design and the fallback below, and S5-A5 does not merge on the pdf-lib path without them.
- (b) The PDFium revision inside the binding, and how security fixes reach us, are UNVERIFIED: the maintainer's build files were not readable. The security-engineer decides whether an unnamed revision is acceptable behind the isolated process, or whether S5-A5 must first obtain the revision from the maintainer or build PDFium from a named revision ourselves. The update path is "bump the library version in a `chore/` PR"; the isolated process limits what a parser bug can reach but does not remove it.
- (c) Reference-phone numbers wait for O3 (still open with the owner).

**Fallback if (a) fails:** PDFium `nativeDeletePage` and `nativeSaveAsCopy` inside the isolated service, followed by the same step-6 verification run on the output bytes. A file that still carries active content (a page-level `/AA`, any annotation, any catalog entry) is refused, not stored. That keeps SR-40 but refuses more files; the golden set shows how many.

### D4. CI-emulator measurements to take for Android (S5-A5; none taken yet)
Run on the GitHub-hosted runner's x86_64 emulator (ADR-008: Linux runners support hardware acceleration) with a debug build, by instrumented tests over the golden PDFs plus synthetic 1, 5, 20 and 100 page files. Record per file and per stage (open, text of all pages, rasterise page 1 at the review-crop size, strip and rewrite, hash):
- wall time (median of 5 runs; the first run is reported separately because of library load);
- peak native and Java heap of the isolated service and of the app process (`Debug.getNativeHeapSize`, `ActivityManager.getProcessMemoryInfo`);
- output size against input size, and the step-6 verification result;
- whether files of 8 MB, 25 MB and the cap size end in a caught out-of-memory and not a crash;
- the 16 KB alignment of every `.so` in the built APK (`check_elf_alignment.sh`), and the APK size with `abiFilters` arm64-v8a, armeabi-v7a and x86_64;
- text agreement: the share of golden text items whose string and box match the web adapter's (tolerance set from the first run, then fixed).

Pass line for the pipeline: REQ-001, a 5-page paper report in under a minute, on the emulator now and on the O3 reference phone when it is named. An emulator number is not a phone number and is labelled so in the PR.

## Options rejected
- **PDFium-wasm as the web PdfEditor** (`@embedpdf/pdfium`, `@hyzyla/pdfium`): cannot remove page-level actions (E2); adds 4.6 MB or more of wasm and a `wasm-unsafe-eval` CSP change; one wrapper defaults to a CDN URL; single-maintainer wrappers.
- **PDF.js `extractPages` as the PdfEditor** (one engine for everything): keeps JavaScript, annotations, embedded files and the Info title in the output (E2); it needs the same strip step, so it adds no simplicity.
- **`pdf-lib` 1.17.1:** last release 6 Nov 2021; the fork behaves identically in E2 and is maintained.
- **PDFBox for Android, `barteksc` PDFium, `androidx.pdf`:** see E3.
- **MuPDF:** excluded by DOCUMENT_PIPELINE section 17.
- **PDF.js in a hidden WebView on Android:** not measured; would put a second parser with the web's CSP burden in the app; needed only if D3 (a) and the fallback both fail.

## Consequences
- One new core dependency (`@cantoo/pdf-lib` and its five MIT or 0BSD dependencies) arrives in a `chore/` PR after acceptance, with exact pin, advisory output, SBOM diff and the deny-list test, before S5-A3 merges. `pdfjs-dist` is already pinned.
- S5-A3 owns the web adapters, the strip function in core and the golden fixtures (STORY-006 AC8 with the E1 contents, plus a removed-page canary for STORY-007). S5-A5 owns the Android service, the adapter and the D4 measurements.
- Size: on the web the PDF.js worker is about 378 KB gzip and pdf-lib about 253 KB gzip; on Android about 5.2 MB of native libraries per ABI.

## Open questions (for the team lead; the owner only where noted)
1. **Maximum file size and page count** at intake: left open here on purpose. TL-7 in docs/stories/SLICE5_6_PLAN.md settles how it is set (from optimised sizes measured on the local, gitignored real-report folder, sizes only), and the number goes in S5-A6's plan. The hasher, the strip and the memory budget depend on it.
2. HEIC on the web (D1, file picking).
3. O3 (reference phones), owner, for the Android numbers.
4. Security-engineer: the PDFium revision question and the isolated-process design in D3.

## Sources (read 20 Dec 2026)
npm registry: https://registry.npmjs.org/pdfjs-dist, /pdf-lib, /@cantoo/pdf-lib, /@embedpdf/pdfium, /@hyzyla/pdfium, /@neslinesli93/qpdf-wasm, /culori, /fflate, /node-html-better-parser, /html-entities, /tslib. npm advisories: https://registry.npmjs.org/-/npm/v1/security/advisories/bulk. Maven Central: https://repo1.maven.org/maven2/io/legere/pdfiumandroid/ (metadata, POM, AAR), /com/tom-roush/pdfbox-android/, /com/github/barteksc/pdfium-android/. https://raw.githubusercontent.com/johngray1965/PdfiumAndroidKt/main/README.md and CHANGELOG.md. Android: https://developer.android.com/reference/android/graphics/pdf/PdfRenderer, https://developer.android.com/guide/topics/manifest/service-element, https://developer.android.com/guide/practices/page-sizes, https://developer.android.com/jetpack/androidx/releases/pdf. Local: the typings and built files of the installed packages (`pdfjs-dist` 6.5.438, `@embedpdf/pdfium` 2.15.1, `@hyzyla/pdfium` 3.0.1) and the contents of the `pdfiumandroid-core` AARs.
