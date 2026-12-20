# STORY-056: Separate accounts, profiles and memberships

- **Role:** caregiver whose father has no phone; the system itself.
- **Goal:** keep login accounts, health profiles (people) and family memberships as separate records.
- **Reason:** a person can have records without ever signing in; a login is not a person.
- **Linked:** REQ-022, REQ-024, REQ-023
- **Slice:** 3, PR 1 (team lead, 20 Dec 2026). Slice 2 created the tables (`20261219130000_slice2_accounts_invites_consent.sql`); this story adds the full schema tests and the slice 3 columns in a **new, forward-only migration**. The slice 2 migrations are not edited.
- **Size:** one PR (one new migration; pgTAP).

## Acceptance criteria
1. **Given** the schema, **when** a profile is inserted with no linked account, **then** it saves; a profile with `account_id` null is valid. *(pgTAP: `backend/supabase/tests/STORY-056_accounts_profiles_memberships.test.sql`)*
2. **Given** `accounts`, **then** each row is 1:1 with `auth.users`: the primary key is the auth user id, with a foreign key `on delete cascade`. What account deletion removes is STORY-088. *(pgTAP: same file)*
3. **Given** `memberships`, **then** each row has account, group, role in (owner, caregiver, member, viewer) and own profile; any other role value is rejected. *(pgTAP: same file)*
4. **Given** the MVP rule of one group per person, **when** a second membership for the same account is inserted, **then** it is rejected; the schema keeps `group_id` on memberships so more groups can be allowed later (REQ-207) without moving data. *(pgTAP: same file)*
5. **Given** a group, **then** it has at most one owner membership: inserting a second owner is rejected, and no client role can delete or demote the owner. Ownership moves only through the transfer action in STORY-062 (OD-010). *(pgTAP: same file)*
6. **Given** a profile, **then** it belongs to exactly one group, and an account is the own profile of at most one membership. *(pgTAP: same file)*
7. **Data minimisation (compliance, 20 Dec 2026). Given** `profiles`, **then** its only personal fields are `full_name`, `date_of_birth` and `relationship`. `relationship` is set only on a profile without an account (the managed-person form, STORY-064) and is one of parent, spouse or partner, child, sibling, grandparent, other. A column-list test fails if any other column exists. Besides those three, the list holds `id`, `group_id`, `account_id`, `managed_by`, and the child-approval columns that the ADR-003 addition names (backend-engineer, A5). *(pgTAP: same file)* The slice 3 migration drops the slice 2 column `profiles.sex`, which was never written (S3-Q4, team lead, 20 Dec 2026); the column-list test pins that it is gone.
8. **Given** `date_of_birth`, **then** a date in the future is rejected. *(pgTAP: same file)* The under-18 rules are in STORY-100 (accounts) and STORY-092 (child profiles).
9. **Given** the new migration, **then** the existing `STORY-058_rls_all_tables.test.sql` still passes unchanged: RLS is enabled and forced on every new table, and no client role owns a table. *(pgTAP: existing file)*

## Edge cases
- Empty: a new group with only its owner and the owner's profile is valid.
- Error: constraint violations return a database error code that the app maps to a plain message (no row data in the message).
- Offline: not applicable (server schema).
- Permissions: RLS for these tables is in STORY-058, STORY-062, STORY-064 and STORY-100.
- Older user / Doctor: not applicable.

## Out of scope
- Membership in more than one group (REQ-207). Profile creation UI (STORY-064).
- Sex or any other identifier on a profile. Compliance: collect only name and date of birth, plus relationship in the managed form. The visit-summary identifiers are still pending A-Q15.
