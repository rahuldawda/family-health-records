import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BLOOD_GROUPS, LIST_MAX_ITEMS, addTyped, emptyCard, foldTyped, whySaveStopped, type SaveStop, type EmergencyCardErrors, type CardField, type EmergencyCardInput, type ListKey, type Typed } from '@fhr/core';

/** The server's limits (security review of S5-B2): names and relationships 100 characters, a phone 20, 30 items to a list, each 200 characters. */
export const EC_LIMITS = { text: 100, phone: 20, items: LIST_MAX_ITEMS, item: 200 } as const;

export interface EditEmergencyCardProps {
  /** The saved card, or null when there is none. */
  card: EmergencyCardInput | null;
  /** Owner, caregiver, or a member on their own card. Anyone else gets the read-only card and no control. */
  canEdit: boolean;
  editing: boolean;
  /** What is typed so far; falls back to the saved card. */
  draft?: EmergencyCardInput;
  online: boolean;
  /** `unsure`: the save got no answer and the card could not be read back. */
  status: 'idle' | 'saving' | 'failed' | 'unsure';
  errors?: EmergencyCardErrors;
  /** The card was changed after the draft began: the notice and its choices stand at the top, and there is no ordinary Save. `card` is the newer card; `conflicts` the parts both changed. */
  changed?: { card: EmergencyCardInput | null; conflicts: CardField[] };
  onSeeNew?: () => void;
  onDiscardTyped?: () => void;
  onAdd: () => void;
  onEdit: () => void;
  onChange: (draft: EmergencyCardInput) => void;
  /** Text in the list boxes that is not added yet, kept by the host with the draft. */
  typing?: Typed;
  onTyping?: (typing: Typed) => void;
  /** Gets the card to save: the draft with anything typed in a list box and not yet added already added, so nothing typed is lost. */
  onSave: (card: EmergencyCardInput) => void;
  onCancel: () => void;
}

/** The page goes to the notice's title when it appears, and a screen reader reads it. One function for every render, so React calls it only when the title is first drawn. */
// after the page's own heading has taken focus, which it does when the screen appears
const focusTitle = (node: HTMLElement | null): void => { if (node) setTimeout(() => node.focus(), 0); };

/** For each reason: the field's label, the field (or the failure message) and the field's error. */
const REASONS: Record<SaveStop, { field: string; label?: string; message?: string }> = {
  bloodGroup: { field: 'ec-input-blood-group', label: 'label[for="ec-blood-group"]', message: 'ec-error-blood-group' },
  allergies: { field: 'ec-input-allergy', label: '#ec-label-allergy', message: 'ec-full-allergy' },
  conditions: { field: 'ec-input-condition', label: '#ec-label-condition', message: 'ec-full-condition' },
  medicines: { field: 'ec-input-medicine', label: '#ec-label-medicine', message: 'ec-full-medicine' },
  phone: { field: 'ec-input-contact-phone', label: 'label[for="ec-contact-phone"]', message: 'ec-error-phone' },
  contact: { field: 'ec-told', label: '#ec-told-question', message: 'ec-error-contact' },
  failed: { field: 'ec-save-failed' },
  unsure: { field: 'ec-save-unsure' },
};
/** Focus on the reason, scrolled so that label, field and message show; the field goes last, so it and its message win when all do not fit. */
function goTo(root: HTMLElement | null, why: SaveStop): void {
  const to = REASONS[why];
  const one = (id: string) => root?.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const field = one(to.field);
  field?.focus({ preventScroll: true });
  if (to.label) root?.querySelector(to.label)?.scrollIntoView?.({ block: 'nearest' });
  if (to.message) one(to.message)?.scrollIntoView?.({ block: 'nearest' });
  field?.scrollIntoView?.({ block: 'nearest' });
}

/** The emergency card (STORY-050): read-only for everyone, with an edit form (EC-3, a Standard screen: 56 px controls) for those who may edit. An empty field says "Not recorded". */
export function EditEmergencyCard(p: EditEmergencyCardProps) {
  const { t } = useTranslation();
  const [typing, setTypingState] = useState<Typed>(p.typing ?? { allergies: '', conditions: '', medicines: '' });
  const setTyping = (next: Typed) => { setTypingState(next); p.onTyping?.(next); };
  const [fullKey, setFullKey] = useState<ListKey | null>(null);
  const [undo, setUndo] = useState<{ key: ListKey; at: number; item: string } | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  // one more for every press of a Save button, so a press with the same problem goes to it again
  const [press, setPress] = useState(0);
  /** The press whose outcome is not shown yet, and the list box that stopped it. */
  const pressed = useRef<{ stuck: ListKey | null } | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  // one function for every render, so React calls it only when the title is first drawn
  const [setTitle] = useState(() => (node: HTMLHeadingElement | null) => { titleRef.current = node; focusTitle(node); });
  const rootRef = useRef<HTMLDivElement>(null);
  // After a change that removes the focused control (Remove, Undo), focus goes to a named control, never to the page body.
  useEffect(() => {
    if (focusId === null) return;
    rootRef.current?.querySelector<HTMLElement>(`[data-testid="${focusId}"]`)?.focus();
    setFocusId(null); // eslint-disable-line react-hooks/set-state-in-effect
  }, [focusId]);
  // A Save that did not save takes the person to the reason (EMERGENCY-FORM-END section 1).
  useEffect(() => {
    const was = pressed.current;
    if (!was || p.status === 'saving') return;
    const why = whySaveStopped(was.stuck, p.errors, p.status);
    if (why) { pressed.current = null; goTo(rootRef.current, why); }
    else if (p.changed) pressed.current = null; // the card changed again: the notice takes the person to itself
  }, [press, p.status, p.errors, p.changed]);
  const notRecorded = t('emergency.notRecorded');
  const KINDS = [
    { key: 'allergies', kind: 'allergy', heading: t('emergency.allergies'), add: t('emergency.addAllergy') },
    { key: 'conditions', kind: 'condition', heading: t('emergency.conditions'), add: t('emergency.addCondition') },
    { key: 'medicines', kind: 'medicine', heading: t('emergency.medicines'), add: t('emergency.addMedicine') },
  ] as const;

  if (p.editing && p.canEdit) {
    const d = p.draft ?? p.card ?? emptyCard();
    const saving = p.status === 'saving';
    const saveOff = !p.online || saving;
    const set = (patch: Partial<EmergencyCardInput>) => p.onChange({ ...d, ...patch });
    const setContact = (patch: Partial<EmergencyCardInput['contact']>) => p.onChange({ ...d, contact: { ...d.contact, ...patch } });
    const asked = d.contact.name.trim() === '' ? t('emergency.toldQuestionNobody') : t('emergency.toldQuestion', { name: d.contact.name.trim() });
    const add = (key: ListKey) => {
      const r = addTyped(d, key, typing[key]);
      if (r.full) { setFullKey(key); return; }
      if (r.added) { p.onChange(r.draft); setTyping({ ...typing, [key]: '' }); setFullKey(null); }
    };
    // Save adds what is typed first; if a list is full the text stays in its box, the list says why, and nothing is saved.
    const save = () => {
      if (saveOff) return;
      const r = foldTyped(d, typing);
      pressed.current = { stuck: r.stuck[0] ?? null };
      setPress((n) => n + 1);
      if (r.stuck.length > 0) { setFullKey(r.stuck[0]!); return; }
      setTyping(r.left); p.onChange(r.draft); p.onSave(r.draft);
    };
    /** The card as it is now changed: what it says is said before the button that writes over any of it. */
    const notice = ({ card: now, conflicts }: NonNullable<EditEmergencyCardProps['changed']>) => {
      const newer = now ?? emptyCard();
      const both = conflicts.length > 0;
      const names: Record<CardField, string> = { bloodGroup: t('emergency.bloodGroup'), allergies: t('emergency.allergies'), conditions: t('emergency.conditions'), medicines: t('emergency.medicines'), contact: t('emergency.changedContact') };
      const lines = (f: CardField): string[] => (f === 'bloodGroup' ? [newer.bloodGroup ?? ''] : f === 'contact' ? [newer.contact.name, newer.contact.relationship, newer.contact.phone] : newer[f]).filter((x) => x !== '');
      const failure = (
        <>
          {p.status === 'failed' ? <p className="banner banner-error" role="alert" tabIndex={-1} data-testid="ec-save-failed">{t('emergency.saveFailedNoEdit')}</p> : null}
          {p.status === 'unsure' ? <p className="banner" role="status" tabIndex={-1} data-testid="ec-save-unsure">{t('emergency.saveUnsureNoEdit')}</p> : null}
          {!p.online ? <p id="ec-offline-reason" className="note" role="status" data-testid="ec-offline">{t('emergency.offline')}</p> : null}
        </>
      );
      const see = (look: string) => <button type="button" className={`btn ${look} ec-button`} data-testid="ec-see-new" onClick={p.onSeeNew}>{t('emergency.changedSee')}</button>;
      const discard = <button type="button" className="btn btn-outlined ec-button" data-testid="ec-discard" onClick={p.onDiscardTyped}>{t('emergency.changedDiscard')}</button>;
      const described = (warning: string) => (!p.online ? `${warning} ec-offline-reason` : warning);
      return (
        <div data-testid="ec-changed" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          {/* drawn again for another newer card, so the page goes to it again */}
          <h2 key={JSON.stringify(newer)} className="block-title" tabIndex={-1} ref={setTitle}>{t('emergency.changedTitle')}</h2>
          <p>{t('emergency.changedBody')}</p>
          {both ? (
            <>
              {see('btn-primary')}
              {discard}
              <p id="ec-replace-warn"><span aria-hidden="true">{t('common.iconError')} </span>{t('emergency.changedBothWarn')}</p>
              {conflicts.map((f) => (
                <section key={f} data-testid={`ec-changed-${f}`} style={{ background: 'var(--color-surface-container)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4)', marginInline: 'calc(var(--space-1) - var(--space-4))', overflowWrap: 'anywhere' }}>
                  <h3 className="ec-label">{t('emergency.changedNowField', { field: names[f] })}</h3>
                  {(lines(f).length > 0 ? lines(f) : [notRecorded]).map((x, n) => <p key={`${n}-${x}`} className={f === 'contact' && x === newer.contact.phone ? 'ec-number' : undefined}>{x}</p>)}
                </section>
              ))}
              {failure}
              <button type="button" className="btn btn-outlined btn-danger ec-button" data-testid="ec-save-over" aria-disabled={saveOff ? true : undefined} aria-describedby={described('ec-replace-warn')} onClick={save}>
                {saving ? null : <span aria-hidden="true">{t('common.iconError')} </span>}{saving ? t('emergency.saving') : t('emergency.changedReplace')}
              </button>
            </>
          ) : (
            <>
              {failure}
              <p id="ec-keep-warn">{t('emergency.changedKeepWarn')}</p>
              <button type="button" className="btn btn-primary ec-button" data-testid="ec-save-mine" aria-disabled={saveOff ? true : undefined} aria-describedby={described('ec-keep-warn')} onClick={save}>{saving ? t('emergency.saving') : t('emergency.changedSave')}</button>
              {see('btn-outlined')}
              {discard}
            </>
          )}
        </div>
      );
    };
    return (
      <div ref={rootRef}>
        <form className="ec-form" data-testid="ec-form" aria-busy={saving} onSubmit={(e) => { e.preventDefault(); if (!p.changed) save(); }}>
          {p.changed ? notice(p.changed) : null}
          <div className="ec-field">
            <label htmlFor="ec-blood-group" className="ec-label">{t('emergency.bloodGroup')}</label>
            <select id="ec-blood-group" className="ec-select" data-testid="ec-input-blood-group" value={d.bloodGroup ?? ''} aria-invalid={p.errors?.bloodGroup ? true : undefined} aria-describedby={p.errors?.bloodGroup ? 'ec-error-blood-group' : undefined}
              onChange={(e) => set({ bloodGroup: e.target.value === '' ? null : (e.target.value as EmergencyCardInput['bloodGroup']) })}>
              <option value="">{notRecorded}</option>
              {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
            {p.errors?.bloodGroup ? <p id="ec-error-blood-group" className="error-text" data-testid="ec-error-blood-group">{t('emergency.errorBloodGroup')}</p> : null}
          </div>
          {KINDS.map((k) => {
            const full = d[k.key].length >= EC_LIMITS.items;
            const fullId = `ec-full-${k.kind}`;
            return (
              <div className="ec-field" key={k.key}>
                <h2 className="ec-label" id={`ec-label-${k.kind}`}>{k.heading}</h2>
                {k.kind === 'medicine' ? <p className="note" id="ec-hint-medicine">{t('emergency.medicineHint')}</p> : null}
                <ul className="ec-items">
                  {d[k.key].map((item, n) => (
                    <li key={`${n}-${item}`} className="ec-item">
                      <span>{item}</span>
                      <button type="button" className="btn btn-text ec-button ec-remove" data-testid={`ec-remove-${k.kind}-${n}`} aria-label={t('emergency.removeItem', { item })}
                        onClick={() => { set({ [k.key]: d[k.key].filter((_, i) => i !== n) }); setUndo({ key: k.key, at: n, item }); setFocusId(n > 0 ? `ec-remove-${k.kind}-${n - 1}` : `ec-input-${k.kind}`); }}>{t('emergency.remove')}</button>
                    </li>
                  ))}
                </ul>
                {undo && undo.key === k.key ? (
                  <p className="snackbar-inline" role="status" data-testid={`ec-undo-${k.kind}`}>
                    <span>{t('emergency.removed', { item: undo.item })}</span>
                    <button type="button" className="btn btn-text ec-button" data-testid={`ec-undo-button-${k.kind}`}
                      onClick={() => { const list = [...d[k.key]]; const at = Math.min(undo.at, list.length); list.splice(at, 0, undo.item); set({ [k.key]: list }); setUndo(null); setFocusId(`ec-remove-${k.kind}-${at}`); }}>{t('common.undo')}</button>
                  </p>
                ) : null}
                <input id={`ec-input-${k.kind}`} className="ec-input" data-testid={`ec-input-${k.kind}`} type="text" maxLength={EC_LIMITS.item} autoComplete="off" aria-labelledby={`ec-label-${k.kind}`} aria-describedby={[k.kind === 'medicine' ? 'ec-hint-medicine' : null, fullKey === k.key || full ? fullId : null].filter(Boolean).join(' ') || undefined} value={typing[k.key]} aria-invalid={fullKey === k.key && typing[k.key].trim() !== '' ? true : undefined}
                  onChange={(e) => setTyping({ ...typing, [k.key]: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(k.key); } }} />
                {fullKey === k.key || full ? <p id={fullId} className="note" role="status" data-testid={fullId}>{t('emergency.listFull', { count: EC_LIMITS.items })}</p> : null}
                <button type="button" className="btn btn-outlined ec-button" data-testid={`ec-add-${k.kind}`} aria-disabled={full ? true : undefined} aria-describedby={full ? fullId : undefined} onClick={() => { if (!full) add(k.key); }}>{k.add}</button>
              </div>
            );
          })}
          <fieldset className="ec-field ec-contact">
            <legend className="ec-label">{t('emergency.contactLabel')}</legend>
            <label htmlFor="ec-contact-name" className="ec-label">{t('emergency.contactName')}</label>
            <input id="ec-contact-name" className="ec-input" data-testid="ec-input-contact-name" type="text" maxLength={EC_LIMITS.text} autoComplete="off" value={d.contact.name} onChange={(e) => setContact({ name: e.target.value })} />
            <label htmlFor="ec-contact-relationship" className="ec-label">{t('emergency.relationship')}</label>
            <input id="ec-contact-relationship" className="ec-input" data-testid="ec-input-contact-relationship" type="text" maxLength={EC_LIMITS.text} autoComplete="off" value={d.contact.relationship} onChange={(e) => setContact({ relationship: e.target.value })} />
            <label htmlFor="ec-contact-phone" className="ec-label">{t('emergency.phone')}</label>
            <input id="ec-contact-phone" className="ec-input" data-testid="ec-input-contact-phone" type="tel" maxLength={EC_LIMITS.phone} autoComplete="off" value={d.contact.phone} aria-invalid={p.errors?.phone ? true : undefined} aria-describedby={p.errors?.phone ? 'ec-error-phone' : undefined} onChange={(e) => setContact({ phone: e.target.value })} />
            {p.errors?.phone ? <p id="ec-error-phone" className="error-text" data-testid="ec-error-phone">{t('emergency.errorPhone')}</p> : null}
            <p className="note" data-testid="ec-c7-body">{t('emergency.webC7Body')}</p>
            <p className="ec-label" id="ec-told-question">{asked}</p>
            <label className="check-row" htmlFor="ec-told">
              <input id="ec-told" type="checkbox" data-testid="ec-told" aria-invalid={p.errors?.contact ? true : undefined} aria-describedby={p.errors?.contact ? 'ec-told-question ec-error-contact' : 'ec-told-question'} checked={d.contact.told} onChange={(e) => setContact({ told: e.target.checked })} />
              <span>{t('emergency.told')}</span>
            </label>
            {p.errors?.contact ? <p id="ec-error-contact" className="error-text" role="alert" data-testid="ec-error-contact">{t('emergency.errorContact')}</p> : null}
            <p className="note">{t('emergency.c7Visible')}</p>
            <p className="note">{t('emergency.c7Removal')}</p>
          </fieldset>
          {p.status === 'failed' && !p.changed ? <p className="banner banner-error" role="alert" tabIndex={-1} data-testid="ec-save-failed">{t('emergency.saveFailed')}</p> : null}
          {p.status === 'unsure' && !p.changed ? <p className="banner" role="status" tabIndex={-1} data-testid="ec-save-unsure">{t('emergency.saveUnsure')}</p> : null}
          {!p.online && !p.changed ? <p id="ec-offline-reason" className="note" role="status" data-testid="ec-offline">{t('emergency.offline')}</p> : null}
          {p.changed ? null : <button type="submit" className="btn btn-primary ec-button" data-testid="ec-save" aria-disabled={saveOff ? true : undefined} aria-describedby={!p.online ? 'ec-offline-reason' : undefined}>{saving ? t('emergency.saving') : t('emergency.save')}</button>}
          {/* the end of the form under the notice: a way to the Save, never a replacing of someone else's words away from them (section 2) */}
          {p.changed && p.changed.conflicts.length === 0 ? (
            <div className="ec-end">
              <p id="ec-keep-warn-end">{t('emergency.changedKeepWarn')}</p>
              <button type="button" className="btn btn-outlined ec-button" data-testid="ec-save-end" aria-disabled={saveOff ? true : undefined} aria-describedby={p.online ? 'ec-keep-warn-end' : 'ec-keep-warn-end ec-offline-end'} onClick={save}>{saving ? t('emergency.saving') : t('emergency.changedSave')}</button>
              {!p.online ? <p id="ec-offline-end" className="note" data-testid="ec-offline-end">{t('emergency.offline')}</p> : null}
            </div>
          ) : null}
          {p.changed && p.changed.conflicts.length > 0 ? (
            <button type="button" className="btn btn-outlined ec-button" data-testid="ec-to-choices" onClick={() => { titleRef.current?.focus(); titleRef.current?.scrollIntoView?.({ block: 'start' }); }}>{t('emergency.toChoices')}</button>
          ) : null}
          <button type="button" className="btn btn-outlined ec-button" data-testid="ec-cancel" onClick={p.onCancel}>{t('common.cancel')}</button>
        </form>
      </div>
    );
  }

  if (!p.card) {
    return (
      <section className="ec-card">
        <p data-testid="ec-empty">{t('emergency.empty')}</p>
        {p.canEdit ? <button type="button" className="btn btn-primary ec-button" data-testid="ec-add" aria-label={t('emergency.addCard')} onClick={p.onAdd}>{t('emergency.add')}</button> : null}
      </section>
    );
  }
  const c = p.card;
  const one = (label: string, id: string, value: string) => (
    <div className="ec-field"><h2 className="ec-label">{label}</h2><p data-testid={id}>{value === '' ? notRecorded : value}</p></div>
  );
  const list = (key: ListKey, label: string, id: string) => (
    <div className="ec-field">
      <h2 className="ec-label">{label}</h2>
      {c[key].length === 0 ? <p data-testid={id}>{notRecorded}</p> : <ul data-testid={id}>{c[key].map((x, n) => <li key={`${n}-${x}`}>{x}</li>)}</ul>}
    </div>
  );
  return (
    <section className="ec-card">
      {one(t('emergency.bloodGroup'), 'ec-blood-group', c.bloodGroup ?? '')}
      {list('allergies', t('emergency.allergies'), 'ec-allergies')}
      {list('conditions', t('emergency.conditions'), 'ec-conditions')}
      {list('medicines', t('emergency.medicines'), 'ec-medicines')}
      <h2 className="ec-label"><span data-testid="ec-contact">{t('emergency.contactLabel')}</span></h2>
      {one(t('emergency.contactName'), 'ec-contact-name', c.contact.name)}
      {one(t('emergency.relationship'), 'ec-contact-relationship', c.contact.relationship)}
      {one(t('emergency.phone'), 'ec-contact-phone', c.contact.phone)}
      {p.canEdit ? <button type="button" className="btn btn-outlined ec-button" data-testid="ec-edit" onClick={p.onEdit}>{t('emergency.edit')}</button> : null}
    </section>
  );
}
