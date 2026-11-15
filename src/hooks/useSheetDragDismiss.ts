import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

interface UseSheetDragDismissOptions {
  isOpen: boolean;
  onClose: () => void;
}

const DISMISS_DISTANCE_PX = 110;
const DISMISS_VELOCITY_PX_PER_MS = 0.11;

/**
 * Apple rubber-band damping for pulling upward past the sheet's resting edge.
 */
function rubberband(overshoot: number, dimension: number, constant = 0.25): number {
  const damped =
    (Math.abs(overshoot) * dimension * constant) /
    (dimension + constant * Math.abs(overshoot));
  return overshoot < 0 ? -damped : damped;
}

/**
 * Adds 1:1 pointer-tracked mobile swipe-to-dismiss physics to bottom sheets:
 * - Single-pointer capture (ignores extra fingers mid-drag)
 * - Direct GPU transform updates without cascading CSS variable recalc
 * - Rubber-banded upward resistance & velocity-based flick dismissal
 */
export function useSheetDragDismiss({
  isOpen,
  onClose,
}: UseSheetDragDismissOptions) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const startYRef = useRef(0);
  const currentOffsetRef = useRef(0);
  const samplesRef = useRef<Array<{ y: number; t: number }>>([]);
  const closingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (closingTimerRef.current !== null) {
      window.clearTimeout(closingTimerRef.current);
      closingTimerRef.current = null;
    }
    if (isOpen && sheetRef.current) {
      sheetRef.current.style.animation = '';
      sheetRef.current.style.transition = '';
      sheetRef.current.style.transform = '';
      sheetRef.current.style.opacity = '';
      currentOffsetRef.current = 0;
      pointerIdRef.current = null;
    }
    return () => {
      if (closingTimerRef.current !== null) {
        window.clearTimeout(closingTimerRef.current);
      }
    };
  }, [isOpen]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (!isOpen || window.innerWidth >= 640) return;
    if (pointerIdRef.current !== null) return; // Multi-touch guard
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, [role="tab"]')) {
      return;
    }

    const sheet = sheetRef.current;
    if (!sheet) return;

    pointerIdRef.current = e.pointerId;
    startYRef.current = e.clientY;
    currentOffsetRef.current = 0;
    samplesRef.current = [{ y: e.clientY, t: performance.now() }];
    sheet.style.animation = 'none';
    sheet.style.transition = 'none';

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const sheet = sheetRef.current;
    if (!sheet) return;

    const rawDelta = e.clientY - startYRef.current;
    const visualOffset =
      rawDelta < 0 ? rubberband(rawDelta, sheet.offsetHeight || 320, 0.22) : rawDelta;

    currentOffsetRef.current = visualOffset;
    sheet.style.transform = `translateY(${visualOffset}px)`;

    const now = performance.now();
    samplesRef.current.push({ y: e.clientY, t: now });
    if (samplesRef.current.length > 5) {
      samplesRef.current.shift();
    }
  };

  const finishDrag = (e: ReactPointerEvent<HTMLElement>, cancelled = false) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors on synthetic events
    }

    const sheet = sheetRef.current;
    if (!sheet) return;

    const samples = samplesRef.current;
    let velocity = 0;
    if (samples.length >= 2) {
      const oldest = samples[0];
      const latest = samples[samples.length - 1];
      const dt = Math.max(1, latest.t - oldest.t);
      velocity = (latest.y - oldest.y) / dt; // px per ms
    }

    const offset = currentOffsetRef.current;
    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (
      !cancelled &&
      offset > 0 &&
      (offset >= DISMISS_DISTANCE_PX || velocity > DISMISS_VELOCITY_PX_PER_MS)
    ) {
      if (prefersReducedMotion) {
        sheet.style.transition = 'opacity 140ms ease-out';
        sheet.style.opacity = '0';
      } else {
        sheet.style.transition =
          'transform 220ms var(--ease-drawer), opacity 180ms ease-out';
        sheet.style.transform = 'translateY(100%)';
        sheet.style.opacity = '0';
      }
      closingTimerRef.current = window.setTimeout(() => {
        onClose();
      }, 190);
      return;
    }

    // Spring settle back to resting position along the same vertical axis
    sheet.style.transition = prefersReducedMotion
      ? 'opacity 150ms ease-out'
      : 'transform 260ms var(--ease-drawer)';
    sheet.style.transform = 'translateY(0px)';
    currentOffsetRef.current = 0;
  };

  return {
    sheetRef,
    dragHandleProps: {
      style: { touchAction: 'none' as const },
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: (e: ReactPointerEvent<HTMLElement>) => finishDrag(e, false),
      onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => finishDrag(e, true),
    },
  };
}
