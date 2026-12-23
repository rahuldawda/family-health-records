// STORY-109: who runs the app and how to reach them. The only source is two public build values that each app passes in; nothing here holds a name or an address.
export interface PrivacyContact { name: string; email: string; /** Opens the mail app with the address only: no subject, no body. */ mailto: string }

/** Everything is encoded but the "@" before the domain, which is the last one. */
const encodeAddress = (e: string): string => {
  const at = e.lastIndexOf('@');
  return at < 0 ? encodeURIComponent(e) : `${encodeURIComponent(e.slice(0, at))}@${encodeURIComponent(e.slice(at + 1))}`;
};

/** Both values, or nothing: half a contact is never shown. The address is encoded, so no character in it can add a subject or a body. */
export function privacyContact(name: string | undefined, email: string | undefined): PrivacyContact | null {
  const n = name?.trim(); const e = email?.trim();
  return n && e ? { name: n, email: e, mailto: `mailto:${encodeAddress(e)}` } : null;
}

/** STORY-114 AC15: the contact's name alone, for a line that says whom to ask; null when none is set, so that the line names no one. */
export function contactName(name: string | undefined): string | null {
  return name?.trim() || null;
}
