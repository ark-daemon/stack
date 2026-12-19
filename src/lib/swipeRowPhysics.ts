/**
 * Pure gesture physics & single-open-row coordination for swipe-left transaction actions.
 * Zero external dependencies — engineered for iOS Safari & Android Chrome PWAs.
 */

export const SWIPE_ACTION_WIDTH = 128; // Edit (64px) + Delete (64px)
export const SWIPE_EDGE_BUFFER_PX = 24; // Avoid hijacking iOS/Android edge back gestures
export const SWIPE_AXIS_SLOP_PX = 10; // Early axis lock threshold
export const SWIPE_OPEN_RATIO = 0.45; // Snap open past 45% reveal width
export const SWIPE_FLICK_VELOCITY_PX_PER_MS = 0.35; // Crisp flick threshold
export const SWIPE_OVERDRAG_CAP_PX = 28; // Gentle asymptotic rubber-band past reveal width

export type SwipeAxis = 'pending' | 'horizontal' | 'vertical';

/**
 * Returns true if the touch/pointer started inside the left or right system-gesture edge buffer.
 */
export function isWithinScreenEdgeBuffer(
  startX: number,
  viewportWidth: number,
  edgeBufferPx: number = SWIPE_EDGE_BUFFER_PX
): boolean {
  if (!Number.isFinite(startX) || !Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    return false;
  }
  return startX < edgeBufferPx || startX > viewportWidth - edgeBufferPx;
}

/**
 * Early axis lock: stays 'pending' inside slop, yields 100% to vertical scroll when |dy| >= |dx|,
 * and locks horizontal only when |dx| > |dy|.
 */
export function resolveSwipeAxis(
  dx: number,
  dy: number,
  slopPx: number = SWIPE_AXIS_SLOP_PX
): SwipeAxis {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (Math.hypot(absX, absY) < slopPx) {
    return 'pending';
  }
  if (absY >= absX) {
    return 'vertical';
  }
  return 'horizontal';
}

/**
 * Clamps horizontal swipe offset:
 * - Never slides right past 0px.
 * - Tracks 1:1 from 0px down to -revealWidth.
 * - Applies smooth asymptotic rubber-band resistance past -revealWidth.
 */
export function clampSwipeOffset(
  rawOffset: number,
  revealWidth: number = SWIPE_ACTION_WIDTH
): number {
  if (!Number.isFinite(rawOffset) || rawOffset >= 0) {
    return 0;
  }
  if (rawOffset >= -revealWidth) {
    return rawOffset;
  }
  const over = Math.abs(rawOffset) - revealWidth;
  const rubber = (over / (over + 60)) * SWIPE_OVERDRAG_CAP_PX;
  return -(revealWidth + rubber);
}

/**
 * Determines whether releasing a swipe gesture should snap open to -revealWidth or snap closed to 0.
 * Zero hair-trigger delete: only snaps open to the action tray.
 */
export function shouldSnapOpenSwipe(params: {
  offset: number;
  velocityPxPerMs: number;
  wasOpen: boolean;
  revealWidth?: number;
}): boolean {
  const {offset, velocityPxPerMs, wasOpen, revealWidth = SWIPE_ACTION_WIDTH} = params;
  // Crisp rightward flick always closes
  if (velocityPxPerMs >= SWIPE_FLICK_VELOCITY_PX_PER_MS) {
    return false;
  }
  // Crisp leftward flick snaps open once visibly moved
  if (velocityPxPerMs <= -SWIPE_FLICK_VELOCITY_PX_PER_MS && offset <= -18) {
    return true;
  }
  const threshold = wasOpen ? revealWidth * 0.6 : revealWidth * SWIPE_OPEN_RATIO;
  return Math.abs(offset) >= threshold;
}

// ---------------------------------------------------------------------------
// Lightweight singleton coordinator: guarantees only one row is open at a time
// ---------------------------------------------------------------------------

type SwipeRowListener = (openRowId: string | null) => void;

let activeOpenRowId: string | null = null;
const listeners = new Set<SwipeRowListener>();

export function getOpenSwipeRowId(): string | null {
  return activeOpenRowId;
}

export function setOpenSwipeRowId(rowId: string | null): void {
  if (activeOpenRowId === rowId) return;
  activeOpenRowId = rowId;
  for (const listener of listeners) {
    listener(activeOpenRowId);
  }
}

export function closeAnyOpenSwipeRow(): void {
  setOpenSwipeRowId(null);
}

export function subscribeOpenSwipeRow(listener: SwipeRowListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
