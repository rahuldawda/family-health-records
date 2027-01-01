/** The text claims of an access token, read without checking the signature. Empty when unreadable. */
function claimsOf(accessToken: string): Record<string, unknown> {
  const part = accessToken.split('.')[1];
  if (!part) return {};
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const json: unknown = JSON.parse(atob(b64));
    return typeof json === 'object' && json !== null ? (json as Record<string, unknown>) : {};
  } catch { return {}; }
}
const textClaim = (accessToken: string, name: string): string | null => { const v = claimsOf(accessToken)[name]; return typeof v === 'string' ? v : null; };

/** The account id (`sub`) in an access token, read without checking the signature: it only tells the app which row is "me". The server decides what that token may do. Null when unreadable. */
export const accountIdFromToken = (accessToken: string): string | null => textClaim(accessToken, 'sub');
/** The person's own email in an access token (STORY-121: shown to that person alone, in the account menu). Null when it is not there. Never log it. */
export const accountEmailFromToken = (accessToken: string): string | null => textClaim(accessToken, 'email') || null;
