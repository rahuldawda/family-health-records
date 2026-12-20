# ADR-003 addendum: slice 4 leaving and removal (STORY-068, STORY-069)

Status: **Proposed** (draft by backend-engineer, 21 Dec 2026; the team lead accepts) · Migrations: `20261221050000`, `20261221050100` (S4-6), `20261221060000` to `20261221060200` (S4-5).

## Decision
- One move, `app.move_member_to_new_group`: the person's own profile (with its documents, pages and values, by `profile_id`) leaves the family, they own a new group ("My family"), object keys
  are untouched. What they uploaded for others stays; managed profiles they created stay (their `managed_by`, when they have no login, is cleared). The open invites they created expire.
- Removal (STORY-069) and an approved leave (STORY-068) both use it. Errors are fixed words; an integrity violation inside the move is `move_failed`, never a row.
- Deployment caps (security review M6, M7): at most 60 accounts, and a sanity bound of 1000 groups, in `app.deployment_limits()` (team-lead default pending the owner; change them with `create or replace`).
  Triggers on `accounts` and `groups` answer `deployment_full`. A removal must never depend on room for another group. `remove_member` is limited to 10 an hour per owner.
- **D2 (b), team-lead interim default pending the owner:** a group created by a **removal** has `groups.can_invite = false`; a trigger on `invites` refuses with `invite_not_allowed` (403), so a removed
  person cannot use the new group to fill the 60 accounts. An approved voluntary leave keeps `can_invite = true`. **How a removal's group gets unlocked is the owner's later decision; for now it stays locked.**
