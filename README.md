# Family Health Records (working name)

A private app where a family keeps its medical documents in one place and sees trends over the
years, such as cholesterol. It is built for about 15 family members in India, by invitation only,
on infrastructure that costs nothing a month.

- **Android** app (Expo SDK 58, development builds) and a **web** app (React + Vite). iOS comes later
  from the same code.
- **Documents are read on the device.** No cloud AI ever sees health data.
- **Backend:** Supabase (Mumbai) for sign-in, Postgres with row-level security and Edge Functions.
  Files go to Cloudflare R2, then Backblaze B2. GitHub Actions runs CI, keep-alive, nightly
  encrypted backups and restore tests.
- **Languages:** English now, Hindi in v1.1.

Where the project is: see [docs/STATUS.md](docs/STATUS.md): open PRs in merge order, what each waits for, open owner decisions and known traps.

> **This repository is public.** Never commit real health documents, personal data, keys, tokens or
> `.env` files. Real reports for local testing stay in `private-fixtures/`, which is gitignored.

## Repository layout
| Path | What it holds |
| --- | --- |
| `apps/mobile` | `@fhr/mobile`, the Android app (Expo). Build needs JDK 17 and the Android SDK: see its README |
| `apps/web` | `@fhr/web`, the React + Vite web app (PDF engines: `src/engines/`, two module workers, ADR-010) |
| `packages/core` | `@fhr/core`: domain logic, the marker dictionary (`src/markers/`) and the active-content strip for PDFs (`src/pdf/`, ADR-010) |
| `packages/i18n` | `@fhr/i18n`: message catalogues (`locales/`), the en-XA pseudo-locale and the key checker |
| `packages/ui` | `@fhr/ui`: shared design tokens (shared components come later) |
| `backend/supabase` | `@fhr/backend`: migrations, Edge Functions, pgTAP and integration tests: see its README |
| `ops/` | `@fhr/ops`: the scheduled jobs' scripts (keep-alive, backup, restore test, usage, purge) and the deploy smoke check |
| `e2e/` | Playwright web tests and Maestro Android flows |
| `fixtures/` | Synthetic lab-report fixtures and their generator (never real reports) |
| `scripts/ci/` | CI helpers: affected-only job selection (`changes.mjs`), secret scan, repo hygiene, licence check, 16 KB alignment check, Maestro runner, timing |
| `docs/` | Requirements, decisions, architecture, stories, tests, security, compliance, operations |

## Getting started
You need Node 26 (`.nvmrc`) and pnpm 12.30.1. Node 26 has no corepack, so install pnpm with
`npm i -g pnpm@12.30.1`. Run everything from the repository root:

```sh
pnpm install --frozen-lockfile
pnpm lint            # ESLint, including the rule against hard-coded UI text
pnpm typecheck
pnpm test            # unit tests: no network, no Docker
pnpm --filter @fhr/web dev
```

### Colours
The web colours in `apps/web/src/colours.css` are generated from `packages/ui/src/tokens.ts`. After changing a colour token run `node apps/web/scripts/generate-colours.ts` and commit the result; a unit test fails while the file is stale.

### Building the web app
`pnpm --filter @fhr/web build` is a production build. It needs `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_STORAGE_ORIGINS`: the exact `https` origins of the R2 and B2 storage endpoints (at most two, space separated, no path, port or `*`). They go into the page's content security policy so the data export can download its files, and the build fails with a message if the value is missing or malformed. Where the production value comes from: [docs/OWNER_SETUP.md](docs/OWNER_SETUP.md), section 2 (a repository variable, not a secret). The E2E build (`VITE_E2E_STANDIN=1`, never deployed) takes the local MinIO address instead (`http://127.0.0.1:54991` in CI). `pnpm --filter @fhr/web dev` needs none of these. `VITE_PRIVACY_CONTACT_NAME` and `VITE_PRIVACY_CONTACT_EMAIL` (Android: `EXPO_PUBLIC_PRIVACY_CONTACT_*`) are who runs the app, shown on the Privacy page and in Settings, Your privacy (STORY-109); without them those places say the contact is not set in this build. Release and deploy builds take them from the repository secrets (docs/CI.md). Never write a real name or address into the repository.

In the cloud sandbox (Docker, no KVM) one command runs the database, integration and Chromium e2e tests
without waiting for CI, with the same stack, functions env and stand-in as CI:

```sh
pnpm test:local int                  # Edge Function and ops integration tests (starts a MinIO S3 stand-in too: docs/CI.md)
pnpm test:local web --grep STORY-067 # Chromium e2e, one story (add --keep to leave the stack up, --repeat-each N or -- <playwright args>; each worktree has its own stack and ports)
pnpm test:local unit db int web      # or: all
```

Android, Firefox and WebKit stay CI-only. Details, safety checks and flags: [docs/CI.md](docs/CI.md), "Local fast loop".

The full list is in the "Commands" section of [CLAUDE.md](CLAUDE.md): the database and Edge
Function tests (they need Docker and the Supabase CLI), web e2e in three browsers, and the
Android build and Maestro smoke. CI runs the same commands as eight required checks:
[docs/CI.md](docs/CI.md).

## Documentation
- [docs/PRD.md](docs/PRD.md): requirements (REQ-xxx) and the role permission matrix.
- [docs/OWNER_DECISIONS.md](docs/OWNER_DECISIONS.md): the owner's decisions and open questions.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/adr/](docs/adr/): the design and its decisions.
- [docs/stories/](docs/stories/): user stories and the traceability list. [docs/testing/](docs/testing/): test strategy and release gates.
- [docs/security/](docs/security/), [docs/compliance/](docs/compliance/), [docs/clinical/](docs/clinical/), [docs/design/](docs/design/).
- [docs/OWNER_SETUP.md](docs/OWNER_SETUP.md): the secrets and settings only the owner can set.
- [docs/ops/RESTORE.md](docs/ops/RESTORE.md): how to restore from a backup.

## How the work is done
The project is built by a team of Claude Code agents, led by a main session that follows
[docs/team/TEAM_LEAD.md](docs/team/TEAM_LEAD.md). [CLAUDE.md](CLAUDE.md) holds the rules every agent
follows. Builders, test writers and reviewers also get [docs/team/BUILDER_BRIEF.md](docs/team/BUILDER_BRIEF.md);
the team lead's scripts (applying test amendments, protecting tests, merging `main`, finding stale worktrees) are in
[docs/team/tools/](docs/team/tools/), and open review follow-ups in [docs/team/OPEN_FOLLOWUPS.md](docs/team/OPEN_FOLLOWUPS.md).
- `.claude/agents/` holds the agent definitions. `.claude/agents-parked/` holds iOS agents for later;
  they are outside `.claude/agents/`, so they don't load.
- The qa-lead writes the acceptance tests before any code. Once they are approved, they are listed in
  `.claude/protected-tests.txt` (frozen) or, one file per story, `.claude/protected-tests.d/*.txt`, and only change with the qa-lead's and the team lead's agreement.
- `.claude/settings.json` and `.claude/hooks/` add guardrails. They block `.env` and key files,
  private fixtures, edits to protected tests, secrets in edits, force pushes, pushes to `main`, and
  subagent edits under `.claude/`. They also lint after edits and run the changed tests before a
  coding agent stops. They are guardrails, not a security boundary: CI and the GitHub ruleset on
  `main` are the real gates.
- Work arrives in small pull requests from branches. A pull request merges after review by the
  required agent reviewers, once all eight CI checks are green. `docs/STATUS.md` is updated after each merge batch.

`KICKOFF_PROMPT.md` is the prompt that started the project (slice 0, discovery). It is kept for the record.
