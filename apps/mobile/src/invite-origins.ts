// Origins from which an invite link is accepted (parseInviteLink in @fhr/core, exact origin match, https only).
// The app's own web origin comes from EXPO_PUBLIC_WEB_ORIGIN. Only the E2E build also accepts the emulator's plain-HTTP preview origin.
export function allowedInviteOrigins(env: { webOrigin?: string | undefined; e2e?: string | undefined }): string[] {
  const out: string[] = [];
  if (env.webOrigin) {
    try {
      const u = new URL(env.webOrigin);
      if (u.protocol === 'https:') out.push(u.origin);
    } catch { /* an unusable origin accepts nothing */ }
  }
  if (env.e2e === '1') {
    out.push('http://10.0.2.2:4173'); // equals E2E_INVITE_ORIGIN in plugins/with-e2e-network.ts (a test pins it)
  }
  return out;
}
