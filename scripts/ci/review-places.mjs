#!/usr/bin/env node
// STORY-014 (design section 154), Android: reads two dumps of `maestro hierarchy` of "Check this value" and says whether "Yes" and "No" stayed where they were, and whether a notice is in view with them.
// Positions only: no text of the screen is read or printed. The group runs at density 160, so a pixel is a dp.
//   node scripts/ci/review-places.mjs same <before.json> <after.json>
//   node scripts/ci/review-places.mjs in-view <dump.json> <resource-id> <least-height> [bottom]
//   node scripts/ci/review-places.mjs gap <dump.json> <upper-id> <lower-id> <dp>
// `bottom`: where the system bar over the app starts. The app draws under it, so a node's bounds there are on the screen but not seen.
import { readFileSync } from 'node:fs';

const BOUNDS = /^\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]$/;
/** resource-id -> bounds of the first node that has it. */
export function places(tree) {
  const out = new Map();
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    const a = n.attributes ?? n;
    const id = String(a['resource-id'] ?? '');
    const m = BOUNDS.exec(String(a.bounds ?? ''));
    if (id && m && !out.has(id)) out.set(id, { left: +m[1], top: +m[2], right: +m[3], bottom: +m[4] });
    for (const c of Array.isArray(n.children) ? n.children : []) walk(c);
  };
  walk(tree);
  return out;
}
const at = (b) => (b ? `[${b.left},${b.top}][${b.right},${b.bottom}]` : 'not on screen');
/** One line per button; `ok` only when both are on screen in both dumps and neither moved. */
export function same(before, after) {
  const a = places(before), b = places(after);
  const lines = ['review-yes', 'review-no'].map((id) => ({ id, ok: a.has(id) && at(a.get(id)) === at(b.get(id)), text: `${id}: ${at(a.get(id))} -> ${at(b.get(id))}` }));
  return { ok: lines.every((l) => l.ok), text: lines.map((l) => l.text).join('\n') };
}
/** The node and "Yes" are both on screen, and at least `least` of the node's height (its first line) shows above `bottom`. */
export function inView(tree, id, least, bottom = Infinity) {
  const p = places(tree);
  const b = p.get(id);
  return { ok: p.has('review-yes') && !!b && Math.min(b.bottom, bottom) - b.top >= least, text: `${id}: ${at(b)}; review-yes: ${at(p.get('review-yes'))}` };
}

/** How far the top of `below` is under the bottom of `above`: `want`, 1 px either way (design section 159: the notices stand straight under "No"). Holds wherever the screen is scrolled to. */
export function gap(tree, above, below, want) {
  const p = places(tree);
  const a = p.get(above), b = p.get(below);
  return { ok: !!a && !!b && Math.abs(b.top - a.bottom - want) <= 1, text: `${above}: ${at(a)}; ${below}: ${at(b)}; gap ${a && b ? b.top - a.bottom : 'unknown'}, wanted ${want}` };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [, , cmd, x, y, z, w] = process.argv;
  // anything Maestro prints ahead of the JSON is skipped
  const read = (f) => { const s = readFileSync(f, 'utf8'); return JSON.parse(s.slice(s.indexOf('{'))); };
  let r;
  try {
    if (cmd === 'same') r = same(read(x), read(y));
    else if (cmd === 'in-view') r = inView(read(x), y, Number(z), w === undefined ? Infinity : Number(w));
    else if (cmd === 'gap') r = gap(read(x), y, z, Number(w));
    else throw new Error('usage');
  } catch { process.stderr.write('usage: review-places.mjs same <before> <after> | in-view <dump> <id> <height> [bottom] | gap <dump> <upper-id> <lower-id> <dp>; the dumps must be readable JSON\n'); process.exit(2); }
  process.stdout.write(`${r.text}\n`);
  process.exit(r.ok ? 0 : 1);
}
