# STORY-055: Insurance vault screen, filterable like other documents

- **Role:** caregiver looking for a parent's policy at a hospital desk.
- **Goal:** see each person's policies with TPA details and renewal date, and filter them like any document.
- **Reason:** policies must be findable with the same filters as reports, not in a separate silo.
- **Linked:** REQ-021, REQ-013 (filters, owned by the other analyst's stories)
- **Size:** one PR (vault screen on mobile and web, reuse of the document filter component).

## Acceptance criteria
1. **Given** profiles with policies, **when** the user opens Insurance, **then** policies are listed per person with insurer, policy number, TPA name, TPA phone and renewal date. *(UI-mobile: `apps/mobile/test/STORY-055.insurance-vault.test.tsx`; UI-web: `apps/web/test/STORY-055.insurance-vault.test.tsx`)*
2. **Given** the documents list, **when** the filter "document type = insurance policy" is applied, combined with person and year or date range and labels, **then** exactly the matching policy documents are shown and the active filters appear as removable chips. *(UI-web: `e2e/web/STORY-055-insurance-filter.spec.ts`; UI-mobile: `e2e/mobile/STORY-055-insurance-filter.yaml`)*
3. **Given** search, **when** the user searches the insurer name or policy number, **then** the policy document is found. *(integration: `packages/core/test/STORY-055.insurance-search.test.ts`)*
4. **Given** a TPA phone number, **when** tapped on mobile, **then** the dialler opens with it. *(UI-mobile: `apps/mobile/test/STORY-055.insurance-vault.test.tsx`)*
5. **Given** a policy, **when** the user taps "Open policy", **then** its PDF opens. *(UI-mobile: `e2e/mobile/STORY-055-insurance-filter.yaml`)*

## Edge cases
- Empty: "No insurance policies yet" and, for users with upload rights, "Add a report".
- Error: failed load shows retry; no partial list.
- Offline: own policies listed from cache; others show "Available when online".
- Permissions: upload/edit actions hidden for viewer and for member on other profiles.
- Older user (Calm Mode): Insurance is not one of the three Calm Mode tabs; policies are reached through Reports filtered by type.
- Doctor: not shown in Doctor Mode.

## Out of scope
- New filter types beyond REQ-013 (e.g. "renews this month"). Reminders (REQ-203).
