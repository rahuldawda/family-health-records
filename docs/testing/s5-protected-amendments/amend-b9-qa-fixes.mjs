#!/usr/bin/env node
// Amendment to the PROTECTED S5-B9 acceptance tests (qa-lead, 22 Dec 2026). It REPLACES amend-b9-mobile-iscontrol.mjs: apply this one and do not apply that one (it holds the same four edits, one of them tightened).
// Reviewed from the builder's script and APPROVED with one change: the STORY-073 W-2 count may skip reads of `documents` only (the Reports tab reads nothing else), not `lab_values`.
//   1. mobile STORY-071: `isControl` called itself (stack overflow); it now tests the tag or the role.
//   2. lint: an unused `Page` import (STORY-025 spec) and an unused `text` (STORY-057 spec).
//   3. STORY-073 W-2 (expected-value change): a Calm Reports tap legitimately GETs `documents` now; every other read still counts.
//   4. STORY-025 "Everyone": the member got the same report keys as the owner (duplicate documents_pkey); the member now has one report of their own with its own key.
//   5. web typecheck: `byId` can return null (STORY-057 web and mobile, STORY-071 web unit tests); `!` where the test has just rendered the element.
//   6. web typecheck: e2e/web/support/reports.ts imported seed-s5b.ts, which pulls seed-slice3.ts into the web typecheck; it now imports e2e/support/reports-seed.ts (pure helpers, new file).
//   7. STORY-057 Open file: the test seeds the type itself (main uploads "other" until S5-A8 merges), so it does not depend on A8's merge order.
// Assertions are otherwise unchanged.
//   node docs/testing/s5-protected-amendments/amend-b9-qa-fixes.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b9-qa-fixes.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const U57 = 'apps/web/test/STORY-057.document-uploader.test.tsx';
const edits = [
  // 1
  ['apps/mobile/test/STORY-071.activity-reports.test.tsx', "=> isControl(e) || e.attrs.role === 'button'", "=> e.tag === 'a' || e.tag === 'button' || e.attrs.role === 'button'"],
  // 2
  ['e2e/web/STORY-025-timeline.spec.ts', "import { expect, test, type Page } from '@playwright/test';", "import { expect, test } from '@playwright/test';"],
  ['e2e/web/STORY-057-report-screen.spec.ts', 'for (const [key, values, text] of cases) {', 'for (const [key, values] of cases) {'],
  // 3
  ['e2e/web/STORY-073-large-text.spec.ts', "if (r.url().includes('/rest/v1/') && r.method() === 'GET') reads++;", "if (r.url().includes('/rest/v1/') && !r.url().includes('/rest/v1/documents') && r.method() === 'GET') reads++; /* the Reports tab reads the person's reports (S5-B9): documents only; any other read still fails this test */"],
  // 4
  ['e2e/web/STORY-025-timeline.spec.ts', "    await seedYears(db(), fam.owner);\n    await seedYears(db(), member);\n    await signInAs(page, 'owner');", "    await seedYears(db(), fam.owner);\n    await db().exec(reportSql({ key: 'member-own', profile: `'${member.profileId}'`, uploader: `'${member.userId}'`, date: '2025-02-02', lab: 'Sample Path Labs', addedAt: '2026-01-08T10:00:00Z' }) + 'delete from public.activity_log;');\n    await signInAs(page, 'owner');"],
  ['e2e/web/STORY-025-timeline.spec.ts', "import { groupOrder, openReports, reportId, rowOrder,", "import { groupOrder, openReports, reportId, reportSql, rowOrder,"],
  // 5
  [U57, "expect(all(byId(html, 'report-added-by'), (e) => e.tag === 'a' || e.tag === 'button')).toHaveLength(0);", "expect(all(byId(html, 'report-added-by')!, (e) => e.tag === 'a' || e.tag === 'button')).toHaveLength(0);"],
  [U57, "expect(open.attrs.target).toBe('_blank');", "expect(open!.attrs.target).toBe('_blank');"],
  [U57, 'expect(open.attrs.rel).toMatch(/noopener/);', 'expect(open!.attrs.rel).toMatch(/noopener/);'],
  [U57, 'expect(open.attrs.rel).toMatch(/noreferrer/);', 'expect(open!.attrs.rel).toMatch(/noreferrer/);'],
  [U57, "expect(byId(html, 'report-open').attrs['aria-disabled']).toBe('true');", "expect(byId(html, 'report-open')!.attrs['aria-disabled']).toBe('true');"],
  [U57, "expect(byId(html, 'report-open').attrs['aria-describedby']).toContain('report-open-offline');", "expect(byId(html, 'report-open')!.attrs['aria-describedby']).toContain('report-open-offline');"],
  [U57, "expect(byId(screen({}, { status: 'openError' }), 'report-open').attrs['aria-disabled']).not.toBe('true');", "expect(byId(screen({}, { status: 'openError' }), 'report-open')!.attrs['aria-disabled']).not.toBe('true');"],
  ['apps/web/test/STORY-071.activity-reports.test.tsx', "expect(all(chip, (e) => e.attrs['aria-hidden'] === 'true').length)", "expect(all(chip!, (e) => e.attrs['aria-hidden'] === 'true').length)"],
  ['apps/mobile/test/STORY-057.document-uploader.test.tsx', "expect(all(byId(html, 'report-added-by'), isControl)).toHaveLength(0);", "expect(all(byId(html, 'report-added-by')!, isControl)).toHaveLength(0);"],
  // 6
  ['e2e/web/support/reports.ts', "from '../../support/seed-s5b.ts';", "from '../../support/reports-seed.ts';"],
  // 7
  ['e2e/web/STORY-057-report-screen.spec.ts', "    await page.getByTestId('upload-done').click();\n    await openReports(page);", "    await page.getByTestId('upload-done').click();\n    await db().exec(`update public.documents set doc_type = 'lab_report' where profile_id = '${fam.owner.profileId}'`); // main uploads type other until S5-A8 merges: the test seeds the type itself\n    await openReports(page);"],
];

const texts = new Map(edits.map(([f]) => [f, readFileSync(resolve(root, f), 'utf8')]));
const problems = [];
for (const [f, old] of edits) { const n = texts.get(f).split(old).length - 1; if (n !== 1) problems.push(`${f}: expected the old text exactly once, found ${n}: ${old.slice(0, 70)}`); }
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [f, old, neu] of edits) texts.set(f, texts.get(f).replace(old, () => neu));
for (const [f, t] of texts) writeFileSync(resolve(root, f), t);
process.stdout.write(`amended ${[...texts.keys()].join(', ')}\n`);
