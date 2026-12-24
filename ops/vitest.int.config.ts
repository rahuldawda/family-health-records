import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.int.test.ts'],
    setupFiles: ['../e2e/support/local-only.setup.ts'],
    exclude: ['**/node_modules/**'],
    fileParallelism: false,
  },
});
