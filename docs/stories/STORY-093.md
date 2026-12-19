# STORY-093: All user-visible strings externalised

- **Role:** a future Hindi translator (v1.1); every developer.
- **Goal:** no user-visible text is hard-coded in components.
- **Reason:** PRD cross-cutting "all strings externalised"; Hindi screens in v1.1 (REQ-102).
- **Linked:** XC-i18n-strings
- **Size:** one PR (`packages/i18n` catalogue, lint rule, CI check).

## Acceptance criteria
1. **Given** a JSX text node or a user-facing prop (`title`, `label`, `placeholder`, `accessibilityLabel`, `alt`, `aria-label`) containing a literal string in `apps/` or `packages/ui`, **then** the lint rule reports an error and CI fails. *(unit: `packages/i18n/test/STORY-093.no-literal-strings.test.ts` running the rule on good and bad samples)*
2. **Given** the English catalogue, **then** every key used in code exists, and every key in the catalogue is used (unused keys fail the check). *(unit: `packages/i18n/test/STORY-093.catalogue-keys.test.ts`)*
3. **Given** strings with values (counts, dates, names), **then** they use placeholders and plural rules, not string concatenation; a sample of plural keys renders "1 page" and "2 pages". *(unit: same file)*
4. **Given** dates and numbers, **then** they are formatted with the locale formatter (en-IN for English), e.g. 19 Dec 2026. *(unit: `packages/i18n/test/STORY-093.formatting.test.ts`)*
5. **Given** a missing key at runtime, **then** the key name is shown in development and the English fallback in production; never a blank. *(unit: same catalogue test file)*

## Edge cases
- Empty / error / offline: catalogues are bundled.
- Permissions: not applicable.
- Older user (Calm Mode): Calm Mode strings have their own keys where wording differs.
- Doctor: Doctor Mode strings included.

## Out of scope
- Hindi translations and Devanagari reading (REQ-102, v1.1). Marker names come from the clinical dictionary, not the UI catalogue.
