// The strip budget (20 s) stays under the page watchdog of apps/web/src/engines/pipeline.ts (25 s), so a slow file ends in a clean timeout refusal and not in ended workers.
// S5-A3: the engine limits of the PDF strip, in a file of their own so the page can check a file's size without loading the strip and its PDF library.
export interface Limits { maxPages: number; maxObjects: number; maxInputBytes: number; maxInflatedBytes: number; timeoutMs: number }
// Interim values (ADR-010 open question 1): they limit the engine, they are not the upload cap (TL-7). They are relaxed only with evidence from the golden run and the Android measurements.
export const DEFAULT_LIMITS: Limits = { maxPages: 200, maxObjects: 100_000, maxInputBytes: 64 * 1024 * 1024, maxInflatedBytes: 50 * 1024 * 1024, timeoutMs: 20_000 };
