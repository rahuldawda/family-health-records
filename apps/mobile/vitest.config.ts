import { defineConfig } from 'vitest/config';

// Screen tests render to strings with react-dom/server and use the react-native test double in test/helpers
// (docs/testing/SLICE2_ACCEPTANCE.md section 8).
export default defineConfig({
  oxc: { jsx: { runtime: 'automatic' } },
  test: { include: ['test/**/*.test.{ts,tsx}'] },
});
