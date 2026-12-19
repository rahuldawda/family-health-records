import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    exclude: ['**/*.int.test.ts', '**/node_modules/**'],
    passWithNoTests: true,
    // The bash-script tests spawn many processes; Git Bash on Windows is slow at that.
    testTimeout: 30_000,
  },
});
