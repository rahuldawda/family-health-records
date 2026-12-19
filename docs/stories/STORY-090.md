# STORY-090: Health disclaimer - "not a medical device; consult a doctor"

- **Role:** every user; a doctor reading values on a parent's phone.
- **Goal:** it is always clear the app stores records and does not give medical advice.
- **Reason:** PRD cross-cutting item and principle "no diagnosis, no AI-written medical advice".
- **Linked:** XC-disclaimer (supports REQ-015, REQ-016, REQ-017, REQ-018, REQ-019)
- **Size:** one PR (disclaimer string, onboarding step, footer component used on value screens).

## Acceptance criteria
1. **Given** the string catalogue, **then** it contains one disclaimer string whose English text includes "not a medical device" and "consult a doctor"; exact wording from compliance-reviewer. *(unit: `packages/i18n/test/STORY-090.disclaimer-string.test.ts`)*
2. **Given** first-run setup on mobile and web, **then** the disclaimer is shown on its own step and the user taps "I understand" to continue; the acknowledgement time is stored with the account. *(UI-mobile: `e2e/mobile/STORY-090-disclaimer-onboarding.yaml`; UI-web: `e2e/web/STORY-090-disclaimer-onboarding.spec.ts`)*
3. **Given** any screen that shows lab values (health summary, trends, value review, Doctor Mode, emergency card) and the printable visit summary, **then** the disclaimer footer component is rendered. *(UI-mobile: `apps/mobile/test/STORY-090.disclaimer-footer.test.tsx`; UI-web: `apps/web/test/STORY-090.disclaimer-footer.test.tsx` - each asserts the footer on a list of value screens)*
4. **Given** settings / About on mobile and the web footer, **then** the disclaimer is reachable. *(UI-mobile, UI-web: same component tests)*
5. **Given** the disclaimer footer at 200% font scale, **then** it wraps and stays readable without covering values. *(UI-mobile: same component test)*

## Edge cases
- Empty: footer shows even when a screen has no values yet.
- Error / offline: the string is bundled; no network needed.
- Permissions: all roles.
- Older user (Calm Mode): plain words, same footer.
- Doctor: footer on Doctor Mode screens.

## Out of scope
- Legal review of the wording (compliance-reviewer).
