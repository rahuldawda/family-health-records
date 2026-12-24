import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { loadEnv } from 'vite';
import { assertLocalEnv } from '../../e2e/support/local-only.ts';
import { readTimings, shardOf, specFiles } from './e2e-shards/plan.mjs';
import { applyCiFont } from './local-font/local-font.mjs';

// The specs empty the family tables: a database or API that is not on this computer stops the run here (docs/CI.md, "Local databases only").
assertLocalEnv();
// The build below also reads the web app's own settings files, so what it would take from them is checked too.
assertLocalEnv(loadEnv('production', import.meta.dirname, 'VITE_'));

const PORT = 4173;
// FHR_PREVIEW_PORT: scripts/ci/test-local.sh gives each worktree its own preview port; CI leaves it unset.
const PREVIEW_PORT = Number(process.env.FHR_PREVIEW_PORT ?? PORT);
const isCI = Boolean(process.env.CI);
process.env.E2E_ACK_DISCLAIMER = '1'; // STORY-090 harness: new accounts have read the current disclaimer (resetSql in e2e/support/seed.ts); the functions int tests do not set this
// STORY-109: the made-up contact the build under test carries (long on purpose: it must wrap). The specs read it from the E2E_ names; CI's build step must set the two VITE_ names to the same words.
process.env.E2E_PRIVACY_CONTACT_NAME = 'Example Contact Person With A Very Long Name To Wrap';
process.env.E2E_PRIVACY_CONTACT_EMAIL = 'example-person-who-answers-privacy-questions@family-health-records.invalid';

// CI's web-e2e shards: "3/14" runs that shard's files, chosen by measured time (e2e-shards/plan.mjs). Unset (local runs): everything.
const shard = process.env.FHR_E2E_SHARD ? shardOf(process.env.FHR_E2E_SHARD, specFiles(resolve(import.meta.dirname, '../../e2e/web')), readTimings()) : undefined;
const inShard = (project: 'chromium' | 'firefox' | 'webkit') => (shard ? { testMatch: shard.files[project].map((file) => `**/e2e/web/${file}`) } : {});

// Local runs only: the browsers use CI's system font, so width faults show here (docs/CI.md, "Local font").
applyCiFont();

export default defineConfig({
  testDir: '../../e2e/web',
  forbidOnly: isCI,
  // The slice 2 specs (STORY-085, 067, 091) share one local database and reset it per test, so projects and files run one at a time.
  workers: 1,
  // A hang fails the job instead of eating the 20-minute PR budget.
  // Per shard: CI runs the suite in 14 shards (docs/CI.md "web-e2e shards"), each well under this; a hang still fails fast.
  globalTimeout: 20 * 60_000,
  // TEST_STRATEGY section 14: retries are 0 on PRs; at most one on main/nightly (set FHR_RETRIES=1 there).
  retries: Number(process.env.FHR_RETRIES ?? 0),
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PREVIEW_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // FHR_CHROMIUM_PATH: the cloud sandbox cannot download browsers; scripts/ci/test-local.sh points this at the preinstalled Chromium. CI leaves it unset.
    {
      name: 'chromium',
      ...inShard('chromium'),
      use: { ...devices['Desktop Chrome'], ...(process.env.FHR_CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.FHR_CHROMIUM_PATH } } : {}) },
    },
    { name: 'firefox', ...inShard('firefox'), use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', ...inShard('webkit'), use: { ...devices['Desktop Safari'] } },
  ],
  // Tests run against the built app, served by `vite preview` (static, like Cloudflare Pages).
  // CI builds in its own step first, so only the preview server starts here.
  webServer: {
    command: isCI ? 'pnpm run preview' : 'pnpm run build && pnpm run preview',
    url: `http://127.0.0.1:${PREVIEW_PORT}`,
    reuseExistingServer: !isCI,
    env: { ...(process.env as Record<string, string>), VITE_PRIVACY_CONTACT_NAME: process.env.E2E_PRIVACY_CONTACT_NAME, VITE_PRIVACY_CONTACT_EMAIL: process.env.E2E_PRIVACY_CONTACT_EMAIL },
    timeout: 120_000,
  },
});
