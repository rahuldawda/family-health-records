# STORY-076: Web app passes axe on every route (WCAG 2.2 AA)

- **Role:** a caregiver using the web app with a screen reader or keyboard only.
- **Goal:** every web screen is free of automatically detectable WCAG 2.2 AA failures.
- **Reason:** REQ-028 "passes ... axe".
- **Linked:** REQ-028
- **Size:** one PR (Playwright + axe check over a route list; CI job).

## Acceptance criteria
1. **Given** the list of web routes in `e2e/web/routes.ts` (every route in the router, checked by a test that fails if a router route is missing from the list), **when** each is loaded with synthetic seed data, **then** axe reports zero violations for the WCAG 2.0/2.1/2.2 A and AA rule tags. *(UI-web: `e2e/web/STORY-076-axe-all-routes.spec.ts`)*
2. **Given** each route also in its empty state and its error state, **then** zero violations. *(UI-web: same file)*
3. **Given** dialogs and menus opened on each route, **then** zero violations while open. *(UI-web: same file)*
4. **Given** Calm Mode on and high-contrast theme on, **then** the same checks pass. *(UI-web: same file)*
5. **Given** a violation, **then** the CI job fails and prints the rule id and selector, never page text (synthetic data anyway). *(UI-web: same file)*

## Edge cases
- Offline: not applicable to web in the MVP.
- Permissions: run once as owner and once as viewer (different controls are shown).
- Older user / Doctor: Doctor Mode route included.

## Out of scope
- Manual screen-reader testing (release gate, qa-lead). axe cannot detect every WCAG failure.
