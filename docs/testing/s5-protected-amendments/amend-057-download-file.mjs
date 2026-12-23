#!/usr/bin/env node
// Amendment to FOUR PROTECTED STORY-057 tests, qa-lead, 23 Dec 2026. CHANGED ASSERTIONS: design ruled new words for the web report screen and no new tab
// (docs/design/contracts/LOST-ANSWERS.md section 9, docs/design-dec23b @597f42c0). The file is not opened, the browser saves a copy, and the words say that.
// One name is set here, for the developer: the screen shows `report-open-started` when its `status` prop is 'openStarted'.
// Works before or after amend-b9-report-lines-v1.mjs. Apply together with the product change: it fails until then.
//
//   node docs/testing/s5-protected-amendments/amend-057-download-file.mjs --check
//   node docs/testing/s5-protected-amendments/amend-057-download-file.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const at = argv.indexOf('--root');
const root = at >= 0 ? resolve(argv[at + 1]) : resolve(import.meta.dirname, '../../..');

const COPY = 'This saves a copy on this device. If other people use it, delete the copy when you are done.';
const NOTE = 'Activity will show that you opened this report.';

// per file: [old, new]; each old text must occur exactly once
const jobs = {
  'apps/web/test/STORY-057.document-uploader.test.tsx': [
    ["status?: 'idle' | 'loading' | 'error' | 'gone' | 'opening' | 'openError' | 'openLimit',", "status?: 'idle' | 'loading' | 'error' | 'gone' | 'opening' | 'openStarted' | 'openError' | 'openLimit',"],
    ['report-open, report-opening, report-open-note,', 'report-open, report-opening, report-open-copy, report-open-started, report-open-note,'],
    ["describe('STORY-057 AC-6 Open file (web) and what is not on this screen yet', () => {", "describe('STORY-057 AC-6 Download file (web) and what is not on this screen yet', () => {"],
    [
      '  it(\'STORY-057 AC-6 "Open file (opens in a new tab)": a link with target _blank and rel noopener noreferrer, plus the footnote\', () => {\n'
      + '    const html = screen();\n'
      + "    const open = byId(html, 'report-open');\n"
      + "    expect(text(open)).toContain('Open file (opens in a new tab)');\n"
      + "    expect(open!.attrs.target).toBe('_blank');\n"
      + '    expect(open!.attrs.rel).toMatch(/noopener/);\n'
      + '    expect(open!.attrs.rel).toMatch(/noreferrer/);\n'
      + "    expect(at(html, 'report-open-note')).toBe('Opening a report is saved in Activity');\n"
      + '  });\n',
      '  it(\'STORY-057 AC-6 "Download file": a button, no new tab; the copy line describes it and the Activity line follows\', () => {\n'
      + '    const html = screen();\n'
      + "    const open = byId(html, 'report-open');\n"
      + "    expect(at(html, 'report-open')).toBe('Download file');\n"
      + "    expect(open!.tag).toBe('button');\n"
      + '    expect(open!.attrs.target).toBeUndefined();\n'
      + '    expect(open!.attrs.href).toBeUndefined();\n'
      + '    expect(pageText(html)).not.toMatch(/new tab|Open file/i);\n'
      + `    expect(at(html, 'report-open-copy')).toBe('${COPY}');\n`
      + "    expect(open!.attrs['aria-describedby']).toContain('report-open-copy');\n"
      + `    expect(at(html, 'report-open-note')).toBe('${NOTE}');\n`
      + "    expect(html.indexOf('data-testid=\"report-open\"')).toBeLessThan(html.indexOf('data-testid=\"report-open-copy\"'));\n"
      + "    expect(html.indexOf('data-testid=\"report-open-copy\"')).toBeLessThan(html.indexOf('data-testid=\"report-open-note\"'));\n"
      + "    expect(all(html, (e) => e.attrs['data-testid'] === 'report-open-started')).toHaveLength(0);\n"
      + '  });\n'
      + '  it(\'STORY-057 AC-6 while it works "Getting the file..."; once handed to the browser "Look in your browser\\\'s downloads.", between the button and the copy line\', () => {\n'
      + "    expect(at(screen({}, { status: 'opening' }), 'report-opening')).toBe('Getting the file...');\n"
      + "    const html = screen({}, { status: 'openStarted' });\n"
      + "    const started = byId(html, 'report-open-started');\n"
      + '    expect(text(started)).toBe("Look in your browser\'s downloads.");\n'
      + "    expect(started!.attrs.role).toBe('status');\n"
      + "    expect(byId(html, 'report-open')!.attrs['aria-disabled']).not.toBe('true');\n"
      + "    expect(html.indexOf('data-testid=\"report-open-started\"')).toBeGreaterThan(html.indexOf('data-testid=\"report-open\"'));\n"
      + "    expect(html.indexOf('data-testid=\"report-open-started\"')).toBeLessThan(html.indexOf('data-testid=\"report-open-copy\"'));\n"
      + '  });\n',
    ],
    ["offline: Open file is aria-disabled and described by \"Needs a connection\"", "offline: Download file is aria-disabled and described by \"Needs a connection\""],
    [
      "toContain('report-open-offline');\n",
      "toContain('report-open-offline');\n    expect(byId(html, 'report-open')!.attrs['aria-describedby']).toContain('report-open-copy');\n",
    ],
    ["toBe('We could not open this file. Try again.');", "toBe('We could not get this file. Try again.');"],
    ['in Trash while open: the sentence with the days, and no Open file', 'in Trash while open: the sentence with the days, and no Download file'],
    ['only Back and Open file; no img, no canvas', 'only Back and Download file; no img, no canvas'],
    ['is present and after the Open file footnote', 'is present and after the Activity line'],
  ],
  'e2e/web/STORY-057-report-screen.spec.ts': [
    ['the header, the values line, "Open file" (web only: Android hides it until S5-B10),', 'the header, the values line, "Download file" (web only: Android hides it until S5-B10),'],
    ['offline: the loaded report stays and Open file says it needs a connection', 'offline: the loaded report stays and Download file says it needs a connection'],
    [
      "test('STORY-057 AC-6 Open file on the web: opens in a new tab with noopener noreferrer, asks for one signed link, shows Opening once, and the open is logged as a view in Activity', async ({ page, context }) => {",
      "test('STORY-057 AC-6 Download file on the web: the file is saved from this page with no new tab, asks for one signed link, and it is logged as a view in Activity', async ({ page, context }) => {",
    ],
    [
      "    await expect(open).toHaveText('Open file (opens in a new tab)');\n"
      + "    await expect(open).toHaveAttribute('target', '_blank');\n"
      + "    expect(await open.getAttribute('rel')).toMatch(/noopener/);\n"
      + "    expect(await open.getAttribute('rel')).toMatch(/noreferrer/);\n"
      + "    await expect(page.getByTestId('report-open-note')).toHaveText('Opening a report is saved in Activity');\n",
      "    await expect(open).toHaveText('Download file');\n"
      + "    expect(await open.getAttribute('target')).toBeNull();\n"
      + `    await expect(page.getByTestId('report-open-copy')).toHaveText('${COPY}');\n`
      + "    expect(await open.getAttribute('aria-describedby')).toContain('report-open-copy');\n"
      + `    await expect(page.getByTestId('report-open-note')).toHaveText('${NOTE}');\n`,
    ],
    [
      "    const popup = context.waitForEvent('page');\n"
      + '    await open.dblclick();\n'
      + '    const opened = await popup;\n'
      + "    expect(requests, 'one signed link, asked with POST, and a second press is ignored').toEqual(['POST /functions/v1/sign-download']);\n"
      + '    expect(await opened.evaluate(() => window.opener)).toBeNull();\n',
      '    const tabs: string[] = [];\n'
      + "    context.on('page', (p) => tabs.push(p.url()));\n"
      + "    const downloading = page.waitForEvent('download');\n"
      + '    await open.dblclick();\n'
      + '    const saved = readFileSync(await (await downloading).path());\n'
      + "    expect(saved.subarray(0, 5).toString('latin1'), 'the stored PDF was saved').toBe('%PDF-');\n"
      + "    await expect(page.getByTestId('report-open-started')).toHaveText(\"Look in your browser's downloads.\");\n"
      // WebKit gives a button no focus on a mouse press, so "focus stays" is checked as: nothing else took it
      + "    expect(await page.evaluate(() => document.activeElement === document.body || document.activeElement?.getAttribute('data-testid') === 'report-open'), 'focus was not moved').toBe(true);\n"
      + "    expect(requests, 'one signed link, asked with POST, and a second press is ignored').toEqual(['POST /functions/v1/sign-download']);\n"
      + "    expect(tabs, 'no tab opened').toEqual([]);\n"
      + '    expect(context.pages()).toHaveLength(1);\n',
    ],
    ['Open file failure and limit: the error is a fixed sentence, the button is enabled again; a Viewer may open the file', 'Download file failure and limit: the error is a fixed sentence, the button is enabled again; a Viewer may get the file'],
    ["toHaveText('We could not open this file. Try again.');", "toHaveText('We could not get this file. Try again.');"],
    ['report-in-trash with the days left, no Open file', 'report-in-trash with the days left, no Download file'],
    ['no violation, no sideways scroll, Open file 56 (Calm 64)', 'no violation, no sideways scroll, Download file 56 (Calm 64)'],
  ],
  'apps/mobile/test/STORY-057.document-uploader.test.tsx': [
    [
      "const gone = ['report-open', 'report-opening', 'report-open-note', 'report-open-error', 'report-open-limit', 'report-open-offline'];",
      "const gone = ['report-open', 'report-opening', 'report-open-copy', 'report-open-started', 'report-open-note', 'report-open-error', 'report-open-limit', 'report-open-offline'];",
    ],
    ["{ status: 'openLimit' }, { status: 'opening' }] as Array", "{ status: 'openLimit' }, { status: 'opening' }, { status: 'openStarted' }] as Array"],
    ['not.toMatch(/Open file|Opening a report is saved/);', 'not.toMatch(/Open file|Download file|Opening a report is saved|Activity will show|saves a copy/);'],
  ],
  'e2e/mobile/STORY-057-report-screen.yaml': [
    ['- assertNotVisible: ".*Open file.*"\n', '- assertNotVisible: ".*Open file.*"\n- assertNotVisible: ".*Download file.*"\n'],
  ],
};

const problems = [];
const out = Object.entries(jobs).map(([file, edits]) => {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const [from, to] of edits) {
    const n = text.split(from).length - 1;
    if (n !== 1) problems.push(`${file}: expected 1 of ${JSON.stringify(from.slice(0, 80))}, found ${n}`);
    else text = text.replace(from, () => to);
  }
  return [file, text];
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (argv.includes('--check')) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [file, text] of out) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
