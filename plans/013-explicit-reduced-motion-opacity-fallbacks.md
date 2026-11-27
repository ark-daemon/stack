# 013 — Add explicit `useReducedMotion` opacity-only fallbacks on animated trays and pills

- **Status**: TODO
- **Commit**: c933b36
- **Severity**: MEDIUM
- **Category**: Accessibility
- **Estimated scope**: 4 files (`src/App.tsx`, `src/components/QuickEntryModal.tsx`, `src/views/SettingsView.tsx`, `src/components/GuidedTourOverlay.tsx`), small conditional branches

## Problem

Although `<MotionConfig reducedMotion="user">` wraps `src/App.tsx`, several `motion.div` elements rely on implicit `MotionConfig` behavior instead of explicit `useReducedMotion()` branches, leaving `height: 0` or `scale` configs active or risking abrupt pops without clean `opacity` fades for comprehension:

```tsx
// src/App.tsx:1498-1505 — current
            <motion.div
              key="paused-tour-pill"
              initial={{opacity: 0, y: -12, scale: 0.95}}
              animate={{opacity: 1, y: 0, scale: 1}}
              exit={{opacity: 0, y: -10, scale: 0.95}}
              transition={FLUID_SPRINGS.disclosure}
```

```tsx
// src/components/QuickEntryModal.tsx:614-619 — current
                      <motion.div
                        key="currency-tray"
                        initial={{opacity: 0, height: 0, scale: 0.97}}
                        animate={{opacity: 1, height: 'auto', scale: 1}}
                        exit={{opacity: 0, height: 0, scale: 0.97}}
                        transition={{duration: 0.16, ease: [0.16, 1, 0.3, 1]}}

// src/components/QuickEntryModal.tsx:1022-1027 — current
                        <motion.div
                          key="cadence-row"
                          initial={{opacity: 0, height: 0}}
                          animate={{opacity: 1, height: 'auto'}}
                          exit={{opacity: 0, height: 0}}
                          transition={{duration: 0.16, ease: 'easeOut'}}
```

```tsx
// src/views/SettingsView.tsx:1119-1126 — current
                  <motion.div
                    key="csv-export-progress"
                    initial={{opacity: 0, height: 0}}
                    animate={{opacity: 1, height: 'auto'}}
                    exit={{opacity: 0, height: 0}}
                    transition={{duration: 0.2, ease: 'easeOut'}}
```

```tsx
// src/components/GuidedTourOverlay.tsx:552-557 — current
                    <motion.div
                      initial={{opacity: 0, height: 0, scale: 0.97}}
                      animate={{opacity: 1, height: 'auto', scale: 1}}
                      exit={{opacity: 0, height: 0, scale: 0.97}}
                      transition={{duration: 0.14, ease: [0.16, 1, 0.3, 1]}}
```

## Target

Under `prefers-reduced-motion: reduce`, drop `y`, `scale`, and `height` expansion motion while preserving a gentle `160ms` `opacity` cross-fade (`cubic-bezier(0.23, 1, 0.32, 1)`):

```tsx
/* target reduced-motion branch pattern */
initial={prefersReduced ? {opacity: 0} : { ... }}
animate={prefersReduced ? {opacity: 1} : { ... }}
exit={prefersReduced ? {opacity: 0} : { ... }}
transition={prefersReduced ? {duration: 0.16, ease: [0.23, 1, 0.32, 1]} : ...}
```

## Repo conventions to follow

- Exemplar in this codebase: `src/components/WelcomeNameModal.tsx:95-98` checks `const prefersReduced = useReducedMotion()` and branches `initial`, `animate`, `exit`, and `transition` explicitly between `{opacity: ...}` and spatial transforms.
- Also `src/components/FloatingPopover.tsx:118-138` uses this exact pattern.

## Steps

1. In `src/App.tsx`:
   - Import `useReducedMotion` alongside `AnimatePresence, motion, MotionConfig` at `line 35`.
   - Inside `StakdShell` (around `line 304`), add `const prefersReduced = useReducedMotion();`.
   - At `lines 1498-1504` (`paused-tour-pill`), branch on `prefersReduced`:
     ```tsx
     <motion.div
       key="paused-tour-pill"
       initial={prefersReduced ? {opacity: 0} : {opacity: 0, y: -12, scale: 0.95}}
       animate={prefersReduced ? {opacity: 1} : {opacity: 1, y: 0, scale: 1}}
       exit={prefersReduced ? {opacity: 0} : {opacity: 0, y: -10, scale: 0.95}}
       transition={
         prefersReduced
           ? {duration: 0.16, ease: [0.23, 1, 0.32, 1]}
           : FLUID_SPRINGS.disclosure
       }
     ```
2. In `src/components/QuickEntryModal.tsx`:
   - Import `useReducedMotion` from `'motion/react'` (check top imports) and call `const prefersReduced = useReducedMotion();` inside `QuickEntryModal`.
   - At `lines 614-619` (`currency-tray`), branch on `prefersReduced`:
     ```tsx
     <motion.div
       key="currency-tray"
       initial={prefersReduced ? {opacity: 0} : {opacity: 0, height: 0, scale: 0.97}}
       animate={prefersReduced ? {opacity: 1} : {opacity: 1, height: 'auto', scale: 1}}
       exit={prefersReduced ? {opacity: 0} : {opacity: 0, height: 0, scale: 0.97}}
       transition={{duration: 0.16, ease: [0.23, 1, 0.32, 1]}}
     ```
   - At `lines 1022-1027` (`cadence-row`), branch on `prefersReduced`:
     ```tsx
     <motion.div
       key="cadence-row"
       initial={prefersReduced ? {opacity: 0} : {opacity: 0, height: 0}}
       animate={prefersReduced ? {opacity: 1} : {opacity: 1, height: 'auto'}}
       exit={prefersReduced ? {opacity: 0} : {opacity: 0, height: 0}}
       transition={{duration: 0.16, ease: [0.23, 1, 0.32, 1]}}
     ```
3. In `src/views/SettingsView.tsx`:
   - Import `useReducedMotion` from `'motion/react'` and call `const prefersReduced = useReducedMotion();` inside `SettingsView`.
   - At `lines 1119-1126` (`csv-export-progress`), branch on `prefersReduced`:
     ```tsx
     <motion.div
       key="csv-export-progress"
       initial={prefersReduced ? {opacity: 0} : {opacity: 0, height: 0}}
       animate={prefersReduced ? {opacity: 1} : {opacity: 1, height: 'auto'}}
       exit={prefersReduced ? {opacity: 0} : {opacity: 0, height: 0}}
       transition={{duration: 0.16, ease: [0.23, 1, 0.32, 1]}}
     ```
4. In `src/components/GuidedTourOverlay.tsx`:
   - `prefersReduced` is already declared at `line 66`.
   - At `lines 552-557` (quick-jump directory), branch on `prefersReduced`:
     ```tsx
     <motion.div
       initial={prefersReduced ? {opacity: 0} : {opacity: 0, height: 0, scale: 0.97}}
       animate={prefersReduced ? {opacity: 1} : {opacity: 1, height: 'auto', scale: 1}}
       exit={prefersReduced ? {opacity: 0} : {opacity: 0, height: 0, scale: 0.97}}
       transition={{duration: 0.14, ease: [0.23, 1, 0.32, 1]}}
     ```

## Boundaries

- Do NOT remove `<MotionConfig reducedMotion="user">` in `src/App.tsx:1588`.
- Do NOT alter `WelcomeNameModal.tsx` or `FloatingPopover.tsx` (already use this pattern cleanly).
- Do NOT add new dependencies.

## Verification

- **Mechanical**: Run `npm run lint`, `npm test`, and `npm run build`.
- **Feel check**: Enable `prefers-reduced-motion: reduce` in Chrome DevTools Rendering panel and set Animations speed to 10%:
  - Toggle the currency pill and Recurring switch inside `QuickEntryModal`, launch a CSV export in **Settings**, toggle the step directory inside `GuidedTourOverlay`, and pause the tour to reveal the top pill.
  - Confirm none of those 5 elements slide vertically (`y`) or scale/expand in height — instead, each cleanly fades in/out (`opacity: 0 ↔ 1`) over `160ms`.
- **Done when**: All 5 containers branch explicitly on `useReducedMotion()` for opacity-only feedback under reduced motion, and `lint` + `test` + `build` pass cleanly.
