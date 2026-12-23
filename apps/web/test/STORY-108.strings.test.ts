// STORY-108 (qa-lead): the sentences a person reads after adding a report are the design contract's (docs/design/contracts/S5-A12.md section 3), word for word. Both apps read this one catalogue.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const catalogue = JSON.parse(readFileSync(join(import.meta.dirname, '../../../packages/i18n/locales/en/upload.json'), 'utf8')) as Record<string, unknown>;
const flat = (o: Record<string, unknown>, at: string): [string, unknown][] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && v !== null ? flat(v as Record<string, unknown>, `${at}${k}.`) : [[`${at}${k}`, v] as [string, unknown]]));
const have = new Map(flat(catalogue, 'upload.').map(([k, v]) => [k.replace(/^upload\.upload\./, 'upload.'), v]));

const WANT: Record<string, string> = {
  'upload.values.read_one': 'The app read {{count}} value from this report.',
  'upload.values.read_other': 'The app read {{count}} values from this report.',
  'upload.values.allInTrends_one': 'It is in Trends, marked "Unverified". Compare it with your own copy.',
  'upload.values.allInTrends_other': 'They are in Trends, marked "Unverified". Compare them with your own copy.',
  'upload.values.someInTrends_one': '{{count}} of them is in Trends, marked "Unverified". Compare it with your own copy.',
  'upload.values.someInTrends_other': '{{count}} of them are in Trends, marked "Unverified". Compare them with your own copy.',
  'upload.values.waiting_one': '{{count}} value is waiting to be checked.',
  'upload.values.waiting_other': '{{count}} values are waiting to be checked.',
  'upload.values.waitingTrends_one': 'It shows in Trends only after it is checked.',
  'upload.values.waitingTrends_other': 'They show in Trends only after they are checked.',
  'upload.values.waitingTrendsMaybe_one': 'After it is checked, it shows in Trends if the app can put it on a chart.',
  'upload.values.waitingTrendsMaybe_other': 'After they are checked, they show in Trends if the app can put them on a chart.',
  'upload.values.noDate': 'This report has no date, so its values cannot show in Trends.',
  'upload.values.none': 'The app found no test values in this report. If it has test results, check them on your own copy.',
  'upload.values.unreadable': 'The report is saved, but the app could not read its values. Check them on your own copy.',
  'upload.values.notSaved': 'The report is saved, but its values are not. They will not show in Trends. Check them on your own copy.',
  'upload.savedNotRead': 'The app did not read values from this file. If it has test results, check them on your own copy.',
  'upload.values.pagesUnread_one': '{{count}} page could not be read.',
  'upload.values.pagesUnread_other': '{{count}} pages could not be read.',
  'upload.values.rowsUnread': 'Some rows could not be read.',
  'upload.values.ownCopy': 'Look at your own copy for the rest.',
  'upload.values.dateHelp': 'Without a date, the values cannot show in Trends.',
  'upload.saveLimit': 'You have made many changes in the last hour. Nothing was added. Try again later.',
  'upload.saveUnsure': 'This report may not be saved yet. Stay on this screen, check your internet, then press Save report again.',
};

describe('STORY-108 AC-14 the saved-values sentences', () => {
  it.each(Object.entries(WANT))('STORY-108 AC-14 %s', (key, english) => { expect(have.get(key)).toBe(english); });
});
