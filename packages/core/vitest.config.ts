import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    exclude: ['test/golden/**', '**/*.int.test.ts', '**/node_modules/**'],
    passWithNoTests: true,
    // STORY-016's check of every dictionary name against every other takes 2.2 to 2.9 s on a CI runner; a slow one passed the default 5 s (job 158543770754).
    testTimeout: 20_000,
  },
});
