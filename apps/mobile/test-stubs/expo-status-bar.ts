// expo-status-bar cannot be loaded by Node (it pulls in expo, which needs React Native's globals). The screen tests reach it through
// src/appearance.tsx; a test that looks at the bar mocks it itself (vitest.config.ts).
export function StatusBar(): null {
  return null;
}
