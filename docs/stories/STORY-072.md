# STORY-072: Choose Calm Mode at setup and switch it in settings

- **Role:** a 70-year-old parent, or the caregiver setting up the phone for them.
- **Goal:** pick Calm Mode during setup and change it later in settings.
- **Reason:** "Chosen at setup, switchable in settings" (REQ-027).
- **Linked:** REQ-027
- **Slice:** moved to slice 4 (team lead, 20 Dec 2026), PR S4-1. Until then every screen uses the Standard scale (OD-023). The preference is the existing column `accounts.ui_mode` (`standard` or `calm`, slice 2); clients can read it but have no way to write it yet, so the PR adds a small server path that changes only the caller's own `ui_mode`. Screen CM-1 in `docs/design/mobile/calm-mode.md` and `docs/design/web/calm-mode.md`.
- **Size:** one PR (setup step, settings toggle, per-account preference).

## Acceptance criteria
1. **Given** first launch after joining, **when** setup runs, **then** one step, "Choose a look", has two large choices, "Calm" and "Standard", each with a picture; no default is pre-selected and the user cannot continue without choosing: "Continue" pressed with nothing chosen says "Choose one to continue" (STORY-122 AC14). This step is shown in the Standard scale; the Calm scale (body 22 sp, 64 dp buttons) applies only once Calm is chosen (OD-023). *(UI-mobile: `e2e/mobile/STORY-072-calm-mode-setup.yaml`; UI-web: `e2e/web/STORY-072-calm-mode-setup.spec.ts`)*
2. **Given** a choice, **then** it is saved on the account (server-side preference) and applied immediately. *(integration: `packages/core/test/STORY-072.ui-mode-preference.test.ts`)*
3. **Given** settings, **when** the user switches the mode, **then** the app changes layout without restart or sign-out, and switching back restores the previous layout. *(UI-mobile: `apps/mobile/test/STORY-072.calm-mode-toggle.test.tsx`; UI-web: `apps/web/test/STORY-072.calm-mode-toggle.test.tsx`)*
4. **Given** the same account on another device, **then** the saved mode is used there too. *(integration: same core test file)*
5. **Given** Calm Mode, **then** the settings entry to switch back is reachable in at most two taps from Home and labelled in words. *(UI-mobile: same component test)*

6. **Given** any account, **when** it tries to change another account's `ui_mode`, or to set a value other than `standard` or `calm`, **then** it is refused and nothing changes. *(pgTAP: `backend/supabase/tests/STORY-072_ui_mode.test.sql`)*

## Edge cases
- Empty: not applicable.
- Error: preference save fails: the chosen mode still applies locally and retries later.
- Offline: switching works offline and syncs later.
- Permissions: every role can choose; the owner cannot force it on others.
- Older user: whole story.
- Doctor: Doctor Mode is separate from Calm Mode and is reached from either.

## Out of scope
- Calm Mode for the caregiver managing another person's phone remotely.
