// The owner's approval of a waiting child (STORY-092 AC7, AC9) as a small state machine, so a result never outlives the child it was about:
// opening a child always starts clean, a decline's "Declined. The profile is deleted." belongs to that one decline, and dismissing it clears it.
// An answer from the server carries the child's id and is dropped unless that child's sheet is still open: it never closes or marks another's.
export interface ApprovalState { id: string | null; confirming: boolean; declined: boolean; busy: 'idle' | 'working' | 'failed' }
export type ApprovalAction =
  | { t: 'open'; id: string } | { t: 'askDecline' } | { t: 'cancel' } | { t: 'start' }
  | { t: 'fail'; id?: string } | { t: 'approved'; id?: string } | { t: 'declined'; id?: string } | { t: 'dismiss'; id?: string };

export const approvalInitial: ApprovalState = { id: null, confirming: false, declined: false, busy: 'idle' };

export function approvalReducer(s: ApprovalState, a: ApprovalAction): ApprovalState {
  if ('id' in a && a.t !== 'open' && a.id !== undefined && a.id !== s.id) return s;
  switch (a.t) {
    case 'open': return { ...approvalInitial, id: a.id };
    case 'askDecline': return { ...s, confirming: true, busy: 'idle' };
    // Cancel steps back one level: out of the confirm, else out of the sheet. After a decline it just closes the message.
    case 'cancel': return s.declined || !s.confirming ? approvalInitial : { ...s, confirming: false, busy: 'idle' };
    case 'start': return { ...s, busy: 'working' };
    case 'fail': return { ...s, busy: 'failed' };
    case 'approved': return approvalInitial;
    case 'declined': return { ...s, confirming: false, declined: true, busy: 'idle' };
    case 'dismiss': return approvalInitial;
  }
}
