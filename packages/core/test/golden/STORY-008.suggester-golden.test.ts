// STORY-008 AC-2 (S5-A8) golden: the type suggester on the text layer of every digital fixture (PDF.js, the web text path). The six non-lab fixtures and the plain letter (fx37 = other) are each checked on their own,
// so an always-"lab report" suggester cannot pass on accuracy alone. Failure messages hold fixture ids and type keys only, never report text. Synthetic fixtures only.
import { describe, expect, it } from 'vitest';
import { suggestDocumentType } from '../../src/extraction/doc-type.ts';
import { pageTextsOf } from '../../src/extraction/metadata.ts';
import { digitalFixtures, goldenConfig, textLayer } from './harness.ts';

const cfg = goldenConfig() as unknown as { suggest: { floors: Record<string, number>; targets: Record<string, number> } };
const target = (k: string): number => Math.max(cfg.suggest.floors[k]!, cfg.suggest.targets[k] ?? 0);
const runs = async () => Promise.all(digitalFixtures().map(async (fx) => ({ fx, got: suggestDocumentType(pageTextsOf(await textLayer(fx)).join('\n')) })));

describe('STORY-008 AC-2 type suggestion on the digital fixtures', () => {
  it('STORY-008 the harness found at least 30 digital fixtures', () => { expect(digitalFixtures().length).toBeGreaterThanOrEqual(30); });
  it('STORY-008 accuracy meets the target and every non-lab fixture (and the letter) is right on its own', async () => {
    const all = await runs();
    const wrong = all.filter((r) => r.got.type !== r.fx.expected.document.type).map((r) => `${r.fx.id}: want ${r.fx.expected.document.type} got ${String(r.got.type)}`);
    const acc = 1 - wrong.length / all.length;
    expect(acc, `wrong: ${wrong.join('; ')}`).toBeGreaterThanOrEqual(target('typeAccuracy'));
    for (const r of all.filter((x) => x.fx.expected.document.type !== 'lab_report')) expect(r.got, r.fx.id).toEqual({ type: r.fx.expected.document.type, suggested: r.fx.expected.document.type !== 'other' });
  });
  it('STORY-008 fx37 (a plain letter) is "other"; nothing typical is "other", not suggested', async () => {
    const fx37 = (await runs()).find((r) => r.fx.id.startsWith('fx37'))!;
    expect(fx37.got.type).toBe('other');
    expect(suggestDocumentType('')).toEqual({ type: 'other', suggested: false });
  });
});
