// STORY-087 CN-6 / SC-6 (Android): the archive is written straight into the folder the person picked in the system "Save to" picker (Storage Access Framework),
// chunk by chunk, so no archive sits in memory. There is no default shared folder and no permission beyond the one the person grants for that folder.
// The Expo file API is passed in (`SafApi`), so this stays testable without the native module.
import { createZipArchive, log, type ArchiveWriter } from '@fhr/core';
import type { FileMode } from 'expo-file-system';

export interface SafHandle { writeBytes(bytes: Uint8Array): Promise<void>; close(): void }
export interface SafFile { /** The document's address; expo-file-system sets it. */ uri?: string; open(mode: FileMode): SafHandle; delete(): void }
export interface SafDirectory { createFile(name: string, mimeType: string | null): SafFile }
export interface SafApi { pickDirectory(): Promise<SafDirectory> }

/** `leftover()`: true while a half-written file could not be removed and may still be in the person's folder. `fileName()`: the name Android gave it (it can end in " (1)"), or null when it cannot be read. */
export type SafWriter = ArchiveWriter & { leftover(): boolean; fileName(): string | null };
export type SinkResult = { k: 'ready'; writer: SafWriter } | { k: 'cancelled' };

/** `FileMode.WriteOnly` of expo-file-system, written out so this module needs only its type. It must be passed: without a mode, a file in a picked folder opens READ-ONLY and every write throws. */
const WRITE_ONLY = 'w' as FileMode;

/** The name is the end of the document's address for the phone's own storage. Other providers use ids of their own, so anything that is not the name asked for (perhaps numbered) is "cannot be read". */
function givenName(uri: string | undefined, asked: string): string | null {
  let last: string;
  try { last = decodeURIComponent(uri ?? '').split(/[/:]/).pop() ?? ''; } catch { return null; }
  const stem = asked.replace(/\.zip$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${stem}( \\(\\d+\\))?\\.zip$`).test(last) ? last : null;
}

/** Opens the system folder picker, then a new file in the chosen folder. A cancelled or refused picker is `cancelled` (nothing is created). Aborting removes the half-written file; `leftover()` says when that did not work. Failures print a code only: an error here can name the folder. */
export async function createSafSink(api: SafApi, fileName: string): Promise<SinkResult> {
  let dir: SafDirectory;
  try { dir = await api.pickDirectory(); } catch { return { k: 'cancelled' }; }
  const saveFailed = () => log('export.failed', { errorCode: 'save_failed' });
  let file: SafFile;
  try { file = dir.createFile(fileName, 'application/zip'); } catch (e) { saveFailed(); throw e; }
  let removed = false;
  let stuck = false;
  // tried again at every call until it works; logged once
  const remove = () => {
    if (removed) return;
    try { file.delete(); removed = true; stuck = false; } catch { if (!stuck) log('export.failed', { errorCode: 'cleanup_failed' }); stuck = true; }
  };
  let handle: SafHandle;
  try { handle = file.open(WRITE_ONLY); } catch (e) { saveFailed(); remove(); throw e; }
  let open = true;
  const release = () => { if (open) { open = false; try { handle.close(); } catch { /* already closed */ } } };
  // a write that fails because the person stopped the export (the handle is closed by then) is not a failure to report
  const zip = createZipArchive(async (chunk) => { try { await handle.writeBytes(chunk); } catch (e) { if (open) saveFailed(); throw e; } });
  const writer: SafWriter = {
    add: (p, d) => zip.add(p, d),
    // an error at close means the file may not be whole: it is let through, and the export removes the file
    close: async () => { await zip.close(); if (!open) return; open = false; try { handle.close(); } catch (e) { saveFailed(); throw e; } },
    abort: async () => { await zip.abort(); release(); remove(); },
    leftover: () => stuck,
    fileName: () => givenName(file.uri, fileName),
  };
  return { k: 'ready', writer };
}
