// The native glue of the Android engines (ADR-010 D3): the isolated PDFium service through the FhrPdf module, temporary copies, and the SHA-256 of expo-crypto. Imported on first use only
// (index.ts, createNativeEngines), so Vitest and the web never load it.
import { requireNativeModule } from 'expo';
import * as Crypto from 'expo-crypto';
import { decodeBase64Async, encodeBase64Async } from './base64.ts';
import { createAndroidEngines, type AndroidEngines, type EngineDeps, type PdfService, type TempFile } from './index.ts';
import { parseInspect } from './inspect-format.ts';

export interface RenderResult { isolated: boolean; width: number; height: number; nonBlank: boolean; path: string }
interface Native {
  inspect(path: string): Promise<{ isolated: boolean; pid: number; data: string }>;
  render(path: string, pageIndex: number, width: number): Promise<RenderResult>;
  stop(): Promise<void>;
  createTemp(base64: string): Promise<string>;
  removeTemp(path: string): Promise<void>;
  readFile(path: string): Promise<string>;
  deviceInfo(): Promise<{ emulator: boolean; abi: string }>;
  startMemorySampling(): Promise<void>;
  stopMemorySampling(): Promise<{ baseMb: number; peakMb: number }>;
  processHealth(): Promise<{ anr: boolean; lowMemory: boolean }>;
  writeReport(json: string): Promise<void>;
  sweepTemps(): Promise<void>;
  // S5-A7 intake (android-dev builds these; JS contract: src/upload/intake.ts). A content:// URI becomes one capped copy in files/inbox under a random name; the type is judged from the bytes.
  copyIntake(uri: string, maxBytes: number): Promise<{ ok: true; path: string; size: number; kind: 'pdf' | 'jpeg' | 'png' | 'webp' } | { ok: false; code: 'too_large' | 'unreadable' | 'unsupported_type' | 'heic' }>;
  /** The inbox copy as base64 (the bridge carries text); decoded by the wiring. Only a file inside files/inbox. */
  readInbox(path: string): Promise<string>;
  removeInbox(path: string): Promise<void>;
  /** Every file of files/inbox (app start and sign-out). */
  sweepInbox(): Promise<void>;
}

let cached: Native | undefined;
export const native = (): Native => (cached ??= requireNativeModule<Native>('FhrPdf'));

export function nativeService(): PdfService {
  return {
    async inspect(path) { return parseInspect(await decodeBase64Async((await native().inspect(path)).data)); },
    stop: () => native().stop(),
  };
}

export function nativeDeps(): Omit<EngineDeps, 'timeoutMs'> {
  return {
    service: nativeService(),
    readFile: async (path) => decodeBase64Async(await native().readFile(path)),
    writeTemp: async (bytes): Promise<TempFile> => { const path = await native().createTemp(await encodeBase64Async(bytes)); return { path, remove: () => native().removeTemp(path) }; },
    digest: async (bytes) => {
      const out = new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes as Uint8Array<ArrayBuffer>));
      let hex = ''; for (const b of out) hex += b.toString(16).padStart(2, '0');
      return hex;
    },
  };
}

/** The engines wired to the native module (isolated PDFium service, temp files, expo-crypto). */
export function createNativeEngines(timeoutMs?: number): AndroidEngines {
  return createAndroidEngines({ ...nativeDeps(), timeoutMs });
}

/** Removes leftover temporary copies of files and every picked-file copy of files/inbox (sign-out, app start). Never throws: with no native module there is nothing to sweep. */
export async function sweepEngineTemps(): Promise<void> {
  try { await native().sweepTemps(); } catch { /* nothing to sweep, or no module */ }
  try { await native().sweepInbox(); } catch { /* the intake folder is not there, or no module */ }
}
