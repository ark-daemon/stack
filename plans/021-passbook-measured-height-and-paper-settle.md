# 021 — Smooth Passbook height morph, back-sheet paper settle, and inline error disclosure

- **Status**: DONE
- **Commit**: 05f5979
- **Severity**: MEDIUM
- **Category**: Interruptibility & Physicality (plus Missed Opportunities #2 & #3)
- **Estimated scope**: 1 file (`src/dev/HeroLabPreview.tsx`), medium (~65 lines changed)

## Problem

Three animation seams occur inside `SignInPage` (`src/dev/HeroLabPreview.tsx:879-1063`):

1. **Snapping Passbook height (`lines 890-899`)**: When switching between `form` (~380px tall), `sent` (~260px tall), and `google-ok` (~220px tall), the white Passbook container snaps height abruptly by ~120–160px on child swap, and `AnimatePresence mode="wait"` uses symmetric `200ms` exit + `200ms` enter (`400ms` total).
2. **Static stacked back sheets (`lines 880-887`)**: The two paper layers peeking beneath the Passbook sheet never react when the Passbook flips to *"Check your inbox"* or *"Signed in with Google"*.
3. **Hard-jumping email validation error (`lines 1038-1042`)**: Submitting an invalid email snaps the `<p role="alert">` error message into the DOM in 1 frame, jerking the `"Email me a sign-in link"` button downward.

```tsx
/* src/dev/HeroLabPreview.tsx:880-899 — current */
<div
  aria-hidden="true"
  className="absolute inset-x-6 -bottom-3.5 h-10 rounded-b-[22px] bg-[#D6CEFC]"
/>
<div
  aria-hidden="true"
  className="absolute inset-x-3 -bottom-1.5 h-10 rounded-b-[24px] bg-[#F7F5FF] shadow-[0_14px_30px_-14px_rgba(42,31,110,0.22)]"
/>

<div className="relative z-10 rounded-[24px] bg-white px-7 py-8 sm:px-9 sm:py-10 shadow-[0_26px_60px_-28px_rgba(32,24,78,0.28)]">
  <AnimatePresence mode="wait" initial={false}>
    {view === 'sent' ? (
      <motion.div
        key="sent"
        initial={blurInitial}
        animate={blurAnimate}
        exit={blurExit}
        transition={blurTransition}
```

```tsx
/* src/dev/HeroLabPreview.tsx:1038-1042 — current */
{error && (
  <p role="alert" className="mt-1.5 text-[13.5px] text-[#B83242]">
    {error}
  </p>
)}
```

## Target

1. **Measured Passbook height transition**: Wrap the Passbook inner content in a measured container (`ResizeObserver` reading `scrollHeight` on an inner ref) and transition `height` on the white Passbook card over **`220ms var(--ease-out)`** (`cubic-bezier(0.23, 1, 0.32, 1)`), with asymmetric crossfade timing (**`130ms` exit**, **`190ms` enter**) and `filter: blur(2.5px)` bridging (opacity-only `120ms` under `prefersReduced`).
2. **Physical back-sheet settle**: When `view !== 'form'` (confirmation state), shift the two stacked paper back-sheets subtly upward by `2px` / `3px` (`transform: translateY(-2px)` / `translateY(-3px)`) with `transition: transform 240ms var(--ease-out)` so the paper stack visibly settles together.
3. **Smooth inline error disclosure**: Use a `grid-template-rows: 0fr -> 1fr` + `opacity` container (`160ms var(--ease-out)`) so the email error glides open cleanly without snapping the submit button downward.

```tsx
/* target — asymmetric Passbook crossfade */
const enterTransition = prefersReduced
  ? {duration: 0.12, ease: MOTION_EASINGS.easeOut}
  : {duration: 0.19, ease: MOTION_EASINGS.easeOut};
const exitTransition = prefersReduced
  ? {duration: 0.1, ease: MOTION_EASINGS.easeOut}
  : {duration: 0.13, ease: MOTION_EASINGS.easeOut};
```

## Repo conventions to follow

- Measured height accordion/card transitions are explicitly approved in `AUDIT.md` §5 ("`clip-path` and measured height (accordions) are the documented exceptions").
- Uses `--ease-out` (`cubic-bezier(0.23, 1, 0.32, 1)`) from `src/index.css:261` and `MOTION_EASINGS.easeOut` from `src/lib/fluidPhysics.ts:44`.
- Blur stays at `2.5px` (well under the `20px` cap in `AUDIT.md` §5).

## Steps

1. Inside `SignInPage` (`src/dev/HeroLabPreview.tsx:766`), add `const contentMeasureRef = useRef<HTMLDivElement | null>(null);` and `const [sheetHeight, setSheetHeight] = useState<number | undefined>(undefined);`.
2. Add a `useEffect` that observes `contentMeasureRef.current` with `ResizeObserver` and updates `sheetHeight` to `entry.contentRect.height` (fallback `el.offsetHeight`), cleaning up `ro.disconnect()` on unmount.
3. Update the white Passbook container (`src/dev/HeroLabPreview.tsx:890`) to apply `style={{ height: sheetHeight !== undefined && !prefersReduced ? sheetHeight : 'auto', transition: prefersReduced ? 'none' : 'height 220ms var(--ease-out)' }}` and `overflow-hidden`, placing `<div ref={contentMeasureRef} className="px-7 py-8 sm:px-9 sm:py-10">` directly inside it (moving the padding classes onto the inner measured div so `height` matches content seamlessly).
4. Replace the single `blurTransition` (`line 825`) with `enterTransition` (`190ms`) and `exitTransition` (`130ms`), applying `animate={{...blurAnimate, transition: enterTransition}}` and `exit={{...blurExit, transition: exitTransition}}` on `sent`, `google-ok`, and `form`.
5. On the two stacked back sheets (`lines 880-887`), add `style={{ transform: view !== 'form' && !prefersReduced ? 'translateY(-3px)' : 'translateY(0px)', transition: 'transform 240ms var(--ease-out)' }}` (bottom sheet `-3px`, middle sheet `-2px`).
6. Replace the conditional `{error && <p ...>}` at `lines 1038-1042` with a `grid-template-rows` disclosure (`open = Boolean(error)`):
   ```tsx
   <div
     style={{
       display: 'grid',
       gridTemplateRows: error ? '1fr' : '0fr',
       opacity: error ? 1 : 0,
       transition: prefersReduced
         ? 'opacity 120ms ease'
         : 'grid-template-rows 160ms var(--ease-out), opacity 160ms var(--ease-out)',
     }}
   >
     <div className="overflow-hidden">
       <p role="alert" className="pt-1.5 text-[13.5px] text-[#B83242]">
         {error}
       </p>
     </div>
   </div>
   ```

## Boundaries

- Do NOT touch `HeroPage` or `StakdJumpingPuppy.tsx`.
- Do NOT alter form validation rules, button copy, or palette colors.
- Do NOT add new dependencies.
- If lines `818–1063` have drifted since commit `05f5979`, STOP and report instead of improvising.

## Verification

- **Mechanical**: Run `npm run lint` and `npm run build` — both must pass with zero errors.
- **Feel check**: Open `http://localhost:3000/?hero-lab=1&page=signin` and:
  - Click `"Email me a sign-in link"` while empty: confirm the red validation message glides open smoothly over `160ms` without snapping the button, then start typing and confirm it collapses cleanly.
  - Enter `alex@example.com` and submit: confirm the Passbook card's height glides smoothly down from ~380px to ~260px in sync with the `130ms`/`190ms` blur crossfade while the two stacked back sheets compress slightly (`2px`/`3px`).
  - Click `"Use a different email"` and confirm the height smoothly expands back up with zero jump.
  - Toggle `prefers-reduced-motion: reduce` and confirm height snaps cleanly with a gentle `120ms` opacity fade and no blur.
- **Done when**: Passbook height morphs without jumping, back sheets settle subtly, and error message glides smoothly in/out.
