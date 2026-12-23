#!/usr/bin/env node
// S5-B8 (STORY-028), Android evidence without screenshots (Home is FLAG_SECURE and no E2E build skips it, docs/CI.md). Reads the JSON of `maestro hierarchy`, keeps only the summary
// nodes (resource-id starting `summary`) and prints, in dp, what the design checklist needs (design review S5-B8, "Android acceptance criteria"): density and screen size, every card,
// heading, value and button with bounds, text and the text-size estimate, whether a card is a single TalkBack node, and PASS/FAIL lines for the checklist's measurable rules.
// Limits, stated so nobody reads more into it: the hierarchy has no font size (the estimate is the node's height in dp, a line height, not sp) and no heading flag (headings are listed by id,
// the code marks them accessibilityRole header). A text that looks like an email address or a token is dropped. The data is the synthetic seed only.
//   node scripts/ci/summary-hierarchy.mjs <hierarchy.json> --density <dpi> --size <WxH px> [--look standard|calm] [--json]
import { readFileSync } from 'node:fs';

const BOUNDS = /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/;
const SENSITIVE = /@|eyJ|Bearer|[A-Za-z0-9_-]{40,}/;

/** The summary nodes of a hierarchy tree in document order; `inner` of a card = summary nodes found below it (should be none: hidden from TalkBack). */
export function summaryNodes(tree) {
  const out = [];
  const walk = (n, card) => {
    if (!n || typeof n !== 'object') return;
    const a = n.attributes ?? n;
    const id = String(a['resource-id'] ?? a.resourceId ?? a.id ?? '');
    let here = card;
    if (/^summary($|-)/.test(id)) {
      const m = BOUNDS.exec(String(a.bounds ?? ''));
      const text = String(a.text ?? '');
      const label = String(a.accessibilityText ?? a['content-desc'] ?? '');
      const node = { id, text: SENSITIVE.test(text) ? '' : text, label: SENSITIVE.test(label) ? '' : label, bounds: m ? { left: +m[1], top: +m[2], right: +m[3], bottom: +m[4] } : null, inner: 0, heading: a.heading === true || a.heading === 'true' ? true : null };
      if (card && /^summary-(name|value|unit|reported|range|date|change|status|unverified|deleted)-/.test(id)) card.inner++;
      out.push(node);
      if (/^summary-card-/.test(id)) here = node;
    }
    for (const c of Array.isArray(n.children) ? n.children : []) walk(c, here);
  };
  walk(tree, null);
  return out;
}

const dpOf = (px, density) => Math.round((px * 160) / density * 10) / 10;
const box = (b, d) => (b ? { left: dpOf(b.left, d), top: dpOf(b.top, d), width: dpOf(b.right - b.left, d), height: dpOf(b.bottom - b.top, d) } : null);

/** The report lines: the table, then one PASS or FAIL per checklist rule. `look` sets the Calm minimums. */
export function report(nodes, o) {
  const { density, width, height, look = 'standard' } = o;
  const screenW = dpOf(width, density);
  const lines = [`density ${density} dpi (${density / 160}x), screen ${width}x${height} px = ${screenW}x${dpOf(height, density)} dp, look ${look}`];
  const row = (n) => {
    const b = box(n.bounds, density);
    const kind = /^summary-card-/.test(n.id) ? `card, ${n.label ? 'one node with a label' : 'NO label'}, ${n.inner} inner node(s) in the dump` : /-title$/.test(n.id) ? `heading${n.heading === null ? ' (flag not in the dump)' : n.heading ? ' (flagged)' : ' (NOT flagged)'}` : /-more$|-retry$/.test(n.id) ? 'button' : '';
    const size = b && /^summary-(value|name|unit|range|date|change)-/.test(n.id) ? ` text~${b.height}dp (line height)` : '';
    return `${n.id.padEnd(30)} ${b ? `left ${b.left} top ${b.top} ${b.width}x${b.height} dp` : 'no bounds'}${size} ${kind}${n.text ? ` ${JSON.stringify(n.text.slice(0, 60))}` : ''}`.trimEnd();
  };
  const shown = nodes.filter((n) => /^summary-(card|out-title|latest-title|out-more|latest-more|retry|value|name|unit|range|date|change|waiting-more|waiting|out|latest)(-|$)/.test(n.id) && !/-(icon|word)-/.test(n.id));
  lines.push(...shown.map(row));
  const cards = nodes.filter((n) => /^summary-card-/.test(n.id) && n.bounds);
  const rule = (ok, text) => lines.push(`${ok ? 'PASS' : 'FAIL'}  ${text}`);
  const bs = cards.map((c) => box(c.bounds, density));
  rule(cards.length > 0, `${cards.length} card(s) in the hierarchy`);
  rule(new Set(bs.map((b) => b.left)).size <= 1, 'one column: every card has the same left edge');
  rule(bs.every((b) => b.width >= screenW - 32 - 0.5), `every card is at least screen width minus 32 dp (${screenW - 32} dp) wide`);
  rule(bs.every((b) => b.height >= (look === 'calm' ? 96 : 48)), `every card is at least ${look === 'calm' ? 96 : 48} dp tall`);
  rule(cards.every((c, i) => i === 0 || c.bounds.top >= cards[i - 1].bounds.bottom || c.bounds.left >= cards[i - 1].bounds.right), 'cards do not overlap');
  // The dump of `maestro hierarchy` lists every view, also the ones Android hides from TalkBack (importantForAccessibility), and the inner texts must keep their ids for the flows, so "no inner node in the dump" can never hold
  // (PR #114, job 158227216425: 7 inner nodes, every card labelled). What the dump can show is the label on the card; that the inner nodes are hidden from TalkBack is proved by apps/mobile/test/STORY-028.summary-a11y.test.tsx.
  rule(cards.every((c) => c.label), 'each card is one TalkBack node: it has the label (its inner nodes are hidden from TalkBack with importantForAccessibility, proved by STORY-028.summary-a11y.test.tsx; the dump lists them anyway)');
  const texts = nodes.filter((n) => /^summary-(name|value|unit|reported|range|date|change)-/.test(n.id));
  rule(texts.every((n) => n.text !== '' && !/[…]|\.\.\.$/.test(n.text)), 'no name, value, unit, range, date or change is empty or ends with an ellipsis');
  rule(texts.every((n) => n.bounds && n.bounds.right > n.bounds.left && n.bounds.bottom > n.bounds.top && n.bounds.left >= 0 && n.bounds.right <= width), 'every text node has a size and sits inside the screen');
  const buttons = nodes.filter((n) => /-(more|retry)$/.test(n.id) && n.bounds);
  rule(buttons.every((n) => box(n.bounds, density).height >= (look === 'calm' ? 64 : 56)), `Show all and Retry are at least ${look === 'calm' ? 64 : 56} dp tall`);
  const top = (id) => nodes.find((n) => n.id === id)?.bounds?.top;
  const order = ['summary-out-title', 'summary-out-more', 'summary-latest-title', 'summary-latest-more', 'summary-waiting-more'].map(top).filter((v) => v !== undefined);
  rule(order.every((v, i) => i === 0 || v >= order[i - 1]), 'order: Out of range heading, Show all, Latest results heading, Show all, the waiting line (top to bottom)');
  return lines.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  let tree;
  try { tree = JSON.parse(readFileSync(process.argv[2], 'utf8')); } catch { process.stderr.write('no readable hierarchy\n'); process.exit(1); }
  const nodes = summaryNodes(tree);
  if (process.argv.includes('--json')) { process.stdout.write(`${JSON.stringify(nodes, null, 1)}\n`); }
  else {
    const m = /^(\d+)x(\d+)$/.exec(arg('--size') ?? '');
    process.stdout.write(`${report(nodes, { density: Number(arg('--density')) || 420, width: m ? +m[1] : 1080, height: m ? +m[2] : 2400, look: arg('--look') })}\n`);
  }
}
