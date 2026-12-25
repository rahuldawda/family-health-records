# STORY-066: Owner creates an invite link and QR code

- **Role:** owner inviting a sister.
- **Goal:** send an invite link on WhatsApp or show a QR code in person.
- **Reason:** sign-up is invite-only (REQ-034); the link or QR is the only way in.
- **Linked:** REQ-025, REQ-034, REQ-023 (matrix cells for "Invite", moved here from STORY-062 by A9), XC-parental-consent (CONSENT.md 4.2)
- **Slice:** 3, PR 2, with STORY-062 (team lead, 20 Dec 2026). Slice 2 built the `invites` table and the redeem side; slice 2 seeds invites by SQL.
- **Size:** one PR (`create-invite` and list-invites Edge Functions, SI-7 to SI-9 on mobile and web).

## Acceptance criteria
1. **Given** the owner, **when** they create an invite choosing a role, **then** the function returns a link `<web origin>/join#t=<token>`: the token is 256 random bits as 43 base64url characters (the `parseInviteLink` contract from slice 2) and travels only in the URL fragment, so it never reaches server logs. The database stores only the SHA-256 of the token, the group, the role, `claim_profile_id` (handover only, STORY-065), `created_by`, `expires_at` = created + 7 days, and `used_at` null. *(contract: `backend/supabase/functions/tests/STORY-066.create-invite.int.test.ts`; pgTAP: `backend/supabase/tests/STORY-066_invites.test.sql`)*
2. **Given** the invite screen, **when** the link is created, **then** the same link is shown as a QR code that decodes to exactly that link, and a "Share" button opens the system share sheet (mobile) or copies the link (web). *(UI-mobile: `apps/mobile/test/STORY-066.invite-screen.test.tsx`; UI-web: `apps/web/test/STORY-066.invite-screen.test.tsx`)*
3. **Given** the screen, **then** it shows "Expires on <date>" and "Works once". *(UI-mobile, UI-web: same files)*
4. **Given** a create request with role `owner`, **then** it is refused and no row is written. Owner invites exist only through the bootstrap script (SLICE2_ACCEPTANCE section 11, L6). *(contract: same file)*
5. **Given** the owner lists invites, **then** unused, unexpired invites are shown with their role, who they are for (name or "New person") and the expiry date. Used or expired ones are not listed as open. An invite marked used with the reason `under_18` (STORY-100 AC8) is shown as "This person could not join. They must be 18 or older. You can add them as a child instead." *(contract: same file; UI-mobile, UI-web: same screen files)*
6. **Given** the function logs, **then** no token or token hash appears in them. *(contract: same file)*
7. **Age confirmation (A4 option C; CONSENT.md 4.2). Given** SI-7, **then** "Create invite" stays disabled until the owner confirms that the person is 18 or older, and the server refuses a create request without that confirmation (no row written). The invite also says "This invite is for someone 18 or older." on SI-2 and in the Android share text. That line is notice only; the owner's confirmation on SI-7 remains the control (compliance, 20 Dec 2026). *(contract: same file; UI-mobile, UI-web: same screen files, with the Android share text checked in `apps/mobile/test/STORY-066.invite-screen.test.tsx`; the SI-2 line is asserted in the join-screen tests, file chosen by the qa-lead because the STORY-067 e2e files are protected)*

### Matrix cells: Invite (moved from STORY-062 by A9)
pgTAP on direct table access: `backend/supabase/tests/STORY-066_invites.test.sql`. Contract tests on the functions: `backend/supabase/functions/tests/STORY-066.create-invite.int.test.ts`. Fixture: STORY-058.
| # | Cell | Expected |
| --- | --- | --- |
| 8 | Invite - Owner | allowed |
| 9 | Invite - Caregiver | denied (403, no invite row) |
| 10 | Invite - Member | denied (403, no invite row) |
| 11 | Invite - Viewer | denied (403, no invite row) |
| 12 | Invite - cross-group: O invites into G2; C, M, V invite into G2; O2 invites into G1 | denied with 404, no row |
| 13 | Read invites | only O can list G1 invites, through the function; C, M and V get 403. No client role can select, insert, update or delete `invites` directly (slice 2 privileges, re-asserted). Token hashes are never returned to any client |
| 14 | Audit | every created invite writes one `invite` entry holding ids only: actor, group, invite id (STORY-070 AC12) |

## Edge cases
- Empty: no open invites: "No open invites".
- Error: creation fails: no link shown, retry offered.
- Offline: needs a connection; the screen says so.
- Permissions: the invite menu is shown only to the owner. A non-owner who reaches the screen by a stale link sees "Only the owner can invite people".
- Older user (Calm Mode): not in Calm Mode; the owner switches to Standard to invite.
- Doctor: not applicable.

## Out of scope
- Sending the invite by email or SMS from our servers.
- Revoking or cancelling an open invite before it expires. This is an owner question, asked by the team lead on 20 Dec 2026; it stays out of scope until the owner answers.
- The in-app QR scanner on the joining side (STORY-067 AC10, v1.1 part; OD-042, owner, 25 Dec 2026). In v1 the phone's own camera app reads the code.
