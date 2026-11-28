# 008 — Bring AnimatedNumber and GoalsView progress bars under 300ms budget

- **Status**: TODO
- **Commit**: c933b36
- **Severity**: HIGH
- **Category**: Easing & duration
- **Estimated scope**: 2 files (`src/components/AnimatedNumber.tsx`, `src/views/GoalsView.tsx`), 2-line config update

## Problem

Everyday dashboard UI feedback exceeds the strict `< 300ms` UI animation ceiling (modals, drawers, sheets, and Sonner toasts are the only documented exceptions):

```tsx
// src/components/AnimatedNumber.tsx:6-9 — current
const NUMBER_FLOW_TIMING: EffectTiming = {
  duration: 420,
  easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
};
```

```tsx
// src/views/GoalsView.tsx:321-331 — current
                    <div className="h-2.5 w-full rounded-full bg-[#EAE7F5] dark:bg-[#1C192B] overflow-hidden">
                      <motion.div
                        className={`h-full w-full rounded-full origin-left ${tone.bar}`}
                        initial={false}
                        animate={{scaleX: pct / 100}}
                        transition={
                          prefersReducedMotion
                            ? {duration: 0}
                            : {duration: 0.45, ease: [0.16, 1, 0.3, 1]}
                        }
                      />
                    </div>
```

At `420ms` and `450ms`, changing currency, member filters, month, or goal contributions makes dashboard figures lag well after the tap finishes.

## Target

Both settle crisply inside `< 300ms` (`240ms`) with the standard `ease-out` curve `cubic-bezier(0.23, 1, 0.32, 1)`:

```tsx
// src/components/AnimatedNumber.tsx — target
const NUMBER_FLOW_TIMING: EffectTiming = {
  duration: 240,
  easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
};
```

```tsx
// src/views/GoalsView.tsx — target
                        transition={
                          prefersReducedMotion
                            ? {duration: 0}
                            : {duration: 0.24, ease: [0.23, 1, 0.32, 1]}
                        }
```

## Repo conventions to follow

- `src/views/GoalsView.tsx:325` already animates `scaleX` with `origin-left` and `prefersReducedMotion` zeroing — only its `duration` and `ease` array need tightening.
- If `MOTION_EASINGS.easeOut` (`[0.23, 1, 0.32, 1]`) has already been added to `src/lib/fluidPhysics.ts` by Plan 001, you may import `MOTION_EASINGS` or inline `[0.23, 1, 0.32, 1]` verbatim.

## Steps

1. In `src/components/AnimatedNumber.tsx:6-9`, change `NUMBER_FLOW_TIMING` to `{duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)'}`.
2. In `src/views/GoalsView.tsx:329`, change `: {duration: 0.45, ease: [0.16, 1, 0.3, 1]}` to `: {duration: 0.24, ease: [0.23, 1, 0.32, 1]}`.

## Boundaries

- Do NOT modify `AnimatedNumber`'s fallback `useSpring` configuration (`lines 50-54`, handled separately in Plan 016) or `masked` privacy logic.
- Do NOT modify `SignInView` landing page demo delays (`610`, `699`), which are marketing/explanatory exceptions.
- Do NOT add new dependencies.

## Verification

- **Mechanical**: Run `npm run lint`, `npm test`, and `npm run build`.
- **Feel check**: Run `npm run dev`.
  - Switch currencies (`PHP` ↔ `USD`) or change months in **Home / Overview** and **Portfolio** — confirm numbers roll smoothly in ~`240ms` and finish right with the click rather than trailing behind.
  - Add a contribution to a goal in **Goals** — confirm the progress bar fills crisply in `240ms` with no overshoot.
- **Done when**: `NUMBER_FLOW_TIMING.duration` is `240`, `GoalsView` progress bar duration is `0.24`, both use `cubic-bezier(0.23, 1, 0.32, 1)`, and `lint` + `test` + `build` pass cleanly.
