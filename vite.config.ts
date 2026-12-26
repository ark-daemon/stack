import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        manifest: {
          id: '/',
          name: 'stakd — Personal & Together Finance',
          short_name: 'stakd',
          description:
            'Soft modern PWA for PHP & 17-currency live FX, accounts & savings pockets, monthly budgets, multi-asset portfolio, Track More modules, and Together couple sharing.',
          theme_color: '#F8F7FC',
          background_color: '#F8F7FC',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png?v=5a',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png?v=5a',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-192x192.png?v=5a',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/pwa-maskable-512x512.png?v=5a',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'Log Expense',
              short_name: 'Expense',
              description: 'Quickly log a new expense',
              url: '/?action=expense',
              icons: [{src: '/pwa-192x192.png?v=5a', sizes: '192x192', type: 'image/png'}],
            },
            {
              name: 'Voice Log',
              short_name: 'Voice',
              description: 'Speak an expense into Stakd and verify before saving',
              url: '/?action=voice',
              icons: [{src: '/pwa-192x192.png?v=5a', sizes: '192x192', type: 'image/png'}],
            },
            {
              name: 'Log Income',
              short_name: 'Income',
              description: 'Quickly record incoming cash or salary',
              url: '/?action=income',
              icons: [{src: '/pwa-192x192.png?v=5a', sizes: '192x192', type: 'image/png'}],
            },
            {
              name: 'Transfer',
              short_name: 'Transfer',
              description: 'Move funds between your wallets',
              url: '/?action=transfer',
              icons: [{src: '/pwa-192x192.png?v=5a', sizes: '192x192', type: 'image/png'}],
            },
          ],
        },
        workbox: {
          importScripts: ['/push-sw.js'],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^v$/],
          maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/__\//, /^\/assets\//],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff,woff2}'],
          globIgnores: [
            '**/src/assets/**',
            '**/logos/**',
            '**/NativeEmojiPicker*',
            '**/chartHelpers*',
            '**/InsightsView*',
            '**/CsvImportModal*',
            '**/SignInView*',
            '**/SettingsView*',
            '**/CreditCardsView*',
            '**/LoansView*',
            '**/InsuranceView*',
            '**/InvestmentsView*',
            '**/GoalsView*',
            '**/ReceivablesView*',
            '**/BudgetView*',
            '**/CategoriesView*',
            '**/RecurringView*',
            '**/PortfolioView*',
            '**/WelcomeNameModal*',
            '**/GuidedTourOverlay*',
            '**/PaydaySplitModal*',
            '**/HoldingModal*',
            '**/RoutineModal*',
            '**/LegalCenterModal*',
          ],
          runtimeCaching: [
            {
              urlPattern:
                /\/assets\/(NativeEmojiPicker|chartHelpers|InsightsView|CsvImportModal|SignInView|SettingsView|CreditCardsView|LoansView|InsuranceView|InvestmentsView|GoalsView|ReceivablesView|BudgetView|CategoriesView|RecurringView|PortfolioView|WelcomeNameModal|GuidedTourOverlay|PaydaySplitModal|HoldingModal|RoutineModal|LegalCenterModal).*\.js$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'lazy-feature-chunks',
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^\/logos\/.*\.webp$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'brand-logos-cache',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/open\.er-api\.com\/.*/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'fx-rates-cache',
                expiration: {
                  maxEntries: 5,
                  maxAgeSeconds: 60 * 60 * 24,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Preload the primary Latin variable webfonts so Lexend and Figtree start downloading immediately on cold loads
      {
        name: 'preload-primary-fonts',
        apply: 'build',
        transformIndexHtml(html, ctx) {
          if (!ctx.bundle) return html;
          const tags = Object.keys(ctx.bundle)
            .filter(
              (file) =>
                file.endsWith('.woff2') &&
                (file.includes('figtree-latin-wght-normal') ||
                  file.includes('lexend-latin-wght-normal'))
            )
            .map((file) => ({
              tag: 'link',
              attrs: {
                rel: 'preload',
                as: 'font',
                type: 'font/woff2',
                href: `/${file.replace(/^\/+/, '')}`,
                crossorigin: '',
              },
              injectTo: 'head' as const,
            }));
          return {html, tags};
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, 'src'),
      },
    },
    preview: {
      headers: (() => {
        const headersFile = path.resolve(import.meta.dirname, 'public/_headers');
        const out: Record<string, string> = {};
        if (!fs.existsSync(headersFile)) return out;
        let inGlobalBlock = false;
        for (const rawLine of fs.readFileSync(headersFile, 'utf8').split(/\r?\n/)) {
          const line = rawLine.trimEnd();
          if (!line.trim()) continue;
          if (!rawLine.startsWith(' ') && !rawLine.startsWith('\t')) {
            inGlobalBlock = line.trim() === '/*';
            continue;
          }
          if (!inGlobalBlock) continue;
          const idx = line.indexOf(':');
          if (idx > 0) {
            const key = line.slice(0, idx).trim();
            const val = line.slice(idx + 1).trim();
            if (key && val) out[key] = val;
          }
        }
        return out;
      })(),
    },
    server: {
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
        'Referrer-Policy': 'no-referrer-when-downgrade',
      },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
