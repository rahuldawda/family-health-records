// THROWAWAY (branch test/new-look-flows-measure, never merged): prints every element of the app on the screen, one line each, from `maestro hierarchy`. The app holds only made-up data in CI.
//   node scripts/ci/measure-print.mjs <dump.json> <case> <screen> <window | page>
// MEASURE|<case>|<screen>|<window or page>|<number>|<depth>|<left>,<top>,<right>,<bottom>|<id>|<kind>|<t for a target of a press>|<text>
import { readFileSync } from 'node:fs';

const [file, name, screen, part] = process.argv.slice(2);
const raw = readFileSync(file, 'utf8');
const tree = JSON.parse(raw.slice(raw.indexOf('{')));
let n = 0;
/** No token and nothing shaped like an address goes into a log, made-up or not. */
const clean = (s) => s.replace(/[\r\n|]+/g, ' ').replace(/[A-Za-z0-9_-]{40,}/g, '<long>').replace(/\S+@\S+/g, '<email>').slice(0, 90);
function walk(node, depth) {
  const a = node.attributes ?? {};
  const b = /^\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]$/.exec(a.bounds ?? '');
  const id = a['resource-id'] ?? '';
  const text = a.text || a.accessibilityText || a.hintText || '';
  const skip = /^(com\.android|android:)/.test(id) || id.startsWith('dev.fhr.app:');
  const box = b ? b.slice(1).map(Number) : null;
  if (box && !skip && box[2] > box[0] && box[3] > box[1] && (id || text || node.clickable || a.clickable === 'true')) {
    console.log(['MEASURE', name, screen, part, ++n, depth, box.join(','), id, (a.class ?? '').split('.').pop(), node.clickable || a.clickable === 'true' ? 't' : '', clean(text)].join('|'));
  }
  for (const c of node.children ?? []) walk(c, depth + 1);
}
walk(tree, 0);
console.log(`MEASURE-END|${name}|${screen}|${part}|${n}`);
