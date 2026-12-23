#!/usr/bin/env node
// Amendment to ONE PROTECTED web unit test (qa-lead, 22 Dec 2026), S5-B7 team lead decision "there is one live region, the outer one" (a spec addition, nothing is weakened or removed):
//  apps/web/test/STORY-058.person-sheet.test.tsx asserts that `WhoseGone` and `WhoseNotSaved` each carry `role="status"` (and are live regions). That stays true and stays asserted (lines 167, 178 and 181 to 187).
//  The Trends tab announces its messages through one outer live region; a status inside it would be announced twice (nested live regions). So the two messages must be able to render WITHOUT their own live role
//  when the screen that uses them already has an outer one. This adds one test that says so: both components take `live` (default true: everything above is unchanged); with `live={false}` the element has no
//  `role` and no `aria-live`, and its text, its id and the Dismiss button are exactly as before.
//  The web side of the decision, as a browser test: e2e/web/STORY-026-trend-chart.spec.ts "there is one live region" (a message of the chart has exactly one live ancestor).
//
//   node docs/testing/s5-protected-amendments/amend-b7-whose-live-region.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b7-whose-live-region.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'apps/web/test/STORY-058.person-sheet.test.tsx';
const OLD = "    expect(live(render(<WhoseGone onDismiss={noop} />), 'whose-gone')).toMatch(/status|polite/);\n  });\n});\n";
const NEW = "    expect(live(render(<WhoseGone onDismiss={noop} />), 'whose-gone')).toMatch(/status|polite/);\n  });\n"
  + "  it('STORY-058 inside an outer live region (the Trends tab, S5-B7) the two messages take `live={false}`: no role and no aria-live of their own, so nothing is announced twice; text and ids are unchanged', () => {\n"
  + "    const gone = render(<WhoseGone onDismiss={noop} live={false} />);\n"
  + "    const saved = render(<WhoseNotSaved live={false} />);\n"
  + "    for (const [html, id] of [[gone, 'whose-gone'], [saved, 'whose-not-saved']] as const) {\n"
  + "      expect(byId(html, id), `${id} is still rendered`).not.toBeNull();\n"
  + "      expect(byId(html, id)!.attrs.role, `${id} has no role`).toBeUndefined();\n"
  + "      expect(byId(html, id)!.attrs['aria-live'], `${id} has no aria-live`).toBeUndefined();\n"
  + "    }\n"
  + "    expect(text(byId(gone, 'whose-gone'))).toContain('This person is not available any more. Showing you.');\n"
  + "    expect(text(byId(gone, 'whose-gone-dismiss'))).toBe('Dismiss');\n"
  + "    expect(text(byId(saved, 'whose-not-saved'))).toBe('We could not remember your choice.');\n"
  + "  });\n});\n";

const path = resolve(root, file);
const src = readFileSync(path, 'utf8');
const n = src.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(path, src.replace(OLD, () => NEW));
process.stdout.write(`amended ${file}\n`);
