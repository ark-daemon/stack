import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import {animate, useMotionValue, useTransform, type AnimationPlaybackControls} from 'motion/react';
import {
  clamp,
  clearSheetDepth,
  FLUID_SPRINGS,
  MOTION_EASINGS,
  prefersReducedMotion,
  project,
  rubberband,
  setSheetDepth,
  shouldAcceptDragPointerDown,
  VelocityTracker,
} from './fluidPhysics';
import {triggerHaptic} from './haptics';
import {
  computeTriggerOriginGeometry,
  type RectSnapshot,
  type TriggerOriginGeometry,
} from './triggerGeometry';

export {computeTriggerOriginGeometry, type RectSnapshot, type TriggerOriginGeometry};

interface CapturedTrigger {
  rect: RectSnapshot;
  element: Element | null;
  timestamp: number;
}

const INTERACTIVE_SELECTOR =
  'button, a, input, [role="button"], [role="combobox"], [role="option"], [role="switch"], [role="menuitem"], [role="tab"], [data-trigger], summary';

let lastTrigger: CapturedTrigger | null = null;
let listenersInstalled = false;

function snapshotRect(rect: DOMRect): RectSnapshot {
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    cx: rect.left + rect.width / 2,
    cy: rect.top + rect.height / 2,
  };
}

function isVisibleRect(rect: DOMRect): boolean {
  return rect.width > 0 && rect.height > 0;
}

function captureElement(el: Element | null) {
  if (!el || !(el instanceof Element)) return;
  const trigger = el.closest(INTERACTIVE_SELECTOR);
  if (!trigger) return;
  const rect = trigger.getBoundingClientRect();
  if (!isVisibleRect(rect)) return;
  lastTrigger = {
    rect: snapshotRect(rect),
    element: trigger,
    timestamp: performance.now(),
  };
}

export function ensureTriggerOriginTracking() {
  if (listenersInstalled || typeof window === 'undefined') return;
  listenersInstalled = true;

  const onPointerDown = (e: PointerEvent) => {
    if (e.target instanceof Element) {
      captureElement(e.target);
    }
  };

  const onTouchStart = (e: TouchEvent) => {
    if (e.target instanceof Element) {
      captureElement(e.target);
    }
  };

  const onClick = (e: MouseEvent) => {
    if (e.target instanceof Element) {
      captureElement(e.target);
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      captureElement(document.activeElement);
    }
  };

  window.addEventListener('pointerdown', onPointerDown, {capture: true, passive: true});
  window.addEventListener('touchstart', onTouchStart, {capture: true, passive: true});
  window.addEventListener('click', onClick, {capture: true, passive: true});
  window.addEventListener('keydown', onKeyDown, {capture: true, passive: true});
}

// Install immediately when imported in a browser runtime
ensureTriggerOriginTracking();

function findVisibleSelectorRect(selector?: string): RectSnapshot | null {
  if (!selector || typeof document === 'undefined') return null;
  const matches = document.querySelectorAll(selector);
  for (const el of matches) {
    const rect = el.getBoundingClientRect();
    if (isVisibleRect(rect)) {
      return snapshotRect(rect);
    }
  }
  return null;
}

export function resolveTriggerRect(options?: {
  triggerRef?: RefObject<HTMLElement | null>;
  fallbackSelector?: string;
  maxAgeMs?: number;
}): RectSnapshot | null {
  const triggerEl = options?.triggerRef?.current;
  if (triggerEl) {
    const rect = triggerEl.getBoundingClientRect();
    if (isVisibleRect(rect)) {
      return snapshotRect(rect);
    }
  }

  const maxAgeMs = options?.maxAgeMs ?? 1500;
  if (lastTrigger && performance.now() - lastTrigger.timestamp <= maxAgeMs) {
    if (lastTrigger.element && lastTrigger.element.isConnected) {
      const liveRect = lastTrigger.element.getBoundingClientRect();
      if (isVisibleRect(liveRect)) {
        return snapshotRect(liveRect);
      }
    }
    return lastTrigger.rect;
  }

  return findVisibleSelectorRect(options?.fallbackSelector);
}

export interface TriggerAnimationOptions {
  /** 'dialog' for modals/sheets/palettes; 'disclosure' for inline trays/drawers/accordions */
  mode?: 'dialog' | 'disclosure';
  /** Explicit ref to the trigger element (ideal for local inline disclosures) */
  triggerRef?: RefObject<HTMLElement | null>;
  /** CSS selector fallback when opened via keyboard shortcut (e.g. '[data-trigger="quick-entry"]') */
  fallbackSelector?: string;
  /** Duration hint in milliseconds */
  durationMs?: number;
}

/**
 * Spring-driven trigger-origin entrance animation for inline disclosures (trays, calendars, panels).
 * Uses critically damped physics (no distraction overshoot) and cross-fades under reduced motion.
 */
export function useTriggerOriginAnimation(
  panelRef: RefObject<HTMLElement | null>,
  open: boolean,
  options?: TriggerAnimationOptions
) {
  const animControlsRef = useRef<AnimationPlaybackControls | null>(null);
  const mode = options?.mode ?? 'disclosure';
  const fallbackSelector = options?.fallbackSelector;
  const triggerRef = options?.triggerRef;

  const cancelAnimation = useCallback(() => {
    if (animControlsRef.current) {
      animControlsRef.current.stop();
      animControlsRef.current = null;
    }
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      cancelAnimation();
      return;
    }

    const panelEl = panelRef.current;
    if (!panelEl) return;

    if (prefersReducedMotion()) {
      const ctrl = animate(panelEl, {opacity: [0, 1]}, {duration: 0.18, ease: MOTION_EASINGS.easeOut});
      animControlsRef.current = ctrl;
      return () => ctrl.stop();
    }

    const panelRect = panelEl.getBoundingClientRect();
    if (!isVisibleRect(panelRect)) return;

    const triggerRect = resolveTriggerRect({triggerRef, fallbackSelector});
    const geom = computeTriggerOriginGeometry(panelRect, triggerRect, mode);

    panelEl.dataset.originSource = geom.source;
    panelEl.style.transformOrigin = `${geom.originX.toFixed(1)}px ${geom.originY.toFixed(1)}px`;

    const ctrl = animate(
      panelEl,
      {
        opacity: [0, 1],
        x: [geom.fromX, 0],
        y: [geom.fromY, 0],
        scale: [geom.fromScale, 1],
      },
      mode === 'disclosure' ? FLUID_SPRINGS.disclosure : FLUID_SPRINGS.sheetEnter
    );

    animControlsRef.current = ctrl;
    void ctrl.finished.then(() => {
      if (animControlsRef.current === ctrl && panelEl.isConnected) {
        panelEl.style.transform = 'none';
      }
    });
    return () => {
      ctrl.stop();
      if (animControlsRef.current === ctrl) {
        animControlsRef.current = null;
      }
    };
  }, [open, panelRef, mode, triggerRef, fallbackSelector, cancelAnimation]);

  return {cancelAnimation};
}

export interface UseFluidSheetOptions {
  open: boolean;
  onClose: () => void;
  triggerRef?: RefObject<HTMLElement | null>;
  fallbackSelector?: string;
  /** Enables 1:1 Pointer-Event drag-to-dismiss with rubber-banding & momentum projection */
  enableDrag?: boolean;
  /** Coordinates iOS-style background canvas push-back while open */
  pushBackCanvas?: boolean;
  /** On desktop (>= 640px), slide cleanly in from the right edge as a side drawer instead of trigger-origin zoom */
  desktopSlideFromRight?: boolean;
  /** Skip enter/exit springs for high-frequency keyboard shortcuts (0ms open/close) */
  instant?: boolean;
}

/**
 * Full Apple WWDC Fluid Interfaces sheet/modal controller:
 * - Independent X/Y critically damped trigger-origin springs
 * - Symmetric trigger-origin exit (or velocity-handed-off downward flick exit)
 * - 100% interruptible mid-open, mid-exit, or mid-snapback from live presentation values
 * - 1:1 Pointer Events + setPointerCapture drag with 8px hysteresis & grab-offset fidelity
 * - Apple `rubberband` upward soft boundary + Apple `project` momentum dismissal
 * - Continuous backdrop opacity/blur + background canvas depth + causal haptic threshold tick
 */
export function useFluidSheet({
  open,
  onClose,
  triggerRef,
  fallbackSelector,
  enableDrag = true,
  pushBackCanvas = true,
  desktopSlideFromRight = false,
  instant = false,
}: UseFluidSheetOptions) {
  const [rendered, setRendered] = useState(open);

  const panelRef = useRef<HTMLDivElement>(null);
  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const depthTokenRef = useRef<symbol>(Symbol('fluid-sheet'));
  const controlsRef = useRef<AnimationPlaybackControls[]>([]);
  const exitTimerRef = useRef<number | null>(null);
  const isExitingRef = useRef(false);
  const dismissedByDragRef = useRef(false);
  const lastLaunchVectorRef = useRef<{fromX: number; fromY: number}>({fromX: 0, fromY: 24});
  const closeCallbackRef = useRef(onClose);
  closeCallbackRef.current = onClose;

  const setDraggingAttr = useCallback((active: boolean) => {
    const el = panelRef.current;
    if (!el) return;
    if (active) el.dataset.dragging = 'true';
    else delete el.dataset.dragging;
  }, []);

  // Pointer drag state (kept in refs for 0-re-render 1:1 tracking)
  const dragStateRef = useRef<{
    pointerId: number | null;
    startClientY: number;
    startPanelY: number;
    panelHeight: number;
    committed: boolean;
    crossedDismiss: boolean;
    tracker: VelocityTracker;
  }>({
    pointerId: null,
    startClientY: 0,
    startPanelY: 0,
    panelHeight: 420,
    committed: false,
    crossedDismiss: false,
    tracker: new VelocityTracker(),
  });

  // Independent MotionValues for decomposed 2D motion + materialization
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scale = useMotionValue(1);
  const opacity = useMotionValue(0);
  const backdropProgress = useMotionValue(0);

  // Materialize backdrop: opacity + subtle blur scale together
  const backdropOpacity = useTransform(backdropProgress, [0, 1], [0, 1]);

  const stopAnimations = useCallback(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    for (const ctrl of controlsRef.current) {
      ctrl.stop();
    }
    controlsRef.current = [];
  }, []);

  // Sync live backdropProgress (0..1) into direct `.app-canvas` transform
  useEffect(() => {
    const token = depthTokenRef.current;
    if (!pushBackCanvas || instant) {
      clearSheetDepth(token);
      return;
    }
    const unsub = backdropProgress.on('change', (val) => {
      if (prefersReducedMotion()) {
        clearSheetDepth(token);
        return;
      }
      setSheetDepth(token, val);
    });
    return () => {
      unsub();
      clearSheetDepth(token);
    };
  }, [backdropProgress, pushBackCanvas, instant]);

  // Mount immediately when opening
  useEffect(() => {
    if (open) {
      setRendered(true);
    }
  }, [open]);

  // Run enter or symmetric exit spring whenever `open` or `rendered` changes
  useLayoutEffect(() => {
    if (!rendered) return;
    const panelEl = panelRef.current;
    if (!panelEl) return;

    const reduced = prefersReducedMotion();

    if (open) {
      const wasInterruptingExit = isExitingRef.current;
      isExitingRef.current = false;
      dismissedByDragRef.current = false;
      stopAnimations();

      if (instant) {
        clearSheetDepth(depthTokenRef.current);
        panelEl.style.transformOrigin = '50% 50%';
        x.set(0);
        y.set(0);
        scale.set(1);
        opacity.set(1);
        backdropProgress.set(1);
        panelEl.style.transform = 'none';
        return;
      }

      if (reduced) {
        x.set(0);
        y.set(0);
        scale.set(1);
        panelEl.style.transform = 'none';
        controlsRef.current = [
          animate(opacity, 1, {duration: 0.18, ease: MOTION_EASINGS.easeOut}),
          animate(backdropProgress, 1, {duration: 0.18, ease: MOTION_EASINGS.easeOut}),
        ];
        return;
      }

      const useRightDrawer =
        desktopSlideFromRight && typeof window !== 'undefined' && window.innerWidth >= 640;

      if (!wasInterruptingExit) {
        // Measure panel at resting transform (0,0,1) before first paint
        x.set(0);
        y.set(0);
        scale.set(1);
        const panelRect = panelEl.getBoundingClientRect();

        if (useRightDrawer) {
          const slideDist = Math.min(480, Math.max(320, panelRect.width || 440));
          lastLaunchVectorRef.current = {fromX: slideDist, fromY: 0};
          panelEl.dataset.originSource = 'drawer-right';
          panelEl.style.transformOrigin = 'right center';

          x.set(slideDist);
          y.set(0);
          scale.set(1);
          opacity.set(1);
          backdropProgress.set(0);
        } else {
          const triggerRect = resolveTriggerRect({triggerRef, fallbackSelector});
          const geom = computeTriggerOriginGeometry(panelRect, triggerRect, 'dialog');

          lastLaunchVectorRef.current = {fromX: geom.fromX, fromY: geom.fromY};
          panelEl.dataset.originSource = geom.source;
          panelEl.style.transformOrigin = `${geom.originX.toFixed(1)}px ${geom.originY.toFixed(1)}px`;

          x.set(geom.fromX);
          y.set(geom.fromY);
          scale.set(geom.fromScale);
          opacity.set(0);
          backdropProgress.set(0);
        }
      }

      // Independent X & Y critically damped springs (zero overshoot on open); crisp 200ms ease-out for desktop side drawers
      const enterX = useRightDrawer
        ? animate(x, 0, {duration: 0.2, ease: MOTION_EASINGS.easeOut})
        : animate(x, 0, FLUID_SPRINGS.sheetEnter);
      const enterY = animate(y, 0, FLUID_SPRINGS.sheetEnter);
      const enterScale = animate(scale, 1, FLUID_SPRINGS.sheetEnter);
      const enterOpacity = animate(opacity, 1, {
        duration: useRightDrawer ? 0.1 : 0.18,
        ease: MOTION_EASINGS.easeOut,
      });
      const enterBackdrop = useRightDrawer
        ? animate(backdropProgress, 1, {duration: 0.18, ease: MOTION_EASINGS.easeOut})
        : animate(backdropProgress, 1, FLUID_SPRINGS.sheetEnter);
      controlsRef.current = [enterX, enterY, enterScale, enterOpacity, enterBackdrop];
      void Promise.all([enterX.finished, enterY.finished, enterScale.finished]).then(() => {
        if (!isExitingRef.current && panelEl.isConnected && !panelEl.dataset.dragging) {
          panelEl.style.transform = 'none';
        }
      });
      return;
    }

    // Closing (`open === false` while still rendered)
    if (dismissedByDragRef.current) {
      // Drag-release already launched the velocity-handed-off exit animation
      return;
    }

    stopAnimations();

    if (instant) {
      clearSheetDepth(depthTokenRef.current);
      isExitingRef.current = false;
      opacity.set(0);
      backdropProgress.set(0);
      setRendered(false);
      return;
    }

    isExitingRef.current = true;

    const finalizeExit = () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      if (isExitingRef.current) {
        isExitingRef.current = false;
        setRendered(false);
      }
    };

    if (reduced) {
      const fadeOut = animate(opacity, 0, {duration: 0.16, ease: MOTION_EASINGS.easeOut});
      const scrimOut = animate(backdropProgress, 0, {duration: 0.16, ease: MOTION_EASINGS.easeOut});
      controlsRef.current = [fadeOut, scrimOut];
      exitTimerRef.current = window.setTimeout(finalizeExit, 200);
      void Promise.all([fadeOut.finished, scrimOut.finished]).then(finalizeExit);
      return;
    }

    // Symmetric exit back toward the trigger origin (or right edge for desktop drawers)
    const useRightDrawerExit =
      desktopSlideFromRight && typeof window !== 'undefined' && window.innerWidth >= 640;
    const {fromX, fromY} = lastLaunchVectorRef.current;
    const exitX = animate(x, useRightDrawerExit ? fromX : fromX * 0.68, FLUID_SPRINGS.sheetExit);
    const exitY = animate(y, useRightDrawerExit ? 0 : fromY * 0.68, FLUID_SPRINGS.sheetExit);
    const exitScale = animate(scale, useRightDrawerExit ? 1 : 0.9, FLUID_SPRINGS.sheetExit);
    const exitOpacity = animate(opacity, useRightDrawerExit ? 0.9 : 0, {
      duration: 0.17,
      ease: MOTION_EASINGS.easeOut,
    });
    const exitBackdrop = animate(backdropProgress, 0, {duration: 0.19, ease: MOTION_EASINGS.easeOut});

    controlsRef.current = [exitX, exitY, exitScale, exitOpacity, exitBackdrop];
    exitTimerRef.current = window.setTimeout(finalizeExit, 230);
    void Promise.all([exitOpacity.finished, exitBackdrop.finished]).then(finalizeExit);
  }, [open, rendered, instant, desktopSlideFromRight, triggerRef, fallbackSelector, stopAnimations, x, y, scale, opacity, backdropProgress]);

  // Clean up on unmount
  useEffect(() => {
    const token = depthTokenRef.current;
    return () => {
      stopAnimations();
      clearSheetDepth(token);
    };
  }, [stopAnimations]);

  // Direct-manipulation Pointer Events drag handlers (1:1 tracking, rubber-band, momentum projection)
  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (!shouldAcceptDragPointerDown(dragStateRef.current.pointerId, enableDrag, prefersReducedMotion())) {
        return;
      }
      // Ignore secondary mouse buttons
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      // Never swallow taps on header buttons/inputs
      if (e.target instanceof Element && e.target.closest('button, a, input, select, textarea')) {
        return;
      }

      // Interrupt any running spring immediately from the live presentation value!
      stopAnimations();
      isExitingRef.current = false;
      dismissedByDragRef.current = false;

      const panelHeight = panelRef.current?.getBoundingClientRect().height || 420;
      const currentY = y.get();

      dragStateRef.current = {
        pointerId: e.pointerId,
        startClientY: e.clientY,
        startPanelY: currentY,
        panelHeight,
        committed: false,
        crossedDismiss: false,
        tracker: new VelocityTracker(),
      };
      dragStateRef.current.tracker.reset(e.clientX, e.clientY, e.timeStamp || performance.now());
    },
    [enableDrag, stopAnimations, y]
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      const ds = dragStateRef.current;
      if (ds.pointerId !== e.pointerId) return;

      const deltaY = e.clientY - ds.startClientY;

      // 8px movement hysteresis before committing to vertical drag
      if (!ds.committed) {
        if (Math.abs(deltaY) < 8) return;
        ds.committed = true;
        setDraggingAttr(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if element cannot capture
        }
      }

      ds.tracker.add(e.clientX, e.clientY, e.timeStamp || performance.now());

      const rawY = ds.startPanelY + deltaY;
      if (rawY < 0) {
        // Apple soft-boundary rubber-banding when pulling past top
        const resistedY = rubberband(rawY, ds.panelHeight, 0.45);
        y.set(resistedY);
        scale.set(1 + Math.min(0.012, Math.abs(resistedY) / 2400));
        backdropProgress.set(1);
      } else {
        // 1:1 direct tracking with finger
        y.set(rawY);
        scale.set(1 - Math.min(0.035, rawY / 3200));
        const progress = clamp(1 - rawY / Math.max(260, ds.panelHeight * 0.85), 0, 1);
        backdropProgress.set(progress);

        // Causal haptic tick at dismiss threshold crossing
        const threshold = Math.min(90, ds.panelHeight * 0.22);
        const nowCrossed = rawY >= threshold;
        if (nowCrossed !== ds.crossedDismiss) {
          ds.crossedDismiss = nowCrossed;
          triggerHaptic('selection');
        }
      }
    },
    [y, scale, backdropProgress, setDraggingAttr]
  );

  const finishDrag = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      const ds = dragStateRef.current;
      if (ds.pointerId !== e.pointerId) return;

      const wasCommitted = ds.committed;
      ds.pointerId = null;
      ds.committed = false;

      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
      }

      setDraggingAttr(false);
      if (!wasCommitted) return;

      const {vy} = ds.tracker.getVelocity(e.timeStamp || performance.now());
      const currentY = y.get();

      // Apple's momentum projection: decide target from where the flick is GOING
      const projectedY = currentY + project(vy, 0.995);
      const dismissDistance = Math.min(90, ds.panelHeight * 0.22);
      const dismissProjected = Math.min(125, ds.panelHeight * 0.28);
      const shouldDismiss =
        currentY > 12 &&
        vy > -220 &&
        (currentY >= dismissDistance || projectedY > dismissProjected || vy > 380);

      if (shouldDismiss) {
        dismissedByDragRef.current = true;
        isExitingRef.current = true;
        const exitTarget = Math.max(ds.panelHeight + 48, 360);

        const yAnim = animate(y, exitTarget, {
          ...FLUID_SPRINGS.sheetExit,
          velocity: vy, // Exact velocity handoff, zero seam!
        });
        const opacityAnim = animate(opacity, 0, {duration: 0.2, ease: MOTION_EASINGS.easeOut});
        const backdropAnim = animate(backdropProgress, 0, {duration: 0.2, ease: MOTION_EASINGS.easeOut});
        controlsRef.current = [yAnim, opacityAnim, backdropAnim];

        // Notify parent immediately so state stays responsive & never blocks re-opening
        closeCallbackRef.current();

        void Promise.all([opacityAnim.finished, backdropAnim.finished]).then(() => {
          if (isExitingRef.current) {
            isExitingRef.current = false;
            dismissedByDragRef.current = false;
            setRendered(false);
          }
        });
      } else {
        // Snap back to resting state with exact velocity handoff!
        // Add subtle bounce ONLY when gesture carried meaningful momentum or rubber-band rebound
        const hasMomentum = Math.abs(vy) > 180 || currentY < -8;
        const springConfig = hasMomentum
          ? FLUID_SPRINGS.momentumBounce
          : FLUID_SPRINGS.gentleSettle;

        controlsRef.current = [
          animate(x, 0, FLUID_SPRINGS.gentleSettle),
          animate(y, 0, {...springConfig, velocity: vy}),
          animate(scale, 1, FLUID_SPRINGS.gentleSettle),
          animate(opacity, 1, {duration: 0.16}),
          animate(backdropProgress, 1, FLUID_SPRINGS.gentleSettle),
        ];
      }
    },
    [x, y, scale, opacity, backdropProgress, setDraggingAttr]
  );

  // Native iOS pull-down-to-dismiss directly from scrollBodyRef when scrollTop <= 0.
  // Allows normal vertical scrolling when scrolled down, and hands off 1:1 to sheet drag
  // when pulling downward from the top of the sheet body.
  useEffect(() => {
    const el = scrollBodyRef.current;
    if (!rendered || !open || !enableDrag || !el) return;

    let activeTouchId: number | null = null;
    let startX = 0;
    let startY = 0;
    let startPanelY = 0;
    let panelHeight = 420;
    let committed = false;
    let cancelled = false;
    let crossedDismiss = false;
    const tracker = new VelocityTracker();

    const findTouch = (list: TouchList, id: number): Touch | null => {
      for (let i = 0; i < list.length; i += 1) {
        if (list[i].identifier === id) return list[i];
      }
      return null;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (prefersReducedMotion() || e.touches.length !== 1) return;
      if (el.scrollTop > 1) return;
      const target = e.target;
      if (
        target instanceof Element &&
        target.closest('input, textarea, select, [data-no-sheet-drag]')
      ) {
        return;
      }
      const t = e.touches[0];
      activeTouchId = t.identifier;
      startX = t.clientX;
      startY = t.clientY;
      startPanelY = y.get();
      panelHeight = panelRef.current?.getBoundingClientRect().height || 420;
      committed = false;
      cancelled = false;
      crossedDismiss = false;
      tracker.reset(t.clientX, t.clientY, performance.now());
    };

    const onTouchMove = (e: TouchEvent) => {
      if (activeTouchId === null || cancelled) return;
      const t = findTouch(e.touches, activeTouchId);
      if (!t) return;

      const dx = t.clientX - startX;
      const dy = t.clientY - startY;

      if (!committed) {
        if (Math.hypot(dx, dy) < 8) return;
        // Only hijack when pulling clearly downward while scrolled at top
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || el.scrollTop > 1) {
          cancelled = true;
          activeTouchId = null;
          return;
        }
        committed = true;
        stopAnimations();
        isExitingRef.current = false;
        dismissedByDragRef.current = false;
        setDraggingAttr(true);
      }

      if (e.cancelable) {
        e.preventDefault();
      }
      tracker.add(t.clientX, t.clientY, performance.now());
      const rawY = Math.max(0, startPanelY + dy);
      y.set(rawY);
      scale.set(1 - Math.min(0.035, rawY / 3200));
      backdropProgress.set(clamp(1 - rawY / Math.max(260, panelHeight * 0.85), 0, 1));

      const threshold = Math.min(90, panelHeight * 0.22);
      const nowCrossed = rawY >= threshold;
      if (nowCrossed !== crossedDismiss) {
        crossedDismiss = nowCrossed;
        triggerHaptic('selection');
      }
    };

    const onTouchEnd = () => {
      if (activeTouchId === null) return;
      const wasCommitted = committed;
      activeTouchId = null;
      committed = false;
      cancelled = false;
      setDraggingAttr(false);
      if (!wasCommitted) return;

      const {vy} = tracker.getVelocity(performance.now());
      const currentY = y.get();
      const projectedY = currentY + project(vy, 0.995);
      const dismissDistance = Math.min(90, panelHeight * 0.22);
      const dismissProjected = Math.min(125, panelHeight * 0.28);
      const shouldDismiss =
        currentY > 12 &&
        vy > -220 &&
        (currentY >= dismissDistance || projectedY > dismissProjected || vy > 380);

      if (shouldDismiss) {
        dismissedByDragRef.current = true;
        isExitingRef.current = true;
        const exitTarget = Math.max(panelHeight + 48, 360);
        const yAnim = animate(y, exitTarget, {
          ...FLUID_SPRINGS.sheetExit,
          velocity: vy,
        });
        const opacityAnim = animate(opacity, 0, {duration: 0.2, ease: MOTION_EASINGS.easeOut});
        const backdropAnim = animate(backdropProgress, 0, {duration: 0.2, ease: MOTION_EASINGS.easeOut});
        controlsRef.current = [yAnim, opacityAnim, backdropAnim];
        closeCallbackRef.current();
        void Promise.all([opacityAnim.finished, backdropAnim.finished]).then(() => {
          if (isExitingRef.current) {
            isExitingRef.current = false;
            dismissedByDragRef.current = false;
            setRendered(false);
          }
        });
      } else {
        const hasMomentum = Math.abs(vy) > 180;
        const springConfig = hasMomentum
          ? FLUID_SPRINGS.momentumBounce
          : FLUID_SPRINGS.gentleSettle;
        controlsRef.current = [
          animate(x, 0, FLUID_SPRINGS.gentleSettle),
          animate(y, 0, {...springConfig, velocity: vy}),
          animate(scale, 1, FLUID_SPRINGS.gentleSettle),
          animate(opacity, 1, {duration: 0.16}),
          animate(backdropProgress, 1, FLUID_SPRINGS.gentleSettle),
        ];
      }
    };

    el.addEventListener('touchstart', onTouchStart, {passive: true});
    el.addEventListener('touchmove', onTouchMove, {passive: false});
    el.addEventListener('touchend', onTouchEnd, {passive: true});
    el.addEventListener('touchcancel', onTouchEnd, {passive: true});
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [rendered, open, enableDrag, stopAnimations, x, y, scale, opacity, backdropProgress, setDraggingAttr]);

  return {
    rendered,
    isDragging: false,
    panelRef,
    scrollBodyRef,
    panelStyle: {x, y, scale, opacity},
    backdropStyle: {opacity: backdropOpacity},
    dragHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
    },
  };
}
