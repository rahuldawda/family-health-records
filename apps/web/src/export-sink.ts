// STORY-087: where the archive goes in the browser. The ZIP is built chunk by chunk into a Blob (the browser may keep it on disk) and saved with an ordinary
// download: no third-party script, no service worker, nothing sent anywhere. Browsers without a streamed file API (Firefox, Safari) still work this way.
import { createZipArchive, type ArchiveWriter } from '@fhr/core';

export interface BrowserSink { writer: ArchiveWriter; save(fileName: string): void }

export function createBrowserSink(): BrowserSink {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  return {
    writer: createZipArchive((chunk) => { parts.push(chunk.slice()); }),
    save(fileName) {
      const url = URL.createObjectURL(new Blob(parts, { type: 'application/zip' }));
      const a = document.createElement('a');
      a.href = url; a.download = fileName; a.rel = 'noopener'; a.style.display = 'none';
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => { URL.revokeObjectURL(url); }, 60_000);
    },
  };
}
