# STORY-053: Indian dosing format, medicine entry and list

- **Role:** caregiver entering "Tab X 500 mg 1-0-1 after food"; parent reading the list.
- **Goal:** enter and read medicines with Indian dosing notation and before/after food.
- **Reason:** this is how Indian prescriptions are written; families read them this way.
- **Linked:** REQ-020
- **Size:** one PR (dosing parser and formatter in `packages/core`, entry form and list on mobile and web).

## Acceptance criteria
1. **Given** the strings "1-0-1", "1-1-1", "0-0-1", "1-0-0", "½-0-½", **when** parsed, **then** they become morning/afternoon/night quantities (e.g. 1-0-1 = 1 morning, 0 afternoon, 1 night) and format back to the same string. *(unit: `packages/core/test/STORY-053.dosing.test.ts`)*
2. **Given** strings that are not three dash-separated quantities ("1-0", "a-b-c", "1--1"), **then** parsing returns an error and nothing is saved. *(unit: same file)*
3. **Given** a food timing of before food, after food, or not stated, **then** it is stored as one of those three values and shown in words ("after food"), never as a symbol only. *(unit: same file)*
4. **Given** the entry form, **when** a user with edit rights picks a prescription, types the medicine name and strength, dosing and food timing, **then** the medicine saves linked to that prescription. *(UI-mobile: `apps/mobile/test/STORY-053.medicine-form.test.tsx`; UI-web: `apps/web/test/STORY-053.medicine-form.test.tsx`)*
5. **Given** a profile's medicine list, **when** a user taps a medicine, **then** its prescription document opens at its first page. *(UI-mobile: `e2e/mobile/STORY-053-medicine-links-prescription.yaml`; UI-web: `e2e/web/STORY-053-medicine-links-prescription.spec.ts`)*
6. **Given** the list, **then** each row shows dosing as "1-0-1" plus words ("morning and night, after food") for screen readers and older users. *(UI-mobile, UI-web: form test files above)*

## Edge cases
- Empty: "No medicines recorded" with an "Add from a prescription" action for users with edit rights.
- Error: no prescription on the profile yet: the form says a prescription must be uploaded first.
- Offline: own list readable offline; entry needs a connection.
- Permissions: viewer and member on another profile see the list without add/edit.
- Older user (Calm Mode): list readable at 200% font scale.
- Doctor: list is read-only; no dosing advice or interaction warnings shown.

## Out of scope
- Other abbreviations (OD, BD, TDS, SOS) and free-text instructions beyond the three fields (not covered by OD-016; raise with the team lead if needed).
- Reading handwriting (REQ-011, REQ-202).
