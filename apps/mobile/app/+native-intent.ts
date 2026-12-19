// Every incoming link (invite https link, fhr-e2e debug link) is read by AppRoot itself through expo-linking, so Expo Router is told to
// stay on "/" instead of looking for a route named after the link path.
export function redirectSystemPath(): string {
  return '/';
}
