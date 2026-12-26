import '@fontsource-variable/figtree';
import '@fontsource-variable/lexend';
import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import {initCashflowPalette} from './lib/cashflowPalette';
import {recoverFromStaleBuild} from './lib/lazyRetry';

initCashflowPalette();

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    void recoverFromStaleBuild(false);
  });
}

// Keep PC and mobile on the exact same live release by checking for updates
// on window focus, tab visibility, reconnect, and periodic polling, then cleanly
// reloading once when a newer service worker takes control.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  let reloadingForSwUpdate = false;
  const hadController = Boolean(navigator.serviceWorker.controller);

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloadingForSwUpdate) return;
    reloadingForSwUpdate = true;
    window.location.reload();
  });

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const SW_UPDATE_COOLDOWN_MS = 5 * 60 * 1000;
      const SW_UPDATE_INTERVAL_MS = 15 * 60 * 1000;
      let lastCheckedAt = 0;
      const checkUpdate = () => {
        if (document.visibilityState === 'hidden') return;
        const now = Date.now();
        if (now - lastCheckedAt < SW_UPDATE_COOLDOWN_MS) return;
        lastCheckedAt = now;
        void registration.update().catch(() => {});
      };
      window.addEventListener('focus', checkUpdate);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkUpdate();
        }
      });
      window.addEventListener('online', checkUpdate);
      window.setInterval(checkUpdate, SW_UPDATE_INTERVAL_MS);
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
