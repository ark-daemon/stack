# stakd Animation Improvement Plans

Self-contained implementation plans generated from animation audits and opportunity sweeps against Emil Kowalski's motion engineering philosophy (`improve-animations`).

- **Baseline Audit Commit**: `c933b36`
- **Latest Update Commit**: `05f5979` (Hero & Sign-In animation audit `018`–`024`)
- **Coverage**: Core app findings (`001`–`017`) + Hero & Sign-In preview findings (`018`–`024`)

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
| 018 | [Smooth Hero Living Money Stack layer accordions](./018-smooth-hero-stack-layer-accordions.md) | HIGH | Interruptibility & Physicality | DONE | — |
| 019 | [Make Hero ↔ Sign-In transition asymmetric and browser Back instant](./019-asymmetric-hero-signin-route-transition.md) | HIGH | Performance & Timing | DONE | — |
| 020 | [Pause puppy rAF when hidden, remove live shadow blur, and smooth direction turn](./020-puppy-raf-visibility-pause-and-smooth-turn.md) | HIGH | Performance & Physicality | DONE | — |
| 021 | [Smooth Passbook height morph, back-sheet paper settle, and inline error disclosure](./021-passbook-measured-height-and-paper-settle.md) | MEDIUM | Interruptibility & Physicality | DONE | — |
| 022 | [Animate individual logged receipt slips and crossfade inline headline balance mask](./022-hero-logged-receipt-rows-and-balance-mask.md) | MEDIUM | Interruptibility & Physicality | DONE | 018 |
| 023 | [Consolidate Hero easing tokens and add reduced-motion + asymmetric exit on preview toast](./023-hero-token-cohesion-and-toast-a11y.md) | MEDIUM | Cohesion & Accessibility | DONE | 018 |
| 024 | [Add subtle non-blocking first-paint stagger choreography to Hero Page](./024-hero-first-paint-stagger-choreography.md) | LOW | Missed Opportunity | DONE | 019 |

## Hero & Sign-In Polish Order (`018`–`024`)

1. `018` → `019` → `020` (HIGH impact — stack accordions, route speed, puppy physics & battery)
2. `021` → `022` → `023` (MEDIUM polish — Passbook morph, receipt rows, token cleanup)
3. `024` (LOW — subtle first-paint stagger)

*(Note: `020` touches only `src/dev/StakdJumpingPuppy.tsx`, so it can run in parallel with `018`/`019`/`021`.)*

## Remaining Core App Polish Order (`011`–`016`)

1. `011` → `012` → `013` → `014` → `015` → `016`

Run any plan with:

```text
/improve-animations execute plans/018-smooth-hero-stack-layer-accordions.md
```
