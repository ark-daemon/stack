/**
 * Preloads and decodes bundled bank/e-wallet logo assets into the browser bitmap
 * cache once on startup so switching tabs (e.g. Wallets -> Activity -> Wallets)
 * never flickers or drops logos on iOS Safari PWA.
 */

const preloadedUrls = new Set<string>();
let preloadStarted = false;

export function preloadBrandLogos(urls: readonly string[]): void {
  if (typeof window === 'undefined' || preloadStarted) return;
  preloadStarted = true;

  const unique = Array.from(new Set(urls.filter(Boolean)));
  const run = () => {
    for (const url of unique) {
      if (preloadedUrls.has(url)) continue;
      preloadedUrls.add(url);
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {
          // Non-fatal: the actual <img> element retries cleanly when mounted
          preloadedUrls.delete(url);
        });
      }
    }
  };

  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, {timeout: 1200});
  } else {
    window.setTimeout(run, 150);
  }
}

export function isBrandLogoPreloaded(url: string): boolean {
  return preloadedUrls.has(url);
}
