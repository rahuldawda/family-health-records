import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BLOOD_GROUPS, emptyCard, type EmergencyCardErrors, type EmergencyCardInput } from '@fhr/core';

/** The server's limits (security review of S5-B2): names and relationships 100 characters, a phone 20, 30 items to a list, each 200 characters. */
export const EC_LIMITS = { text: 100, phone: 20, items: 30, item: 200 } as const;

export interface EditEmergencyCardProps {
  /** The saved card, or null when there is none. */
  card: EmergencyCardInput | null;
  /** Owner, caregiver, or a member on their own card. Anyone else gets the read-only card and no control. */
  canEdit: boolean;
  editing: boolean;
  /** What is typed so far; falls back to the saved card. */
  draft?: EmergencyCardInput;
  online: boolean;
  status: 'idle' | 'saving' | 'failed';
  errors?: EmergencyCardErrors;
  onAdd: () => void;
  onEdit: () => void;
  onChange: (draft: EmergencyCardInput) => void;
  onSave: () => void;
  onCancel: () => void;
}

type ListKey = 'allergies' | 'conditions' | 'medicines';

/** The emergency card (STORY-050): read-only for everyone, with an edit form (EC-3, a Standard screen: 56 px controls) for those who may edit. An empty field says "Not recorded". */
export function EditEmergencyCard(p: EditEmergencyCardProps) {
  const { t } = useTranslation();
  const [typing, setTyping] = useState<Record<ListKey, string>>({ allergies: '', conditions: '', medicines: '' });
  const [undo, setUndo] = useState<{ key: ListKey; at: number; item: string } | null>(null);
  const notRecorded = t('emergency.notRecorded');
  const KINDS = [
    { key: 'allergies', kind: 'allergy', heading: t('emergency.allergies'), add: t('emergency.addAllergy'), fresh: t('emergency.newAllergy') },
    { key: 'conditions', kind: 'condition', heading: t('emergency.conditions'), add: t('emergency.addCondition'), fresh: t('emergency.newCondition') },
    { key: 'medicines', kind: 'medicine', heading: t('emergency.medicines'), add: t('emergency.addMedicine'), fresh: t('emergency.newMedicine') },
  ] as const;

  if (p.editing && p.canEdit) {
    const d = p.draft ?? p.card ?? emptyCard();
    const saving = p.status === 'saving';
    const saveOff = !p.online || saving;
    const set = (patch: Partial<EmergencyCardInput>) => p.onChange({ ...d, ...patch });
    const setContact = (patch: Partial<EmergencyCardInput['contact']>) => p.onChange({ ...d, contact: { ...d.contact, ...patch } });
    const asked = d.contact.name.trim() === '' ? t('emergency.toldQuestionNobody') : t('emergency.toldQuestion', { name: d.contact.name.trim() });
    return (
      <form className="ec-form" data-testid="ec-form" aria-busy={saving} onSubmit={(e) => { e.preventDefault(); if (!saveOff) p.onSave(); }}>
        <div className="ec-field">
          <label htmlFor="ec-blood-group" className="ec-label">{t('emergency.bloodGroup')}</label>
          <select id="ec-blood-group" className="ec-select" data-testid="ec-input-blood-group" value={d.bloodGroup ?? ''} aria-invalid={p.errors?.bloodGroup ? true : undefined} aria-describedby={p.errors?.bloodGroup ? 'ec-error-blood-group' : undefined}
            onChange={(e) => set({ bloodGroup: e.target.value === '' ? null : (e.target.value as EmergencyCardInput['bloodGroup']) })}>
            <option value="">{notRecorded}</option>
            {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
          {p.errors?.bloodGroup ? <p id="ec-error-blood-group" className="error-text" data-testid="ec-error-blood-group">{t('emergency.errorBloodGroup')}</p> : null}
        </div>
        {KINDS.map((k) => (
          <div className="ec-field" key={k.key}>
            <p className="ec-label" id={`ec-label-${k.kind}`}>{k.heading}</p>
            {k.kind === 'medicine' ? <p className="note" id="ec-hint-medicine">{t('emergency.medicineHint')}</p> : null}
            <ul className="ec-items">
              {d[k.key].map((item, n) => (
                <li key={`${n}-${item}`} className="ec-item">
                  <span>{item}</span>
                  <button type="button" className="btn btn-text ec-button ec-remove" data-testid={`ec-remove-${k.kind}-${n}`} aria-label={t('emergency.removeItem', { item })}
                    onClick={() => { set({ [k.key]: d[k.key].filter((_, i) => i !== n) }); setUndo({ key: k.key, at: n, item }); }}>{t('emergency.remove')}</button>
                </li>
              ))}
            </ul>
            <input id={`ec-input-${k.kind}`} className="ec-input" data-testid={`ec-input-${k.kind}`} type="text" maxLength={EC_LIMITS.item} aria-label={k.fresh} aria-describedby={k.kind === 'medicine' ? 'ec-hint-medicine' : undefined} value={typing[k.key]} onChange={(e) => setTyping({ ...typing, [k.key]: e.target.value })} />
            {d[k.key].length >= EC_LIMITS.items ? <p className="note" role="status" data-testid={`ec-full-${k.kind}`}>{t('emergency.listFull', { count: EC_LIMITS.items })}</p> : null}
            <button type="button" className="btn btn-outlined ec-button" data-testid={`ec-add-${k.kind}`} disabled={d[k.key].length >= EC_LIMITS.items} onClick={() => { const v = typing[k.key].trim(); if (v === '') return; set({ [k.key]: [...d[k.key], v] }); setTyping({ ...typing, [k.key]: '' }); }}>{k.add}</button>
          </div>
        ))}
        {undo ? (
          <p className="snackbar-inline" role="status" data-testid="ec-undo">
            <span>{t('emergency.removed', { item: undo.item })}</span>
            <button type="button" className="btn btn-text ec-button" data-testid="ec-undo-button" onClick={() => { const list = [...d[undo.key]]; list.splice(Math.min(undo.at, list.length), 0, undo.item); set({ [undo.key]: list }); setUndo(null); }}>{t('common.undo')}</button>
          </p>
        ) : null}
        <fieldset className="ec-field ec-contact">
          <legend className="ec-label">{t('emergency.contactLabel')}</legend>
          <label htmlFor="ec-contact-name" className="ec-label">{t('emergency.contactName')}</label>
          <input id="ec-contact-name" className="ec-input" data-testid="ec-input-contact-name" type="text" maxLength={EC_LIMITS.text} autoComplete="off" value={d.contact.name} onChange={(e) => setContact({ name: e.target.value })} />
          <label htmlFor="ec-contact-relationship" className="ec-label">{t('emergency.relationship')}</label>
          <input id="ec-contact-relationship" className="ec-input" data-testid="ec-input-contact-relationship" type="text" maxLength={EC_LIMITS.text} autoComplete="off" value={d.contact.relationship} onChange={(e) => setContact({ relationship: e.target.value })} />
          <label htmlFor="ec-contact-phone" className="ec-label">{t('emergency.phone')}</label>
          <input id="ec-contact-phone" className="ec-input" data-testid="ec-input-contact-phone" type="tel" maxLength={EC_LIMITS.phone} autoComplete="off" value={d.contact.phone} aria-invalid={p.errors?.phone ? true : undefined} aria-describedby={p.errors?.phone ? 'ec-error-phone' : undefined} onChange={(e) => setContact({ phone: e.target.value })} />
          {p.errors?.phone ? <p id="ec-error-phone" className="error-text" data-testid="ec-error-phone">{t('emergency.errorPhone')}</p> : null}
          <p className="ec-label" id="ec-told-question">{asked}</p>
          <label className="check-row" htmlFor="ec-told">
            <input id="ec-told" type="checkbox" data-testid="ec-told" aria-describedby="ec-told-question" checked={d.contact.told} onChange={(e) => setContact({ told: e.target.checked })} />
            <span>{t('emergency.told')}</span>
          </label>
          {p.errors?.contact ? <p className="error-text" role="alert" data-testid="ec-error-contact">{t('emergency.errorContact')}</p> : null}
          <p className="note">{t('emergency.c7Visible')}</p>
          <p className="note">{t('emergency.c7Removal')}</p>
        </fieldset>
        {!p.online ? <p className="note" role="status" data-testid="ec-offline">{t('emergency.offline')}</p> : null}
        {p.status === 'failed' ? <p className="banner banner-error" role="alert" data-testid="ec-save-failed">{t('emergency.saveFailed')}</p> : null}
        <button type="submit" className="btn btn-primary ec-button" data-testid="ec-save" disabled={saveOff}>{saving ? t('emergency.saving') : t('emergency.save')}</button>
        <button type="button" className="btn btn-outlined ec-button" data-testid="ec-cancel" onClick={p.onCancel}>{t('common.cancel')}</button>
      </form>
    );
  }

  if (!p.card) {
    return (
      <section className="ec-card">
        <p data-testid="ec-empty">{t('emergency.empty')}</p>
        {p.canEdit ? <button type="button" className="btn btn-primary ec-button" data-testid="ec-add" onClick={p.onAdd}>{t('emergency.add')}</button> : null}
      </section>
    );
  }
  const c = p.card;
  const one = (label: string, id: string, value: string) => (
    <div className="ec-field"><p className="ec-label">{label}</p><p data-testid={id}>{value === '' ? notRecorded : value}</p></div>
  );
  const list = (key: ListKey, label: string, id: string) => (
    <div className="ec-field">
      <p className="ec-label">{label}</p>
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
