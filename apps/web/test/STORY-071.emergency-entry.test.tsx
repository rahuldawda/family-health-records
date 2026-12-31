// STORY-071 (UI, web): a saved emergency card has a sentence of its own, and the date of every entry stands on a line of its own, in the muted colour.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { readFileSync } from 'node:fs';
import { ActivityScreen } from '../src/ActivityScreen.tsx';
import { byId, text } from './helpers/html.ts';

type Entry = Parameters<typeof ActivityScreen>[0]['entries'][number];
const html = (e: Partial<Entry>) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ActivityScreen entries={[{ id: 'x', at: '2026-12-20T09:30:00Z', action: 'emergency_edit', actor: { kind: 'member', name: 'Ravi Shah' }, ...e }]} onLoadMore={() => {}} onRetry={() => {}} onOpenReport={() => {}} /></I18nextProvider>);

describe('STORY-071 a saved emergency card in Activity', () => {
  it.each<[string, Partial<Entry>, string]>([
    ['a person the reader can see', { subject: { name: 'Asha' } }, "Ravi Shah saved Asha's emergency card"],
    ['the actor\'s own', { subject: { name: 'Ravi Shah' }, own: true }, 'Ravi Shah saved their own emergency card'],
    ['a person the reader cannot see', { subject: { hidden: true } }, "Ravi Shah saved someone's emergency card"],
  ])('STORY-071 AC1 %s', (_who, e, words) => { expect(text(byId(html(e), 'activity-entry-x'))).toContain(words); expect(html(e)).not.toContain('activity-link-'); });
});

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
describe('STORY-071 the date of an entry', () => {
  it.each<[string, Partial<Entry>]>([
    ['a sentence', { action: 'join' }],
    ['a report that is gone', { action: 'upload', subject: { name: 'Asha' }, document: { id: 'd', type: null, state: 'deleted' } }],
    ['a report that opens', { action: 'upload', subject: { name: 'Asha' }, document: { id: 'd', type: 'lab_report', state: 'present' } }],
  ])('STORY-071 has a line of its own, muted: %s', (_what, e) => {
    expect(html(e)).toContain('<span class="note activity-date">20 Dec 2026</span>');
    expect(css).toMatch(/^\.activity-date \{ display: block; \}$/m);
  });
  it('STORY-071 a link has the colour of the app, and "Deleted" stands at the left edge of the date', () => {
    expect(css).toMatch(/^\.activity-link \{ color: var\(--color-primary\); \}$/m);
    expect(css).toMatch(/^\.chip\.activity-deleted \{ padding-inline: 0; \}$/m);
  });
});
