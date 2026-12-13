# 018 — Smooth Hero Living Money Stack layer accordions

- **Status**: DONE
- **Commit**: 05f5979
- **Severity**: HIGH
- **Category**: Interruptibility & Physicality
- **Estimated scope**: 1 file (`src/dev/HeroLabPreview.tsx`), small (~45 lines changed)

## Problem

The 4 stacked money layers on the Hero Page (`Safe to spend`, `Set aside for bills`, `Shared household space`, `Savings and optional tools`) wrap their expanded body inside `<AnimatePresence initial={false}>` and only animate `opacity` and `filter: blur(2px)`. When the user switches layers, the height of the closing layer vanishes in a single frame and the newly opened layer snaps open immediately, causing every layer beneath it to jump violently instead of gliding open like physical paper folders.

```tsx
/* src/dev/HeroLabPreview.tsx:377-386 — current (repeated at lines 534-543, 590-599, 675-684) */
<AnimatePresence initial={false}>
  {openLayer === 'spend' && (
    <motion.div
      key="spend-body"
      initial={prefersReduced ? {opacity: 0} : {opacity: 0, filter: 'blur(2px)'}}
      animate={{opacity: 1, filter: 'blur(0px)'}}
      exit={prefersReduced ? {opacity: 0} : {opacity: 0, filter: 'blur(2px)'}}
      transition={layerRevealTransition}
      className="px-6 sm:px-8 pb-6 pt-1 space-y-4"
    >
```

## Target

Replace the mount/unmount opacity-only reveal on all 4 layers with a shared, interruptible CSS `grid-template-rows: 0fr -> 1fr` disclosure helper (`StackLayerBody`) paired with `opacity` and subtle `filter: blur(2px)` bridging. Because CSS transitions retarget from the current computed value, clicking rapidly between layers glides smoothly without snapping or restarting from zero.

```tsx
/* target — reusable helper inside src/dev/HeroLabPreview.tsx */
const StackLayerBody: React.FC<{
  open: boolean;
  prefersReduced: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({open, prefersReduced, className = '', children}) => (
  <div
    aria-hidden={!open}
    style={{
      display: 'grid',
      gridTemplateRows: open ? '1fr' : '0fr',
      opacity: open ? 1 : 0,
      transition: prefersReduced
        ? 'opacity 140ms ease'
        : open
          ? 'grid-template-rows 240ms var(--ease-out), opacity 200ms var(--ease-out)'
          : 'grid-template-rows 190ms var(--ease-out), opacity 140ms var(--ease-out)',
    }}
  >
    <div
      className="overflow-hidden"
      style={{
        filter: open || prefersReduced ? 'blur(0px)' : 'blur(2px)',
        transition: prefersReduced ? 'none' : 'filter 180ms var(--ease-out)',
        pointerEvents: open ? 'auto' : 'none',
      }}
    >
      <div className={className}>{children}</div>
    </div>
  </div>
);
```

## Repo conventions to follow

- Shared easing tokens live in `src/index.css:261-263`:
  `--ease-out: cubic-bezier(0.23, 1, 0.32, 1);`
- Exit durations are faster than enter durations (`190ms` close vs. `240ms` open; `140ms` opacity fade-out vs. `200ms` fade-in), matching `AUDIT.md` §2 and §4.
- Reduced-motion fallback preserves opacity feedback (`opacity 140ms ease`) while eliminating height and blur motion, matching `src/index.css:1078-1119`.

## Steps

1. In `src/dev/HeroLabPreview.tsx`, add the `StackLayerBody` helper component right above `HeroPage` (near line 176) using the exact target code above. Make sure closed layer inputs/buttons are not keyboard-focusable when collapsed by adding `inert={!open || undefined}` (or passing `inert` via a ref/prop check compatible with React 19: `inert={!open}`) on the inner `overflow-hidden` wrapper.
2. In `HeroPage`, remove the unused `layerRevealTransition` constant (`src/dev/HeroLabPreview.tsx:227-229`).
3. Replace `<AnimatePresence initial={false}>` + `<motion.div key="spend-body" ...>` at `src/dev/HeroLabPreview.tsx:377-506` with `<StackLayerBody open={openLayer === 'spend'} prefersReduced={Boolean(prefersReduced)} className="px-6 sm:px-8 pb-6 pt-1 space-y-4">`.
4. Replace `<AnimatePresence initial={false}>` + `<motion.div key="bills-body" ...>` at `src/dev/HeroLabPreview.tsx:534-562` with `<StackLayerBody open={openLayer === 'bills'} prefersReduced={Boolean(prefersReduced)} className="px-6 sm:px-8 pb-6">`.
5. Replace `<AnimatePresence initial={false}>` + `<motion.div key="shared-body" ...>` at `src/dev/HeroLabPreview.tsx:590-647` with `<StackLayerBody open={openLayer === 'shared'} prefersReduced={Boolean(prefersReduced)} className="px-6 sm:px-8 pb-6">`.
6. Replace `<AnimatePresence initial={false}>` + `<motion.div key="savings-body" ...>` at `src/dev/HeroLabPreview.tsx:675-717` with `<StackLayerBody open={openLayer === 'savings'} prefersReduced={Boolean(prefersReduced)} className="px-6 sm:px-8 pb-6">`.

## Boundaries

- Do NOT modify `src/views/SignInView.tsx`, `src/dev/StakdJumpingPuppy.tsx`, or `src/index.css`.
- Do NOT alter the 4 layer colors, copy, border radii, or `aria-expanded` attributes.
- Do NOT add new dependencies.
- If the code at the cited lines has drifted since commit `05f5979`, STOP and report instead of improvising.

## Verification

- **Mechanical**: Run `npm run lint` (`tsc --noEmit`) and `npm run build` — both must exit with code `0` and zero TypeScript errors.
- **Feel check**: Open `http://localhost:3000/?hero-lab=1&page=hero` and:
  - Click sequentially through `Set aside for bills` → `Shared household space` → `Savings and optional tools` → `Safe to spend`. Confirm every layer glides open smoothly and lower layers ride smoothly down/up with zero single-frame height snaps.
  - Rapidly spam clicks back and forth between `Safe to spend` and `Shared household space` mid-transition — confirm the height reverses smoothly from its mid-animation position without jumping or restarting from zero.
  - Tab through the page with the keyboard and confirm focus skips controls inside collapsed layers.
  - In Chrome DevTools Animations panel at `10%` playback speed, confirm opacity fades slightly faster than height on exit (`140ms` vs `190ms`) so text never clips awkwardly against the shrinking edge.
  - Toggle `prefers-reduced-motion: reduce` in DevTools Rendering panel and confirm layers switch with a gentle `140ms` opacity fade and zero blur/slide motion.
- **Done when**: All 4 layers expand/collapse smoothly under rapid interruption, keyboard focus respects collapsed state, and build passes cleanly.
