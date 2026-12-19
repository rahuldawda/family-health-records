# STORY-050: Emergency card data and editing

- **Role:** caregiver filling in the card for a parent; member filling in their own.
- **Goal:** record blood group, allergies, conditions, medicines and an emergency contact for a profile.
- **Reason:** in an emergency the key facts must be on one screen, not spread across reports.
- **Linked:** REQ-019 (with REQ-023 for who may edit)
- **Size:** one PR (migration for `emergency_cards`, RLS, shared types, edit form on mobile and web).

## Acceptance criteria
1. **Given** a profile with no card, **when** a user with edit rights for that profile saves blood group, allergies, conditions, medicines and one emergency contact (name, relationship, phone), **then** one `emergency_cards` row exists for that profile and reading it back returns the same values. *(integration: `packages/core/test/STORY-050.emergency-card.test.ts`)*
2. **Given** a card exists, **when** it is saved again, **then** the same row is updated (one card per profile) and `updated_at` and `updated_by` change. *(pgTAP: `backend/supabase/tests/STORY-050_emergency_card.test.sql`)*
3. **Given** the matrix "Upload, edit" row, **when** each role tries to insert or update a card, **then** owner and caregiver succeed for any profile, member succeeds only for their own profile, viewer is denied, and every role in another group is denied. *(pgTAP: same file; cells listed in STORY-059)*
4. **Given** every group member may view every profile, **when** any role in the group selects a card, **then** it is returned; a user from another group gets no rows. *(pgTAP: same file)*
5. **Given** blood group is chosen, **when** the value is not one of the fixed list in the shared type (A+, A-, B+, B-, AB+, AB-, O+, O-, "Unknown"), **then** validation rejects it. *(unit: `packages/core/test/STORY-050.emergency-card.test.ts`)*
6. **Given** all fields are empty, **when** the card is saved, **then** it saves and every empty field shows "Not recorded" (never blank, never a guess). *(UI-mobile: `apps/mobile/test/STORY-050.emergency-card-form.test.tsx`; UI-web: `apps/web/test/STORY-050.emergency-card-form.test.tsx`)*
7. **Given** an edit form, **when** rendered, **then** every input has a screen-reader label and targets are at least 48 dp. *(UI-mobile, UI-web: same files)*

## Edge cases
- Empty: no card yet shows "No emergency card yet" plus an "Add" action only for users with edit rights.
- Error: save fails (network) keeps the typed values and shows a retry message; nothing is half-saved.
- Offline: editing needs a connection in the MVP; the form says so and keeps the draft on screen.
- Permissions: viewer and member-on-another-profile see the card read-only, no edit button.
- Older user (Calm Mode): the card is reachable from Home; editing is not part of the Calm Mode tabs.
- Doctor: read-only; see STORY-051 for display.

## Out of scope
- Linking allergies or conditions to source documents (REQ-104, v1.1). Medicines here are typed text, not linked to REQ-020 medicines (OD-016 covers medicines from prescriptions, not the card).
- Lock-screen widget or access without unlocking the app.
