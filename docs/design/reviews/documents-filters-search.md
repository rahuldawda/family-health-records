# Design review: Reports, search, filters, report, report page (mobile and web)

Reviewer: design-manager. Date: 19 Dec 2026. Slice 0, specs only.
Reviewed: `docs/design/mobile/documents-filters-search.md` and `docs/design/web/documents-filters-search.md`, against REQ-012 to REQ-014, REQ-021,
REQ-031 and REQ-032, STORY-021 to 025, 081 and 084, and DISCOVERY_SUMMARY D5, D11 and D15.

## Verdict: CHANGES NEEDED (1 blocking, 7 non-blocking)

## Walkthrough: a 70-year-old looking for her 2016 thyroid report (Android, Calm)
1. She taps the "Reports" tab: a large search field, her name, and result cards.
2. She does not think to search; she scrolls, expecting to find 2016. The spec says "Empty search box shows recent reports (the latest 10), not all of them". If the tab's own list is limited to 10, **she never reaches 2016 by scrolling (finding 1)**.
3. If she types "thyroid": the results show the type, date and person, a match preview, and "Also looked for: ...". She taps the 2016 report.
4. DF-3 "Lab report, 12 Mar 2016": values with the status triple and the range, "See on report", and "Open file". She taps "See on report". DF-4 shows the page with the row framed and labelled, plus "Bigger" and "Smaller". "Back" returns in one tap.

## Findings

### Blocking
1. **Both platforms, DF-1 default list.** The sentence "Empty search box shows recent reports (the latest 10), not all of them (STORY-021)" can be read as limiting the Reports tab to 10 reports. REQ-014 requires a per-person timeline "grouped by year, newest first", and the year headers in region 5 assume the full list. If it is built as written, a person who browses instead of searching cannot reach older reports. State that the Reports tab always shows the full year-grouped timeline, and that "latest 10" applies only to a suggestion list shown while the search field is focused and empty (if that list is kept at all). Hurts: the 70-year-old, who browses rather than searches.

### Non-blocking
2. **Mobile, DF-3 screens table.** It gives the main action as "See on report (first value)", while the body says "Check values" (for confirmers) or "Open file" (otherwise). Make the table match the body.
3. **Both platforms, DF-3 Move to Trash.** "This differs from STORY-081 AC-1, which asks for a confirmation every time" is out of date: STORY-081 AC-1 now asks no confirmation when the person can restore. Remove the note. The one-confirm exception for someone who cannot restore is approved (NAVIGATION rule 3). It depends on DISCOVERY_SUMMARY D11, and both outcomes are workable.
4. **Web, search if D5 is declined.** The web would have no search at all, so REQ-012 ("'thyroid' finds a scanned 2016 report") would not be met on the web. The alternative is workable as UI but leaves a requirement gap. Say so in the D5 decision text, so the owner sees the cost.
5. **Both platforms, DF-2 "Label" (DISCOVERY_SUMMARY D15).** It is hidden until defined. Workable under both options. With "system labels only", "Handwritten" is the first label, and the chip and filter wording are already drawn.
6. **Web, filter state not in the URL, and search words not in the URL.** Approved for privacy, and the trade-off (no bookmarks) is acceptable for this family.
7. **Web, 1280 persistent filter panel with a live count.** Approved. It is not used in Calm (dialog only), which is correct.
8. **Both platforms, Insurance (REQ-021).** "Insurance policy" is a type in the filter, which meets "filterable like other documents". The policy fields (TPA, renewal) are in secondary-screens SC-3.

## Consistency check
The names ("Reports", never "documents"), the keys, the chip wording ("Remove", "Clear all"), and the row content and order match. The web table at 768 and up and the stacked rows at 200% are approved, with the screen-reader check that family-setup asks for.

## Accessibility check
The search label is always visible, chips are 48 dp, wrap, and are announced with "remove filter", year headers are headings, the page image has alt text, the row highlight uses a frame plus a label, zoom has buttons, and sticky headings never hide focus (2.4.11). Pass.

---

## Re-review, 19 Dec 2026 (second pass, after the designers' revisions)

### New verdict: APPROVE (0 blocking; earlier finding 1 resolved; 1 new non-blocking)

- **Finding 1 (latest 10 vs timeline): resolved.** Both specs now say the Reports tab always shows the full year-grouped timeline (REQ-014), paged, with a year jumper and a count in words. "Latest 10" is limited to the suggestion panel under a focused, empty search field. Re-walk: the 70-year-old taps "Go to year", then "2016": two taps, no searching needed. Pass.
- New, non-blocking:
  - N1. The names and paging differ by platform. Mobile has "Show older reports", "Go to year" and pages by year ("Showing 2026 to 2022. 31 older reports"). The web has "Show more reports", "Jump to year" and pages by 50 ("Showing 50 of 212 reports"). Use one button name and one jumper name on both, so a family member helping by phone uses the same words. The paging unit may differ by platform.
- Findings 2 to 8 stand as non-blocking.
