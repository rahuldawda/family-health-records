// STORY-006 AC3 and AC8: may the bytes of a PDF be kept as they are, or do they hold a picture with hidden details? Asked by the "never larger" rule of optimise.ts. No text of a file is returned.
import { unpack } from './filters.ts';
import { inlineDetails } from './inline-pictures.ts';
import { DEFAULT_LIMITS } from './limits.ts';
import { latin1, makePace } from './pace.ts';
import { cleanPicture, hasDetailWords, isJp2, isJpxCodestream, type PictureKind } from './pictures.ts';

const PACKED_OTHERWISE = /\/(A85|ASCII85Decode|AHx|ASCIIHexDecode|LZW|LZWDecode|RL|RunLengthDecode)(?![A-Za-z0-9])/;
/** True when any stream, on a page or left behind in the file, is a picture or draws a picture with something to take out. Also true when one cannot be opened here: then nobody can say that it is clean. */
export async function hasPictureDetails(pdf: Uint8Array): Promise<boolean> {
  const t0 = Date.now(); const pace = makePace(undefined, () => { if (Date.now() - t0 >= DEFAULT_LIMITS.timeoutMs) throw new RangeError('time'); });
  let left = DEFAULT_LIMITS.maxInflatedBytes; let last = 0;
  const charge = (n: number): void => { left -= n; if (left < 0) throw new RangeError('budget'); };
  const re = /(?<!end)stream\r?\n/g; let m: RegExpExecArray | null;
  try {
    const text = await latin1(pdf, pace);
    while ((m = re.exec(text)) !== null) {
      const start = m.index + m[0].length; const end = text.indexOf('endstream', start);
      if (end < 0) break;
      re.lastIndex = end + 9;
      await pace();
      const before = text.slice(last, m.index); const dict = before.slice(before.lastIndexOf('obj') + 1); last = end;
      if (PACKED_OTHERWISE.test(dict)) return true;
      const raw = pdf.subarray(start, end); const open = (raw[0]! & 0x0f) === 8 ? await unpack(['FlateDecode'], [], raw, charge, pace) : null;
      let opened = false;
      for (const b of open ? [raw, open.bytes] : [raw]) {
        const kind: PictureKind | null = isJp2(b) || isJpxCodestream(b) ? 'jpx' : b[0] === 0xff && b[1] === 0xd8 ? 'jpeg' : null;
        if (kind === null) { if (await inlineDetails(b, charge, pace)) return true; continue; }
        opened = true;
        const r = await cleanPicture(kind, b, pace);
        if (r instanceof Uint8Array || r === 'crowded' || (r === 'unclear' && hasDetailWords(await latin1(b, pace)))) return true;
      }
      if (!opened && /\/(DCT|JPXDecode)/.test(dict)) return true;
    }
  } catch (e) { if (e instanceof RangeError) return true; throw e; }
  return false;
}
