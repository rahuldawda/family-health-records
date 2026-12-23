// STORY-114 AC15: the report page's line "If this report does not belong here, ask <name>, who runs this app, to remove it." Only for people who may change the report
// (owner and caregiver on any person, a member on their own). Contract: docs/design/contracts/CORRECTIONS.md, `report-remove-ask`. Synthetic values only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createReportScreen, reportScreenData, reportScreenPort, type FamilyApi } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { byId, text } from './helpers/html.ts';
import { ReportScreen, type ReportScreenProps } from '../src/reports/ReportScreen.tsx';
import { RemoveLine } from '../src/corrections/RemoveLine.tsx';

const ASK = 'If this report does not belong here, ask the person who runs this app to remove it.';
const NAMED = 'If this report does not belong here, ask Example Person, who runs this app, to remove it.';
type Role = 'owner' | 'caregiver' | 'member' | 'viewer';
const token = `x.${btoa(JSON.stringify({ sub: 'me' }))}.x`;
const doc = (profileId: string) => ({ id: 'd1', profileId, typeKey: 'lab_report', documentDate: null, lab: null, doctor: null, uploadedBy: 'me', createdAt: '2026-06-15T00:00:00Z', deletedAt: null, pageCount: 1, removedPageCount: 0, notOptimised: false, handwritten: false, isPdf: true });
const person = (id: string) => ({ id, full_name: `Synthetic ${id}`, date_of_birth: '1980-01-01', account_id: id === 'mine' ? 'me' : null, managed_by: null, approved_at: '2026-01-01' });

/** The view the screen gets, through the real port and controller: only the server calls are made up. */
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
  <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ReportScreen onBack={noop} onOpen={noop} onRetry={noop} {...p} /></I18nextProvider>,
);
const line = (html: string) => byId(html, 'report-remove-ask');
afterEach(() => { vi.unstubAllEnvs(); });

describe('STORY-114 AC15 who sees the line on the report page (web)', () => {
  it.each([['owner', 'mine'], ['owner', 'other'], ['caregiver', 'mine'], ['caregiver', 'other'], ['member', 'mine']] as const)('STORY-114 AC15 %s, report of "%s": the line is there', async (role, whose) => {
    vi.stubEnv('VITE_PRIVACY_CONTACT_NAME', 'Example Person');
    expect(text(line(render({ report: await dataFor(role, whose) })))).toBe(NAMED);
  });
  it.each([['member', 'other'], ['viewer', 'mine'], ['viewer', 'other']] as const)('STORY-114 AC15 %s, report of "%s": no line', async (role, whose) => {
    vi.stubEnv('VITE_PRIVACY_CONTACT_NAME', 'Example Person');
    const html = render({ report: await dataFor(role, whose) });
    expect(line(html)).toBeNull();
    expect(html).not.toContain('does not belong here');
  });
});

describe('STORY-114 AC15 the words and the place (web)', () => {
  it.each([undefined, '', '   '])('STORY-114 AC15 no contact name (%j): "the person who runs this app", no gap and no placeholder', async (name) => {
    vi.stubEnv('VITE_PRIVACY_CONTACT_NAME', name);
    expect(text(line(render({ report: await dataFor('owner', 'mine') })))).toBe(ASK);
  });
  it('STORY-114 AC15 plain text above the disclaimer: no button, no link; also with no value read and offline', async () => {
    vi.stubEnv('VITE_PRIVACY_CONTACT_NAME', ' Example Person ');
    const report = await dataFor('owner', 'mine');
    expect(report.values.read).toBe(0);
    for (const html of [render({ report }), render({ report, online: false }), render({ report, look: 'calm' })]) {
      expect(text(line(html))).toBe(NAMED);
      expect(line(html)!.tag).toBe('p');
      expect(JSON.stringify(line(html))).not.toMatch(/"tag":"(a|button)"/);
      expect(html.indexOf('report-remove-ask')).toBeLessThan(html.indexOf('disclaimer-footer'));
      expect(html.match(/data-testid="report-remove-ask"/g)).toHaveLength(1);
    }
  });
  it.each(['loading', 'error', 'offline', 'gone'] as const)('STORY-114 AC15 not while the report is "%s"', async (status) => {
    expect(line(render({ report: await dataFor('owner', 'mine'), status }))).toBeNull();
  });
});

describe('STORY-114 AC1 the line for a value (web)', () => {
  it('STORY-114 AC1 the line for a value is text with an unnamed icon: no button, no link', () => {
    vi.stubEnv('VITE_PRIVACY_CONTACT_NAME', '');
    const out = renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><RemoveLine about="value" /></I18nextProvider>);
    expect(out).toContain('If this value does not belong here, ask the person who runs this app to remove it.');
    expect(out).toContain('aria-hidden="true"');
    expect(out).not.toMatch(/<(button|a)\b/);
  });
});
