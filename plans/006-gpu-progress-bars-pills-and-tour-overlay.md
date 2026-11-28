# 006 — Move progress bars, drag handles, dots, and tour spotlight off layout properties

- **Status**: TODO
- **Commit**: c933b36
- **Severity**: HIGH
- **Category**: Performance
- **Estimated scope**: 14 files (`AccountsView.tsx`, `BudgetView.tsx`, `CreditCardsView.tsx`, `PortfolioView.tsx`, `SettingsView.tsx`, `SignInView.tsx`, `SheetModal.tsx`, `CommandPaletteModal.tsx`, `LegalCenterModal.tsx`, `OnboardingCarouselModal.tsx`, `PWAInstallButton.tsx`, `QuickEntryModal.tsx`, `GuidedTourOverlay.tsx`, `index.css`), medium mechanical edits

## Problem

Three groups of UI elements animate main-thread layout properties (`width`, `top`, `left`, `height`, `borderRadius`) on every frame:

1. **10 progress bars animate `width` (and 9 of them exceed the `< 300ms` UI budget at `300–500ms`)**:
   - `src/views/AccountsView.tsx:330` & `495`: `transition-[width]` / `transition-[width,background-color] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]` with `style={{width: ...}}`
   - `src/views/BudgetView.tsx:432`, `463`, `472`, `616`: `transition-[width,background-color] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]` with `style={{width: ...}}`
   - `src/views/CreditCardsView.tsx:292`: `transition-[width,background-color] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]` with `style={{width: ...}}`
   - `src/views/PortfolioView.tsx:745` & `786`: `transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]` with `style={{width: ...}}`
   - `src/views/SettingsView.tsx:1151-1156`: `<motion.div initial={{width: '0%'}} animate={{width: \`${exportState.percent}%\`}} transition={{duration: 0.22, ease: 'easeOut'}} />`
   - `src/views/SignInView.tsx:1075`: `transition-[width,background-color] duration-300` with `style={{width: \`${budgetRatio}%\`}}`

2. **6 sheet drag handles + 1 carousel pagination indicator animate `width`**:
   - `src/components/SheetModal.tsx:73`, `CommandPaletteModal.tsx:433`, `LegalCenterModal.tsx:123`, `OnboardingCarouselModal.tsx:261`, `PWAInstallButton.tsx:124`, `QuickEntryModal.tsx:439`:
     ```tsx
     className={`h-1.5 rounded-full transition-[width,background-color] duration-150 ${
       isDragging ? 'w-12 ...' : 'w-10 ...'
     }`}
     ```
   - `src/components/OnboardingCarouselModal.tsx:751`:
     ```tsx
     className={`h-1.5 rounded-full transition-[width,background-color] duration-200 ${
       idx === slideIdx ? 'w-5 ...' : 'w-1.5 ...'
     }`}
     ```

3. **Guided tour focus ring and callout animate `top`, `left`, `width`, `height`, and `borderRadius`**:
   ```tsx
   // src/components/GuidedTourOverlay.tsx:390-407 — current
            <motion.div
              aria-hidden="true"
              initial={{opacity: 0, scale: 0.96}}
              animate={{
                opacity: 1,
                scale: 1,
                top: spotBox.top,
                left: spotBox.left,
                width: spotBox.width,
                height: spotBox.height,
                borderRadius: spotBox.radius,
              }}
   // src/components/GuidedTourOverlay.tsx:418-455 — current
            initial={
              prefersReduced
                ? {opacity: 0, top: callout.top, left: callout.left}
                : {
                    opacity: 0,
                    scale: 0.93,
                    x: calloutOrigin.enterX,
                    y: calloutOrigin.enterY,
                    top: callout.top,
                    left: callout.left,
                  }
            }
            animate={{
              opacity: 1,
              scale: 1,
              x: 0,
              y: 0,
              top: callout.top,
              left: callout.left,
            }}
   ```

## Target

- All progress bars use full width (`w-full origin-left`) and animate GPU `transform: scaleX(0..1)` at `220ms cubic-bezier(0.23, 1, 0.32, 1)` (note: if `--ease-out` is not yet in `:root` of `src/index.css`, add `--ease-out: cubic-bezier(0.23, 1, 0.32, 1);` there first, or use `ease-[cubic-bezier(0.23,1,0.32,1)]` in CSS utilities / `[0.23, 1, 0.32, 1]` in Motion).
- All 6 drag handles keep fixed width `w-10 origin-center` and animate `scale-x-[1.2]` (`transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]`).
- Carousel dots avoid width layout shift (`OnboardingCarouselModal.tsx:747-758`).
- `GuidedTourOverlay.tsx` positions ring and callout at `top: 0, left: 0` (`position: fixed`) and animates only GPU `x`, `y`, `scale`, `opacity`.

## Repo conventions to follow

- Exemplar for GPU progress bar already exists in this repo at `src/views/GoalsView.tsx:321-331`:
  ```tsx
  <div className="h-2.5 w-full rounded-full bg-[#EAE7F5] dark:bg-[#1C192B] overflow-hidden">
    <motion.div
      className={`h-full w-full rounded-full origin-left ${tone.bar}`}
      initial={false}
      animate={{scaleX: pct / 100}}
      ...
    />
  </div>
  ```

## Steps

1. **CSS progress bars -> `scaleX` at `220ms` (`cubic-bezier(0.23, 1, 0.32, 1)`)**:
   - Note for `scaleX`: parent track MUST have `overflow-hidden`, child MUST have `h-full w-full origin-left rounded-full`, className MUST use `transition-[transform,background-color] duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)]`, and inline style MUST use `style={{transform: \`scaleX(${ratio})\`}}` where `ratio` is clamped `0..1`.
   - Apply this exact conversion to:
     - `src/views/AccountsView.tsx:330-332` (`ratio = pct / 100`)
     - `src/views/AccountsView.tsx:495-503` (`ratio = Math.min(100, Math.max(util, card.statementBalance > 0 ? 3 : 0)) / 100`)
     - `src/views/BudgetView.tsx:432-448` (`ratio = (savingsGoal.needsIncome ? 0 : savingsGoal.netSaved < 0 ? 100 : savingsGoal.clampedProgress) / 100`)
     - `src/views/BudgetView.tsx:616-618` (IMPORTANT: the track on `line 614` currently lacks `overflow-hidden` because `monthPace` marker on `line 622` has `-top-0.5`! Keep `overflow-hidden` ONLY on an inner track wrapper for the bar, or put `<div className="h-full w-full overflow-hidden rounded-full"><div className="h-full w-full origin-left rounded-full transition-[transform,background-color] duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] ..." style={{transform: \`scaleX(${Math.min(100, cat.ratio) / 100})\`}} /></div>` inside `relative mt-3 h-2 w-full rounded-full bg-[#EAE7F5] dark:bg-[#1C192B]` so `monthPace` tick stays unclipped!)
     - `src/views/BudgetView.tsx:461-476` (2-segment stacked bar): replace `flex` two-child `width` layout with a `relative h-2 w-full overflow-hidden rounded-full bg-[#EAE7F5] dark:bg-[#1C192B]` container holding:
       1. Underlying green saved layer (only rendered when `savingsGoal.savedShare > 0`): `absolute inset-0 origin-left bg-[#1F7A5A] dark:bg-[#4ADEA8] transition-transform duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)]` with `style={{transform: \`scaleX(${Math.min(100, savingsGoal.expenseShare + savingsGoal.savedShare) / 100})\`}}`.
       2. Top expense layer: `absolute inset-0 origin-left transition-[transform,background-color] duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)]` with `style={{transform: \`scaleX(${Math.min(100, savingsGoal.expenseShare) / 100})\`}}`.
     - `src/views/CreditCardsView.tsx:292-300` (`ratio = Math.min(100, Math.max(0, pct)) / 100`)
     - `src/views/PortfolioView.tsx:745-747` (`ratio = Math.min(100, Math.max(0, breakdown.liquidPct)) / 100`)
     - `src/views/PortfolioView.tsx:786-788` (`ratio = Math.min(100, Math.max(0, breakdown.investedPct)) / 100`)
     - `src/views/SignInView.tsx:1075-1083` (`ratio = Math.min(100, Math.max(0, budgetRatio)) / 100`)
2. **Motion CSV export bar (`src/views/SettingsView.tsx:1151-1156`)**:
   - Change `<motion.div>` to:
     ```tsx
     <motion.div
       initial={{scaleX: 0}}
       animate={{scaleX: Math.max(0, Math.min(1, exportState.percent / 100))}}
       transition={{duration: 0.22, ease: [0.23, 1, 0.32, 1]}}
       className="h-full w-full origin-left rounded-full bg-[#5B3FD1] dark:bg-[#A78BFA]"
     />
     ```
3. **Sheet drag handles (6 files)**:
   - Update `SheetModal.tsx:73-77`, `CommandPaletteModal.tsx:433-437`, `LegalCenterModal.tsx:123-127`, `OnboardingCarouselModal.tsx:261-265`, `PWAInstallButton.tsx:124-128`, `QuickEntryModal.tsx:439-443` from `transition-[width,background-color] duration-150` + `w-12`/`w-10` to:
     ```tsx
     className={`h-1.5 w-10 origin-center rounded-full transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
       isDragging ? 'scale-x-[1.2] bg-...' : 'scale-x-100 bg-...'
     }`}
     ```
     (Preserve each file's exact active/inactive dark+light `bg-*` color classes verbatim.)
4. **Carousel dots (`src/components/OnboardingCarouselModal.tsx:747-758`)**:
   - Replace width toggle (`w-5` vs `w-1.5`) with fixed `w-2` dots using GPU `scale` and `opacity`:
     ```tsx
     <span
       key={idx}
       className={`h-1.5 w-2 rounded-full transition-[transform,opacity,background-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
         idx === slideIdx
           ? 'scale-x-[2] opacity-100 bg-[#5B3FD1] dark:bg-[#A78BFA]'
           : 'scale-x-100 opacity-60 bg-[#D4CFE6] dark:bg-[#312D46]'
       }`}
     />
     ```
     With `gap-2` instead of `gap-1.5` so expanded active dot never touches neighbors.
5. **Guided Tour focus ring & callout (`src/components/GuidedTourOverlay.tsx:389-456`)**:
   - For focus ring (`lines 389-410`): anchor at `top: 0, left: 0`, key by `step.id` (`key={step.id}`) so step dimensions snap once cleanly while sliding on GPU from initial/previous coords:
     ```tsx
     {spotBox && (
       <motion.div
         key={step.id}
         aria-hidden="true"
         initial={
           prefersReduced
             ? {opacity: 0, x: spotBox.left, y: spotBox.top}
             : {opacity: 0, scale: 0.96, x: spotBox.left, y: spotBox.top}
         }
         animate={{opacity: 1, scale: 1, x: spotBox.left, y: spotBox.top}}
         exit={{opacity: 0}}
         transition={prefersReduced ? {duration: 0.14} : {duration: 0.22, ease: [0.23, 1, 0.32, 1]}}
         style={{width: spotBox.width, height: spotBox.height, borderRadius: spotBox.radius}}
         className="pointer-events-none fixed top-0 left-0 z-[48] border-2 ..."
       />
     )}
     ```
   - For `<motion.aside>` callout (`lines 413-456`): replace `top: callout.top, left: callout.left` in `initial` and `animate` with fixed `top-0 left-0` CSS + GPU `x`/`y`:
     ```tsx
     initial={
       prefersReduced
         ? {opacity: 0, x: callout.left, y: callout.top}
         : {
             opacity: 0,
             scale: 0.93,
             x: callout.left + calloutOrigin.enterX,
             y: callout.top + calloutOrigin.enterY,
           }
     }
     animate={{
       opacity: 1,
       scale: 1,
       x: callout.left,
       y: callout.top,
     }}
     exit={
       prefersReduced
         ? {opacity: 0}
         : {
             opacity: 0,
             scale: 0.93,
             x: callout.left + calloutOrigin.enterX,
             y: callout.top + calloutOrigin.enterY,
           }
     }
     ```
     Update `className` to include `fixed top-0 left-0 z-[50] ...`.

## Boundaries

- Do NOT alter click-catcher overlay positioning rectangles (`src/components/GuidedTourOverlay.tsx:355-383`, static positioning).
- Do NOT remove or break the BudgetView month-pace vertical indicator (`src/views/BudgetView.tsx:619-624`).
- Do NOT add new dependencies.

## Verification

- **Mechanical**: Run `npm run lint`, `npm test`, and `npm run build`. Grep `src/` for `transition-\[width` and `borderRadius:` — expect 0 matches.
- **Feel check**:
  - Open **Budget**, **Accounts**, **Goals**, and **Credit Cards**, and toggle privacy/filter/month — confirm every progress bar fills smoothly in ~`220ms` (`< 300ms`) with zero layout jitter.
  - Record a Chrome DevTools Performance trace while dragging a mobile sheet handle and stepping through `GuidedTourOverlay` — confirm zero purple "Layout" events per animation frame during handle drag and callout/spotlight movement.
- **Done when**: Zero `width`/`top`/`left`/`borderRadius` transitions remain on interactive UI bars, handles, dots, or tour callouts, and `lint` + `test` + `build` pass cleanly.
