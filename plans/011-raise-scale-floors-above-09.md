# 011 — Raise entrance scale floors to 0.92–0.94

- **Status**: TODO
- **Commit**: c933b36
- **Severity**: MEDIUM
- **Category**: Physicality & origin
- **Estimated scope**: 3 files (`src/components/QuickEntryModal.tsx`, `src/lib/triggerGeometry.ts`, `src/lib/triggerOrigin.test.ts`), tiny targeted edits

## Problem

Nothing in physical UI should pop from near-nothing (`< 0.9` scale looks cartoonish). Two places start below `0.9`:

```tsx
// src/components/QuickEntryModal.tsx:1082-1091 — current
                  {justSaved ? (
                    <motion.span
                      initial={{scale: 0.72, opacity: 0}}
                      animate={{scale: 1, opacity: 1}}
                      transition={{type: 'spring', stiffness: 520, damping: 24}}
                      className="inline-flex items-center gap-1.5"
                    >
                      <Check className="h-4 w-4 stroke-[2.5]" />
                      <span>Saved</span>
                    </motion.span>
```

```ts
// src/lib/triggerGeometry.ts:60-85 — current
  if (!triggerRect) {
    return {
      originX: panelRect.width / 2,
      originY: panelRect.height,
      fromX: 0,
      fromY: 28,
      fromScale: 0.88,
      source: 'fallback',
    };
  }
  ...
  return {
    originX,
    originY,
    fromX,
    fromY,
    fromScale: 0.86,
    source: 'trigger',
  };
```

## Target

All initial scales stay within the `0.9–0.97` range:
- `QuickEntryModal` Saved badge: starts at `scale: 0.94, opacity: 0` (or `opacity: 0` only when `prefersReduced`) and settles cleanly in `180ms` `cubic-bezier(0.23, 1, 0.32, 1)`.
- `triggerGeometry.ts`: dialog `fromScale` is `0.92` (`source: 'trigger'`) and `0.93` (`source: 'fallback'`).

## Repo conventions to follow

- `src/lib/triggerGeometry.ts:35,55` already sets `fromScale: 0.94` for `'disclosure'` mode, and `src/components/FloatingPopover.tsx:123` uses `scale: 0.94`.
- Unit tests in `src/lib/triggerOrigin.test.ts` validate `computeTriggerOriginGeometry` output.

## Steps

1. In `src/lib/triggerGeometry.ts`:
   - Line `66`: change `fromScale: 0.88,` to `fromScale: 0.93,`.
   - Line `83`: change `fromScale: 0.86,` to `fromScale: 0.92,`.
2. In `src/components/QuickEntryModal.tsx:1083-1088` (if `useReducedMotion` is not imported yet in `QuickEntryModal.tsx`, import `useReducedMotion` from `'motion/react'` and call `const prefersReduced = useReducedMotion();`):
   ```tsx
   <motion.span
     initial={prefersReduced ? {opacity: 0} : {scale: 0.94, opacity: 0}}
     animate={prefersReduced ? {opacity: 1} : {scale: 1, opacity: 1}}
     transition={{duration: 0.18, ease: [0.23, 1, 0.32, 1]}}
     className="inline-flex items-center gap-1.5"
   >
   ```
3. In `src/lib/triggerOrigin.test.ts`, add explicit assertions in the first `test(...)` (`lines 6-53`) checking `assert.ok(tl.fromScale >= 0.9 && tl.fromScale <= 0.97)` (and fallback `>= 0.9`) so regressions below `0.9` are caught automatically.

## Boundaries

- Do NOT alter `FloatingPopover.tsx` (`scale: 0.94` is already compliant) or `GuidedTourOverlay.tsx` (`scale: 0.93` / `0.96`).
- Do NOT change trigger offset (`fromX` / `fromY`) calculations in `src/lib/triggerGeometry.ts`.
- Do NOT add dependencies.

## Verification

- **Mechanical**: Run `npm run lint`, `npm test`, and `npm run build`.
- **Feel check**: Run `npm run dev`.
  - Click `New Transaction` (desktop or mobile `+`) at 10% speed in DevTools Animations — confirm the sheet emerges naturally from `0.92` scale out of the button instead of shrinking down into a tiny dot.
  - Submit a Quick Entry (`"100 coffee"`) — confirm `"Saved"` badge crisply confirms from `0.94` in `180ms` without cartoonish overshoot.
- **Done when**: Every dialog and Saved badge entrance starts at `scale >= 0.92`, `triggerOrigin.test.ts` asserts the floor, and `lint` + `test` + `build` pass cleanly.
