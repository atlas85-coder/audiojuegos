(function () {
  var script = document.currentScript;
  if (!script) return;

  var version = script.dataset.version;
  var locale = script.dataset.locale || undefined;
  if (!version) return;

  fetch('https://api.github.com/repos/atlas85-coder/audiojuegos/releases?per_page=100')
    .then(function (response) {
      if (!response.ok) throw new Error('No se pudo consultar la release.');
      return response.json();
    })
    .then(function (releases) {
      var release = releases.find(function (item) {
        return item.tag_name === 'v' + version;
      });
      if (!release) return;

      [
        { platform: 'windows', assetName: 'cosechador-de-heroes-' + version + '-windows.zip' },
        { platform: 'android', assetName: 'cosechador-de-heroes-' + version + '-android.apk' }
      ].forEach(function (item) {
        var asset = (release.assets || []).find(function (candidate) {
          return candidate.name === item.assetName;
        });
        var counter = document.getElementById('contador-' + item.platform);
        var number = document.getElementById('contador-' + item.platform + '-numero');
        if (!asset || !counter || !number) return;
        number.textContent = new Intl.NumberFormat(locale).format(asset.download_count || 0);
        counter.hidden = false;
      });
    })
    .catch(function () {
      // Los contadores quedan ocultos si GitHub no está disponible.
    });
})();
