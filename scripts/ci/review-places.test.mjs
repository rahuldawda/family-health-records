// The position check of the Android flows of design section 154. Run: node --test scripts/ci/review-places.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { gap, inView, same } from './review-places.mjs';

const node = (id, bounds, children = []) => ({ attributes: { 'resource-id': id, bounds }, children });
const screen = (yes, ...more) => node('', '[0,0][320,640]', [node('review-yes', yes), node('review-no', '[16,400][304,456]'), ...more]);
const a = screen('[16,328][304,384]');

test('buttons that stay are the same; one that moved, or left the screen, is not', () => {
  assert.equal(same(a, screen('[16,328][304,384]', node('review-offline-reason', '[16,540][304,588]'))).ok, true);
  assert.equal(same(a, screen('[16,360][304,416]')).ok, false);
  assert.equal(same(a, node('', '[0,0][320,640]')).ok, false);
  assert.equal(same(node('', '[0,0][320,640]'), node('', '[0,0][320,640]')).ok, false);
});
test('a notice is in view when at least its first line shows with "Yes"', () => {
  assert.equal(inView(screen('[16,328][304,384]', node('review-save-error', '[32,560][288,592]')), 'review-save-error', 24).ok, true);
  assert.equal(inView(screen('[16,328][304,384]', node('review-save-error', '[32,632][288,640]')), 'review-save-error', 24).ok, false);
  assert.equal(inView(a, 'review-save-error', 24).ok, false);
  // under the 24 dp bar at the bottom of a 640 dp screen: on the screen, not seen
  assert.equal(inView(screen('[16,328][304,384]', node('review-save-error', '[32,600][288,640]')), 'review-save-error', 24, 616).ok, false);
  assert.equal(inView(screen('[16,328][304,384]', node('review-save-error', '[32,590][288,640]')), 'review-save-error', 24, 616).ok, true);
});
test('STORY-014 a notice stands the wanted distance under "No", 1 px either way', () => {
  const under = (top) => screen('[16,328][304,384]', node('review-save-error', `[32,${top}][288,${top + 56}]`));
  for (const top of [479, 480, 481]) assert.equal(gap(under(top), 'review-no', 'review-save-error', 24).ok, true, String(top));
  // with "More" between them the message is 72 dp further down
  for (const top of [478, 482, 552]) assert.equal(gap(under(top), 'review-no', 'review-save-error', 24).ok, false, String(top));
  assert.equal(gap(a, 'review-no', 'review-save-error', 24).ok, false);
});
