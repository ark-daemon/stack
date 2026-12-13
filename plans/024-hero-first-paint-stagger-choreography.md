# 024 — Add subtle non-blocking first-paint stagger choreography to Hero Page

- **Status**: DONE
- **Commit**: 05f5979
- **Severity**: LOW
- **Category**: Missed Opportunity (#1 — First-paint Choreography)
- **Estimated scope**: 1 file (`src/dev/HeroLabPreview.tsx`), small (~35 lines changed)

## Problem

On initial visit to `HeroPage` (`src/dev/HeroLabPreview.tsx:280-351`), the monumental headline, supporting sentence, primary `Start free` CTA, and Living Money Stack all appear flat at once with zero visual choreography. Onboarding / landing heroes are rare first-time impressions where `AUDIT.md` §1 and §7 explicitly permit a quiet, non-blocking staggered entrance (`30–80ms` non-uniform delays).

```tsx
/* src/dev/HeroLabPreview.tsx:280-344 — current (no entrance choreography) */
<div className="mx-auto max-w-[920px] text-center">
  <h1 ...>...</h1>
  <p ...>...</p>
  <div className="mt-7 flex justify-center">...</div>
</div>
<div aria-label="Interactive Stakd money layers" className="mx-auto mt-4 sm:mt-5 max-w-[820px]">
```

## Target

Add a one-shot, CSS-only (off-main-thread compositor!) entrance choreography with **4 non-uniform stagger stops** (`0ms`, `45ms`, `85ms`, `135ms`), short `8px` vertical rise, `260ms var(--ease-out)`, and zero interaction blocking (`pointer-events` never disabled). Under `@media (prefers-reduced-motion: reduce)`, drop the vertical offset completely and use a brief `160ms` opacity fade only.

```css
/* target — inside HeroLabPreview <style> block */
@keyframes hero-enter-rise {
  from {
    opacity: 0;
    transform: translate3d(0, 8px, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

.hero-stagger {
  animation: hero-enter-rise 260ms var(--ease-out) both;
}
.hero-stagger-1 { animation-delay: 0ms; }
.hero-stagger-2 { animation-delay: 45ms; }
.hero-stagger-3 { animation-delay: 85ms; }
.hero-stagger-4 { animation-delay: 135ms; }

@media (prefers-reduced-motion: reduce) {
  @keyframes hero-enter-fade {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  .hero-stagger {
    animation: hero-enter-fade 160ms ease both;
    animation-delay: 0ms;
  }
}
```

## Repo conventions to follow

- Uses pure CSS keyframes on `transform` + `opacity` (compositor-only, smooth even during page load per `AUDIT.md` §5).
- Uses `--ease-out` (`cubic-bezier(0.23, 1, 0.32, 1)`) from `src/index.css:261`.
- Follows `AUDIT.md` §7: non-uniform delays in the `30–80ms` band (`0ms → 45ms → 85ms → 135ms`), total finish under `400ms`, one entrance per logical container (never staggering individual words or buttons inside the stack).

## Steps

1. In the `<style>` tag inside `HeroLabPreview` (`src/dev/HeroLabPreview.tsx:1143-1149`), add the exact `.hero-stagger` CSS keyframes and reduced-motion override from the target above.
2. In `HeroPage`:
   - Add `hero-stagger hero-stagger-1` to the `<h1>` (`src/dev/HeroLabPreview.tsx:281`).
   - Add `hero-stagger hero-stagger-2` to the supporting `<p>` (`src/dev/HeroLabPreview.tsx:321`).
   - Add `hero-stagger hero-stagger-3` to the `Start free` CTA wrapper `<div>` (`src/dev/HeroLabPreview.tsx:326`).
   - Add `hero-stagger hero-stagger-4` to the Living Money Stack wrapper `<div>` (`src/dev/HeroLabPreview.tsx:341`).
3. Ensure that when returning from `SignInPage` via `popstate` (Plan 019), the hero does NOT get stuck invisible — `animation-fill-mode: both` always resolves cleanly to `opacity: 1` within `395ms`.

## Boundaries

- Do NOT stagger individual words inside `<h1>`, individual preset chips, or individual stack layers (one container entrance per group).
- Do NOT add JS timers or block pointer events during the entrance.
- Do NOT touch `StakdJumpingPuppy.tsx` or `SignInPage`.
- If the cited lines have drifted since commit `05f5979`, STOP and report instead of improvising.

## Verification

- **Mechanical**: Run `npm run lint` and `npm run build` — both must pass with zero errors.
- **Feel check**: Hard-reload `http://localhost:3000/?hero-lab=1&page=hero`:
  - Confirm the headline → subhead → `Start free` → Living Money Stack cascade softly into place in under `400ms` with zero bounce and zero layout shift.
  - Set Chrome DevTools Animations panel to `10%` playback speed and confirm the 4 stages stagger non-uniformly (`0 / 45 / 85 / 135ms`) and never leave any element stuck at `opacity: 0`.
  - Toggle `prefers-reduced-motion: reduce` and reload: confirm all 4 blocks fade gently in place (`160ms`) with zero vertical movement.
- **Done when**: First load feels calmly choreographed, finishes cleanly under `400ms`, and respects reduced motion.
