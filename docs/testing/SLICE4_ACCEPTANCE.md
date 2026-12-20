# Slice 4 acceptance contract (PRs S4-1 to S4-4)

Owner: qa-lead. Written 20 Dec 2026, before any code, from the stories on `s4/stories` (TRACEABILITY "Slice plan") and the approved designs (`docs/design/reviews/slice-4-design.md`). Implementers code against this page; if a test and this page disagree, the test wins and you tell qa-lead. Do not edit, weaken or delete the tests: ask qa-lead and the team lead.

How to run: `.test.ts(x)` need no network and no Docker. pgTAP: `supabase test db` (the files run inside one transaction and roll back; synthetic people only). `.int.test.ts` need the stack, the functions server and the stand-in (CI job `functions`). Playwright: `pnpm e2e:web`. Maestro files are unrun until an emulator is available. Every test name carries its STORY id. Each section below is owned by one PR; only that PR's section is filled on its branch.

## S4-1 Choose Calm or Standard (STORY-072 AC1-6)

**Verified how.** pgTAP ran against a throwaway reference migration on a scratch copy of the real schema (Postgres 17, pgTAP 1.3.3): 29 of 29 pass with it; without it the first failures are "column ui_mode_chosen_at does not exist" and "function set_my_ui_mode does not exist". The core, web and mobile tests were run against throwaway reference modules (all pass) and then without (they fail on "module not found" or "createUiMode is not a function"). The `.int`, Playwright and Maestro files are type-checked only (no functions server or emulator in this run).

**Decisions I made (contract, our design). The team lead can overrule any of them before code is written.**
1. **"Not chosen yet" needs its own column.** `accounts.ui_mode` defaults to `standard`, so it cannot say that nobody has chosen (STORY-072 AC1: no default is selected, the step is shown until a choice is made). New column `accounts.ui_mode_chosen_at timestamptz`, null until the first choice. Existing rows stay null (the app is not live; the family sees CM-1 once).
2. **The write path is an RPC, not an Edge Function:** `public.set_my_ui_mode(p_mode text) returns void`, `SECURITY DEFINER`, empty `search_path`, `EXECUTE` for `authenticated` only. It acts on `auth.uid()` and has no account argument, so "another account's `ui_mode`" (AC6) has no route. Errors: `42501` no signed-in account; `P0001 invalid_ui_mode` for anything but exactly `standard` or `calm` (null, empty, other case, a space, an injected statement). The first call sets `ui_mode_chosen_at = now()`; later calls keep it. `accounts` gets no client INSERT, UPDATE or DELETE privilege.
3. **Core module `packages/core/src/ui-mode.ts`**, exported from the index: `createUiMode(port)` with `state()`, `load()`, `choose(mode)`, `retry()`, `subscribe(fn)`; types `UiMode`, `UiModePort` (`read(): {mode, chosen} | null`, `write(mode): boolean`, a throw counts as a failed save), `UiModeState` (`mode`, `chosen`, `status` loading|ready|error, `sync` saved|pending, `needsSetup`). Applied at once, the last choice wins, only the last pending value is sent on retry, a read error never forces setup, an invalid value throws before anything is sent.
4. **Screens.** `LookChoiceScreen` in both apps: props `variant` ("setup" or "settings"), `selected` (mode or null), `saving?`, `onSelect(mode)`, `onSubmit()`, mobile also `onBack?` (settings variant). Test ids on both: `look-screen` (web root; `data-ui-scale="standard"` in setup), `look-title` (the question), `look-choice-calm` and `look-choice-standard` (web: the radio input; mobile: the pressable with role radio), `look-picture-calm|standard` (no text, no alt or label), `look-selected-calm|standard` (the word "Selected", only on the chosen card), `look-note` (setup only), `look-reason` (only while nothing is chosen; `aria-describedby` of the button on web), `look-submit` ("Continue" in setup, "Save" in settings, "Saving..." and disabled while saving; `aria-disabled` on web), `look-back` (mobile settings only). Strings exactly as `docs/design/*/calm-mode.md` CM-1. Setup: no Skip, no Back, no link, Standard scale (mobile: Continue `min-height` 56, cards at least 120, no 64 and no 22 anywhere); a failed save or offline shows no error text.
5. **Settings.** Row `settings-look` ("How the app looks"; a link to `/settings/look` on web, a button on mobile) with `settings-look-current` ("Calm" or "Standard"). Web `SettingsScreen` gets prop `uiMode`; mobile `SettingsScreen` gets `uiMode` and `onOpenLook`. The Home Settings button keeps its id `settings-open` in both modes (the two-tap path of AC5).
6. **Web applies the look in place** by setting `document.documentElement.dataset.uiMode` to `standard` or `calm`, with no reload; the e2e spec reads it.
7. **Android system Back at CM-1 leaves the app** (design review N3); the next open shows CM-1 again. Covered in the Maestro flow.

**Harness amendment needed (protected files; the team lead lifts the protection).** From this PR on, every account that has not chosen meets CM-1 after FS-1, so existing flows must start past it or press through it. (a) Seeded accounts: set `ui_mode_chosen_at = now()` next to `age_confirmed_at` in `confirmAdultSql` (`e2e/web/support/family.ts`), `confirmAdult` (`backend/supabase/functions/tests/helpers/slice3.ts`), `e2e/support/seed.ts` and `e2e/support/seed-slice3.ts`; not in `rls_fixture.psql` (the pgTAP file for this story needs it null). The statement must tolerate a database without the column, as the age gate does. (b) Flows that join through the screens and then expect Home: after `completeAboutYou` call `chooseLook(page, 'standard')` (new helper in `e2e/web/support/look.ts`): `e2e/web/STORY-065-handover.spec.ts`, `STORY-066-create-invite.spec.ts`, `STORY-067-accept-invite.spec.ts`, `STORY-091-consent.spec.ts`, `STORY-091-keyboard.spec.ts`, `STORY-100-about-you.spec.ts`, `STORY-100-slice3-a11y-matrix.spec.ts`. For Maestro add a subflow `e2e/mobile/subflows/choose-look.yaml` (tap `look-choice-standard`, tap `look-submit`) after `subflows/about-you.yaml` in `STORY-065-handover.yaml`, `STORY-067-accept-invite.yaml`, `STORY-091-consent.yaml`, `STORY-100-about-you.yaml` (the under-18 flows never reach CM-1). I will write the amendment script (as `docs/testing/s3-protected-amendments/amend.mjs` did) once the team lead approves. Until it is applied those specs fail after S4-1 merges: the amendment must land in the same PR.

**New test helper:** `apps/mobile/test/helpers/rn-stub-s4.tsx` is the slice 3 `react-native` stub plus what the CM-1 and Calm shell tests read: `style` passed through (so a test reads min-height and font-size), `selected` to `aria-selected`, `accessibilityHint` to `aria-description`, `numberOfLines` and `allowFontScaling={false}` as data attributes, and `makeReactNativeStub({ fontScale })` for the 200% case. It is a separate file because the approved `rn-stub.tsx` is protected. **A mistake to undo (team lead):** the first commit of this branch also contains an additive edit to the approved `rn-stub.tsx`, made before I noticed it was protected (the guard did not stop it because the path was not in the command). Nothing needs it any more: please restore it with `git checkout 4ea50ca -- apps/mobile/test/helpers/rn-stub.tsx`. I tried to undo it myself and the guard refused, rightly.

| AC | Test |
| --- | --- |
| 1 first screen after FS-1, no default, cannot continue unchosen, Standard scale | web `STORY-072.look-choice.test.tsx`; mobile `STORY-072.calm-mode-toggle.test.tsx`; core `STORY-072.ui-mode-preference.test.ts` (needsSetup); `e2e/web/STORY-072-calm-mode-setup.spec.ts`; `e2e/mobile/STORY-072-calm-mode-setup.yaml`; pgTAP (`ui_mode_chosen_at`) |
| 2 saved on the account and applied at once | core test; pgTAP `STORY-072_ui_mode.test.sql`; `STORY-072.ui-mode.int.test.ts`; web e2e |
| 3 switch without restart, switching back restores | core test (order, one read); web and mobile component tests (Settings variant); web e2e (no reload sentinel, same session) |
| 4 same account on another device | core test; pgTAP (a later session reads it); `.int` (read back); web e2e (second browser) |
| 5 Settings entry within two taps in Calm, in words | web and mobile component tests (row text, Home `settings-open`); Maestro (two taps) |
| 6 other account or other value refused | pgTAP (29 checks: values, injection, privileges, direct update); `.int`; core (client side) |
| edges | failed save, last choice wins: core; offline: web e2e; Android Back: Maestro |

**Protected-list additions for this branch (S4-1):** `backend/supabase/tests/STORY-072_ui_mode.test.sql`; `backend/supabase/functions/tests/STORY-072.ui-mode.int.test.ts`; `packages/core/test/STORY-072.ui-mode-preference.test.ts`; `apps/web/test/STORY-072.look-choice.test.tsx`; `apps/mobile/test/STORY-072.calm-mode-toggle.test.tsx`; `e2e/web/STORY-072-calm-mode-setup.spec.ts`; `e2e/web/support/look.ts`; `e2e/mobile/STORY-072-calm-mode-setup.yaml`; `apps/mobile/test/helpers/rn-stub-s4.tsx`.

## S4-2 The Calm three-tab shell (STORY-073 AC1, 3, 4)

PENDING-S4-2

## S4-3 The documents tables (STORY-057 AC1-4, STORY-059, STORY-058, STORY-092 AC3, STORY-070 AC1)

PENDING-S4-3

## S4-4 Withdraw consent in the app (STORY-101)

PENDING-S4-4
