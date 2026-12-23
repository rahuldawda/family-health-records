// STORY-006 AC8 (SR-40, golden, S5-A3): the strip function over every synthetic report fixture and the hostile set. For every report, the output has the same pages and the same text as the input and
// none of the active objects (checked by two independent views: a raw scan with inflating, and PDF.js); with the pages marked removable dropped, the text of a dropped page is nowhere in the file (STORY-007's
// canary rule); and the share of files refused by the fail-closed check (a font or image whose bytes happen to contain a name) is measured and has a floor (ADR-010 step 6).
// Module under test: packages/core/src/pdf/strip.ts (contract: docs/testing/s5/S5-A3.md). Synthetic data only.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { stripActiveContent } from '../../src/pdf/strip.ts';
import { ACTIVE_NAMES, DROPPED_KEYS, inspect, namesIn, stringsIn, view } from '../helpers/pdf-scan.ts';
// @ts-expect-error plain ESM script shared with the web e2e
import * as hostile from '../../../../fixtures/hostile/hostile-pdfs.mjs';

const ROOT = fileURLToPath(new URL('../../../..', import.meta.url));
const FIXTURES = join(ROOT, 'fixtures/reports');
// The share of the report fixtures that may be refused by the fail-closed check. 0.05 is the qa-lead's floor until the first golden run shows the real rate (ADR-010: "the golden set measures its rate");
// the developer may only lower it (the file golden.config.json of S5-A2 is where targets live once that branch is in).
const MAX_FALSE_REFUSAL = 0.05;

interface Fx { id: string; pdf: string; pages: { page: number; kind: string; must_keep: boolean }[] }
const fixtures = (): Fx[] => readdirSync(FIXTURES).filter((d) => existsSync(join(FIXTURES, d, 'expected.json')) && existsSync(join(FIXTURES, d, 'report.pdf'))).sort().map((id) => {
  const e = JSON.parse(readFileSync(join(FIXTURES, id, 'expected.json'), 'utf8')) as { pages: Fx['pages'] };
  return { id, pdf: join(FIXTURES, id, 'report.pdf'), pages: e.pages };
});
const bytesOf = (f: Fx) => new Uint8Array(readFileSync(f.pdf));
const run = (f: Fx, keepPages?: number[]) => stripActiveContent(bytesOf(f), { inspect, ...(keepPages ? { keepPages } : {}) });
const cache = new Map<string, ReturnType<typeof run>>();
const all = (f: Fx) => { if (!cache.has(f.id)) cache.set(f.id, run(f)); return cache.get(f.id)!; };

describe('STORY-006 AC8 every report fixture, all pages kept', () => {
  it('STORY-006 AC8 there are fixtures to run (at least 20 with a PDF)', () => { expect(fixtures().length).toBeGreaterThanOrEqual(20); });

  it.each(fixtures().map((f) => [f.id, f] as const))('STORY-006 AC8 %s: the output of an accepted file has the same pages and the same text as its input, and none of the active names or dropped keys', async (_id, f) => {
      const bad: string[] = [];
      const r = await all(f); if (!r.ok) return;
      const a = await view(bytesOf(f)); const b = await view(r.bytes);
      if (b.pageCount !== a.pageCount) bad.push(`${f.id}: pages ${a.pageCount} -> ${b.pageCount}`);
      else if (JSON.stringify(b.pageTexts) !== JSON.stringify(a.pageTexts)) bad.push(`${f.id}: text changed`);
      const names = [...namesIn(r.bytes, ACTIVE_NAMES), ...namesIn(r.bytes, DROPPED_KEYS)];
      if (names.length) bad.push(`${f.id}: ${names.join(',')}`);
      if (b.hasJSActions || b.attachments || b.annotations || b.xmp) bad.push(`${f.id}: PDF.js still sees active content, annotations or XMP`);
      for (const k of ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate']) if (String(b.info[k] ?? '') !== '') bad.push(`${f.id}: Info ${k} kept`);
    expect(bad).toEqual([]);
  });

  it('STORY-006 AC8 the false refusals (fail closed) are rare, and a refusal is always the verification, never an unreadable file or a limit', async () => {
    const refused: string[] = [];
    for (const f of fixtures()) { const r = await all(f); if (!r.ok) refused.push(`${f.id}: ${r.reason}`); }
    expect(refused.filter((x) => !x.endsWith('verification_failed')), 'refused for another reason').toEqual([]);
    expect(refused.length / fixtures().length, refused.join('; ')).toBeLessThanOrEqual(MAX_FALSE_REFUSAL);
  });
});

describe('STORY-006 AC8 and STORY-007 with the pages marked removable dropped, the dropped text is gone from the file', () => {
  const droppable = () => fixtures().filter((f) => f.pages.some((p) => !p.must_keep) && f.pages.some((p) => p.must_keep));
  it('STORY-007 the fixtures include droppable pages', () => { expect(droppable().length, 'the fixtures include droppable pages').toBeGreaterThanOrEqual(3); });
  it.each(droppable().map((f) => [f.id, f] as const))('STORY-007 %s: the kept pages have their text, and a line of each dropped page is nowhere in the output (raw and inflated)', async (_id, f) => {
      const bad: string[] = [];
      const drop = f.pages.filter((p) => !p.must_keep).map((p) => p.page); const keep = f.pages.filter((p) => p.must_keep).map((p) => p.page);
      const src = await view(bytesOf(f)); const r = await run(f, keep);
      if (!r.ok) { expect(r.reason).toBe('verification_failed'); return; }
      const out = await view(r.bytes);
      if (JSON.stringify(out.pageTexts) !== JSON.stringify(keep.map((p) => src.pageTexts[p - 1]))) bad.push(`${f.id}: kept text differs`);
      const keptText = keep.map((p) => src.pageTexts[p - 1]).join(' ');
      for (const p of drop) {
        // text items of the dropped page that appear on no kept page: the page's own words
        const own = (src.pageTexts[p - 1] ?? '').split(/(?<=\.)\s|\s{2,}/).map((s) => s.trim()).filter((s) => s.length >= 12 && !keptText.includes(s)).slice(0, 5);
        if (own.length && stringsIn(r.bytes, own).length) bad.push(`${f.id}: text of dropped page ${p} survives`);
      }
    expect(bad).toEqual([]);
  });
});

describe('STORY-006 AC8 the hostile set (synthetic, built by fixtures/hostile/hostile-pdfs.mjs)', () => {
  it('STORY-006 AC8 JavaScript, embedded files, launch actions and annotations with actions: none of them in the output of the E1 fixture, text of the kept pages unchanged', async () => {
    const e1: Uint8Array = hostile.hostileE1();
    const r = await stripActiveContent(e1, { inspect, keepPages: [1, 3] });
    expect(r.ok).toBe(true); if (!r.ok) return;
    expect(namesIn(e1, ACTIVE_NAMES).length).toBeGreaterThanOrEqual(10);
    expect(namesIn(r.bytes, ACTIVE_NAMES)).toEqual([]);
    expect(stringsIn(r.bytes, [hostile.CANARY_REMOVED_PAGE, hostile.MARKERS.orphan, hostile.MARKERS.embedded])).toEqual([]);
    expect((await view(r.bytes)).pageTexts).toEqual([(await view(e1)).pageTexts[0], (await view(e1)).pageTexts[2]]);
  });
  it('STORY-006 AC8 the same input gives the same output (no clock, no randomness in the file)', async () => {
    const e1: Uint8Array = hostile.hostileE1();
    const a = await stripActiveContent(e1, { inspect, keepPages: [1, 3] }); const b = await stripActiveContent(e1, { inspect, keepPages: [1, 3] });
    expect(a.ok && b.ok && Buffer.from(a.bytes).equals(Buffer.from(b.bytes))).toBe(true);
  });
});
