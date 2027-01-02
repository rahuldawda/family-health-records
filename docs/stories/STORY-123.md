# STORY-123: The app knows the tests of a usual check-up

- **Role:** a caregiver who uploads a family member's yearly health check-up.
- **Goal:** each test on the report is recognised by its printed name, and a value the app could not read can be typed in, because its test is in the list.
- **Reason:** the first use with a real check-up, 1 Jan 2027: most printed names were unknown, and creatine kinase was not in the list, so its value could not be added.
- **Linked:** `docs/clinical/DICTIONARY_NOTES.md` ("STORY-123"), `range-scale-mismatch.md`, `unitless-markers.md`; STORY-016 (dictionary), 017 (LOINC), 026 and 108 (units, possible ranges).
- **Slice:** 5. **Release:** v1, web and Android (data only, the same file for both).
- **Size:** one PR. The more flexible reading of labels and layouts is separate work in `packages/core/src/extraction/`.

## Acceptance criteria
Tests: unit = `packages/core/test/STORY-123.dictionary-growth.test.ts`; golden = `packages/core/test/golden/STORY-123.checkup.test.ts` with `fixtures/checkup/` (made up, generator `fixtures/generator/checkup.mjs`).
1. **Known names. Given** the tests Indian check-ups commonly print, in usual spellings and units, **then** each name gives its own test. *(unit)*
2. **Nothing old changes. Given** every name the 56-entry dictionary knew, with 10 units and in 8 places, **then** the answer is the same as before. *(unit, frozen answers)*
3. **Two tests, one name. Given** a name that two tests print, **then** the unit or the section decides; with neither, no test is chosen. All 57 names are tried in both readings. *(unit: `STORY-123.shared-and-held.test.ts`)*
4. **Nothing invented. Given** a test without a sourced LOINC code, conversion or possible range, **then** the field is left out and the entry says so; the test is still recognised, and its value is not accepted on its name and unit alone. The 47 added tests without a unit are not either. *(unit, and the file above)*
   A row with a name nobody knows stays unknown on Android and on the web. *(Android: `STORY-123.android-unknown-row.test.ts`)*
5. **A whole report. Given** the made-up report of 86 rows, **then** the names alone give 29 tests with the old dictionary and 84 with the new one, and all 86 with the headings they stand under; the reader gives no row the code of another test. *(golden)*
6. **Ordinary tests do not wait for their kind. Given** GGT, ESR, MCH, MCHC or an absolute neutrophil or lymphocyte count in digital text, with its own name and unit, **then** it is no longer held as a look-alike; with a neighbour's unit, without a unit, or on a scan it waits. BUN and the estimated average glucose stay in the tier: without a printed range they wait. *(unit: `STORY-123.tiers-and-groups.test.ts`)*
7. **Trends groups. Given** an added test, **then** it stands in the group it fits, old or new; only the tumour markers and six that fit none stand under "Other tests". *(unit: the same file)*

## Edge cases
- Empty: a row with a name and no value gives no result, as before.
- Error: an unknown unit is never converted; the value waits.
- Offline: the list is part of the app.
- Permissions: unchanged.
- Older user: a longer list of tests to choose from when typing in a value; the picker already shows only what matches the typed words, at most 30.

## Notes for the builders
- **Protected tests.** Six of them fixed the old size, an unknown row that is known now, a look-alike that is an ordinary test now, or a time limit. Amendment, agreed by the qa-lead and applied: `docs/testing/s5-protected-amendments/amend-s123-dictionary-growth.mjs`.
- The specific gravity range of fx12 and the share of accepted rows (STORY-013) were fixed in the reader with STORY-124.
- A result in words cannot be typed in yet (the form wants a number), and the words in `text_values` are not read yet.
- Trends: 113 added tests stand under seven new groups (DICTIONARY_NOTES.md, "Trends groups"); 14 stay under "Other tests", the 8 tumour markers among them on purpose.
- The six tests that left the look-alike tier can now show on Home under "Out of range", like every other core test.

## Out of scope
Checking many values at once. Reading the layout, the printed-range rule and BUN's own rule are STORY-124.
