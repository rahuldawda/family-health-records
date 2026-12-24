// STORY-006 H3 (engine self-test): the longest JS-thread block is one the product would have. The temporary copy of a test file (4.8 MB of base64 for many-objects) is made as the product makes it, in slices
// that yield, and it is inside the measurement, with the hand-over of the string to the native side.
import { describe, expect, it, vi } from 'vitest';
import * as base64 from '../modules/fhr-pdf/base64.ts';
import { manyObjects } from '../modules/fhr-pdf/many-objects.ts';
import { timedPrepare } from '../modules/fhr-pdf/timed-prepare.ts';
import { countObjects } from '../modules/fhr-pdf/preflight.ts';

describe('STORY-006 H3 what the self-test times as a JS-thread block', () => {
  it('STORY-006 H3 the meter covers writing the temporary copy and the engine call, and the copy is removed', async () => {
    const events: string[] = [];
    const file = {
      write: async (b64: string) => { events.push(`write ${b64}`); return 'p'; },
      remove: async (path: string) => { events.push(`remove ${path}`); },
    };
    const meter = { lap: () => { events.push('lap'); return 7; } };
    const out = await timedPrepare(meter, file, new Uint8Array([1, 2, 3]), async (path) => { events.push(`prepare ${path}`); return 'refused'; });
    expect(events).toEqual(['lap', 'write AQID', 'prepare p', 'lap', 'remove p']);
    expect(out).toMatchObject({ r: 'refused', blockMs: 7 });
  });
  it('STORY-006 H3 the copy is made with the encoder that yields, never the one-go one', async () => {
    const oneGo = vi.spyOn(base64, 'encodeBase64');
    const yielding = vi.spyOn(base64, 'encodeBase64Async');
    const bytes = manyObjects(10);
    await timedPrepare({ lap: () => 0 }, { write: async () => 'p', remove: async () => {} }, bytes, async () => null);
    expect(yielding).toHaveBeenCalledWith(bytes);
    expect(oneGo.mock.calls.some(([b]) => b === bytes)).toBe(false);
  });
  it('STORY-006 H3 the refusal of a file with too many objects reads no more than one chunk past the limit', async () => {
    const bytes = manyObjects(100_500);
    const r = await countObjects(bytes, 1000, 1 << 16);
    expect(r.over).toBe(true);
    expect(r.count).toBeLessThan(1000 + (1 << 16) / 20);
  });
});
