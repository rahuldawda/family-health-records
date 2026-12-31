# ADR-001: Monorepo layout and tool versions

Status: Accepted (owner approved discovery, 19 Dec 2026) · Date: 19 Dec 2026 · Owner: team lead

## Context
The owner fixed a TypeScript monorepo with Expo (React Native), React + Vite and a shared core
(docs/OWNER_DECISIONS.md, "Tech stack"). Android ships now; iOS must stay buildable from the same
code later (REQ-209). CI must finish in under 20 minutes per PR on free runners
(.claude/agents/devops-release.md), and every tool must be free.

## Decision

### Layout
pnpm workspaces with Turborepo for cached, dependency-ordered tasks. The folders are listed in
docs/ARCHITECTURE.md §3. Packages: `@fhr/core`, `@fhr/ui`, `@fhr/i18n`; apps: `@fhr/mobile`,
`@fhr/web`. `backend/supabase` is a workspace member only for its test scripts.

Reasons: pnpm's strict `node_modules` stops an app from using a package it did not declare,
and Expo supports pnpm monorepos (to be confirmed in slice 1 against
https://docs.expo.dev/guides/monorepos/). Turborepo's task cache keeps PR CI under the
budget by skipping unchanged packages. Nx was not chosen because it adds plugins and
generators we do not need for five packages.

### Root scripts (filled in by the team lead in slice 1)
`install` (`pnpm install --frozen-lockfile`), `dev`, `lint`, `typecheck`, `test`,
`test:changed` (Turborepo `--filter=...[origin/main]`), `e2e:web`, `e2e:mobile`, `db:test`.

### Versions to pin in slice 1
Every version below was read on 19 Dec 2026. Slice 1 pins exact versions in `package.json`
and `pnpm-lock.yaml`, and a `packageManager` field pins pnpm. Use the newest patch on that day,
in the same minor.

| Tool | Version found | Source |
| --- | --- | --- |
| Node.js | 26.x Active LTS (26.15.1; LTS since 28 Oct 2026) | https://raw.githubusercontent.com/nodejs/Release/main/schedule.json, https://nodejs.org/en/about/previous-releases |
| pnpm | 12.30.1 | https://registry.npmjs.org/pnpm/latest |
| Turborepo | 2.11.17 | https://registry.npmjs.org/turbo/latest |
| TypeScript | 7.1.2 | https://registry.npmjs.org/typescript/latest |
| Expo SDK | 58 (`expo` 58.1.4); React Native 0.88; React 19.3.0; min Node 22.13 | https://docs.expo.dev/versions/latest/ |
| Expo Router | 58.1.1 | https://registry.npmjs.org/expo-router/latest |
| React (web) | 19.3.x. React 19.3.1 is the latest, but the web app pins the same minor as Expo SDK 58 (19.3.0), so `packages/ui` has one React | https://registry.npmjs.org/react/latest |
| Vite | 8.4.4 (Node ^20.19 or >=22.12) | https://registry.npmjs.org/vite/latest |
| Vitest | 5.1.2 (Node ^22.12, ^24 or >=26) | https://registry.npmjs.org/vitest/latest |
| Supabase CLI | 3.7.0; 3.8.0 since 31 Dec 2026 | https://registry.npmjs.org/supabase/latest |
| supabase-js | 2.120.1 | https://registry.npmjs.org/@supabase/supabase-js/latest |
| pgTAP | via `supabase test db` (CLI 1.11.4 or later) | https://supabase.com/docs/guides/database/testing |
| Playwright | 1.66.1 | https://registry.npmjs.org/@playwright/test/latest |
| Maestro CLI | 2.14.0 (released 14 Dec 2026) | https://api.github.com/repos/mobile-dev-inc/maestro/releases/latest |
| i18next / react-i18next | 27.2.15 / 18.0.3 | https://registry.npmjs.org/i18next/latest, https://registry.npmjs.org/react-i18next/latest |
| age (backup encryption) | 1.4.0 (released 1 Dec 2026); Ubuntu package `age` | https://github.com/FiloSottile/age |
| GitHub Actions | `actions/checkout` v7.0.1, `actions/setup-node` v7.2.0, `pnpm/action-setup` v6.1.1, `ReactiveCircus/android-emulator-runner` v2.38.0. Pin each to its commit SHA | the GitHub releases API for each repository |

Not verified on 19 Dec 2026, so slice 1 checks these before relying on them:
- the Postgres major version of a new Supabase project;
- the Deno version of Edge Functions;
- whether `eas build --local` is needed (the local Gradle path in ADR-002 avoids it);
- whether Maestro is officially supported on GitHub-hosted emulators.

A search result also showed docs for Expo SDK 59. If SDK 59 is stable when slice 1 starts, the
team lead re-runs this check and records the result here.

### TypeScript 7
TypeScript 7 is the native-compiler line. Slice 1 runs a type check of a hello-world screen
in Expo, Vite and Vitest under 7.1. If any tool in the chain rejects it, we pin the newest
5.x/6.x that all of them accept, and say so here, with evidence.

## Consequences
- One lockfile and one Node version (`.nvmrc` = 26) for apps, CI and hooks.
- A React or React Native bump in Expo means bumping the web app's React together, in one PR.
- Versions go stale. A monthly Renovate-style check is out of scope at $0 unless it uses the
  free GitHub Dependabot. We propose Dependabot version updates, grouped weekly (slice 1, ADR-008).

## Sources
All URLs in the table were read on 19 Dec 2026.

## Slice 1 results (19 Dec 2026, PR #2)
Re-checked on npm the day of pinning; every version below is pinned exactly in `package.json` and
`pnpm-lock.yaml`, and `packageManager` pins pnpm.
- **TypeScript: 6.0.3, not 7.1.2.** typescript-eslint 8.76.0 (latest) declares
  `typescript >=4.8.4 <6.1.0` (`npm view typescript-eslint@8.76.0 peerDependencies`), so by the rule
  above we pin the newest 6.x. Expo (Babel), Vite and Vitest all type-check and run under 6.0.3.
  Revisit when typescript-eslint supports 7.
- **Expo SDK 58 is still the stable line** (`expo` dist-tag `latest` = 58.1.4; 59 is only `next`).
  React Native 0.88.2 and React 19.3.0 come from Expo's sdk-58 `bundledNativeModules.json`; the web
  app pins the same React.
- **pnpm isolated `node_modules` works with SDK 58** (https://docs.expo.dev/guides/monorepos/, page
  dated 17 Nov 2026, read 19 Dec 2026); no `node-linker=hoisted`.
- **Node 26 has no corepack**, so pnpm is installed with `npm i -g pnpm@12.30.1` locally and by
  `pnpm/action-setup` in CI.
- **Local Postgres major: 17** (what `supabase init` writes with CLI 3.7.0). The hosted project's
  major is still to be read from the dashboard; the backup jobs install the client major as one
  variable (`PG_MAJOR`).
- **Edge runtime Deno: 2** (`deno_version = 2` in config.toml). The exact minor was not readable
  offline.
- **Supabase CLI 3.7.0 writes `config.jsonc` by default**; we converted it to `config.toml` with
  `supabase config convert` and validated it.
- Other pins as found today: ESLint 10.17.0, Vite 8.4.4, Vitest 5.1.2, Playwright 1.66.1,
  i18next 27.2.15 / react-i18next 18.0.3, supabase-js 2.120.1, Maestro 2.14.0, age 1.4.0. Action
  SHAs are in docs/CI.md.
