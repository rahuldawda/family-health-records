// Usage: node validate.mjs [reportsDir]
// Validates every expected.json against the documented schema and cross-checks files.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || path.join(here, '..', 'reports'));
const SOURCE = { digital_pdf: ['report.pdf'], scanned_pdf: ['report.pdf'], image: ['report.png', 'report.jpg'] };
const KINDS = ['values', 'summary_with_values', 'summary', 'graph', 'blank', 'cover', 'disclaimer', 'other'];
const KEEP_KINDS_WITH_VALUES = ['values', 'summary_with_values', 'graph'];
const DOC_TYPES = ['lab_report', 'prescription', 'imaging_report', 'discharge_summary', 'consultation_note', 'vaccination', 'bill', 'insurance_policy', 'other'];
const CODES = 'CHOL_TOTAL TG HDL_C LDL_C VLDL_C HGB RBC WBC PLT HCT MCV NEUT_PCT LYMPH_PCT BILI_TOTAL BILI_DIRECT AST ALT ALP PROTEIN_TOTAL ALBUMIN CREAT UREA URIC_ACID TSH T3_TOTAL T4_TOTAL FT3 FT4 GLU_FASTING GLU_PP HBA1C VITD_25OH VITB12 NA K CL URINE_PH URINE_PROTEIN URINE_GLUCOSE URINE_PUS_CELLS'.split(' ');
const EXTRA = ['VITD2_25OH', 'VITD3_25OH', 'NON_HDL_C', 'GLU_RANDOM', 'BUN'];
const docTypes = {}, errors = [], seenCodes = new Set(), tagCount = {};
let n = 0, nv = 0;

function pdfHasText(buf) {
  const s = buf.toString('latin1');
  if (/ Tj\b/.test(s)) return true;
  let i = 0;
  while ((i = s.indexOf('stream', i)) >= 0) {
    const start = s[i + 6] === '\r' ? i + 8 : i + 7, end = s.indexOf('endstream', start);
    if (end < 0) break;
    try { if (/ Tj\b/.test(zlib.inflateSync(buf.subarray(start, end)).toString('latin1'))) return true; } catch { /* not flate (e.g. JPEG) */ }
    i = end + 9;
  }
  return false;
}
const err = (id, m) => errors.push(`${id}: ${m}`);
const isStr = (x) => typeof x === 'string';
const isNumOrNull = (x) => x === null || (typeof x === 'number' && Number.isFinite(x));

for (const id of fs.readdirSync(root).sort()) {
  const dir = path.join(root, id);
  if (!fs.statSync(dir).isDirectory()) continue;
  n++;
  let e;
  try { e = JSON.parse(fs.readFileSync(path.join(dir, 'expected.json'), 'utf8')); } catch (x) { err(id, `expected.json unreadable: ${x.message}`); continue; }
  const top = ['fixture_id', 'synthetic', 'description', 'layout_tags', 'source_type', 'document', 'pages', 'expected_removed_pages', 'values', 'must_not_merge'];
  for (const k of Object.keys(e)) if (!top.includes(k)) err(id, `unknown key ${k}`);
  if (e.synthetic !== true) err(id, 'synthetic must be true');
  if (e.fixture_id !== id) err(id, 'fixture_id does not match directory');
  if (!isStr(e.description) || !e.description) err(id, 'description missing');
  if (!Array.isArray(e.layout_tags) || !e.layout_tags.length || !e.layout_tags.every(isStr)) err(id, 'layout_tags must be a non-empty string array');
  else for (const t of e.layout_tags) tagCount[t] = (tagCount[t] || 0) + 1;
  if (!SOURCE[e.source_type]) { err(id, 'bad source_type'); continue; }
  const files = SOURCE[e.source_type].filter((f) => fs.existsSync(path.join(dir, f)));
  if (files.length !== 1) err(id, `expected exactly one of ${SOURCE[e.source_type].join(', ')}, found ${files.length}`);
  else {
    const buf = fs.readFileSync(path.join(dir, files[0]));
    if (e.source_type !== 'image') {
      const hasText = pdfHasText(buf);
      if (e.source_type === 'digital_pdf' && !hasText) err(id, 'digital_pdf has no text-showing operators');
      if (e.source_type === 'scanned_pdf' && hasText) err(id, 'scanned_pdf must have no text layer');
      if (e.layout_tags.includes('digital-text-layer') !== (e.source_type === 'digital_pdf')) err(id, 'digital-text-layer tag disagrees with source_type');
    }
  }
  const d = e.document || {};
  if (!DOC_TYPES.includes(d.type)) err(id, 'document.type invalid'); else docTypes[d.type] = (docTypes[d.type] || 0) + 1;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '') || Number.isNaN(Date.parse(d.date))) err(id, 'document.date must be YYYY-MM-DD');
  if (d.dates !== undefined) {
    const D = d.dates;
    for (const k of ['collection', 'reporting', 'printed']) if (!/^\d{4}-\d{2}-\d{2}$/.test(D?.[k] || '') || Number.isNaN(Date.parse(D[k]))) err(id, `document.dates.${k} must be YYYY-MM-DD`);
    if (D && D.collection !== d.date) err(id, 'document.date must equal document.dates.collection');
    if (D && new Set([D.collection, D.reporting, D.printed]).size !== 3) err(id, 'document.dates must be three different dates');
  }
  for (const k of ['lab_name', 'doctor', 'patient_name']) if (!isStr(d[k]) || !d[k]) err(id, `document.${k} missing`);
  if (typeof d.handwritten !== 'boolean') err(id, 'document.handwritten must be boolean');
  if (d.handwritten && (e.values || []).length) err(id, 'handwritten documents must have no values');
  if (!/test patient|example|sample|fictional/i.test(`${d.patient_name} ${d.lab_name}`)) err(id, 'names must be obviously fictional');

  const pages = e.pages || [], pageNums = new Set();
  if (!pages.length) err(id, 'no pages');
  pages.forEach((p, i) => {
    if (p.page !== i + 1) err(id, `pages[${i}].page must be ${i + 1}`);
    pageNums.add(p.page);
    if (!KINDS.includes(p.kind)) err(id, `page ${p.page}: bad kind`);
    if (typeof p.must_keep !== 'boolean') err(id, `page ${p.page}: must_keep not boolean`);
  });
  const removed = e.expected_removed_pages;
  if (!Array.isArray(removed) || !removed.every((x) => pageNums.has(x))) err(id, 'expected_removed_pages must list existing pages');
  else for (const r of removed) { const p = pages[r - 1]; if (p.must_keep) err(id, `page ${r} is removed but must_keep is true`); }

  const byPage = {}, codes = new Set();
  for (const [i, v] of (e.values || []).entries()) {
    nv++;
    const w = `values[${i}] ${v.marker_code}`;
    if (!CODES.includes(v.marker_code) && !EXTRA.includes(v.marker_code)) err(id, `${w}: unknown marker_code`);
    seenCodes.add(v.marker_code); codes.add(v.marker_code);
    for (const k of ['raw_name', 'value_text', 'unit', 'ref_range_text', 'panel']) if (!isStr(v[k])) err(id, `${w}: ${k} must be a string`);
    if (!v.raw_name || !v.value_text) err(id, `${w}: raw_name and value_text must be non-empty`);
    if (!isNumOrNull(v.value) || !isNumOrNull(v.ref_low) || !isNumOrNull(v.ref_high)) err(id, `${w}: value/ref_low/ref_high must be number or null`);
    if (!['H', 'L', null].includes(v.flag)) err(id, `${w}: flag must be H, L or null`);
    if (!pageNums.has(v.page)) err(id, `${w}: page ${v.page} does not exist`);
    else {
      byPage[v.page] = (byPage[v.page] || 0) + 1;
      const p = pages[v.page - 1];
      if (!p.must_keep) err(id, `${w}: value on page ${v.page} which is not must_keep`);
      if (!KEEP_KINDS_WITH_VALUES.includes(p.kind)) err(id, `${w}: value on a '${p.kind}' page`);
    }
    if (v.value !== null && !/^[<>]?\s*-?\d/.test(v.value_text)) err(id, `${w}: numeric value but value_text '${v.value_text}'`);
    if (v.value === null && /^[<>]?\s*-?\d+(\.\d+)?$/.test(v.value_text)) err(id, `${w}: value_text numeric but value null`);
    if (v.value !== null && v.flag === 'H' && v.ref_high !== null && !(v.value > v.ref_high)) err(id, `${w}: flag H but value not above ref_high`);
    if (v.value !== null && v.flag === 'L' && v.ref_low !== null && !(v.value < v.ref_low)) err(id, `${w}: flag L but value not below ref_low`);
    if (v.value !== null && v.flag === null && ((v.ref_high !== null && v.value > v.ref_high) || (v.ref_low !== null && v.value < v.ref_low))) err(id, `${w}: out of range but no flag`);
  }
  pages.forEach((p) => {
    if (p.must_keep && KEEP_KINDS_WITH_VALUES.includes(p.kind) && !byPage[p.page] && e.document.type === 'lab_report') err(id, `page ${p.page} is must_keep '${p.kind}' but has no values`);
    if (!p.must_keep && byPage[p.page]) err(id, `page ${p.page} holds values but must_keep is false`);
  });
  for (const grp of e.must_not_merge || []) for (const c of grp) if (!codes.has(c)) err(id, `must_not_merge ${c} not in values`);
}
const need = CODES.filter((c) => !seenCodes.has(c));
console.log(`fixtures: ${n}, values: ${nv}, marker codes covered: ${seenCodes.size} (${CODES.length - need.length}/${CODES.length} core)`);
if (need.length) errors.push(`core marker codes without any fixture: ${need.join(', ')}`);
console.log('tag counts:', Object.entries(tagCount).sort().map(([k, v]) => `${k}=${v}`).join(' '));
for (const t of ['lab_report','prescription','imaging_report','discharge_summary','consultation_note','vaccination','bill','insurance_policy']) if (!(docTypes[t] > 0)) errors.push(`no fixture of document type ${t}`);
if (n < 20) errors.push(`need at least 20 fixtures, found ${n}`);
if (errors.length) { console.error(`VALIDATION FAILED (${errors.length})`); errors.forEach((x) => console.error(' - ' + x)); process.exit(1); }
console.log('VALIDATION OK');
