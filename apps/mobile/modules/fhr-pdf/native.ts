// The native glue of the Android engines (ADR-010 D3): the isolated PDFium service through the FhrPdf module, temporary copies, and the SHA-256 of expo-crypto. Imported on first use only
// (index.ts, createNativeEngines), so Vitest and the web never load it.
import { requireNativeModule } from 'expo';
import * as Crypto from 'expo-crypto';
import { decodeBase64, encodeBase64 } from './base64.ts';
import type { EngineDeps, PdfiumChar, PdfService, ServicePage, ServiceResult, TempFile } from './index.ts';

export interface RenderResult { isolated: boolean; width: number; height: number; nonBlank: boolean; path: string }
interface Native {
  inspect(path: string): Promise<{ isolated: boolean; data: string }>;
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
}

let cached: Native | undefined;
export const native = (): Native => (cached ??= requireNativeModule<Native>('FhrPdf'));

/** The service's answer: page count; per page its size in points, its character count and each character (UTF-16 unit and left, right, bottom, top as float32). Big-endian, as DataOutputStream writes it. */
export function parseInspect(bytes: Uint8Array): ServiceResult {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let o = 0;
  const pageCount = view.getInt32(o); o += 4;
  const pages: ServicePage[] = [];
  for (let page = 1; page <= pageCount; page++) {
    const width = view.getFloat64(o); const height = view.getFloat64(o + 8); const n = view.getInt32(o + 16); o += 20;
    const chars: PdfiumChar[] = new Array<PdfiumChar>(n);
    for (let k = 0; k < n; k++) {
      chars[k] = { c: String.fromCharCode(view.getUint16(o)), left: view.getFloat32(o + 2), right: view.getFloat32(o + 6), bottom: view.getFloat32(o + 10), top: view.getFloat32(o + 14) };
      o += 18;
    }
    pages.push({ page, width, height, chars });
  }
  return { pageCount, pages };
}

export function nativeService(): PdfService {
  return {
    async inspect(path) { return parseInspect(decodeBase64((await native().inspect(path)).data)); },
    stop: () => native().stop(),
  };
}

export function nativeDeps(): Omit<EngineDeps, 'timeoutMs'> {
  return {
    service: nativeService(),
    readFile: async (path) => decodeBase64(await native().readFile(path)),
    writeTemp: async (bytes): Promise<TempFile> => { const path = await native().createTemp(encodeBase64(bytes)); return { path, remove: () => native().removeTemp(path) }; },
    digest: async (bytes) => {
      const out = new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes as Uint8Array<ArrayBuffer>));
      let hex = ''; for (const b of out) hex += b.toString(16).padStart(2, '0');
      return hex;
    },
  };
}
