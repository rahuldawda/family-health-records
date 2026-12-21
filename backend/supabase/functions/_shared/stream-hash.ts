// S5-A6 (STORY-006 R3, security R3.4): read a stored object in chunks and hash it incrementally, so memory stays bounded whatever the Edge Function memory limit is.
// Pure: no Deno global, no console, no network. The digest is injected (complete-upload passes the incremental Sha256 of ./sha256.ts), so the cap logic is testable.
// Refuses as soon as the bytes read pass `maxBytes` or `expectedBytes`, without reading the rest, and when the stream ends short of `expectedBytes`.
export type Digest = (chunks: AsyncIterable<Uint8Array>) => Promise<ArrayBuffer | Uint8Array>;
export type StreamHash = { ok: true; hex: string; head: Uint8Array; bytes: number } | { ok: false };

class Refused extends Error {}

const hex = (b: ArrayBuffer | Uint8Array): string => Array.from(b instanceof Uint8Array ? b : new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');

export async function hashStream(body: ReadableStream<Uint8Array> | null, opts: { maxBytes: number; expectedBytes: number }, digest: Digest): Promise<StreamHash> {
  if (!body) return { ok: false };
  const limit = Math.min(opts.maxBytes, opts.expectedBytes);
  const head = new Uint8Array(16); let headLen = 0; let total = 0;
  const reader = body.getReader();
  async function* chunks(): AsyncGenerator<Uint8Array> {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      total += value.byteLength;
      if (total > limit) throw new Refused();
      if (headLen < 16) { const n = Math.min(16 - headLen, value.byteLength); head.set(value.subarray(0, n), headLen); headLen += n; }
      yield value;
    }
  }
  try {
    const d = await digest(chunks());
    if (total !== opts.expectedBytes) return { ok: false };
    return { ok: true, hex: hex(d), head: head.subarray(0, headLen), bytes: total };
  } catch (e) {
    if (e instanceof Refused) { await reader.cancel().catch(() => undefined); return { ok: false }; }
    throw e;
  } finally { reader.releaseLock?.(); }
}
