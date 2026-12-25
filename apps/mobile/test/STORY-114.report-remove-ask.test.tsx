// STORY-114 AC15, Android: the report page's line that says whom to ask to remove a report. Only for people who may change the report (owner and caregiver on any person,
// a member on their own). Contract: docs/design/contracts/CORRECTIONS.md, `report-remove-ask`. Rendered with the react-native stubs; synthetic values only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createReportScreen, reportScreenData, reportScreenPort, type FamilyApi } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { byId, pageText, text } from './helpers/html.ts';
import type { ReportScreenProps } from '../src/reports/ReportScreen.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { ReportScreen } = await import('../src/reports/ReportScreen.tsx');

const ASK = 'If this report does not belong here, ask the person who runs this app to remove it.';
const NAMED = 'If this report does not belong here, write to Example Person, the contact for this app, to have it removed.';
type Role = 'owner' | 'caregiver' | 'member' | 'viewer';
const token = `x.${btoa(JSON.stringify({ sub: 'me' }))}.x`;
const doc = (profileId: string) => ({ id: 'd1', profileId, typeKey: 'lab_report', documentDate: null, lab: null, doctor: null, uploadedBy: 'me', createdAt: '2026-06-15T00:00:00Z', deletedAt: null, pageCount: 1, removedPageCount: 0, notOptimised: false, handwritten: false, isPdf: true });
const person = (id: string) => ({ id, full_name: `Synthetic ${id}`, date_of_birth: '1980-01-01', account_id: id === 'mine' ? 'me' : null, managed_by: null, approved_at: '2026-01-01' });

async function dataFor(role: Role, profileId: 'mine' | 'other') {
  const api = {
    loadReport: async () => ({ ok: true, report: doc(profileId) }),
    loadReportValues: async () => ({ ok: true, rows: [] }),
    loadFamilyRows: async () => ({ ok: true, memberships: [{ account_id: 'me', group_id: 'g', role, own_profile_id: 'mine' }], profiles: [person('mine'), person('other')] }),
  } as unknown as FamilyApi;
  const ctl = createReportScreen(reportScreenPort(api, async () => token));
  await ctl.load('d1');
  expect(ctl.state().status).toBe('ready');
  return reportScreenData(ctl.state().view!);
}
const noop = () => {};
const render = (p: Partial<ReportScreenProps> & Pick<ReportScreenProps, 'report'>) => renderToString(
  <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ReportScreen onBack={noop} onRetry={noop} {...p} /></I18nextProvider>,
);
const line = (html: string) => byId(html, 'report-remove-ask');
afterEach(() => { vi.unstubAllEnvs(); });

describe('STORY-114 AC15 who sees the line on the report page (Android)', () => {
  it.each([['owner', 'mine'], ['owner', 'other'], ['caregiver', 'mine'], ['caregiver', 'other'], ['member', 'mine']] as const)('STORY-114 AC15 %s, report of "%s": the line is there', async (role, whose) => {
    vi.stubEnv('EXPO_PUBLIC_PRIVACY_CONTACT_NAME', 'Example Person');
    expect(text(line(render({ report: await dataFor(role, whose) })))).toBe(NAMED);
  });
  it.each([['member', 'other'], ['viewer', 'mine'], ['viewer', 'other']] as const)('STORY-114 AC15 %s, report of "%s": no line', async (role, whose) => {
    vi.stubEnv('EXPO_PUBLIC_PRIVACY_CONTACT_NAME', 'Example Person');
    const html = render({ report: await dataFor(role, whose) });
    expect(line(html)).toBeNull();
    expect(pageText(html)).not.toContain('does not belong here');
  });
});

describe('STORY-114 AC15 the words and the place (Android)', () => {
  it.each([undefined, '', '   '])('STORY-114 AC15 no contact name (%j): "the person who runs this app", no gap and no placeholder', async (name) => {
    vi.stubEnv('EXPO_PUBLIC_PRIVACY_CONTACT_NAME', name);
    expect(text(line(render({ report: await dataFor('owner', 'mine') })))).toBe(ASK);
  });
  it('STORY-114 AC15 plain text above the disclaimer, not a button; also with no value read and offline', async () => {
    vi.stubEnv('EXPO_PUBLIC_PRIVACY_CONTACT_NAME', ' Example Person ');
    const report = await dataFor('owner', 'mine');
    expect(report.values.read).toBe(0);
    for (const html of [render({ report }), render({ report, online: false })]) {
      expect(text(line(html))).toBe(NAMED);
      expect(html.indexOf('report-remove-ask')).toBeLessThan(html.indexOf('disclaimer-footer'));
      expect(html.match(/data-testid="report-remove-ask"/g)).toHaveLength(1);
      expect(html).not.toMatch(/<button[^>]*report-remove-ask/);
    }
  });
  it.each(['loading', 'error', 'offline', 'gone'] as const)('STORY-114 AC15 not while the report is "%s"', async (status) => {
    expect(line(render({ report: await dataFor('owner', 'mine'), status }))).toBeNull();
  });
});
