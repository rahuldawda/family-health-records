// STORY-120 AC6 to AC8: when the results of Home are drawn, and what may stay drawn while a press lasts.
import { describe, expect, it } from 'vitest';
import { countCardMayWait, homeResultsReady, summaryMayWait, type HomeResultsInput } from '../src/insights/home-results.ts';

const all: HomeResultsInput = { people: 'ready', personId: 'A', summary: { personId: 'A', view: { kind: 'empty' } }, hasCard: true, countsFor: 'A', addAnswered: true };

describe('STORY-120 AC6 the results are drawn together', () => {
  it('STORY-120 AC6 when everything has answered', () => expect(homeResultsReady(all)).toBe(true));
  it.each<[string, Partial<HomeResultsInput>]>([
    ['people', { people: 'loading', personId: null }],
    ['the summary', { summary: { personId: 'A', view: { kind: 'loading' } } }],
    ['the summary of a person', { summary: { personId: null, view: { kind: 'empty' } } }],
    ['the count', { countsFor: null }],
    ['the count of this person', { countsFor: 'B' }],
    ['who may add', { addAnswered: false }],
    ['the role', { otherAnswered: false }],
  ])('STORY-120 AC6 not while %s has not answered', (_, held) => expect(homeResultsReady({ ...all, ...held })).toBe(false));
  it('STORY-120 AC7 a failed summary, or people that could not be loaded, leave nothing to wait for', () => {
    expect(homeResultsReady({ ...all, summary: { personId: 'A', view: { kind: 'error' } } })).toBe(true);
    expect(homeResultsReady({ ...all, people: 'error', personId: null, summary: null, countsFor: null })).toBe(true);
  });
});

describe('STORY-120 AC8 what may wait for the press to end', () => {
  it('STORY-120 AC8 the same person’s new results and count, never another person’s', () => {
    const of = (personId: string | null) => ({ personId, view: { kind: 'not_shown' as const } });
    expect(summaryMayWait(of('A'), of('A'))).toBe(true);
    expect(summaryMayWait(of('A'), of('B'))).toBe(false);
    expect(countCardMayWait('A|1', 'A|2', true)).toBe(true);
    expect(countCardMayWait('A|1', 'B|2', true)).toBe(false);
    expect(countCardMayWait('A|1', 'A|2', false)).toBe(false);
  });
});
