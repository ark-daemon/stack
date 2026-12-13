(function () {
  try {
    var pref =
      localStorage.getItem('stakd_theme_pref') ||
      localStorage.getItem('vela_theme_pref') ||
      'system';
    var isDark =
      pref === 'dark' ||
      (pref === 'system' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', isDark);
    if (pref === 'light' || pref === 'dark') {
      var color = isDark ? '#0B0B0F' : '#F8F7FC';
      var metas = document.querySelectorAll('meta[name="theme-color"]');
      for (var i = 0; i < metas.length; i++) {
        metas[i].setAttribute('content', color);
      }
    }
    var statusMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (statusMeta) {
      statusMeta.setAttribute('content', isDark ? 'black-translucent' : 'default');
    }
  } catch (e) {}
})();
