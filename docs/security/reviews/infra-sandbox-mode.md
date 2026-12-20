# Security review: sandbox mode of the CI-only stand-in shim, retries, ledgers (`s3/infra` b9d32a2)

Reviewer: security-engineer · 20 Dec 2026.

Files reviewed:
- `backend/supabase/scripts/ci-only/guard.sh`, `trust-standin.sh`, `untrust-standin.sh`;
- `scripts/ci/test-local.sh`, `retry.sh`, `flake-ledger.mjs`, `branch-ledger.mjs`, `serve-functions.sh`, `export-stack-env.sh`;
- the `ci.yml` diff;
- docs/CI.md.

## Verdict

**Approved. Nothing blocks.** The stated limit is accepted: a root user in the sandbox can plant every signal, and the guard is there to stop
mistakes, not attacks.

Checked by running a copy of `guard.sh` in this sandbox:
- without the opt-in: refused;
- opt-in without `FHR_SANDBOX_TMP`: refused;
- opt-in with only `CI=true` set: refused;
- opt-in with `DISPLAY` and `SUPABASE_ACCESS_TOKEN` set: refused, naming both;
- with every signal and the running local stack: `mode=sandbox`.

## Does it weaken CI, production or a laptop?

- **The CI path is unchanged.** `CI=true` and `GITHUB_ACTIONS=true` still select `mode=ci` first. The sandbox branch needs both of them
  unset, so it can never apply in a CI job.
- **Production is unaffected.** The shim still changes only the local CLI stack's Auth container (the label check is unchanged). The CA:
  - is name-constrained to `accounts.google.com`, with `pathlen:0`;
  - is valid for one day;
  - has its key deleted after signing;
  - is removed by `untrust-standin.sh`.

  Three further points:
  - **JWKS override:** `FHR_TEST_OIDC_JWKS_URL` exists only in a functions env file in the 700 temp folder, and the function accepts only
    private hosts.
  - **E2E web build:** it goes to the temp folder, with its own positive control, and `apps/web/dist` is still checked.
  - **Deploy:** the deploy-time switch check (M5) is untouched.
- **A laptop:** it would need uid 0, both markers, and a root-owned `/root/.ccr/ca-bundle.crt`. Even then, the damage is limited to that
  machine's local Auth container.

## Non-blocking

1. **No behavioural test for the sandbox branch.** The protected `STORY-085.standin-not-in-prod.test.ts` is static: it greps for `CI`,
   `GITHUB_ACTIONS` and `exit 78`, so it still passes but says nothing about sandbox mode. qa-lead: add a test that runs `guard.sh` with
   `FHR_SANDBOX_E2E=1` and one signal missing at a time (a half CI pair, no 700 dir, a desktop variable, a credential name, a non-unix
   `DOCKER_HOST`), expecting exit 78 each time.
2. **The credential check is a list of variable names, and it cannot see everything.** This sandbox also holds `GH_TOKEN`/`GITHUB_TOKEN` and
   cloud-provider credentials, which the list does not cover. That is acceptable: nothing the shim runs uses them, and deploy and release
   need owner-approved GitHub environments (THREAT_MODEL G2, G4). But a **network secret injected by the proxy** never appears in the
   environment at all.
   - Rule: never save a Supabase management, Cloudflare, B2 or signing credential as a network secret on this cloud environment.
   - Add that rule to docs/CI.md.
3. **Ledger jobs: the token is visible to every step.** `GH_TOKEN`/`GITHUB_TOKEN` are set at job level, so the setup action sees them too.
   Set them only on the steps that call the API. Otherwise the jobs are fine:
   - they run only on `schedule`, from the default branch;
   - `persist-credentials: false`;
   - branch-ledger gets `issues: write` for its one issue, and flake-ledger is read-only;
   - the issue body holds branch names and PR titles only.
4. **`retry.sh` copies raw output text into a public annotation.** The annotation includes the matched text, and the `Could not (GET|HEAD) .*`
   pattern can capture a whole URL. Fix: report only the class and a short, sanitised token, e.g. `tr -cd 'A-Za-z0-9 :._()-' | cut -c1-80`.
   Retries are never used for tests, and the download checksums are still checked after a retry.
5. **Shorter timeouts can fail more often.** The `security` job (10 to 6 min) and CodeQL (15 to 8 min) now time out sooner. A timeout fails
   closed; watch the flake ledger for `runner-lost` or `The operation was canceled` on these two jobs.
