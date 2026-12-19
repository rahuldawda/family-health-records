# STORY-054: Insurance policy records per person

- **Role:** caregiver who keeps the family's health insurance papers.
- **Goal:** store a policy PDF with its TPA details and renewal date for each person covered.
- **Reason:** at hospital admission the TPA phone number and policy number are needed in minutes.
- **Linked:** REQ-021, REQ-005 (type "insurance policy"), REQ-023
- **Size:** one PR (migration for `insurance_policies`, RLS, shared types).

## Acceptance criteria
1. **Given** a document of type "insurance policy" on profile P, **when** an `insurance_policies` row is saved with insurer name, policy number, TPA name, TPA phone, renewal date and that document, **then** it is stored for profile P and reads back unchanged. *(pgTAP: `backend/supabase/tests/STORY-054_insurance_policies.test.sql`)*
2. **Given** one policy covering several family members, **when** it is recorded for each covered profile, **then** each profile has its own row pointing at the same or its own document, and the renewal date is stored per person. *(pgTAP: same file)*
3. **Given** a document that is not of type "insurance policy", **when** used for a policy row, **then** the insert is rejected. *(pgTAP: same file)*
4. **Given** the matrix, **when** each role inserts, updates or trashes a policy row, **then** owner and caregiver succeed on any profile, member only on their own, viewer denied, other groups denied; every group member can select. *(pgTAP: same file; cells in STORY-059/060)*
5. **Given** a renewal date that is not a valid calendar date, **then** validation rejects it. *(unit: `packages/core/test/STORY-054.insurance-policy.test.ts`)*

## Edge cases
- Empty: TPA fields optional; empty ones display "Not recorded".
- Error: policy document trashed: policy row stays, shown with "source deleted" (REQ-032).
- Offline: own-profile policies are part of the offline cache (STORY-079).
- Permissions: as above.
- Older user / Doctor: display in STORY-055.

## Out of scope
- Renewal reminders (REQ-203), claim tracking, reading policy fields automatically from the PDF.
