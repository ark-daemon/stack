# 005 — Drive sheet background depth directly on `.app-canvas`

- **Status**: TODO
- **Commit**: c933b36
- **Severity**: HIGH
- **Category**: Performance
- **Estimated scope**: 3 files (`src/lib/fluidPhysics.ts`, `src/App.tsx`, `src/index.css`), small refactor

## Problem

While any sheet or modal opens or drags, `useFluidSheet` streams `backdropProgress` on every animation frame into `setSheetDepth()`, which calls `root.style.setProperty('--sheet-depth', ...)` on `<html>`:

```ts
// src/lib/fluidPhysics.ts:116-146 — current
function syncRootSheetDepth() {
  if (typeof document === 'undefined') return;
  let maxDepth = 0;
  for (const depth of activeSheetDepths.values()) {
    if (depth > maxDepth) maxDepth = depth;
  }
  const root = document.documentElement;
  if (maxDepth <= 0.001) {
    root.style.removeProperty('--sheet-depth');
    root.removeAttribute('data-sheet-active');
  } else {
    root.style.setProperty('--sheet-depth', maxDepth.toFixed(4));
    root.setAttribute('data-sheet-active', 'true');
  }
}
```

Updating a custom property on `<html>` invalidates style calculation across the entire DOM tree every frame, and on viewports `< 1024px` it also animates `border-radius`:

```css
/* src/index.css:168-181 — current */
.app-canvas {
  transform-origin: center top;
}

html[data-sheet-active="true"] .app-canvas {
  transform: scale(calc(1 - var(--sheet-depth, 0) * 0.014));
  will-change: transform;
}

@media (max-width: 1023px) {
  html[data-sheet-active="true"] .app-canvas {
    border-radius: calc(var(--sheet-depth, 0) * 18px);
  }
}

/* src/index.css:688-692 — current */
@media (prefers-reduced-motion: reduce) {
  .app-canvas {
    transform: none !important;
    border-radius: 0 !important;
  }
```

```tsx
// src/App.tsx:912 — current
      <div className="app-canvas min-h-screen">
```

## Target

Apply `transform: scale(...)` directly to the `.app-canvas` element node on GPU without mutating CSS custom properties on `<html>` or animating `border-radius`:

```ts
/* target in src/lib/fluidPhysics.ts */
let appCanvasEl: HTMLElement | null = null;

export function registerAppCanvas(el: HTMLElement | null) {
  appCanvasEl = el;
  syncRootSheetDepth();
}

function resolveAppCanvas(): HTMLElement | null {
  if (appCanvasEl && appCanvasEl.isConnected) return appCanvasEl;
  if (typeof document === 'undefined') return null;
  return document.querySelector<HTMLElement>('.app-canvas');
}

function syncRootSheetDepth() {
  if (typeof document === 'undefined') return;
  let maxDepth = 0;
  for (const depth of activeSheetDepths.values()) {
    if (depth > maxDepth) maxDepth = depth;
  }
  const canvas = resolveAppCanvas();
  if (!canvas) return;
  if (maxDepth <= 0.001 || prefersReducedMotion()) {
    canvas.style.removeProperty('transform');
    canvas.style.removeProperty('will-change');
  } else {
    const scaleVal = (1 - maxDepth * 0.014).toFixed(5);
    canvas.style.willChange = 'transform';
    canvas.style.transform = `scale(${scaleVal})`;
  }
}
```

## Repo conventions to follow

- Canvas depth orchestration lives inside `src/lib/fluidPhysics.ts` (`setSheetDepth`, `clearSheetDepth`), leaving callers (`useFluidSheet` in `src/lib/triggerOrigin.ts`) unchanged cleanly.
- Keeping `.app-canvas { transform-origin: center top; }` in `src/index.css:168-170` preserves visual push-back alignment.

## Steps

1. In `src/lib/fluidPhysics.ts`:
   - Update comment on line `8` from `(--sheet-depth)` to `(direct .app-canvas transform)`.
   - Replace lines `111-130` with `appCanvasEl`, `export function registerAppCanvas(el: HTMLElement | null)`, `resolveAppCanvas()`, and `syncRootSheetDepth()` writing `transform` and `willChange` directly to `.app-canvas` (zero writes to `document.documentElement.style` or `data-sheet-active`).
2. In `src/App.tsx`:
   - Import `registerAppCanvas` from `'./lib/fluidPhysics'`.
   - At `line 912`, attach the callback ref: `<div ref={registerAppCanvas} className="app-canvas min-h-screen">`.
3. In `src/index.css`:
   - Delete `html[data-sheet-active="true"] .app-canvas` and the `@media (max-width: 1023px)` `border-radius` block (`src/index.css:172-181`).
   - In `@media (prefers-reduced-motion: reduce)` (`src/index.css:689-692`), remove `border-radius: 0 !important;`, keeping only:
     ```css
       .app-canvas {
         transform: none !important;
       }
     ```

## Boundaries

- Do NOT modify `setSheetDepth` or `clearSheetDepth` call signatures — `useFluidSheet` in `src/lib/triggerOrigin.ts` must continue to work untouched.
- Do NOT touch any `fixed` dock/modal/backdrop elements outside `.app-canvas`.
- Do NOT add dependencies.

## Verification

- **Mechanical**: Run `npm run lint`, `npm test`, and `npm run build`. Grep `src/` for `--sheet-depth` and `data-sheet-active` and confirm 0 matches outside comments.
- **Feel check**: Run `npm run dev`, open `SheetModal` ("More" on mobile or Quick Entry on desktop), drag the sheet up and down, and open Chrome DevTools Performance trace.
  - Confirm `.app-canvas` smoothly scales down/up (`1 → 0.986`) during drag with zero "Recalculate Style" storms on `<html>` or child rows.
  - Confirm `prefers-reduced-motion: reduce` keeps `.app-canvas` unscaled (`transform: none`).
- **Done when**: `--sheet-depth` and `data-sheet-active` are gone, `.app-canvas` scales via direct element transform, and `lint` + `test` + `build` pass cleanly.
