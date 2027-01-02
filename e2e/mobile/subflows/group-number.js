// STORY-028: a number as the app prints it (grouped() in packages/core/src/insights/home-groups.ts): from four digits on with Indian separators, 245000 as 2,45,000. Env: NUMBER. Output: output.grouped.
/* global NUMBER, output */
var m = /^(-?)(\d+)(\d{3})(\.\d+)?$/.exec(NUMBER);
output.grouped = m ? m[1] + m[2].replace(/\B(?=(\d\d)+$)/g, ',') + ',' + m[3] + (m[4] || '') : NUMBER;
