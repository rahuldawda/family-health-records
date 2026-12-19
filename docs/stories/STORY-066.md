# STORY-066: Owner creates an invite link and QR code

- **Role:** owner inviting a sister.
- **Goal:** send an invite link on WhatsApp or show a QR code in person.
- **Reason:** sign-up is invite-only (REQ-034); the link or QR is the only way in.
- **Linked:** REQ-025, REQ-034, REQ-023
- **Size:** one PR (create-invite Edge Function, `invites` table, invite screen on mobile and web).

## Acceptance criteria
1. **Given** the owner, **when** they create an invite choosing a role, **then** the function returns a link carrying a random token of at least 128 bits in the URL fragment (so it never reaches server logs), and the database stores only a hash of the token, the group, the role, `claim_profile_id` (handover only, STORY-065), `created_by`, `expires_at` = created + 7 days, and `used_at` null. *(contract: `backend/supabase/functions/tests/STORY-066.create-invite.test.ts`; pgTAP: `backend/supabase/tests/STORY-066_invites.test.sql`)*
2. **Given** the invite screen, **when** the link is created, **then** the same link is shown as a QR code that decodes to exactly that link, and a "Share" button opens the system share sheet (mobile) or copies it (web). *(UI-mobile: `apps/mobile/test/STORY-066.invite-screen.test.tsx`; UI-web: `apps/web/test/STORY-066.invite-screen.test.tsx`)*
3. **Given** the screen, **then** it shows "Expires on <date>" and "Works once". *(UI-mobile, UI-web: same files)*
4. **Given** a caregiver, member or viewer, **then** creating an invite is denied (STORY-062 cells 2-4). *(contract: same file)*
5. **Given** the owner lists invites, **then** unused, unexpired invites are shown with their role and expiry date; used or expired ones are not listed as open. *(contract: same file)*
6. **Given** the function logs, **then** no token or token hash appears in them. *(contract: same file)*

## Edge cases
- Empty: no open invites: "No open invites".
- Error: creation fails: no link shown, retry offered.
- Offline: needs a connection; the screen says so.
- Permissions: invite menu only for the owner.
- Older user (Calm Mode): not in Calm Mode.
- Doctor: not applicable.

## Out of scope
- Sending the invite by email or SMS from our servers.
- Cancelling an open invite before it expires (not in the PRD; raise with the owner if wanted).
