(function () {
  try {
    var hasDemoFixture =
      typeof window.location !== 'undefined' &&
      /[?&]data=/.test(window.location.search || '');
    var hasAuthSession = false;
    try {
      for (var k = 0; k < localStorage.length; k++) {
        var key = localStorage.key(k);
        if (key && /^sb-.*-auth-token$/.test(key) && localStorage.getItem(key)) {
          hasAuthSession = true;
          break;
        }
      }
    } catch (e) {}

    var isPublicRoute = !hasDemoFixture && !hasAuthSession;
    var pref =
      localStorage.getItem('stakd_theme_pref') ||
      localStorage.getItem('vela_theme_pref') ||
      'system';
    var isDark =
      !isPublicRoute &&
      (pref === 'dark' ||
        (pref === 'system' &&
          window.matchMedia &&
          window.matchMedia('(prefers-color-scheme: dark)').matches));

    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';

    if (isPublicRoute || pref === 'light' || pref === 'dark') {
      var color = isDark ? '#0E0E0F' : '#F8F7FC';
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
