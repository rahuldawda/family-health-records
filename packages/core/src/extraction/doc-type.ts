// S5-A8 (STORY-008 AC-1, AC-2): the nine document types and the suggested one. STUB: the signatures are final, the scoring comes next.
export const DOCUMENT_TYPES = [
  { key: 'lab_report', i18nKey: 'documentType.lab_report' },
  { key: 'prescription', i18nKey: 'documentType.prescription' },
  { key: 'imaging_report', i18nKey: 'documentType.imaging_report' },
  { key: 'discharge_summary', i18nKey: 'documentType.discharge_summary' },
  { key: 'consultation_note', i18nKey: 'documentType.consultation_note' },
  { key: 'vaccination', i18nKey: 'documentType.vaccination' },
  { key: 'bill', i18nKey: 'documentType.bill' },
  { key: 'insurance_policy', i18nKey: 'documentType.insurance_policy' },
  { key: 'other', i18nKey: 'documentType.other' },
] as const;
export type DocumentTypeKey = (typeof DOCUMENT_TYPES)[number]['key'];
/** `type` is null only when the suggester failed (the UI preselects nothing); `suggested` is false when nothing scored above the threshold (type is then 'other'). */
export interface TypeSuggestion { type: DocumentTypeKey | null; suggested: boolean }
export interface DocTypeConfig { minScore: number }

export function suggestDocumentType(_text: string, _config?: DocTypeConfig): TypeSuggestion {
  return { type: 'other', suggested: false };
}
