// STORY-008 AC-2 (S5-A8), golden: the type suggester on the text layer of every digital synthetic fixture. The suggestion equals `expected.json` document.type at or above `typeAccuracy` of golden.config.json,
// AND every non-lab fixture is right on its own (26 of the 33 digital fixtures are lab reports, so an always-"lab report" suggester would reach about 0.79 and must not pass), AND the plain letter fx37 is "other".
// Failure messages name fixture id and kind only, never text or an expected-versus-received value (security 2.9). Synthetic data only; no path of the private folder.
import { beforeAll, describe, expect, it } from 'vitest';
import { suggestDocumentType } from '../../src/extraction/doc-type.ts';
import { suggestForUpload } from '../../src/extraction/metadata.ts';
import { POOL, POOL_IDS, GOLDEN_TODAY, targetOf, textRuns } from './metadata-harness.ts';

/** the type the upload screens get: the one call on the positioned text of the PDF engine */
const productType = (r: { pages: Parameters<typeof suggestForUpload>[0] }) => suggestForUpload(r.pages, POOL, POOL_IDS, GOLDEN_TODAY).type.type;
const NON_LAB = ['fx28', 'fx29', 'fx30', 'fx31', 'fx32', 'fx33', 'fx37'];

describe('STORY-008 AC-2 golden: the suggested type on the digital fixtures', () => {
  beforeAll(async () => { await textRuns(); }, 120_000);
  it('STORY-008 AC-2 the harness found at least 30 digital fixtures with a text layer, and the seven non-lab ones are among them', async () => {
    const runs = await textRuns();
    expect(runs.length).toBeGreaterThanOrEqual(30);
    for (const p of NON_LAB) expect(runs.some((r) => r.fx.id.startsWith(p)), `${p} is in the run`).toBe(true);
    expect(runs.every((r) => r.text.length > 0), 'every digital fixture has text').toBe(true);
  });

  it('STORY-008 AC-2 the suggested type equals expected.document.type on at least the typeAccuracy target', async () => {
    const runs = await textRuns();
    const wrong: string[] = [];
    for (const r of runs) if (productType(r) !== r.fx.expected.document.type) wrong.push(r.fx.id.slice(0, 4));
    const accuracy = (runs.length - wrong.length) / runs.length;
    expect(accuracy, `typeAccuracy ${accuracy.toFixed(3)} of ${runs.length}; wrong: ${wrong.join(', ') || 'none'}`).toBeGreaterThanOrEqual(targetOf('typeAccuracy'));
  });

  it('STORY-008 AC-2 every non-lab fixture is right on its own: vaccination, bill, insurance policy, consultation note, discharge summary, imaging report, and the plain letter as other', async () => {
    const runs = await textRuns();
    for (const p of NON_LAB) {
      const r = runs.find((x) => x.fx.id.startsWith(p))!;
      const got = { type: productType(r) };
      expect(got.type === r.fx.expected.document.type, `${p}: the suggested type is the expected one`).toBe(true);
    }
  });

  it('STORY-008 AC-2 the plain letter (fx37) is "other" with the suggested flag off, and a lab report that is suggested has the flag on', async () => {
    const runs = await textRuns();
    const letter = suggestDocumentType(runs.find((x) => x.fx.id.startsWith('fx37'))!.text);
    expect(letter.type).toBe('other');
    expect(letter.suggested).toBe(false);
    const lab = suggestDocumentType(runs.find((x) => x.fx.id.startsWith('fx01'))!.text);
    expect(lab).toMatchObject({ type: 'lab_report', suggested: true });
  });

  it('STORY-008 AC-2 the suggester does not just say lab report: at least six different types are suggested over the run, and the type is a function of the text (a fixture with its text emptied is "other")', async () => {
    const runs = await textRuns();
    const seen = new Set(runs.map((r) => suggestDocumentType(r.text).type));
    expect(seen.size).toBeGreaterThanOrEqual(6);
    expect(suggestDocumentType('').type).toBe('other');
  });

  it('STORY-008 AC-2 the answer reads the page text alone: the same fixture\'s text split into pages or joined gives the same type', async () => {
    const runs = await textRuns();
    for (const r of runs.filter((x) => x.texts.length > 1)) expect(suggestDocumentType(r.texts.join('\n')).type === suggestDocumentType(r.text).type, `${r.fx.id.slice(0, 4)}: page breaks do not change the type`).toBe(true);
  });
});
