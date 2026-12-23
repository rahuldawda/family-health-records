import type { SessionManager, SummaryApi, SummaryRead } from '@fhr/core';

/** The Home summary's read (S5-B8). A session that has ended (refused by the server, or signed out elsewhere) is "forbidden", which removes what is drawn; no token for another reason (no connection) is "failed", which keeps it. */
export function summaryReader(api: SummaryApi, manager: Pick<SessionManager, 'state'>, getToken: () => Promise<string | null>): SummaryRead {
  return async (personId) => {
    const token = await getToken();
    if (token) return api.read(token, personId);
    return { ok: false, code: manager.state() === 'signed_in' ? 'failed' : 'forbidden' };
  };
}
