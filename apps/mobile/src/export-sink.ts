// STORY-087 CN-6 / SC-6 (Android): the archive is written straight into the folder the person picked in the system "Save to" picker (Storage Access Framework),
// chunk by chunk, so no archive sits in memory. There is no default shared folder and no permission beyond the one the person grants for that folder.
// The Expo file API is passed in (`SafApi`), so this stays testable without the native module.
import { createZipArchive, type ArchiveWriter } from '@fhr/core';

export interface SafHandle { writeBytes(bytes: Uint8Array): Promise<void>; close(): void }
export interface SafFile { open(): SafHandle; delete(): void }
export interface SafDirectory { createFile(name: string, mimeType: string | null): SafFile }
export interface SafApi { pickDirectory(): Promise<SafDirectory> }

export type SinkResult = { k: 'ready'; writer: ArchiveWriter } | { k: 'cancelled' };

/** Opens the system folder picker, then a new file in the chosen folder. A cancelled or refused picker is `cancelled` (nothing is created). Aborting removes the half-written file. */
export async function createSafSink(api: SafApi, fileName: string): Promise<SinkResult> {
  let dir: SafDirectory;
  try { dir = await api.pickDirectory(); } catch { return { k: 'cancelled' }; }
  const file = dir.createFile(fileName, 'application/zip');
  const handle = file.open();
  let open = true;
  const release = () => { if (open) { open = false; try { handle.close(); } catch { /* already closed */ } } };
  const zip = createZipArchive(async (chunk) => { await handle.writeBytes(chunk); });
  const writer: ArchiveWriter = {
    add: (p, d) => zip.add(p, d),
    close: async () => { await zip.close(); release(); },
    abort: async () => { await zip.abort(); release(); try { file.delete(); } catch { /* nothing to remove */ } },
  };
  return { k: 'ready', writer };
}
