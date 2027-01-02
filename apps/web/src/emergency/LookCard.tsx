import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { bloodGroupParts, callUrl, cardNeedsRoom, contactLine, keepDose, type EmergencyCardInput } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { cardSize } from '@fhr/ui';
import { Engraved } from '../look/Engraved.tsx';

/** A plus or minus as lines: as strong as the letters beside it, and never a hyphen that could be missed. */
function Sign({ sign }: { sign: '+' | '-' }) {
  return <svg className="ec-sign" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d={`M4 50H96${sign === '+' ? 'M50 4V96' : ''}`} /></svg>;
}

/** "Allergies, 8": from three entries on, the heading says how many there are. */
export function useCounted(): (heading: string, items: readonly string[]) => string {
  const { t } = useTranslation();
  return (heading, items) => (items.length > 2 ? t('look.card.count', { heading, count: items.length }) : heading);
}

/** The blood group, said once: the letters are drawn with a sign that can't be missed, hidden from screen readers, and the words say the same ("B positive"). */
export function useBlood(card: EmergencyCardInput): { drawn: ReactNode; words: string } {
  const { t } = useTranslation();
  const group = bloodGroupParts(card.bloodGroup);
  return {
    drawn: group ? <p className={group.letters.length > 1 ? 'ec-blood ec-blood--ab' : 'ec-blood'} aria-hidden="true">{group.letters}<Sign sign={group.sign} /></p> : null,
    words: group ? (group.sign === '+' ? t('look.card.positive', { group: group.letters }) : t('look.card.negative', { group: group.letters })) : (card.bloodGroup ?? t('emergency.notRecorded')),
  };
}

type Shape = 'wide' | 'tall' | 'long';

/**
 * The emergency card as an object (STORY-133; components.md section 6): the name, the blood group in the rosette, allergies and the contact. Wide on a laptop, tall on a phone; with more words than those have
 * room for, or with large text, the long one, which grows. Nothing is cut, scrolled inside or left out. Its room decides the shape, so it is measured.
 */
export function LookCard({ name, born, card, laptop }: { name: string; born: string | null; card: EmergencyCardInput; laptop: boolean }) {
  const { t } = useTranslation();
  const counted = useCounted();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number>(laptop ? cardSize.wide.width : cardSize.tall.width);
  // the text size and width at which a short card was seen not to hold its words
  const [tooSmall, setTooSmall] = useState<string | null>(null);
  const [text, setText] = useState(16);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const read = () => {
      const w = Math.floor(el.getBoundingClientRect().width);
      if (w > 0) setWidth(Math.min(w, cardSize.wide.width));
      setText(parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
    };
    read();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fixed: Shape = width >= cardSize.wide.width ? 'wide' : width <= 440 ? 'tall' : 'long';
  const at = `${fixed} ${width} ${text} ${name} ${JSON.stringify(card)}`;
  const shape: Shape = fixed === 'long' || text > 18 || width < 300 || tooSmall === at || cardNeedsRoom(name, card, fixed) ? 'long' : fixed;
  useLayoutEffect(() => {
    if (shape === 'long' || !box.current) return;
    // a word wider than our guess (another script, another font): the long card takes it
    const lines = [...box.current.querySelectorAll<HTMLElement>('[data-line]')];
    const wraps = lines.some((l) => { const r = document.createRange(); r.selectNodeContents(l); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1 || l.scrollWidth > l.clientWidth + 1; });
    if (wraps) setTooSmall(at);
  }, [shape, at]);

  const { drawn, words } = useBlood(card);
  const url = card.contact.phone ? callUrl(card.contact.phone) : null;
  const who = contactLine(card.contact);
  const call = card.contact.relationship ? t('emergency.callLabel', { name: card.contact.name, relationship: card.contact.relationship }) : t('emergency.call', { name: card.contact.name });

  const person = (
    <div className="ec-who">
      <h2 className="ec-name" data-testid="ec-title" data-line>{name}</h2>
      {born ? <p className="ec-k" data-testid="ec-born">{t('look.card.born', { date: formatDate(born) })}</p> : null}
    </div>
  );
  const blood = (
    <section className="ec-blood-part">
      <h3 className="ec-k">{t('emergency.bloodGroup')}</h3>
      {shape === 'long' ? null : drawn}
      <p className="ec-blood-words" data-testid="ec-blood-group">{words}</p>
    </section>
  );
  const allergies = (
    <section>
      <h3 className="ec-k">{counted(t('emergency.allergies'), card.allergies)}</h3>
      {card.allergies.length === 0 ? <p className="ec-display" data-testid="ec-allergies">{t('emergency.notRecorded')}</p>
        : <ul className="ec-display" data-testid="ec-allergies">{card.allergies.map((x, n) => <li key={`${n}-${x}`} data-line>{keepDose(x)}</li>)}</ul>}
    </section>
  );
  const contact = (
    <section>
      <h3 className="ec-k" data-testid="ec-contact">{t('emergency.contactHeading')}</h3>
      {who === '' && card.contact.phone === '' ? <p className="ec-display" data-testid="ec-contact-name">{t('emergency.notRecorded')}</p> : (
        <>
          <p data-testid="ec-contact-name" data-line>{who === '' ? t('emergency.notRecorded') : who}</p>
          <p className="ec-tel" data-testid="ec-contact-phone" data-line>
            {card.contact.phone === '' ? t('emergency.notRecorded') : laptop && url ? <a href={url} data-testid="ec-call" aria-label={`${call}, ${card.contact.phone}`}>{card.contact.phone}</a> : url ? <a href={url}>{card.contact.phone}</a> : card.contact.phone}
          </p>
        </>
      )}
    </section>
  );

  const h = shape === 'wide' ? cardSize.wide.height : cardSize.tall.height;
  const r = shape === 'wide' ? 190 : Math.min(154, width / 2 - 12);
  return (
    <div ref={box} className="ec-room">
      <article className={`ec-object ec-object--${shape}`} data-testid="ec-object" data-shape={shape} aria-label={t('look.card.label', { name })}>
        {shape === 'long' ? (
          <>
            <div className="ec-head">{person}<div className="ec-seal"><Engraved width={128} height={128} cx={64} cy={64} r={64} kind="seal" />{drawn}</div></div>
            {blood}{allergies}{contact}
          </>
        ) : (
          <>
            <Engraved width={width} height={h} cx={shape === 'wide' ? 252 : width / 2} cy={shape === 'wide' ? 286 : 240} r={r} kind="full" />
            {person}{blood}<div className="ec-rest">{allergies}{contact}</div>
          </>
        )}
      </article>
    </div>
  );
}
