// The Edge Functions of slice 3 (family setup), called with the signed-in person's access token. Same style as backend-api.ts: plain fetch, our own
// origin only, no cookie, no referrer. Errors are the server's codes (the slice 3 acceptance page, Edge Function table); a network failure is `offline`.
// Only the two reads of the sign-in gate log, and only an HTTP status and a duration; no name, date or id is put in an error.
import { log } from './logger.ts';
import { parseConsentState, type ConsentState } from './agree-again.ts';
import { apiFetch } from './api-fetch.ts';
import { CONSENT_VERSIONS } from './consent-versions.ts';
import { todayInIndia } from './age.ts';
import type { ActivityRowRaw, MembershipRow, ProfileRow } from './family-view.ts';
import type { BackendOptions } from './backend-api.ts';
import type { DeletionStatus } from './account-deletion.ts';
import type { EmergencyCardPort, EmergencyCardRow } from './insights/emergency-card.ts';
import type { DocumentLite, LeaveRequestRow, LeaveStatus } from './leave-view.ts';
import type { GroupState } from './group-sync.ts';
import { matchesOf, type DuplicateCheck, type ContentRead } from './extraction/duplicates.ts';
import type { PageTextSource, ValueRow as SavedValueRow } from './extraction/values.ts';
import { afterCursorFilter, type TimelineCursor } from './insights/timeline.ts';
import { REPORT_COLUMNS, parseReportDoc, parseValueRow, type ReportDoc } from './insights/report-doc.ts';
import { isReportType, type ReportTypeKey } from './insights/activity-reports.ts';
import type { ValueRow } from './insights/report-values.ts';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** How long the same-file check may take before it counts as "could not check" (10 s: our choice, not a measured figure; the team lead may change it). */
export const DUPLICATE_CHECK_MS = 10_000;

/** The calls that have a time limit, by name; every other call waits as before. */
const CALL_LIMIT_MS: Record<string, number | undefined> = { 'rest/v1/rpc/find_duplicate_documents': DUPLICATE_CHECK_MS };

export type FamilyFailure = { ok: false; status: number; code: string };
export type FamilyResult<T> = ({ ok: true } & T) | FamilyFailure;

export interface AboutYou { fullName: string; dateOfBirth: string | null; confirmed: boolean }
export type SaveAboutYouResult =
  | { ok: true; status: 'saved' }
  | { ok: true; status: 'under_18' }
  | FamilyFailure;

export type InviteRoleWord = 'caregiver' | 'member' | 'viewer';
export interface CreatedInvite { inviteId: string; link: string; expiresOn: string; role: string }
export interface OpenInviteRow { id: string; role: 'owner' | 'caregiver' | 'member' | 'viewer'; forName: string | null; expiresOn: string; status: 'open' | 'refused_under_18' }

/** The day an instant falls on in India, as 'YYYY-MM-DD' (the date the owner sees, S3-Q2). An unreadable value gives ''. */
const dayInIndia = (iso: string): string => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : todayInIndia(d); };

export type AgreementMethod = 'oral' | 'signed_form' | 'button';
export interface NewProfile {
  groupId: string; fullName: string; dateOfBirth: string; relationship: string;
  /** The versions the person saw: CONSENT_VERSIONS.managed_adult (methods oral, signed_form) or CONSENT_VERSIONS.parental (method button). */
  consent: { textVersion: string; method: AgreementMethod; attested: boolean };
}

/** The three dates of a consent withdrawal, as the server worked them out (OD-012), as the server's timestamps. The app never calculates them; screens only format them (the day in India). */
export interface WithdrawalDates { undoUntil: string; deleteBy: string; backupsGoneBy: string }
export interface WithdrawalPreview extends WithdrawalDates { hasOpenInvite: boolean }
export interface WithdrawnProfile extends WithdrawalDates { profileId: string; canUndo: boolean }

function datesOf(j: Record<string, unknown>): WithdrawalDates {
  return { undoUntil: str(j.undo_until), deleteBy: str(j.delete_by), backupsGoneBy: str(j.backups_gone_by) };
}

/** One row of `my_offline_emergency_cards()`. */
export interface OfflineCardRow extends EmergencyCardRow { profile_id: string; profile_name: string; birth_date: string; updated_at: string }

/** Every read of reports: an upload that never finished is not a report (the nightly job removes it), so it is not listed, opened or counted. */
const FINISHED = 'status=neq.uploading';

/** A gate read that failed within this time is asked once more. */
const GATE_AGAIN_WITHIN_MS = 3_000;

/** Every read is limited (api-fetch.ts). `startupTimeoutMs` overrides that limit and also bounds the one write the app start waits for (the disclaimer acknowledgement). */
export function createFamilyApi(o: BackendOptions & { startupTimeoutMs?: number }) {
  let end = o.url.length;
  while (end > 0 && o.url.charCodeAt(end - 1) === 47) end--;
  const base = o.url.slice(0, end);
  const doFetch = apiFetch({ fetchFn: o.fetchFn, readTimeoutMs: o.startupTimeoutMs ?? o.readTimeoutMs });

  /** For the one write the app start waits for (the disclaimer acknowledgement, safe to repeat): aborted after `startupTimeoutMs`. Reads are limited by `apiFetch`. */
  async function bounded<T>(run: (signal?: AbortSignal) => Promise<T>): Promise<T> {
    if (!o.startupTimeoutMs) return run();
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), o.startupTimeoutMs);
    try { return await run(stop.signal); } finally { clearTimeout(timer); }
  }

  /** POST to /functions/v1/<name> (or, for a name starting with `rest/`, that path on the same origin). A thrown fetch becomes `offline` (status 0). */
  async function post(name: string, accessToken: string, body: unknown, callerSignal?: AbortSignal): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
    // a call with a time limit is cut off by an abort: the fetch throws, which below is `offline` (status 0), the same answer as no connection. A caller that brings its own signal has its own limit.
    const timeoutMs = CALL_LIMIT_MS[name];
    const stop = timeoutMs === undefined || callerSignal ? null : new AbortController();
    const timer = stop && timeoutMs !== undefined ? setTimeout(() => stop.abort(), timeoutMs) : null;
    const signal = callerSignal ?? stop?.signal;
    try {
      const res = await doFetch(`${base}${name.startsWith('rest/') ? '/' : '/functions/v1/'}${name}`, {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify(body), ...(signal ? { signal } : {}),
        headers: { apikey: o.publishableKey, 'content-type': 'application/json', authorization: `Bearer ${accessToken}` },
      });
      let json: unknown = null;
      try { json = await res.json(); } catch { /* an empty or non-JSON body */ }
      return { ok: res.ok, status: res.status, json: isRecord(json) ? json : {} };
    } catch {
      return { ok: false, status: 0, json: {} };
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }
  /** GET /rest/v1/<query> with the person's token (RLS decides what comes back). */
  async function get(query: string, accessToken: string): Promise<{ ok: boolean; status: number; json: unknown }> {
    try {
      const res = await doFetch(`${base}/rest/v1/${query}`, {
        method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { apikey: o.publishableKey, authorization: `Bearer ${accessToken}` },
      });
      let json: unknown = null;
      try { json = await res.json(); } catch { /* an empty or non-JSON body */ }
      return { ok: res.ok, status: res.status, json };
    } catch {
      return { ok: false, status: 0, json: null };
    }
  }
  /** INSERT or PATCH on /rest/v1/<path> with the person's token. A thrown fetch is status 0; the body is read only for PostgREST's error `code`. */
  async function write(method: 'POST' | 'PATCH', path: string, accessToken: string, body: unknown, count = false): Promise<{ status: number; code: string; rows?: number }> {
    try {
      const res = await doFetch(`${base}/rest/v1/${path}`, {
        method, credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify(body),
        headers: { apikey: o.publishableKey, 'content-type': 'application/json', authorization: `Bearer ${accessToken}`, prefer: count ? 'return=representation' : 'return=minimal' },
      });
      let code = ''; let rows: number | undefined;
      if (!res.ok) { try { const j: unknown = await res.json(); code = isRecord(j) ? str(j.code) : ''; } catch { /* no body */ } }
      // an unreadable answer to a counted write is no answer: the throw below is status 0, and the caller reads the card again
      else if (count) { const j: unknown = await res.json(); if (!Array.isArray(j)) throw new TypeError('unreadable'); rows = j.length; }
      return { status: res.status, code, ...(rows === undefined ? {} : { rows }) };
    } catch {
      return { status: 0, code: '' };
    }
  }
  /** POST a JSON body to /rest/v1/<table> with the person's token (RLS decides). A thrown fetch is status 0. Nothing is read from the answer but its status. */
  async function restInsert(table: string, accessToken: string, rows: unknown): Promise<number> {
    try {
      const res = await doFetch(`${base}/rest/v1/${table}`, {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify(rows),
        headers: { apikey: o.publishableKey, 'content-type': 'application/json', authorization: `Bearer ${accessToken}`, prefer: 'return=minimal' },
      });
      return res.status;
    } catch { return 0; }
  }
  /**
   * The two reads the sign-in gate waits for. The person stops at "could not load" when one fails, so it is asked once more after a server error, no answer at all or an answer that is not one (a connection that dropped, a server
   * that was just starting). Not after a refusal (4xx), and, but for a 500, not when the first ask took long: each has a time limit of its own (api-fetch.ts), and the person is waiting. The line logged holds the HTTP status
   * (0: no answer) and how long the ask took, which tells a dropped connection from a time limit. The same reads run after saving About you and after deleting or keeping an account, so a line does not always mean a sign-in.
   */
  async function gateRead(name: 'get-about-you' | 'rest/v1/rpc/my_deletion_status', accessToken: string, isAnswer: (json: Record<string, unknown>) => boolean) {
    const ask = async () => {
      const asked = Date.now();
      const r = await post(name, accessToken, {});
      const good = r.ok && isAnswer(r.json);
      const durationMs = Math.max(0, Date.now() - asked);
      if (!good) { if (name === 'get-about-you') log('gate_about_failed', { count: r.status, durationMs }); else log('gate_deletion_failed', { count: r.status, durationMs }); }
      return { ...r, good };
    };
    const from = Date.now();
    const first = await ask();
    if (first.good || (first.status >= 400 && first.status < 500)) return first;
    return first.status === 500 || Date.now() - from < GATE_AGAIN_WITHIN_MS ? ask() : first;
  }
  const fail = (r: { status: number; json: Record<string, unknown> }): FamilyFailure => ({ ok: false, status: r.status, code: r.status === 0 ? 'offline' : str(r.json.error) || 'failed' });

  return {
    /** `get-about-you`: the saved name and date of birth (after a handover) or the empty profile; `confirmed` says whether FS-1 is still due. */
    async getAboutYou(accessToken: string): Promise<FamilyResult<{ about: AboutYou }>> {
      const r = await gateRead('get-about-you', accessToken, (j) => typeof j.confirmed === 'boolean');
      if (!r.ok) return fail(r);
      // "not confirmed" removes what the phone saved, so it is only ever the server saying so: a body that was cut or is not the answer is "could not be read"
      if (typeof r.json.confirmed !== 'boolean') return fail({ status: 0, json: {} });
      return { ok: true, about: { fullName: str(r.json.full_name), dateOfBirth: typeof r.json.date_of_birth === 'string' ? r.json.date_of_birth : null, confirmed: r.json.confirmed } };
    },
    /** `save-about-you`: 200 `saved`; 403 `under_18` is an answer, not a failure (the server has already deleted the account). */
    async saveAboutYou(accessToken: string, i: { full_name: string; date_of_birth: string }): Promise<SaveAboutYouResult> {
      const r = await post('save-about-you', accessToken, { full_name: i.full_name, date_of_birth: i.date_of_birth });
      if (r.ok) return { ok: true, status: 'saved' };
      if (r.status === 403 && r.json.error === 'under_18') return { ok: true, status: 'under_18' };
      return fail(r);
    },
    /** `create-upload` (S5-A6, STORY-001): starts one report. The answer is the document and the one presigned PUT, or a code of ours (offline, too_large, unsupported_type, forbidden, not_found, rate_limited, try_again_later, failed). */
    async createUpload(accessToken: string, body: Record<string, unknown>): Promise<{ ok: true; documentId: string; url: string; headers: Record<string, string>; duplicate: boolean } | { ok: false; code: string }> {
      const r = await post('create-upload', accessToken, body);
      if (r.ok) {
        const headers: Record<string, string> = {};
        if (isRecord(r.json.headers)) for (const [k, v] of Object.entries(r.json.headers)) if (typeof v === 'string') headers[k] = v;
        const documentId = str(r.json.document_id); const url = str(r.json.url);
        return documentId && url ? { ok: true, documentId, url, headers, duplicate: r.json.duplicate === true } : { ok: false, code: 'failed' };
      }
      const err = str(r.json.error);
      const code = r.status === 0 ? 'offline' : err === 'too_large' || err === 'unsupported_type' ? err : r.status === 403 ? 'forbidden' : r.status === 404 ? 'not_found' : r.status === 429 ? 'rate_limited' : r.status === 503 ? 'try_again_later' : 'failed';
      return { ok: false, code };
    },
    /** `find_duplicate_documents` (S5-A9, STORY-009): which saved reports, across the people the reader can see, carry one of these hashes. POST only, no cache option, the hashes in the body and never in a URL; the answer holds ids and dates, never a hash. A failure or a surprise is `{ ok: false }`, never "no match". */
    async findDuplicateDocuments(accessToken: string, hashes: string[]): Promise<DuplicateCheck> {
      const r = await post('rest/v1/rpc/find_duplicate_documents', accessToken, { p_hashes: hashes });
      return r.ok ? matchesOf(r.json) : { ok: false };
    },
    /** STORY-010: the live saved reports of one person with their values, for the same-content check made on the device. Only the person's id is in the address (security S5-A9 4.5): never a date, lab or value.
     *  Every stored value counts, whatever its status. When the correction columns of STORY-113 are merged, select the number as first read from the file instead: a second file is read the same way. Every page is read, and the whole read ends after `DUPLICATE_CHECK_MS`; anything that goes wrong is `{ ok: false }`, never "no match". */
    async findSameContentReports(accessToken: string, profileId: string): Promise<ContentRead> {
      const stop = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const limit = new Promise<null>((r) => { timer = setTimeout(() => { stop.abort(); r(null); }, DUPLICATE_CHECK_MS); });
      /** All rows of a query. The server may give fewer than asked, so only an empty page is the end. */
      const all = async (query: string): Promise<Record<string, unknown>[] | null> => {
        const rows: Record<string, unknown>[] = [];
        for (;;) {
          const res = await doFetch(`${base}/rest/v1/${query}&order=id&limit=1000&offset=${rows.length}`, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', signal: stop.signal, headers: { apikey: o.publishableKey, authorization: `Bearer ${accessToken}` } });
          const json: unknown = await res.json();
          if (!res.ok || !Array.isArray(json)) return null;
          if (json.length === 0) return rows;
          rows.push(...json.filter(isRecord));
        }
      };
      const read = async (): Promise<ContentRead> => {
        const who = `profile_id=eq.${encodeURIComponent(profileId)}`;
        const docs = await all(`documents?select=id,doc_date,lab_or_hospital&${who}&status=eq.ready&deleted_at=is.null`);
        const values = docs && await all(`lab_values?select=document_id,marker_code,value_normalised&${who}`);
        if (!docs || !values) return { ok: false };
        const of = new Map<string, { markerCode: string; normalised: number }[]>();
        for (const v of values) if (typeof v.marker_code === 'string' && typeof v.value_normalised === 'number') of.set(str(v.document_id), [...(of.get(str(v.document_id)) ?? []), { markerCode: v.marker_code, normalised: v.value_normalised }]);
        return { ok: true, reports: docs.map((d) => ({ date: typeof d.doc_date === 'string' ? d.doc_date : null, lab: typeof d.lab_or_hospital === 'string' ? d.lab_or_hospital : null, values: of.get(str(d.id)) ?? [] })) };
      };
      try { return (await Promise.race([read(), limit])) ?? { ok: false }; } catch { return { ok: false }; } finally { clearTimeout(timer); }
    },
    /** The text of the kept pages, written while the document is `uploading` (the policies allow it only then). True when stored. */
    async savePages(accessToken: string, documentId: string, pages: { page_no: number; text: string; text_source: PageTextSource }[]): Promise<boolean> {
      const status = await restInsert('document_pages', accessToken, pages.map((p) => ({ document_id: documentId, page_no: p.page_no, text: p.text, text_source: p.text_source })));
      if (status === 0) throw new TypeError('offline');
      return status >= 200 && status < 300;
    },
    /** S5-A12: the values of one report in one insert (all or none), while the document is `uploading`. Only the column name is in the address; the answer is read for the stored statuses alone. Offline throws a TypeError, like `savePages`.
     *  `retry` is true when the same write may work later (server trouble, the hourly limit, an expired session); PostgREST's message is compared, never passed on. */
    async saveValues(accessToken: string, rows: readonly SavedValueRow[]): Promise<{ ok: true; pending: number } | { ok: false; retry: boolean; limit?: boolean }> {
      let res: Response;
      try {
        res = await doFetch(`${base}/rest/v1/lab_values?select=verification_status`, {
          method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify(rows),
          headers: { apikey: o.publishableKey, 'content-type': 'application/json', authorization: `Bearer ${accessToken}`, prefer: 'return=representation' },
        });
      } catch { throw new TypeError('offline'); }
      let json: unknown = null;
      try { json = await res.json(); } catch { /* an empty body */ }
      if (res.ok) return Array.isArray(json) && json.length === rows.length ? { ok: true, pending: json.filter((x) => !isRecord(x) || x.verification_status !== 'auto_accepted').length } : { ok: false, retry: true };
      if (isRecord(json) && json.message === 'rate_limited') return { ok: false, retry: true, limit: true };
      return { ok: false, retry: res.status >= 500 || [401, 408, 429].includes(res.status) };
    },
    /** `complete-upload`: the server checks the stored object and sets `ready`. 409 is `invalid` (the object did not match). */
    async completeUpload(accessToken: string, documentId: string): Promise<'ready' | 'invalid' | 'failed'> {
      const r = await post('complete-upload', accessToken, { document_id: documentId });
      if (r.status === 0) throw new TypeError('offline');
      return r.ok && r.json.status === 'ready' ? 'ready' : r.status === 409 ? 'invalid' : 'failed';
    },
    /** S5-A12: gives up an upload the caller started that is still `uploading`. False when it is not theirs, not open, or the call failed. */
    async abandonUpload(accessToken: string, documentId: string): Promise<boolean> {
      const r = await post('rest/v1/rpc/abandon_upload', accessToken, { p_document_id: documentId });
      return r.ok && r.json.abandoned === true;
    },
    /** `change-role` (owner only): applies at once. Codes: forbidden, not_found, invalid_role, invalid_target. */
    async changeRole(accessToken: string, i: { targetAccountId: string; role: InviteRoleWord }): Promise<FamilyResult<object>> {
      const r = await post('change-role', accessToken, { target_account_id: i.targetAccountId, role: i.role });
      return r.ok ? { ok: true } : fail(r);
    },
    /** `transfer-ownership` (owner only). Codes: forbidden, not_found, invalid_target. */
    async transferOwnership(accessToken: string, i: { targetAccountId: string }): Promise<FamilyResult<object>> {
      const r = await post('transfer-ownership', accessToken, { target_account_id: i.targetAccountId });
      return r.ok ? { ok: true } : fail(r);
    },
    /** `create-invite` (owner only). The age confirmation is always sent as true: the screen does not let the owner press without the tick.
     *  Codes: forbidden, not_found, invalid_role, adult_not_confirmed, handover_invalid, invalid_email, under_18. */
    async createInvite(accessToken: string, i: { groupId: string; role: InviteRoleWord; claimProfileId?: string; handoverEmail?: string }): Promise<FamilyResult<{ invite: CreatedInvite }>> {
      const body: Record<string, unknown> = { group_id: i.groupId, role: i.role, confirmed_adult: true };
      // The email goes only with a handover (a claimed profile); an ordinary invite sends none. It is never kept or logged here.
      if (i.claimProfileId) { body.claim_profile_id = i.claimProfileId; body.handover_email = (i.handoverEmail ?? '').trim(); }
      const r = await post('create-invite', accessToken, body);
      if (!r.ok) return fail(r);
      return { ok: true, invite: { inviteId: str(r.json.invite_id), link: str(r.json.link), expiresOn: dayInIndia(str(r.json.expires_at)), role: str(r.json.role) } };
    },
    /** `create-profile`: the profile and its consent in one call. `waiting_for_approval` is a child added by a caregiver. Codes: invalid_name, invalid_date, invalid_relationship, consent_missing (this text was never published), consent_outdated (it was, and a newer one replaced it), forbidden, not_found. */
    async createProfile(accessToken: string, i: NewProfile): Promise<FamilyResult<{ profileId: string; status: 'active' | 'waiting_for_approval' }>> {
      const r = await post('create-profile', accessToken, {
        group_id: i.groupId, full_name: i.fullName, date_of_birth: i.dateOfBirth, relationship: i.relationship,
        consent: { text_version: i.consent.textVersion, method: i.consent.method, attested: i.consent.attested },
      });
      if (!r.ok) return fail(r);
      return { ok: true, profileId: str(r.json.profile_id), status: r.json.status === 'waiting_for_approval' ? 'waiting_for_approval' : 'active' };
    },
    /** `approve-child-profile` (owner only). */
    async approveChild(accessToken: string, profileId: string): Promise<FamilyResult<object>> {
      const r = await post('approve-child-profile', accessToken, { profile_id: profileId });
      return r.ok ? { ok: true } : fail(r);
    },
    /** `decline-child-profile` (owner only): deletes the profile and the parent's agreement; nothing is kept. */
    async declineChild(accessToken: string, profileId: string): Promise<FamilyResult<object>> {
      const r = await post('decline-child-profile', accessToken, { profile_id: profileId });
      return r.ok ? { ok: true } : fail(r);
    },
    /** `request-leave` (STORY-068 AC1): asks the owner. A second ask while one is pending is the same request. Codes: owner_must_transfer (409), not_found, rate_limited. */
    async requestLeave(accessToken: string): Promise<FamilyResult<{ requestId: string }>> {
      const r = await post('request-leave', accessToken, {});
      return r.ok ? { ok: true, requestId: str(r.json.request_id) } : fail(r);
    },
    /** `cancel-leave` (FS-9 "Cancel request"): the person withdraws their own pending request. 409 not_pending means it was already decided or is gone. */
    async cancelLeave(accessToken: string): Promise<FamilyResult<object>> {
      const r = await post('cancel-leave', accessToken, {});
      return r.ok ? { ok: true } : fail(r);
    },
    /** `decide-leave` (owner only): approve moves the person and their page out of the family in one step; decline moves nothing. Codes: forbidden, not_found, not_pending (409). */
    async decideLeave(accessToken: string, i: { requestId: string; approve: boolean }): Promise<FamilyResult<{ status: 'approved' | 'declined' }>> {
      const r = await post('decide-leave', accessToken, { request_id: i.requestId, approve: i.approve });
      return r.ok ? { ok: true, status: r.json.status === 'declined' ? 'declined' : 'approved' } : fail(r);
    },
    /** `remove-member` (owner only, STORY-069): `accountId` is the person's account id. Codes: forbidden, not_found, invalid_target. */
    async removeMember(accessToken: string, i: { accountId: string }): Promise<FamilyResult<object>> {
      const r = await post('remove-member', accessToken, { account_id: i.accountId });
      return r.ok ? { ok: true } : fail(r);
    },
    /** The leave requests and report owners RLS lets the caller read (their own requests; the owner also the family's). Reports in the trash are left out. */
    async loadLeaveRows(accessToken: string): Promise<FamilyResult<{ requests: LeaveRequestRow[]; documents: DocumentLite[] }>> {
      const [q, d] = await Promise.all([
        get('leave_requests?select=id,account_id,group_id,status,requested_at,decided_at&order=requested_at.desc', accessToken),
        get(`documents?select=profile_id,uploaded_by&deleted_at=is.null&${FINISHED}`, accessToken),
      ]);
      if (!q.ok || !d.ok || !Array.isArray(q.json) || !Array.isArray(d.json)) return { ok: false, status: q.ok ? d.status : q.status, code: q.status === 0 || d.status === 0 ? 'offline' : 'failed' };
      const statuses: LeaveStatus[] = ['pending', 'approved', 'declined'];
      const requests = q.json.filter(isRecord).flatMap((x) => {
        const status = statuses.find((s) => s === x.status);
        return status ? [{ id: str(x.id), account_id: str(x.account_id), group_id: str(x.group_id), status, requested_at: str(x.requested_at), decided_at: typeof x.decided_at === 'string' ? x.decided_at : null }] : [];
      });
      const documents = d.json.filter(isRecord).map((x) => ({ profile_id: str(x.profile_id), uploaded_by: typeof x.uploaded_by === 'string' ? x.uploaded_by : null }));
      return { ok: true, requests, documents };
    },
    /** The group the server says the person belongs to now, and their approved leaves (for the phone's check, STORY-069 AC2). One person has one membership. */
    async loadGroupState(accessToken: string): Promise<FamilyResult<{ state: GroupState }>> {
      // One after the other, memberships first: read together, a leave approved in between shows the new family without the approval, which reads as a removal and wipes the phone.
      const m = await get('memberships?select=group_id&limit=1', accessToken);
      if (!m.ok) return { ok: false, status: m.status, code: m.status === 0 ? 'offline' : 'failed' };
      const l = await get('leave_requests?select=group_id,decided_at&status=eq.approved&order=decided_at.desc&limit=5', accessToken);
      if (!m.ok || !l.ok || !Array.isArray(m.json) || !Array.isArray(l.json)) return { ok: false, status: m.ok ? l.status : m.status, code: m.status === 0 || l.status === 0 ? 'offline' : 'failed' };
      const first = m.json.find(isRecord);
      const approvedLeaves = l.json.filter(isRecord).flatMap((x) => (typeof x.group_id === 'string' && typeof x.decided_at === 'string' ? [{ groupId: x.group_id, decidedAt: x.decided_at }] : []));
      return { ok: true, state: { groupId: first && typeof first.group_id === 'string' ? first.group_id : null, approvedLeaves } };
    },
    /** The caller's family as RLS shows it: memberships and profiles. Nothing is filtered here. */
    async loadFamilyRows(accessToken: string): Promise<FamilyResult<{ memberships: MembershipRow[]; profiles: ProfileRow[] }>> {
      const [m, p] = await Promise.all([
        get('memberships?select=account_id,group_id,role,own_profile_id', accessToken),
        get('profiles?select=id,full_name,date_of_birth,account_id,managed_by,approved_at,relationship', accessToken),
      ]);
      if (!m.ok || !p.ok || !Array.isArray(m.json) || !Array.isArray(p.json)) return { ok: false, status: m.ok ? p.status : m.status, code: m.status === 0 || p.status === 0 ? 'offline' : 'failed' };
      return { ok: true, memberships: m.json as MembershipRow[], profiles: p.json as ProfileRow[] };
    },
    /** One page of the activity log, newest first. Asks for one more than `limit` to know whether there is more. `before` is the `at` of the last entry already shown. */
    async loadActivityRows(accessToken: string, i: { limit: number; before?: string }): Promise<FamilyResult<{ rows: ActivityRowRaw[]; hasMore: boolean }>> {
      const cursor = i.before ? `&at=lt.${encodeURIComponent(i.before)}` : '';
      const r = await get(`activity_log?select=id,at,action,actor_account_id,target_account_id,new_role,profile_id,document_id&order=at.desc&limit=${i.limit + 1}${cursor}`, accessToken);
      if (!r.ok || !Array.isArray(r.json)) return { ok: false, status: r.status, code: r.status === 0 ? 'offline' : 'failed' };
      const all = r.json as ActivityRowRaw[];
      return { ok: true, rows: all.slice(0, i.limit), hasMore: all.length > i.limit };
    },
    // ---------- S5-B9: Reports (plain reads through RLS; no migration). Only the columns the screens show are selected: no hash, storage path or file name. ----------
    /** One page of reports in list order (doc_date desc nulls last, created_at desc, id desc), after `after`. `profileIds` null reads every profile the caller may see; an empty list reads nothing. Asks for one more than `limit` to know whether there are more. */
    async loadReportsPage(accessToken: string, i: { profileIds: string[] | null; after?: TimelineCursor; limit: number; /** The columns to select; a screen may name them (it must include uploaded_by and profile_id). Defaults to `REPORT_COLUMNS`. */ columns?: string }): Promise<FamilyResult<{ docs: ReportDoc[]; hasMore: boolean }>> {
      if (i.profileIds && i.profileIds.length === 0) return { ok: true, docs: [], hasMore: false };
      const who = i.profileIds ? `&profile_id=in.(${i.profileIds.map(encodeURIComponent).join(',')})` : '';
      const after = i.after ? `&${(() => { const f = afterCursorFilter(i.after); const at = f.indexOf('='); return `${f.slice(0, at)}=${encodeURIComponent(f.slice(at + 1))}`; })()}` : '';
      const r = await get(`documents?select=${i.columns ?? REPORT_COLUMNS}&deleted_at=is.null&${FINISHED}${who}${after}&order=doc_date.desc.nullslast,created_at.desc,id.desc&limit=${i.limit + 1}`, accessToken);
      if (!r.ok || !Array.isArray(r.json)) return { ok: false, status: r.status, code: r.status === 0 ? 'offline' : 'failed' };
      const all = r.json.flatMap((x) => { const d = parseReportDoc(x); return d ? [d] : []; });
      return { ok: true, docs: all.slice(0, i.limit), hasMore: all.length > i.limit };
    },
    /** The year of every report (not in Trash) of the people asked for, newest first, as 'YYYY' or 'undated': the year options and how many reports are older than what is loaded. Dates only. */
    async loadReportYears(accessToken: string, i: { profileIds: string[] | null }): Promise<FamilyResult<{ years: string[] }>> {
      if (i.profileIds && i.profileIds.length === 0) return { ok: true, years: [] };
      const who = i.profileIds ? `&profile_id=in.(${i.profileIds.map(encodeURIComponent).join(',')})` : '';
      const years: string[] = [];
      const STEP = 1000;
      for (let from = 0; ; from += STEP) {
        let res: Response;
        try {
          res = await doFetch(`${base}/rest/v1/documents?select=doc_date&deleted_at=is.null&${FINISHED}${who}&order=doc_date.desc.nullslast,created_at.desc,id.desc`, {
            method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { apikey: o.publishableKey, authorization: `Bearer ${accessToken}`, range: `${from}-${from + STEP - 1}`, 'range-unit': 'items' },
          });
        } catch { return { ok: false, status: 0, code: 'offline' }; }
        let json: unknown = null;
        try { json = await res.json(); } catch { /* no body */ }
        if (!res.ok || !Array.isArray(json)) return { ok: false, status: res.status, code: 'failed' };
        for (const x of json) years.push(isRecord(x) && typeof x.doc_date === 'string' && /^\d{4}/.test(x.doc_date) ? x.doc_date.slice(0, 4) : 'undated');
        if (json.length < STEP) return { ok: true, years };
      }
    },
    /** The values of these reports that are checked or waiting (rejected ones are not read), a few reports at a time so no read reaches the server's row limit. */
    async loadReportValues(accessToken: string, documentIds: string[]): Promise<FamilyResult<{ rows: ValueRow[] }>> {
      const rows: ValueRow[] = [];
      for (let k = 0; k < documentIds.length; k += 10) {
        const ids = documentIds.slice(k, k + 10).map(encodeURIComponent).join(',');
        const r = await get(`lab_values?select=document_id,verification_status,flag,value_original,unit_original,ref_low,ref_high,ref_range_text,marker_code,own_test_name,value_normalised,unit_normalised&document_id=in.(${ids})&verification_status=in.(pending,confirmed,auto_accepted)&limit=1000`, accessToken);
        if (!r.ok || !Array.isArray(r.json)) return { ok: false, status: r.status, code: r.status === 0 ? 'offline' : 'failed' };
        for (const x of r.json) { const v = parseValueRow(x); if (v) rows.push(v); }
      }
      return { ok: true, rows };
    },
    /** One report by id, including one in Trash (`deletedAt` set). `report` is null when there is no readable row (purged, or not visible to the caller). */
    async loadReport(accessToken: string, documentId: string): Promise<FamilyResult<{ report: ReportDoc | null }>> {
      const r = await get(`documents?select=${REPORT_COLUMNS}&id=eq.${encodeURIComponent(documentId)}&${FINISHED}&limit=1`, accessToken);
      // "No row" is an empty list; a server that answers "no row for a single object" (406) means the same: the report is not readable.
      if (r.status === 406) return { ok: true, report: null };
      if (!r.ok || !Array.isArray(r.json)) return { ok: false, status: r.status, code: r.status === 0 ? 'offline' : 'failed' };
      return { ok: true, report: parseReportDoc(r.json[0]) };
    },
    /** What Activity needs about the reports its entries name: the type and whether each is in Trash. An id that is not returned is purged (or not visible: the caller knows the person). */
    async loadReportStates(accessToken: string, documentIds: string[]): Promise<FamilyResult<{ states: Map<string, { typeKey: ReportTypeKey; trashed: boolean }> }>> {
      const states = new Map<string, { typeKey: ReportTypeKey; trashed: boolean }>();
      for (let k = 0; k < documentIds.length; k += 40) {
        const ids = documentIds.slice(k, k + 40).map(encodeURIComponent).join(',');
        const r = await get(`documents?select=id,doc_type,deleted_at&id=in.(${ids})&${FINISHED}`, accessToken);
        if (!r.ok || !Array.isArray(r.json)) return { ok: false, status: r.status, code: r.status === 0 ? 'offline' : 'failed' };
        for (const x of r.json) if (isRecord(x) && typeof x.id === 'string') states.set(x.id, { typeKey: isReportType(x.doc_type) ? x.doc_type : 'other', trashed: typeof x.deleted_at === 'string' });
      }
      return { ok: true, states };
    },
    /** `sign-download` (web "Open file"): a 5-minute signed link. Asking is the logged `view` (STORY-070 AC2). Codes: rate_limited (429), not_found, offline, failed. The link is returned and never kept here. */
    async signReport(accessToken: string, documentId: string): Promise<FamilyResult<{ url: string }>> {
      const r = await post('sign-download', accessToken, { document_id: documentId });
      if (r.ok && typeof r.json.url === 'string') return { ok: true, url: r.json.url };
      return { ok: false, status: r.status, code: r.status === 0 ? 'offline' : r.status === 429 ? 'rate_limited' : r.status === 404 ? 'not_found' : 'failed' };
    },
    /** `withdraw-consent` (STORY-101): hides the profile now; answers the server's three dates. Codes: forbidden, not_found, invalid_target. */
    async withdrawConsent(accessToken: string, profileId: string): Promise<FamilyResult<{ dates: WithdrawalDates }>> {
      const r = await post('withdraw-consent', accessToken, { profile_id: profileId });
      if (!r.ok) return fail(r);
      return { ok: true, dates: datesOf(r.json) };
    },
    /** `withdraw-consent-preview` (STORY-101): the same three dates as of now, and whether an open invite would stop working, without changing anything. */
    async previewWithdrawal(accessToken: string, profileId: string): Promise<FamilyResult<{ preview: WithdrawalPreview }>> {
      const r = await post('withdraw-consent-preview', accessToken, { profile_id: profileId });
      if (!r.ok) return fail(r);
      return { ok: true, preview: { ...datesOf(r.json), hasOpenInvite: r.json.has_open_invite === true } };
    },
    /** `undo-consent-withdrawal` (STORY-101 AC10): the recording steps again. `textVersion` is the version of the text the screen showed (`managed_adult` or `parental`); the server
     *  takes only the current one. Codes: forbidden, not_withdrawn, undo_expired, consent_outdated (this app's text was replaced), consent_missing (it was never published). */
    async undoWithdrawal(accessToken: string, i: { profileId: string; method: 'oral' | 'signed_form' | 'button'; attested: boolean; textVersion: string }): Promise<FamilyResult<object>> {
      const r = await post('undo-consent-withdrawal', accessToken, { profile_id: i.profileId, method: i.method, attested: i.attested, text_version: i.textVersion });
      return r.ok ? { ok: true } : fail(r);
    },
    /** `list-withdrawn-profiles` (STORY-101): the withdrawn profiles the caller may see (the owner and the creator), with the server's dates and whether the caller may still undo. */
    async listWithdrawn(accessToken: string): Promise<FamilyResult<{ withdrawn: WithdrawnProfile[] }>> {
      // With the versions this build shows, the server offers Undo only where it would take it (STORY-101 AC10).
      const r = await post('list-withdrawn-profiles', accessToken, { text_versions: { managed_adult: CONSENT_VERSIONS.managed_adult, parental: CONSENT_VERSIONS.parental } });
      if (!r.ok) return fail(r);
      // an unreadable answer is a failure, never "nobody is withdrawn"
      const rows = r.json.profiles;
      if (!Array.isArray(rows)) return fail({ status: 0, json: {} });
      return { ok: true, withdrawn: rows.filter(isRecord).map((x) => ({ profileId: str(x.profile_id), canUndo: x.can_undo === true, ...datesOf(x) })) };
    },
    /** The profile ids this account recorded a managed consent for (RLS shows a person only their own consent rows): the recorder may withdraw whatever their role is now. */
    async recordedProfiles(accessToken: string): Promise<string[]> {
      const r = await get('consent_records?select=subject_profile_id&kind=in.(managed_adult,parental)', accessToken);
      return r.ok && Array.isArray(r.json) ? r.json.filter(isRecord).map((x) => str(x.subject_profile_id)).filter(Boolean) : [];
    },
    /** The account's own look (RLS lets a person read only their own accounts row). Null when it could not be read. */
    async readUiMode(accessToken: string, accountId: string): Promise<{ mode: 'standard' | 'calm'; chosen: boolean } | null> {
      const r = await get(`accounts?select=ui_mode,ui_mode_chosen_at&id=eq.${encodeURIComponent(accountId)}`, accessToken);
      const row = r.ok && Array.isArray(r.json) && isRecord(r.json[0]) ? r.json[0] : null;
      if (!row || (row.ui_mode !== 'standard' && row.ui_mode !== 'calm')) return null;
      return { mode: row.ui_mode, chosen: typeof row.ui_mode_chosen_at === 'string' };
    },
    /** `set_my_ui_mode`: saves the look on the caller's own account (the function has no account argument). False when it was not saved. */
    async writeUiMode(accessToken: string, mode: 'standard' | 'calm'): Promise<boolean> {
      const r = await post('rest/v1/rpc/set_my_ui_mode', accessToken, { p_mode: mode });
      return r.ok;
    },
    /** The account's two stored choices (RLS lets a person read only their own accounts row). Null when they could not be read. A missing or unreadable column is "no choice". */
    async readPersonChoice(accessToken: string, accountId: string): Promise<{ person: string | null; reports: string | null; reportsEveryone: boolean } | null> {
      const r = await get(`accounts?select=person_choice_profile_id,reports_choice_profile_id,reports_choice_everyone&id=eq.${encodeURIComponent(accountId)}`, accessToken);
      const row = r.ok && Array.isArray(r.json) && isRecord(r.json[0]) ? r.json[0] : null;
      if (!row) return null;
      const id = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
      return { person: id(row.person_choice_profile_id), reports: id(row.reports_choice_profile_id), reportsEveryone: row.reports_choice_everyone === true };
    },
    /** `set_my_person_choice` (S5-B4): a single-person pick sets both stored choices and turns Everyone off; null clears both. `not_found` (P0001): the person cannot be chosen any more; no answer is `offline`; anything else that failed is `failed` (42501, server). */
    async setPersonChoice(accessToken: string, profileId: string | null): Promise<'saved' | 'not_found' | 'failed' | 'offline'> {
      const r = await post('rest/v1/rpc/set_my_person_choice', accessToken, { p_profile: profileId });
      return r.ok ? 'saved' : r.status === 0 ? 'offline' : r.json?.code === 'P0001' || r.json?.message === 'not_found' ? 'not_found' : 'failed';
    },
    /** `set_my_reports_everyone` (S5-B4): changes the Reports choice only. */
    async setReportsEveryone(accessToken: string, everyone: boolean): Promise<'saved' | 'not_found' | 'failed' | 'offline'> {
      const r = await post('rest/v1/rpc/set_my_reports_everyone', accessToken, { p_everyone: everyone });
      return r.ok ? 'saved' : r.status === 0 ? 'offline' : r.json?.code === 'P0001' || r.json?.message === 'not_found' ? 'not_found' : 'failed';
    },
    /** `clear_my_unavailable_choices` (S5-B4): nulls the stored ids the caller can no longer choose; never changes Everyone. Best effort: false when it did not go through. */
    async clearUnavailableChoices(accessToken: string): Promise<boolean> {
      const r = await post('rest/v1/rpc/clear_my_unavailable_choices', accessToken, {});
      return r.ok;
    },
    /** `record_export` (SR-17, backend migration 20261221110000): logs the owner's family export. No parameters, returns void; 42501 means the caller is not an owner. Any failure is `false`, and the export is then refused. */
    async recordExport(accessToken: string): Promise<boolean> {
      const r = await post('rest/v1/rpc/record_export', accessToken, {});
      return r.ok;
    },
    /** `record_export_saved` (STORY-087 AC11): called once the owner's family export is saved; "Last export" and the reminder read this entry. Best effort: `false` when it did not go through, and the file is there all the same. */
    async recordExportSaved(accessToken: string): Promise<boolean> {
      const r = await post('rest/v1/rpc/record_export_saved', accessToken, {});
      return r.ok;
    },
    /** `request-account-deletion` (STORY-088): the Edge Function's status and body as they are. A network failure rejects (the flow reads that as offline). The server has already signed every device out when it answers 200. */
    async requestDeletion(accessToken: string, channel: 'app' | 'web'): Promise<{ status: number; body: unknown }> {
      const res = await doFetch(`${base}/functions/v1/request-account-deletion`, {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify({ channel }),
        headers: { apikey: o.publishableKey, 'content-type': 'application/json', authorization: `Bearer ${accessToken}` },
      });
      let body: unknown = null;
      try { body = await res.json(); } catch { /* an empty or non-JSON body */ }
      return { status: res.status, body };
    },
    /** `my_deletion_status()`: { state: 'none' | 'cancellable' | 'locked', delete_by?, cancel_until?, backups_gone_by? }, or null when it could not be read (the app then never opens the family on a guess). */
    async deletionStatus(accessToken: string): Promise<(DeletionStatus & { backups_gone_by?: string }) | null> {
      const r = await gateRead('rest/v1/rpc/my_deletion_status', accessToken, (j) => typeof j.state === 'string');
      return r.ok && isRecord(r.json) && typeof r.json.state === 'string' ? (r.json as unknown as DeletionStatus & { backups_gone_by?: string }) : null;
    },
    /** `cancel_my_deletion()`: 'ok' when the request was cancelled, 'offline' for a network failure. Consent is not restored: the person goes through the consent screens again. */
    async cancelDeletion(accessToken: string): Promise<'ok' | 'offline' | 'failed'> {
      const r = await post('rest/v1/rpc/cancel_my_deletion', accessToken, {});
      return r.ok ? 'ok' : r.status === 0 ? 'offline' : 'failed';
    },
    /** `my_consent_state` (STORY-110): what still needs agreement, for the text versions this build shows. Null when it could not be read. */
    async consentState(accessToken: string): Promise<ConsentState | null> {
      const r = await post('rest/v1/rpc/my_consent_state', accessToken, { p_privacy_text_version: CONSENT_VERSIONS.privacy_notice, p_family_text_version: CONSENT_VERSIONS.family_visibility });
      return r.ok ? parseConsentState(r.json) : null;
    },
    /** `record_my_consent_again(p_privacy_text_version, p_family_text_version)` (STORY-088 AC12): after "Keep my account" the person agrees again; the server records both consents. The server's code comes back
     *  (`consent_outdated`: a newer text replaced this app's; `consent_missing`: the versions were never published; `deletion_open` and `not_allowed`: a plain error). */
    async recordConsentAgain(accessToken: string, v: { privacyTextVersion: string; familyTextVersion: string }): Promise<{ ok: true } | { ok: false; code: 'consent_missing' | 'consent_outdated' | 'deletion_open' | 'not_allowed' | 'offline' | 'failed' }> {
      const r = await post('rest/v1/rpc/record_my_consent_again', accessToken, { p_privacy_text_version: v.privacyTextVersion, p_family_text_version: v.familyTextVersion });
      if (r.ok) return { ok: true };
      if (r.status === 0) return { ok: false, code: 'offline' };
      const m = str(r.json.message);
      return { ok: false, code: m === 'consent_missing' || m === 'consent_outdated' || m === 'deletion_open' || m === 'not_allowed' ? m : r.status === 403 ? 'not_allowed' : 'failed' };
    },
    /** The caller's own disclaimer acknowledgements (filtered on the caller's account id; RLS alone would also show an owner their members' rows): the text versions, and the time of the current one. Null when it could not be read (the step then shows, Decision 8). */
    async myDisclaimerAcks(accessToken: string, accountId: string, currentVersion: string): Promise<{ versions: string[]; agreedAt: string | null } | null> {
      // an owner can read every member's records (the owner policy), so the read names the caller: only the caller's own acknowledgement counts
      const r = await get(`consent_records?select=account_id,text_version,granted_at&kind=eq.disclaimer&account_id=eq.${encodeURIComponent(accountId)}&order=granted_at.asc`, accessToken);
      if (!r.ok || !Array.isArray(r.json)) return null;
      const rows = r.json.filter(isRecord).filter((x) => x.account_id === accountId);
      const mine = rows.find((x) => x.text_version === currentVersion);
      return { versions: rows.map((x) => str(x.text_version)), agreedAt: mine && typeof mine.granted_at === 'string' ? mine.granted_at : null };
    },
    /** `record_my_disclaimer_ack(p_text_version)` (S5-B5; the server stamps its own time): `recorded` for true, `already` for false (a repeat), `version` for the refusal `disclaimer_version` (the wording changed), `offline` for no answer, `failed` for any other answer. The text is never put in an error. */
    async recordDisclaimerAck(accessToken: string, textVersion: string): Promise<'recorded' | 'already' | 'version' | 'offline' | 'failed'> {
      // the function returns a bare boolean, which `post` would drop, so this reads the body itself
      try {
        return await bounded(async (signal) => {
          const res = await doFetch(`${base}/rest/v1/rpc/record_my_disclaimer_ack`, {
            method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: JSON.stringify({ p_text_version: textVersion }),
            headers: { apikey: o.publishableKey, 'content-type': 'application/json', authorization: `Bearer ${accessToken}` }, ...(signal ? { signal } : {}),
          });
          let json: unknown = null;
          try { json = await res.json(); } catch { /* an empty or non-JSON body */ }
          if (res.ok) return json === false ? 'already' as const : 'recorded' as const;
          return isRecord(json) && str(json.message) === 'disclaimer_version' ? 'version' as const : 'failed' as const;
        });
      } catch { return 'offline'; }
    },
    /** The emergency card of one person as the caller may read it (RLS): the card columns and `updated_at`, or null when there is none. A network failure is `offline`, a refused session (401, 403: group-guard.ts) `refused`, anything else `failed`. Nothing of the card is put in an error. */
    async emergencyCard(accessToken: string, profileId: string): Promise<{ ok: true; row: (EmergencyCardRow & { updated_at: string }) | null } | { ok: false; code: 'offline' | 'failed' | 'refused' }> {
      const r = await get(`emergency_cards?select=blood_group,allergies,conditions,medicines,contact_name,contact_relationship,contact_phone,contact_told_at,updated_at&profile_id=eq.${encodeURIComponent(profileId)}`, accessToken);
      if (!r.ok) return { ok: false, code: r.status === 0 ? 'offline' : r.status === 401 || r.status === 403 ? 'refused' : 'failed' };
      if (!Array.isArray(r.json)) return { ok: false, code: 'failed' };
      const row = r.json[0];
      return { ok: true, row: isRecord(row) ? (row as unknown as EmergencyCardRow & { updated_at: string }) : null };
    },
    /** The port `saveEmergencyCard` writes through (ADR-003 addendum L-81-1): INSERT for a new card and, when that answers 23505, PATCH by profile_id with the card columns. A network failure throws a TypeError (core reads it as offline). */
    emergencyCardPort(accessToken: string): EmergencyCardPort {
      return {
        get: async (profileId) => {
          const r = await get(`emergency_cards?select=blood_group,allergies,conditions,medicines,contact_name,contact_relationship,contact_phone,contact_told_at&profile_id=eq.${encodeURIComponent(profileId)}`, accessToken);
          if (r.status === 0) throw new TypeError('offline');
          if (!r.ok || !Array.isArray(r.json)) return { data: null, error: { code: String(r.status) } };
          return { data: isRecord(r.json[0]) ? (r.json[0] as unknown as EmergencyCardRow) : null, error: null };
        },
        upsert: async (profileId, row, since) => {
          const card = `emergency_cards?profile_id=eq.${encodeURIComponent(profileId)}`;
          // the form started from a card: change that version of it only. No row changed is a newer card, or (the version still the same) no right to write.
          if (typeof since === 'string') {
            const upd = await write('PATCH', `${card}&updated_at=eq.${encodeURIComponent(since)}&select=profile_id`, accessToken, row, true);
            if (upd.status === 0) throw new TypeError('offline');
            if (upd.status < 200 || upd.status >= 300) return { error: { code: upd.code || String(upd.status) } };
            if (upd.rows !== 0) return { error: null };
            const now = await get(`${card}&select=updated_at`, accessToken);
            if (now.status === 0) throw new TypeError('offline');
            if (!now.ok || !Array.isArray(now.json)) return { error: { code: String(now.status) } };
            const row0 = now.json[0];
            return { error: { code: isRecord(row0) && row0['updated_at'] !== since ? 'changed' : '42501' } };
          }
          const ins = await write('POST', 'emergency_cards', accessToken, { ...row, profile_id: profileId });
          if (ins.status === 0) throw new TypeError('offline');
          if (ins.status >= 200 && ins.status < 300) return { error: null };
          if (ins.code !== '23505') return { error: { code: ins.code || String(ins.status) } };
          if (since === null) return { error: { code: 'changed' } };
          const upd = await write('PATCH', card, accessToken, row);
          if (upd.status === 0) throw new TypeError('offline');
          return upd.status >= 200 && upd.status < 300 ? { error: null } : { error: { code: upd.code || String(upd.status) } };
        },
      };
    },
    /** `my_offline_emergency_cards()` (S5-B3, security R4): exactly what this phone may keep: the caller's own card and the cards of the people they manage, with each person's name and birth date. The scope is the server's. */
    async offlineEmergencyCards(accessToken: string): Promise<{ ok: true; cards: OfflineCardRow[] } | { ok: false; code: 'offline' | 'failed' }> {
      const r = await post('rest/v1/rpc/my_offline_emergency_cards', accessToken, {});
      if (!r.ok) return { ok: false, code: r.status === 0 ? 'offline' : 'failed' };
      // the caller replaces the saved set with this list, so an unreadable answer is a failure, never "no cards"
      if (!Array.isArray(r.json)) return { ok: false, code: 'failed' };
      return { ok: true, cards: r.json as unknown as OfflineCardRow[] };
    },
    /** `list-invites` (owner only): open invites and the ones refused for being under 18. Nothing else about a refused person comes back. */
    async listInvites(accessToken: string, i: { groupId: string }): Promise<FamilyResult<{ invites: OpenInviteRow[] }>> {
      const r = await post('list-invites', accessToken, { group_id: i.groupId });
      if (!r.ok) return fail(r);
      const rows = Array.isArray(r.json.invites) ? r.json.invites : [];
      const roles = ['owner', 'caregiver', 'member', 'viewer'] as const;
      return {
        ok: true,
        invites: rows.filter(isRecord).map((x) => ({
          id: str(x.id), role: roles.find((w) => w === x.role) ?? 'member', forName: typeof x.for_name === 'string' ? x.for_name : null,
          expiresOn: dayInIndia(str(x.expires_at)), status: x.status === 'refused_under_18' ? 'refused_under_18' : 'open',
        })),
      };
    },
  };
}
export type FamilyApi = ReturnType<typeof createFamilyApi>;
