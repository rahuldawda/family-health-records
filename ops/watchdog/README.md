# Watchdog Worker

A Cloudflare Worker that runs once a day (cron in `wrangler.toml`), checks that the scheduled jobs
reported in time and opens a GitHub issue when one is late. See ADR-005 item 3. Deployment is a later
owner step; nothing here holds an account id or a secret.

Settings, added in the Cloudflare dashboard (Workers, `fhr-watchdog`, Settings):

| Name | Kind | Value |
| --- | --- | --- |
| `WATCHDOG_SECRET` | secret | same value as the Supabase Edge Function secret `WATCHDOG_SECRET` |
| `GITHUB_WATCHDOG_TOKEN` | secret | fine-grained token, this repository only, Issues (write) and Actions (write) |
| `SUPABASE_URL` | variable | `https://<project-ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | variable | the `sb_publishable_...` key (safe to publish) |
| `GITHUB_REPO` | variable | `owner/repo` |

The Worker holds no database credential, no service-role key and no `JOB_SECRET`. Run its tests with
`pnpm --filter @fhr/ops test`.
