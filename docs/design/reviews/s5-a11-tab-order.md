# Ruling: "Yes" within 7 Tab presses at 1280 (S5-A11, VR-2)

Design-manager, 23 Dec 2026. PR #125, STORY-014 AC-1.

**Decision: option (a).** The count starts where focus lands on arrival, the title "Check this value". Back stays where it is.

- A person never starts at the top of the document: arrival puts focus on the title. From there "Yes, it matches" is 6 presses.
- From the top, "Skip to the buttons" is the first stop, so "Yes" is 2 presses that way.
- Moving or removing Back at 1280 would make it differ from every other screen, only to satisfy a count.
- The limit stays 7. No product change. The amendment `amend-a11-tab-start` matches this ruling; the qa-lead still has to accept it.
- Back was missing from both 1280 lists by mistake.

## Exact wording for `docs/design/contracts/S5-A11.md`, section 9
That file is only on the branch of PR #125, so it is changed there. In the VR-2 bullet, replace the text from "Web 1280:" up to and including "Yes is at most 7 Tab presses away." with:

> Web 1280: skip link, Back, `h1` (focus lands here on arrival; it is not a Tab stop), the page region, its four buttons, then the right pane: progress, report line, AI chip, block, Yes, No, More. From the arrival focus on the `h1`, Yes is at most 7 Tab presses away (6 with these controls). The count does not start at the top of the document; from there the skip link reaches Yes in 2 presses (Tab, then Enter).

## Also to change
- `docs/design/web/value-review.md`, "Keyboard flow and focus order": changed with this ruling.
- `docs/testing/s5/S5-A11.md` line 141, "from the start": should read "from the arrival focus on the title" (qa-lead).
