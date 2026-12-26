import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

// Invariant: src/ only uses regular, bold, fill, and duotone Phosphor icon
// weights. Do not introduce weight="thin" or weight="light" without removing
// them from this set (otherwise icons would render blank in production builds).
const UNUSED_PHOSPHOR_WEIGHTS = new Set(['thin', 'light']);
const REQUIRED_PHOSPHOR_WEIGHTS = ['bold', 'duotone', 'fill', 'regular'] as const;
const PHOSPHOR_DEF_RE = /\/@phosphor-icons\/react\/dist\/defs\/[^/]+\.js$/;

function findMatchingCloseBracket(code: string, openIndex: number): number {
  let depth = 0;
  let i = openIndex;
  while (i < code.length) {
    const ch = code[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      i++;
      while (i < code.length) {
        if (code[i] === '\\') {
          i += 2;
          continue;
        }
        if (code[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (ch === '/' && code[i + 1] === '/') {
      i += 2;
      while (i < code.length && code[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && code[i + 1] === '*') {
      i += 2;
      while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (ch === '[') {
      depth++;
    } else if (ch === ']') {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return -1;
}

function stripUnusedPhosphorWeights(): Plugin {
  return {
    name: 'strip-unused-phosphor-weights',
    apply: 'build',
    transform(code, id) {
      const normalizedId = id.replace(/\\/g, '/').split('?')[0];
      if (!PHOSPHOR_DEF_RE.test(normalizedId)) return null;

      const mapMatch = /new\s+Map\(\s*\[/.exec(code);
      if (!mapMatch) {
        this.warn(
          `[strip-unused-phosphor-weights] Unexpected icon def format (missing "new Map([") in ${normalizedId}; leaving untouched.`
        );
        return null;
      }

      const outerOpen = mapMatch.index + mapMatch[0].length - 1;
      const outerClose = findMatchingCloseBracket(code, outerOpen);
      if (outerClose === -1) {
        this.warn(
          `[strip-unused-phosphor-weights] Unclosed weights array in ${normalizedId}; leaving untouched.`
        );
        return null;
      }

      const keptEntries: string[] = [];
      const keptWeights = new Set<string>();
      const removedWeights = new Set<string>();

      let i = outerOpen + 1;
      while (i < outerClose) {
        const ch = code[i];
        if (ch === '[') {
          const entryClose = findMatchingCloseBracket(code, i);
          if (entryClose === -1 || entryClose > outerClose) {
            this.warn(
              `[strip-unused-phosphor-weights] Unclosed weight entry in ${normalizedId}; leaving untouched.`
            );
            return null;
          }
          const entry = code.slice(i, entryClose + 1);
          const keyMatch = /^\[\s*(['"])([a-z]+)\1\s*,/.exec(entry);
          if (!keyMatch) {
            this.warn(
              `[strip-unused-phosphor-weights] Unrecognized weight entry key in ${normalizedId}; leaving untouched.`
            );
            return null;
          }
          const weight = keyMatch[2];
          if (UNUSED_PHOSPHOR_WEIGHTS.has(weight)) {
            removedWeights.add(weight);
          } else {
            keptWeights.add(weight);
            keptEntries.push(entry);
          }
          i = entryClose + 1;
          continue;
        }
        if (ch === '/' && code[i + 1] === '/') {
          i += 2;
          while (i < outerClose && code[i] !== '\n') i++;
          continue;
        }
        if (ch === '/' && code[i + 1] === '*') {
          i += 2;
          while (i < outerClose && !(code[i] === '*' && code[i + 1] === '/')) i++;
          i += 2;
          continue;
        }
        if (ch === ',' || /\s/.test(ch)) {
          i++;
          continue;
        }
        this.warn(
          `[strip-unused-phosphor-weights] Unexpected token "${ch}" in weights map of ${normalizedId}; leaving untouched.`
        );
        return null;
      }

      if (removedWeights.size === 0) {
        return null;
      }

      const missingRequired = REQUIRED_PHOSPHOR_WEIGHTS.filter((w) => !keptWeights.has(w));
      if (missingRequired.length > 0) {
        this.warn(
          `[strip-unused-phosphor-weights] Missing required weights (${missingRequired.join(', ')}) in ${normalizedId}; leaving untouched.`
        );
        return null;
      }

      const nextCode =
        code.slice(0, outerOpen + 1) +
        '\n  ' +
        keptEntries.join(',\n  ') +
        '\n' +
        code.slice(outerClose);

      return {code: nextCode, map: null};
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      stripUnusedPhosphorWeights(),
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
