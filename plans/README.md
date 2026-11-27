# stakd Animation Improvement Plans

Self-contained implementation plans generated from an 8-category animation audit against Emil Kowalski's motion engineering philosophy (`improve-animations`).

- **Baseline Commit**: `c933b36`
- **Coverage**: All 16 vetted findings across `src/` (`HIGH` × 8, `MEDIUM` × 5, `LOW` × 3)

## Plan Index

| # | Plan | Severity | Category | Status | Depends on |
| --- | --- | --- | --- | --- | --- |
| 001 | [Add shared easing tokens and eliminate ease-in exits](./001-easing-tokens-and-remove-ease-in.md) | HIGH | Easing & duration | TODO | — |
| 002 | [Remove route view-enter animation on tab switches](./002-remove-route-view-enter-animation.md) | HIGH | Purpose & frequency | TODO | — |
| 003 | [Make keyboard-triggered Command Palette and Quick Entry instant](./003-instant-keyboard-shortcut-sheets.md) | HIGH | Purpose & frequency | TODO | — |
| 004 | [Add multi-touch pointer guard to useFluidSheet drag](./004-sheet-drag-multitouch-guard.md) | HIGH | Interruptibility | TODO | — |
| 005 | [Drive sheet background depth directly on .app-canvas](./005-direct-app-canvas-sheet-depth-transform.md) | HIGH | Performance | TODO | — |
| 006 | [Move progress bars, drag handles, dots, and tour spotlight off layout properties](./006-gpu-progress-bars-pills-and-tour-overlay.md) | HIGH | Performance | TODO | 001 (optional token) |
| 007 | [Upgrade motion to >= 14.14 and trim high-frequency layoutId pills](./007-upgrade-motion-14-and-trim-layoutid-pills.md) | HIGH | Performance | TODO | — |
| 008 | [Bring AnimatedNumber and GoalsView progress bars under 300ms budget](./008-shorten-number-roll-and-goal-bar-durations.md) | HIGH | Easing & duration | TODO | — |
| 009 | [Remove wildcard theme transition and unused filter transition](./009-remove-wildcard-theme-transition-and-filter.md) | MEDIUM | Performance | TODO | 001 (optional token) |
| 010 | [Replace inline disclosure keyframes with interruptible @starting-style transitions](./010-interruptible-inline-disclosures-starting-style.md) | MEDIUM | Interruptibility | TODO | 001, 002 |
| 011 | [Raise entrance scale floors to 0.92–0.94](./011-raise-scale-floors-above-09.md) | MEDIUM | Physicality & origin | TODO | — |
| 012 | [Gate all hover transforms behind (hover: hover) and (pointer: fine)](./012-gate-hover-motion-pointer-fine.md) | MEDIUM | Accessibility | TODO | — |
| 013 | [Add explicit useReducedMotion opacity-only fallbacks on animated trays and pills](./013-explicit-reduced-motion-opacity-fallbacks.md) | MEDIUM | Accessibility | TODO | 001 (optional easing) |
| 014 | [Replace blocking AnimatePresence mode="wait" swaps](./014-replace-blocking-mode-wait-transitions.md) | LOW | Interruptibility | TODO | — |
| 015 | [Standardize global button press feedback and drop box-shadow transition](./015-standardize-button-press-feedback.md) | LOW | Physicality & origin | TODO | 001 |
| 016 | [Consolidate ad-hoc spring configs into FLUID_SPRINGS](./016-consolidate-fluid-spring-presets.md) | LOW | Cohesion & tokens | TODO | 006, 011 |

## Recommended Execution Order

Execute plans sequentially within shared-file groups to avoid merge conflicts:

1. **Wave 1 — Core Feel & High-Frequency Responsiveness**
   - `001` → `002` → `003` → `004` → `008`
2. **Wave 2 — GPU Compositing & Frame Rate**
   - `005` → `006` → `007` → `009`
3. **Wave 3 — Interruptibility, Accessibility & Polish**
   - `010` → `011` → `012` → `013` → `014` → `015` → `016`

### Shared-File Clusters (Run in Order Within Each Cluster)

- **`src/index.css`**: `001` → `002` → `005` → `009` → `010` → `012` → `015`
- **`src/lib/fluidPhysics.ts` & `src/lib/triggerOrigin.ts`**: `001` → `003` → `004` → `005` → `016`
- **`src/components/QuickEntryModal.tsx`**: `001` → `003` → `006` → `011` → `013` → `015` → `016`
- **`src/components/GuidedTourOverlay.tsx`**: `006` → `013` → `014` → `016`

## Executing a Plan

Run any individual plan with:

```text
/improve-animations execute plans/001-easing-tokens-and-remove-ease-in.md
```

After implementing plans, run `/improve-animations reconcile` to update statuses and line references against `HEAD`.
