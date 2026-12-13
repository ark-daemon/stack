# 019 — Make Hero ↔ Sign-In transition asymmetric and browser Back instant

- **Status**: DONE
- **Commit**: 05f5979
- **Severity**: HIGH
- **Category**: Performance & Timing
- **Estimated scope**: 1 file (`src/dev/HeroLabPreview.tsx`), small (~30 lines changed)

## Problem

In `HeroLabPreview`, switching between the Hero Page and the Sign-In Page uses `<AnimatePresence mode="wait">` with a symmetric `200ms` exit and `200ms` enter (`400ms` total perceived wait before the destination page settles). Worse, triggering browser Back/Forward (`popstate`) runs the exact same blocking `400ms` wait, making native back navigation feel sluggish.

```tsx
/* src/dev/HeroLabPreview.tsx:1126-1133 & 1152-1174 — current */
useEffect(() => {
  const onPop = () => {
    const p = new URLSearchParams(window.location.search).get('page');
    setPage(p === 'signin' ? 'signin' : 'hero');
  };
  window.addEventListener('popstate', onPop);
  return () => window.removeEventListener('popstate', onPop);
}, []);
...
<AnimatePresence mode="wait" initial={false}>
  {page === 'hero' ? (
    <motion.div
      key="hero-page"
      initial={prefersReduced ? {opacity: 0} : {opacity: 0, transform: 'scale(0.992)'}}
      animate={{opacity: 1, transform: 'scale(1)'}}
      exit={prefersReduced ? {opacity: 0} : {opacity: 0, transform: 'scale(0.992)'}}
      transition={{duration: 0.2, ease: MOTION_EASINGS.easeOut}}
    >
      <HeroPage onGoSignIn={() => navigate('signin')} onToast={showToast} />
    </motion.div>
  ) : (
    <motion.div
      key="signin-page"
      initial={prefersReduced ? {opacity: 0} : {opacity: 0, transform: 'scale(0.992)'}}
      animate={{opacity: 1, transform: 'scale(1)'}}
      exit={prefersReduced ? {opacity: 0} : {opacity: 0, transform: 'scale(0.992)'}}
      transition={{duration: 0.2, ease: MOTION_EASINGS.easeOut}}
    >
      <SignInPage onBackHero={() => navigate('hero')} onToast={showToast} />
    </motion.div>
  )}
</AnimatePresence>
```

## Target

- Track an `instantNavRef` / `instantNav` state flag set to `true` on `popstate` (browser Back/Forward) and reset to `false` on explicit click navigation (`navigate`).
- Use asymmetric timing on explicit clicks: snappy **`110ms` exit** + responsive **`180ms` enter** (`290ms` total, under the 300ms perceived budget) using `MOTION_EASINGS.easeOut` (`[0.23, 1, 0.32, 1]`), and **`0ms` (instant)** when triggered by `popstate`.

```tsx
/* target — asymmetric enter/exit helper */
const pageEnterTransition = instantNav
  ? {duration: 0}
  : prefersReduced
    ? {duration: 0.12, ease: MOTION_EASINGS.easeOut}
    : {duration: 0.18, ease: MOTION_EASINGS.easeOut};

const pageExitTransition = instantNav
  ? {duration: 0}
  : {duration: 0.11, ease: MOTION_EASINGS.easeOut};

/* applied on both motion.div wrappers */
<motion.div
  key="hero-page"
  initial={
    instantNav
      ? false
      : prefersReduced
        ? {opacity: 0}
        : {opacity: 0, transform: 'scale(0.992)'}
  }
  animate={{opacity: 1, transform: 'scale(1)', transition: pageEnterTransition}}
  exit={
    instantNav
      ? {opacity: 1, transition: {duration: 0}}
      : prefersReduced
        ? {opacity: 0, transition: pageExitTransition}
        : {opacity: 0, transform: 'scale(0.992)', transition: pageExitTransition}
  }
>
```

## Repo conventions to follow

- Shared Motion easing tuples live in `src/lib/fluidPhysics.ts:42-49` (`MOTION_EASINGS.easeOut = [0.23, 1, 0.32, 1]`).
- Follows `AUDIT.md` §2 (UI animations under `300ms`; exit faster than enter) and `plans/002-remove-route-view-enter-animation.md` (zero delay on instant/browser navigation).

## Steps

1. In `HeroLabPreview` (`src/dev/HeroLabPreview.tsx:1100`), add `const [instantNav, setInstantNav] = useState(false);`.
2. Inside `navigate` (`src/dev/HeroLabPreview.tsx:1115`), call `setInstantNav(false);` right before `setPage(next);`.
3. Inside `onPop` (`src/dev/HeroLabPreview.tsx:1127`), call `setInstantNav(true);` right before `setPage(...)`.
4. Define `pageEnterTransition` and `pageExitTransition` using the exact target values above (`0.18s` enter, `0.11s` exit, `0` for `instantNav`, `MOTION_EASINGS.easeOut`).
5. Update both `key="hero-page"` and `key="signin-page"` `<motion.div>` wrappers (`src/dev/HeroLabPreview.tsx:1154-1173`) to use per-state `animate={{ ..., transition: pageEnterTransition }}` and `exit={{ ..., transition: pageExitTransition }}`.

## Boundaries

- Do NOT alter `HeroPage` or `SignInPage` internals in this plan.
- Do NOT change URL query parameter semantics (`?hero-lab=1&page=hero|signin`).
- Do NOT add new dependencies.
- If the code at lines `1115–1174` has drifted since commit `05f5979`, STOP and report instead of improvising.

## Verification

- **Mechanical**: Run `npm run lint` and `npm run build` — both must pass with zero errors.
- **Feel check**: Open `http://localhost:3000/?hero-lab=1&page=hero` and:
  - Click `Start free` and `Back to stakd` — confirm the exit snaps cleanly (`110ms`) and the next page settles briskly (`180ms`) with no sluggish dead gap.
  - Press the browser Back and Forward buttons — confirm the switch happens instantaneously with zero transition lag.
  - Toggle `prefers-reduced-motion: reduce` and confirm clicking `Sign in` uses a brief `120ms` opacity-only crossfade with no scale change.
- **Done when**: Explicit clicks complete under `290ms` with faster exit than enter, and browser `popstate` swaps in `0ms`.
