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
      let lastCheckedAt = 0;
      const checkUpdate = () => {
        const now = Date.now();
        if (now - lastCheckedAt < 15_000) return;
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
      window.setInterval(checkUpdate, 15 * 60 * 1000);
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
