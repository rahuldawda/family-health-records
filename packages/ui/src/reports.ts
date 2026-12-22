// The words of the nine report types, shared by both apps (Reports list, report screen, Activity). `t` is only a key marker (it returns the key), so the key checker sees
// each key as used; the apps translate the key with their own i18n instance. The type keys are the ones of the `documents.doc_type` check constraint.
const t = (key: string): string => key;

export const REPORT_TYPE_WORD_KEY = {
  lab_report: t('reports.type.lab_report'), prescription: t('reports.type.prescription'), imaging_report: t('reports.type.imaging_report'),
  discharge_summary: t('reports.type.discharge_summary'), consultation_note: t('reports.type.consultation_note'), vaccination: t('reports.type.vaccination'),
  bill: t('reports.type.bill'), insurance_policy: t('reports.type.insurance_policy'), other: t('reports.type.other'),
} as const;
export type ReportTypeKeyOfUi = keyof typeof REPORT_TYPE_WORD_KEY;

/** The phrase with its article ("a lab report"), for the Activity sentences. */
export const REPORT_TYPE_PHRASE_KEY: Record<ReportTypeKeyOfUi, string> = {
  lab_report: t('reports.activity.type.lab_report'), prescription: t('reports.activity.type.prescription'), imaging_report: t('reports.activity.type.imaging_report'),
  discharge_summary: t('reports.activity.type.discharge_summary'), consultation_note: t('reports.activity.type.consultation_note'), vaccination: t('reports.activity.type.vaccination'),
  bill: t('reports.activity.type.bill'), insurance_policy: t('reports.activity.type.insurance_policy'), other: t('reports.activity.type.other'),
};

/** The Activity sentence of each report action (the type phrase carries its article; the person is the name or "someone"). */
export const REPORT_A_REPORT_KEY = t('reports.activity.aReport');
export const REPORT_SENTENCE_KEY = {
  upload: t('reports.activity.upload'), view: t('reports.activity.view'), edit: t('reports.activity.edit'), confirm: t('reports.activity.confirm'),
  delete: t('reports.activity.delete'), restore: t('reports.activity.restore'), purge: t('reports.activity.purge'),
} as const;
