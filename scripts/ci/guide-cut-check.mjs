#!/usr/bin/env node
// STORY-111: says, in numbers, whether the cut of a guide picture takes only the bars: nobody who runs the job can look at the pictures. Prints positions and element ids, never a screen's text.
// usage: guide-cut-check.mjs <uiautomator dump> <`dumpsys window` output> <picture height> <rows off the top> <rows off the bottom> <name>. Exit 1 when the cut would slice the app's own content or leave a bar.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const MARK = 'appearance-state'; // the E2E build's own test text (apps/mobile/app/_layout.tsx): it must be cut away

export function measure(dump, windows, height) {
  const nodes = [...dump.matchAll(/<node\b[^>]*>/g)].map(([tag]) => {
    const attr = (n) => new RegExp(` ${n}="([^"]*)"`).exec(tag)?.[1] ?? '';
    const b = /\[(\d+),(\d+)\]\[(\d+),(\d+)\]/.exec(attr('bounds'));
    return b && { id: attr('resource-id'), app: attr('package') === 'dev.fhr.app', own: tag.endsWith('/>') || attr('clickable') === 'true', top: Number(b[2]), bottom: Number(b[4]) };
  }).filter(Boolean);
  // what the person sees: the app's leaves and buttons, not the containers that fill the screen
  const content = nodes.filter((n) => n.app && n.own && n.id !== MARK && n.bottom > n.top && n.bottom - n.top < height * 0.9);
  const bar = (type) => [...windows.matchAll(new RegExp(`type=${type}\\b[^\\n]*?frame=\\[\\d+,(\\d+)\\]\\[\\d+,(\\d+)\\]`, 'g'))].map((m) => ({ top: Number(m[1]), bottom: Number(m[2]) })).find((f) => f.bottom > f.top);
  const first = content.reduce((a, n) => (!a || n.top < a.top ? n : a), null);
  const last = content.reduce((a, n) => (!a || n.bottom > a.bottom ? n : a), null);
  return { status: bar('statusBars'), navigation: bar('navigationBars'), mark: nodes.find((n) => n.id === MARK), first, last, count: content.length };
}

export function faults(m, height, top, bottom) {
  const out = [];
  if (!m.first) return ['the screen dump holds no element of the app'];
  if (!m.status) out.push('the status bar could not be read');
  else if (m.status.bottom > top) out.push('part of the status bar stays');
  if (!m.navigation) out.push('the navigation bar could not be read');
  else if (m.navigation.top < height - bottom) out.push('part of the navigation bar stays');
  if (m.mark && m.mark.bottom > top) out.push('part of the test text stays');
  if (m.first.top < top) out.push('the top cut takes part of the screen\'s content');
  if (m.last.bottom > height - bottom) out.push('the bottom cut takes part of the screen\'s content');
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dump, windows, height, top, bottom, name] = process.argv.slice(2);
  const h = Number(height), t = Number(top), b = Number(bottom);
  const m = measure(readFileSync(dump, 'utf8'), readFileSync(windows, 'utf8'), h);
  const at = (n) => (n ? `${n.top}..${n.bottom}` : 'unread');
  const what = (n) => (n ? `${at(n)} (${n.id || 'no id'})` : 'none');
  console.log(`${name}: cut top ${t}, bottom starts at ${h - b} of ${h}; status bar ${at(m.status)}, test text ${m.mark ? at(m.mark) : 'not on screen'}, first content ${what(m.first)}, last content ${what(m.last)}, navigation bar ${at(m.navigation)}, ${m.count} elements`);
  const found = faults(m, h, t, b);
  for (const f of found) console.log(`${name}: FAULT ${f}`);
  process.exit(found.length ? 1 : 0);
}
