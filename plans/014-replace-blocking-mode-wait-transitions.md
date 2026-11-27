# 014 — Replace blocking `AnimatePresence mode="wait"` swaps

- **Status**: TODO
- **Commit**: c933b36
- **Severity**: LOW
- **Category**: Interruptibility
- **Estimated scope**: 3 files (`src/views/OverviewView.tsx`, `src/components/GuidedTourOverlay.tsx`, `src/components/OnboardingCarouselModal.tsx`), small edits

## Problem

Three places wrap dynamic content changes in `<AnimatePresence mode="wait">`, which blocks the entering state until the exiting element finishes its exit animation (doubling latency on rapid clicks):

```tsx
// src/views/OverviewView.tsx:460-473 — current
              <div className="min-w-[82px] text-center overflow-hidden">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={selectedMonth}
                    initial={prefersReducedMotion ? false : {opacity: 0, y: 4}}
                    animate={{opacity: 1, y: 0}}
                    exit={prefersReducedMotion ? undefined : {opacity: 0, y: -4}}
                    transition={{duration: 0.16, ease: [0.16, 1, 0.3, 1]}}
                    className="inline-block px-1 text-xs font-semibold text-[#4E5D6C] dark:text-[#9AA8B6] whitespace-nowrap"
                  >
                    {formatMonthLabel(selectedMonth, true)}
                  </motion.span>
                </AnimatePresence>
              </div>
```

```tsx
// src/components/GuidedTourOverlay.tsx:591-600 — current
                {/* Directional Step Copy */}
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={step.id}
                    initial={prefersReduced ? {opacity: 0} : {opacity: 0, x: direction * 10}}
                    animate={prefersReduced ? {opacity: 1} : {opacity: 1, x: 0}}
                    exit={prefersReduced ? {opacity: 0} : {opacity: 0, x: direction * -8}}
                    transition={{duration: 0.14, ease: [0.16, 1, 0.3, 1]}}
                    className="space-y-2.5"
                  >
```

```tsx
// src/components/OnboardingCarouselModal.tsx:321-334 — current
            <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 pb-4">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={slideIdx}
                  drag={prefersReduced ? false : 'x'}
                  dragConstraints={{left: 0, right: 0}}
                  dragElastic={0.18}
                  onDragEnd={handleDragEnd}
                  initial={prefersReduced ? {opacity: 0} : {opacity: 0, x: direction * 28}}
                  animate={prefersReduced ? {opacity: 1} : {opacity: 1, x: 0}}
                  exit={prefersReduced ? {opacity: 0} : {opacity: 0, x: direction * -24}}
                  transition={{duration: 0.22, ease: [0.16, 1, 0.3, 1]}}
                  className="space-y-5"
                >
```

## Target

1. **OverviewView month stepper (`src/views/OverviewView.tsx:460-473`)**: Remove `<AnimatePresence mode="wait">` so stepping rapidly through months (`<` / `>`) updates the label immediately (`0ms`), matching `BudgetView.tsx:220` and `TransactionsView.tsx:1056`.
2. **GuidedTourOverlay copy & OnboardingCarouselModal slides**: Replace `mode="wait"` with non-blocking `mode="popLayout"` inside a `relative` wrapper container so rapid clicks interrupt cleanly without doubling latency. Mask crossfades with subtle `filter: 'blur(2px)'` (`< 20px` blur ceiling) on entering/exiting states (omitted under `prefersReduced`) to prevent double-exposed overlapping text during concurrent transition.

## Repo conventions to follow

- `src/views/BudgetView.tsx:220-222` and `src/views/TransactionsView.tsx:1056` render month stepper labels directly with zero `AnimatePresence`.
- When using `AnimatePresence mode="popLayout"`, Motion positions exiting elements with `position: absolute` — the immediate parent container must carry `relative` (and `overflow-hidden` if desired) so the exiting child anchors directly over the entering child without jumping to the viewport corner.

## Steps

1. In `src/views/OverviewView.tsx:460-473`:
   - Replace the `<AnimatePresence mode="wait">...</AnimatePresence>` block inside `<div className="min-w-[82px] text-center overflow-hidden">` with a static `<span className="inline-block px-1 text-xs font-semibold text-[#4E5D6C] dark:text-[#9AA8B6] whitespace-nowrap">{formatMonthLabel(selectedMonth, true)}</span>`.
   - Remove unused `AnimatePresence` import on `line 24` if no other `AnimatePresence` exists in `OverviewView.tsx` (verify before removing — check for other matches in `OverviewView.tsx`).
2. In `src/components/GuidedTourOverlay.tsx:591-600`:
   - Wrap `<AnimatePresence mode="popLayout" initial={false}>` in `<div className="relative">`:
     ```tsx
     <div className="relative">
       <AnimatePresence mode="popLayout" initial={false}>
         <motion.div
           key={step.id}
           initial={
             prefersReduced
               ? {opacity: 0}
               : {opacity: 0, x: direction * 10, filter: 'blur(2px)'}
           }
           animate={
             prefersReduced
               ? {opacity: 1}
               : {opacity: 1, x: 0, filter: 'blur(0px)'}
           }
           exit={
             prefersReduced
               ? {opacity: 0}
               : {opacity: 0, x: direction * -8, filter: 'blur(2px)'}
           }
           transition={{duration: 0.16, ease: [0.23, 1, 0.32, 1]}}
           className="space-y-2.5"
         >
     ```
3. In `src/components/OnboardingCarouselModal.tsx:321-334`:
   - Add `relative` to the scroll container on `line 321`: `className="relative flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 pb-4"`.
   - Change `mode="wait"` on `line 322` to `mode="popLayout"`.
   - Update `initial`, `animate`, `exit`, and `transition` (`lines 329-332`):
     ```tsx
     initial={prefersReduced ? {opacity: 0} : {opacity: 0, x: direction * 24, filter: 'blur(2px)'}}
     animate={prefersReduced ? {opacity: 1} : {opacity: 1, x: 0, filter: 'blur(0px)'}}
     exit={prefersReduced ? {opacity: 0} : {opacity: 0, x: direction * -20, filter: 'blur(2px)'}}
     transition={{duration: 0.18, ease: [0.23, 1, 0.32, 1]}}
     ```

## Boundaries

- Do NOT use blur values above `2px` (`filter: blur(2px)` stays well under the `20px` ceiling).
- Do NOT apply `popLayout` on top-level dialog backdrops.
- Do NOT add dependencies.

## Verification

- **Mechanical**: Run `npm run lint`, `npm test`, and `npm run build`. Grep `src/` for `mode="wait"` — expect 0 matches.
- **Feel check**: Run `npm run dev`.
  - Click Previous/Next month 5 times rapidly on **Overview**: confirm the month label changes immediately on every click without stalling between clicks.
  - Click Next/Back rapidly in the **Interactive Tour** and **Welcome Carousel**: confirm steps transition immediately without waiting for the previous slide to finish leaving, and check at 10% DevTools playback speed that overlapping text shows no ugly double-exposure or layout jump. *(Note: crossfade feel must be verified visually — adjust or remove `blur(2px)` only if text rasterization looks soft on low-DPI displays.)*
- **Done when**: Zero `mode="wait"` calls remain, rapid clicks never stall, and `lint` + `test` + `build` pass cleanly.
