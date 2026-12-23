// STORY-057 AC-6 "Download file" (web, LOST-ANSWERS.md 9): the file is saved from this page, with no new tab. It is fetched past the HTTP cache (no cookie, no referrer), handed to the
// browser's ordinary download through an object URL, and the object URL is revoked, so the only copy left is the one in the person's downloads.
const EXTENSION: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
/** The browser may still be reading the file just after the click (and some ask first), so the object URL lives a moment longer. The export download waits as long. */
const REVOKE_AFTER_MS = 60_000;
/** A connection that has sent nothing for this long is given up. There is no limit on the whole time: a slow file that keeps coming is saved. */
const QUIET_MS = 30_000;

/** The downloads of this page that may still save a file. */
const running = new Set<AbortController>();
/** Starts a download's stop switch. Make it before anything is awaited, so that leaving or signing out at any later moment stops the file. */
export function beginDownload(): AbortController {
  const stop = new AbortController();
  running.add(stop);
  return stop;
}
export const endDownload = (stop: AbortController): void => { running.delete(stop); };
/** Sign-out, or a session the server refused: nothing that is still coming is saved. */
export function stopDownloads(): void {
  for (const stop of running) stop.abort();
  running.clear();
}

/**
 * Returns only when the file was handed to the browser. Throws when it cannot be fetched, has gone quiet, or is no longer wanted (`stop` aborted, or `stillWanted`, asked
 * after the last byte, says no): then nothing is saved, and a screen that is still drawn says so.
 */
export async function saveReportFile(url: string, stop: AbortSignal, stillWanted: () => Promise<boolean> = async () => true): Promise<void> {
  if (stop.aborted) throw new Error('download_stopped');
  const cut = new AbortController();
  const stopNow = () => cut.abort();
  stop.addEventListener('abort', stopNow);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const heard = () => { clearTimeout(timer); timer = setTimeout(stopNow, QUIET_MS); };
  let file: Blob;
  try {
    heard();
    const res = await fetch(url, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: cut.signal });
    if (!res.ok || !res.body) throw new Error('download_failed');
    heard();
    const parts: Uint8Array<ArrayBuffer>[] = [];
    const body = res.body.getReader();
    for (let chunk = await body.read(); !chunk.done; chunk = await body.read()) { heard(); parts.push(chunk.value); }
    file = new Blob(parts, { type: res.headers.get('content-type')?.split(';')[0]!.trim() ?? '' });
  } finally {
    clearTimeout(timer);
    stop.removeEventListener('abort', stopNow);
  }
  if (!(await stillWanted()) || stop.aborted) throw new Error('download_stopped');
  const href = URL.createObjectURL(file);
  const a = document.createElement('a');
  // The same generic name the server gives the link: no person, lab or date in the file name.
  a.href = href; a.download = `document.${EXTENSION[file.type] ?? 'bin'}`; a.rel = 'noopener'; a.style.display = 'none';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => { URL.revokeObjectURL(href); }, REVOKE_AFTER_MS);
}
