import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Notice } from './look/Notice.tsx';
import type { RoleWord } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { roleNameKey } from '@fhr/ui';
import type { FamilyPerson, FamilyScreenProps } from './FamilyScreen.tsx';
import { PageTitle } from './Heading.tsx';
import { Icon } from './look/Icon.tsx';
import { PersonWayRows } from './look/PersonWays.tsx';
import { initials } from './look/initials.ts';
import { PageTop } from './look/PageTop.tsx';
import { useRows } from './look/useRows.ts';
import { navigate } from './router.ts';

export interface LaptopPerson extends FamilyPerson { relationship?: string; born?: string; role?: RoleWord }

/** The person who was chosen last, so that Back from their page finds them chosen again. An id in memory only. */
let last: string | null = null;

/** Keeps the spoken age and the one on the screen apart where a browser reads both as one text (WebKit: "Age 5151"). */
const GAP = '\u00a0';

/** Family on a laptop (STORY-133; components.md section 9): the people as a list, and the chosen one beside it with the ways to their results, reports and emergency card. Controls a role may not use are not drawn, as in FamilyScreen. */
export function LaptopFamily(p: Omit<FamilyScreenProps, 'people' | 'onBack'> & { people: LaptopPerson[]; /** A list alone, each person the way to their page; your own circle leads to Settings. */ phone?: boolean | undefined; /** Goes to this person's results or reports. */ onShow: (id: string, what: 'home' | 'reports' | 'emergency') => void }) {
  const { t } = useTranslation();
  const online = p.online ?? true;
  const people = [...p.people.filter((x) => x.isYou), ...p.people.filter((x) => !x.isYou)];
  const owner = p.role === 'owner';
  const canAdd = owner || p.role === 'caregiver';
  const [picked, setPicked] = useState<string | null>(last);
  const chosen = people.find((x) => x.id === picked) ?? people[0];
  const choose = (id: string) => { last = id; setPicked(id); };
  const root = useRef<HTMLDivElement>(null);
  const onKeyDown = useRows(root, choose);
  useEffect(() => { if (last) root.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' }); }, []);
  const act = (fn: () => void) => () => { if (online) fn(); };
  const rel = (x: LaptopPerson) => (x.relationship ? { parent: t('family.add.rel.parent'), spouse_or_partner: t('family.add.rel.spouse_or_partner'), child: t('family.add.rel.child'), sibling: t('family.add.rel.sibling'), grandparent: t('family.add.rel.grandparent'), other: t('family.add.rel.other') }[x.relationship] ?? '' : '');
  const state = (x: LaptopPerson) => (x.withdrawn ? t('family.withdraw.chip') : x.waiting ? t('family.list.waiting') : x.role ? t(roleNameKey[x.role]) : x.hasSignIn ? '' : t('family.list.noPhone'));
  const actions = (
    <>
      {canAdd ? <button type="button" className="look-button look-button--text" data-testid="family-add" aria-disabled={!online || undefined} onClick={act(p.onAdd)}><Icon name="plus" />{t('family.list.add')}</button> : null}
      {owner ? <button type="button" className="look-button look-button--line" data-testid="family-invite" aria-disabled={!online || undefined} onClick={act(p.onInvite)}>{t('family.list.invite')}</button> : null}
    </>
  );
  // a withdrawn or waiting person has no results to go to; their page says what is so
  const shown = chosen && !chosen.withdrawn && !chosen.waiting;
  const more = owner ? (
    <ul className="look-lines look-family__more">
      <li><button type="button" className="look-line-row" data-testid="family-roles" onClick={p.onRoles}><span>{t('family.list.roles')}</span><Icon name="chevron-right" small /></button></li>
      {p.leaveRequests ? <li><button type="button" className="look-line-row" data-testid="family-requests" onClick={p.onRequests}><span>{p.leaveRequests === 'unknown' ? t('family.list.leaveRequests.label') : t('family.list.leaveRequests.withCount', { n: p.leaveRequests })}</span><Icon name="chevron-right" small /></button></li> : null}
    </ul>
  ) : <p className="look-family__more"><button type="button" className="look-button look-button--text look-button--start" data-testid="family-leave" onClick={p.onLeave}>{t('family.list.leave.label')}</button></p>;
  const face = (x: LaptopPerson) => (
    <>
      <span className="look-initials" aria-hidden="true">{initials(x.name)}</span>
      <span className="look-person__name">{x.name}{x.isYou ? <span className="look-person__you"> {t('family.list.you')}</span> : null}</span>
      <span className="look-person__about">
        <span className="look-person__rel">{rel(x)}</span>
        <span className="look-person__age"><span className="visually-hidden">{t('family.list.age', { age: x.age })}{GAP}</span><span aria-hidden="true">{x.age}</span></span>
      </span>
      <span className="look-person__state" data-testid={x.waiting && !x.withdrawn ? `family-waiting-${x.id}` : undefined}>{state(x)}</span>
    </>
  );
  const notices = (
    <>
      {p.leaveDeclined ? <Notice live="status" testId="leave-declined">{t('family.leave.declined')}</Notice> : null}
      {people.length === 1 ? <p className="look-none" data-testid="family-empty">{t('family.list.empty')}</p> : null}
      {!online && canAdd ? <p className="look-note look-note--ink2">{t('family.needsConnection')}</p> : null}
    </>
  );
  if (p.phone) {
    const you = people.find((x) => x.isYou);
    return (
      <>
        <PageTop heading={<PageTitle testId="family-title" className="look-top__title look-top__title--large">{t('family.list.title')}</PageTitle>} actions={you ? <button type="button" className="look-avatar" data-testid="family-settings" onClick={() => navigate('/settings')}><span className="look-initials" aria-hidden="true">{initials(you.name)}</span><span className="visually-hidden">{t('home.settings')}</span></button> : null} />
        <main className="look-page">
          {notices}
          <ul className="look-people">
            {people.map((x) => <li key={x.id}><a className="look-row look-person" href={`/family/person/${x.id}`} data-testid={`family-person-${x.id}`} onClick={(e) => { e.preventDefault(); p.onOpenPerson(x.id); }}>{face(x)}</a>{owner && x.waiting ? <button type="button" className="look-button look-button--fill" data-testid={`family-approve-${x.id}`} onClick={() => p.onApprove(x.id)}>{t('family.child.approve')}</button> : null}</li>)}
          </ul>
          {more}
          <div className="look-family__acts">{actions}</div>
        </main>
      </>
    );
  }
  return (
    <>
      <PageTop heading={<PageTitle testId="family-title" className="look-top__title">{t('family.list.title')}</PageTitle>} actions={actions} />
      <main className="look-page">
        {notices}
        <div className="look-family">
          <div>
            <div ref={root} role="listbox" aria-label={t('family.list.title')} onKeyDown={onKeyDown}>
              {people.map((x) => (
                <div key={x.id} className="look-row look-person" role="option" aria-selected={x === chosen} tabIndex={x === chosen ? 0 : -1} data-code={x.id} data-testid={`family-person-${x.id}`} onClick={() => choose(x.id)}>
                  {face(x)}
                </div>
              ))}
            </div>
            {more}
          </div>
          {chosen ? (
            <aside className="look-surface look-family__one" aria-labelledby="look-family-name" data-testid="family-chosen">
              <h2 id="look-family-name">{chosen.name}</h2>
              <p>{chosen.born ? t('look.family.born', { date: formatDate(chosen.born), age: chosen.age }) : t('family.list.age', { age: chosen.age })}</p>
              {chosen.withdrawn || chosen.waiting ? <p>{state(chosen)}</p> : null}
              <ul className="look-lines">
                {shown ? <PersonWayRows onShow={(what) => p.onShow(chosen!.id, what)} /> : null}
              </ul>
              <div className="look-family__acts">
                {owner && chosen.waiting ? <button type="button" className="look-button look-button--fill" data-testid={`family-approve-${chosen.id}`} onClick={() => p.onApprove(chosen.id)}>{t('family.child.approve')}</button> : null}
                <button type="button" className="look-button look-button--text look-button--start" data-testid="family-open-person" onClick={() => p.onOpenPerson(chosen.id)}>{t('nav.more')}</button>
              </div>
            </aside>
          ) : null}
        </div>
      </main>
    </>
  );
}
