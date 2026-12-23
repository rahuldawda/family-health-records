// Evidence for the auto-accept floors (docs/architecture/auto-accept-floors.md). Reads the SYNTHETIC digital fixtures only (fixtures/reports); never the private folder.
// Prints, as JSON, per-value confidence against correctness, with every gate of route.ts applied, so the floor can be chosen from data. Run: node packages/core/scripts/auto-accept-evidence.ts
import { extractValues } from '../src/extraction/extract.ts';
import { goldenRuns, wilsonLower } from '../test/golden/harness.ts';

// thresholds of 0 let every gate in route.ts and extract.ts decide alone: what comes back as auto_accepted is exactly the population a floor could ever admit
const open = { version: 'evidence', autoAccept: { digital: 0, 'embedded-ocr': null, ocr: null } } as const;
const runs = await goldenRuns((pages) => extractValues(pages, { thresholds: open, source: 'digital' }));

interface Row { fixture: string; marker: string | null; confidence: number; gated: boolean; ok: boolean; wrong: string[] }
const rows: Row[] = [];
for (const r of runs) {
  for (const p of r.out.pairs) rows.push({ fixture: r.fx.id, marker: p.predicted.marker_code, confidence: p.predicted.confidence, gated: p.predicted.verification_status === 'auto_accepted', ok: p.fieldsOk, wrong: p.wrong });
  for (const x of r.out.extra) rows.push({ fixture: r.fx.id, marker: x.marker_code, confidence: x.confidence, gated: x.verification_status === 'auto_accepted', ok: false, wrong: ['extra_row'] });
}
const expectedTotal = runs.reduce((s, r) => s + r.fx.expected.values.length, 0);
const missing = runs.reduce((s, r) => s + r.out.missing.length, 0);
const levels = [...new Set(rows.map((r) => r.confidence))].sort((a, b) => a - b);
const sweep = levels.map((t) => {
  const above = rows.filter((r) => r.gated && r.confidence >= t);
  const right = above.filter((r) => r.ok).length;
  return { t, accepted: above.length, right, wrong: above.length - right, precision: above.length ? right / above.length : null, wilsonLower: wilsonLower(right, above.length), recallOfExpected: right / expectedTotal };
});
const byField: Record<string, { n: number; wrong: number }> = {};
for (const r of rows) for (const w of r.wrong) { byField[w] ??= { n: 0, wrong: 0 }; byField[w]!.wrong++; }
const perMarker: Record<string, { n: number; wrong: number }> = {};
for (const r of rows.filter((x) => x.gated)) { const k = r.marker ?? '?'; perMarker[k] ??= { n: 0, wrong: 0 }; perMarker[k]!.n++; if (!r.ok) perMarker[k]!.wrong++; }
// per-field precision and recall (a field of a pair is right when it is not in `wrong`; page is compared here). Precision counts extra rows as wrong; recall is over the expected values.
const pairs = runs.flatMap((r) => r.out.pairs);
const extras = runs.reduce((s, r) => s + r.out.extra.length, 0);
const fields = ['marker_code', 'raw_name', 'value_text', 'unit', 'ref_range_text', 'flag', 'page'] as const;
const perField = Object.fromEntries(fields.map((f) => {
  const right = pairs.filter((p) => (f === 'page' ? p.predicted.page === p.expected.page : !p.wrong.includes(f))).length;
  return [f, { right, predicted: pairs.length + extras, expected: expectedTotal, precision: right / (pairs.length + extras), recall: right / expectedTotal }];
}));
// split by fixture, fixed rule (odd or even position in the sorted fixture list), never by page: the "held-out" half is the odd one
const half = (keep: (i: number) => boolean) => {
  const ids = new Set(runs.filter((_, i) => keep(i)).map((r) => r.fx.id));
  const g = rows.filter((r) => ids.has(r.fixture) && r.gated && r.confidence >= 0.99);
  const right = g.filter((r) => r.ok).length;
  return { fixtures: ids.size, accepted: g.length, right, wilsonLower: wilsonLower(right, g.length) };
};
const split = { even: half((i) => i % 2 === 0), odd: half((i) => i % 2 === 1) };
process.stdout.write(JSON.stringify({ perField, split, floorCheck: sweep.find((x) => x.t >= 0.99) ?? null, nonDigitalFixtures: 'not read here: no text layer, so no digital evidence', ungatedLowConfidence: rows.filter((r) => !r.gated).length, fixtures: runs.length, expectedTotal, extracted: rows.length, missing, gatedIn: rows.filter((r) => r.gated).length, gatedWrong: rows.filter((r) => r.gated && !r.ok).length, wrongRows: rows.filter((r) => !r.ok), wrongByField: byField, perMarker, sweep }, null, 1) + '\n');
