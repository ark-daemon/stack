import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { triggerHaptic } from '../lib/haptics';

interface UseSheetDragDismissOptions {
  isOpen: boolean;
  onClose: () => void;
}

const DECELERATION_RATE = 0.996;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Apple rubber-band damping for pulling upward past a sheet's resting edge.
 */
function rubberband(overshoot: number, dimension: number, constant = 0.25): number {
  const damped =
    (Math.abs(overshoot) * dimension * constant) /
    (dimension + constant * Math.abs(overshoot));
  return overshoot < 0 ? -damped : damped;
}

/**
 * Apple WWDC 2018 exponential momentum projection (px offset from current point).
 */
function project(initialVelocityPxPerSec: number, decelerationRate = DECELERATION_RATE): number {
  return ((initialVelocityPxPerSec / 1000) * decelerationRate) / (1 - decelerationRate);
}

/**
 * Adds Apple Fluid Interface physics to mobile bottom sheets (< 640px):
 * - Interruptible requestAnimationFrame harmonic springs (damping ratio + response)
 * - Live presentation-value capture so a sheet can be grabbed mid-open, mid-settle, or mid-close
 * - Velocity handoff into springs + exponential momentum projection on release
 * - 1:1 pointer tracking with upward rubber-banding & synchronized scrim dimming
 */
export function useSheetDragDismiss({
  isOpen,
  onClose,
}: UseSheetDragDismissOptions) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const pointerIdRef = useRef<number | null>(null);
  const pointerStartYRef = useRef(0);
  const dragOriginPosRef = useRef(0);

  // Live presentation state (continuous, never snapped on interrupt)
  const positionRef = useRef(0);
  const velocityRef = useRef(0); // px per second
  const isClosingRef = useRef(false);

  const samplesRef = useRef<Array<{ y: number; t: number }>>([]);
  const rafIdRef = useRef<number | null>(null);
  const reducedCloseTimerRef = useRef<number | null>(null);

  const stopSpring = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (reducedCloseTimerRef.current !== null) {
      window.clearTimeout(reducedCloseTimerRef.current);
      reducedCloseTimerRef.current = null;
    }
  }, []);

  const applyFrame = useCallback((pos: number) => {
    positionRef.current = pos;
    const sheet = sheetRef.current;
    if (!sheet) return;

    sheet.style.transform = `translateY(${pos}px)`;

    const backdrop = backdropRef.current;
    if (backdrop) {
      const sheetHeight = Math.max(sheet.offsetHeight || 360, 200);
      const progress = clamp(1 - pos / sheetHeight, 0, 1);
      backdrop.style.opacity = String(progress);
    }
  }, []);

  const animateSpring = useCallback(
    ({
      target,
      dampingRatio,
      response,
      initialVelocityPxPerSec = velocityRef.current,
      onComplete,
    }: {
      target: number;
      dampingRatio: number;
      response: number;
      initialVelocityPxPerSec?: number;
      onComplete?: () => void;
    }) => {
      stopSpring();

      const sheet = sheetRef.current;
      if (!sheet) {
        onComplete?.();
        return;
      }

      const omega = (2 * Math.PI) / Math.max(response, 0.08);
      let x = positionRef.current;
      let v = initialVelocityPxPerSec;
      let lastTime = performance.now();

      const step = (now: number) => {
        const dt = Math.min(0.032, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        // Symplectic Euler harmonic oscillator integration (2 substeps for stability)
        const subDt = dt * 0.5;
        for (let i = 0; i < 2; i++) {
          const displacement = x - target;
          const acceleration =
            -omega * omega * displacement - 2 * dampingRatio * omega * v;
          v += acceleration * subDt;
          x += v * subDt;
        }

        velocityRef.current = v;
        applyFrame(x);

        if (Math.abs(x - target) < 0.6 && Math.abs(v) < 8) {
          velocityRef.current = 0;
          applyFrame(target);
          rafIdRef.current = null;
          onComplete?.();
          return;
        }

        rafIdRef.current = window.requestAnimationFrame(step);
      };

      rafIdRef.current = window.requestAnimationFrame(step);
    },
    [applyFrame, stopSpring]
  );

  // Mobile sheet opening spring synchronized before paint
  useLayoutEffect(() => {
    if (!isOpen) return;

    stopSpring();
    isClosingRef.current = false;
    pointerIdRef.current = null;
    velocityRef.current = 0;

    const sheet = sheetRef.current;
    if (!sheet) return;

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
    if (!isMobile || prefersReducedMotion()) {
      sheet.style.transform = '';
      sheet.style.opacity = '';
      positionRef.current = 0;
      if (backdropRef.current) {
        backdropRef.current.style.opacity = '';
      }
      return;
    }

    const startOffset = Math.min(sheet.offsetHeight || window.innerHeight * 0.65, window.innerHeight);
    sheet.style.animation = 'none';
    sheet.style.transition = 'none';
    sheet.style.opacity = '1';
    applyFrame(startOffset);

    animateSpring({
      target: 0,
      dampingRatio: 1.0,
      response: 0.34,
      initialVelocityPxPerSec: 0,
    });
  }, [isOpen, applyFrame, animateSpring, stopSpring]);

  useEffect(() => {
    return () => {
      stopSpring();
    };
  }, [stopSpring]);

  /**
   * Interruptible dismiss helper (used by X button, dimmed scrim tap, or flick release).
   * If triggered while already mobile-springing, a quick downward grab can catch and reverse it.
   */
  const requestClose = useCallback(
    (releaseVelocityPxPerSec = 0) => {
      if (isClosingRef.current && rafIdRef.current !== null) return;

      const sheet = sheetRef.current;
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;

      if (!sheet || !isMobile) {
        onCloseRef.current();
        return;
      }

      isClosingRef.current = true;

      if (prefersReducedMotion()) {
        stopSpring();
        sheet.style.transition = 'opacity 140ms ease-out';
        sheet.style.opacity = '0';
        if (backdropRef.current) {
          backdropRef.current.style.transition = 'opacity 140ms ease-out';
          backdropRef.current.style.opacity = '0';
        }
        reducedCloseTimerRef.current = window.setTimeout(() => {
          onCloseRef.current();
        }, 145);
        return;
      }

      const dismissTarget = Math.max(sheet.offsetHeight || 420, 320);
      animateSpring({
        target: dismissTarget,
        dampingRatio: 1.0,
        response: 0.34,
        initialVelocityPxPerSec: Math.max(0, releaseVelocityPxPerSec),
        onComplete: () => {
          if (isClosingRef.current) {
            onCloseRef.current();
          }
        },
      });
    },
    [animateSpring, stopSpring]
  );

  const handlePointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (!isOpen || window.innerWidth >= 640) return;
    if (pointerIdRef.current !== null) return; // Multi-touch guard
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, [role="tab"]')) {
      return;
    }

    const sheet = sheetRef.current;
    if (!sheet) return;

    // §3 Interruptibility: halt closing/settling spring and capture current live presentation value
    stopSpring();
    isClosingRef.current = false;
    pointerIdRef.current = e.pointerId;
    pointerStartYRef.current = e.clientY;
    dragOriginPosRef.current = positionRef.current;
    velocityRef.current = 0;

    samplesRef.current = [{ y: e.clientY, t: performance.now() }];
    sheet.style.animation = 'none';
    sheet.style.transition = 'none';
    sheet.style.opacity = '1';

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

    const now = performance.now();
    const rawPos = dragOriginPosRef.current + (e.clientY - pointerStartYRef.current);
    const sheetHeight = sheet.offsetHeight || 320;
    const visualPos = rawPos < 0 ? rubberband(rawPos, sheetHeight, 0.25) : rawPos;

    applyFrame(visualPos);

    samplesRef.current.push({ y: e.clientY, t: now });
    // Keep only recent <= 90ms window (max 6 samples) for responsive release velocity
    while (
      samplesRef.current.length > 2 &&
      (samplesRef.current.length > 6 || now - samplesRef.current[0].t > 90)
    ) {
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
    let releaseVelocityPxPerSec = 0;
    if (samples.length >= 2) {
      const oldest = samples[0];
      const latest = samples[samples.length - 1];
      const dtSec = Math.max(0.008, (latest.t - oldest.t) / 1000);
      releaseVelocityPxPerSec = (latest.y - oldest.y) / dtSec;
    }

    const currentPos = positionRef.current;
    const sheetHeight = sheet.offsetHeight || 360;
    const projectedPos = currentPos + project(releaseVelocityPxPerSec, DECELERATION_RATE);
    const dismissMidline = Math.min(sheetHeight * 0.45, 160);

    // Apple WWDC §6: decide snap target from exponentially projected resting point
    const shouldDismiss =
      !cancelled &&
      currentPos > 0 &&
      projectedPos >= dismissMidline;

    if (shouldDismiss) {
      triggerHaptic('snap');
      requestClose(releaseVelocityPxPerSec);
      return;
    }

    // Momentum reversal snap-back: slight overshoot (~0.86) only when springing from a strong release
    if (prefersReducedMotion()) {
      applyFrame(0);
      return;
    }

    const hadMomentum = Math.abs(releaseVelocityPxPerSec) > 320;
    animateSpring({
      target: 0,
      dampingRatio: hadMomentum ? 0.86 : 1.0,
      response: 0.3,
      initialVelocityPxPerSec: currentPos < 0 ? 0 : releaseVelocityPxPerSec,
    });
  };

  return {
    sheetRef,
    backdropRef,
    requestClose,
    dragHandleProps: {
      style: { touchAction: 'none' as const },
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: (e: ReactPointerEvent<HTMLElement>) => finishDrag(e, false),
      onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => finishDrag(e, true),
    },
  };
}
