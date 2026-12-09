(function () {
  var supported = ['es', 'en', 'pt', 'fr'];
  document.querySelectorAll('.cambiar-idioma').forEach(function (select) {
    select.addEventListener('change', function () {
      var destination = select.options[select.selectedIndex].value;
      var lang = destination.split('/').filter(function (part) {
        return supported.indexOf(part) >= 0;
      })[0];
      if (lang) {
        try { localStorage.setItem('audiojuegos-language', lang); } catch (_) {}
      }
      location.href = destination;
    });
  });
})();
