(function () {
  var supported = ['es', 'en', 'pt', 'fr'];
  var saved = '';
  try { saved = localStorage.getItem('audiojuegos-language') || ''; } catch (_) {}
  var candidates = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
  var language = supported.indexOf(saved) >= 0 ? saved : 'es';
  if (!saved) {
    for (var i = 0; i < candidates.length; i++) {
      var code = (candidates[i] || '').toLowerCase().split('-')[0];
      if (supported.indexOf(code) >= 0) { language = code; break; }
    }
  }
  var path = location.pathname;
  var isGame = /\/cosechador\/?$/.test(path);
  var base = isGame ? path.replace(/cosechador\/?$/, '') : path;
  if (!base.endsWith('/')) base += '/';
  location.replace(base + language + '/' + (isGame ? 'cosechador/' : ''));
})();