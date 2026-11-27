# 001 — Add shared easing tokens and eliminate ease-in exits

- **Status**: TODO
- **Commit**: c933b36
- **Severity**: HIGH
- **Category**: Easing & duration
- **Estimated scope**: 6 files (`src/index.css`, `src/lib/fluidPhysics.ts`, `src/lib/triggerOrigin.ts`, `src/components/FloatingPopover.tsx`, `src/components/QuickEntryModal.tsx`, `src/views/SettingsView.tsx`), medium edits

## Problem

1. Reduced-motion and standard sheet exits in `src/lib/triggerOrigin.ts` use `ease-in` / `[0.4, 0, 1, 1]`, which starts slow right when the user clicks dismiss and makes overlays feel stuck:

```ts
// src/lib/triggerOrigin.ts:391-392 — current
const fadeOut = animate(opacity, 0, {duration: 0.15, ease: 'easeIn'});
const scrimOut = animate(backdropProgress, 0, {duration: 0.15, ease: 'easeIn'});

// src/lib/triggerOrigin.ts:408-409 — current
const exitOpacity = animate(opacity, 0, {duration: 0.17, ease: [0.4, 0, 1, 1]});
const exitBackdrop = animate(backdropProgress, 0, {duration: 0.19, ease: 'easeOut'});
```

2. Built-in CSS / Motion easings (`ease-out`, `'easeOut'`, `ease`) and scattered hand-typed `cubic-bezier(0.16, 1, 0.3, 1)` curves appear without shared tokens:

```ts
// src/lib/triggerOrigin.ts:188, 344-345, 375, 547-548 — current
const ctrl = animate(panelEl, {opacity: [0, 1]}, {duration: 0.18, ease: 'easeOut'});
...
animate(opacity, 1, {duration: 0.18, ease: 'easeOut'}),
animate(backdropProgress, 1, {duration: 0.18, ease: 'easeOut'}),
...
animate(opacity, 1, {duration: 0.18, ease: [0.16, 1, 0.3, 1]}),
...
const opacityAnim = animate(opacity, 0, {duration: 0.2, ease: 'easeOut'});
const backdropAnim = animate(backdropProgress, 0, {duration: 0.2, ease: 'easeOut'});
```

```tsx
// src/components/FloatingPopover.tsx:139 — current
transition={{duration: 0.16, ease: [0.16, 1, 0.3, 1]}}

// src/components/QuickEntryModal.tsx:618 & 1026 — current
transition={{duration: 0.16, ease: [0.16, 1, 0.3, 1]}}
...
transition={{duration: 0.16, ease: 'easeOut'}}

// src/views/SettingsView.tsx:1124 & 1154 — current
transition={{duration: 0.2, ease: 'easeOut'}}
...
transition={{duration: 0.22, ease: 'easeOut'}}
```

```css
/* src/index.css:54, 60, 250-252, 629-655 — current */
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
...
.surface-interactive {
  transition: border-color 180ms cubic-bezier(0.16, 1, 0.3, 1),
    box-shadow 200ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 180ms cubic-bezier(0.16, 1, 0.3, 1);
}
...
.animate-fade-in {
  animation: fade-in 180ms ease-out both;
}

.animate-origin-top {
  transform-origin: top center;
  animation: disclosure-from-top 220ms cubic-bezier(0.16, 1, 0.3, 1) both;
}
```

## Target

Define shared tokens in `:root` (`src/index.css`) and `MOTION_EASINGS` (`src/lib/fluidPhysics.ts`), and migrate all exits and UI curves to `--ease-out` (`cubic-bezier(0.23, 1, 0.32, 1)`):

```css
/* target tokens in :root of src/index.css */
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
```

```ts
/* target export in src/lib/fluidPhysics.ts */
export const MOTION_EASINGS = {
  easeOut: [0.23, 1, 0.32, 1] as const,
  easeInOut: [0.77, 0, 0.175, 1] as const,
  drawer: [0.32, 0.72, 0, 1] as const,
} as const;
```

Zero occurrences of `'easeIn'`, `'easeOut'`, `ease-out`, or `[0.4, 0, 1, 1]` on UI transitions or exits.

## Repo conventions to follow

- CSS design tokens live in `:root` in `src/index.css:111-146`.
- Shared Motion constants live in `src/lib/fluidPhysics.ts:95-108` (`FLUID_SPRINGS`).
- Exemplar: `src/components/FloatingPopover.tsx:139` uses a single `duration: 0.16` transition object for enter and exit; swap its `ease` array to `MOTION_EASINGS.easeOut`.

## Steps

1. In `src/index.css:111-146`, add the three easing tokens inside `:root` right after `--radius: 0.625rem;`:
   ```css
     --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
     --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
     --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
   ```
2. In `src/index.css`:
   - Line `54`: replace `transition-timing-function: cubic-bezier(0.16, 1, 0.3, 1);` with `transition-timing-function: var(--ease-out);`.
   - Line `60`: replace `transition-timing-function: ease-out;` with `transition-timing-function: var(--ease-out);`.
   - Lines `250-252`: replace all three `cubic-bezier(0.16, 1, 0.3, 1)` occurrences with `var(--ease-out)`.
   - Line `630`: change `animation: fade-in 180ms ease-out both;` to `animation: fade-in 180ms var(--ease-out) both;`.
   - Lines `639, 644, 649, 654`: replace `cubic-bezier(0.16, 1, 0.3, 1)` with `var(--ease-out)` on `.animate-origin-top`, `.animate-origin-top-left`, `.animate-origin-left`, and `.animate-origin-right`.
3. In `src/lib/fluidPhysics.ts` (above `FLUID_SPRINGS` around line `95`), export `MOTION_EASINGS`:
   ```ts
   export const MOTION_EASINGS = {
     /** Strong ease-out for UI entrances, exits, and state responses */
     easeOut: [0.23, 1, 0.32, 1] as const,
     /** Strong ease-in-out for on-screen movement and morphing */
     easeInOut: [0.77, 0, 0.175, 1] as const,
     /** iOS-like drawer / sheet curve */
     drawer: [0.32, 0.72, 0, 1] as const,
   } as const;
   ```
4. In `src/lib/triggerOrigin.ts`:
   - Import `MOTION_EASINGS` from `./fluidPhysics` (around lines `11-20`).
   - Line `188`: replace `ease: 'easeOut'` with `ease: MOTION_EASINGS.easeOut`.
   - Lines `344-345`: replace `ease: 'easeOut'` with `ease: MOTION_EASINGS.easeOut`.
   - Line `375`: replace `ease: [0.16, 1, 0.3, 1]` with `ease: MOTION_EASINGS.easeOut`.
   - Lines `391-392`: replace `ease: 'easeIn'` with `ease: MOTION_EASINGS.easeOut`.
   - Lines `408-409`: replace `ease: [0.4, 0, 1, 1]` and `ease: 'easeOut'` with `ease: MOTION_EASINGS.easeOut`.
   - Lines `547-548`: replace `ease: 'easeOut'` with `ease: MOTION_EASINGS.easeOut`.
5. In `src/components/FloatingPopover.tsx`:
   - Import `MOTION_EASINGS` from `'../lib/fluidPhysics'`.
   - Line `139`: change `transition={{duration: 0.16, ease: [0.16, 1, 0.3, 1]}}` to `transition={{duration: 0.16, ease: MOTION_EASINGS.easeOut}}`.
6. In `src/components/QuickEntryModal.tsx`:
   - Import `MOTION_EASINGS` from `'../lib/fluidPhysics'`.
   - Line `618`: change `ease: [0.16, 1, 0.3, 1]` to `ease: MOTION_EASINGS.easeOut`.
   - Line `1026`: change `transition={{duration: 0.16, ease: 'easeOut'}}` to `transition={{duration: 0.16, ease: MOTION_EASINGS.easeOut}}`.
7. In `src/views/SettingsView.tsx`:
   - Import `MOTION_EASINGS` from `'../lib/fluidPhysics'`.
   - Lines `1124` and `1154`: change `ease: 'easeOut'` to `ease: MOTION_EASINGS.easeOut`.

## Boundaries

- Do NOT modify `src/context/ToastContext.tsx` (Sonner's built-in 400ms `ease` is a documented exception).
- Do NOT modify any file under `src/components/evilcharts/` or `.animate-view-enter` / `.animate-fade-in` keyframes structure beyond timing function updates.
- Do NOT change component markup or add dependencies.
- If any line has drifted since commit `c933b36`, STOP and report instead of improvising.

## Verification

- **Mechanical**: Run `npm run lint`, `npm test`, and `npm run build` — expect 0 TypeScript errors, 20/20 tests passing, clean Vite build. Grep `src/lib/triggerOrigin.ts`, `src/components/QuickEntryModal.tsx`, `src/views/SettingsView.tsx`, and `src/index.css` for `easeIn`, `ease-in`, `'easeOut'`, and `ease-out` outside ECharts/shimmer-sweep comments — expect 0 matches.
- **Feel check**: Run `npm run dev`, open Command Palette or Quick Entry, and click the backdrop or close button.
  - Confirm dismissal starts crisply with zero initial hesitation (no slow start before fading out).
  - In Chrome DevTools Animations panel at 10% speed, trigger sheet close, Quick Entry cadence tray toggle, and Settings CSV export tray — confirm opacity and panel transform begin moving on the very first frame of exit.
  - Toggle `prefers-reduced-motion` in DevTools Rendering panel and close a sheet — confirm the reduced-motion fade-out starts immediately rather than dragging with `easeIn`.
- **Done when**: Shared `--ease-out`, `--ease-in-out`, `--ease-drawer` tokens and `MOTION_EASINGS` exist, all sheet/tray/popover exits use `cubic-bezier(0.23, 1, 0.32, 1)`, and `lint` + `test` + `build` pass cleanly.
