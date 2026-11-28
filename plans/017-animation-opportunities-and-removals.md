# 017 — Master plan: animation opportunities and "should-not-animate" removals

- **Status**: DONE
- **Commit**: 0c3325d
- **Severity**: HIGH
- **Category**: Purpose & frequency / Opportunity seams / Easing & Interruptibility
- **Estimated scope**: 12 files (`src/index.css`, `src/lib/fluidPhysics.ts`, `src/lib/triggerOrigin.ts`, `src/lib/triggerOrigin.test.ts`, `src/components/HoldToConfirmButton.tsx`, `src/components/CommandPaletteModal.tsx`, `src/components/QuickEntryModal.tsx`, `src/components/FloatingPopover.tsx`, `src/components/AnimatedNumber.tsx`, `src/components/OnboardingCarouselModal.tsx`, `src/App.tsx`, `src/views/OverviewView.tsx`, `src/views/AccountsView.tsx`, `src/views/GoalsView.tsx`, `src/views/SettingsView.tsx`)

## Problem

1. High-frequency daily actions (`⌘K`, `N`, route navigation, and `OverviewView` month stepping) animate unconditionally, making everyday interactions feel slower than Raycast/linear UI.
2. Sheet exits still use `ease-in` / `[0.4, 0, 1, 1]`, inline disclosures use non-interruptible `@keyframes`, and UI lacks shared `--ease-*` tokens and multi-touch drag protection.
3. Six low-frequency / high-value UX seams swap state or trigger destructive actions without spatial or tactile feedback (`Confirm Clear`, credit card `Recent card activity`, goal completion milestones, invite/onboarding hero collapse, `Copy Link` confirmation, and onboarding parser `Test` → `Logged`).

## Target

- Define `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`, and `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)` in `:root` + `MOTION_EASINGS` in `src/lib/fluidPhysics.ts`.
- Remove `.animate-view-enter`, `OverviewView` month `mode="wait"`, and keyboard-triggered spring latency (`0ms` `instant` mode on `⌘K` / `N`).
- Eliminate all `ease-in` exits (`triggerOrigin.ts`), convert `.animate-origin-*` to interruptible `@starting-style` CSS transitions, shorten `AnimatedNumber` / `GoalsView` durations to `240ms`, and guard `useFluidSheet` drag against secondary touches.
- Implement all 6 approved opportunities with explicit `prefers-reduced-motion` opacity fallbacks (`160ms`).

## Repo conventions to follow

- Tokens live in `:root` of `src/index.css` and `src/lib/fluidPhysics.ts`.
- Pointer-vs-keyboard modal triggers pass state from `StakdShell` (`src/App.tsx`).
- Every animated container supports `useReducedMotion()` or `@media (prefers-reduced-motion: reduce)` opacity fades.

## Steps

1. Add `--ease-out`, `--ease-in-out`, and `--ease-drawer` CSS variables to `src/index.css`, swap `button` press to `scale(0.97)` with `var(--ease-out)`, delete `@keyframes view-enter` / `.animate-view-enter`, convert `.animate-origin-*` to `@starting-style` transitions, and add `@keyframes goal-ring-pulse`.
2. Export `MOTION_EASINGS` and `shouldAcceptDragPointerDown` in `src/lib/fluidPhysics.ts`; update `triggerOrigin.ts` to replace all `'easeIn'` / `'easeOut'` / `[0.4, 0, 1, 1]` curves with `MOTION_EASINGS.easeOut`, add `instant` support (`0ms` keyboard sheets), and guard `onPointerDown` against multi-touch overwrites. Add unit test in `src/lib/triggerOrigin.test.ts`.
3. Shorten `AnimatedNumber` (`240ms`) and `GoalsView` bar (`0.24s`) to `cubic-bezier(0.23, 1, 0.32, 1)`, and unify `FloatingPopover`, `QuickEntryModal`, and `SettingsView` trays on `MOTION_EASINGS.easeOut`.
4. Wire `paletteInstant` / `quickEntryInstant` on `⌘K` and `N` in `src/App.tsx` (resetting to `false` on pointer triggers) and pass through to `CommandPaletteModal` & `QuickEntryModal` with synchronous focus when `instant`. Remove `.animate-view-enter` in `src/App.tsx` and `mode="wait"` month label in `src/views/OverviewView.tsx`.
5. Create `src/components/HoldToConfirmButton.tsx` (`2000ms linear` CSS `clip-path: inset()` fill, `200ms var(--ease-out)` snap-back, `160ms` opacity + countdown fallback under reduced motion) and wire it into `SettingsView` **Clear All Personal Records**.
6. Add `aria-expanded` + `.animate-origin-top` (`@starting-style`) to `AccountsView` credit card **Recent card activity**.
7. Add one-shot completion ring (`280ms`) + `Target reached` pill (`scale(0.92 → 1)`, `240ms`) + `Completed` tab pulse in `GoalsView`.
8. Wrap `Pending Shared Space Invite Banner` (`App.tsx`) and `Onboarding card` (`OverviewView.tsx`) in `AnimatePresence initial={false}` height/opacity collapse transitions (`220ms` enter / `200ms` collapse, `160ms` opacity fade when reduced).
9. Add `160ms` `scale(0.92/0.94 → 1)` `popLayout` swaps on **Copy Link** (`SettingsView.tsx`) and onboarding **Test** → **Logged** (`OnboardingCarouselModal.tsx`).

## Boundaries

- Kept `SignInView.tsx` marketing layout and `evilcharts` internals untouched.
- Kept high-frequency analytics charts, ledger filters, and Dark/Light theme toggle free of unnecessary animation.

## Verification

- **Mechanical**: `npm run lint` (`0` errors), `npm test` (`23/23` passing), `npm run build` (clean), and headless Chromium preview smoke check (`0` console/page errors).
- **Feel check**: Verify `⌘K`/`N` open instantaneously with ready cursor focus, `Hold 2s to Clear` sweeps smoothly and snaps back on early release, **Copy Link** swaps cleanly without layout shift, and Goal completion + Credit Card disclosure feel calm and crisp.
- **Done when**: All checks pass cleanly on branch `ark-daemon/perf/optimize-animation-frame-budget`.
