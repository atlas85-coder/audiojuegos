(function () {
  var supported = ['es', 'en', 'pt', 'fr'];

  document.querySelectorAll('.cambiar-idioma').forEach(function (select) {
    select.addEventListener('change', function () {
      var language = select.value;
      if (supported.indexOf(language) < 0) return;

      try { localStorage.setItem('audiojuegos-language', language); } catch (_) {}

      var pathParts = window.location.pathname.split('/');
      var currentLanguageIndex = pathParts.findIndex(function (part) {
        return supported.indexOf(part) >= 0;
      });

      if (currentLanguageIndex >= 0) {
        pathParts[currentLanguageIndex] = language;
        window.location.assign(pathParts.join('/') + window.location.search + window.location.hash);
        return;
      }

      // Fallback for legacy URLs, keeping the repository base path intact.
      var path = window.location.pathname;
      var isGamePage = /\/cosechador\/?$/.test(path);
      var base = isGamePage ? path.replace(/cosechador\/?$/, '') : path;
      if (!base.endsWith('/')) base += '/';
      window.location.assign(base + language + '/' + (isGamePage ? 'cosechador/' : '') + window.location.search + window.location.hash);
    });
  });
})();
