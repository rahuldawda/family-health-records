// STORY-123 (golden): a synthetic health check-up of 86 rows (fixtures/checkup, built by fixtures/generator/checkup.mjs). How many of its printed names the dictionary of 56 tests knew, how many
// the grown one knows, and that the reader gives no row the code of another test. Synthetic numbers only.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import raw from '../../src/extraction/thresholds.json' with { type: 'json' };
import { matchMarker, nameKey } from '../../src/extraction/matching.ts';
import { parseThresholds } from '../../src/extraction/route.ts';
import { readLayouts } from '../../src/extraction/values.ts';
import { pageImages, pdfMetadata } from '../../src/pdf/graphics.ts';
import old from '../helpers/STORY-123.old-names.json' with { type: 'json' };
import { ROOT, textLayer } from './harness.ts';

const dir = join(ROOT, 'fixtures/checkup/ck01-health-check-per-test-headings-digital');
interface Row { marker_code: string; raw_name: string; value_text: string; unit: string; panel: string }
const { values: rows, synthetic } = JSON.parse(readFileSync(join(dir, 'expected.json'), 'utf8')) as { values: Row[]; synthetic: boolean };
const before = new Map(Object.entries(old.names as unknown as Record<string, string | [string, unknown]>).map(([n, a]) => [nameKey(n), Array.isArray(a) ? a[0] : a] as const));

describe('STORY-123 a health check-up of 86 rows', () => {
  it('STORY-123 the dictionary knew 29 of the 86 printed names taken alone, and knows 84 now; "Sugar" and "Protein" need their heading, and with it all 86 are known', () => {
    expect(synthetic).toBe(true);
    expect(rows).toHaveLength(86);
    const missing = (section: boolean) => rows.filter((r) => matchMarker(r.raw_name, { unit: r.unit || null, section: section ? r.panel : null }).marker_code !== r.marker_code).map((r) => r.raw_name);
    expect(rows.filter((r) => before.get(nameKey(r.raw_name)) === r.marker_code)).toHaveLength(29);
    expect(missing(false)).toEqual(['Sugar', 'Protein']);
    expect(missing(true)).toEqual([]);
  });

  it('STORY-123 the reader gives no row the code of another test', async () => {
    const pdf = join(dir, 'report.pdf');
    const bytes = new Uint8Array(readFileSync(pdf));
    const found = await pageImages(bytes);
    if (!found.ok) throw new Error(found.reason);
    const pages = (await textLayer({ pdf } as never)).map((p, i) => ({ ...p, images: found.pages[i]?.images, invisibleText: found.pages[i]?.invisibleText }));
    const r = (await readLayouts({ pages, metadata: await pdfMetadata(bytes) }, parseThresholds({ ...raw, autoAcceptOn: true })))!.values;
    const want = new Map(rows.map((x) => [`${nameKey(x.raw_name)}|${x.value_text}`, x.marker_code] as const));
    const wrong = r.filter((v) => v.marker_code !== null && want.get(`${nameKey(v.raw_name)}|${v.value_original}`) !== v.marker_code).map((v) => `${v.raw_name} -> ${v.marker_code}`);
    expect(wrong).toEqual([]);
    if (process.env['STORY_123_COUNT']) process.stdout.write(`rows ${r.length}, with a test ${r.filter((v) => v.marker_code !== null).length}, accepted ${r.filter((v) => v.verification_status === 'auto_accepted').length}\n${JSON.stringify(r.reduce<Record<string, number>>((a, v) => ({ ...a, [v.hold ?? 'none']: (a[v.hold ?? 'none'] ?? 0) + 1 }), {}))}\nwithout: ${r.filter((v) => v.marker_code === null).map((v) => v.raw_name).join('; ')}\n`);
  });
});
