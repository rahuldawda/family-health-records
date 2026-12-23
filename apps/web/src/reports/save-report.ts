// STORY-057 AC-6 "Download file" (web, LOST-ANSWERS.md 9): the file is saved from this page, with no new tab. It is fetched past the HTTP cache (no cookie, no referrer), handed to the
// browser's ordinary download through an object URL, and the object URL is revoked, so the only copy left is the one in the person's downloads.
const EXTENSION: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
/** The browser may still be reading the file just after the click (and some ask first), so the object URL lives a moment longer. The export download waits as long. */
const REVOKE_AFTER_MS = 60_000;

/** Throws when the file cannot be fetched. `stop` is aborted when the person leaves the report (or signs out): then nothing is saved. */
export async function saveReportFile(url: string, stop: AbortSignal): Promise<void> {
  const res = await fetch(url, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: stop });
  if (!res.ok) throw new Error('download_failed');
  const file = await res.blob();
  if (stop.aborted) return;
  const href = URL.createObjectURL(file);
  const a = document.createElement('a');
  // The same generic name the server gives the link: no person, lab or date in the file name.
  a.href = href; a.download = `document.${EXTENSION[file.type] ?? 'bin'}`; a.rel = 'noopener'; a.style.display = 'none';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => { URL.revokeObjectURL(href); }, REVOKE_AFTER_MS);
}
