// The web's names for the emergency card drafts, which web and Android share (packages/core/src/emergency-drafts.ts). Memory only.
import { emergencyDrafts } from '@fhr/core';
export { clearEmergencyDrafts, emergencyDrafts as drafts, type EmergencyEditState as EditState } from '@fhr/core';

// The browser's own leave-page prompt, only while there are unsaved edits (docs/design/web/emergency-card.md): closing the tab loses them. A save, Cancel and sign-out all end the draft, so also the prompt.
const ask = (e: BeforeUnloadEvent): void => { e.preventDefault(); };
let armed = false;
emergencyDrafts.subscribe(() => {
  const want = emergencyDrafts.unsaved();
  if (want === armed || typeof window === 'undefined') return;
  armed = want;
  if (want) window.addEventListener?.('beforeunload', ask); else window.removeEventListener?.('beforeunload', ask);
});
