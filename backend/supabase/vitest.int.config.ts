import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['functions/tests/*.int.test.ts'],
    setupFiles: ['../../e2e/support/local-only.setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    fileParallelism: false,
  },
});
