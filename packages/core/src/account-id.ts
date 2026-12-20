/** The account id (`sub`) in an access token, read without checking the signature: it only tells the app which row is "me". The server decides what that token may do. Null when unreadable. */
export function accountIdFromToken(accessToken: string): string | null {
  const part = accessToken.split('.')[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const json: unknown = JSON.parse(atob(b64));
    return typeof json === 'object' && json !== null && typeof (json as { sub?: unknown }).sub === 'string' ? (json as { sub: string }).sub : null;
  } catch { return null; }
}
