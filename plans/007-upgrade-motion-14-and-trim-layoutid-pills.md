# 007 — Upgrade motion to >= 14.14 and trim high-frequency layoutId pills

- **Status**: TODO
- **Commit**: c933b36
- **Severity**: HIGH
- **Category**: Performance
- **Estimated scope**: 14 files (`package.json`, `package-lock.json`, `App.tsx`, `TransactionModal.tsx`, `AccountsView.tsx`, `BudgetView.tsx`, `GoalsView.tsx`, `InsightsView.tsx`, `LoansView.tsx`, `PortfolioView.tsx`, `RecurringView.tsx`, `SettingsView.tsx`, `TransactionsView.tsx`, `SignInView.tsx`), medium mechanical edits

## Problem

1. `package.json:28` pins `"motion": "^12.23.24"`. Prior to `motion` `14.2`, shorthand transform props (`x`, `y`, `scale`) animate on the JavaScript main thread via `requestAnimationFrame` instead of native WAAPI hardware acceleration:

```json
// package.json:28 — current
    "motion": "^12.23.24",
```

2. Even on `motion` `14.x`, `layout` and `layoutId` shared-element animations always run FLIP measurements on the main thread. Right now, **every** frequent tab switch and toolbar segmented filter uses `layoutId` (`FLUID_SPRINGS.indicator`, `300ms`), and `SignInView.tsx:1001` runs `<motion.div layout>`:

- `src/App.tsx:787`, `839`, `875` (`layoutId="desktop-nav-active-bg"`)
- `src/App.tsx:1137`, `1168` (`layoutId="mobile-tab-pill"`)
- `src/views/AccountsView.tsx:633`, `655`, `679` (`layoutId="accounts-owner-pill"`)
- `src/views/BudgetView.tsx:251`, `694` (`layoutId="budget-scope-pill"`, `layoutId="budget-type-pill"`)
- `src/views/GoalsView.tsx:222` (`layoutId="goals-status-pill"`)
- `src/views/InsightsView.tsx:416`, `513` (`layoutId="insights-period-pill"`, `layoutId="insights-mobile-sec-pill"`)
- `src/views/LoansView.tsx:208`, `230` (`layoutId="loans-sort-pill"`)
- `src/views/PortfolioView.tsx:508`, `530`, `559`, `632`, `896` (`layoutId="portfolio-owner-pill"`, `layoutId="portfolio-tf-pill"`, `layoutId="portfolio-holdings-filter-pill"`)
- `src/views/RecurringView.tsx:261`, `286` (`layoutId="recurring-view-pill"`)
- `src/views/SettingsView.tsx:463`, `490`, `515`, `853`, `878` (`layoutId="settings-tab-pill"`, `layoutId="settings-theme-pill"`)
- `src/components/TransactionModal.tsx:429`, `460` (`layoutId="tx-modal-type-pill"`, `layoutId="tx-modal-scope-pill"`)
- `src/views/SignInView.tsx:1001` (`layout={!prefersReduced}` on live ledger demo items)

## Target

1. Upgrade `motion` to `^14.14.0` so `x`, `y`, and `scale` shorthands on HTML elements run on the GPU compositor automatically.
2. Replace `layoutId` shared-layout springs on primary navigation and segmented filter controls with crisp `150ms` CSS background transitions (`transition-colors duration-150`), and drop `layout` on `SignInView.tsx:1001` so busy pages perform zero main-thread FLIP measurements. Keep `OnboardingCarouselModal.tsx:554` (`onboarding-space-lens`, rare first-run dialog) untouched as the sole intentional showcase exception.

```tsx
/* target pattern for segmented pill buttons (example: AccountsView) */
className={`relative min-h-[38px] sm:min-h-[34px] rounded-xl px-3.5 sm:px-3 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
  ownerFilter === 'combined'
    ? 'bg-[#5B3FD1] text-white'
    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
}`}
```

## Repo conventions to follow

- High-frequency controls in `OverviewView.tsx` and `TransactionsView.tsx` (like `All Dates` at `TransactionsView.tsx:1075-1080`) already style active/inactive states directly on the `<button>` with `transition-colors` and zero `layoutId`.

## Steps

1. Run `npm install motion@^14.14.0` (updating `package.json:28` and `package-lock.json`). Verify `npm run lint` and `npm run build` succeed cleanly with `motion` `14.x`. *(If `motion` `14.x` breaks compatibility with React 19 or `evilcharts`, revert the version bump and report instead of guessing.)*
2. Remove `layoutId="desktop-nav-active-bg"` (`src/App.tsx:785-792`, `836-844`, `872-880`) and `layoutId="mobile-tab-pill"` (`src/App.tsx:1135-1142`, `1166-1173`):
   - Move the active background/border classes (`bg-[#F3F0FF] dark:bg-[#221B3D] border border-[#5B3FD1]/[0.12] dark:border-[#A78BFA]/[0.18]` for desktop, and `bg-[#F3F0FF] dark:bg-[#221B3D] shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-[inset_0_1px_0_rgba(167,139,250,0.16)]` for mobile dock) directly onto the parent `<button>` when `active` / `isMoreTabActive` is true, and drop `<motion.span>`.
3. Remove `<motion.span layoutId="..." />` in all 10 filter/modal segmented bars below, applying each `<motion.span>`'s exact background/shadow classes directly to the parent `<button>`'s active branch with `transition-colors duration-150`:
   - `src/views/AccountsView.tsx:631-638`, `653-660`, `677-684` (`bg-[#5B3FD1]`)
   - `src/views/BudgetView.tsx:249-256`, `692-699` (`bg-white dark:bg-[#262338] shadow-xs`)
   - `src/views/GoalsView.tsx:220-227` (`bg-white dark:bg-[#262338] shadow-xs`)
   - `src/views/InsightsView.tsx:414-421`, `511-518` (`bg-[#5B3FD1]`)
   - `src/views/LoansView.tsx:206-213`, `228-235` (`bg-white dark:bg-[#262338] shadow-xs`)
   - `src/views/PortfolioView.tsx:506-513`, `528-535`, `557-564`, `630-637` (`bg-[#5B3FD1]`) and `894-901` (`bg-[#111820] dark:bg-[#F1F5F9]`, preserving `bg-[#F1F0F6] dark:bg-[#0F0D18]` on inactive branch)
   - `src/views/RecurringView.tsx:259-266`, `284-291` (`bg-[#5B3FD1]`)
   - `src/views/SettingsView.tsx:461-468`, `488-495`, `513-520`, `851-858`, `876-883` (`bg-white dark:bg-[#262338] shadow-xs`)
   - `src/views/TransactionsView.tsx:1019-1026` (`bg-white dark:bg-[#262338] shadow-xs`) and `1112-1119` (`border-[#5B3FD1] bg-[#5B3FD1]` when active on mobile quick chips)
   - `src/components/TransactionModal.tsx:427-434`, `458-465` (`bg-white dark:bg-[#262338] shadow-xs`)
   - Clean up unused `motion` or `FLUID_SPRINGS` imports in any file where no other `motion` elements remain (`AccountsView`, `BudgetView`, `InsightsView`, `LoansView`, `PortfolioView`, `RecurringView`, `TransactionsView`, `TransactionModal` — check line-by-line! Keep `FLUID_SPRINGS.indicator` if used on switches such as `TransactionModal.tsx:725` or `QuickEntryModal.tsx:1012`).
4. In `src/views/SignInView.tsx:1001`, remove `layout={!prefersReduced}` from the landing feed `<motion.div>` while keeping `initial`, `animate`, and `exit`.

## Boundaries

- Do NOT remove `layoutId="onboarding-space-lens"` from `src/components/OnboardingCarouselModal.tsx:554` (first-run delight moment).
- Do NOT remove `motion` toggle thumb springs on switches (`QuickEntryModal.tsx:1012`, `TransactionModal.tsx:725`) unless changing `layout` later — keep switch toggles untouched here.
- Do NOT add any package other than upgrading `motion` (`^14.14.0`).

## Verification

- **Mechanical**: Run `npm run lint`, `npm test`, and `npm run build`. Check `package.json` shows `"motion": "^14.14.0"`. Grep `src/` for `layoutId=` — only `onboarding-space-lens` should remain.
- **Feel check**: Run `npm run dev`.
  - Click rapidly across timeframe buttons (`3M`, `6M`, `YTD`, `1Y`, `5Y`) in **Portfolio**, filter pills in **Transactions**, and tabs in **Settings** — confirm switching feels immediate with clean `150ms` color transition and zero layout lag.
  - Record a Chrome DevTools Performance trace under 4x CPU throttle while opening `QuickEntryModal` or switching filters — confirm main-thread `requestAnimationFrame` work is no longer driving HTML element `x`/`y`/`scale` transforms or layout measurements.
- **Done when**: `motion` is `>= 14.14.0`, all dense nav/filter `layoutId` pills use `150ms` CSS active backgrounds, `SignInView.tsx:1001` has no `layout` prop, and `lint` + `test` + `build` pass cleanly.
