(function () {
  var script = document.currentScript;
  if (!script) return;

  var locale = script.dataset.locale || undefined;
  var platforms = [
    { platform: 'windows', suffix: '-windows.zip' },
    { platform: 'android', suffix: '-android.apk' }
  ];
  var totals = { windows: 0, android: 0 };
  var totalLabels = {
    'es': 'Descargas totales (web + itch.io): ',
    'en': 'Total downloads (website + itch.io): ',
    'pt': 'Downloads totais (site + itch.io): ',
    'fr': 'Téléchargements totaux (site + itch.io) : '
  };

  function show(itchDownloads) {
    platforms.forEach(function (item) {
      var counter = document.getElementById('contador-' + item.platform);
      var number = document.getElementById('contador-' + item.platform + '-numero');
      if (!counter || !number) return;
      number.textContent = new Intl.NumberFormat(locale).format(totals[item.platform]);
      counter.hidden = false;
    });
    var android = document.getElementById('contador-android');
    if (!android || document.getElementById('contador-total')) return;
    var lang = (locale || 'es').slice(0, 2);
    var total = document.createElement('p');
    total.className = 'contador-plataforma';
    total.id = 'contador-total';
    var strong = document.createElement('strong');
    strong.textContent = new Intl.NumberFormat(locale).format(
      totals.windows + totals.android + itchDownloads);
    total.appendChild(document.createTextNode(totalLabels[lang] || totalLabels.es));
    total.appendChild(strong);
    android.parentNode.insertBefore(total, android.nextSibling);
  }

  var itchUrl = script.src.replace(/[^/]+$/, 'itch-descargas.json');
  var itchPromise = fetch(itchUrl)
    .then(function (r) { return r.ok ? r.json() : {}; })
    .then(function (data) { return Number(data['cosechador']) || 0; })
    .catch(function () { return 0; });

  fetch('https://api.github.com/repos/atlas85-coder/audiojuegos/releases?per_page=100')
    .then(function (response) {
      if (!response.ok) throw new Error('No se pudieron consultar las releases.');
      return response.json();
    })
    .then(function (releases) {
      releases.forEach(function (release) {
        (release.assets || []).forEach(function (asset) {
          var name = (asset.name || '').toLowerCase();
          if (name.indexOf('cosechador-de-heroes-') !== 0) return;
          platforms.forEach(function (item) {
            if (name.endsWith(item.suffix)) {
              totals[item.platform] += Number(asset.download_count) || 0;
            }
          });
        });
      });
      return itchPromise;
    })
    .then(show)
    .catch(function () {
      // Los contadores quedan ocultos si GitHub no está disponible.
    });
})();
