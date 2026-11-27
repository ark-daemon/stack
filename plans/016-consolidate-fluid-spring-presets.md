# 016 — Consolidate ad-hoc spring configs into `FLUID_SPRINGS`

- **Status**: TODO
- **Commit**: c933b36
- **Severity**: LOW
- **Category**: Cohesion & tokens
- **Estimated scope**: 4 files (`src/lib/fluidPhysics.ts`, `src/components/GuidedTourOverlay.tsx`, `src/components/AnimatedNumber.tsx`, `src/components/QuickEntryModal.tsx`), tiny token consolidation

## Problem

While modal sheets and disclosures share unified springs in `FLUID_SPRINGS` (`src/lib/fluidPhysics.ts:95-108`), four hand-typed `stiffness`/`damping` spring objects sit inline in individual components with slightly inconsistent damping/personality:

```tsx
// src/components/AnimatedNumber.tsx:50-54 — current
  const spring = useSpring(safeValue, {
    stiffness: 220,
    damping: 30,
    mass: 0.7,
  });
```

```tsx
// src/components/GuidedTourOverlay.tsx:333, 406, 451 — current
// line 333 (SVG mask):
: {type: 'spring', stiffness: 420, damping: 34}
// line 406 (focus ring):
: {type: 'spring', stiffness: 420, damping: 34}
// line 451 (callout card):
: {type: 'spring', stiffness: 380, damping: 32}
```

```tsx
// src/components/QuickEntryModal.tsx:1086 — current (if not already replaced by crisp ease-out in Plan 011)
transition={{type: 'spring', stiffness: 520, damping: 24}}
```

## Target

Every Motion spring configuration across `src/` is sourced from `FLUID_SPRINGS` in `src/lib/fluidPhysics.ts` using consistent Apple-style `visualDuration` + critically damped `bounce: 0` defaults (reserving non-zero `bounce` strictly for `momentumBounce` and optional `microConfirm`):

```ts
/* target additions inside FLUID_SPRINGS in src/lib/fluidPhysics.ts */
  /** Crisp critically damped glide for interactive tour spotlight mask & ring */
  spotlight: {type: 'spring' as const, bounce: 0, visualDuration: 0.28},
  /** Snappy confirmation micro-spring (subtle bounce) */
  microConfirm: {type: 'spring' as const, bounce: 0.12, visualDuration: 0.22},
  /** Responsive critically damped ticker spring for numeric readouts */
  numberTicker: {stiffness: 280, damping: 34, mass: 0.7},
```

*(Note: `stiffness: 280, damping: 34, mass: 0.7` has damping ratio $\zeta = 34 / (2 \sqrt{280 \times 0.7}) = 34 / 28 = 1.21$, settling crisply inside ~`240ms` with zero overshoot instead of `220/30`.)*

## Repo conventions to follow

- Exemplar: `src/lib/fluidPhysics.ts:95-108` already documents and exports all named spring presets (`sheetEnter`, `sheetExit`, `momentumBounce`, `gentleSettle`, `disclosure`, `indicator`) consumed by `triggerOrigin.ts`, `WelcomeNameModal.tsx`, and `SignInView.tsx`.

## Steps

1. In `src/lib/fluidPhysics.ts:95-108`, add `spotlight`, `microConfirm`, and `numberTicker` inside `FLUID_SPRINGS`:
   ```ts
     /** Crisp critically damped glide for tour spotlight mask & ring */
     spotlight: {type: 'spring' as const, bounce: 0, visualDuration: 0.28},
     /** Brisk subtle-bounce confirmation micro-spring */
     microConfirm: {type: 'spring' as const, bounce: 0.12, visualDuration: 0.22},
     /** Responsive overdamped spring for numeric ticker fallback */
     numberTicker: {stiffness: 280, damping: 34, mass: 0.7},
   ```
2. In `src/components/AnimatedNumber.tsx`:
   - Import `FLUID_SPRINGS` from `'../lib/fluidPhysics'`.
   - At `lines 50-54`, replace `{stiffness: 220, damping: 30, mass: 0.7}` with `FLUID_SPRINGS.numberTicker`.
3. In `src/components/GuidedTourOverlay.tsx`:
   - Import `FLUID_SPRINGS` from `'../lib/fluidPhysics'`.
   - At `line 333` (SVG mask `<motion.rect>`): replace `{type: 'spring', stiffness: 420, damping: 34}` with `FLUID_SPRINGS.spotlight`.
   - Check the focus ring `<motion.div>` around `line 406`: if Plan 006 has already moved it to `{duration: 0.22, ease: ...}`, keep Plan 006's GPU tween (and make line `333` match `{duration: 0.22, ease: [0.23, 1, 0.32, 1]}` so mask hole and ring never desync!). Otherwise if `line 406` still uses `{type: 'spring', stiffness: 420, damping: 34}`, replace it with `FLUID_SPRINGS.spotlight`.
   - At `line 451` (callout card `<motion.aside>`): replace `{type: 'spring', stiffness: 380, damping: 32}` with `FLUID_SPRINGS.disclosure`.
4. In `src/components/QuickEntryModal.tsx:1086`:
   - Check current code first: if `transition={{type: 'spring', stiffness: 520, damping: 24}}` is still present (i.e. Plan 011 has not run yet), import `FLUID_SPRINGS` from `'../lib/fluidPhysics'` and swap to `FLUID_SPRINGS.microConfirm`. If Plan 011 has already converted line `1086` to `{duration: 0.18, ease: [0.23, 1, 0.32, 1]}`, leave Plan 011's ease-out transition intact (crisp non-spring confirmation already has zero ad-hoc spring).

## Boundaries

- Do NOT modify `sheetEnter`, `sheetExit`, `momentumBounce`, `gentleSettle`, `disclosure`, or `indicator` values inside `FLUID_SPRINGS`.
- Do NOT alter pointer-drag velocity projection or `rubberband` math in `src/lib/fluidPhysics.ts`.
- Do NOT add dependencies.

## Verification

- **Mechanical**: Run `npm run lint`, `npm test`, and `npm run build`. Grep `src/` for `stiffness:` — only `src/lib/fluidPhysics.ts` (`FLUID_SPRINGS.numberTicker`) should define `stiffness`.
- **Feel check**: Run `npm run dev` and launch the **Interactive Tour** + step through steps 1–6.
  - Confirm the spotlight hole, focus ring, and callout card accelerate and settle in lockstep with the same calm, critically damped feel as modal sheets.
- **Done when**: Zero ad-hoc `stiffness`/`damping` objects exist outside `FLUID_SPRINGS`, mask + ring + card feel unified, and `lint` + `test` + `build` pass cleanly.
