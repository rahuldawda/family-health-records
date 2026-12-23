// STORY-087 CN-6 / SC-6 (Android): the archive is written straight into the folder the person picked in the system "Save to" picker (Storage Access Framework),
// chunk by chunk, so no archive sits in memory. There is no default shared folder and no permission beyond the one the person grants for that folder.
// The Expo file API is passed in (`SafApi`), so this stays testable without the native module.
import { createZipArchive, log, type ArchiveWriter } from '@fhr/core';
import type { FileMode } from 'expo-file-system';

export interface SafHandle { writeBytes(bytes: Uint8Array): Promise<void>; close(): void }
export interface SafFile { open(mode: FileMode): SafHandle; delete(): void }
export interface SafDirectory { createFile(name: string, mimeType: string | null): SafFile }
export interface SafApi { pickDirectory(): Promise<SafDirectory> }

export type SinkResult = { k: 'ready'; writer: ArchiveWriter } | { k: 'cancelled' };

/** `FileMode.WriteOnly` of expo-file-system, written out so this module needs only its type. It must be passed: without a mode, a file in a picked folder opens READ-ONLY and every write throws. */
const WRITE_ONLY = 'w' as FileMode;

/** Opens the system folder picker, then a new file in the chosen folder. A cancelled or refused picker is `cancelled` (nothing is created). Aborting removes the half-written file. Failures print a code only: an error here can name the folder. */
export async function createSafSink(api: SafApi, fileName: string): Promise<SinkResult> {
  let dir: SafDirectory;
  try { dir = await api.pickDirectory(); } catch { return { k: 'cancelled' }; }
  const saveFailed = () => log('export.failed', { errorCode: 'save_failed' });
  let file: SafFile;
  try { file = dir.createFile(fileName, 'application/zip'); } catch (e) { saveFailed(); throw e; }
  let removed = false;
  const remove = () => {
    if (removed) return;
    removed = true;
    try { file.delete(); } catch { log('export.failed', { errorCode: 'cleanup_failed' }); }
  };
  let handle: SafHandle;
  try { handle = file.open(WRITE_ONLY); } catch (e) { saveFailed(); remove(); throw e; }
  let open = true;
  const release = () => { if (open) { open = false; try { handle.close(); } catch { /* already closed */ } } };
  // a write that fails because the person stopped the export (the handle is closed by then) is not a failure to report
  const zip = createZipArchive(async (chunk) => { try { await handle.writeBytes(chunk); } catch (e) { if (open) saveFailed(); throw e; } });
  const writer: ArchiveWriter = {
    add: (p, d) => zip.add(p, d),
    close: async () => { await zip.close(); release(); },
    abort: async () => { await zip.abort(); release(); remove(); },
  };
  return { k: 'ready', writer };
}
