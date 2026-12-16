(function () {
  var script = document.currentScript;
  if (!script) return;
  var locale = script.dataset.locale || undefined;
  var totals = { windows: 0, android: 0 };
  var github = fetch('https://api.github.com/repos/atlas85-coder/audiojuegos/releases?per_page=100')
    .then(function (r) { if (!r.ok) throw new Error('releases'); return r.json(); })
    .then(function (releases) {
      releases.forEach(function (release) {
        (release.assets || []).forEach(function (asset) {
          var name = (asset.name || '').toLowerCase();
          if (name.indexOf('gran-reto') === -1) return;
          if (name.endsWith('-windows.zip')) totals.windows += Number(asset.download_count) || 0;
          if (name.endsWith('-android.apk')) totals.android += Number(asset.download_count) || 0;
        });
      });
    });
  var itch = fetch('../../assets/itch-descargas.json')
    .then(function (r) { return r.ok ? r.json() : {}; })
    .then(function (data) { return Number(data.gran_reto) || 0; })
    .catch(function () { return 0; });
  Promise.all([github, itch]).then(function (values) {
    var fmt = new Intl.NumberFormat(locale);
    [['windows', totals.windows], ['android', totals.android]].forEach(function (item) {
      var counter = document.getElementById('contador-' + item[0]);
      var number = document.getElementById('contador-' + item[0] + '-numero');
      if (counter && number) { number.textContent = fmt.format(item[1]); counter.hidden = false; }
    });
    var total = document.getElementById('contador-total');
    var totalNumber = document.getElementById('contador-total-numero');
    if (total && totalNumber) {
      totalNumber.textContent = fmt.format(totals.windows + totals.android + values[1]);
      total.hidden = false;
    }
  }).catch(function () {});
})();
