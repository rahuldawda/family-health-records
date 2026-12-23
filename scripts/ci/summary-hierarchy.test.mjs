import assert from 'node:assert/strict';
import { test } from 'node:test';
import { report, summaryNodes } from './summary-hierarchy.mjs';

// 160 dpi: 1 px = 1 dp, so the numbers read directly
const n = (id, bounds, extra = {}) => ({ attributes: { 'resource-id': id, bounds, ...extra }, children: extra.children ?? [] });
const tree = { attributes: {}, children: [
  n('summary-out-title', '[16,100][344,130]', { text: 'Out of range' }),
  n('summary-card-K', '[16,140][344,300]', { accessibilityText: 'Potassium 6.1 millimoles per litre, High' }),
  n('summary-card-NA', '[16,310][344,470]', { accessibilityText: 'Sodium 150 millimoles per litre, High' }),
  n('summary-out-more', '[16,480][200,540]', { text: 'Show all 7 out of range' }),
  n('summary-value-K', '[30,170][100,214]', { text: '6.1' }),
  n('summary-date-K', '[30,250][200,270]', { text: 'someone@example.com' }),
  n('home-title', '[0,0][10,10]', { text: 'Home' }),
] };

test('STORY-028 only summary nodes are kept, and an email-like text is dropped', () => {
  const nodes = summaryNodes(tree);
  assert.deepEqual(nodes.map((x) => x.id), ['summary-out-title', 'summary-card-K', 'summary-card-NA', 'summary-out-more', 'summary-value-K', 'summary-date-K']);
  assert.equal(nodes.find((x) => x.id === 'summary-date-K').text, '');
});
test('STORY-028 the report states density, size and a PASS or FAIL for each checklist rule', () => {
  const r = report(summaryNodes(tree), { density: 160, width: 360, height: 800 });
  assert.match(r, /density 160 dpi \(1x\), screen 360x800 px = 360x800 dp/);
  assert.match(r, /summary-card-K\s+left 16 top 140 328x160 dp card, one node with a label, 0 inner node\(s\) in the dump/);
  assert.match(r, /PASS {2}one column/);
  assert.match(r, /PASS {2}every card is at least screen width minus 32 dp \(328 dp\) wide/);
  assert.match(r, /PASS {2}each card is one TalkBack node/);
  assert.match(r, /FAIL {2}no name, value, unit, range, date or change is empty/); // the dropped date text is empty
  assert.match(r, /PASS {2}Show all and Retry are at least 56 dp tall/); // 60 dp
});
test('STORY-028 a card narrower than the column, or a card with no label, fails; inner nodes in the dump do not (TalkBack hides them, see the a11y unit test)', () => {
  const bad = { children: [n('summary-card-K', '[16,140][200,300]', { children: [n('summary-value-K', '[20,150][60,190]', { text: '6' })] })] };
  const r = report(summaryNodes(bad), { density: 160, width: 360, height: 800 });
  assert.match(r, /FAIL {2}every card is at least screen width minus 32 dp/);
  assert.match(r, /FAIL {2}each card is one TalkBack node/);
});
test('STORY-028 inner nodes in the dump do not fail a labelled card', () => {
  const ok = { children: [n('summary-card-K', '[16,140][344,300]', { accessibilityText: 'Potassium 6.1, High', children: [n('summary-value-K', '[30,170][100,214]', { text: '6.1' })] })] };
  const r = report(summaryNodes(ok), { density: 160, width: 360, height: 800 });
  assert.match(r, /PASS {2}each card is one TalkBack node/);
  assert.match(r, /1 inner node\(s\) in the dump/);
});
