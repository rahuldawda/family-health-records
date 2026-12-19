import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    exclude: ['test/golden/**', '**/*.int.test.ts', '**/node_modules/**'],
    passWithNoTests: true,
  },
});
