// STORY-108 (security H-A, H-B, M-D): the clinical-data-specialist's synthetic reports of fixtures/holds, read as the web reads a PDF, with the auto-accept switch ON. A `wait` value waits and an
// `ok` value (the controls) is accepted, so the holds are proved by their rules and not by the shipped switch.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import raw from '../src/extraction/thresholds.json' with { type: 'json' };
import { parseThresholds } from '../src/extraction/route.ts';
import { readLayouts } from '../src/extraction/values.ts';
import { pageImages, pdfMetadata } from '../src/pdf/graphics.ts';
import { textLayer } from './golden/harness.ts';

const ON = parseThresholds({ ...raw, autoAcceptOn: true });
const root = fileURLToPath(new URL('../../../fixtures/holds/', import.meta.url));
interface Case { values: { printed_name: string; value_text: string; outcome: 'wait' | 'ok' }[] }

describe('STORY-108 the hold fixtures', () => {
  it.each(readdirSync(root).sort())('STORY-108 %s', async (id) => {
    const expected = JSON.parse(readFileSync(`${root}${id}/expected.json`, 'utf8')) as Case;
    const bytes = new Uint8Array(readFileSync(`${root}${id}/report.pdf`));
    const found = await pageImages(bytes);
    if (!found.ok) throw new Error(found.reason);
    const pages = (await textLayer({ pdf: `${root}${id}/report.pdf` } as never)).map((p, i) => ({ ...p, images: found.pages[i]?.images, invisibleText: found.pages[i]?.invisibleText }));
    const r = await readLayouts({ pages, metadata: await pdfMetadata(bytes) }, ON);
    const got = r!.values.map((v) => `${v.value_original} ${v.verification_status === 'auto_accepted' ? 'ok' : 'wait'}`);
    // ha10 and ha11 (controls) print a creatinine of 80 mg/dL, above its possible range: they wait by the range. Their headings must still hold nothing: the test is kept.
    const byRange = /^ha1[01]-/.test(id);
    expect(got.sort()).toEqual(expected.values.map((v) => `${v.value_text} ${byRange ? 'wait' : v.outcome}`).sort());
    if (byRange) expect(r!.values.map((v) => [v.marker_code, v.hold])).toEqual([['CREAT', 'outside_possible_range']]);
  });
});
