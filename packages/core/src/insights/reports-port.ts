// S5-B9: the ports of the Reports list and the report screen over the app's API and the signed-in person's token.
import { accountIdFromToken } from '../account-id.ts';
import { buildFamily } from '../family-view.ts';
import { todayInIndia } from '../age.ts';
import type { FamilyApi } from '../family-api.ts';
import type { PortResult, ReportsPort } from './reports-list.ts';
import type { ReportScreenPort } from './report-screen.ts';

type Failed = { ok: false; status: number; code: string };
const bad = (r: Failed): { ok: false; offline: boolean; refused?: true } => ({ ok: false, offline: r.code === 'offline', ...(r.status >= 400 && r.status < 500 ? { refused: true as const } : {}) });
const noToken: { ok: false; offline: boolean } = { ok: false, offline: false };

export function reportsPort(api: FamilyApi, getToken: () => Promise<string | null>): ReportsPort {
  return {
    async page(i) { const t = await getToken(); if (!t) return noToken; const r = await api.loadReportsPage(t, i); return r.ok ? { ok: true, docs: r.docs, hasMore: r.hasMore } : bad(r); },
    async years(i) { const t = await getToken(); if (!t) return noToken; const r = await api.loadReportYears(t, i); return r.ok ? { ok: true, years: r.years } : bad(r); },
    async values(ids) { const t = await getToken(); if (!t) return noToken; const r = await api.loadReportValues(t, ids); return r.ok ? { ok: true, rows: r.rows } : bad(r); },
    async member() {
      const t = await getToken();
      const me = t ? accountIdFromToken(t) : null;
      if (!t || !me) return noToken;
      const r = await api.loadFamilyRows(t);
      return r.ok ? { ok: true, member: buildFamily(r, me, todayInIndia(new Date())) !== null } : bad(r);
    },
  };
}

export function reportScreenPort(api: FamilyApi, getToken: () => Promise<string | null>): ReportScreenPort {
  const list = reportsPort(api, getToken);
  return {
    async report(id): Promise<PortResult<{ report: import('./report-doc.ts').ReportDoc | null }>> { const t = await getToken(); if (!t) return noToken; const r = await api.loadReport(t, id); return r.ok ? { ok: true, report: r.report } : bad(r); },
    values: (ids) => list.values(ids),
    async family() {
      const t = await getToken();
      const me = t ? accountIdFromToken(t) : null;
      if (!t || !me) return noToken;
      const r = await api.loadFamilyRows(t);
      if (!r.ok) return bad(r);
      const fam = buildFamily(r, me, todayInIndia(new Date()));
      if (!fam) return noToken;
      const names = new Map(fam.people.map((p) => [p.id, p.name]));
      return { ok: true, family: { accountId: fam.accountId, role: fam.role, ownProfileId: fam.ownProfileId, personName: (id) => names.get(id) ?? null, names: Object.fromEntries(fam.members.filter((m) => m.name !== '').map((m) => [m.id, m.name])) } };
    },
    async sign(id) {
      const t = await getToken();
      if (!t) return { ok: false, code: 'failed' };
      const r = await api.signReport(t, id);
      return r.ok ? { ok: true, url: r.url } : { ok: false, code: r.code === 'rate_limited' || r.code === 'offline' || r.code === 'not_found' ? r.code : 'failed' };
    },
  };
}
