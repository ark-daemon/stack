# 012 — Gate all hover transforms behind `(hover: hover) and (pointer: fine)`

- **Status**: TODO
- **Commit**: c933b36
- **Severity**: MEDIUM
- **Category**: Accessibility
- **Estimated scope**: 3 files (`src/index.css`, `src/views/SettingsView.tsx`, `src/views/SignInView.tsx`), small CSS + class update

## Problem

1. Existing CSS hover media queries in `src/index.css` only check `(hover: hover)` without `and (pointer: fine)`, allowing hybrid touch/stylus browsers to fire sticky `:hover` effects (such as `.btn-primary`'s `translateY(-0.5px)`):

```css
/* src/index.css:255 — current */
@media (hover: hover) {
  .surface-interactive:hover {
...
/* src/index.css:377 — current */
@media (hover: hover) {
  .btn-primary:hover:not(:disabled) {
    background: linear-gradient(180deg, #7256E8 0%, #5B3FD1 100%);
    transform: translateY(-0.5px);
...
/* src/index.css:396 — current */
@media (hover: hover) {
  .dark .btn-primary:hover:not(:disabled) {
    background: linear-gradient(180deg, #7D62F0 0%, #6447DB 100%);
    transform: translateY(-0.5px);
```

2. Two Tailwind `group-hover:translate-*` classes apply movement unconditionally without pointer capability gating:

```tsx
// src/views/SettingsView.tsx:1369 — current
<ArrowRight className="h-4 w-4 mt-1 shrink-0 text-[#9A95B2] group-hover:text-[#5B3FD1] dark:group-hover:text-[#A78BFA] group-hover:translate-x-0.5 transition" />
```

```tsx
// src/views/SignInView.tsx:1329 — current
                    <ArrowUpRight
                      className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
```

## Target

Every hover-triggered transform/illumination rule is gated behind `@media (hover: hover) and (pointer: fine)` (with movement also suppressed under `prefers-reduced-motion: reduce`):

```css
/* target in src/index.css */
@media (hover: hover) and (pointer: fine) {
  .group:hover .hover-fine-nudge-x {
    transform: translateX(2px);
  }

  .group:hover .hover-fine-nudge-tr {
    transform: translate(2px, -2px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .btn-primary:hover:not(:disabled),
  .dark .btn-primary:hover:not(:disabled),
  .group:hover .hover-fine-nudge-x,
  .group:hover .hover-fine-nudge-tr {
    transform: none !important;
  }
}
```

## Repo conventions to follow

- Global interaction utilities and `@media (hover: hover)` rules live in `src/index.css:255-405` and reduced-motion overrides live in `src/index.css:688-714`.
- Consumers keep Tailwind color hover classes (`group-hover:text-*`) where helpful and delegate geometric movement to `.hover-fine-nudge-*`.

## Steps

1. In `src/index.css`:
   - Line `255`: change `@media (hover: hover)` to `@media (hover: hover) and (pointer: fine)`.
   - Line `377`: change `@media (hover: hover)` to `@media (hover: hover) and (pointer: fine)`.
   - Line `396`: change `@media (hover: hover)` to `@media (hover: hover) and (pointer: fine)`.
   - Right after the `.btn-primary` block (around line `406`), add:
     ```css
     .hover-fine-nudge-x,
     .hover-fine-nudge-tr {
       transition: transform 160ms cubic-bezier(0.23, 1, 0.32, 1), color 160ms ease;
     }

     @media (hover: hover) and (pointer: fine) {
       .group:hover .hover-fine-nudge-x {
         transform: translateX(2px);
       }

       .group:hover .hover-fine-nudge-tr {
         transform: translate(2px, -2px);
       }
     }
     ```
     *(If `--ease-out` is in `:root`, you may reference `var(--ease-out)` instead of `cubic-bezier(0.23, 1, 0.32, 1)`.)*
   - Inside `@media (prefers-reduced-motion: reduce)` (`src/index.css:688-714`), add:
     ```css
       .btn-primary:hover:not(:disabled),
       .dark .btn-primary:hover:not(:disabled),
       .group:hover .hover-fine-nudge-x,
       .group:hover .hover-fine-nudge-tr {
         transform: none !important;
       }
     ```
2. In `src/views/SettingsView.tsx:1369`:
   - Replace `group-hover:translate-x-0.5 transition` with `hover-fine-nudge-x` (keeping `h-4 w-4 mt-1 shrink-0 text-[#9A95B2] group-hover:text-[#5B3FD1] dark:group-hover:text-[#A78BFA]`).
3. In `src/views/SignInView.tsx:1329`:
   - Replace `transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5` with `hover-fine-nudge-tr` (keeping `h-3.5 w-3.5 shrink-0`).

## Boundaries

- Do NOT remove hover background color highlights from desktop buttons or `SignInView` landing aesthetics.
- Do NOT alter `BudgetView.tsx:584` (`opacity-0 group-hover:opacity-60`, which changes opacity rather than transform motion).
- Do NOT add dependencies.

## Verification

- **Mechanical**: Run `npm run lint`, `npm test`, and `npm run build`. Grep `src/index.css` for `@media (hover: hover)` and confirm every occurrence includes `and (pointer: fine)`. Grep `src/` for `hover:translate|hover:-translate|hover:scale` and confirm 0 matches.
- **Feel check**: Run `npm run dev`.
  - On desktop mouse hover over **Settings → Tutorial** cards and **Landing starter tips**: confirm arrows still nudge crisply (`2px`) on mouse hover.
  - Enable Chrome DevTools mobile/touch device emulation (`pointer: coarse`, `hover: none`) and tap starter tip cards or `.btn-primary` buttons: confirm zero sticky hover lift or arrow translation occurs after tapping.
- **Done when**: Zero ungated hover transforms remain, every `(hover: hover)` rule includes `and (pointer: fine)`, and `lint` + `test` + `build` pass cleanly.
