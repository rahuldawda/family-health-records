// STORY-112 AC7: the removal page has the parts the story names. The page is docs/ops/REMOVAL.md (one page, not two).
// The commands themselves are run by STORY-112.remove-on-request.int.test.ts.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const docs = resolve(import.meta.dirname, '../../docs/ops');
const page = readFileSync(resolve(docs, 'REMOVAL.md'), 'utf8').replaceAll('\r\n', '\n');
const section = (heading: string): string => {
  const from = page.indexOf(`\n## ${heading}`);
  expect(from, `section "${heading}"`).toBeGreaterThan(-1);
  const to = page.indexOf('\n## ', from + 1);
  return page.slice(from, to < 0 ? undefined : to).replace(/\s+/g, ' ');
};

describe('STORY-112 AC7 the removal page', () => {
  it('STORY-112 AC7 is the only removal page', () => {
    expect(readdirSync(docs).filter((f) => /remov/i.test(f))).toEqual(['REMOVAL.md']);
    expect(existsSync(resolve(docs, 'REMOVE_ON_REQUEST.md'))).toBe(false);
  });

  it('STORY-112 AC7 says who may ask, who decides and how to check it is them', () => {
    const take = section('1. Take the request');
    expect(take).toMatch(/take the request from anyone/);
    expect(take).toMatch(/Only the person the records are about decides/);
    expect(take).toMatch(/outside the app/);
    expect(take).toMatch(/No confirmation, no removal/);
  });

  it('STORY-112 AC7 finds the report or result without reading or copying it', () => {
    expect(section('Rules')).toMatch(/Ids only/);
    expect(section('Rules')).toMatch(/never copy/i);
    expect(section('2. Find the ids without reading health data')).toMatch(/Don't ask for a screenshot or the value/);
  });

  it('STORY-112 AC7 has a report with and without its results, one result, the history, and a check', () => {
    const remove = section('3. Remove');
    for (const part of ['### A. Remove a report, keep its confirmed values', '### B. Remove a report and erase its values', '### C. Erase one value']) expect(remove).toContain(part);
    expect(remove).toMatch(/change history/i);
    expect(section('5. Check')).toMatch(/public\.change_history/);
  });

  it('STORY-112 AC7 says to do it within 7 days, day 22 at the latest, so that the backups are clear by day 30', () => {
    const take = section('1. Take the request').replaceAll('**', '');
    expect(take).toMatch(/do the removal within those 7 days/);
    expect(take).toMatch(/Day 22 is the last day/);
    expect(take).toMatch(/gone by day 30 after the request/);
    expect(take).toMatch(/backups keep a copy for 7 more days/i);
    expect(section('3. Remove')).toMatch(/already in the Trash/);
  });

  it('STORY-112 AC7 says that after day 22 day 30 is missed and the person is told, with no invented step for the backups', () => {
    const take = section('1. Take the request').replaceAll('**', '');
    expect(take).toMatch(/Later than day 22/);
    expect(take).toMatch(/no safe step/);
    expect(take).toMatch(/day 30 is missed\. Tell the person/);
  });

  it('STORY-112 AC7 says what the private note holds: dates and record ids, no health data, never in the repository', () => {
    const note = section('6. Tell the person, and write the note');
    expect(note).toMatch(/never in the repository/i);
    expect(note.replaceAll('**', '')).toMatch(/No names, no values, no file names, no screenshots/);
    for (const field of ['Received:', 'Profile id:', 'Report id:', 'Value ids:']) expect(note).toContain(field);
  });

  it('STORY-112 AC7 repeats the steps after restoring a backup from before the removal', () => {
    expect(section('After a database restore')).toMatch(/do steps 3 to 5 again/);
  });
});
