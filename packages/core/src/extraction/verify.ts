// S5-A4 (STORY-006 AC1 and AC3, DOCUMENT_PIPELINE 3.4): the checks made on an optimised file before it is stored, and the scan for active names that decides whether the original bytes may be kept.
// Verdicts carry codes only, never text of a page.
import { Unzlib } from 'fflate';
import { DEFAULT_LIMITS } from '../pdf/limits.ts';

export interface EngineView { pageCount: number; pageTexts: string[]; hasJSActions: boolean; attachments: number }
export type Failure = 'page_count' | 'text' | 'candidates' | 'size' | 'active_content';
export interface VerifyInput {
  before: EngineView; after: EngineView; removedPages: readonly number[]; candidatesBefore?: readonly number[]; candidatesAfter?: readonly number[]; bytesBefore: number; bytesAfter: number;
}
const norm = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** 3.4 steps 2 to 5 and the active-content check, every failure listed: the page count is the original minus the removed pages, the text of every kept page is the same, the candidates are the same, and it is not larger. */
export function verifyOptimised(i: VerifyInput): { ok: boolean; failed: Failure[] } {
  const failed: Failure[] = [];
  const removed = new Set(i.removedPages);
  const validRemoval = removed.size === i.removedPages.length && i.removedPages.every((p) => Number.isInteger(p) && p >= 1 && p <= i.before.pageCount);
  if (!validRemoval || i.after.pageCount !== i.before.pageCount - removed.size) failed.push('page_count');
  const keptOf = <T>(xs: readonly T[]): T[] => xs.filter((_, k) => !removed.has(k + 1));
  const want = keptOf(i.before.pageTexts).map(norm); const got = i.after.pageTexts.map(norm);
  if (want.length !== got.length || want.some((t, k) => t !== got[k])) failed.push('text');
  if (i.candidatesBefore && i.candidatesAfter) {
    const c = keptOf(i.candidatesBefore);
    if (c.length !== i.candidatesAfter.length || c.some((n, k) => n !== i.candidatesAfter![k])) failed.push('candidates');
  }
  if (i.bytesAfter > i.bytesBefore) failed.push('size');
  if (i.after.hasJSActions || i.after.attachments !== 0) failed.push('active_content');
  return { ok: failed.length === 0, failed };
}

// ---------- the scan for active names (ADR-010 step 6b): in the file, also written with #xx, and in every inflatable stream, within the inflate budget
const ACTIVE = ['JS', 'JavaScript', 'Launch', 'OpenAction', 'EmbeddedFile', 'EmbeddedFiles', 'FileAttachment', 'Filespec', 'AA', 'RichMedia', 'SubmitForm', 'ImportData', 'GoToR', 'Metadata'] as const;
const CHUNK = 16384;
const latin1 = (b: Uint8Array): string => { const parts: string[] = []; for (let i = 0; i < b.length; i += CHUNK) parts.push(String.fromCharCode(...b.subarray(i, Math.min(b.length, i + CHUNK)))); return parts.join(''); };
const decode = (s: string): string => s.replace(/#([0-9a-fA-F]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));

/** The active names found in the bytes, sorted, no duplicates. Not a PDF, or empty: none. Inflating stops at the budget of the strip (a bomb is the strip's refusal to give, not this scan's). */
export function findActiveNames(bytes: Uint8Array): string[] {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) return [];
  const text = latin1(bytes); const texts: string[] = [text]; let inflated = 0;
  const re = /(?<!end)stream\r?\n/g; let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const start = m.index + m[0].length; const end = text.indexOf('endstream', start);
    if (end < 0) break;
    re.lastIndex = end + 9;
    try {
      const chunks: Uint8Array[] = [];
      const z = new Unzlib((c) => { inflated += c.length; if (inflated > DEFAULT_LIMITS.maxInflatedBytes) throw new RangeError('budget'); chunks.push(c); });
      z.push(bytes.subarray(start, end), true);
      const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0)); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
      texts.push(latin1(all));
    } catch (e) { if (e instanceof RangeError) break; }
  }
  const all = texts.map(decode);
  return ACTIVE.filter((n) => all.some((t) => new RegExp(`/${n}(?![A-Za-z0-9_.\\-])`).test(t))).sort();
}
