// STORY-111: scripts/ci/guide-cut-check.mjs judges the cut of the guide's pictures from the screen dump. Run: node --test scripts/ci/guide-cut-check.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { faults, measure } from './guide-cut-check.mjs';

const node = (id, top, bottom, { leaf = true, clickable = false } = {}) => `<node index="0" resource-id="${id}" package="dev.fhr.app" clickable="${clickable}" bounds="[0,${top}][720,${bottom}]"${leaf ? ' />' : '>'}`;
const windows = 'InsetsSource id=a type=statusBars frame=[0,0][720,48] visible=true\nInsetsSource id=b type=navigationBars frame=[0,1392][720,1440] visible=true';
const dump = (...nodes) => [node('root', 0, 1440, { leaf: false }), node('appearance-state', 48, 72), ...nodes].join('');
const judge = (...nodes) => faults(measure(dump(...nodes), windows, 1440), 1440, 80, 48);

test('STORY-111 a cut that takes only the bars and the test text passes; containers that fill the screen do not count', () => {
  assert.deepEqual(judge(node('title', 112, 200), node('join', 1200, 1340, { leaf: false, clickable: true })), []);
});

test('STORY-111 a cut through content, a bar or a test text left over, and an unreadable bar are each named', () => {
  assert.deepEqual(judge(node('title', 60, 200)), ['the top cut takes part of the screen\'s content']);
  assert.deepEqual(judge(node('join', 1300, 1400, { leaf: false, clickable: true })), ['the bottom cut takes part of the screen\'s content']);
  assert.deepEqual(faults(measure(dump(node('title', 112, 200)), windows, 1440), 1440, 40, 20), ['part of the status bar stays', 'part of the navigation bar stays', 'part of the test text stays']);
  assert.deepEqual(faults(measure(dump(node('title', 112, 200)), '', 1440), 1440, 80, 48), ['the status bar could not be read', 'the navigation bar could not be read']);
  assert.deepEqual(faults(measure('<node bounds="[0,0][1,1]" />', windows, 1440), 1440, 80, 48), ['the screen dump holds no element of the app']);
});
