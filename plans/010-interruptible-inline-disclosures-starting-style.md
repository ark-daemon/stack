# 010 — Replace inline disclosure keyframes with interruptible `@starting-style` transitions

- **Status**: TODO
- **Commit**: c933b36
- **Severity**: MEDIUM
- **Category**: Interruptibility
- **Estimated scope**: 1 primary stylesheet (`src/index.css`) + verification across 5 consumer files (`QuickEntryBar.tsx`, `TransactionModal.tsx`, `AccountsView.tsx`, `CategoriesView.tsx`, `SettingsView.tsx`), small CSS change

## Problem

Inline disclosures (`Recent Activity`, collapsed account/category groups, `Clear All Personal Records` confirmation, space rename form, QuickEntryBar preview/logged badge) animate via `@keyframes`:

```css
/* src/index.css:596-655 — current */
@keyframes disclosure-from-top {
  from {
    opacity: 0;
    transform: translate3d(0, -6px, 0) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@keyframes disclosure-from-right {
  from {
    opacity: 0;
    transform: translate3d(8px, 0, 0) scale(0.96);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@keyframes disclosure-from-left {
  from {
    opacity: 0;
    transform: translate3d(-8px, 0, 0) scale(0.96);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}
...
.animate-origin-top {
  transform-origin: top center;
  animation: disclosure-from-top 220ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

.animate-origin-top-left {
  transform-origin: top left;
  animation: disclosure-from-top 220ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

.animate-origin-left {
  transform-origin: left center;
  animation: disclosure-from-left 200ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

.animate-origin-right {
  transform-origin: right center;
  animation: disclosure-from-right 200ms cubic-bezier(0.16, 1, 0.3, 1) both;
}
```

```css
/* src/index.css:698-704 — current */
  .animate-origin-top,
  .animate-origin-top-left,
  .animate-origin-left,
  .animate-origin-right {
    animation: fade-in 180ms ease both !important;
  }
```

CSS `@keyframes` restart from zero on re-trigger instead of retargeting cleanly from current state like CSS transitions with `@starting-style`.

## Target

Replace the three disclosure `@keyframes` with CSS `transition` + `@starting-style` at `200ms cubic-bezier(0.23, 1, 0.32, 1)` (preserving class names so all 11 JSX call sites inherit interruptible entry automatically without JSX changes):

```css
/* target in src/index.css */
/* Note: Ensure :root defines --ease-out: cubic-bezier(0.23, 1, 0.32, 1); or inline that curve */
.animate-origin-top,
.animate-origin-top-left,
.animate-origin-left,
.animate-origin-right {
  opacity: 1;
  transform: translate3d(0, 0, 0) scale(1);
  transition:
    transform 200ms cubic-bezier(0.23, 1, 0.32, 1),
    opacity 200ms cubic-bezier(0.23, 1, 0.32, 1);
}

.animate-origin-top {
  transform-origin: top center;
}

.animate-origin-top-left {
  transform-origin: top left;
}

.animate-origin-left {
  transform-origin: left center;
}

.animate-origin-right {
  transform-origin: right center;
}

@starting-style {
  .animate-origin-top,
  .animate-origin-top-left {
    opacity: 0;
    transform: translate3d(0, -6px, 0) scale(0.98);
  }

  .animate-origin-left {
    opacity: 0;
    transform: translate3d(-8px, 0, 0) scale(0.96);
  }

  .animate-origin-right {
    opacity: 0;
    transform: translate3d(8px, 0, 0) scale(0.96);
  }
}
```

And under `@media (prefers-reduced-motion: reduce)`:

```css
  .animate-origin-top,
  .animate-origin-top-left,
  .animate-origin-left,
  .animate-origin-right {
    transition: opacity 160ms cubic-bezier(0.23, 1, 0.32, 1) !important;
    transform: none !important;
  }

  @starting-style {
    .animate-origin-top,
    .animate-origin-top-left,
    .animate-origin-left,
    .animate-origin-right {
      opacity: 0;
      transform: none;
    }
  }
```

## Repo conventions to follow

- Consumer JSX files already apply the semantic class names cleanly:
  - `src/views/AccountsView.tsx:359`, `820`, `854`, `898`
  - `src/views/CategoriesView.tsx:222`, `259`
  - `src/views/SettingsView.tsx:584`, `1244`
  - `src/components/QuickEntryBar.tsx:161`, `216`
  - `src/components/TransactionModal.tsx:731`
- Note: Tailwind CSS v4 (`@tailwindcss/vite` `^4.3.3`) supports nested/top-level `@starting-style` natively in production builds; verify the compiled CSS bundle keeps the `@starting-style` rules intact.

## Steps

1. In `src/index.css`:
   - If `:root` does not yet contain `--ease-out: cubic-bezier(0.23, 1, 0.32, 1);`, add it (and use `var(--ease-out)` or inline `cubic-bezier(0.23, 1, 0.32, 1)`).
   - Delete `@keyframes disclosure-from-top`, `@keyframes disclosure-from-right`, and `@keyframes disclosure-from-left` (`src/index.css:596-627`).
   - Replace `.animate-origin-top`, `.animate-origin-top-left`, `.animate-origin-left`, and `.animate-origin-right` (`src/index.css:637-655`) with the transition + `@starting-style` rules in **Target** above.
   - Replace the `.animate-origin-*` reduced-motion override (`src/index.css:698-704`) with the opacity-only `@starting-style` reduced-motion block in **Target** above.
2. Verify all 11 consumer usages (`QuickEntryBar.tsx`, `TransactionModal.tsx`, `AccountsView.tsx`, `CategoriesView.tsx`, `SettingsView.tsx`) still work as expected without changing their JSX. *(Note: do not touch `.animate-fade-in` at lines `576-583`, `629-631` unless Plan 001 already swapped its easing.)*

## Boundaries

- Do NOT modify JSX markup in consumer components (`AccountsView.tsx`, `CategoriesView.tsx`, `SettingsView.tsx`, `QuickEntryBar.tsx`, `TransactionModal.tsx`).
- Do NOT remove `@keyframes shimmer-sweep` (`src/index.css:278-285`) — infinite skeleton shimmer intentionally loops.
- Do NOT add dependencies.

## Verification

- **Mechanical**: Run `npm run lint`, `npm test`, and `npm run build`. Inspect built CSS or confirm `@starting-style` compiles with zero Vite/LightningCSS warnings. Grep `src/index.css` for `disclosure-from-` — expect 0 matches.
- **Feel check**: Run `npm run dev`.
  - Toggle `Recent Activity` in **Accounts** or collapse/expand sections in **Categories** and **Settings → Clear All Personal Records** rapidly back and forth.
  - In Chrome DevTools Animations panel at 10% speed, confirm panels glide smoothly from `opacity: 0` + offset from their directional origin (`top`, `left`, `right`).
  - Toggle `prefers-reduced-motion: reduce` in DevTools Rendering panel and repeat — confirm directional slide disappears while the `160ms` opacity fade remains.
- **Done when**: Zero `disclosure-from-*` keyframes remain, all `.animate-origin-*` disclosures use CSS transitions + `@starting-style`, and `lint` + `test` + `build` pass cleanly.
