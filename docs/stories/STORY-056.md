# STORY-056: Separate accounts, profiles and memberships

- **Role:** caregiver whose father has no phone; the system itself.
- **Goal:** keep login accounts, health profiles (people) and family memberships as separate records.
- **Reason:** a person can have records without ever signing in; a login is not a person.
- **Linked:** REQ-022, REQ-024, REQ-023
- **Size:** one PR (migrations for `accounts`, `profiles`, `groups`, `memberships`; pgTAP).

## Acceptance criteria
1. **Given** the schema, **when** a profile is inserted with no linked account, **then** it saves; a profile with `account_id` null is valid. *(pgTAP: `backend/supabase/tests/STORY-056_accounts_profiles_memberships.test.sql`)*
2. **Given** `accounts`, **then** each row is 1:1 with `auth.users` (unique, FK, cascade on auth user deletion handled by STORY-088). *(pgTAP: same file)*
3. **Given** `memberships`, **then** each row has account, group, role in (owner, caregiver, member, viewer) and own profile; any other role value is rejected. *(pgTAP: same file)*
4. **Given** the MVP rule of one group per person, **when** a second membership for the same account is inserted, **then** it is rejected; the schema keeps `group_id` on memberships so more groups can be allowed later (REQ-207) without moving data. *(pgTAP: same file)*
5. **Given** a group, **then** it has exactly one owner membership; inserting a second owner or removing the only owner is rejected. *(pgTAP: same file)* (ownership moves only by the transfer action in STORY-062, OD-010, decided 19 Dec 2026)
6. **Given** a profile, **then** it belongs to exactly one group and an account can be the own profile of at most one membership. *(pgTAP: same file)*

## Edge cases
- Empty: a new group with only its owner and the owner's profile is valid.
- Error: constraint violations return a database error code that the app maps to a plain message (no row data in the message).
- Offline: not applicable (server schema).
- Permissions: RLS for these tables is in STORY-058 and STORY-062.
- Older user / Doctor: not applicable.

## Out of scope
- Membership in more than one group (REQ-207). Profile creation UI (STORY-064).
