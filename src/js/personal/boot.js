// Corre antes de pintar la página: tema y panel, para que nada parpadee.
(function () {
  var root = document.documentElement;
  function read(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  var system = window.matchMedia('(prefers-color-scheme: dark)');
  function apply() {
    var theme = read('np-theme') || (system.matches ? 'dark' : 'light');
    root.dataset.theme = theme;
    // El visor de firmar y de formularios lee su tema de aquí.
    try {
      var stored = window.localStorage.getItem('pdfjs.preferences');
      var preferences = stored ? JSON.parse(stored) : {};
      preferences.viewerCssTheme = theme === 'dark' ? 2 : 1;
      window.localStorage.setItem(
        'pdfjs.preferences',
        JSON.stringify(preferences)
      );
    } catch {
      // Sin almacenamiento, el visor sigue el tema del sistema.
    }
  }
  apply();
  system.addEventListener('change', function () {
    apply();
    window.dispatchEvent(new Event('np-theme'));
  });

  // Estas pantallas necesitan todo el ancho: el panel empieza cerrado.
  var wide =
    /\/(pdf-workflow|pdf-multi-tool|form-creator|compare-pdfs|markdown-to-pdf)(\.html)?$/;
  var closed =
    wide.test(window.location.pathname) || read('np-panel') === 'closed';
  root.dataset.panel = closed ? 'closed' : 'open';
})();
