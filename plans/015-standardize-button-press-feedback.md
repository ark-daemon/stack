# 015 — Standardize global button press feedback and drop `box-shadow` transition

- **Status**: TODO
- **Commit**: c933b36
- **Severity**: LOW
- **Category**: Physicality & origin
- **Estimated scope**: 5 files (`src/index.css`, `src/components/QuickEntryModal.tsx`, `src/components/TransactionModal.tsx`, `src/views/AccountsView.tsx`, `src/views/BudgetView.tsx`), small class cleanups

## Problem

1. The global `<button>` press rule in `src/index.css` transitions `box-shadow` on every button across the app (a layout/paint-costly property when animating) and mixes asymmetric timings (`140ms cubic-bezier(0.16, 1, 0.3, 1)` release vs `85ms ease-out` press):

```css
/* src/index.css:51-61 — current */
  button:not(:disabled):not(.no-press) {
    transition-property: transform, background-color, border-color, color, opacity, box-shadow;
    transition-duration: 140ms;
    transition-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
  }

  button:not(:disabled):not(.no-press):active {
    transform: scale(0.975);
    transition-duration: 85ms;
    transition-timing-function: ease-out;
  }
```

2. Fourteen buttons override that global `:active` press scale with four inconsistent inline Tailwind classes (`0.95`, `0.97`, `0.98`, `0.99`) and generic `transition` classes:
   - `src/components/QuickEntryModal.tsx:467` (`active:scale-[0.97]`), `476` (`active:scale-[0.95]`), `513` (`active:scale-[0.98]`), `1076` (`active:scale-[0.98]`)
   - `src/components/TransactionModal.tsx:392` (`active:scale-[0.98]`), `402` (`active:scale-[0.99]`)
   - `src/views/AccountsView.tsx:270` (`active:scale-[0.97]`), `696` (`active:scale-[0.98]`), `705` (`active:scale-[0.98]`)
   - `src/views/BudgetView.tsx:216` (`active:scale-[0.95]`), `227` (`active:scale-[0.95]`), `270` (`active:scale-[0.98]`), `278` (`active:scale-[0.98]`), `570` (`active:scale-[0.99]`)

## Target

Every interactive button shares one consistent, tactile press response (`scale(0.97)`, `160ms cubic-bezier(0.23, 1, 0.32, 1)`) from `src/index.css` with `box-shadow` removed from the global `button` transition list:

```css
/* target in src/index.css */
/* Note: Ensure :root defines --ease-out: cubic-bezier(0.23, 1, 0.32, 1); or use cubic-bezier(0.23, 1, 0.32, 1) directly */
  button:not(:disabled):not(.no-press) {
    transition-property: transform, background-color, border-color, color, opacity;
    transition-duration: 160ms;
    transition-timing-function: cubic-bezier(0.23, 1, 0.32, 1);
  }

  button:not(:disabled):not(.no-press):active {
    transform: scale(0.97);
    transition-duration: 100ms;
    transition-timing-function: cubic-bezier(0.23, 1, 0.32, 1);
  }
```

And the 14 redundant inline `active:scale-[...]` overrides are removed so they inherit `scale(0.97)` cleanly.

## Repo conventions to follow

- `.list-inset > button:not(:disabled):active` and `.list-inset-compact > button:not(:disabled):active` (`src/index.css:64-67`) plus `.no-press` intentionally keep full-width rows calm — preserve them untouched.
- Note that Tailwind's `transition` utility resets `transition-property`/`transition-duration` back to defaults; removing `active:scale-[...]` works with global CSS `:active`, and keeping `transition-colors` on color-changing CTAs avoids overriding `transform` duration (`160ms`) if preferred, though here specifically remove `active:scale-[0.95|0.97|0.98|0.99]` cleanly.

## Steps

1. In `src/index.css:51-61`:
   - Remove `, box-shadow` from `transition-property`.
   - Set `transition-duration: 160ms;` and `transition-timing-function: cubic-bezier(0.23, 1, 0.32, 1);` (or `var(--ease-out)` if `:root` defines `--ease-out`).
   - In `:active`, set `transform: scale(0.97);`, `transition-duration: 100ms;`, and `transition-timing-function: cubic-bezier(0.23, 1, 0.32, 1);` (or `var(--ease-out)`).
2. Remove the `active:scale-[0.95]`, `active:scale-[0.97]`, `active:scale-[0.98]`, and `active:scale-[0.99]` token substrings from these 14 `<button>` elements (leaving all surrounding classes intact):
   - `src/components/QuickEntryModal.tsx`: lines `467`, `476`, `513`, `1076`
   - `src/components/TransactionModal.tsx`: lines `392`, `402`
   - `src/views/AccountsView.tsx`: lines `270`, `696`, `705`
   - `src/views/BudgetView.tsx`: lines `216`, `227`, `270`, `278`, `570`

## Boundaries

- Do NOT remove `.no-press` rules (`src/index.css:64-67`) or `no-press` classes on full-width cards/rows (`GoalsView.tsx:284`, `App.tsx:1388`, `CategoriesView.tsx:242`).
- Do NOT remove `.surface-interactive` hover box-shadow transition (`src/index.css:250-252`, desktop pointer-fine cards only).
- Do NOT add dependencies.

## Verification

- **Mechanical**: Run `npm run lint`, `npm test`, and `npm run build`. Grep `src/` for `active:scale-\[` — expect 0 matches.
- **Feel check**: Run `npm run dev` and press/hold then release buttons across the header, Quick Entry chips, Accounts, and Budget controls.
  - Confirm every control compresses uniformly (`0.97`) and releases cleanly without mismatched squishiness between neighboring buttons.
  - Toggle `prefers-reduced-motion: reduce` and press buttons — confirm `scale(0.97)` press transform stays disabled per `src/index.css:694-696`.
- **Done when**: Global button press uses `scale(0.97)` without `box-shadow`, 0 inconsistent `active:scale-[...]` overrides remain, and `lint` + `test` + `build` pass cleanly.
