# 004 — Add multi-touch pointer guard to useFluidSheet drag

- **Status**: TODO
- **Commit**: c933b36
- **Severity**: HIGH
- **Category**: Interruptibility
- **Estimated scope**: 2 files (`src/lib/triggerOrigin.ts`, `src/lib/triggerOrigin.test.ts`), tiny fix + unit test

## Problem

`useFluidSheet`'s `onPointerDown` handler tracks only a single active `pointerId` in `dragStateRef.current`, but never checks whether a drag pointer is already active before overwriting `dragStateRef.current`:

```ts
// src/lib/triggerOrigin.ts:431-459 — current
  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (!enableDrag || prefersReducedMotion()) return;
      // Ignore secondary mouse buttons
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      // Never swallow taps on header buttons/inputs
      if (e.target instanceof Element && e.target.closest('button, a, input, select, textarea')) {
        return;
      }

      // Interrupt any running spring immediately from the live presentation value!
      stopAnimations();
      isExitingRef.current = false;
      dismissedByDragRef.current = false;

      const panelHeight = panelRef.current?.getBoundingClientRect().height || 420;
      const currentY = y.get();

      dragStateRef.current = {
        pointerId: e.pointerId,
        startClientY: e.clientY,
        startPanelY: currentY,
        panelHeight,
        committed: false,
        crossedDismiss: false,
        tracker: new VelocityTracker(),
      };
      dragStateRef.current.tracker.reset(e.clientX, e.clientY, e.timeStamp || performance.now());
    },
    [enableDrag, stopAnimations, y]
  );
```

If a second finger touches the sheet header while the first finger is dragging, `pointerId` and `startClientY` get overwritten mid-gesture, snapping the sheet position violently when either finger moves or lifts.

## Target

`onPointerDown` ignores secondary pointers whenever `dragStateRef.current.pointerId !== null`, preserving the active finger's drag continuity and velocity tracking.

```ts
// src/lib/triggerOrigin.ts — target helper & guard
export function shouldAcceptDragPointerDown(
  activePointerId: number | null,
  enableDrag: boolean,
  reducedMotion: boolean
): boolean {
  return enableDrag && !reducedMotion && activePointerId === null;
}
```

## Repo conventions to follow

- Unit tests in `src/lib/triggerOrigin.test.ts` use `node:test` and `node:assert/strict` against pure helpers (since tests run under Node `tsx --test` with no DOM).
- Exemplar: `src/lib/triggerOrigin.test.ts:1-66` tests pure geometry functions imported directly from `./triggerGeometry`.

## Steps

1. In `src/lib/triggerOrigin.ts`:
   - Export a tiny pure predicate `shouldAcceptDragPointerDown(activePointerId: number | null, enableDrag: boolean, reducedMotion: boolean): boolean` near `useFluidSheet` (or import from `./triggerGeometry` if you prefer keeping DOM/React imports separate — **important**: check whether `npm test` runs `tsx --test src/lib/triggerOrigin.test.ts` cleanly if `triggerOrigin.test.ts` imports `./triggerOrigin` directly vs. `./triggerGeometry`! Because `triggerOrigin.ts` imports `motion/react` and `react`, place `shouldAcceptDragPointerDown` in `src/lib/fluidPhysics.ts` and re-export from `src/lib/triggerOrigin.ts` so `triggerOrigin.test.ts` can import it directly from `./fluidPhysics` without pulling JSX/DOM runtime!).
   - Put the helper in `src/lib/fluidPhysics.ts`:
     ```ts
     export function shouldAcceptDragPointerDown(
       activePointerId: number | null,
       enableDrag: boolean,
       reducedMotion: boolean
     ): boolean {
       return enableDrag && !reducedMotion && activePointerId === null;
     }
     ```
   - In `src/lib/triggerOrigin.ts:433`, import `shouldAcceptDragPointerDown` from `./fluidPhysics` and replace:
     `if (!enableDrag || prefersReducedMotion()) return;`
     with:
     `if (!shouldAcceptDragPointerDown(dragStateRef.current.pointerId, enableDrag, prefersReducedMotion())) return;`
2. In `src/lib/triggerOrigin.test.ts`, add a unit test verifying `shouldAcceptDragPointerDown`:
   - Returns `true` when `activePointerId === null`, `enableDrag === true`, `reducedMotion === false`.
   - Returns `false` when `activePointerId !== null` (second finger down mid-drag).
   - Returns `false` when `enableDrag === false` or `reducedMotion === true`.

## Boundaries

- Do NOT modify `onPointerMove` or `finishDrag` velocity/threshold math in `src/lib/triggerOrigin.ts:463-579`.
- Do NOT add `jsdom`, `@testing-library/react`, or any new dependencies.
- Do NOT modify components that consume `useFluidSheet`.

## Verification

- **Mechanical**: Run `npm run lint`, `npm test` (confirm the new test runs and total test count passes cleanly), and `npm run build`.
- **Feel check**: Open the app on a touch device or Chrome DevTools Touch Emulation (`QuickEntryModal` or `CommandPaletteModal`), drag the handle halfway down with pointer 1, and tap the drag header with a second pointer.
  - Confirm the sheet stays locked to pointer 1 and never jumps or resets its `y` offset.
- **Done when**: `onPointerDown` ignores secondary pointers while `pointerId !== null`, the unit test passes, and `lint` + `build` pass.
