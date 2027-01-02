import { useMemo, useState, type ReactNode } from 'react';
import Constants from 'expo-constants';
import { useTranslation } from 'react-i18next';
import { AboutScreen } from './disclaimer/AboutScreen.tsx';
import { LICENCES } from './disclaimer/licences.generated.ts';
import { FullScreen } from './FullScreen.tsx';
import { ReadMoreContext } from './read-more-context.ts';
import { shownVersion } from './update/installed-version.ts';

/** "Read more" of the short disclaimer (compliance, 1 January 2027): "About and disclaimer" as a page over the one it was opened from, without the network. Back returns to the same place. `active` false (the app
 * lock, signed out) takes it away with everything else. */
export function ReadMore({ active, look, children }: { active: boolean; look: 'standard' | 'calm'; children: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (open && !active) setOpen(false);
  const show = useMemo(() => () => setOpen(true), []);
  const close = () => setOpen(false);
  return (
    <ReadMoreContext.Provider value={show}>
      {children}
      {open && active ? <FullScreen onBack={close}><AboutScreen agreedOn={null} version={shownVersion(Constants.expoConfig?.version)} appName={t('home.title')} licences={LICENCES} look={look} onBack={close} /></FullScreen> : null}
    </ReadMoreContext.Provider>
  );
}
