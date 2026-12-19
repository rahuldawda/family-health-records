import { defineConfig } from 'vitest/config';

// Extraction golden tests (TEST_STRATEGY §8), run by the `golden` CI job.
export default defineConfig({
  test: {
    include: ['test/golden/**/*.test.ts'],
    // Slice 1 has no golden tests yet; the required `golden` CI check must still pass.
    // Remove this once the first golden test lands, so an accidentally empty suite fails.
    passWithNoTests: true,
  },
});
