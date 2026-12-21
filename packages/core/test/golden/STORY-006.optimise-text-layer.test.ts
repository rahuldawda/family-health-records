// STORY-006 AC1 (golden, S5-A4): every digital fixture is optimised (active content stripped first, the pages `expected.json` lists as removable taken out) and the output opens in the PDF library, has the pages that
// were kept, and the text of every kept page equals the input's (whitespace normalised). Never larger than the input (AC3). No fixture ends with the "Not optimised" label (the fallback is for faults, and these
// are clean files), and no output holds an active name (AC8). Module under test: optimise.ts. Contract: docs/testing/s5/S5-A4.md. Synthetic fixtures only.
import { describe, expect, it } from 'vitest';
import { optimiseDigital } from '../../src/extraction/optimise.ts';
import { findActiveNames } from '../../src/extraction/verify.ts';
import { inspect, view } from '../helpers/pdf-scan.ts';
import { bytesOf, digitalFixtures } from './removal-harness.ts';

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
const digits = async (b: Uint8Array) => (await view(b)).pageTexts.map((t) => (t.match(/\d/g) ?? []).length);

describe('STORY-006 AC1 the text layer of every kept page survives the optimisation', () => {
  const fixtures = digitalFixtures();
  it('STORY-006 AC1 there are at least 20 digital fixtures, and some have pages to remove', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(20);
    expect(fixtures.filter((f) => f.expected.expected_removed_pages.length > 0).length).toBeGreaterThanOrEqual(2);
  });

  it('STORY-006 AC1 for every fixture, with the listed pages removed: it opens, the kept pages have the input text, the page count is the original minus the removed, and it is not larger', async () => {
    const bad: string[] = []; let labelled = 0;
    for (const fx of fixtures) {
      const input = bytesOf(fx); const remove = fx.expected.expected_removed_pages;
      const r = await optimiseDigital(input, { inspect, candidates: digits, plan: { remove, kinds: remove.map((p) => fx.expected.pages.find((x) => x.page === p)!.kind) } });
      if (!r.ok) { bad.push(`${fx.id}: refused ${r.reason}`); continue; }
      if (r.label !== null) { labelled++; bad.push(`${fx.id}: labelled ${r.label}`); }
      const src = await view(input); const out = await view(r.bytes);
      const removedHere = r.removedPageCount === 0 ? [] : remove;
      const keptPages = src.pageTexts.map((_, i) => i + 1).filter((p) => !removedHere.includes(p));
      if (out.pageCount !== keptPages.length) bad.push(`${fx.id}: pages ${out.pageCount}, want ${keptPages.length}`);
      else if (keptPages.some((p, k) => norm(src.pageTexts[p - 1]!) !== norm(out.pageTexts[k]!))) bad.push(`${fx.id}: text of a kept page changed`);
      if (r.bytes.length > input.length) bad.push(`${fx.id}: larger (${input.length} -> ${r.bytes.length})`);
      if (findActiveNames(r.bytes).length > 0) bad.push(`${fx.id}: active name in the output`);
      if (r.removedPageCount !== removedHere.length) bad.push(`${fx.id}: count ${r.removedPageCount}`);
      if (r.bytesBefore !== input.length || r.bytesAfter !== r.bytes.length) bad.push(`${fx.id}: sizes not recorded`);
    }
    expect(labelled).toBe(0);
    expect(bad).toEqual([]);
  }, 300_000);

  it('STORY-006 AC1 every fixture optimised with nothing removed keeps all its pages and text, and never grows', async () => {
    const bad: string[] = [];
    for (const fx of fixtures) {
      const input = bytesOf(fx);
      const r = await optimiseDigital(input, { inspect });
      if (!r.ok) { bad.push(`${fx.id}: refused ${r.reason}`); continue; }
      const src = await view(input); const out = await view(r.bytes);
      if (JSON.stringify(out.pageTexts.map(norm)) !== JSON.stringify(src.pageTexts.map(norm))) bad.push(`${fx.id}: text changed`);
      if (r.bytes.length > input.length) bad.push(`${fx.id}: larger`);
    }
    expect(bad).toEqual([]);
  }, 300_000);
});
