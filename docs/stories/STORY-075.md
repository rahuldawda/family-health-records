# STORY-075: Accessible tokens and shared components - contrast, 48 dp targets, large text

- **Role:** older users, low-vision users, screen-reader users.
- **Goal:** the shared UI kit is accessible by default so every screen inherits it.
- **Reason:** REQ-028 ("large text, high contrast, screen reader labels, 48 dp targets").
- **Linked:** REQ-028
- **Size:** one PR (checks in `packages/ui` on tokens and base components).

## Acceptance criteria (unit: `packages/ui/test/STORY-075.a11y-tokens.test.ts` and `packages/ui/test/STORY-075.a11y-components.test.tsx`)
1. **Given** every text/background token pair declared in the tokens file, **then** normal text pairs reach at least 4.5:1 and large text pairs at least 3:1 (WCAG 2.2 SC 1.4.3); the test fails on any new pair below that.
2. **Given** the system asks for more contrast (Android high-contrast text setting; web `prefers-contrast: more`), **then** the app switches to the high-contrast token set, and every pair in that set meets the ratio that `docs/design/tokens.md` sets for it (target set by mobile-designer, not by this story).
3. **Given** every interactive base component (Button, IconButton, Tab, Chip, ListItem, Checkbox, TextField), **then** its minimum touch target is 48 x 48 dp on mobile and at least 24 x 24 CSS px on web (WCAG 2.2 SC 2.5.8), asserted from rendered layout.
4. **Given** an interactive base component rendered without an accessible label, **then** it throws in development and the test fails.
5. **Given** font scale 2.0, **then** base components grow their height and wrap text instead of truncating.
6. **Given** web components, **then** each has a visible focus indicator (SC 2.4.7) and is reachable by keyboard.

## Edge cases
- Empty / error / offline / permissions: not applicable to tokens.
- Older user (Calm Mode): Calm Mode uses the same tokens with a larger base type size.
- Doctor: Doctor Mode uses the large type scale.

## Out of scope
- Screen-level audits (STORY-076, STORY-077).
