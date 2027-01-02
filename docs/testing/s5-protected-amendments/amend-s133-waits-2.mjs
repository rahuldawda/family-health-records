#!/usr/bin/env node
// Amendment to PROTECTED web tests, fast path: waits only (2 Jan 2027).
// These lines change the window's width or the text size while a page is open, and something is measured straight after. The app hears of a new width in the browser's next frame and is drawn
// again after that, so the measurement sometimes met the page of the width before ("page scrolls sideways", STORY-107-value-rows:115, run 53299952494; STORY-073-card-names; STORY-028:423).
// e2e/web/support/viewport.ts waits until the page has answered. In each line below page.setViewportSize becomes resize(), and a change of the text size is followed by pageAnswered().
// No assertion, size, text or test data changes: the script takes its own changes back and compares, and stops if anything else is different.
//
//   node docs/testing/s5-protected-amendments/amend-s133-waits-2.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s133-waits-2.mjs
//   --root <folder>: another copy of the repository
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** The whole line as it is today; where the same line stands in the file more than once: which one, of how many. */
const LINES = {
  'e2e/web/STORY-001-upload-axe.spec.ts': [
    ['    await page.evaluate((s) => { document.documentElement.style.fontSize = s; }, size);'],
  ],
  'e2e/web/STORY-009-duplicate-file.spec.ts': [
    ['    for (const [w, h] of [[360, 740], [768, 1024], [1280, 800]] as const) { await page.setViewportSize({ width: w, height: h }); await expect(id(page, \'upload-repeat-same\')).toBeVisible(); await expectNoAxeViolations(page, `Calm warning ${w}`); }'],
    ['    await page.setViewportSize({ width: 360, height: 740 }); await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
    ['        await page.setViewportSize({ width: w, height: h }); await expect(id(page, \'upload-review-title\')).toBeVisible(); await expectNoAxeViolations(page, `${name} ${w}`);'],
    ['    await secondTime(page); await page.setViewportSize({ width: 1280, height: 800 }); await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
  ],
  'e2e/web/STORY-013-routing.spec.ts': [
    ['  await page.setViewportSize({ width: 360, height: 800 });'],
  ],
  'e2e/web/STORY-014-review-opens-at-top.spec.ts': [
    ['const bigText = (page: Page) => page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
  ],
  'e2e/web/STORY-014-value-review.spec.ts': [
    ['    await page.setViewportSize({ width, height: 900 });'],
    ['  await page.setViewportSize({ width: 768, height: 900 });'],
    ['      await page.setViewportSize({ width: vp.width, height: vp.height });'],
    ['    await page.setViewportSize({ width: vp.width, height: vp.height });'],
    ['  await page.setViewportSize({ width: 1280, height: 900 });'],
  ],
  'e2e/web/STORY-015-report-page-layout.spec.ts': [
    ['const bigText = (page: Page) => page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
  ],
  'e2e/web/STORY-025-timeline.spec.ts': [
    ['    await page.setViewportSize({ width: 1280, height: 800 });'],
    ['    await page.setViewportSize({ width: 360, height: 740 });', 2, 2],
  ],
  'e2e/web/STORY-026-latest-status.dev.spec.ts': [
    ['      await page.evaluate((t) => { document.documentElement.style.fontSize = t === 100 ? \'\' : `${t}%`; }, s.text);'],
  ],
  'e2e/web/STORY-026-signed-newest.spec.ts': [
    ['  await page.setViewportSize({ width: 320, height: 720 });'],
  ],
  'e2e/web/STORY-026-trend-chart.spec.ts': [
    ['  await page.setViewportSize({ width: 360, height: 740 });', 2, 4],
    ['  await page.setViewportSize({ width: 640, height: 370 });'],
    ['  await page.setViewportSize({ width: 360, height: 740 });', 4, 4],
  ],
  'e2e/web/STORY-028-health-summary.spec.ts': [
    ['        await page.setViewportSize({ width, height: 900 });'],
    ['    await page.setViewportSize({ width, height: 900 });'],
  ],
  'e2e/web/STORY-051-emergency-form-end.spec.ts': [
    ['  await page.setViewportSize({ width: 1280, height: 640 });'],
    ['  await page.setViewportSize({ width: 320, height: 640 });'],
  ],
  'e2e/web/STORY-058-person-sheet-height.spec.ts': [
    ['      await page.setViewportSize(size);'],
    ['    await page.setViewportSize(SIZES[0]);', 2, 2],
    ['    await page.setViewportSize({ width: 1280, height: 500 });'],
    ['      await page.evaluate((t) => { document.documentElement.style.fontSize = `${t}%`; }, text);'],
  ],
  'e2e/web/STORY-058-sheet-late-scroll.spec.ts': [
    ['  await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
  ],
  'e2e/web/STORY-058-sheet-scroll.spec.ts': [
    ['    await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
    ['  await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
  ],
  'e2e/web/STORY-058-whose-reports.spec.ts': [
    ['      await page.setViewportSize({ width: vp.width, height: vp.height });'],
    ['  await page.setViewportSize({ width: 360, height: 740 });'],
    ['  await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
  ],
  'e2e/web/STORY-073-calm-bar-settings.spec.ts': [
    ['  await page.evaluate((p) => { document.documentElement.style.fontSize = `${p}%`; }, pct);'],
  ],
  'e2e/web/STORY-073-calm-shell.spec.ts': [
    ['    await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
  ],
  'e2e/web/STORY-073-card-names.spec.ts': [
    ['      await page.setViewportSize({ width, height: 740 });'],
    ['      await page.evaluate((t) => { document.documentElement.style.fontSize = `${t}%`; }, text);'],
  ],
  'e2e/web/STORY-073-large-text.spec.ts': [
    ['  await page.evaluate((pct) => { document.documentElement.style.fontSize = `${pct}%`; }, rootPercent);'],
    ['    await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
  ],
  'e2e/web/STORY-073-reports-large-text.spec.ts': [
    ['    await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
  ],
  'e2e/web/STORY-073-standard-tab-bar.spec.ts': [
    ['      await page.setViewportSize({ width, height: 700 });'],
    ['      await page.evaluate((s) => { document.documentElement.style.fontSize = `${s}%`; window.scrollTo(0, document.documentElement.scrollHeight); }, size);'],
  ],
  'e2e/web/STORY-073-version-wrap.spec.ts': [
    ['    await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
  ],
  'e2e/web/STORY-073-word-split.spec.ts': [
    ['    await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
    ['  await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
  ],
  'e2e/web/STORY-090-disclaimer-onboarding.spec.ts': [
    ['      await page.setViewportSize({ width: vp.width, height: vp.height });'],
    ['    await page.setViewportSize({ width: 360, height: 740 });'],
    ['    await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
  ],
  'e2e/web/STORY-100-about-you.spec.ts': [
    ['    await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
  ],
  'e2e/web/STORY-100-slice3-a11y-matrix.spec.ts': [
    ['        await owner.setViewportSize({ width: vp.width, height: vp.height });'],
  ],
  'e2e/web/STORY-109-privacy-contact.spec.ts': [
    ['    await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
  ],
  'e2e/web/STORY-114-correct-value.spec.ts': [
    ['  await page.setViewportSize({ width: 320, height: 640 });'],
    ['  await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });', 1, 2],
    ['    await page.setViewportSize({ width, height });'],
    ['    if (big) await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });'],
    ['  await page.setViewportSize({ width: 320, height: 568 });'],
    ['  await page.evaluate(() => { document.documentElement.style.fontSize = \'200%\'; });', 2, 2],
  ],
  'e2e/web/support/layout-c.ts': [
    ['  await page.setViewportSize({ width: 360, height: 740 });'],
  ],
};
const at = process.argv.indexOf('--root');
const root = at > 0 ? resolve(process.argv[at + 1]) : resolve(import.meta.dirname, '../../..');
const stop = (why) => { process.stderr.write(`${why}. Nothing was changed.\n`); process.exit(1); };

const waited = (line) => {
  const sized = line.replace(/await (\w+)\.setViewportSize\(/g, 'await resize($1, ');
  return /^\s*const \w+ = /.test(line)
    ? sized.replace(/(=> page\.evaluate\(.*fontSize = .*\}(?:, \w+)?\));/, '$1.then(() => pageAnswered(page));')
    : sized.replace(/(await page\.evaluate\([^;]*?fontSize = .*?\}(?:, [\w.]+)?\);)/g, '$1 await pageAnswered(page);');
};
const back = (text) => text
  .replace(/^import \{[^}]*\} from '\.\/(?:support\/)?viewport\.ts';\n/m, '')
  .replace(/await resize\((\w+), /g, 'await $1.setViewportSize(')
  .replaceAll('.then(() => pageAnswered(page));', ';')
  .replaceAll('\n  await pageAnswered(page); // and the page has answered it\n', '\n')
  .replaceAll(' await pageAnswered(page);', '');

const done = new Map();
for (const [file, lines] of Object.entries(LINES)) {
  const before = readFileSync(resolve(root, file), 'utf8');
  const all = before.split('\n');
  const places = lines.map(([line, nth = 1, of = 1]) => {
    const found = all.flatMap((l, i) => (l === line ? [i] : []));
    if (found.length !== of) stop(`${file}: expected ${of} of this line, found ${found.length}: ${line.trim()}`);
    return found[nth - 1];
  });
  for (const i of places) {
    if (waited(all[i]) === all[i]) stop(`${file}:${i + 1}: there is nothing to wait for in this line`);
    all[i] = waited(all[i]);
  }
  const shared = file.includes('/support/');
  if (shared) { // largeText(): the size is set and read in one go, and the wait comes after its check
    const check = all.findIndex((l) => l.includes('the root text is at 200% before anything is measured'));
    if (check < 0) stop(`${file}: the check in largeText is not there`);
    all.splice(check + 1, 0, '  await pageAnswered(page); // and the page has answered it');
  }
  const names = ['pageAnswered', 'resize'].filter((n) => all.some((l) => l.includes(`${n}(`)));
  const last = all.findLastIndex((l, i) => i < 60 && /from '[^']+';$/.test(l));
  all.splice(last + 1, 0, `import { ${names.join(', ')} } from './${shared ? '' : 'support/'}viewport.ts';`);
  const after = all.join('\n');
  if (back(after) !== before) stop(`${file}: more than waits would change`);
  done.set(file, after);
}
if (process.argv.includes('--check')) { process.stdout.write(`ok: 59 lines in ${done.size} files are found\n`); process.exit(0); }
for (const [file, text] of done) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${done.size} files\n`);
