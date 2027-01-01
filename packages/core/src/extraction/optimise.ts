// S5-A4 (STORY-006 AC1, AC3, AC8, AC9, AC10; STORY-007; DOCUMENT_PIPELINE 3.3 and 3.4): the optimisation of a digital PDF. Order: (1) active content is stripped first (the A3 strip, SR-40) and a refusal
// there is final: nothing is stored, not even as "Not optimised". (2) The pages of the plan are removed in the same pass. (3) The result is verified. (4) Never larger: when the result is not smaller than
// the input, and the input itself holds no active name and no picture with hidden details (EXIF, XMP, GPS), the input bytes are kept and no page counts as removed. (5) When the removal fails or does not verify, the stripped copy of the whole file is the
// result, labelled `not_optimised` (OD-013, AC10). A digital page is never rasterised and the text layer is never touched. Never throws; a result carries numbers, codes and kinds, no text of the file.
import { hasPictureDetails } from '../pdf/pictures.ts';
import { stripActiveContent, type Inspect, type Limits, type StripReason } from '../pdf/strip.ts';
import { findActiveNames, verifyOptimised } from './verify.ts';

export interface OptimiseOptions {
  inspect: Inspect; plan?: { remove: readonly number[]; kinds: readonly string[] }; candidates?: (bytes: Uint8Array) => Promise<number[]>;
  limits?: Partial<Limits>; signal?: AbortSignal; strip?: typeof stripActiveContent;
}
export type OptimiseResult =
  | { ok: true; bytes: Uint8Array; bytesBefore: number; bytesAfter: number; pageCount: number; removedPageCount: number; removedPageKinds: string[]; kept: 'optimised' | 'original'; label: null | 'not_optimised' }
  | { ok: false; reason: StripReason };

export async function optimiseDigital(input: Uint8Array, opts: OptimiseOptions): Promise<OptimiseResult> {
  const strip = opts.strip ?? stripActiveContent;
  const base = { inspect: opts.inspect, ...(opts.limits ? { limits: opts.limits } : {}), ...(opts.signal ? { signal: opts.signal } : {}) };
  try {
    // 1. the whole file, cleaned: also the fallback
    const whole = await strip(input, base);
    if (!whole.ok) return { ok: false, reason: whole.reason };
    const total = whole.pageCount;
    const remove = [...(opts.plan?.remove ?? [])]; const kinds = [...(opts.plan?.kinds ?? [])];
    if (remove.some((p, i) => !Number.isInteger(p) || p < 1 || p > total || (i > 0 && p <= remove[i - 1]!)) || remove.length >= total && remove.length > 0) return { ok: false, reason: 'bad_pages' };

    // 2 and 3. the pages of the plan taken out in one pass, then verified
    let chosen = { bytes: whole.bytes, removed: 0, kinds: [] as string[] }; let label: 'not_optimised' | null = null;
    if (remove.length > 0) {
      const keep = Array.from({ length: total }, (_, i) => i + 1).filter((p) => !remove.includes(p));
      let good = false; let out: Uint8Array | null = null;
      const r = await strip(input, { ...base, keepPages: keep });
      if (r.ok) {
        out = r.bytes;
        try {
          const before = await opts.inspect(input.slice()); const after = await opts.inspect(out.slice());
          const cb = opts.candidates ? await opts.candidates(input.slice()) : undefined; const ca = opts.candidates ? await opts.candidates(out.slice()) : undefined;
          const v = verifyOptimised({ before, after, removedPages: remove, ...(cb && ca ? { candidatesBefore: cb, candidatesAfter: ca } : {}), bytesBefore: input.length, bytesAfter: out.length });
          good = v.failed.filter((f) => f !== 'size').length === 0; // a larger result is not a fault: step 4 keeps the input in that case
        } catch { good = false; }
      }
      if (good && out) chosen = { bytes: out, removed: remove.length, kinds }; else label = 'not_optimised';
    }

    // 4. never larger than the input, unless the input holds active content or a picture with hidden details (then it is never kept)
    if (chosen.bytes.length >= input.length && findActiveNames(input).length === 0 && !(await hasPictureDetails(input))) {
      return { ok: true, bytes: input, bytesBefore: input.length, bytesAfter: input.length, pageCount: total, removedPageCount: 0, removedPageKinds: [], kept: 'original', label };
    }
    return {
      ok: true, bytes: chosen.bytes, bytesBefore: input.length, bytesAfter: chosen.bytes.length, pageCount: total - chosen.removed, removedPageCount: chosen.removed, removedPageKinds: chosen.kinds,
      kept: 'optimised', label,
    };
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
}
