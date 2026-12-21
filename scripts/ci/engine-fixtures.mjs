// The fixtures the engine decisions are made on (S5-A5, D4a H2): the same names on the web side (engine-decisions.mjs, Node) and on the emulator (the app's engine self-test, which gets them from
// write-engine-fixtures.mjs). The files come from fixtures/hostile/hostile-pdfs.mjs: synthetic, no real data. `keepPages` is what the strip is asked to keep.
import * as fx from '../../fixtures/hostile/hostile-pdfs.mjs';
import { manyObjects } from '../../apps/mobile/modules/fhr-pdf/many-objects.ts';

export const FIXTURES = {
  'clean-3': { make: () => fx.clean(3) },
  'hostile-e1': { make: () => fx.hostileE1(), keepPages: [1, 3] },
  'font-matrix-canary': { make: () => fx.fontMatrixCanary() },
  encrypted: { make: () => fx.encrypted() },
  'not-pdf': { make: () => fx.notPdf() },
  truncated: { make: () => fx.truncated() },
  'flate-bomb': { make: () => fx.flateBomb(64) },
  'many-pages-201': { make: () => fx.manyPages(201) },
  'names-in-stream': { make: () => fx.namesInStream('/JavaScript') },
  'names-in-flate-stream': { make: () => fx.namesInFlateStream('/JavaScript') },
  'many-objects': { make: () => manyObjects(100_500) },
};
// The fixtures of D4a H5 (caps): the self-test times these and records whether the app stayed alive and nothing was stored.
export const CAP_FIXTURES = ['flate-bomb', 'many-objects'];
