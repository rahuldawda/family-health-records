# Design review: secondary screens, placement level (Trash, Medicines, Insurance, Activity, Settings rows)

Reviewer: design-manager. Date: 19 Dec 2026. Slice 0, specs only.
Reviewed: `docs/design/mobile/secondary-screens.md` (SC-1 to SC-5) and the matching web placements in `docs/design/web/calm-mode.md` (More, CM-5),
against NAVIGATION sections 4, 5 and 7, REQ-020, REQ-021, REQ-026 and REQ-031, and DISCOVERY_SUMMARY D11, D16 and D21. These are placement
specs only; each needs a full spec and a fresh review in its own slice.

## Verdict: APPROVE placement (0 blocking, 6 non-blocking). Full specs come back for review.

## Walkthrough: a 70-year-old restoring a report she deleted by mistake (Calm)
1. Right after deleting, the snackbar says "Moved to Trash. Undo" (8 s). If she misses it:
2. Settings, Trash (level 3). A row shows the type, "Deleted by Meera", "Deleted permanently in 29 days", and "Restore".
3. "Restore", then the snackbar "Restored. Undo". Done in three taps, within the Calm depth limit.

## Findings (all non-blocking)
1. **Placement of Medicines and Insurance (NAVIGATION section 4 says "Placement pending design-manager").** My ruling:
   - Medicines: approve the placement on Home (a Standard card) and on the person page. It is not in the Calm tabs.
   - Insurance: approve "Reports filtered by Insurance policy" plus the policy form (SC-3). NAVIGATION section 4 also mentions an "Insurance policies" card on Home, but neither the Home region order (NAVIGATION section 4, calm-mode CM-3) nor SC-3 includes it. Either add it to the Home order or delete it from NAVIGATION. Recommendation: delete it, because Home is already long and the Type filter reaches it.
2. **SC-2 Medicines, REQ-020 "Each medicine links to its prescription".** The prescription link is "optional" in the form. That is workable under DISCOVERY_SUMMARY D16 (manual entry allowed). Show "No prescription linked" in words on such rows, so the gap is visible.
3. **SC-2, dose fields.** "Three number fields morning, afternoon, night". Indian prescriptions often use ½ (for example ½-0-½). The full spec must allow halves and show them as "½", not "0.5".
4. **SC-4 Activity (REQ-026, D21 retention).** The wording is plain ("<Name> opened a report of Asha"). "Former member" for deleted accounts is approved. Retention is pending D21 and both options are workable. Use "Activity", never "audit log" (the glossary).
5. **SC-1 Trash (D11).** Rows the user cannot restore say "Only <uploader> or the owner can restore this". Workable under both D11 options.
6. **SC-5 Sign out.** It acts immediately, with the sub-line "Removes the saved copy from this phone" on Android only (not on the web). Approved; it is the same in calm-mode.

## Consistency check
The web places Family, Activity, Trash, Settings, and Help and about under More in the same order as NAVIGATION. Calm Settings includes Trash on both platforms. All states are listed for each screen at placement level.
