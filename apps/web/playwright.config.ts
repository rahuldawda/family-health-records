import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: '../../e2e/web',
  forbidOnly: isCI,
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
  webServer: {
    command: 'pnpm run build && pnpm run preview',
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !isCI,
    timeout: 120_000,
  },
});
