// Invite link parsing (STORY-067 AC1, AC13; SR-31). Only our own origin and the exact path /join are accepted, and the token must
// come from the URL fragment (`#t=<43 base64url characters>`), never the query string, so it never reaches a server log.
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function parseInviteLink(input: string, o: { allowedOrigins: readonly string[] }): { token: string } | null {
  const text = (input ?? '').trim();
  if (text === '') return null;
  let url: URL;
  try { url = new URL(text); } catch { return null; }
  if (!o.allowedOrigins.includes(url.origin)) return null;
  if (url.username !== '' || url.password !== '') return null;
  if (url.pathname !== '/join') return null;
  const frag = new URLSearchParams(url.hash.startsWith('#') ? url.hash.slice(1) : url.hash);
  const token = frag.get('t');
  return token !== null && TOKEN.test(token) ? { token } : null;
}

/**
 * What a person pastes into "Use an invite": the link alone, or a whole message around it (the Android share text has a second line). Each word goes through `parseInviteLink`,
 * which is no looser for it; exactly one different invite is accepted. With no such word the whole text is checked as before (a link broken over two lines). Nothing is logged.
 */
export function parsePastedInvite(input: string, o: { allowedOrigins: readonly string[] }): { token: string } | null {
  const tokens = new Set<string>();
  for (const word of (input ?? '').split(/\s+/)) {
    // a sentence may end right after the link: up to three such marks are dropped, here only
    const found = parseInviteLink(word.replace(/[.,;:!?)]{1,3}$/, ''), o);
    if (found) tokens.add(found.token);
  }
  if (tokens.size > 1) return null;
  const [token] = tokens;
  return token === undefined ? parseInviteLink(input, o) : { token };
}
