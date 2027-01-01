# STORY-129: the Standard look has the text sizes of a regular app

- **Role:** the members of the family who use the app like any other app on their phone.
- **Goal:** Home, a report and a list show as much on one screen as other good apps do; people who want large writing choose Calm.
- **Reason:** the owner, 1 Jan 2027: "even on the android app, only calm mode can have bigger font (don't change anything there). The regular mode should be like a regular app in its font sizing. Don't over optimize for the elderly at the cost of everyone else. The calm exists for them."
- **Linked:** REQ-027; `docs/design/tokens.md` sections 5.2, 6 and 6.1; OD-023 (screens before a look is chosen are Standard); STORY-072 (choosing the look); STORY-073 (Calm shell, large text). The separate compact sizes of the website from 768 px are another task.
- **Release:** v1, web and Android.

## Acceptance criteria
Tests: ui = `packages/ui/test/STORY-129.regular-sizes.test.ts`; web = `apps/web/test/STORY-129.regular-sizes.test.tsx`; Android = `apps/mobile/test/STORY-129.regular-sizes.test.tsx`.
1. **The sizes. Given** the Standard look, or a screen before a look is chosen, **then** text has the sizes of `type` in `packages/ui/src/tokens.ts` (body 15/22, small 13/18, caption 12/16, button 13/18, title 16/22, large title and value 22/28, hero 34/40), nothing is under 12, and all of it follows the phone's or the browser's own text size to 200%. *(ui, web, Android)*
2. **The targets. Given** the smaller text, **then** everything that is pressed is still at least 48 dp high: main buttons and fields 48, list rows and tabs 56. *(ui, Android)*
3. **Calm is unchanged. Given** a person in Calm, **then** every screen has the sizes it had: the Calm scale where there is a Calm design, and where there is none the former Standard sizes (body 18/28, main buttons 56, rows 72). *(ui, web, Android)*
4. **No zoom on an iPhone. Given** the website, **then** the text of a form field is never under 16 px. *(web)*
5. **One place. Given** a later change of the scale, **then** it is made in `tokens.ts` alone: no component writes a text size as a number. *(web, Android)*
6. **Calm is easy to find. Given** the page "How would you like the app to look?", **then** Calm is the first card and its name and sentence have Calm's real size; the Standard card has the Standard size. Opened from Settings by a person in Calm, the page is as it was. *(web, Android)*

## Edge cases
- Text at 200% on a 320 or 360 wide screen: words are not split and nothing is cut, as before (STORY-073). On Android the words of the two look cards go under their picture when there is no room beside it.
- Before the styles arrive on the web, and in the email and print styles: not touched.
- A person in Calm who signs out: the sign-in screens are as they were before this story.

## Out of scope
The font and the colours (a new design is being drawn), the website from 768 px, Doctor Mode, the printed summary.
