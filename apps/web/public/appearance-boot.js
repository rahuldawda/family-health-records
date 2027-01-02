// STORY-102: puts the saved colours and mode on <html> before the first paint (docs/design/web/appearance.md section 8). A classic, blocking,
// same-origin script linked in <head>, so the Content-Security-Policy stays script-src 'self'. It reads one key and nothing else.
(function () {
  var p, m;
  try {
    var v = JSON.parse(localStorage.getItem('fhr.appearance'));
    p = v.palette;
    m = v.mode;
  } catch { /* blocked, missing or invalid: the defaults */ }
  var h = document.documentElement;
  h.setAttribute('data-palette', p === 'wine' || p === 'blue' || p === 'graphite' ? p : 'green');
  if (m === 'light' || m === 'dark') {
    h.setAttribute('data-mode', m);
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute('content', m);
  }
})();
