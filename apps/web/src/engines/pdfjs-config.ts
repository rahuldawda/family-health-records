// S5-A3 (STORY-001 AC9, SR-42), ADR-010 D1 and D2: how PDF.js is configured on the web. No eval path (PDF.js 6.5.438 has no `isEvalSupported` option, so none is passed); XFA, scripting and wasm are off (scripting is passed explicitly: it is an annotation-layer option in this version, so it only guards against a default change), so the
// CSP needs neither `unsafe-eval` nor `wasm-unsafe-eval`; no annotation layer, no viewer and no scripting manager are used anywhere, so scripting is never reached. Fonts, cMaps and ICC data are files
// of ours (the build copies them next to the app), never a CDN. The caps stop a decompression bomb in an image from asking for the memory of the device.
export const PDFJS_DOCUMENT_OPTIONS = {
  enableXfa: false,
  enableScripting: false,
  useWasm: false,
  verbosity: 0,
  maxImageSize: 16 * 1024 * 1024,
  canvasMaxAreaInBytes: 64 * 1024 * 1024,
  // the parser fetches cMaps, fonts and ICC data itself, from our own files, through relative addresses: no round trip to a page that does not exist in a worker
  useWorkerFetch: true,
  cMapUrl: '/cmaps/',
  cMapPacked: true,
  standardFontDataUrl: '/standard_fonts/',
  iccUrl: '/iccs/',
} as const;

/** `annotationMode: 0` is PDF.js's DISABLE: no annotation and no link layer is ever drawn, also for a stored file shown later (P-M3). */
export const PDFJS_RENDER_OPTIONS = { annotationMode: 0 } as const;
