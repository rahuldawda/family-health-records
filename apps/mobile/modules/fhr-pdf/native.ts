// The native glue of the Android engines (ADR-010 D3): the isolated PDFium service through the FhrPdf module, temporary copies, and the SHA-256 of expo-crypto. Imported on first use only
// (index.ts, createNativeEngines), so Vitest and the web never load it.
import { requireNativeModule } from 'expo';
import * as Crypto from 'expo-crypto';
import { decodeBase64Async, encodeBase64Async } from './base64.ts';
import { createAndroidEngines, type AndroidEngines, type EngineDeps, type PdfService, type TempFile } from './index.ts';
import { parseInspect } from './inspect-format.ts';
import { fhrIntake } from '../fhr-intake/index.ts';

export interface RenderResult { isolated: boolean; width: number; height: number; nonBlank: boolean; path: string }
interface Native {
  inspect(path: string): Promise<{ isolated: boolean; pid: number; data: string }>;
  render(path: string, pageIndex: number, width: number): Promise<RenderResult>;
  /** STORY-134: the pixels of a page picture made by `render`, four bytes each. */
  pixels(path: string): Promise<Uint8Array>;
  /** STORY-134: parts of that picture as PNGs in Base64; `rects` is x, y, width, height of each. */
  cut(path: string, rects: number[]): Promise<string[]>;
  stop(): Promise<void>;
  createTemp(base64: string): Promise<string>;
  removeTemp(path: string): Promise<void>;
  /** STORY-126. The numbers in the order of PictureSpec.of (PictureWork.kt). The answer is the new JPEG in base64. */
  shrinkPicture(path: string, numbers: number[]): Promise<string>;
  readFile(path: string): Promise<string>;
  deviceInfo(): Promise<{ emulator: boolean; abi: string }>;
  startMemorySampling(): Promise<void>;
  stopMemorySampling(): Promise<{ baseMb: number; peakMb: number }>;
  processHealth(): Promise<{ anr: boolean; lowMemory: boolean }>;
  writeReport(json: string): Promise<void>;
  sweepTemps(): Promise<void>;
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
    picture: async (path, j) => decodeBase64Async(await native().shrinkPicture(path, [j.kind === 'jpeg' ? 0 : 1, j.predictor, j.width, j.height, j.channels, j.toWidth, j.toHeight, j.quality])),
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
  try { await fhrIntake.sweepInbox(); } catch { /* the intake folder is not there, or no module */ }
}
