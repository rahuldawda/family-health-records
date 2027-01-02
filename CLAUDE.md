# Family Health Records (working name)

A private app where a family stores its medical documents and sees trends such as cholesterol
over the years. Android APK and React + Vite web app now; iOS later from the same code.
About 15 family members in India, invite-only. Infrastructure budget: strictly $0 a month.

## Where things are (read only what your task needs)
- `docs/PRD.md`: requirements (REQ-xxx) and the role permission matrix.
- `docs/OWNER_DECISIONS.md`: the owner's decisions, which are fixed, and open questions.
- `docs/ARCHITECTURE.md`, `docs/adr/`: design and decisions. The team lead owns them; specialists draft ADRs.
- `docs/stories/`, `docs/design/`, `docs/testing/`, `docs/security/`, `docs/compliance/`,
  `docs/clinical/`, `docs/architecture/`, `docs/CI.md`: each owned by the agent that writes it.
- `docs/design/DESIGN_EXPECTATIONS.md`: the owner's design expectations. Read it before you design, build, test or review any screen.
- `docs/STATUS.md`: what is done, with test evidence.

## Rules for everyone
- The repository is PUBLIC. Never commit real health documents, personal data, keys, tokens or
  `.env` files. Real reports for local testing stay in `private-fixtures/` (gitignored, read-only).
- No health data in logs, errors, analytics, crash reports, snapshots, PR text or issues.
- No cloud AI on health data. No third-party analytics or advertising SDKs. No paid services.
- Never create accounts, type credentials, change account settings or publish a release.
- Never invent an API, version, limit, price, policy or medical fact. Numbers and policies in
  these docs were checked on 19 Dec 2026 and can go stale: re-check the official source before
  relying on one, and cite URL and date in the PR or ADR. If you can't verify it, say so.
- Done means: acceptance criteria met; the story ID (STORY-xxx) is in the test names; QA's
  acceptance tests pass unchanged; CI is green; the PR pastes the commands you ran and their
  real output; README.md is updated when setup, layout or commands change. Small PRs,
  conventional commits, no direct pushes to `main`.

## Working on shared branches (several agents push to the same branches)
- Start each task from a fresh fetch (`git fetch origin <branch>`); work in your own worktree.
  Never commit from a checkout you haven't updated: stale checkouts have silently reverted other work.
- Commit only the files you changed, by name (never `git add -A` or `commit -a`). Before every push,
  `git diff --stat origin/<branch>..HEAD` must list only your files. Never force-push; bring main
  in by merge, not rebase.
- Protected tests (`.claude/protected-tests.txt`, `.claude/protected-tests.d/`) change only through an
  amendment script in `docs/testing/s5-protected-amendments/` (with `--check`), pushed unapplied. The
  team lead applies it. A wait, scroll or test-data fix is fast path; a changed assertion needs the qa-lead.
  Fix the product, not the test, unless the test is wrong.
- A migration still on an open branch can be edited in place, and an existing local stack won't
  re-apply it: re-run with `pnpm test:local <part> --fresh-stack` before reporting a database failure.
- Android flows (Maestro) run only in CI, not in a cloud session. Before the first CI run, read your
  flows for 320x640, 200% font and Calm: `scrollUntilVisible` before anything that may be off screen
  (both directions), and never `hideKeyboard` on upload screens (it sends Back, which cancels the upload).
- Report a CI failure with its job id, the first failing step or test, and the exact error line.

## If you are a subagent
You can't ask the owner questions and you don't delegate further. If something blocks you,
finish everything that isn't blocked, then put the question, the options and your
recommendation at the top of your final report for the team lead.
Keep your final message to at most 10 lines (Result, Decision needed, SHAs, Tests, Not run, Report path); write the full
report to `<scratchpad>/reports/<role>-<task>.md` (the team lead names the folder in the brief). Template: docs/team/TEAM_LEAD.md, "Report template".

## Commands
Node 26 (`.nvmrc`) and pnpm 12.30.1 (`npm i -g pnpm@12.30.1`; Node 26 has no corepack). Run from the
repo root. CI runs the same commands (docs/CI.md).
- Install: `pnpm install --frozen-lockfile`
- Lint (ESLint, incl. the no-literal-strings i18n rule): `pnpm lint`; i18n keys: `node packages/i18n/src/check-keys.ts`
- Type check: `pnpm typecheck`
- Unit tests (no network, no Docker): `pnpm test`; only what changed since `origin/main`: `pnpm test:changed`
- Golden tests: `pnpm test:golden`
- Web: `pnpm --filter @fhr/web dev`; e2e (builds, then Chromium, Firefox, WebKit): `pnpm e2e:web`
- Local fast loop (own stack, one suite or a `--grep`): `pnpm test:local <part> [--grep <text>] [--fresh-stack]` (docs/CI.md)
- Database (needs Docker): `supabase start --workdir backend`, then `pnpm db:test` (pgTAP);
  Edge Function and ops integration tests: `pnpm test:int` (needs `supabase functions serve`, see
  backend/supabase/README.md)
- Android (needs JDK 17 and the Android SDK, see apps/mobile/README.md): `pnpm --filter @fhr/mobile exec expo run:android`;
  Maestro smoke on a running emulator: `pnpm e2e:mobile`
- Ops scripts run with plain Node: `node ops/<script>.ts` (see docs/CI.md, "Scheduled operations")
