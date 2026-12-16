(function () {
  var script = document.currentScript;
  if (!script) return;
  var locale = script.dataset.locale || undefined;
  var totals = { windows: 0, android: 0 };
  function show(itch) {
    if (itch && typeof itch === 'object') {
      totals.windows += Number(itch.windows) || 0;
      totals.android += Number(itch.android) || 0;
    }
    ['windows', 'android'].forEach(function (platform) {
      var counter = document.getElementById('contador-' + platform);
      var number = document.getElementById('contador-' + platform + '-numero');
      if (counter && number) {
        number.textContent = new Intl.NumberFormat(locale).format(totals[platform]);
        counter.hidden = false;
      }
    });
  }
  var itchUrl = script.src.replace(/[^/]+$/, 'itch-descargas.json');
  var itchPromise = fetch(itchUrl)
    .then(function (r) { return r.ok ? r.json() : {}; })
    .then(function (data) { return data['cosechador']; })
    .catch(function () { return null; });
  fetch('https://api.github.com/repos/atlas85-coder/audiojuegos/releases?per_page=100')
    .then(function (r) { if (!r.ok) throw new Error('releases'); return r.json(); })
    .then(function (releases) {
      releases.forEach(function (release) {
        (release.assets || []).forEach(function (asset) {
          var name = (asset.name || '').toLowerCase();
          if (name.indexOf('cosechador-de-heroes-') !== 0) return;
          if (name.endsWith('-windows.zip')) totals.windows += Number(asset.download_count) || 0;
          if (name.endsWith('-android.apk')) totals.android += Number(asset.download_count) || 0;
        });
      });
      return itchPromise;
    })
    .then(show)
    .catch(function () {});
})();
