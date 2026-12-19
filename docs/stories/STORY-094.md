# STORY-094: mg/dL is the default display unit

- **Role:** a family in India whose reports and doctors use mg/dL; a relative with a report from abroad in mmol/L.
- **Goal:** values are shown in mg/dL by default, with the original value and unit still traceable.
- **Reason:** PRD cross-cutting "mg/dL default"; owner decision (region India).
- **Linked:** XC-mg-dL-default, REQ-009 (unit conversion, other analyst), REQ-015
- **Size:** one PR (display-unit rule in `packages/core`, used by charts and lists).

## Acceptance criteria
1. **Given** a marker whose dictionary entry lists mg/dL as an allowed unit, **when** a value was reported in mmol/L, **then** the display value is the normalised mg/dL value computed with the conversion factor from `docs/clinical/dictionary-v0.json` (cited there), rounded as the dictionary specifies. *(unit: `packages/core/test/STORY-094.display-unit.test.ts`, table-driven from the dictionary, no factors typed into the test)*
2. **Given** the same value, **then** the original value and unit are kept unchanged and shown in the value's details as "Reported as <value> <unit>". *(unit: same file; UI-web: `apps/web/test/STORY-094.reported-as.test.tsx`; UI-mobile: `apps/mobile/test/STORY-094.reported-as.test.tsx`)*
3. **Given** a marker with no mg/dL form (e.g. a count or a percentage), **then** it is shown in its dictionary canonical unit, unchanged. *(unit: same file)*
4. **Given** a trend mixing mg/dL and mmol/L reports, **then** all points are plotted in mg/dL on one axis. *(unit: same file)*
5. **Given** a unit the dictionary cannot convert, **then** the value is shown as reported and goes to review; it is never silently converted. *(unit: same file)*

## Edge cases
- Empty: no values: nothing to convert.
- Error: unknown unit: see criterion 5.
- Offline: conversion is local.
- Permissions: not applicable.
- Older user (Calm Mode): unit always printed next to the number.
- Doctor: Doctor Mode uses the same display unit and "Reported as" details.

## Out of scope
- A user setting to choose mmol/L (not in the PRD).
