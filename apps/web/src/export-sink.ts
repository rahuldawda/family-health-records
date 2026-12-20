// STORY-087: where the archive goes in the browser. Where the browser offers a save dialog that writes straight to disk (`showSaveFilePicker`, Chromium), the ZIP is written
// to the chosen file chunk by chunk and never held in memory. Elsewhere (Firefox, Safari) it is built into a Blob and saved with an ordinary download, which holds the whole
// archive in memory until it is saved: the screen warns about that first. No third-party script, no service worker, nothing sent anywhere. The chunks are dropped after saving.
import { createZipArchive, type ArchiveWriter } from '@fhr/core';

interface WritableLike { write(chunk: Uint8Array): Promise<void>; close(): Promise<void>; abort(): Promise<void> }
interface PickerHandle { createWritable(): Promise<WritableLike>; /** Chromium only: removes the (empty) file the save dialog made. */ remove?(): Promise<void> }
type SavePicker = (o: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<PickerHandle>;
const picker = (): SavePicker | null => {
  const f = (globalThis as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
  return typeof f === 'function' ? f.bind(globalThis) : null;
};

/** True when the archive can be written straight to disk (no whole-archive buffer). */
export const canStreamToDisk = (): boolean => picker() !== null;

export type BrowserSink = { k: 'ready'; /** True when a large export had to use the in-memory download because the save dialog was refused. */ fellBack?: boolean; writer: ArchiveWriter; /** Call after `writer.close()`: starts the download on the Blob path; does nothing when the file was written directly. */ save(): void } | { k: 'cancelled' };

/** Above this many bytes (the stored size of the reports) the archive is written straight to disk where the browser can; below it an ordinary download is used (no dialog, and the Blob is small). */
export const DISK_THRESHOLD_BYTES = 200_000_000;

/** Call from the click that starts the export: the save dialog needs that gesture. A dismissed dialog is `cancelled` and nothing is made. `bigExport` says the archive is large. */
export async function createBrowserSink(fileName: string, o: { bigExport?: boolean } = {}): Promise<BrowserSink> {
  const pick = (o.bigExport ?? true) ? picker() : null;
  if (pick) {
    let w: WritableLike;
    let handle: PickerHandle;
    try {
      handle = await pick({ suggestedName: fileName, types: [{ description: 'ZIP', accept: { 'application/zip': ['.zip'] } }] });
      w = await handle.createWritable();
    } catch (e) {
      // Only a dismissed dialog (AbortError) is a cancel: nothing is made, back to idle, nothing logged. Any other refusal (a stale click, a blocked picker) falls back to the plain download.
      if (e instanceof DOMException && e.name === 'AbortError') return { k: 'cancelled' };
      return plainDownload(fileName, true);
    }
    const zip = createZipArchive(async (chunk) => { await w.write(chunk); });
    return {
      k: 'ready', save: () => {},
      writer: {
        add: (p, d) => zip.add(p, d),
        close: async () => { await zip.close(); await w.close(); },
        // The dialog already made an empty file: abort the stream (the browser drops its swap data) and remove the empty file where the browser lets us.
        abort: async () => { await zip.abort(); try { await w.abort(); } catch { /* already closed */ } try { await handle.remove?.(); } catch { /* the person may remove it */ } },
      },
    };
  }
  return plainDownload(fileName, false);
}

/** The ordinary download: the archive is built into a Blob and saved with a link; the chunks are dropped after saving. */
function plainDownload(fileName: string, fellBack: boolean): BrowserSink {
  let parts: Uint8Array<ArrayBuffer>[] = [];
  const zip = createZipArchive((chunk) => { parts.push(chunk.slice()); });
  return {
    k: 'ready', fellBack,
    writer: { add: (p, d) => zip.add(p, d), close: () => zip.close(), abort: async () => { await zip.abort(); parts = []; } },
    save() {
      const url = URL.createObjectURL(new Blob(parts, { type: 'application/zip' }));
      parts = [];
      const a = document.createElement('a');
      a.href = url; a.download = fileName; a.rel = 'noopener'; a.style.display = 'none';
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => { URL.revokeObjectURL(url); }, 60_000);
    },
  };
}
