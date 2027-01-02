import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { onLinkClick } from '../router.ts';
import { Engraved } from './Engraved.tsx';
import { Logo } from './Logo.tsx';

/** The card with nothing on it, 320 wide: the one picture of the pages before signing in. Decoration. */
function BlankCard() {
  return <div className="look-blank" aria-hidden="true"><Engraved width={320} height={202} cx={224} cy={77} r={128} kind="full" /></div>;
}

/** The frame of the pages before signing in (STORY-133; components.md section 9): the name and the two public pages at the top, the card, one large line, and what can be done. */
export function Outside({ children, card = true }: { children: ReactNode; /** False on a page that has more to read than one line. */ card?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="look-outside">
      <header className="look-outside__top">
        <a className="look-outside__name" href="/" onClick={onLinkClick('/')}><Logo />{t('home.title')}</a>
        <nav className="look-outside__links" aria-label={t('public.navLabel')}>
          <a href="/privacy" data-testid="signin-privacy-link" onClick={onLinkClick('/privacy')}>{t('look.outside.privacy')}</a>
          <a href="/delete-account" onClick={onLinkClick('/delete-account')}>{t('look.outside.delete')}</a>
        </nav>
      </header>
      <main className={card ? 'look-outside__main' : 'look-outside__main look-outside__main--read'}>
        {card ? <BlankCard /> : null}
        {children}
      </main>
    </div>
  );
}
