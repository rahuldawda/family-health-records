// The words of an assay, as reports print them on a method line or in brackets behind a test's name. Shared by the name matching and the context rules; data only.
const METHOD_WORDS = 'chod|pap|pod|gpo|god|enzymatic|colou?rimetric|photometry|photometric|spectrophotometry|spectrophotometric|immunoturbidimetry|immunoturbidimetric|turbidimetry|turbidimetric|nephelometry|nephelometric|' +
  'hexokinase|urease|uricase|jaffe|ifcc|biuret|bcg|arsenazo|hplc|clia|eclia|elisa|immunoassay|chemiluminescence|electrochemiluminescence|potentiometry|potentiometric|ise|impedance|cytometry|westergren';
/** A word that only a method has. */
export const METHOD_ONLY = new RegExp(`^(?:${METHOD_WORDS})$`);
