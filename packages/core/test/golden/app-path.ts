// What the APPS accept without a person (not a test). Both apps read a report with `readLayouts` (parser, holds and the whole-file rules), not with `extractValues`, which the
// STORY-013 floor test counts. Used by STORY-117.auto-accept-app-path.test.ts (web layouts) and apps/mobile/test/STORY-117.auto-accept-app-path.test.ts (Android geometry).
import { readFileSync } from 'node:fs';
import type { PositionedText } from '../../src/extraction/parse.ts';
import { parseThresholds } from '../../src/extraction/route.ts';
import raw from '../../src/extraction/thresholds.json' with { type: 'json' };
import { readLayouts } from '../../src/extraction/values.ts';
import { pageImages, pdfMetadata } from '../../src/pdf/graphics.ts';
import { digitalFixtures, matchValues, type Fixture } from './harness.ts';

/** Measured with the device switch forced ON, whatever thresholds.json says. */
const ON = parseThresholds({ ...raw, autoAcceptOn: true });
/** The owner's floor per platform (OD-040): of the 160 expected values of the synthetic digital fixtures. Only ever raised (OD-006). */
export const OWNER_FLOOR = { web: 107, android: 102 } as const;

export interface AppPath { fixtures: number; expected: number; accepted: number; wrong: string[] }

export async function measureAppPath(textOf: (fx: Fixture) => Promise<PositionedText[]>): Promise<AppPath> {
  const result: AppPath = { fixtures: 0, expected: 0, accepted: 0, wrong: [] };
  for (const fx of digitalFixtures()) {
    const bytes = new Uint8Array(readFileSync(fx.pdf!));
    const found = await pageImages(bytes);
    if (!found.ok) throw new Error(`${fx.id}: ${found.reason}`);
    const pages = (await textOf(fx)).map((p, i) => ({ ...p, images: found.pages[i]?.images, invisibleText: found.pages[i]?.invisibleText }));
    const read = await readLayouts({ pages, metadata: await pdfMetadata(bytes) }, ON);
    const out = matchValues(fx.expected.values, read?.values ?? []);
    result.fixtures++;
    result.expected += fx.expected.values.length;
    for (const p of out.pairs) {
      if (p.predicted.verification_status !== 'auto_accepted') continue;
      const bad = [...p.wrong, ...(p.predicted.page === p.expected.page ? [] : ['page']), ...(p.predicted.ref_low === p.expected.ref_low ? [] : ['ref_low']), ...(p.predicted.ref_high === p.expected.ref_high ? [] : ['ref_high'])];
      if (bad.length === 0) result.accepted++;
      else result.wrong.push(`${fx.id} ${p.expected.marker_code} ${bad.join(',')}`);
    }
    for (const x of out.extra) if (x.verification_status === 'auto_accepted') result.wrong.push(`${fx.id} extra row ${x.marker_code}`);
  }
  return result;
}
