#!/usr/bin/env node
// Amendment to the web test helper e2e/web/support/layout-c.ts (qa-lead, 23 Dec 2026). Used by STORY-104, STORY-105 AC6 and STORY-107 AC10.
// Why: `largeText` set the 200% text size with page.addStyleTag, which the app's CSP (style-src 'self') blocks, so the tests could not run their 200% checks. The CSP stays as it is.
// The size is now set through the CSSOM, as the other 200% specs do, and the helper asserts that the root text really is twice its normal size before anything is measured. No assertion is removed or loosened.
//
//   node docs/testing/s5-protected-amendments/amend-layout-c-large-text.mjs --check
//   node docs/testing/s5-protected-amendments/amend-layout-c-large-text.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const file = 'e2e/web/support/layout-c.ts';
const old = `  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
}`;
const next = `  // CSSOM, not a style tag: the app's CSP (style-src 'self') blocks injected style elements
  const [normal, large] = await page.evaluate(() => {
    const root = document.documentElement;
    const size = () => parseFloat(getComputedStyle(root).fontSize);
    root.style.fontSize = '';
    const before = size();
    root.style.fontSize = '200%';
    return [before, size()] as const;
  });
  expect(large, 'the root text is at 200% before anything is measured').toBe(normal * 2);
}`;

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) {
  process.stderr.write(`${file}: the old text occurs ${n} times, not once\nNothing was changed.\n`);
  process.exit(1);
}
if (check) {
  process.stdout.write(`ok: ${file} can be amended (nothing was changed)\n`);
} else {
  writeFileSync(resolve(root, file), text.replace(old, () => next));
  process.stdout.write(`amended: ${file}\n`);
}
