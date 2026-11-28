# stakd Animation Improvement Plans

Self-contained implementation plans generated from animation audits and opportunity sweeps against Emil Kowalski's motion engineering philosophy (`improve-animations`).

- **Baseline Audit Commit**: `c933b36`
- **Latest Update Commit**: `0c3325d` (branch `ark-daemon/perf/optimize-animation-frame-budget`)
- **Coverage**: All 16 vetted audit findings (`001`–`016`) + Master opportunity & removal implementation (`017`)

## Plan Index

| # | Plan | Severity | Category | Status | Depends on |
| --- | --- | --- | --- | --- | --- |
| 001 | [Add shared easing tokens and eliminate ease-in exits](./001-easing-tokens-and-remove-ease-in.md) | HIGH | Easing & duration | DONE (via 017) | — |
| 002 | [Remove route view-enter animation on tab switches](./002-remove-route-view-enter-animation.md) | HIGH | Purpose & frequency | DONE (via 017) | — |
| 003 | [Make keyboard-triggered Command Palette and Quick Entry instant](./003-instant-keyboard-shortcut-sheets.md) | HIGH | Purpose & frequency | DONE (via 017) | — |
| 004 | [Add multi-touch pointer guard to useFluidSheet drag](./004-sheet-drag-multitouch-guard.md) | HIGH | Interruptibility | DONE (via 017) | — |
| 005 | [Drive sheet background depth directly on .app-canvas](./005-direct-app-canvas-sheet-depth-transform.md) | HIGH | Performance | DONE | — |
| 006 | [Move progress bars, drag handles, dots, and tour spotlight off layout properties](./006-gpu-progress-bars-pills-and-tour-overlay.md) | HIGH | Performance | DONE | — |
| 007 | [Upgrade motion to >= 14.14 and trim high-frequency layoutId pills](./007-upgrade-motion-14-and-trim-layoutid-pills.md) | HIGH | Performance | DONE | — |
| 008 | [Bring AnimatedNumber and GoalsView progress bars under 300ms budget](./008-shorten-number-roll-and-goal-bar-durations.md) | HIGH | Easing & duration | DONE (via 017) | — |
| 009 | [Remove wildcard theme transition and unused filter transition](./009-remove-wildcard-theme-transition-and-filter.md) | MEDIUM | Performance | DONE | — |
| 010 | [Replace inline disclosure keyframes with interruptible @starting-style transitions](./010-interruptible-inline-disclosures-starting-style.md) | MEDIUM | Interruptibility | DONE (via 017) | — |
| 011 | [Raise entrance scale floors to 0.92–0.94](./011-raise-scale-floors-above-09.md) | MEDIUM | Physicality & origin | TODO | — |
| 012 | [Gate all hover transforms behind (hover: hover) and (pointer: fine)](./012-gate-hover-motion-pointer-fine.md) | MEDIUM | Accessibility | TODO | — |
| 013 | [Add explicit useReducedMotion opacity-only fallbacks on animated trays and pills](./013-explicit-reduced-motion-opacity-fallbacks.md) | MEDIUM | Accessibility | TODO (partial in 017) | — |
| 014 | [Replace blocking AnimatePresence mode="wait" swaps](./014-replace-blocking-mode-wait-transitions.md) | LOW | Interruptibility | TODO (OverviewView done in 017) | — |
| 015 | [Standardize global button press feedback and drop box-shadow transition](./015-standardize-button-press-feedback.md) | LOW | Physicality & origin | TODO (`index.css` rule done in 017; per-button overrides remain) | — |
| 016 | [Consolidate ad-hoc spring configs into FLUID_SPRINGS](./016-consolidate-fluid-spring-presets.md) | LOW | Cohesion & tokens | TODO | 006, 011 |
| 017 | [Master plan: animation opportunities and "should-not-animate" removals](./017-animation-opportunities-and-removals.md) | HIGH | Purpose & Opportunity | DONE | — |

## Remaining Polish Order (`011`–`016`)

1. `011` → `012` → `013` → `014` → `015` → `016`

Run any remaining polish plan with:

```text
/improve-animations execute plans/011-raise-scale-floors-above-09.md
```
