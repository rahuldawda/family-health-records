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

/** Keys that the pure code of `@fhr/core` (insights/added-by.ts, insights/activity-reports.ts) asks a translate function for. Listed here so the key checker sees them as used; the apps pass their own translate function. */
export const CORE_REPORT_KEYS: readonly string[] = [
  t('reports.addedBy.line'), t('reports.addedBy.you'), t('reports.addedBy.former'),
  t('reports.activity.aReport'), t('reports.activity.upload'), t('reports.activity.view'), t('reports.activity.edit'), t('reports.activity.confirm'),
  t('reports.activity.delete'), t('reports.activity.restore'), t('reports.activity.purge'),
];
