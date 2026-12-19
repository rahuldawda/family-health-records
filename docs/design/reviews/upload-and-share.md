# Design review: add a report, scan, import many, share to the app (mobile and web)

Reviewer: design-manager. Date: 19 Dec 2026. Slice 0, specs only.
Reviewed: `docs/design/mobile/upload-and-share.md` and `docs/design/web/upload-and-share.md`, against REQ-001 to REQ-008 and REQ-011,
`docs/architecture/DOCUMENT_PIPELINE.md` (sections 2, 3.4, 4.6, 12; Q7), DISCOVERY_SUMMARY D6 and D13, CONSENT.md C5,
and STORY-001 to 011 and 020.

## Verdict: CHANGES NEEDED (2 blocking, 7 non-blocking)

## Walkthrough: a 70-year-old scanning a 5-page paper report (Android, Calm)
1. Home, then "Add a report" (an outlined 64 dp button at the bottom). The sheet has three labelled rows; "Scan with camera" is the filled one.
2. UP-2 is skipped (she may only add for herself). UP-3 says in plain words why the camera is needed; she taps "Allow camera" and then the system prompt.
3. UP-4: she aims the camera, sees "Page found", taps "Take photo", then "Use". The counter says "Page 2", then "Page 3" ... After page 5 **the spec gives her no way to say "I have finished"**: UP-4 has only Cancel, the shutter, and Retake/Use. "Done" exists only on UP-5, and nothing leads there. On top of that, the pipeline uses the ML Kit Document Scanner, whose screen is Google's own UI and not this one (finding 2).
4. UP-6 "Reading page 2 of 5", in words, with "This can take a minute". Clear.
5. UP-7 in Calm: person, "2 pages removed (blank or graph pages)", "Save report". Clear.
6. UP-9 "Saved to Asha's reports", "Done". Clear.

## Findings

### Blocking
1. **Both platforms, UP-7 result card and D1 (optimisation failure): the spec contradicts the pipeline and DISCOVERY_SUMMARY.** Mobile D1 recommends "no, the original may not be saved: 'We could not make this file smaller. Try again or choose a different file'". DOCUMENT_PIPELINE section 3.4 and Q7, and DISCOVERY_SUMMARY D13, recommend storing the original unmodified and labelled "not optimised". As drawn, a person whose file fails optimisation can never save that report: tapping "Try again" gives the same result, and a parent has no "different file". The recommended path (D13) has no screen at all. Design both: (a) the recommended path, which saves the original with a visible label on UP-7, UP-9 and DF-3, for example "Saved as it was; we could not make it smaller"; and (b) the alternative, as drawn now. Then align the recommendation with D13. Hurts: the 70-year-old, who fails, and consistency across documents.
2. **Android, UP-4 Scan (the scanner screen we do not control, and no way to finish).** DOCUMENT_PIPELINE section 2 names the ML Kit Document Scanner, which supplies its own capture, crop and multi-page UI. UP-4 specifies a custom camera ("Take photo" 72 dp, "Page found", "Whole photo", corner handles) that will not exist when that scanner is used. That custom design applies only to the fallback camera on phones without the scanner (under 1.7 GB RAM). The spec must say: (a) which screens are ours and which are the scanner's; (b) how the user gets from the last page to UP-5 or UP-6 in both cases (the fallback camera needs a visible "Finished: n pages" button); and (c) a check of the scanner's own UI against our rules (labels, target size, font scaling), with the problems we cannot fix recorded. Hurts: the 70-year-old, who cannot finish a scan on her first try. Without this, REQ-001 cannot be tested.

### Non-blocking
3. **Both platforms, UP-7 repeat warnings.** They use `errorContainer` styling. The tokens reserve `error` for system errors, and a possible duplicate is not an error. Use a neutral warning style (for example `surfaceContainerHigh` with an icon and words) so a parent does not think something broke. "Skip" as the default is approved.
4. **Both platforms, UP-9 and D2 (DISCOVERY_SUMMARY D6).** The copy for both options exists: "Added. Shown as Unverified until checked", and "values to check". Workable either way.
5. **Mobile, UP-5.** "Leaving with pages unsaved: back asks nothing; the pages are kept in the draft 'Unfinished scan' for the session." Say where the draft appears again (for example a card on Home, "Unfinished scan: 3 pages", with "Continue" and "Discard"). Otherwise she cannot find her pages.
6. **Web, UP-8 resume (STORY-005 AC-5, pending Q5).** "Not resumable, with the Skip switch" is workable and well explained. The alternative (resume) cannot be done under ADR-006 item 8, so state that the AC will change.
7. **Web, drop zone.** The zone is `tabindex="-1"` and the two explicit buttons are the keyboard path. Approved. The zone must not be the only visible target at 360 (it is not shown there).
8. **Both platforms, UP-7 Handwritten label (D5).** Unticking "This is not handwritten" has an undo, which is good. Medicines are never guessed. This meets REQ-011.
9. **Both platforms, local decision numbers.** D1 to D5 here are not DISCOVERY_SUMMARY numbers (D1 here corresponds to D13 there, and D2 to D6). Cite the summary numbers.

## Consistency check
The screen IDs, copy and keys match. The web drops UP-3, UP-4, UP-5 and UP-10 for stated reasons. The web keeps "Save report" in the flow (not pinned) for zoom reasons, which I approve. Calm reductions are the same on both platforms.

## Accessibility check
All counts are in words and numbers, progress never relies on motion, page reordering uses buttons, every target is 48 dp or more (the shutter 72), there are live-region announcements, and the pinned Save keeps scroll padding at 200%. Pass, except finding 2: the scanner's own UI has not been checked.

---

## Re-review, 19 Dec 2026 (second pass, after the designers' revisions)

### New verdict: APPROVE (0 blocking; earlier findings 1, 2 and 5 resolved; 2 new non-blocking)

- **Finding 1 (optimisation failure): resolved.** The D13 recommended path is now designed on both platforms: the original is stored unchanged with a "Not optimised" chip (icon and words) on UP-7, UP-9 and DF-3. "Save report" stays the main action and there is no dead end. Android adds UP-11 and the web adds an equivalent section. The alternative ("block") is the earlier draft and needs no new screen. Recommendations now agree with DOCUMENT_PIPELINE section 3.4 and DISCOVERY_SUMMARY D13.
- **Finding 2 (scanner UI, finishing): resolved.** UP-4 is now our entry only. A one-line instruction ("Tap the scanner's finish button when you have them all") and "Open the scanner" come before Google's ML Kit screens, which are not restyled. The scanner hands back to UP-5. A recorded slice-1 check of the scanner's UI is planned, with "Scan more pages" as a mitigation. The fallback camera has a visible 64 dp "Finished: n pages" button. Re-walk: the 70-year-old is told how to finish before she starts, and the fallback has a labelled finish button. Pass. The slice-1 check of the scanner on a real phone is a gate before release, not a design gap.
- **Finding 5 (unfinished scan): resolved.** A Home card "Unfinished scan: 3 pages" offers "Continue" and "Discard".
- New, non-blocking:
  - N1. On UP-7 the line reads "Saved as it was. We could not make this file smaller." before the person has pressed "Save report". A 70-year-old may read "Saved" and leave without saving. Use future tense until saved, for example "We could not make this file smaller. It will be saved as it is." Use "Saved as it was" only on UP-9. The mobile and web wordings also differ slightly ("this file" vs "it"; full stop vs semicolon): use one string.
  - N2. The web uses the key `w.upload.notOptimised` for a string that mobile also shows. Shared strings take an `m.upload.*` key (the web-wide rule), so make it one key.
- Findings 3, 4 and 6 to 9 stand as non-blocking.
