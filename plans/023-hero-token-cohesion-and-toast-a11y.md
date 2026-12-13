# 023 — Consolidate Hero easing tokens and add reduced-motion + asymmetric exit on preview toast

- **Status**: DONE
- **Commit**: 05f5979
- **Severity**: MEDIUM
- **Category**: Cohesion & Tokens / Accessibility (Finding #7)
- **Estimated scope**: 1 file (`src/dev/HeroLabPreview.tsx`), small (~25 lines changed)

## Problem

1. **Duplicated hand-typed easing curves**: `cubic-bezier(0.23, 1, 0.32, 1)` is hand-typed 6 times across `src/dev/HeroLabPreview.tsx` (`lines 305, 306, 354, 511, 567, 652`) instead of using the repo's `--ease-out` CSS token (`src/index.css:261`) or a single shared `NUMBER_FLOW_TIMING` constant matching `src/components/AnimatedNumber.tsx:6-9`.
2. **Preview toast ignores `prefersReduced` and has symmetric exit (`HeroLabPreview.tsx:1177-1189`)**: The toast always translates vertically (`translate(-50%, 8px)`) even when `prefers-reduced-motion: reduce` is active, and exits at the same `200ms` duration as entry instead of snapping out faster (`140ms`).

```tsx
/* src/dev/HeroLabPreview.tsx:354 (and 511, 567, 652) — current */
className={`... transition-[transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ...`}

/* src/dev/HeroLabPreview.tsx:1177-1189 — current */
<AnimatePresence>
  {toastMsg && (
    <motion.div
      initial={{opacity: 0, transform: 'translate(-50%, 8px) scale(0.96)'}}
      animate={{opacity: 1, transform: 'translate(-50%, 0px) scale(1)'}}
      exit={{opacity: 0, transform: 'translate(-50%, 6px) scale(0.96)'}}
      transition={{duration: 0.2, ease: MOTION_EASINGS.easeOut}}
      className="fixed bottom-16 left-1/2 z-[60] ..."
    >
      {toastMsg}
    </motion.div>
  )}
</AnimatePresence>
```

## Target

- Define one module-level `HERO_NUMBER_TIMING: EffectTiming = { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }` (matching `src/components/AnimatedNumber.tsx:6-9`) and replace the 4 CSS `ease-[cubic-bezier(0.23,1,0.32,1)]` classes with `ease-[var(--ease-out)]`.
- Gate the preview toast's transform behind `prefersReduced` and use asymmetric `200ms` enter / `140ms` exit timing:

```tsx
/* target — preview toast */
<AnimatePresence>
  {toastMsg && (
    <motion.div
      initial={
        prefersReduced
          ? {opacity: 0, transform: 'translateX(-50%)'}
          : {opacity: 0, transform: 'translate(-50%, 8px) scale(0.96)'}
      }
      animate={{
        opacity: 1,
        transform: 'translate(-50%, 0px) scale(1)',
        transition: {duration: prefersReduced ? 0.14 : 0.2, ease: MOTION_EASINGS.easeOut},
      }}
      exit={
        prefersReduced
          ? {opacity: 0, transform: 'translateX(-50%)', transition: {duration: 0.12}}
          : {
              opacity: 0,
              transform: 'translate(-50%, 6px) scale(0.96)',
              transition: {duration: 0.14, ease: MOTION_EASINGS.easeOut},
            }
      }
      className="fixed bottom-16 left-1/2 z-[60] max-w-[90vw] rounded-full bg-[#161329] px-4 py-2 text-[13px] font-medium text-white shadow-lg whitespace-nowrap"
    >
      {toastMsg}
    </motion.div>
  )}
</AnimatePresence>
```

## Repo conventions to follow

- Global CSS easing tokens are declared in `src/index.css:261-263` (`--ease-out`, `--ease-in-out`, `--ease-drawer`).
- `NUMBER_FLOW_TIMING` exemplar lives in `src/components/AnimatedNumber.tsx:6-9`.

## Steps

1. At the top of `src/dev/HeroLabPreview.tsx` (near line 92), define `const HERO_NUMBER_TIMING: EffectTiming = { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' };`.
2. Replace inline `transformTiming` and `spinTiming` objects at `src/dev/HeroLabPreview.tsx:305-306` with `transformTiming={HERO_NUMBER_TIMING}` and `spinTiming={HERO_NUMBER_TIMING}`.
3. Replace `ease-[cubic-bezier(0.23,1,0.32,1)]` with `ease-[var(--ease-out)]` at `src/dev/HeroLabPreview.tsx:354`, `511`, `567`, and `652`.
4. Update the preview toast `<motion.div>` at `src/dev/HeroLabPreview.tsx:1179-1187` to the exact target code above.

## Boundaries

- Do NOT modify `src/index.css` or `src/components/AnimatedNumber.tsx`.
- Do NOT touch `StakdJumpingPuppy.tsx`.
- Do NOT add new dependencies.
- If the cited lines have drifted since commit `05f5979`, STOP and report instead of improvising.

## Verification

- **Mechanical**: Run `npm run lint` and `npm run build` — both must pass with zero errors.
- **Feel check**: Open `http://localhost:3000/?hero-lab=1&page=hero`, click `Contact` to trigger the preview toast:
  - Confirm it enters smoothly (`200ms`) and exits snappier (`140ms`).
  - Toggle `prefers-reduced-motion: reduce` in DevTools Rendering panel and click `Contact` again: confirm the toast fades cleanly in place with zero vertical movement.
- **Done when**: Zero duplicated hand-typed easing strings remain on the 4 stack layers or `NumberFlow` props, and the toast honors reduced motion with faster exit.
