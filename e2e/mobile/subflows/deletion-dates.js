// STORY-088 AC9 and AC11: checks the two dates the request screen shows. The server supplies them; nothing here is a fixed date.
// UNTIL = the line "You can change your mind until <day>, <time>.", FULLY = "Your account will be fully deleted by <day>.", as shown on the screen.
// Sets output.untilText, output.fullyText (day only) and output.purgeText (the day 23 line the next sign-in must show). Throws, so the step fails, when a date is wrong.
/* global UNTIL, FULLY, output */
var MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
var DAY_MS = 86400000;
function dayNumber(line) {
  var m = /([0-9]{1,2}) ([A-Za-z]{3})[A-Za-z]* (20[0-9]{2})/.exec(line);
  if (!m || MONTHS.indexOf(m[2].toLowerCase()) < 0) throw new Error('no date in: ' + line);
  return Date.UTC(Number(m[3]), MONTHS.indexOf(m[2].toLowerCase()), Number(m[1])) / DAY_MS;
}
var untilDay = dayNumber(UNTIL);
var fullyDay = dayNumber(FULLY);
// both come from one server instant, so the gap between day 7 and day 30 is exact
if (fullyDay - untilDay !== 23) throw new Error('days from the keep date to the full deletion date: ' + (fullyDay - untilDay) + ', expected 23');
// against today, one day of slack: the device and this machine may be on different sides of midnight
var today = Math.floor(Date.now() / DAY_MS);
if (Math.abs(untilDay - today - 7) > 1) throw new Error('keep date is ' + (untilDay - today) + ' days ahead, expected 7');
if (Math.abs(fullyDay - today - 30) > 1) throw new Error('full deletion date is ' + (fullyDay - today) + ' days ahead, expected 30');
var purge = new Date((fullyDay - 7) * DAY_MS);
var name = MONTHS[purge.getUTCMonth()];
name = name.charAt(0).toUpperCase() + name.slice(1);
if (name === 'Sep') name = 'Sept?';
// en-IN writes September as "Sep" or "Sept" depending on the ICU version
output.purgeText = '.*deleted by ' + purge.getUTCDate() + ' ' + name + ' ' + purge.getUTCFullYear() + '\\.';
