# 022 — Animate individual logged receipt slips and crossfade inline headline balance mask

- **Status**: DONE
- **Commit**: 05f5979
- **Severity**: MEDIUM
- **Category**: Interruptibility & Physicality (Findings #6 & #8)
- **Estimated scope**: 1 file (`src/dev/HeroLabPreview.tsx`), small (~45 lines changed)

## Problem

Two interactive transitions inside `HeroPage` snap harshly without animation:

1. **Per-row logged receipt slips (`HeroLabPreview.tsx:447-503`)**: Only the outer wrapper animates when `loggedTxs.length` changes from `0` to `1`. Logging a 2nd or 3rd expense (or clicking **Undo**) teleports rows into and out of the list with zero motion.
2. **Inline headline balance privacy toggle (`HeroLabPreview.tsx:287-316`)**: Clicking the `₱24,580` tile inside the `<h1>` hard-cuts `<NumberFlow>` to `•••••` in 1 frame and shrinks the button width, shifting the surrounding headline text horizontally.

```tsx
/* src/dev/HeroLabPreview.tsx:293-310 — current */
{masked ? (
  <span className="tabular-nums">•••••</span>
) : (
  <NumberFlow value={safeToSpend} ... />
)}
```

```tsx
/* src/dev/HeroLabPreview.tsx:456-460 — current */
{loggedTxs.map((tx, idx) => (
  <div
    key={tx.id}
    className="flex items-center justify-between gap-3 py-2.5"
  >
```

## Target

1. **Per-row slip transitions**: Wrap each logged transaction row in `<AnimatePresence initial={false}>` with a `<motion.div key={tx.id}>` using `initial={{ opacity: 0, transform: 'translateY(-8px) scale(0.97)' }}`, `animate={{ opacity: 1, transform: 'translateY(0px) scale(1)', transition: { duration: 0.2, ease: MOTION_EASINGS.easeOut } }}`, and asymmetric fast exit `exit={{ opacity: 0, transform: 'translateY(-4px) scale(0.97)', transition: { duration: 0.14, ease: MOTION_EASINGS.easeOut } }}` (opacity-only under `prefersReduced`).
2. **Stable-width blur crossfade on inline balance pill**: Overlay `<NumberFlow>` and `•••••` inside a single `inline-grid` stack (`grid-area: 1 / 1`) so the pill width stays locked to the widest representation (zero horizontal headline shift!), crossfading with `opacity` + `filter: blur(2px)` over `150ms var(--ease-out)`.

```tsx
/* target — zero-shift inline balance pill mask */
<span className="inline-grid items-center justify-items-center">
  <span
    aria-hidden={!masked}
    style={{
      gridArea: '1 / 1',
      opacity: masked ? 1 : 0,
      filter: masked || prefersReduced ? 'blur(0px)' : 'blur(2px)',
      transition: prefersReduced
        ? 'opacity 140ms ease'
        : 'opacity 150ms var(--ease-out), filter 150ms var(--ease-out)',
      pointerEvents: 'none',
    }}
    className="tabular-nums"
  >
    •••••
  </span>
  <span
    aria-hidden={masked}
    style={{
      gridArea: '1 / 1',
      opacity: masked ? 0 : 1,
      filter: !masked || prefersReduced ? 'blur(0px)' : 'blur(2px)',
      transition: prefersReduced
        ? 'opacity 140ms ease'
        : 'opacity 150ms var(--ease-out), filter 150ms var(--ease-out)',
    }}
  >
    <NumberFlow ... />
  </span>
</span>
```

## Repo conventions to follow

- Stacking two states inside `grid-area: 1 / 1` to lock button width mirrors `.btn-label-stack` in `src/index.css:643-660`.
- Scale floor stays at `0.97` (never `scale(0)`), exit (`140ms`) is faster than enter (`200ms`), and blur stays at `2px` (`AUDIT.md` §3, §5, §7).

## Steps

1. In `HeroPage` (`src/dev/HeroLabPreview.tsx:293-310`), replace the `{masked ? ... : ...}` conditional inside the inline balance `<button>` with the `inline-grid` stacked crossfade from the target above.
2. At `src/dev/HeroLabPreview.tsx:456-500`, wrap the `loggedTxs.map(...)` items in `<AnimatePresence initial={false}>` and change each row's `<div key={tx.id}>` into a `<motion.div key={tx.id}>` with:
   - `initial={prefersReduced ? {opacity: 0} : {opacity: 0, transform: 'translateY(-8px) scale(0.97)'}}`
   - `animate={{opacity: 1, transform: 'translateY(0px) scale(1)', transition: {duration: 0.2, ease: MOTION_EASINGS.easeOut}}}`
   - `exit={prefersReduced ? {opacity: 0, transition: {duration: 0.12}} : {opacity: 0, transform: 'translateY(-4px) scale(0.97)', transition: {duration: 0.14, ease: MOTION_EASINGS.easeOut}}}`

## Boundaries

- Do NOT modify `StakdJumpingPuppy.tsx` or `SignInPage`.
- Do NOT use `layout` prop on the transaction rows (avoid main-thread layout thrash per `AUDIT.md` §5).
- Do NOT add new dependencies.
- If lines `287–316` or `447–503` have drifted since commit `05f5979`, STOP and report instead of improvising.

## Verification

- **Mechanical**: Run `npm run lint` and `npm run build` — both must pass with zero errors.
- **Feel check**: Open `http://localhost:3000/?hero-lab=1&page=hero` and:
  - Click the `₱24,580` balance pill in the headline repeatedly: confirm `₱24,580` and `•••••` blur-crossfade smoothly over `150ms` while `"Know you have"` never shifts a single pixel left or right.
  - Tap `+ 180 coffee`, `+ 450 grab`, and `+ 1,250 groceries` in sequence: confirm every single newly logged row slides softly in (`translateY(-8px) scale(0.97)` -> `1`), and clicking `Undo` smoothly dismisses the top row (`140ms`).
  - Toggle `prefers-reduced-motion: reduce` and confirm both effects fall back to clean opacity fades without movement or blur.
- **Done when**: Inline balance toggle causes zero horizontal text shift and every logged row + Undo animates cleanly.
