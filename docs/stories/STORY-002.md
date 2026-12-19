# STORY-002: Scan a paper report with the camera, several pages into one document

- Requirements: REQ-001 (camera scan with edge detection, several pages per document)
- Platforms: Android app (web: see open point)
- Role: caregiver digitising a parent's paper reports; parent who sometimes uploads
- Goal: photograph each page, have the edges found and the page straightened, and save all pages as one document
- Reason: older records exist only on paper; parents should never need the paper copies again

## Acceptance criteria
"Done when" (PRD): **A 5-page paper report becomes one document in under a minute.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | UI-mobile | Given the reference Android test device or emulator with the camera fed 5 fixture page images, When the user starts "Scan", captures 5 pages and taps "Save", Then exactly one document with 5 pages exists on the chosen profile, and the time from tapping "Scan" to the document showing as saved is under 60 seconds | `e2e/mobile/STORY-002-camera-scan.yaml` |
| AC-2 | integration | Given 5 captured page images of a fixture report, When the scan pipeline (crop, straighten, assemble, optimise per STORY-006) runs on device, Then a single PDF of 5 pages is produced in under 60 seconds minus the capture time budget set in the test config | `apps/mobile/test/STORY-002.scan-pipeline.test.ts` |
| AC-3 | UI-mobile | Given a scan in progress with 3 pages, When the user retakes page 2 and deletes page 3, Then the saved document has 2 pages in order with the retaken page 2 | `e2e/mobile/STORY-002-camera-scan.yaml` |
| AC-4 | UI-mobile | Given a fixture image of a page on a table, When captured, Then the preview shows the page cropped to its detected edges (edge detection from the scanner module), and the user can adjust the corners before saving | `e2e/mobile/STORY-002-camera-scan.yaml` |
| AC-5 | UI-mobile | Given camera permission is denied, When the user taps "Scan", Then a plain explanation and a button to open settings are shown, and "Upload from files" (STORY-001) is offered | `e2e/mobile/STORY-002-camera-scan.yaml` |

## Edge cases
- Empty: user captures no page and taps back - nothing is saved.
- Error: scanner module unavailable on the device - fall back to plain camera capture without edge detection, with a message; still one document.
- Offline: scanning works; saving follows STORY-001 offline rule.
- Permissions: as STORY-001 (viewer sees no "Scan"; member only for own profile).
- Older user in Calm Mode: large capture button, page count shown in words ("Page 3"), "Done" clearly labelled.
- Doctor: not available in Doctor Mode.
- Handwritten prescription scanned: stored and labelled per STORY-020.

## Open points (for team lead)
- Reference device for the 60-second criterion is not defined (see report question Q3).
- Is camera scan with edge detection required on the web app? Working interpretation: Android only; web uses file/photo upload (STORY-001). See Q4.

## Out of scope
Web camera scanning (pending Q4), reading handwriting (REQ-011, REQ-202), iOS (REQ-209).
