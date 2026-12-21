import { defineConfig } from 'vitest/config';

// Extraction golden tests (TEST_STRATEGY §8), run by the `golden` CI job.
export default defineConfig({
  test: {
    include: ['test/golden/**/*.test.ts'],
    
  },
});
