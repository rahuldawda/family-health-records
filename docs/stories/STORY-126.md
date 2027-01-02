# STORY-126: The app makes a PDF smaller by itself

- **Role:** a family member who adds a laboratory's PDF or a scan.
- **Goal:** the file is stored much smaller, and looks and reads the same.
- **Reason:** owner, 1 Jan 2027 (OD-058, replaces OD-028): "I'd like the app to automatically compress the uploaded PDF so it doesn't lose fidelity but reduces pdf size considerably."
- **Linked:** REQ-004; OD-013; SR-40; `docs/adr/ADR-015-smaller-pdfs.md` (the numbers and their evidence); `docs/architecture/DOCUMENT_PIPELINE.md` section 3; STORY-006, STORY-007, STORY-096.
- **Status:** code written for web and Android. The acceptance tests are in `packages/core/test/STORY-126.*`, `apps/web/test/STORY-126.*` and `e2e/web/STORY-126-smaller-pdf.spec.ts`. Not run on Android yet: the plan is `docs/testing/STORY-126-android-picture-check.md`.

## Acceptance criteria
1. **Smaller. Given** a PDF with text over a full-page letterhead picture, or a scan at 300 ppi or more, **when** it is added, **then** the stored file is smaller, without a question to the person.
2. **The same text in the same place. Given** any PDF that was made smaller, **then** every page has the same extracted text at the same positions, and no text, font or line has become a picture.
3. **Enough detail. Given** a scan, **then** its picture keeps at least the floor of ADR-015, 5 point print can still be read, and a bar code, QR code or signature stays sharp.
4. **Never worse. Given** a picture that is below the floor, saves too little, or is of a kind that ADR-015 leaves alone, **then** it is unchanged. A stored file is never larger than the cleaned one, and a second pass changes nothing.
5. **Clean and checked. Given** the smaller file, **then** it passes the same active-content check as the cleaned file. **Given** any check fails, **then** the cleaned file is stored as it was, labelled "Not optimised".
6. **Limits. Given** a very large or a hostile file, **then** the step ends within its time limit, the page or app stays usable, and the cleaned file is used.

## Edge cases
- Cancel during this step: nothing is stored.
- A damaged picture in a good PDF: that picture is left as it is, and the others are made smaller.
- A browser that alters canvas pixels: pictures are left as they are, and the lossless part still runs.

## Out of scope
Photos added as pictures rather than as a PDF; files already stored; pictures with real transparency, palettes and CMYK.
