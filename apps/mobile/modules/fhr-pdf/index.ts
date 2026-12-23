// THROWAWAY REFERENCE
import { stripActiveContent, type Inspected, type StripReason } from '@fhr/core/pdf';
export interface Chr { c: string; left: number; right: number; bottom: number; top: number }
export interface Item { text: string; x: number; y: number; w: number; h: number }
export function groupPdfiumChars(chars: Chr[], pageHeight: number): Item[] {
  const cs = chars.filter((c) => !/[\r\n\t]/.test(c.c) || c.c === ' ').slice().sort((a, b) => (Math.abs(b.bottom - a.bottom) > 0.5 * (a.top - a.bottom) ? b.bottom - a.bottom : a.left - b.left));
  const runs: Chr[][] = [];
  for (const c of cs) {
    const last = runs.at(-1); const prev = last?.at(-1);
    const avgW = last ? last.reduce((s, x) => s + (x.right - x.left), 0) / last.length : 0;
    if (last && prev && Math.abs(prev.bottom - c.bottom) <= 0.5 * (prev.top - prev.bottom) && c.left - prev.right <= 2 * avgW) last.push(c); else runs.push([c]);
  }
  const out: Item[] = [];
  for (const r of runs) {
    let a = 0; let b = r.length; while (a < b && r[a]!.c.trim() === '') a++; while (b > a && r[b - 1]!.c.trim() === '') b--;
    const t = r.slice(a, b); if (t.length === 0) continue;
    const left = t[0]!.left; const right = t.at(-1)!.right; const top = Math.max(...t.map((x) => x.top)); const bottom = Math.min(...t.map((x) => x.bottom));
    out.push({ text: t.map((x) => x.c).join(''), x: left, y: pageHeight - top, w: right - left, h: top - bottom });
  }
  return out.sort((p, q) => (Math.abs(p.y - q.y) > 1 ? p.y - q.y : p.x - q.x));
}
interface Deps { service: { inspect(p: string): Promise<{ pageCount: number; pages: { page: number; width: number; height: number; chars: Chr[] }[] }>; stop(): Promise<void> }; readFile(p: string): Promise<Uint8Array>; writeTemp(b: Uint8Array): Promise<{ path: string; remove(): Promise<void> }>; digest(b: Uint8Array): Promise<string>; timeoutMs?: number }
const CODES: Record<string, StripReason> = { oom: 'too_large', password: 'encrypted', crash: 'unreadable', bad_pdf: 'unreadable' };
export function createAndroidEngines(d: Deps) {
  const limit = <T,>(p: Promise<T>) => new Promise<T>((res, rej) => { const t = setTimeout(() => rej({ code: 'timeout' }), d.timeoutMs ?? 30000); p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); }); });
  async function ask(bytes: Uint8Array) { const t = await d.writeTemp(bytes); try { return await limit(d.service.inspect(t.path)); } finally { await t.remove(); } }
  return {
    async positioned(path: string) { const r = await ask(await d.readFile(path)); return r.pages.map((p) => ({ page: p.page, width: p.width, height: p.height, items: groupPdfiumChars(p.chars, p.height) })); },
    async prepare(path: string, o: { keepPages?: number[]; limits?: object; signal?: AbortSignal } = {}) {
      const bytes = await d.readFile(path); let last: string | null = null; let n = 0;
      const inspect = async (b: Uint8Array): Promise<Inspected> => { n++; try { const r = await ask(b); return { pageCount: r.pageCount, pageTexts: r.pages.map((p) => groupPdfiumChars(p.chars, p.height).map((i) => i.text).join(' ')), hasJSActions: false, attachments: 0 }; } catch (e) { last = (e as { code?: string }).code ?? 'crash'; throw e; } };
      const r = await stripActiveContent(bytes, { inspect, ...(o.keepPages ? { keepPages: o.keepPages } : {}), ...(o.limits ? { limits: o.limits } : {}), ...(o.signal ? { signal: o.signal } : {}) });
      if (!r.ok) { const mapped = last === 'timeout' ? 'timeout' : last && CODES[last] && (last === 'oom' || last === 'password' || n === 1) ? CODES[last]! : r.reason; return { ok: false as const, reason: last === 'timeout' ? 'timeout' as const : mapped }; }
      const h = (await d.digest(r.bytes)).toLowerCase(); return { ok: true as const, bytes: r.bytes, sha256: h, pageCount: r.pageCount, keptPages: r.keptPages };
    },
  };
}
