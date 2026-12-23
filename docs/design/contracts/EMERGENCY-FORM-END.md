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

## 3. Cancel asks, only when something would be lost
"Something typed" = the draft differs from the card it started from, or any list box holds text. Nothing typed: Cancel closes at once, as today.
Otherwise the Cancel button is replaced, in place, by this block (no dialog), on web and Android:

| Order | Element | Id | Words |
|---|---|---|---|
| 1 | question, plain body text | `ec-cancel-ask` | "Delete what you typed? It is not saved." (`emergency.cancelAsk`) |
| 2 | outlined button | `ec-cancel-keep` | "Keep editing" (`emergency.keepEditing`) |
| 3 | outlined button, error style with the `!` sign | `ec-cancel-confirm` | "Delete what I typed" (`emergency.changedDiscard`) |

- Focus: web on "Keep editing", which is `aria-describedby` the question; Android accessibility focus on the question, then the two buttons. "Keep editing", or Escape on web, puts Cancel back with focus on it. Typing in any field also puts Cancel back.
- "Delete what I typed" does what Cancel does today (focus as today).
- Back (browser, system) is unchanged: it leaves the form and **keeps** what was typed, so it does not ask.
- `ec-discard` in the notice is unchanged: its words already say what it does.

## 4. 320x640 at 200% text
One column, full-width buttons of at least 56 (48 dp floor), words wrap, nothing cut, nothing pinned or scrolled sideways. When the question opens, scroll so the question and "Keep editing" are in view. The added end button follows the warning line above it with `space.4`; the two buttons of section 3 are `space.4` apart.

## 5. New words (`emergency.json`)
| Key | English |
|---|---|
| `emergency.toChoices` | Go to the save choices |
| `emergency.cancelAsk` | Delete what you typed? It is not saved. |
| `emergency.keepEditing` | Keep editing |

## 6. Acceptance (tests first)
1. Notice case B, wrong phone, press `ec-save-over`: focus is on the phone field, nothing is sent. The same for a full list box with text, in the normal form too.
2. A failed save from `ec-save-end`: focus is on `ec-save-failed`.
3. Notice shows: `ec-save-end` or `ec-to-choices` stands above `ec-cancel`; `ec-to-choices` sends nothing.
4. Typed, press Cancel: the draft is still there and `ec-cancel-ask` shows; "Keep editing" returns; "Delete what I typed" drops it. Nothing typed: Cancel closes at once.
