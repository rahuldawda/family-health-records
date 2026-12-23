# UI contract: emergency card form, where a stopped Save goes and how the form ends (STORY-050, STORY-051)

Owner: mobile-designer. Status: DRAFT for design-manager review, 23 Dec 2026. Before v1. Builds on `fix/emergency-draft-newer-card` @ 12c58131.
Applies to the edit form (EC-3) on web and Android. It is a Standard screen: Calm has no "Edit card", so it has no other look of this form.

**Two faults.** (1) Save is pressed and nothing seems to happen: the reason stands far below. (2) While "This card was changed..." shows, the form ends in "Cancel" only, and Cancel deletes everything typed with no question.

## 1. A Save that does not save takes the person to the reason
Applies to every Save button: `ec-save`, `ec-save-mine`, `ec-save-over`, `ec-save-end`. No new words; messages stay where they are.

| Why it did not save | Focus moves to (and scrolls into view) |
|---|---|
| A check on the phone or from the server (`errors`), or a full list with text still in its box | the **first** problem in form order: blood group; allergy, condition or medicine box; phone; "I have told them" |
| No answer or failure (`ec-save-failed`, `ec-save-unsure`) | the message itself (web `tabindex="-1"`) |
| The card changed again | the notice title, as built |

- The message is next to the field and must be in view with it: scroll so the field's label, the field and the message all show; if they do not fit, the field and message win.
- Pressing again with the same problem moves there again.
- Screen reader: the field is read with its error. Web: the error id is in `aria-describedby` and `aria-invalid="true"` is set (add both for the checkbox with `ec-error-contact` and for a full list box; phone and blood group have them). Android: accessibility focus on the field (blood group: its first radio row) and `announceForAccessibility` of the error text, once.
- Web focuses the input; Android does not open the keyboard.

## 2. The end of the form while the notice shows (`changed`)
The normal form is unchanged (Save, then Cancel). With the notice, one button is added directly above `ec-cancel`:

| Case | Above Cancel | Id |
|---|---|---|
| Only my parts changed | the line `emergency.changedKeepWarn`, then **"Save my changes"** (`emergency.changedSave`), outlined; does what `ec-save-mine` does | `ec-save-end` |
| Both changed the same part | **"Go to the save choices"** (`emergency.toChoices`), outlined. It saves nothing: focus and scroll go to the notice title, where the warning, the new card's parts and "Replace these with mine" are | `ec-to-choices` |

Replacing someone else's words is never offered away from the parts it replaces. Offline: `ec-save-end` is off like the other Save buttons, with "Needs a connection to save" directly under it (`ec-offline-end`).

## 3. Cancel and "Delete what I typed" can be undone
No question is asked (NAVIGATION rule 3, and both emergency-card specs). Both controls act at once, as today; **if something was typed**, the usual snackbar offers to bring it back. "Something typed" = the draft differs from the card it started from, or any list box holds text.

| Element | Id | Words |
|---|---|---|
| snackbar text | `ec-typed-undo` | "What you typed was deleted." (`emergency.typedDeleted`) |
| its button | `ec-typed-undo-button` | "Undo" (`common.undo`), at least 48 dp |

| After | Where the snackbar shows | "Undo" does | Focus after Undo |
|---|---|---|---|
| `ec-cancel` | on the screen the person returns to | opens the form again with everything typed, list boxes included, and the notice if it showed | web: the form's title; Android: accessibility focus on it |
| `ec-discard` | on the form, which now shows the new card | puts the typed draft and the notice back | the notice title |

- Times as tokens section 10 (the same as other Undo snackbars); on the web it pauses while it has hover or focus. It is announced politely; it does not take focus when it appears. After `ec-cancel` focus goes where it goes today; after `ec-discard` the page goes to the top and the form's title (`ec-title`) takes focus (design review of 960bd391).
- Until it goes, the dropped draft is held in memory only. It is forgotten when the snackbar ends, and at once on sign-out, lock, a change of person, or when the person types in the form again or saves (so Undo never overwrites newer typing).
- Nothing typed: no snackbar.
- While "Saving..." shows, and after `ec-save-unsure`, no snackbar shows: the save may already be on the card, so "deleted" could be untrue. Both controls act as today.
- Undo opens the form through the same newer-card check as "Edit card", so a card changed meanwhile brings the "This card was changed..." notice.
- Back (browser, system) is unchanged: it leaves the form and **keeps** what was typed.

## 4. 320x640 at 200% text
One column, full-width buttons of at least 56 (48 dp floor), words wrap, nothing cut, nothing pinned or scrolled sideways. The added end button follows the warning line above it with `space.4`. The snackbar's text wraps above "Undo" and covers no control for good: the page can scroll past it.

## 5. New words (`emergency.json`)
| Key | English |
|---|---|
| `emergency.toChoices` | Go to the save choices |
| `emergency.typedDeleted` | What you typed was deleted. |

## 6. Acceptance (tests first)
1. Notice case B, wrong phone, press `ec-save-over`: focus is on the phone field, nothing is sent. The same for a full list box with text, in the normal form too.
2. A failed save from `ec-save-end`: focus is on `ec-save-failed`.
3. Notice shows: `ec-save-end` or `ec-to-choices` stands above `ec-cancel`; `ec-to-choices` sends nothing.
4. Typed, press Cancel: the form closes at once and `ec-typed-undo` shows; "Undo" brings the form back with everything typed. The same after `ec-discard`. Nothing typed: no snackbar.
