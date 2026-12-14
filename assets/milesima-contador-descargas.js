(function () {
  var script = document.currentScript;
  if (!script) return;

  var locale = script.dataset.locale || undefined;
  var platforms = [
    { platform: 'windows', suffix: '-windows.zip' },
    { platform: 'android', suffix: '-android.apk' }
  ];
  var totals = { windows: 0, android: 0 };

  fetch('https://api.github.com/repos/atlas85-coder/audiojuegos/releases?per_page=100')
    .then(function (response) {
      if (!response.ok) throw new Error('No se pudieron consultar las releases.');
      return response.json();
    })
    .then(function (releases) {
      releases.forEach(function (release) {
        (release.assets || []).forEach(function (asset) {
          var name = (asset.name || '').toLowerCase();
          if (name.indexOf('milesima') === -1) return;
          platforms.forEach(function (item) {
            if (name.endsWith(item.suffix)) {
              totals[item.platform] += Number(asset.download_count) || 0;
            }
          });
        });
      });

      platforms.forEach(function (item) {
        var counter = document.getElementById('contador-' + item.platform);
        var number = document.getElementById('contador-' + item.platform + '-numero');
        if (!counter || !number) return;
        number.textContent = new Intl.NumberFormat(locale).format(totals[item.platform]);
        counter.hidden = false;
      });
    })
    .catch(function () {
      // Los contadores quedan ocultos si GitHub no está disponible.
    });
})();
