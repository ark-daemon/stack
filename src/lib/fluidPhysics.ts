/**
 * Apple WWDC Fluid Interfaces physics & gesture primitives translated for the web.
 *
 * - Exponential momentum projection (`project`)
 * - Asymptotic soft-boundary resistance (`rubberband`)
 * - Rolling pointer velocity history (`VelocityTracker`)
 * - Critically damped vs. momentum spring presets
 * - Ref-counted iOS-style background canvas depth (direct `.app-canvas` transform)
 */

/**
 * Apple's exact momentum projection function (WWDC 2018 Designing Fluid Interfaces).
 * Projects resting displacement (px) from initial velocity (px/s).
 * decelerationRate: 0.998 = normal scroll feel, 0.995 = snappy sheet/card flick.
 */
export function project(initialVelocityPxPerSec: number, decelerationRate = 0.995): number {
  return ((initialVelocityPxPerSec / 1000) * decelerationRate) / (1 - decelerationRate);
}

/**
 * Apple's exact soft-boundary rubber-banding formula.
 * Progressively resists overshoot past a boundary instead of hard-stopping.
 */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  const safeDim = Math.max(1, dimension);
  return (overshoot * safeDim * constant) / (safeDim + constant * Math.abs(overshoot));
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Shared easing curves aligned with `--ease-*` tokens in `src/index.css` */
export const MOTION_EASINGS = {
  /** Strong ease-out for UI entrances, exits, and responsive confirmations */
  easeOut: [0.23, 1, 0.32, 1] as const,
  /** Strong ease-in-out for on-screen movement and morphing */
  easeInOut: [0.77, 0, 0.175, 1] as const,
  /** iOS-like drawer and sheet curve */
  drawer: [0.32, 0.72, 0, 1] as const,
} as const;

/** Multi-touch guard: accepts a pointer drag only when no pointer is currently active */
export function shouldAcceptDragPointerDown(
  activePointerId: number | null,
  enableDrag: boolean,
  reducedMotion: boolean
): boolean {
  return enableDrag && !reducedMotion && activePointerId === null;
}

interface VelocitySample {
  x: number;
  y: number;
  t: number;
}

/**
 * Tracks a rolling ~110ms window of pointer samples to compute smooth,
 * instantaneous release velocity (px/s) for velocity handoff and momentum projection.
 */
export class VelocityTracker {
  private samples: VelocitySample[] = [];
  private readonly windowMs = 110;

  reset(x: number, y: number, t = performance.now()) {
    this.samples = [{x, y, t}];
  }

  add(x: number, y: number, t = performance.now()) {
    this.samples.push({x, y, t});
    this.prune(t);
  }

  private prune(now: number) {
    const cutoff = now - this.windowMs;
    while (this.samples.length > 2 && this.samples[0].t < cutoff) {
      this.samples.shift();
    }
  }

  getVelocity(now = performance.now()): {vx: number; vy: number} {
    this.prune(now);
    if (this.samples.length < 2) return {vx: 0, vy: 0};

    const newest = this.samples[this.samples.length - 1];
    // If finger paused before lifting, velocity has decayed to zero
    if (now - newest.t > 95) return {vx: 0, vy: 0};

    const oldest = this.samples[0];
    const dt = (newest.t - oldest.t) / 1000;
    if (dt < 0.004) return {vx: 0, vy: 0};

    return {
      vx: (newest.x - oldest.x) / dt,
      vy: (newest.y - oldest.y) / dt,
    };
  }
}

/**
 * Motion spring presets tuned to Apple's damping-ratio / response defaults:
 * - Default UI: critically damped (bounce 0, smooth settle, zero distraction)
 * - Momentum / flick: slight underdamped bounce ONLY when preceded by gesture momentum
 */
export const FLUID_SPRINGS = {
  /** Critically damped default for sheets, modals, and trigger-origin pop-ins */
  sheetEnter: {type: 'spring' as const, bounce: 0, visualDuration: 0.34},
  /** Brisk critically damped symmetric exit */
  sheetExit: {type: 'spring' as const, bounce: 0, visualDuration: 0.22},
  /** Slight bounce reserved exclusively for momentum-driven drag/flick release */
  momentumBounce: {type: 'spring' as const, bounce: 0.16, visualDuration: 0.34},
  /** Critically damped snap for gentle (low-velocity) release */
  gentleSettle: {type: 'spring' as const, bounce: 0, visualDuration: 0.32},
  /** Crisp critically damped spring for inline disclosures & trays */
  disclosure: {type: 'spring' as const, bounce: 0, visualDuration: 0.26},
  /** Smooth critically damped glide for segmented/nav active indicators */
  indicator: {type: 'spring' as const, bounce: 0, visualDuration: 0.3},
};

/**
 * Coordinates iOS-style background canvas push-back directly on `.app-canvas`
 * across any number of active or stacked modals/sheets without React re-renders
 * or inherited CSS custom property style recalcs.
 */
const activeSheetDepths = new Map<symbol, number>();
let appCanvasEl: HTMLElement | null = null;

function resolveAppCanvas(): HTMLElement | null {
  if (appCanvasEl && appCanvasEl.isConnected) return appCanvasEl;
  if (typeof document === 'undefined') return null;
  return document.querySelector<HTMLElement>('.app-canvas');
}

function syncRootSheetDepth() {
  if (typeof document === 'undefined') return;
  let maxDepth = 0;
  for (const depth of activeSheetDepths.values()) {
    if (depth > maxDepth) maxDepth = depth;
  }
  const canvas = resolveAppCanvas();
  if (!canvas) return;
  if (maxDepth <= 0.001 || prefersReducedMotion()) {
    canvas.style.removeProperty('transform');
    canvas.style.removeProperty('will-change');
  } else {
    canvas.style.willChange = 'transform';
    canvas.style.transform = `scale(${(1 - maxDepth * 0.014).toFixed(5)})`;
  }
}

export function registerAppCanvas(el: HTMLElement | null) {
  appCanvasEl = el;
  syncRootSheetDepth();
}

export function setSheetDepth(token: symbol, depth: number) {
  const clamped = clamp(depth, 0, 1);
  if (clamped <= 0.001) {
    activeSheetDepths.delete(token);
  } else {
    activeSheetDepths.set(token, clamped);
  }
  syncRootSheetDepth();
}

export function clearSheetDepth(token: symbol) {
  if (activeSheetDepths.delete(token)) {
    syncRootSheetDepth();
  }
}
