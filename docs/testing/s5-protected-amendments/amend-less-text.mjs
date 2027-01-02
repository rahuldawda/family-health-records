#!/usr/bin/env node
// STORY-122, second round ("less text", group 1 of the design manager's word list): the PROTECTED tests whose words or ids changed on purpose. For the qa-lead to read, the team lead applies it.
// It is applied AFTER amend-s122-simpler-words.mjs. Every changed assertion is one pair below, under the row of the list that changed it. What is not listed here is unchanged.
// Rules kept: a line that went is asserted to be gone; a word that is now only spoken is asserted as spoken; a fact that moved is asserted where it is now.
//
//   node docs/testing/s5-protected-amendments/amend-less-text.mjs --check
//   node docs/testing/s5-protected-amendments/amend-less-text.mjs
//
// An edit is [old, new] or [old, new, times]: the old text must be there exactly once, or exactly `times` times. Nothing is written when one of them is not.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const jobs = [];
const job = (file, ...edits) => jobs.push({ file, edits });
const unit = (app, name, ...edits) => job(`apps/${app}/test/${name}`, ...edits);

// ---------------------------------------------------------------------------------------------------------------------------- the catalogue and core
// A1/A2 (the file row says "PDF"), A16 (one sentence for the blank pages, before and after saving)
job('packages/i18n/test/STORY-001.upload-android-keys.test.ts',
  ['the photo row says the photos are saved and not read yet; the file row names WhatsApp', 'the photo row says the photos are saved and not read yet; the file row says "PDF"'],
  ["expect(get('chooseHintPhone')).toMatch(/WhatsApp/);", "expect(get('chooseHintPhone')).toBe('PDF');"],
  ["expect(get('removedPages_other').replace('{{count}}', '2')).toBe('2 pages removed (blank pages).');", "expect(get('blankRemoved_other').replace('{{count}}', '2')).toBe('2 blank pages removed');"]);
job('packages/i18n/test/STORY-006.upload-keys.test.ts',
  ['(STORY-007 AC7: "2 pages removed (blank pages)")', '(STORY-007 AC7: "2 blank pages removed")'],
  ["removedPages_one: [], removedPages_other: ['count'], ", ''],
  ['the removed pages sentence is the story\\\'s: "2 pages removed (blank pages)" and one page the singular', 'the removed pages sentence is the story\\\'s: "2 blank pages removed" and one page the singular'],
  ["expect((get('removedPages_other') as string).replace('{{count}}', '2')).toBe('2 pages removed (blank pages).'); expect(get('removedPages_one')).toMatch(/^1 page removed/);",
    "expect((get('blankRemoved_other') as string).replace('{{count}}', '2')).toBe('2 blank pages removed'); expect((get('blankRemoved_one') as string).replace('{{count}}', '1')).toBe('1 blank page removed');"],
  // A7: the size of the file comes first
  ['toMatch(/\\{\\{limit\\}\\} MB[\\s\\S]*\\{\\{size\\}\\} MB/)', 'toMatch(/\\{\\{size\\}\\} MB[\\s\\S]*\\{\\{limit\\}\\} MB/)']);
// T5: the button "Show as list" stands under the sentence, so the sentence does not name it
job('packages/core/test/STORY-026.signed-results.test.ts',
  ["'{{count}} result is not on the chart. To see it, press \"{{list}}\".'", "'{{count}} result is not on the chart.'"],
  ["'{{count}} results are not on the chart. To see them, press \"{{list}}\".'", "'{{count}} results are not on the chart.'"],
  ["'{{count}} other result is not on the chart. To see it, press \"{{list}}\".'", "'{{count}} other result is not on the chart.'"],
  ["'{{count}} other results are not on the chart. To see them, press \"{{list}}\".'", "'{{count}} other results are not on the chart.'"]);
// H14, H15, H11 and T7, T4, T6
job('packages/core/test/STORY-026.trends-summary.test.ts',
  ["'<n> values from your reports are waiting to be checked.', 'Check them', 'Waiting for <name> to check them.', '<n> values are still waiting to be checked.',", "'<n> values to check', 'Check them', 'Waiting for <name> to check them.', '<n> more to check',"],
  ["'Your reports are saved. There are no results to show here.'", "'No results to show'"],
  ["'Open its chart', 'Point details', 'Close'", "'Open its chart', 'Close'"],
  ["'<test> uses a different unit and cannot be drawn on this chart. Open it on its own.'", "'<test> has a different unit.'"],
  ["'<n> more values are waiting to be checked.', '<n> values for <test> are waiting to be checked.'", "'<n> values for <test> are waiting to be checked.'"]);

// ---------------------------------------------------------------------------------------------------------------------------- unit, web
// A16
unit('web', 'STORY-006.upload-screens.test.tsx',
  ['fmt(cat.removedPages_other!, { count: 2 })', 'fmt(cat.blankRemoved_other!, { count: 2 })'],
  ['the neutral line "It will be saved, but we could not make this file smaller."', 'the neutral line "We could not make this file smaller."'],
  ['a failed save says "We could not save this. Nothing was added. Try again."', 'a failed save says "Not saved. Try again."']);
// A11
unit('web', 'STORY-011.upload-suggestions.test.tsx', ['Calm with no date found: "Date of report: not found" and', 'Calm with no date found: "No report date found" and']);
unit('mobile', 'STORY-011.upload-suggestions.test.tsx', ['Calm with no date: "Date of report: not found" and', 'Calm with no date: "No report date found" and']);
// H8: there is no drop area; a file can be dropped anywhere on the page
unit('web', 'STORY-011.not-saved.test.tsx',
  ["all(await s.draw(), 'section').find((n) => n.props['data-testid'] === 'upload-dropzone')!.props['onDrop']({ preventDefault: () => {}, dataTransfer: { items: [], files } });", "await s.draw(); s.drop(files);"],
  ["vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {}, setTimeout: () => 0, clearTimeout: () => {} });", "const listeners = new Map<string, (e: unknown) => void>();\n  vi.stubGlobal('window', { addEventListener: (k: string, f: (e: unknown) => void) => { listeners.set(k, f); }, removeEventListener: (k: string) => { listeners.delete(k); }, setTimeout: () => 0, clearTimeout: () => {} });\n  const drop = (files: unknown[]) => listeners.get('drop')!({ preventDefault: () => {}, dataTransfer: { types: ['Files'], items: [], files } });"],
  ["return { draw, open, person, toReview, review, settle, note, said };", "return { draw, open, person, toReview, review, settle, note, said, drop };"]);
// V1, V4, V10, V16, V17, V6
unit('web', 'STORY-014.value-review.test.tsx',
  ['STORY-014 AC-1 review-explain only when 5 or more values wait; review-unreadable only', 'STORY-014 AC-1 no explaining line, however many values wait; review-unreadable only'],
  ["expect(byId(html, 'review-explain')).not.toBeNull();", "expect(byId(html, 'review-explain')).toBeNull();"],
  ["toBe('1 row could not be read')", "toBe('1 unreadable row')"],
  ["expect(text(byId(skipped, 'review-skipped'))).toContain('2 skipped'); expect(text(byId(skipped, 'review-skipped'))).toContain('Still waiting');", "expect(text(byId(skipped, 'review-skipped'))).toContain('2 skipped'); expect(text(byId(skipped, 'review-skipped'))).not.toContain('Still waiting');"],
  ['progress and report line: "Value 1 of 2." (one report waits: no second count)', 'progress and report line: "1 of 2" (no second count)'],
  ["expect(text(byId(html, 'review-check-progress'))).toBe('Value 1 of 2.');", "expect(text(byId(html, 'review-check-progress'))).toBe('1 of 2');"],
  ['a numeric keyboard, the hint, autofill off', 'a numeric keyboard, the label that says where to look, autofill off'],
  ["expect(text(byId(html, 'review-change-hint'))).toBe('Type what is printed on your paper.');", "expect(byId(html, 'review-change-hint')).toBeNull(); expect(text(byId(html, 'review-change'))).toContain('Value on the paper');"],
  ["toBe('We could not read this row. You can type it in.')", "toBe('Type it in from the paper.')"],
  ['the title is the page heading and the focus target, the count, the next report and its waiting values, Carry on and Stop for now', 'the title is the page heading and the focus target, the next report, Carry on and Stop for now; no counts'],
  ["expect(text(byId(html, 'review-rest-count'))).toBe('1 of 3 values checked.');", "expect(byId(html, 'review-rest-count')).toBeNull();"],
  ["toBe('Next: Lab report, 3 May 2026. 2 values.')", "toBe('Next: Lab report, 3 May 2026')"],
  ["['review-rest-title', 'review-rest-count', 'review-rest-next',", "['review-rest-title', 'review-rest-next',"]);
// T5
unit('web', 'STORY-026.signed-results.test.tsx',
  ['are counted, with the button named as it is written (Calm too)', 'are counted (Calm too); the button that shows them stands below and is not named again'],
  ["toContain('1 result is not on the chart. To see it, press \"Show as list\".')", "toBe('1 result is not on the chart.')"],
  ["toContain('2 results are not on the chart. To see them, press \"Show as a list\".')", "toBe('2 results are not on the chart.')"],
  ["toContain('1 other result is not on the chart. To see it, press \"Show as list\".')", "toBe('1 other result is not on the chart.')"]);
// H15
unit('web', 'STORY-028.out-none-waiting.test.tsx', ['2 values are still waiting to be checked\\.<', '2 more to check<']);
// H5, H11, H14, H15, G1, V7
unit('web', 'STORY-028.summary-slot.test.tsx',
  ["toBe('2 values are still waiting to be checked.')", "toBe('2 more to check')"],
  ['one waiting value reads in the singular: "1 value is still waiting to be checked."', 'one waiting value: "1 more to check"'],
  ["toBe('1 value is still waiting to be checked.')", "toBe('1 more to check')"],
  ["toBe('Your reports are saved. There are no results to show here.')", "toBe('No results to show')"],
  ["toContain('3 values from your reports are waiting to be checked.')", "toContain('3 values to check')"],
  ["toContain('1 value from your reports is waiting to be checked.')", "toContain('1 value to check')"],
  ['with "We could not load this. Try again." and summary-retry "Try again" (a button)', 'with "This did not load." and summary-retry "Try again" (a button)'],
  ["toContain('We could not load this. Try again.')", "toContain('This did not load.')"],
  ['summary-offline "Needs a connection" with "Connect to the internet, then try again." and summary-retry;', 'summary-offline "Needs a connection" and summary-retry, with no second sentence;'],
  ["toContain('Connect to the internet, then try again.')", "not.toContain('Connect to the internet')"],
  ['with "Show all 7 out of range" and "Show all 8"', 'with "Show all 7" (spoken: "Show all 7 out of range") and "Show all 8"'],
  ["    expect(text(byId(h, 'summary-out-more'))).toBe(`Show all ${v.kind === 'content' ? v.summary.outAll.length : 0} out of range`);\n",
    "    const total = v.kind === 'content' ? v.summary.outAll.length : 0;\n    expect(text(byId(h, 'summary-out-more'))).toBe(`Show all ${total}`); expect(byId(h, 'summary-out-more')!.attrs['aria-label']).toBe(`Show all ${total} out of range`);\n"]);
// E rows: "Name" and "Phone" stand under the heading "Emergency contact"
unit('web', 'STORY-050.emergency-card-form.test.tsx',
  ["'Medicines', 'Relationship', 'Phone number']", "'Medicines', 'Relationship', 'Phone']"],
  ["'Medicines', 'Emergency contact name', 'Relationship', 'Phone number', 'I have told them']", "'Medicines', 'Name', 'Relationship', 'Phone', 'I have told them']"]);
unit('web', 'STORY-051.emergency-card-web.test.tsx',
  ['name as the heading, "Last updated <date>"', 'name as the heading, "Updated <date>"'],
  ['no edit control for a viewer, "Edit card" for an editor', 'no edit control for a viewer; "Edit" for an editor, spoken "Edit card"'],
  ["expect(text(view({ canEdit: true }), 'ec-edit')).toBe(cat.emergency.edit);", "const e = view({ canEdit: true }); expect(tag(e, 'ec-edit')).toContain(`aria-label=\"${cat.emergency.edit}\"`); expect(e).toMatch(new RegExp(`data-testid=\"ec-edit\"[^>]*>(?:<svg[\\\\s\\\\S]*?</svg>)?(?:<[^>]+>)*${cat.emergency.editShort}<`));"]);
// A11, R3, R4, R5, R8, F27
unit('web', 'STORY-057.document-uploader.test.tsx',
  ['STORY-057 AC-6 Download file (web) and', 'STORY-057 AC-6 Download (web) and'],
  ['offline: Download file is aria-disabled', 'offline: Download is aria-disabled'],
  ['the sentence with the days, and no Download file', 'the sentence with the days, and no Download'],
  ['only Back and Download file;', 'only Back and Download;'],
  ['STORY-057 AC-6 lab and doctor lines only when known', 'STORY-057 AC-6 lab and doctor only when known: the names alone on the screen, with their labels for a screen reader'],
  ["expect(at(screen(), 'report-lab')).toBe('Lab or hospital: Example Diagnostics Lab');", "const seen = (id: string) => text(all(byId(screen(), id)!, (e) => e.attrs['aria-hidden'] === 'true')[0] ?? null); const spoken = (id: string) => text(all(byId(screen(), id)!, (e) => (e.attrs.class ?? '').includes('visually-hidden'))[0] ?? null);\n    expect(seen('report-lab')).toBe('Example Diagnostics Lab'); expect(spoken('report-lab')).toBe('Lab or hospital: Example Diagnostics Lab');"],
  ["expect(at(screen(), 'report-doctor')).toBe('Doctor: Dr. Example Referrer');", "expect(seen('report-doctor')).toBe('Dr. Example Referrer'); expect(spoken('report-doctor')).toBe('Doctor: Dr. Example Referrer');"],
  ["toEqual(['report-title', 'report-person', 'report-lab', 'report-doctor', 'report-chip-not-optimised', 'report-chip-handwritten', 'report-pages', 'report-removed-pages',", "toEqual(['report-title', 'report-lab', 'report-doctor', 'report-person', 'report-chip-not-optimised', 'report-chip-handwritten', 'report-removed-pages',"],
  ['STORY-057 AC-6 "3 pages", the removed-pages line only when above 0', 'STORY-057 AC-6 no count of pages beside the list of pages, the removed-pages line only when above 0'],
  ["expect(at(screen(), 'report-pages')).toBe('3 pages');", "expect(byId(screen(), 'report-pages')).toBeNull(); expect(pageText(screen())).not.toMatch(/\\b3 pages\\b/);"],
  ["toContain('2 pages were removed')", "toBe('2 blank pages removed')"],
  ['STORY-057 AC-6 "Download file": a button', 'STORY-057 AC-6 "Download": a button'],
  ["expect(at(html, 'report-open')).toBe('Download file');", "expect(at(html, 'report-open')).toBe('Download');"],
  ["toBe('This saves a copy on this device. If other people use it, delete the copy when you are done.')", "toBe('This saves a copy on this device. If others use it, delete the copy afterwards.')"],
  ["toBe('Activity will show that you opened this report.')", "toBe('Your family sees in Activity that you opened it.')"]);
// H7, P2, G1
unit('web', 'STORY-058.person-sheet.test.tsx',
  ['it is the first row, before the people, with its line', 'it is the first row, before the people, with its name only'],
  ["expect(text(byId(html, 'whose-row-everyone'))).toContain('Everyone');\n    expect(text(byId(html, 'whose-row-everyone'))).toContain('Reports of all of you, newest first');", "expect(text(byId(html, 'whose-row-everyone'))).toContain('Everyone');\n    expect(pageText(html)).not.toContain('newest first');"],
  ["toContain('We could not load the people. Try again.')", "toContain('This did not load.')"],
  ['it reads "Showing: <name> (you)" for the own person and "Showing: <name>" for another', 'it shows "<name> (you)" for the own person and "<name>" for another, and is spoken "Showing: ..."'],
  ["expect(text(byId(button(), 'whose-button'))).toBe('Showing: Mina Member (you)');", "expect(text(byId(button(), 'whose-name'))).toBe('Mina Member (you)'); expect(byId(button(), 'whose-button')!.attrs['aria-label']).toBe('Showing: Mina Member (you)');"],
  ["expect(text(byId(button({ name: 'Xavier Xtra', isYou: false }), 'whose-button'))).toBe('Showing: Xavier Xtra');", "const other = button({ name: 'Xavier Xtra', isYou: false });\n    expect(text(byId(other, 'whose-name'))).toBe('Xavier Xtra'); expect(byId(other, 'whose-button')!.attrs['aria-label']).toBe('Showing: Xavier Xtra');"],
  ['on Reports with Everyone it reads "Showing: Everyone"', 'on Reports with Everyone it shows "Everyone" and is spoken "Showing: Everyone"'],
  ["expect(text(byId(button({ everyone: true }), 'whose-button'))).toBe('Showing: Everyone');", "const html = button({ everyone: true });\n    expect(text(byId(html, 'whose-name'))).toBe('Everyone'); expect(byId(html, 'whose-button')!.attrs['aria-label']).toBe('Showing: Everyone');"]);
// P1: only the exception is marked
unit('web', 'STORY-058.profile-switcher.test.tsx',
  ['chips: "Has a sign-in" for a person with a login, "No phone" for a managed person;', 'chips: none for a person with a login, "No phone" for a managed person;'],
  ["expect(text(byId(html, 'family-person-p-o'))).toContain('Has a sign-in');", "expect(text(byId(html, 'family-person-p-o'))).not.toMatch(/sign-in|No phone/);"]);
// The missing-field rule (G5, G6, P4): the button can always be pressed, and what is missing is said after the press. The press itself is checked in STORY-122.less-text.test.tsx and in the browser.
unit('web', 'STORY-062.admin-menu.test.tsx',
  ['nobody is chosen at first, so the button says why it waits: "Choose a person first"', 'nobody is chosen at first, and nothing is asked before the button is pressed'],
  ["expect(isDisabled(byId(html, 'transfer-cta'))).toBe(true);\n    expect(text(byId(html, 'transfer-reason'))).toBe('Choose a person first');", "expect(isDisabled(byId(html, 'transfer-cta'))).toBe(false);\n    expect(byId(html, 'transfer-reason')).toBeNull();"]);
unit('web', 'STORY-064.profile-form.test.tsx',
  ['an empty name: Continue is disabled with the reason "Add a name first"', 'an empty name: Continue can be pressed, and nothing is asked before that'],
  ["expect(isDisabled(byId(html, 'add-continue'))).toBe(true);\n    expect(text(byId(html, 'add-reason'))).toBe('Add a name first');", "expect(isDisabled(byId(html, 'add-continue'))).toBe(false);\n    expect(byId(html, 'add-reason')).toBeNull();"],
  ['a name but no date of birth: the reason is "Add a date of birth"', 'a name but no date of birth: the same'],
  ["expect(isDisabled(byId(html, 'add-continue'))).toBe(true);\n    expect(text(byId(html, 'add-reason'))).toBe('Add a date of birth');", "expect(isDisabled(byId(html, 'add-continue'))).toBe(false);\n    expect(byId(html, 'add-reason')).toBeNull();"],
  ['name and date but no relationship: Continue is disabled with the reason "Choose a relationship" (the server refuses a missing relationship)', 'name and date but no relationship: the same (the server refuses a missing relationship)'],
  ["expect(isDisabled(byId(html, 'add-continue'))).toBe(true);\n    expect(text(byId(html, 'add-reason'))).toBe('Choose a relationship');", "expect(isDisabled(byId(html, 'add-continue'))).toBe(false);\n    expect(byId(html, 'add-reason')).toBeNull();"],
  ['the reasons come in the order name, date of birth, relationship; offline comes before all of them', 'offline comes before what is missing, and is said at once'],
  ["    expect(text(byId(addP({ initialDate: filled }), 'add-reason'))).toBe('Add a name first');\n    expect(text(byId(addP({ initialName: 'Gita Grandma', relationship: 'parent' }), 'add-reason'))).toBe('Add a date of birth');\n    expect(text(byId(addP({ initialName: 'Gita Grandma', initialDate: filled, online: false }), 'add-reason'))).toBe('Needs a connection');", "    expect(text(byId(addP({ online: false }), 'add-reason'))).toBe('Needs a connection');\n    expect(text(byId(addP({ initialName: 'Gita Grandma', initialDate: filled, online: false }), 'add-reason'))).toBe('Needs a connection');"],
  ["toBe('This person does not need a phone. You can hand their reports over later.')", "toBe('No phone needed')"]);
// N6, N9
unit('web', 'STORY-066.invite-screen.test.tsx',
  ['the switch "This is for someone already in the app without a phone" is offered', 'the switch "Someone already in the app" is offered'],
  ["toContain('This is for someone already in the app without a phone')", "toContain('Someone already in the app')"],
  ['it says "Expires on 26 Dec 2026" and "Works once"', 'it says "Works once, until 26 Dec 2026", in one line'],
  ["toBe('Expires on 26 Dec 2026')", "toBe('Works once, until 26 Dec 2026')"],
  ["expect(text(byId(ready, 'invite-once'))).toBe('Works once');", "expect(byId(ready, 'invite-once')).toBeNull();"]);
// The look (G rows)
unit('web', 'STORY-072.look-choice.test.tsx',
  ['asks "How would you like the app to look?" with one h1', 'asks "Choose a look" with one h1'],
  ["toEqual(['How would you like the app to look?'])", "toEqual(['Choose a look'])"],
  ["toBe('How would you like the app to look?')", "toBe('Choose a look')"],
  ['offers exactly two choices, "Calm (simple, large)" and "Standard", each with its sentence and a picture', 'offers exactly two choices, "Calm", with what it gives, and "Standard", each with a picture'],
  ["expect(t).toContain('Calm (simple, large)');\n    expect(t).toContain('Three big buttons and large writing.');", "expect(t).toContain('Calm');\n    expect(t).toContain('Large text, three big buttons');"],
  ["    expect(t).toContain('More on each screen, normal-size writing.');\n", "    expect(t).not.toContain('normal-size');\n"],
  ['and Continue is disabled with the reason "Choose one to continue"', 'Continue can be pressed, and nothing is asked before that'],
  ["    expect(isDisabled(go)).toBe(true);\n    const reason = byId(html, 'look-reason');\n    expect(text(reason)).toBe('Choose one to continue');\n    expect(go!.attrs['aria-describedby']).toContain(reason!.attrs.id!);", "    expect(isDisabled(go)).toBe(false);\n    expect(byId(html, 'look-reason')).toBeNull();"],
  ["toBe('You can change this later in Settings.')", "toBe('Change it any time in Settings.')"],
  ['Settings has a row "How the app looks" that links', 'Settings has a row "Appearance" that links'],
  ["toContain('How the app looks')", "toContain('Appearance')"]);
// T4: the title of the details is the date
unit('web', 'STORY-084.source-deleted-trend.test.tsx', ["expect(text(byId(html, 'trend-detail-date-x-del'))).toBe('14 Jun 2026');", "expect(text(byId(html, 'trend-details-title'))).toBe('14 Jun 2026');"]);
// S3
unit('web', 'STORY-085.signin-screen.test.tsx', ['[^<]*Invite link/', '[^<]*Paste your invite link/']);
// F37: one sentence less, and a new order
unit('web', 'STORY-088.delete-account-screen.test.tsx',
  ["['title', 'body', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7']", "['title', 'body', 'b4', 'b3', 'b1', 'b5', 'b6', 'b7']"],
  ["    expect(html).not.toMatch(/papers/i);\n", "    expect(html).not.toMatch(/papers/i); expect(html).not.toContain('Your own reports are removed.');\n    const places = ['b4', 'b3', 'b1', 'b5', 'b6', 'b7'].map((k) => html.indexOf(esc(cat(`del.${k}`)))); expect(places, 'the way back comes first').toEqual([...places].sort((a, b) => a - b));\n"]);
// F40: the policy page keeps its version line
unit('web', 'STORY-091.consent-settings.test.tsx',
  ['shows the date the user agreed (19 Dec 2026) and the policy version, not an ISO string', 'shows the date the user agreed (19 Dec 2026), not an ISO string; the version is on the policy page'],
  ["expect(html).toContain('19 Dec 2026');\n    expect(html).toContain('privacy-v1');", "expect(html).toContain('You agreed to the privacy policy on 19 Dec 2026.');\n    expect(html).not.toContain('privacy-v1');"]);
// G5, G6
unit('web', 'STORY-100.about-you-screen.test.tsx',
  ['an empty date: Continue is aria-disabled and the reason says "Add your date of birth"', 'an empty date: Continue can be pressed, and nothing is asked before that'],
  ["    expect(isDisabled(byId(html, 'about-continue'))).toBe(true);\n    expect(text(byId(html, 'about-reason'))).toBe('Add your date of birth');\n    expect(text(byId(html, 'about-continue'))).toBe('Continue');\n    expect(byId(html, 'about-continue')?.attrs['aria-describedby']).toBe(byId(html, 'about-reason')?.attrs.id);",
    "    expect(isDisabled(byId(html, 'about-continue'))).toBe(false);\n    expect(byId(html, 'about-reason')).toBeNull();\n    expect(text(byId(html, 'about-continue'))).toBe('Continue');"],
  ['a cleared name with a date: the reason says "Name is needed"', 'a cleared name with a date: the same'],
  ["    expect(isDisabled(byId(html, 'about-continue'))).toBe(true);\n    expect(text(byId(html, 'about-reason'))).toBe('Name is needed');", "    expect(isDisabled(byId(html, 'about-continue'))).toBe(false);\n    expect(byId(html, 'about-reason')).toBeNull();"],
  ["toBe('Date of birth cannot be in the future')", "toBe('Use a date in the past')"],
  ['title, name, day, month, year, reason, button', 'title, name, day, month, year, button'],
  ["'about-year', 'about-reason', 'about-continue']);", "'about-year', 'about-continue']);"]);
// P1
unit('web', 'STORY-101.withdraw-consent.test.tsx', ["expect(text(byId(person({ person: { ...NANI, hasLogin: true }, canWithdraw: false }), 'person-chip'))).toBe('Has a sign-in');", "expect(byId(person({ person: { ...NANI, hasLogin: true }, canWithdraw: false }), 'person-chip')).toBeNull();"]);
// G: the note is gone, and the Settings row says only the look
unit('web', 'STORY-102.appearance-screen.test.tsx',
  ['import { all, byId, pageText, parse,', 'import { all, byId, parse,'],
  ['then Colours, then Mode, then the note, Save last', 'then Colours, then Mode, Save last, with no note'],
  ["toEqual(['mode', 'mode', 'mode', 'note', 'save']);\n    expect(text(byId(html, 'appearance-note'))).toBe('Saved in this browser only. Signing out keeps it.');", "toEqual(['mode', 'mode', 'mode', 'save']);"],
  ['the Settings row keeps its name and second line, and gains "Cool, same as device"', 'the Settings row is named "Appearance" and says Calm or Standard, nothing more'],
  ["    expect(text(byId(html, 'settings-look-appearance'))).toBe('Cool, same as device');\n    expect(text(byId(html, 'settings-look'))).toContain('How the app looks');\n    expect(pageText(html)).not.toMatch(/appearance/i);", "    expect(byId(html, 'settings-look-appearance')).toBeNull();\n    expect(text(byId(html, 'settings-look'))).toBe(`Appearance ${uiMode === 'calm' ? 'Calm' : 'Standard'}`);"]);
// A14
unit('web', 'STORY-108.strings.test.ts',
  ["'You have made many changes in the last hour. Nothing was added. Try again later.'", "'Too many changes this hour. Not saved. Try again later.'"],
  ["'This report may not be saved yet. Stay on this screen, check your internet, then press Save report again.'", "'This may not be saved. Check your internet, then press Save report again.'"]);

// ---------------------------------------------------------------------------------------------------------------------------- unit, Android: the same rows
// A12 (the missing-field rule on "Who is this for?"), A16
unit('mobile', 'STORY-006.upload-screens.test.tsx',
  ['the own person first with "(you)"; Continue is disabled with its reason until one is chosen', 'the own person first with "(you)"; Continue can be pressed, and nothing is asked before that'],
  ["expect((by(html, 'upload-continue')!.props.accessibilityState as { disabled?: boolean }).disabled).toBe(true); expect(pageText(html)).toContain(cat.chooseFirst);", "expect((by(html, 'upload-continue')!.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled).toBeFalsy(); expect(pageText(html)).not.toContain(cat.chooseFirst);"],
  ['fmt(cat.removedPages_other!, { count: 2 })', 'fmt(cat.blankRemoved_other!, { count: 2 })']);
// V16
unit('mobile', 'STORY-014.review-fields.test.tsx',
  ["toBe('Value');\n    expect(pageText(html)).toContain('Type what is printed on your paper.');", "toBe('Value on the paper');\n    expect(pageText(html)).not.toContain('Type what is printed on your paper.');"]);
// V1, V4, V10, V16, V17, V6
unit('mobile', 'STORY-014.value-review.test.tsx',
  ['STORY-014 AC-1 review-explain only when 5 or more values wait; review-unreadable only', 'STORY-014 AC-1 no explaining line, however many values wait; review-unreadable only'],
  ["expect(byId(html, 'review-explain')).not.toBeNull();", "expect(byId(html, 'review-explain')).toBeNull();"],
  ["toBe('1 row could not be read')", "toBe('1 unreadable row')"],
  ["expect(text(byId(skipped, 'review-skipped'))).toContain('2 skipped'); expect(text(byId(skipped, 'review-skipped'))).toContain('Still waiting');", "expect(text(byId(skipped, 'review-skipped'))).toContain('2 skipped'); expect(text(byId(skipped, 'review-skipped'))).not.toContain('Still waiting');"],
  ['progress and report line: "Value 1 of 2." (one report waits: no second count)', 'progress and report line: "1 of 2" (no second count)'],
  ["expect(text(byId(html, 'review-check-progress'))).toBe('Value 1 of 2.');", "expect(text(byId(html, 'review-check-progress'))).toBe('1 of 2');"],
  ['a numeric keyboard, the hint, autofill off', 'a numeric keyboard, the label that says where to look, autofill off'],
  ["expect(text(byId(html, 'review-change-hint'))).toBe('Type what is printed on your paper.');", "expect(byId(html, 'review-change-hint')).toBeNull(); expect(text(byId(html, 'review-change'))).toContain('Value on the paper');"],
  ["toBe('We could not read this row. You can type it in.')", "toBe('Type it in from the paper.')"],
  ['the title is the page heading and the focus target, the count, the next report and its waiting values, Carry on and Stop for now', 'the title is the page heading and the focus target, the next report, Carry on and Stop for now; no counts'],
  ["expect(text(byId(html, 'review-rest-count'))).toBe('1 of 3 values checked.');", "expect(byId(html, 'review-rest-count')).toBeNull();"],
  ["toBe('Next: Lab report, 3 May 2026. 2 values.')", "toBe('Next: Lab report, 3 May 2026')"],
  ["['review-rest-title', 'review-rest-count', 'review-rest-next',", "['review-rest-title', 'review-rest-next',"]);
// T1, T5
unit('mobile', 'STORY-026.signed-results.test.tsx',
  ['its date, its status and the count of both', 'its date and its status; the count of both is spoken only'],
  ["expect(at(html, 'trends-row-count-LDL_C')).toContain('2 results');", "expect(html).not.toContain('trends-row-count-LDL_C');\n    expect(byId(html, 'trends-row-LDL_C')!.attrs['aria-label']).toContain('2 results');"],
  ['are counted, with the button named as it is written (Calm too)', 'are counted (Calm too); the button that shows them stands below and is not named again'],
  ["toContain('1 result is not on the chart. To see it, press \"Show as list\".')", "toBe('1 result is not on the chart.')"],
  ["toContain('2 results are not on the chart. To see them, press \"Show as a list\".')", "toBe('2 results are not on the chart.')"],
  ["toContain('1 other result is not on the chart. To see it, press \"Show as list\".')", "toBe('1 other result is not on the chart.')"]);
// H15, H5
unit('mobile', 'STORY-028.out-none-waiting.test.tsx', ["toBe('2 values are still waiting to be checked.')", "toBe('2 more to check')"]);
unit('mobile', 'STORY-028.summary-a11y.test.tsx',
  ['"Show all" and Retry are buttons with their words as their name', '"Show all" and Retry are buttons; "Show all 7" is spoken "Show all 7 out of range"'],
  ["expect(by(h, 'summary-out-more')!.text).toMatch(/^Show all \\d+ out of range$/);", "expect(by(h, 'summary-out-more')!.text).toMatch(/^Show all \\d+$/); expect(by(h, 'summary-out-more')!.props.accessibilityLabel).toBe(`${by(h, 'summary-out-more')!.text} out of range`);"]);
// H5, H11, H14, H15, G1, V7
unit('mobile', 'STORY-028.summary-slot.test.tsx',
  ['"<n> values are still waiting to be checked." says how many wait', '"<n> more to check" says how many wait'],
  ["toBe('3 values are still waiting to be checked.')", "toBe('3 more to check')"],
  ["toBe('Your reports are saved. There are no results to show here.')", "toBe('No results to show')"],
  ["toContain('3 values from your reports are waiting to be checked.')", "toContain('3 values to check')"],
  ["toContain('1 value from your reports is waiting to be checked.')", "toContain('1 value to check')"],
  ["toContain('We could not load this. Try again.')", "toContain('This did not load.')"],
  ["toContain('Connect to the internet, then try again.')", "not.toContain('Connect to the internet')"],
  ['with "Show all 7 out of range" and "Show all 8"', 'with "Show all 7" (spoken: "Show all 7 out of range") and "Show all 8"'],
  ["expect(text(byId(h, 'summary-out-more'))).toBe(`Show all ${v.summary.outAll.length} out of range`);", "expect(text(byId(h, 'summary-out-more'))).toBe(`Show all ${v.summary.outAll.length}`); expect(byId(h, 'summary-out-more')!.attrs['aria-label']).toBe(`Show all ${v.summary.outAll.length} out of range`);"]);
// E rows
unit('mobile', 'STORY-050.emergency-card-form.test.tsx', ["'Medicines', 'Emergency contact name', 'Relationship', 'Phone number', 'I have told them'", "'Medicines', 'Name', 'Relationship', 'Phone', 'I have told them'"]);
unit('mobile', 'STORY-051.emergency-card-screen.test.tsx',
  ['the order top to bottom: name, age, "Last updated <date>"', 'the order top to bottom: name, age, "Updated <date>"'],
  ['the same values and "Last updated <date>"', 'the same values and "Updated <date>"'],
  ['an editor has "Edit card" (Standard only)', 'an editor has "Edit", spoken "Edit card" (Standard only)'],
  ["expect(by(view({ canEdit: true }), 'ec-edit')!.text).toBe(cat.edit);", "expect(by(view({ canEdit: true }), 'ec-edit')!.text).toContain(cat.editShort!); expect(by(view({ canEdit: true }), 'ec-edit')!.text).not.toContain(cat.edit!); expect(by(view({ canEdit: true }), 'ec-edit')!.props.accessibilityLabel).toBe(cat.edit);"]);
// A11, R3, R5, R8
unit('mobile', 'STORY-057.document-uploader.test.tsx',
  ["toEqual(['report-title', 'report-person', 'report-lab', 'report-doctor', 'report-chip-not-optimised', 'report-chip-handwritten', 'report-added-by', 'report-pages', 'report-removed-pages',", "toEqual(['report-title', 'report-lab', 'report-doctor', 'report-person', 'report-chip-not-optimised', 'report-chip-handwritten', 'report-added-by', 'report-removed-pages',"],
  ['/Open file|Download file|Opening a report is saved|Activity will show|saves a copy/', '/Open file|Download|Opening a report is saved|sees in Activity|saves a copy/']);
// H7, P2, G1
unit('mobile', 'STORY-058.person-sheet.test.tsx',
  ['it is the first row, before the people, with its line', 'it is the first row, before the people, with its name only'],
  ["expect(text(byId(html, 'whose-row-everyone'))).toContain('Everyone');\n    expect(text(byId(html, 'whose-row-everyone'))).toContain('Reports of all of you, newest first');", "expect(text(byId(html, 'whose-row-everyone'))).toContain('Everyone');\n    expect(pageText(html)).not.toContain('newest first');"],
  ["toContain('We could not load the people. Try again.')", "toContain('This did not load.')"],
  ['it reads "Showing: <name> (you)" for the own person and "Showing: <name>" for another', 'it shows "<name> (you)" for the own person and "<name>" for another, and is spoken "Showing: ..."'],
  ["expect(text(byId(button(), 'whose-button'))).toBe('Showing: Mina Member (you)');", "expect(text(byId(button(), 'whose-name'))).toBe('Mina Member (you)'); expect(byId(button(), 'whose-button')!.attrs['aria-label']).toBe('Showing: Mina Member (you)');"],
  ["expect(text(byId(button({ name: 'Xavier Xtra', isYou: false }), 'whose-button'))).toBe('Showing: Xavier Xtra');", "const other = button({ name: 'Xavier Xtra', isYou: false });\n    expect(text(byId(other, 'whose-name'))).toBe('Xavier Xtra'); expect(byId(other, 'whose-button')!.attrs['aria-label']).toBe('Showing: Xavier Xtra');"],
  ['on Reports with Everyone it reads "Showing: Everyone"', 'on Reports with Everyone it shows "Everyone" and is spoken "Showing: Everyone"'],
  ["expect(text(byId(button({ everyone: true }), 'whose-button'))).toBe('Showing: Everyone');", "const html = button({ everyone: true });\n    expect(text(byId(html, 'whose-name'))).toBe('Everyone'); expect(byId(html, 'whose-button')!.attrs['aria-label']).toBe('Showing: Everyone');"]);
// P1
unit('mobile', 'STORY-058.profile-switcher.test.tsx',
  ['chips: "Has a sign-in" for a person with a login, "No phone" for a managed person;', 'chips: none for a person with a login, "No phone" for a managed person;'],
  ["expect(text(byId(html, 'family-person-p-o'))).toContain('Has a sign-in');", "expect(text(byId(html, 'family-person-p-o'))).not.toMatch(/sign-in|No phone/);"]);
// G5, G6, P4: the missing-field rule; the press itself is checked in STORY-122.less-text.test.tsx and in the flows
unit('mobile', 'STORY-062.admin-menu.test.tsx',
  ['nobody is chosen at first, so the button says why it waits: "Choose a person first"', 'nobody is chosen at first, and nothing is asked before the button is pressed'],
  ["expect(isDisabled(byId(html, 'transfer-cta'))).toBe(true);\n    expect(text(byId(html, 'transfer-reason'))).toBe('Choose a person first');", "expect(isDisabled(byId(html, 'transfer-cta'))).toBe(false);\n    expect(byId(html, 'transfer-reason')).toBeNull();"]);
unit('mobile', 'STORY-064.profile-form.test.tsx',
  ['an empty name: Continue is disabled with the reason "Add a name first"', 'an empty name: Continue can be pressed, and nothing is asked before that'],
  ["expect(isDisabled(byId(html, 'add-continue'))).toBe(true);\n    expect(text(byId(html, 'add-reason'))).toBe('Add a name first');", "expect(isDisabled(byId(html, 'add-continue'))).toBe(false);\n    expect(byId(html, 'add-reason')).toBeNull();"],
  ['a name but no date of birth: the reason is "Add a date of birth"', 'a name but no date of birth: the same'],
  ["expect(isDisabled(byId(html, 'add-continue'))).toBe(true);\n    expect(text(byId(html, 'add-reason'))).toBe('Add a date of birth');", "expect(isDisabled(byId(html, 'add-continue'))).toBe(false);\n    expect(byId(html, 'add-reason')).toBeNull();"],
  ['name and date but no relationship: Continue is disabled with the reason "Choose a relationship" (the server refuses a missing relationship)', 'name and date but no relationship: the same (the server refuses a missing relationship)'],
  ["expect(isDisabled(byId(html, 'add-continue'))).toBe(true);\n    expect(text(byId(html, 'add-reason'))).toBe('Choose a relationship');", "expect(isDisabled(byId(html, 'add-continue'))).toBe(false);\n    expect(byId(html, 'add-reason')).toBeNull();"],
  ['the reasons come in the order name, date of birth, relationship; offline comes before all of them', 'offline comes before what is missing, and is said at once'],
  ["    expect(text(byId(addP({ initialDate: filled }), 'add-reason'))).toBe('Add a name first');\n    expect(text(byId(addP({ initialName: 'Gita Grandma', relationship: 'parent' }), 'add-reason'))).toBe('Add a date of birth');\n", "    expect(text(byId(addP({ online: false }), 'add-reason'))).toBe('Needs a connection');\n"],
  ["toBe('This person does not need a phone. You can hand their reports over later.')", "toBe('No phone needed')"]);
// N6, N9
unit('mobile', 'STORY-066.invite-screen.test.tsx',
  ['the switch "This is for someone already in the app without a phone" is offered', 'the switch "Someone already in the app" is offered'],
  ["toContain('This is for someone already in the app without a phone')", "toContain('Someone already in the app')"],
  ['it says "Expires on 26 Dec 2026" and "Works once"', 'it says "Works once, until 26 Dec 2026", in one line'],
  ["toBe('Expires on 26 Dec 2026')", "toBe('Works once, until 26 Dec 2026')"],
  ["expect(text(byId(ready, 'invite-once'))).toBe('Works once');", "expect(byId(ready, 'invite-once')).toBeNull();"]);
// The look (G rows)
unit('mobile', 'STORY-072.calm-mode-toggle.test.tsx',
  ['asks the question, offers "Calm (simple, large)" and "Standard" as two radio cards with a sentence and a picture without a spoken label', 'says "Choose a look", offers "Calm", with what it gives, and "Standard" as two radio cards with a picture without a spoken label'],
  ["toContain('How would you like the app to look?')", "toContain('Choose a look')"],
  ["[['calm', 'Calm (simple, large)', 'Three big buttons and large writing.'], ['standard', 'Standard', 'More on each screen, normal-size writing.']]", "[['calm', 'Calm', 'Large text, three big buttons'], ['standard', 'Standard', null]]"],
  ["      expect(text(card), m).toContain(hint);\n", "      if (hint) expect(text(card), m).toContain(hint); else expect(text(card), m).toBe(name);\n"],
  ['no "Selected", Continue disabled with "Choose one to continue"', 'no "Selected"; Continue can be pressed, and nothing is asked before that'],
  ["    expect(isDisabled(byId(html, 'look-submit'))).toBe(true);\n    expect(text(byId(html, 'look-reason'))).toBe('Choose one to continue');", "    expect(isDisabled(byId(html, 'look-submit'))).toBe(false);\n    expect(byId(html, 'look-reason')).toBeNull();"],
  ["toBe('You can change this later in Settings.')", "toBe('Change it any time in Settings.')"],
  ['a row labelled in words, "How the app looks", with', 'a row labelled in words, "Appearance", with'],
  ["toContain('How the app looks')", "toContain('Appearance')"]);
// T4
unit('mobile', 'STORY-084.source-deleted-trend.test.tsx', ["expect(text(byId(html, 'trend-detail-date-x-del'))).toBe('14 Jun 2026');", "expect(text(byId(html, 'trend-details-title'))).toBe('14 Jun 2026');"]);
// F37, F40
unit('mobile', 'STORY-088.delete-account-screen.test.tsx',
  ["['title', 'body', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7']", "['title', 'body', 'b4', 'b3', 'b1', 'b5', 'b6', 'b7']"],
  ["    expect(html).not.toMatch(/papers/i);\n", "    expect(html).not.toMatch(/papers/i); expect(html).not.toContain('Your own reports are removed.');\n    const places = ['b4', 'b3', 'b1', 'b5', 'b6', 'b7'].map((k) => html.indexOf(esc(cat(`del.${k}`)))); expect(places, 'the way back comes first').toEqual([...places].sort((a, b) => a - b));\n"]);
unit('mobile', 'STORY-091.consent-settings.test.tsx',
  ['shows the date the user agreed (19 Dec 2026) and the policy version', 'shows the date the user agreed (19 Dec 2026); the version is on the policy page'],
  ["expect(html).toContain('19 Dec 2026');\n    expect(html).toContain('privacy-v1');", "expect(html).toContain('You agreed to the privacy policy on 19 Dec 2026.');\n    expect(html).not.toContain('privacy-v1');"]);
// G5, G6
unit('mobile', 'STORY-100.about-you-screen.test.tsx',
  ['an empty date: disabled, "Add your date of birth"', 'an empty date: Continue can be pressed, and nothing is asked before that'],
  ["expect(isDisabled(byId(html, 'about-continue'))).toBe(true);\n    expect(text(byId(html, 'about-reason'))).toBe('Add your date of birth');", "expect(isDisabled(byId(html, 'about-continue'))).toBe(false);\n    expect(byId(html, 'about-reason')).toBeNull();"],
  ['a cleared name with a date: "Name is needed"', 'a cleared name with a date: the same'],
  ["expect(isDisabled(byId(html, 'about-continue'))).toBe(true);\n    expect(text(byId(html, 'about-reason'))).toBe('Name is needed');", "expect(isDisabled(byId(html, 'about-continue'))).toBe(false);\n    expect(byId(html, 'about-reason')).toBeNull();"],
  ["toBe('Date of birth cannot be in the future')", "toBe('Use a date in the past')"],
  ['reading order: title, name, date, reason, button', 'reading order: title, name, date, button'],
  ["'about-dob', 'about-reason', 'about-continue']", "'about-dob', 'about-continue']"]);
// P1
unit('mobile', 'STORY-101.withdraw-consent.test.tsx',
  ['the chip "No phone" or "Has a sign-in"', 'the chip "No phone", and none for a person with a sign-in'],
  ["expect(text(byId(person({ person: { ...NANI, hasLogin: true }, canWithdraw: false }), 'person-chip'))).toBe('Has a sign-in');", "expect(byId(person({ person: { ...NANI, hasLogin: true }, canWithdraw: false }), 'person-chip')).toBeNull();"]);
// G: the note is gone, and the Settings row says only the look
unit('mobile', 'STORY-102.appearance-screen.test.tsx',
  ['import { all, byId, pageText, text }', 'import { all, byId, text }'],
  ['the groups in order, then the note, then Save', 'the groups in order, then Save, with no note'],
  ["    expect(text(byId(html, 'appearance-note'))).toBe('Saved on this device only. Signing out keeps it.');\n    expect(html.indexOf('appearance-note')).toBeLessThan(html.indexOf('look-submit'));", "    expect(byId(html, 'appearance-note')).toBeNull();\n    expect(html.indexOf('appearance-mode-dark')).toBeLessThan(html.indexOf('look-submit'));"],
  ['the Settings row gains "Cool, same as device" and says nothing called Appearance', 'the Settings row is named "Appearance" and says Calm or Standard, nothing more'],
  ["    expect(text(byId(html, 'settings-look-appearance'))).toBe('Cool, same as device');\n    expect(byId(html, 'settings-look')!.attrs['aria-label']).toContain('Cool, same as device');\n    expect(pageText(html)).not.toMatch(/appearance/i);", "    expect(byId(html, 'settings-look-appearance')).toBeNull();\n    expect(byId(html, 'settings-look')!.attrs['aria-label']).toBe('Appearance: Standard');"]);

// ---------------------------------------------------------------------------------------------------------------------------- browser
// H7: the button shows the name; what it is spoken as has not changed, so the helpers read that
job('e2e/web/support/person.ts',
  ['/** Waits until the person button exists with text, i.e. the people and the stored choice have loaded (contract section 1), and returns its text. */', '/** Waits until the person button exists, i.e. the people and the stored choice have loaded (contract section 1), and returns what it is spoken as: "Showing: <name>". On the screen stands the name alone (STORY-122). */'],
  ["return (await b.innerText()).replace(/\\s+/g, ' ').trim();", "const spoken = (await b.getAttribute('aria-label')) ?? '';\n  await expect(page.getByTestId('whose-name')).toHaveText(spoken.replace(/^Showing: /, ''));\n  return spoken;"],
  ["await expect(page.getByTestId('whose-button')).toContainText(`Showing: ${name}`);", "await expect(page.getByTestId('whose-name')).toContainText(name);"],
  // what is SEEN is recorded, in the old form, so a wrong name that shows for a moment is still caught (qa-lead); buttonText above compares it with the spoken name
  ["const t = b ? (b.textContent ?? '').replace(/\\s+/g, ' ').trim() : '';", "const t = b ? `Showing: ${(b.querySelector('[data-testid=\"whose-name\"]')?.textContent ?? '').replace(/\\s+/g, ' ').trim()}` : '';"]);
job('e2e/web/STORY-073-calm-bar-settings.spec.ts',
  ['so "Showing: ... (you)" cannot sit beside Settings', 'so it cannot sit beside Settings'],
  ["await expect(page.getByTestId('whose-button')).toContainText(`Showing: ${name ?? WHO.member.name} (you)`);", "await expect(page.getByTestId('whose-name')).toHaveText(`${name ?? WHO.member.name} (you)`);"]);
// H8
job('e2e/web/STORY-001-upload-two-files.spec.ts',
  ['a viewer has no "Add a report" and no drop zone anywhere', 'a viewer has no "Add a report" and nothing that takes a dropped file'],
  // the same file is held over a member's page first, where it is taken: so "nothing" on the viewer's page means something (qa-lead)
  ["import { expect, test } from '@playwright/test';\n", "import { expect, test, type Page } from '@playwright/test';\n"],
  ["import { seedFamily, signInAs, type Family } from './support/family.ts';", "import { newSessionAs, seedFamily, signInAs, type Family } from './support/family.ts';"],
  ["let fam: Family;\n", "/** A file is held over the page. The list of types is given by hand: not every browser takes a DataTransfer that a script has made. */\nconst hold = (page: Page) => page.evaluate(() => { const e = new Event('dragover', { bubbles: true, cancelable: true }); Object.defineProperty(e, 'dataTransfer', { value: { types: ['Files'], items: [], files: [] } }); window.dispatchEvent(e); });\nlet fam: Family;\n"],
  ["they are not in the page, not greyed', async ({ page }) => {\n    await signInAs(page, 'viewer'); await expect(page.getByTestId('add-report')).toHaveCount(0); await expect(page.getByTestId('upload-dropzone')).toHaveCount(0);\n", "they are not in the page, not greyed', async ({ page, browser, baseURL }) => {\n    const member = await newSessionAs(browser, baseURL, 'member'); await expect(member.getByTestId('add-report')).toBeVisible();\n    await hold(member); await expect(member.getByTestId('upload-drop-over')).toBeVisible(); await member.context().close();\n    await signInAs(page, 'viewer'); await expect(page.locator('[data-loaded-people=\"true\"]')).toHaveCount(1); await expect(page.getByTestId('add-report')).toHaveCount(0);\n    await hold(page); await expect(page.getByTestId('upload-drop-over')).toHaveCount(0);\n"]);
// A16
job('e2e/web/STORY-006-optimise.spec.ts', ["toHaveText('2 pages removed (blank pages).')", "toHaveText('2 blank pages removed')"]);
// A11
job('e2e/web/STORY-011-metadata-confirm.spec.ts',
  ['opens a dialog titled "Date of report" with', 'opens a dialog titled "Report date" with'],
  ['Calm with no date found (fx21): "Date of report: not found" and', 'Calm with no date found (fx21): "No report date found" and']);
// V1, V10
job('e2e/web/STORY-013-routing.spec.ts',
  ["toHaveCount(0); // fewer than 5 wait", 'toHaveCount(0);'],
  ["toHaveText('Value 1 of 2.')", "toHaveText('1 of 2')"]);
job('e2e/web/STORY-014-signed-result-change.spec.ts', ["toHaveText('Enter only the number. Choose the sign below.')", "toHaveText('Only the number here. Choose the sign below.')"]);
// V1, V4, V10, V16, V17, V6
job('e2e/web/STORY-014-value-review.spec.ts',
  ["await expect(T(page, 'review-explain')).toBeVisible(); // 5 or more values wait", "await expect(T(page, 'review-explain')).toHaveCount(0);"],
  ["toContainText('1 row could not be read')", "toContainText('1 unreadable row')"],
  ["await expect(T(page, 'review-skipped')).toContainText('Still waiting');", "await expect(T(page, 'review-skipped')).not.toContainText('Still waiting');"],
  ['toHaveText(`Value ${a.checked + 1} of ${a.total}. ${pendingOf().length} left in all.`)', 'toHaveText(`${a.checked + 1} of ${a.total}`)'],
  ["await expect(T(page, 'review-change-hint')).toHaveText('Type what is printed on your paper.');", "await expect(T(page, 'review-change-hint')).toHaveCount(0); await expect(page.getByLabel('Value on the paper')).toBeFocused();"],
  ["toHaveText('We could not read this row. You can type it in.')", "toHaveText('Type it in from the paper.')"],
  ['the screen says the report is done, the count and the next report;', 'the screen says the report is done and names the next report, with no counts;'],
  ["  const checked = a.checked + a.waiting; const total = pendingOf().length + a.checked;\n  await expect(T(page, 'review-rest-count')).toHaveText(`${checked} of ${total} values checked.`);\n", "  await expect(T(page, 'review-rest-count')).toHaveCount(0);\n"],
  ["toContainText('Next:')", 'toHaveText(/^Next: [^.]+$/)'],
  ["toContainText(`Value ${report('B').checked + 1} of ${report('B').total}.`)", "toHaveText(`${report('B').checked + 1} of ${report('B').total}`)"]);
// R8, R10
job('e2e/web/STORY-015-report-values.spec.ts',
  ["toHaveText('Values in this report')", "toHaveText('Values')"],
  ["await expect(T(page, 'report-page-row')).toContainText('Row for');", "await expect(T(page, 'report-page-row')).not.toContainText('Row for'); await expect(T(page, 'report-page-row'), 'it names its test').toHaveText(/glucose/i);"]);
// T1: on the screen the date alone; spoken as before
job('e2e/web/STORY-026-signed-newest.spec.ts',
  ["await expect(T(page, 'trends-row-last-LDL_C')).toHaveText('Last: 14 Mar 2026');", "await expect(T(page, 'trends-row-last-LDL_C').locator('[aria-hidden=\"true\"]')).toHaveText('14 Mar 2026'); await expect(T(page, 'trends-row-last-LDL_C').locator('.visually-hidden')).toHaveText('Last: 14 Mar 2026');"],
  ["await expect(T(page, 'trends-row-count-LDL_C')).toHaveText('2 results');", "await expect(T(page, 'trends-row-count-LDL_C')).toHaveText('2 results'); await expect(T(page, 'trends-row-count-LDL_C'), 'only for a screen reader').toHaveClass(/visually-hidden/);"]);
// T4, H7, H11, H14, G1
job('e2e/web/STORY-026-trend-chart.spec.ts',
  ["    await expect(T(page, `trend-detail-date-${p.id}`)).toContainText('14 Mar 2026');\n  }\n", "  }\n  await expect(T(page, 'trend-details-title'), 'the day is said once, as the title').toHaveText('14 Mar 2026');\n"],
  ["await expect(T(page, 'whose-button')).toContainText(`Showing: ${NAMES.other}`);", "await expect(T(page, 'whose-name')).toContainText(NAMES.other);"],
  ["toHaveText('Your reports are saved. There are no results to show here.')", "toHaveText('No results to show')"],
  ['toContainText(/^3 values from your reports are waiting to be checked\\./)', 'toContainText(/^3 values to check/)'],
  ["toContainText('We could not load this. Try again.')", "toContainText('This did not load.')"]);
// T6: the button under it says "Open its chart"
job('e2e/web/STORY-027-multi-marker.spec.ts', ["toMatch(/uses a different unit and cannot be drawn on this chart\\. Open it on its own\\.$/)", "toMatch(/ has a different unit\\.$/)"]);
// H5, H7, H11, H14, H15, G1
job('e2e/web/STORY-028-health-summary.spec.ts',
  ['a reload shows its card and "2 values are still waiting"', 'a reload shows its card and "2 more to check"'],
  ["toContainText('3 values from your reports are waiting to be checked.')", "toContainText('3 values to check')"],
  ["toHaveText('2 values are still waiting to be checked.')", "toHaveText('2 more to check')"],
  ["toHaveText('Your reports are saved. There are no results to show here.')", "toHaveText('No results to show')"],
  ["toContainText('We could not load this. Try again.')", "toContainText('This did not load.')"],
  ["await expect(T(page, 'whose-button')).toContainText(`Showing: ${NAMES.other}`);", "await expect(T(page, 'whose-name')).toContainText(NAMES.other);"],
  ["toHaveText('1 value is still waiting to be checked.')", "toHaveText('1 more to check')", 2],
  ["await expect(T(page, 'summary-out-more')).toHaveText('Show all 7 out of range');", "await expect(T(page, 'summary-out-more')).toHaveText('Show all 7'); await expect(T(page, 'summary-out-more')).toHaveAccessibleName('Show all 7 out of range');"]);
// A11, R3, R4, R5, R8, F27
job('e2e/web/STORY-057-report-screen.spec.ts',
  ['the values line, "Download file" (web only', 'the values line, "Download" (web only'],
  ["await expect(page.getByTestId('report-lab')).toHaveText('Lab or hospital: Example Diagnostics Lab');\n    await expect(page.getByTestId('report-doctor')).toHaveText('Doctor: Dr. Example Referrer');", "for (const [id, seen, spoken] of [['report-lab', 'Example Diagnostics Lab', 'Lab or hospital: Example Diagnostics Lab'], ['report-doctor', 'Dr. Example Referrer', 'Doctor: Dr. Example Referrer']] as const) {\n      await expect(page.getByTestId(id).locator('[aria-hidden=\"true\"]')).toHaveText(seen); await expect(page.getByTestId(id).locator('.visually-hidden')).toHaveText(spoken);\n    }"],
  ["['report-title', 'report-person', 'report-type', 'report-date', 'report-lab', 'report-doctor', 'report-added-by', 'report-pages']", "['report-title', 'report-lab', 'report-doctor', 'report-person', 'report-type', 'report-date', 'report-added-by', 'report-pages']"],
  ["(o) => o !== 'report-type' && o !== 'report-date')", "(o) => o !== 'report-type' && o !== 'report-date' && o !== 'report-pages')"],
  ['STORY-057 AC-6 labels, pages and removed pages: only when they exist', 'STORY-057 AC-6 labels and removed pages: only when they exist; the pages are listed, not counted'],
  ["await expect(page.getByTestId('report-pages')).toHaveText('3 pages');", "await expect(page.getByTestId('report-pages')).toHaveCount(0); await expect(page.getByTestId('report-page-link-3')).toHaveText('Page 3 of 3');"],
  ["toContainText('2 pages were removed')", "toHaveText('2 blank pages removed')"],
  ["toHaveText('Values in this report')", "toHaveText('Values')"],
  ['the loaded report stays and Download file says it needs a connection', 'the loaded report stays and Download says it needs a connection'],
  ['STORY-057 AC-6 Download file on the web:', 'STORY-057 AC-6 Download on the web:'],
  ["await expect(open).toHaveText('Download file');", "await expect(open).toHaveText('Download');"],
  ["toHaveText('This saves a copy on this device. If other people use it, delete the copy when you are done.')", "toHaveText('This saves a copy on this device. If others use it, delete the copy afterwards.')"],
  ["toHaveText('Activity will show that you opened this report.')", "toHaveText('Your family sees in Activity that you opened it.')"],
  ['STORY-057 AC-6 Download file failure and limit:', 'STORY-057 AC-6 Download failure and limit:'],
  ['with the days left, no Download file', 'with the days left, no Download'],
  ['no sideways scroll, Download file 56 (Calm 64)', 'no sideways scroll, Download 56 (Calm 64)']);
// P1; G2: "Leave requests" is there only from 1 request on, and nobody asked in this family (STORY-068 opens it with one)
job('e2e/web/STORY-058-family-list.spec.ts',
  ["owner: { present: ['family-invite', 'family-roles', 'family-requests', 'family-add'], absent: ['family-leave'] }", "owner: { present: ['family-invite', 'family-roles', 'family-add'], absent: ['family-leave', 'family-requests'] }"],
  ["      if (role === 'owner') await expect(page.getByTestId('family-requests')).toHaveText(/^Leave requests\\s*\\d*\\s*$/);\n", ''],
  ['the chip "Has a sign-in" or "No phone"', 'the chip "No phone", and none for someone with a sign-in'],
  ["await expect(rows.first()).toContainText('Has a sign-in');", "await expect(rows.first()).not.toContainText(/sign-in|No phone/);"],
  ["`${role} sees ${other}`).toContainText('Has a sign-in');", "`${role} sees ${other}`).not.toContainText(/sign-in|No phone/);"]);
// G1
job('e2e/web/STORY-058-whose-reports.spec.ts',
  ['no button, "We could not load this. Try again." and one Try again', 'no button, "This did not load." and one Try again'],
  ["page.getByText('We could not load this. Try again.')", "page.getByText('This did not load.')"]);
// The missing-field rule: pressed, the page moves to the field and says the words there. G2, as above: the new owner has the owner rows, and no "Leave requests" while nobody asks
job('e2e/web/STORY-062-transfer-ownership.spec.ts',
  ["for (const id of ['family-invite', 'family-roles', 'family-requests', 'family-add']) await expect(newOwner.getByTestId(id), `new owner: ${id}`).toBeVisible();", "for (const id of ['family-invite', 'family-roles', 'family-add']) await expect(newOwner.getByTestId(id), `new owner: ${id}`).toBeVisible();\n    await expect(newOwner.getByTestId('family-requests')).toHaveCount(0);"],
  ["    await expect(page.getByTestId('transfer-cta')).toHaveAttribute('aria-disabled', 'true');\n    await expect(page.getByTestId('transfer-reason')).toHaveText('Choose a person first');\n    await options", "    await expect(page.getByTestId('transfer-reason')).toHaveCount(0);\n    await page.getByTestId('transfer-cta').click();\n    await expect(page.getByTestId('transfer-reason')).toHaveText('Choose a person first');\n    await expect(options.first(), 'the focus is on the first person').toBeFocused();\n    await expect(page.getByTestId('transfer-body')).toHaveCount(0);\n    await options"]);
job('e2e/web/STORY-064-add-managed-profile.spec.ts',
  ["    await expect(page.getByTestId('add-continue')).toHaveAttribute('aria-disabled', 'true');\n    await expect(page.getByTestId('add-reason')).toHaveText('Add a name first');\n    await page.getByTestId('add-name').fill(NEW);\n    await expect(page.getByTestId('add-reason')).toHaveText('Add a date of birth');\n",
    "    await expect(page.getByTestId('add-reason')).toHaveCount(0);\n    await page.getByTestId('add-continue').click();\n    await expect(page.getByTestId('add-reason')).toHaveText('Add a name first'); await expect(page.getByTestId('add-name')).toBeFocused();\n    await page.getByTestId('add-name').fill(NEW);\n    await expect(page.getByTestId('add-reason'), 'the next one is asked for by the next press').toHaveCount(0);\n    await page.getByTestId('add-continue').click();\n    await expect(page.getByTestId('add-reason')).toHaveText('Add a date of birth'); await expect(page.getByTestId('add-day')).toBeFocused();\n"],
  ["toHaveText('This person does not need a phone. You can hand their reports over later.')", "toHaveText('No phone needed')"],
  ["await expect(row).not.toContainText('Has a sign-in');", "await expect(row).not.toContainText('sign-in');"],
  ['clearing the name shows "Name is needed" and the reason "Add a name first"', 'pressing Continue with the name cleared says "Add a name first" at the name, once'],
  ["    await page.getByTestId('add-continue').click({ force: true }); // aria-disabled: Playwright would wait for it to be enabled\n    await expect(page.getByTestId('add-error')).toHaveText('Name is needed');\n    await expect(page.getByTestId('add-reason')).toHaveText('Add a name first');\n", "    await page.getByTestId('add-continue').click();\n    await expect(page.getByTestId('add-reason')).toHaveText('Add a name first'); await expect(page.getByTestId('add-name')).toBeFocused();\n    await expect(page.getByTestId('add-error')).toHaveCount(0);\n"],
  ["await expect(personRow(page, WHO.owner.name)).toContainText('Has a sign-in');", "await expect(personRow(page, WHO.owner.name)).not.toContainText(/sign-in|No phone/);"]);
job('e2e/web/STORY-092-parental-consent.spec.ts',
  ['without it Continue stays disabled and no child step is reached', 'without it Continue asks for it and no child step is reached'],
  ["    await expect(page.getByTestId('add-continue')).toHaveAttribute('aria-disabled', 'true');\n    await expect(page.getByTestId('add-reason')).toHaveText('Add a date of birth');\n    await page.getByTestId('add-continue').click({ force: true }); // aria-disabled: Playwright would wait for it to be enabled\n", "    await page.getByTestId('add-continue').click();\n    await expect(page.getByTestId('add-reason')).toHaveText('Add a date of birth'); await expect(page.getByTestId('add-day')).toBeFocused();\n"]);
job('e2e/web/STORY-100-about-you.spec.ts',
  ['STORY-100 AC2 Continue is disabled with the reason "Add your date of birth", or "Name is needed" when the name is cleared; pressing it saves nothing', 'STORY-100 AC2 Continue pressed with something missing moves to the field and says "Add your date of birth", or "Name is needed" when the name is cleared; nothing is saved'],
  ["    await expect(go).toHaveAttribute('aria-disabled', 'true');\n    await expect(page.getByTestId('about-reason')).toHaveText('Add your date of birth');\n    const reasonId = await page.getByTestId('about-reason').getAttribute('id');\n    expect(reasonId, 'the reason line has an id').toBeTruthy();\n    await expect(go).toHaveAttribute('aria-describedby', new RegExp(reasonId!));\n    await go.click({ force: true }); // Playwright waits for an aria-disabled control to be enabled; the point is that pressing it does nothing\n    expect(await gate()).toBe('f');\n    await page.getByTestId('about-name').fill('');\n    await expect(page.getByTestId('about-reason')).toHaveText('Name is needed');\n",
    "    await expect(page.getByTestId('about-reason'), 'nothing is asked before the press').toHaveCount(0);\n    await go.click();\n    await expect(page.getByTestId('about-reason')).toHaveText('Add your date of birth');\n    await expect(page.getByTestId('about-day')).toBeFocused();\n    const reasonId = await page.getByTestId('about-reason').getAttribute('id');\n    expect(reasonId, 'the reason line has an id').toBeTruthy();\n    await expect(page.getByTestId('about-day')).toHaveAttribute('aria-describedby', new RegExp(reasonId!));\n    expect(await gate()).toBe('f');\n    await page.getByTestId('about-name').fill('');\n    await go.click();\n    await expect(page.getByTestId('about-reason')).toHaveText('Name is needed');\n    await expect(page.getByTestId('about-name')).toBeFocused();\n    expect(await gate()).toBe('f');\n"],
  ["'Date of birth cannot be in the future'", "'Use a date in the past'"],
  ['an empty year is not an error: it is the disabled reason "Add your date of birth" (AC2)', 'an empty year is not an error: it is asked for with "Add your date of birth" (AC2)'],
  ['Enter on a disabled Continue does nothing and the reason line stays reachable', 'Enter on Continue with no date saves nothing, moves to the date and says what is missing'],
  ["await expect(page.getByTestId('about-continue'), 'a disabled Continue stays focusable so its reason is read').toBeFocused();", "await expect(page.getByTestId('about-continue')).toBeFocused();"],
  ["    expect(await gate()).toBe('f');\n    await expect(page.getByTestId('about-reason')).toHaveText('Add your date of birth');\n  });\n});", "    expect(await gate()).toBe('f');\n    await expect(page.getByTestId('about-reason')).toHaveText('Add your date of birth');\n    await expect(page.getByTestId('about-day')).toBeFocused();\n  });\n});"]);
// N6, N9, N10
job('e2e/web/STORY-066-create-invite.spec.ts',
  ['"Expires on", "Works once" and "Copy link"; only the hash', '"Works once, until <date>" and "Copy link"; only the hash'],
  ["await expect(page.getByTestId('invite-once')).toHaveText('Works once');", "await expect(page.getByTestId('invite-once')).toHaveCount(0);"],
  ['[`Expires on ${when[0]}`, `Expires on ${when[1]}`]', '[`Works once, until ${when[0]}`, `Works once, until ${when[1]}`]'],
  ["page.getByText('Your browser would not copy it. Select the link and copy it.')", "page.getByText('Could not copy. Select the link instead.')"],
  ["toHaveText('This is for someone already in the app without a phone')", "toHaveText('Someone already in the app')"]);
// S6
job('e2e/web/STORY-067-lost-join-answer.spec.ts', ["page.getByText('Sign-in did not work. Try again.')", "page.getByText('Could not sign you in. Try again.')"]);
// F22: the heading "What stays" stands over it
job('e2e/web/STORY-068-leave-group.spec.ts',
  ["    await page.getByTestId('family-requests').click();\n    const [[id]] = (await db().rows(`select id from public.leave_requests`)) as [[string]];\n    const row = ", "    await expect(page.getByTestId('family-requests')).toHaveText(/^Leave requests\\s*1\\s*$/);\n    await page.getByTestId('family-requests').click();\n    const [[id]] = (await db().rows(`select id from public.leave_requests`)) as [[string]];\n    const row = "],
  ["    await expect(page.getByTestId('leave-stays')).toContainText('Reports you added for other people stay with them.');\n    await expect(page.getByTestId('leave-stays')).toContainText('1 report');\n", "    await expect(page.getByRole('heading', { name: 'What stays', exact: true })).toBeVisible();\n    await expect(page.getByTestId('leave-stays')).toContainText('1 report you added for someone else.');\n"]);
job('e2e/web/STORY-072-calm-mode-setup.spec.ts',
  ['nothing chosen, Continue waits, no way to skip, Standard scale', 'nothing chosen, Continue asks for a choice, no way to skip, Standard scale'],
  ["toHaveText('How would you like the app to look?')", "toHaveText('Choose a look')"],
  ["    await expect(go).toHaveAttribute('aria-disabled', 'true');\n    await expect(page.getByTestId('look-reason')).toHaveText('Choose one to continue');\n    await go.click({ force: true });\n    await expect(page.getByTestId('look-screen'), 'pressing the waiting Continue does nothing').toBeVisible();\n", "    await expect(page.getByTestId('look-reason')).toHaveCount(0);\n    await go.click();\n    await expect(page.getByTestId('look-reason')).toHaveText('Choose one to continue');\n    await expect(page.getByRole('radio', { checked: true }), 'the press chooses nothing').toHaveCount(0);\n    await expect(page.getByTestId('look-screen'), 'and does not go on').toBeVisible();\n"],
  ["toContainText('How the app looks')", "toContainText('Appearance')"]);
job('e2e/web/STORY-073-calm-shell.spec.ts', ['opens Settings, where "How the app looks" is the way back', 'opens Settings, where "Appearance" is the way back']);
// F40: "Your privacy" gives the date; the version stands in the policy, where its wrapping is still measured
job('e2e/web/STORY-073-version-wrap.spec.ts',
  ['the policy version is not split inside its hex, in "Your privacy" and in the policy (web)', 'the policy version is not split inside its hex in the policy, and "Your privacy" gives only the date (web)'],
  ["    await expect(agreed).toContainText(CONSENT_VERSIONS.privacy_notice);\n    await expect.poll(() => linesOfHex(agreed), { message: 'Your privacy' }).toBe(1);\n", "    await expect(agreed).toHaveText(/^You agreed to the privacy policy on \\d{1,2} \\w{3} \\d{4}\\.$/);\n"]);
// F37, F40
job('e2e/web/STORY-088-delete-account.spec.ts',
  ["'Reports you added for other people stay with them.', 'Your own reports are removed.', 'within 23 days'", "'Reports you added for other people stay with them.', 'within 23 days'"],
  ["expect(text).not.toMatch(/papers/i);", "expect(text).not.toMatch(/papers/i); expect(text).not.toContain('Your own reports are removed.');"]);
job('e2e/web/STORY-101-withdraw-consent.spec.ts', ["await expect(o.getByTestId('person-chip')).toHaveText('Has a sign-in');", "await expect(o.getByTestId('person-chip')).toHaveCount(0);"]);
// F40, as in the STORY-073 version test: the new date stands there; that the new version is recorded is checked in the database by the tests beside this one
job('e2e/web/STORY-110-acceptance.spec.ts',
  ['after agreeing again, "Your privacy" shows the new version and not the first date (web)', 'after agreeing again, "Your privacy" shows the new date and not the first one (web)'],
  ["  await expect(line).toContainText(TEXT_VERSIONS.privacy_notice);\n", "  await expect(line).toHaveText(/^You agreed to the privacy policy on \\d{1,2} \\w{3} \\d{4}\\.$/);\n"]);
// A14
job('e2e/web/STORY-108-save-values.spec.ts',
  ["toContainText('We could not save this. Nothing was added. Try again.')", "toContainText('Not saved. Try again.')"],
  ["toContainText('This report may not be saved yet. Stay on this screen, check your internet, then press Save report again.')", "toContainText('This may not be saved. Check your internet, then press Save report again.')"]);
job('e2e/web/STORY-114-correct-value.spec.ts', ["toHaveText('Nothing was changed. Change something, or press Cancel.')", "toHaveText('Change something, or press Cancel.')"]);

// ---------------------------------------------------------------------------------------------------------------------------- Android flows
const gone = (id) => `- assertNotVisible:\n    id: ${id}\n`;
job('e2e/mobile/STORY-011-calm-empty.yaml', ['Calm shows "Date of report: not found" with', 'Calm shows "No report date found" with']);
// V6
job('e2e/mobile/STORY-014-ai-and-rest.yaml',
  ['- assertVisible:\n    id: review-rest-count\n    text: "1 of 2 values checked."\n', gone('review-rest-count')],
  ['text: "Next: .*1 values?\\\\."', 'text: "Next: [^.]*"']);
// V16, V17
job('e2e/mobile/STORY-014-value-review.yaml',
  ['- runFlow:\n    file: subflows/find-above-keyboard.yaml\n    env:\n      ID: review-change-hint\n- assertVisible:\n    id: review-change-hint\n    text: "Type what is printed on your paper."\n', gone('review-change-hint')],
  ['text: "We could not read this row. You can type it in."', 'text: "Type it in from the paper."']);
// R10
for (const [f, times] of [['link', 2], ['link-calm', 1], ['link-report', 1], ['link-viewer', 1]]) job(`e2e/mobile/STORY-015-source-${f}.yaml`, ['text: ".*Row for HDL cholesterol.*"', 'text: "HDL cholesterol"', times]);
// R5
job('e2e/mobile/STORY-025-timeline.yaml', ['- scrollUntilVisible:\n    element:\n      id: report-pages\n    direction: DOWN\n    timeout: 20000\n- assertVisible:\n    id: report-pages\n', gone('report-pages')]);
// T4
job('e2e/mobile/STORY-026-trend-chart.yaml', ['text: "Point details"', 'text: "14 Mar 2026"']);
job('e2e/mobile/STORY-051-emergency-card-offline.yaml', ['# "Last updated <date>"; the cards', '# "Updated <date>"; the cards']);
// R8: the web's word is "Download" now, and Android still has no such button
job('e2e/mobile/STORY-057-report-screen.yaml', ['- assertNotVisible: ".*Download file.*"', '- assertNotVisible: ".*Download.*"']);
// The missing-field rule on Android; G2 for the first owner and for the new one: nobody asks to leave in this flow, so the row is not there
job('e2e/mobile/STORY-062-transfer-ownership.yaml',
  ["# the owner's rows (FS-2): Invite someone, People and roles, Leave requests, Add a person; no Leave", "# the owner's rows (FS-2): Invite someone, People and roles, Add a person; no Leave, and no Leave requests while nobody asks"],
  ['- scrollUntilVisible:\n    element:\n      id: family-requests\n    direction: DOWN\n    timeout: 20000\n- assertVisible:\n    id: family-requests\n', gone('family-requests'), 2],
  // and again at the end of the list, where the row can't be below the edge (qa-lead)
  ['- scroll\n- assertNotVisible:\n    id: family-leave\n', `- scroll\n${gone('family-leave')}${gone('family-requests')}`, 2],
  ['# FS-10: nothing chosen yet, so the button is disabled and says why', '# FS-10: nothing chosen yet, so a press asks for a person and opens no dialog'],
  ['- assertVisible:\n    id: transfer-cta\n    enabled: false\n- assertVisible:\n    id: transfer-reason\n', '- assertNotVisible:\n    id: transfer-reason\n- tapOn:\n    id: transfer-cta\n- assertVisible:\n    id: transfer-reason\n']);
job('e2e/mobile/STORY-064-add-managed-profile.yaml',
  ['# AC9: Continue says "Continue" (never "Save"), is disabled, and the reason names the first thing missing', '# AC9: Continue says "Continue" (never "Save"); pressed with something missing it names the first thing missing'],
  ['    text: "Continue"\n    enabled: false\n', '    text: "Continue"\n- assertNotVisible:\n    id: add-reason\n- tapOn:\n    id: add-continue\n'],
  ['- hideKeyboard\n- scrollUntilVisible:\n    element:\n      id: add-reason\n    direction: DOWN\n    timeout: 20000\n- assertVisible:\n    id: add-reason\n    text: "Add a date of birth"\n', '- hideKeyboard\n- assertNotVisible:\n    id: add-reason\n- tapOn:\n    id: add-continue\n- assertVisible:\n    id: add-reason\n    text: "Add a date of birth"\n'],
  ['text: "This person does not need a phone. You can hand their reports over later."', 'text: "No phone needed"']);
job('e2e/mobile/STORY-072-calm-mode-setup.yaml',
  ['nothing is chosen, Continue waits and says why', 'nothing is chosen, and Continue asks for a choice'],
  ['- assertVisible: "How would you like the app to look?"', '- assertVisible: "Choose a look"'],
  ['"Calm (simple, large)"', '"Calm"', 2],
  ['- assertVisible:\n    id: look-reason\n    text: "Choose one to continue"\n', '- assertNotVisible:\n    id: look-reason\n- tapOn:\n    id: look-submit\n- assertVisible:\n    id: look-reason\n    text: "Choose one to continue"\n'],
  ['Home, Settings, How the app looks (two taps)', 'Home, Settings, Appearance (two taps)']);
job('e2e/mobile/STORY-100-about-you.yaml',
  ['# AC2: Continue is disabled and the reason line says why (the form may be longer than the 320x640 screen: scroll to each id first)\n- scrollUntilVisible:\n    element:\n      id: about-reason\n    direction: DOWN\n    timeout: 20000\n- assertVisible:\n    id: about-reason\n    text: "Add your date of birth"\n- assertVisible:\n    id: about-continue\n    enabled: false\n',
    '# AC2: nothing is asked before the press; then the line above the button says what is missing, and the person stays here\n- assertNotVisible:\n    id: about-reason\n- tapOn:\n    id: about-continue\n- assertVisible:\n    id: about-reason\n    text: "Add your date of birth"\n- assertNotVisible:\n    id: home-title\n'],
  ['- hideKeyboard\n- scrollUntilVisible:\n    element:\n      id: about-reason\n    direction: DOWN\n    timeout: 20000\n- assertVisible:\n    id: about-reason\n    text: "Name is needed"\n', '- hideKeyboard\n- tapOn:\n    id: about-continue\n- assertVisible:\n    id: about-reason\n    text: "Name is needed"\n'],
  ['text: "Date of birth cannot be in the future"', 'text: "Use a date in the past"']);
// F22
job('e2e/mobile/STORY-068-leave-group.yaml', ['text: ".*Reports you added for other people stay with them.*"', 'text: ".*[0-9]+ reports? you added for (someone else|other people).*"\n- assertVisible: "What stays"']);
// S6: the words of a failed sign-in changed, so the check that there is none follows
job('e2e/mobile/STORY-085-google-signin.yaml', ['".*([Ee]rror|did not work).*"', '".*([Ee]rror|did not work|[Cc]ould not).*"', 2]);
// F37: one sentence less, and a new order; the flow scrolls down, so it reads them in that order
const row = (words) => `- scrollUntilVisible:\n    element:\n      text: "${words}"\n    direction: DOWN\n    timeout: 20000\n`;
const [b1, b2, b3, b4] = ['Reports you added for other people stay with them.', 'Your own reports are removed.', 'Your data is removed within 23 days.*', 'You can change your mind for 7 days.'];
job('e2e/mobile/STORY-088-delete-account.yaml', [row(b1) + row(b2) + row(b3) + row(b4), row(b4) + row(b3) + row(b1) + `- assertNotVisible: "${b2}"\n`]);
job('e2e/mobile/STORY-102-live-look.yaml', ['open "How the app looks", choose MODE', 'open "Appearance", choose MODE']);
job('e2e/mobile/STORY-114-correct-value.yaml', ['text: "Nothing was changed.*"', 'text: "Change something, or press Cancel."']);
job('e2e/mobile/STORY-114-save-fails.yaml', ['text: "We could not save. Nothing was changed. Try again."', 'text: "Not saved. Try again."']);

const problems = [];
const texts = jobs.map((j) => {
  const text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old, , times = 1] of j.edits) { const n = text.split(old).length - 1; if (n !== times) problems.push(`${j.file}: expected the old text ${times === 1 ? 'once' : `${times} times`}, found ${n}: ${old.slice(0, 90)}`); }
  return text;
});
if (new Set(jobs.map((j) => j.file)).size !== jobs.length) problems.push('a file is listed twice: its edits must stand in one job');
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed. This script comes after amend-s122-simpler-words.mjs: has that one been applied?\n`); process.exit(1); }
if (check) { process.stdout.write(`ok: ${jobs.length} files, ${jobs.reduce((n, j) => n + j.edits.length, 0)} edits, every old text is found as often as expected\n`); process.exit(0); }
jobs.forEach((j, i) => {
  let text = texts[i];
  for (const [old, neu] of j.edits) text = text.split(old).join(neu);
  writeFileSync(resolve(root, j.file), text);
  process.stdout.write(`amended ${j.file}\n`);
});
