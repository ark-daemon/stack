# 020 — Pause puppy rAF when hidden, remove live shadow blur, and smooth direction turn

- **Status**: DONE
- **Commit**: 05f5979
- **Severity**: HIGH
- **Category**: Performance & Physicality
- **Estimated scope**: 1 file (`src/dev/StakdJumpingPuppy.tsx`), small (~55 lines changed)

## Problem

Three animation defects exist in `src/dev/StakdJumpingPuppy.tsx`:

1. **Unpaused background `rAF` loop (`StakdJumpingPuppy.tsx:209-359`)**: `requestAnimationFrame` runs continuously at 60/120fps even when the browser tab is hidden (`document.hidden`) or the puppy is scrolled out of the viewport, burning CPU/battery for invisible frames.
2. **Per-frame `filter: blur(3px)` on contact shadow (`StakdJumpingPuppy.tsx:395-405`)**: Applying a CSS blur filter to an element whose `transform` and `opacity` mutate every frame forces a blur pass on every animated frame.
3. **Instantaneous 1-frame direction snap (`StakdJumpingPuppy.tsx:107`, `333`)**: `p.facing` flips immediately from `1` to `-1` in a single frame inside `launchHop`, mirroring the entire puppy abruptly instead of turning smoothly.

```tsx
/* src/dev/StakdJumpingPuppy.tsx:331-334 — current */
if (flipRef.current) {
  // Tilt is applied inside the flipped coordinate frame so positive tilt pitches nose up!
  flipRef.current.style.transform = `scaleX(${p.facing}) rotate(${(-tilt).toFixed(2)}deg)`;
}

/* src/dev/StakdJumpingPuppy.tsx:395-405 — current */
<div
  ref={shadowRef}
  aria-hidden="true"
  className="absolute bottom-[1px] left-1/2 h-[7px] w-[50px] rounded-full bg-[#2A1F6E]"
  style={{
    transform: 'translateX(-50%)',
    opacity: 0.2,
    filter: 'blur(3px)',
    willChange: 'transform, opacity',
  }}
/>
```

## Target

1. **Visibility & viewport gating**: Pause `requestAnimationFrame` whenever `document.hidden === true` or `IntersectionObserver` reports the track is outside the viewport, and cleanly resume with a fresh `lastTime = performance.now()` (avoiding huge `dt` jumps on return).
2. **Pre-softened radial-gradient shadow**: Replace `bg-[#2A1F6E]` + `filter: 'blur(3px)'` with a pure soft `radial-gradient(ellipse at center, rgba(42, 31, 110, 0.34) 0%, rgba(42, 31, 110, 0.14) 55%, rgba(42, 31, 110, 0) 78%)` and zero `filter` property.
3. **Smooth continuous turn (`facingScale`)**: Add `facingScale: number` to `PhysicsState` (starting at `1`), smoothly converging toward `p.facing` (`1` or `-1`) with exponential ease-out (`p.facingScale += (p.facing - p.facingScale) * (1 - Math.exp(-22 * dt))`, snapping when `Math.abs(p.facing - p.facingScale) < 0.005`), and apply `scaleX(${p.facingScale.toFixed(4)})` on `flipRef` (clamping `|facingScale| >= 0.08` on the crossover frame so the silhouette never collapses to a 0px hairline).

```tsx
/* target — shadow without live blur filter */
<div
  ref={shadowRef}
  aria-hidden="true"
  className="absolute bottom-0 left-1/2 h-[11px] w-[62px] rounded-full"
  style={{
    background:
      'radial-gradient(ellipse at center, rgba(42, 31, 110, 0.34) 0%, rgba(42, 31, 110, 0.14) 52%, rgba(42, 31, 110, 0) 76%)',
    transform: 'translateX(-50%)',
    opacity: 0.85,
    willChange: 'transform, opacity',
  }}
/>
```

## Repo conventions to follow

- Follows Sonner Principle #4 in `emil-design-eng` ("Handle edge cases invisibly — pause timers when the tab is hidden") and `AUDIT.md` §5 (avoid unnecessary per-frame filter/blur rasterization).
- Preserves the settled product decision to keep the puppy hopping smoothly on this Windows machine (do NOT re-introduce a `prefers-reduced-motion` freeze).

## Steps

1. In `PhysicsState` (`src/dev/StakdJumpingPuppy.tsx:14-34`), add `facingScale: number;` and initialize it to `1` in `p` (`line 183`).
2. Inside the `frame(now)` loop (`src/dev/StakdJumpingPuppy.tsx:300`), update `facingScale` smoothly each frame:
   ```ts
   const turnLerp = 1 - Math.exp(-22 * dt);
   p.facingScale += (p.facing - p.facingScale) * turnLerp;
   if (Math.abs(p.facing - p.facingScale) < 0.005) {
     p.facingScale = p.facing;
   }
   const renderScaleX =
     Math.abs(p.facingScale) < 0.08
       ? (p.facingScale >= 0 ? 0.08 : -0.08)
       : p.facingScale;
   ```
   And update `flipRef.current.style.transform` (`line 333`) to:
   ```ts
   flipRef.current.style.transform = `scaleX(${renderScaleX.toFixed(4)}) rotate(${(-tilt).toFixed(2)}deg)`;
   ```
3. In the `useEffect` (`src/dev/StakdJumpingPuppy.tsx:154-367`), track `let isVisible = !document.hidden;` and `let isInView = true;`, plus a helper `syncLoop()`:
   - When `isVisible && isInView` and `rafId === 0`: set `lastTime = performance.now()`, shift `p.nextAutoHopAt` forward if stale (`Math.max(p.nextAutoHopAt, lastTime + 450)`), and start `rafId = window.requestAnimationFrame(frame)`.
   - When `!isVisible || !isInView` and `rafId !== 0`: `window.cancelAnimationFrame(rafId); rafId = 0;`.
   - Attach a `document.addEventListener('visibilitychange', onVis)` listener and an `IntersectionObserver` on `trackEl` (`{threshold: 0.01}`), cleaning up both on unmount.
4. Replace the blurred shadow element at `src/dev/StakdJumpingPuppy.tsx:395-405` with the radial-gradient target above, and update `shadowOpacity` (`line 322`) to `const shadowOpacity = 0.9 - liftRatio * 0.55;` so the gradient's alpha stays crisp when grounded and softens mid-air.
5. Remove redundant `willChange: 'transform'` from `flipRef` (`line 423`) since `bodyRef` already promotes the sprite layer.

## Boundaries

- Do NOT modify the SVG puppy paths, colors (`#F9F8EE`, `#282329`), ear shapes, eye placement, or nose shape.
- Do NOT change the jump state machine (`idle | crouch | airborne | land`) or click-queuing logic.
- Do NOT touch `src/dev/HeroLabPreview.tsx` or add dependencies.
- If the code at the cited lines has drifted since commit `05f5979`, STOP and report instead of improvising.

## Verification

- **Mechanical**: Run `npm run lint` and `npm run build` — both must pass with zero errors.
- **Feel check**: Open `http://localhost:3000/?hero-lab=1&page=hero` and:
  - Watch the puppy turn left ↔ right over 5–6 hops; confirm it visibly turns smoothly (~140ms) instead of snapping backward in 1 frame.
  - Check the shadow directly under its paws: confirm it looks soft and grounded with zero hard box edge, shrinking cleanly at jump apex.
  - Open Chrome DevTools Performance monitor, switch to another tab or scroll the puppy offscreen, and confirm frame script activity drops to ~0%. Return to the tab and confirm the puppy resumes cleanly without a giant jump glitch.
- **Done when**: Turns animate smoothly, shadow renders without CSS `filter: blur`, and `rAF` pauses cleanly when hidden or offscreen.
