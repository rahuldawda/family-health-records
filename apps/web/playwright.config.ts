import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: '../../e2e/web',
  forbidOnly: isCI,
  // The slice 2 specs (STORY-085, 067, 091) share one local database and reset it per test, so projects and files run one at a time.
  workers: 1,
  // A hang fails the job instead of eating the 20-minute PR budget.
  // Slice 3 grows the suite to 849 listed tests across 3 browsers (web-qa, 20 Dec 2026): 20 min until the first green run is measured.
  globalTimeout: 20 * 60_000,
  // TEST_STRATEGY section 14: retries are 0 on PRs; at most one on main/nightly (set FHR_RETRIES=1 there).
  retries: Number(process.env.FHR_RETRIES ?? 0),
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  // Tests run against the built app, served by `vite preview` (static, like Cloudflare Pages).
  // CI builds in its own step first, so only the preview server starts here.
  webServer: {
    command: isCI ? 'pnpm run preview' : 'pnpm run build && pnpm run preview',
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !isCI,
    timeout: 120_000,
  },
});
