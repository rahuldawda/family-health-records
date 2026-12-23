# STORY-084: Trends and value lists show "source deleted" values with the label

- **Role:** a parent showing a doctor their cholesterol since 2014.
- **Goal:** values from deleted documents still appear in trends, clearly labelled.
- **Reason:** REQ-032 "Trends still show them with the label".
- **Linked:** REQ-032, REQ-015 (trend chart, other analyst), REQ-017
- **Size:** one PR (label in the chart point, tooltip/details and value lists on mobile and web).

## Acceptance criteria
1. **Given** a marker with five confirmed values, one of them `source_deleted`, **when** its trend is shown, **then** all five points are plotted and the deleted-source point carries a visible marker plus the words "source deleted" in its details. *(UI-web: `apps/web/test/STORY-084.source-deleted-trend.test.tsx`; UI-mobile: `apps/mobile/test/STORY-084.source-deleted-trend.test.tsx`)*
2. **Given** that point, **when** tapped, **then** the details show "Source deleted" and no "Open page" link (instead of a broken link). In v1 since 23 Dec 2026, with STORY-114, where such a value can still be corrected (STORY-114 AC11). *(UI-mobile: `e2e/mobile/STORY-084-source-deleted.yaml`; UI-web: `e2e/web/STORY-084-source-deleted.spec.ts`)*
3. **Given** a screen reader, **then** the point's label includes "source deleted". *(UI-web, UI-mobile: component tests above)*
4. **Given** Doctor Mode and the visit summary, **then** the same label is shown. *(UI-web, UI-mobile: component tests above)*
5. **Given** the label is distinct from "unverified" (REQ-015), **then** a point that is both (an `auto_accepted` value whose source was deleted) is drawn as unverified and labelled "Source deleted". *(UI-web, UI-mobile: component tests above)*

## Edge cases
- Empty: a trend whose only values are source deleted still renders.
- Error: not applicable.
- Offline: own cached values show the label.
- Permissions: every role sees the label.
- Older user (Calm Mode): label in words, not only an icon.
- Doctor: see criterion 4.

## Out of scope
- Chart design itself (REQ-015, other analyst).
