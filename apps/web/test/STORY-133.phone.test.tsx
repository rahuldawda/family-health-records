// STORY-133 (web): the new look on a phone. Drawn to text; made-up values and people.
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { buildSummary, summaryConfig, type ChartRow, type ListedValue } from '@fhr/core';
import { AppNav } from '../src/AppNav.tsx';
import { LaptopFamily } from '../src/LaptopFamily.tsx';
import { LaptopSettings } from '../src/LaptopSettings.tsx';
import { PersonSheet } from '../src/person/PersonSheet.tsx';
import { PhoneValues } from '../src/reports/PhoneValues.tsx';
import { PhoneResults } from '../src/summary/PhoneResults.tsx';

const i18n = createI18n({ locale: 'en-IN' });
const draw = (el: ReactElement) => renderToStaticMarkup(<I18nextProvider i18n={i18n.instance}>{el}</I18nextProvider>);
const text = (html: string) => html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().replaceAll('&lt;', '<');
const noop = () => {};
const row = (id: string, marker_code: string, value: string, o: Partial<ChartRow> = {}): ChartRow => ({
  id, profile_id: 'p', document_id: `doc-${id}`, page_no: 1, marker_code, value_normalised: Number(value), unit_normalised: 'mg/dL', value_original: value, unit_original: 'mg/dL',
  ref_low: null, ref_high: 200, ref_range_text: '< 200', flag: null, taken_on: '2026-12-12', verification_status: 'confirmed', source_deleted: false, ...o,
});
const rows = [row('a', 'CHOL_TOTAL', '212', { verification_status: 'auto_accepted' }), row('b', 'TG', '146', { ref_high: 150, ref_range_text: '< 150' }), row('c', 'LDL_C', '90', { ref_high: null, ref_range_text: null, taken_on: '2026-06-14' })];
afterEach(() => { vi.unstubAllGlobals(); });

describe('STORY-133 the phone (web)', () => {
  it('STORY-133 AC25 Home: the three groups as rows, each the way to its test, with the card\'s own sentence', () => {
    const html = draw(<PhoneResults summary={buildSummary(rows, summaryConfig)} none="" onOpen={noop} hrefOf={() => '/trends'} focusCode={null} />);
    const t = text(html);
    expect(t.indexOf('Out of range')).toBeLessThan(t.indexOf('In range')); expect(t.indexOf('In range')).toBeLessThan(t.indexOf('No range or not sure'));
    expect(t).toMatch(/Total cholesterol High .*under 200 .*212 mg\/dL/); expect(t).toContain('Older, 14 Jun 2026');
    expect(html.match(/<a class="look-tap" data-testid="summary-card-/g)).toHaveLength(3); expect(t).toMatch(/212 mg\/dL , Unverified, milligrams per decilitre, report range under 200, 12 Dec 2026/);
    expect(html).toContain('data-hollow="true"');
  });
  it('STORY-133 AC26 one report: a value is a button that says whether its two ways are open; one that waits has no status of the range', () => {
    const v = (o: Partial<ListedValue>): ListedValue => ({ id: 'v1', code: 'TG', name: 'Triglycerides', value: '146', unit: 'mg/dL', state: 'in_range', waiting: false, unverified: false, range: { kind: 'text', text: 'under 150' }, limits: null, pageNo: 2, box: null, ...o }) as ListedValue;
    const html = draw(<PhoneValues status="ready" values={[v({}), v({ id: 'v2', code: 'HGB', name: 'Hemoglobin', waiting: true, state: null })]} date="12 Dec 2026" inTrash={false} online pages={3} line={null} onRetry={noop} onCorrect={noop} onPage={noop} />);
    expect(html.match(/data-testid="report-page-link-/g)).toHaveLength(3); expect(html.match(/aria-expanded="false"/g)).toHaveLength(2);
    expect(html).toContain('data-testid="report-value-tocheck-v2"'); expect(html).not.toContain('report-value-change-');
  });
  it('STORY-133 AC27 the bar: Home, Reports, Add, Trends, Family; no "Add" for a person who may add nothing', () => {
    const bar = (canAdd?: boolean) => text(draw(<AppNav route="home" {...(canAdd === undefined ? {} : { canAdd })}><p /></AppNav>));
    expect(bar()).toBe('Home Reports Add Trends Family'); expect(bar(false)).toBe('Home Reports Trends Family');
  });
  it('STORY-133 AC27 Settings and Activity stand under the people behind the name, and only where the page asks for them', () => {
    const sheet = (o: object) => draw(<PersonSheet people={[{ id: 'a', name: 'Asha Rao', age: 46, isYou: true }]} selectedId="a" onPick={noop} onClose={noop} {...o} />);
    expect(text(sheet({ onAccount: noop }))).toMatch(/Settings Activity$/); expect(sheet({})).not.toContain('whose-settings');
  });
  it('STORY-133 AC27 Settings has the way to Activity and a way back; Family has each person as a link and your initials as the way to Settings', () => {
    const s = (phone: boolean) => draw(<LaptopSettings phone={phone} account={{ name: 'Asha Rao', email: null, onSignOut: noop }} uiMode="standard" onLook={noop} />);
    expect(s(true)).toContain('data-testid="settings-activity"'); expect(s(true)).toContain('data-testid="settings-back"'); expect(s(false)).not.toContain('settings-activity');
    const f = draw(<LaptopFamily phone role="owner" people={[{ id: 'a', name: 'Asha Rao', age: 46, isYou: true, hasSignIn: true, role: 'owner' }, { id: 'b', name: 'Dev Rao', age: 19, hasSignIn: true, role: 'member', relationship: 'child' }]} online onOpenPerson={noop} onApprove={noop} onAdd={noop} onInvite={noop} onRoles={noop} onRequests={noop} onLeave={noop} onShow={noop} />);
    expect(f).toContain('href="/family/person/b"'); expect(f).toMatch(/data-testid="family-settings"><span[^>]*aria-hidden="true">AR<\/span><span[^>]*>Settings</); expect(f).not.toContain('role="option"');
  });
});
