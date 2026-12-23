import { defineConfig } from 'vitest/config';

// Screen tests render to strings with react-dom/server and use the react-native test double in test/helpers
// (docs/testing/SLICE2_ACCEPTANCE.md section 8).
export default defineConfig({
  oxc: { jsx: { runtime: 'automatic' } },
  // react-native-svg's sources cannot be loaded under Node, and the Home card now draws with it: screen tests that do not mock it get the drawing double.
  resolve: { alias: { 'expo-status-bar': new URL('./test-stubs/expo-status-bar.ts', import.meta.url).pathname, 'react-native-svg': new URL('./test/helpers/svg-stub-s5b7.tsx', import.meta.url).pathname } },
  test: { include: ['test/**/*.test.{ts,tsx}'] },
});
