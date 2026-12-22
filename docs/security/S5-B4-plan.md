# S5-B4 plan-stage security requirements: "Whose reports?" person choice

Owner: security-engineer · 21 Dec 2026 · Plan row: `docs/stories/SLICE5_6_PLAN.md` S5-B4 (STORY-058 profile-switcher tests). Read with the UI contract
`docs/design/contracts/S5-B4.md` (team lead decisions of 21 Dec 2026), `docs/design/web/slice5-6-addendum.md` "S5-B4", ADR-006 item 8 and its "Web session
storage" section, the ADR-003 slice 4 addendum (what is health data) and the code on `main` at `5a9b303`.

Every MUST is testable and blocks the merge. Risk: Low (a profile id is not health data; the names it points to are personal data).

## 0. The question asked, and the answer
**May the web keep the chosen profile id in browser storage, and which storage?**
- From a security view it **may**: a profile id is not health data (ADR-003 slice 4 addendum: `profile_id` may appear in the log and in counters), so it
  is not a "record" under OD-007. If it were kept in the browser, the only acceptable store is `sessionStorage`, and it would have to be removed on every
  sign-out path (section 3, option B).
- **But the team lead has already ruled that the choice is stored in the account, on both platforms** (web addendum S5-B4; contract "Decisions already
  closed"). That is the better design for a shared family PC: nothing about the person stays in the browser at all. Security accepts it as option A
  below, and it is what this note requires by default.
- **Clash with the plan row (decision for the team lead):** account storage needs a migration (two stored choices: the person for Home, Trends, Show
  Doctor and the emergency card, and the Reports choice of a person or "Everyone"). The plan row says "Migration: none", and S5-B4 has no timestamp range.
  Options: **A)** give S5-B4 a slot (recommended: `20261222030500`, which is above #92's `20261222030000` and below S5-B5, which then starts at
  `20261222031000`); **B)** keep S5-B4 migration-free and use `sessionStorage` (section 3, option B), which reopens the design ruling.
  Recommendation: **A**.

## 1. Assets and trust boundaries
| Asset | Class | Where it lives |
| --- | --- | --- |
| The chosen profile id (two of them) | not health data; still links an account to a person | the `accounts` row (A) or `sessionStorage` (B) |
| The names and ages of the family's people | personal data | RLS read of `profiles`, in memory only |
| The person whose reports a screen shows | the scope of every later health read | in memory |

Boundaries: browser storage on a shared PC (B1 and B6 in THREAT_MODEL); the client and PostgREST (RLS decides which people exist for the caller); the
`accounts` row, which clients can read (`accounts_select_own`) but not write.

## 2. MUST rules (both options)
1. **RLS is the authority, the stored id is a hint.** On every load the app checks the stored id against the people list the server returned (RLS,
   STORY-058). If the id is absent, the app falls back to the own person (the contract's "gone" rule). A stored id never makes the app request a
   profile's data on its own: every health read still goes through RLS with that id, so a stale id returns nothing.
2. **No name of a person who is no longer listed.** The `person.gone` message never names the person who is gone. Use one nameless string, for
   example "The person you chose is not available any more. Showing you." The contract's "Asha is not available any more" needs the old name, and after a
   reload, a new sign-in or on another device the app could only get that name by storing names or by asking the server for a profile the caller can
   no longer see. Both are forbidden. The design-manager changes the `person.gone` words (this matches the qa-lead's mutant "reveal the old name in
   `whose-gone`"). The message never says why the person is gone (hidden, withdrawn, left, removed), as the contract already requires.
3. **Rows that cannot be chosen are not chosen.** A child waiting for approval and a withdrawn managed adult are listed for the owner and the creator,
   but they are disabled (contract OPEN-2). The server must refuse them as a stored choice too (A, rule 4.3), so a modified client cannot make them the
   default scope.
4. **Nothing else about the person in browser state.** No name, age or profile id in the URL query, the hash, `history.state` or `document.title` on the
   web. A profile id in a path segment is allowed only if a later PR needs it (S5-B9 deep links); it is not needed here. No names in
   `localStorage`, `sessionStorage`, IndexedDB, Cache Storage or cookies.
5. **Android:** with option A nothing is stored on the phone. The sheet is a screen in `SECURE_SCREENS` (FLAG_SECURE), and the S5-0b window check (P-L3)
   covers the sheet. When the lock screen comes first, the sheet is not restored after unlock (contract section 3).
6. **Logs:** at most registered codes (`fhr/log-registry`), never an id, a name or the number of people.

## 3. Storage
### Option A (the ruling): stored in the account (MUST if A)
1. **Migration**, in the slot the team lead assigns, forward-only: two nullable `uuid` columns on `public.accounts`. Either kind is acceptable: plain
   columns with no foreign key (the qa-lead's D1), or `references public.profiles (id) on delete set null` with an index each. Rule 2.1 makes a dangling
   or stale id harmless. A foreign key must never block a profile deletion (STORY-065, STORY-088). The Reports choice also needs to say "Everyone". Use a
   separate boolean or a check that allows exactly one of the two, never a magic uuid. Column names are the backend-engineer's.
2. **Clients still cannot write `accounts`.** The one write path is a function in the pattern of `set_my_ui_mode`
   (`20261220180000_slice4_ui_mode.sql`): `public.set_my_person_choice(...)` (name is the developer's), `security definer`, `set search_path = ''`, acting on
   `auth.uid()` only, with no account id parameter. EXECUTE is revoked from `public` and `anon` and granted to `authenticated`.
3. **Validation in the function**, before any write:
   - the id is a profile in the caller's group that the caller can see (`app.managed_profile_visible`) **and** that has live consent (the consent branch of
     `app.can_write_profile`, without the role part, so a viewer may choose any listed person);
   - otherwise P0001 `not_found`, the same answer for another family's profile, a missing one and a hidden one (no existence oracle);
   - null clears the choice.
   No activity entry (as for `ui_mode`). No name and no id in any error.
4. **Stale choices** (the person left the family, was removed or hidden, or the caller moved group) stay harmless by rule 2.1. The read path is the
   existing own-row SELECT. Do not add a function that returns profile data for the stored id.
5. **Account deletion** removes the row, so it removes the choice too (no extra step).

### Option B (only if the team lead keeps the plan row): `sessionStorage` (MUST if B)
1. Key `fhr.person`, value `{accountId, home, reports}`, ids only. It is read only when `accountId` equals the signed-in account. Never `localStorage`.
2. **Removed on every way out**, in one helper called from the session store's `clear()` (`apps/web/src/session-store.ts`), so that no path can miss it:
   sign-out (`App.tsx:254`), the under-18 exit (`App.tsx:110`), `discardSession` (`App.tsx:169`), account deletion (`App.tsx:352`, `DeleteFlow`
   `onDeleted`), a refused refresh, and the "removed" and consent-closed sign-outs.
3. Android keeps it in memory only (the own person after a restart), not in AsyncStorage.
4. Note: `sessionStorage` lasts for the tab, survives a reload, and browsers may copy it into a duplicated tab or a restored session. That behaviour
   is from memory: it is **UNVERIFIED** today (developer.mozilla.org cannot be reached from this session). The builder checks it on MDN and cites the URL
   and date in the PR. Rule B.2 makes it safe either way.

## 4. Tests the qa-lead writes (names carry STORY-058)
- **UI (both apps, `STORY-058.profile-switcher.test.tsx`):** the list equals the server answer for O, C, M and V (the contract's table). A stored id that
  is absent from the list falls back to the own person and shows `whose-gone`, and the gone person's name (a canary `CANARY-GONE`) is in no rendered
  text. Disabled rows cannot be chosen.
- **pgTAP (option A), `STORY-058_person_choice.test.sql`:** each role sets a visible person (allowed). Each role sets P_O2 (another family), a random
  uuid, and for M and V P_Y and P_K: all give `not_found` with the same message. O and C setting P_Y or P_K (visible to them, consent not live) give
  `not_found`. `anon` has no EXECUTE. A caller cannot change another account's row: there is no parameter for it, and a direct UPDATE of `accounts` gives
  42501. Deleting a profile that is someone's choice still succeeds.
- **e2e web:** after a choice, Playwright reads `localStorage`, `sessionStorage`, IndexedDB, Cache Storage, `document.cookie`, `location.href`,
  `history.state` and `document.title`, and finds no person name. With option A it also finds no profile id. With option B, the id is absent after each
  exit path in B.2 (one test per path; the sign-out, delete and refused-refresh paths at least).
- **Log capture:** the switcher flow, with console spies, shows no name and no uuid.

## 5. What I check at review
- The migration and function against section 3, `search_path = ''`, the revokes, and that the function answers no profile data.
- That the list rendered equals the RLS answer (no client-side "add" of a cached person), the fallback path, and the nameless `person.gone`.
- On the web, every storage write in `apps/web/src/person/**`, and that no person appears in the URL or the title.
- On Android, the sheet is in `SECURE_SCREENS` and nothing is persisted.
