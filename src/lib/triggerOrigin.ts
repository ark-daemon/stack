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
export interface KeyboardViewportMetrics {
  keyboardOffset: number;
  isKeyboardOpen: boolean;
  maxHeightPx: number | null;
}

/**
 * Computes software-keyboard lift offset and safe sheet max-height from
 * `window.innerHeight` and `window.visualViewport` (handles both iOS Safari
 * where `vv.offsetTop` may be non-zero and Android Chrome).
 */
export function computeKeyboardViewportMetrics(params: {
  innerHeight: number;
  viewportHeight: number;
  viewportOffsetTop: number;
  thresholdPx?: number;
  minPanelHeightPx?: number;
  verticalPaddingPx?: number;
}): KeyboardViewportMetrics {
  const {
    innerHeight,
    viewportHeight,
    viewportOffsetTop,
    thresholdPx = 80,
    minPanelHeightPx = 240,
    verticalPaddingPx = 16,
  } = params;
  const keyboardOffset = Math.max(0, Math.round(innerHeight - viewportHeight - viewportOffsetTop));
  const isKeyboardOpen = keyboardOffset > thresholdPx;
  const maxHeightPx = isKeyboardOpen
    ? Math.max(minPanelHeightPx, Math.floor(viewportHeight - verticalPaddingPx))
    : null;
  return {keyboardOffset, isKeyboardOpen, maxHeightPx};
}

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

  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const depthTokenRef = useRef<symbol>(Symbol('fluid-sheet'));
  const controlsRef = useRef<AnimationPlaybackControls[]>([]);
  const exitTimerRef = useRef<number | null>(null);
  const isExitingRef = useRef(false);
  const dismissedByDragRef = useRef(false);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const prevOpenRef = useRef(false);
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
    startClientX: number;
    startClientY: number;
    startPanelY: number;
    panelHeight: number;
    committed: boolean;
    crossedDismiss: boolean;
    tracker: VelocityTracker;
  }>({
    pointerId: null,
    startClientX: 0,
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

  // Mount immediately when opening & manage trigger focus capture/restoration on Escape/close
  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = open;

    if (open) {
      if (!wasOpen && typeof document !== 'undefined') {
        const active = document.activeElement;
        if (
          active instanceof HTMLElement &&
          active !== document.body &&
          active !== document.documentElement &&
          !panelRef.current?.contains(active)
        ) {
          previouslyFocusedRef.current = active;
        } else if (triggerRef?.current) {
          previouslyFocusedRef.current = triggerRef.current;
        } else if (lastTrigger?.element instanceof HTMLElement && lastTrigger.element.isConnected) {
          previouslyFocusedRef.current = lastTrigger.element;
        }
      }
      setRendered(true);
    } else if (wasOpen && typeof document !== 'undefined') {
      const returnTarget = previouslyFocusedRef.current;
      previouslyFocusedRef.current = null;
      const active = document.activeElement;
      const focusWasInsideOrLost =
        !active ||
        active === document.body ||
        active === document.documentElement ||
        Boolean(panelRef.current?.contains(active));
      if (focusWasInsideOrLost && returnTarget && returnTarget.isConnected) {
        returnTarget.focus({preventScroll: true});
      }
    }
  }, [open, triggerRef]);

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

        const isMobileSheet = typeof window !== 'undefined' && window.innerWidth < 640;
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
        } else if (isMobileSheet) {
          // Flush bottom-sheet rise on mobile: strictly vertical, full-width, 100% opaque (zero horizontal drift)
          lastLaunchVectorRef.current = {fromX: 0, fromY: 28};
          panelEl.dataset.originSource = 'mobile-sheet';
          panelEl.style.transformOrigin = '50% 100%';

          x.set(0);
          y.set(28);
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
          opacity.set(1);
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
    const exitScale = animate(scale, useRightDrawerExit ? 1 : 0.92, FLUID_SPRINGS.sheetExit);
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

  // Direct-manipulation Pointer Events drag handlers for mouse/pen (touch is handled natively
  // on panelRef with `{ passive: false }` so iOS WebKit never hijacks vertical drags).
  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch') return;
      if (!shouldAcceptDragPointerDown(dragStateRef.current.pointerId, enableDrag, false)) {
        return;
      }
      // Ignore secondary mouse buttons
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      // Never swallow taps on header buttons/inputs
      if (e.target instanceof Element && e.target.closest('button, a, input, select, textarea')) {
        return;
      }

      const panelHeight = panelRef.current?.getBoundingClientRect().height || 420;

      dragStateRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanelY: y.get(),
        panelHeight,
        committed: false,
        crossedDismiss: false,
        tracker: new VelocityTracker(),
      };
      dragStateRef.current.tracker.reset(e.clientX, e.clientY, e.timeStamp || performance.now());
    },
    [enableDrag, y]
  );

  const processPointerMove = useCallback(
    (clientX: number, clientY: number, timeStamp: number, pointerId: number, captureTarget?: HTMLElement | null) => {
      const ds = dragStateRef.current;
      if (ds.pointerId !== pointerId) return;

      const rawDeltaX = clientX - ds.startClientX;
      const rawDeltaY = clientY - ds.startClientY;

      // 8px movement hysteresis + directional locking before committing vertical drag
      if (!ds.committed) {
        if (Math.hypot(rawDeltaX, rawDeltaY) < 8) return;
        if (Math.abs(rawDeltaX) > Math.abs(rawDeltaY)) {
          ds.pointerId = null;
          return;
        }
        ds.committed = true;
        // Interrupt running spring at commit time and anchor to live y so there is zero jump
        stopAnimations();
        if (panelRef.current && panelRef.current.style.transform === 'none') {
          panelRef.current.style.transform = '';
        }
        isExitingRef.current = false;
        dismissedByDragRef.current = false;
        ds.startPanelY = y.get();
        ds.startClientX = clientX;
        ds.startClientY = clientY;
        ds.tracker.reset(clientX, clientY, timeStamp || performance.now());
        setDraggingAttr(true);
        if (captureTarget) {
          try {
            captureTarget.setPointerCapture(pointerId);
          } catch {
            // Ignore if element cannot capture
          }
        }
        // Apply immediate delta if the pointer already jumped significantly in a single step
        if (Math.abs(rawDeltaY) > 24) {
          ds.startClientY = clientY - rawDeltaY;
        }
      }

      const deltaY = clientY - ds.startClientY;
      ds.tracker.add(clientX, clientY, timeStamp || performance.now());

      const rawY = ds.startPanelY + deltaY;
      if (rawY < 0) {
        // Asymptotic rubber-band damping when pulling upward past rest
        const resistedY = rubberband(rawY, ds.panelHeight, 0.35);
        y.set(resistedY);
        scale.set(1 + Math.min(0.01, Math.abs(resistedY) / 2600));
        backdropProgress.set(1);
      } else {
        // 1:1 direct tracking with pointer
        y.set(rawY);
        scale.set(1 - Math.min(0.032, rawY / 3200));
        const progress = clamp(1 - rawY / Math.max(260, ds.panelHeight * 0.85), 0, 1);
        backdropProgress.set(progress);

        // Causal haptic tick at 35% height dismiss threshold crossing
        const threshold = ds.panelHeight * 0.35;
        const nowCrossed = rawY >= threshold;
        if (nowCrossed !== ds.crossedDismiss) {
          ds.crossedDismiss = nowCrossed;
          triggerHaptic('selection');
        }
      }
    },
    [y, scale, backdropProgress, setDraggingAttr, stopAnimations]
  );

  const finalizePointerDrag = useCallback(
    (timeStamp: number, pointerId: number, releaseTarget?: HTMLElement | null) => {
      const ds = dragStateRef.current;
      if (ds.pointerId !== pointerId) return;

      const wasCommitted = ds.committed;
      ds.pointerId = null;
      ds.committed = false;

      if (releaseTarget?.hasPointerCapture?.(pointerId)) {
        try {
          releaseTarget.releasePointerCapture(pointerId);
        } catch {
          // Ignore
        }
      }

      setDraggingAttr(false);
      if (!wasCommitted) return;

      const {vy} = ds.tracker.getVelocity(timeStamp || performance.now());
      const currentY = y.get();

      // Deterministic momentum projection: dismiss on fast flick OR >35% height displacement
      const projectedY = currentY + project(vy, 0.995);
      const dismissDistance = ds.panelHeight * 0.35;
      const dismissProjected = ds.panelHeight * 0.38;
      const shouldDismiss =
        currentY > 12 &&
        vy > -220 &&
        (currentY >= dismissDistance || projectedY > dismissProjected || vy >= 520);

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

        const finalizeDragExit = () => {
          if (exitTimerRef.current !== null) {
            window.clearTimeout(exitTimerRef.current);
            exitTimerRef.current = null;
          }
          if (isExitingRef.current) {
            isExitingRef.current = false;
            dismissedByDragRef.current = false;
            setRendered(false);
          }
        };

        // Notify parent immediately so state stays responsive & never blocks re-opening
        closeCallbackRef.current();
        exitTimerRef.current = window.setTimeout(finalizeDragExit, 260);
        void Promise.all([opacityAnim.finished, backdropAnim.finished]).then(finalizeDragExit);
      } else {
        // Critically damped spring snap-back (zero awkward overshoot)
        const ySnap = animate(y, 0, {...FLUID_SPRINGS.gentleSettle, velocity: vy});
        const xSnap = animate(x, 0, FLUID_SPRINGS.gentleSettle);
        const scaleSnap = animate(scale, 1, FLUID_SPRINGS.gentleSettle);
        controlsRef.current = [
          xSnap,
          ySnap,
          scaleSnap,
          animate(opacity, 1, {duration: 0.16, ease: MOTION_EASINGS.easeOut}),
          animate(backdropProgress, 1, FLUID_SPRINGS.gentleSettle),
        ];
        void Promise.all([xSnap.finished, ySnap.finished, scaleSnap.finished]).then(() => {
          const panelEl = panelRef.current;
          if (panelEl && panelEl.isConnected && !isExitingRef.current && !panelEl.dataset.dragging) {
            panelEl.style.transform = 'none';
          }
        });
      }
    },
    [x, y, scale, opacity, backdropProgress, setDraggingAttr]
  );

  // Track active mouse/pen drag across window so fast drags past the handle box never drop
  useEffect(() => {
    if (!rendered || !enableDrag) return;
    const onWinPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (dragStateRef.current.pointerId !== e.pointerId) return;
      processPointerMove(e.clientX, e.clientY, e.timeStamp || performance.now(), e.pointerId);
    };
    const onWinPointerEnd = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (dragStateRef.current.pointerId !== e.pointerId) return;
      finalizePointerDrag(e.timeStamp || performance.now(), e.pointerId);
    };
    window.addEventListener('pointermove', onWinPointerMove);
    window.addEventListener('pointerup', onWinPointerEnd);
    window.addEventListener('pointercancel', onWinPointerEnd);
    return () => {
      window.removeEventListener('pointermove', onWinPointerMove);
      window.removeEventListener('pointerup', onWinPointerEnd);
      window.removeEventListener('pointercancel', onWinPointerEnd);
    };
  }, [rendered, enableDrag, processPointerMove, finalizePointerDrag]);

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      processPointerMove(
        e.clientX,
        e.clientY,
        e.timeStamp || performance.now(),
        e.pointerId,
        e.currentTarget
      );
    },
    [processPointerMove]
  );

  const finishDrag = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      finalizePointerDrag(e.timeStamp || performance.now(), e.pointerId, e.currentTarget);
    },
    [finalizePointerDrag]
  );

  // Native iOS/Android touch swipe-to-dismiss strictly bound to `[data-sheet-handle]`:
  // - Prevents false signifier and scroll hijacking inside `[data-sheet-body]`.
  // - Uses `{ passive: false }` only on committed handle drags so native inertial scrolling
  //   inside form bodies and nested dropdowns remains 100% untouched.
  useEffect(() => {
    const panelEl = panelRef.current;
    if (!rendered || !open || !enableDrag || !panelEl) return;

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
      if (e.touches.length !== 1) {
        if (activeTouchId !== null && e.touches.length > 1) {
          cancelled = true;
        }
        return;
      }
      const target = e.target;
      const inHandle =
        target instanceof Element && Boolean(target.closest('[data-sheet-handle]'));

      // Strictly lock drag-to-dismiss to the top grab handle & sheet header
      if (!inHandle) return;
      // Never swallow taps on header close button or interactive controls
      if (target instanceof Element && target.closest('button, a, input, select, textarea')) {
        return;
      }

      const t = e.touches[0];
      activeTouchId = t.identifier;
      startX = t.clientX;
      startY = t.clientY;
      startPanelY = y.get();
      panelHeight = panelEl.getBoundingClientRect().height || 420;
      committed = false;
      cancelled = false;
      crossedDismiss = false;
      tracker.reset(t.clientX, t.clientY, e.timeStamp || performance.now());
    };

    const onTouchMove = (e: TouchEvent) => {
      if (activeTouchId === null || cancelled) return;
      if (e.touches.length > 1) {
        cancelled = true;
        return;
      }
      const t = findTouch(e.touches, activeTouchId);
      if (!t) return;

      const dx = t.clientX - startX;
      const dy = t.clientY - startY;

      if (!committed) {
        if (Math.hypot(dx, dy) < 8) return;
        // Directional locking: vertical movement must dominate horizontal drift
        if (Math.abs(dx) > Math.abs(dy)) {
          cancelled = true;
          activeTouchId = null;
          return;
        }
        committed = true;
        stopAnimations();
        isExitingRef.current = false;
        dismissedByDragRef.current = false;
        // Re-anchor to live presentation y at commit time so mid-open grabs never jump
        startPanelY = y.get();
        startY = t.clientY;
        tracker.reset(t.clientX, t.clientY, e.timeStamp || performance.now());
        setDraggingAttr(true);
      }

      if (e.cancelable) {
        e.preventDefault();
      }
      tracker.add(t.clientX, t.clientY, e.timeStamp || performance.now());

      const rawY = startPanelY + (t.clientY - startY);
      if (rawY < 0) {
        // Asymptotic rubber-band damping when pulling upward past rest
        const resistedY = rubberband(rawY, panelHeight, 0.35);
        y.set(resistedY);
        scale.set(1 + Math.min(0.01, Math.abs(resistedY) / 2600));
        backdropProgress.set(1);
      } else {
        y.set(rawY);
        scale.set(1 - Math.min(0.032, rawY / 3200));
        backdropProgress.set(clamp(1 - rawY / Math.max(260, panelHeight * 0.85), 0, 1));

        const threshold = panelHeight * 0.35;
        const nowCrossed = rawY >= threshold;
        if (nowCrossed !== crossedDismiss) {
          crossedDismiss = nowCrossed;
          triggerHaptic('selection');
        }
      }
    };

    const snapBack = (vy: number) => {
      const xSnap = animate(x, 0, FLUID_SPRINGS.gentleSettle);
      const ySnap = animate(y, 0, {...FLUID_SPRINGS.gentleSettle, velocity: vy});
      const scaleSnap = animate(scale, 1, FLUID_SPRINGS.gentleSettle);
      controlsRef.current = [
        xSnap,
        ySnap,
        scaleSnap,
        animate(opacity, 1, {duration: 0.16, ease: MOTION_EASINGS.easeOut}),
        animate(backdropProgress, 1, FLUID_SPRINGS.gentleSettle),
      ];
      void Promise.all([xSnap.finished, ySnap.finished, scaleSnap.finished]).then(() => {
        if (panelEl.isConnected && !isExitingRef.current && !panelEl.dataset.dragging) {
          panelEl.style.transform = 'none';
        }
      });
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (activeTouchId === null) return;
      const wasCommitted = committed;
      activeTouchId = null;
      committed = false;
      cancelled = false;
      setDraggingAttr(false);
      if (!wasCommitted) return;

      const currentY = y.get();
      if (e.type === 'touchcancel') {
        snapBack(0);
        return;
      }

      const {vy} = tracker.getVelocity(e.timeStamp || performance.now());
      const projectedY = currentY + project(vy, 0.995);
      const dismissDistance = panelHeight * 0.35;
      const dismissProjected = panelHeight * 0.38;
      const shouldDismiss =
        currentY > 12 &&
        vy > -220 &&
        (currentY >= dismissDistance || projectedY > dismissProjected || vy >= 520);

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
        const finalizeTouchExit = () => {
          if (exitTimerRef.current !== null) {
            window.clearTimeout(exitTimerRef.current);
            exitTimerRef.current = null;
          }
          if (isExitingRef.current) {
            isExitingRef.current = false;
            dismissedByDragRef.current = false;
            setRendered(false);
          }
        };
        closeCallbackRef.current();
        exitTimerRef.current = window.setTimeout(finalizeTouchExit, 260);
        void Promise.all([opacityAnim.finished, backdropAnim.finished]).then(finalizeTouchExit);
      } else {
        snapBack(vy);
      }
    };

    // Bind non-passive touchmove strictly to the drag handle so scrolling inside
    // `[data-sheet-body]` stays 100% compositor-smooth on Android/iOS.
    const touchTarget = panelEl.querySelector<HTMLElement>('[data-sheet-handle]') ?? panelEl;
    touchTarget.addEventListener('touchstart', onTouchStart, {passive: true});
    touchTarget.addEventListener('touchmove', onTouchMove, {passive: false});
    touchTarget.addEventListener('touchend', onTouchEnd, {passive: true});
    touchTarget.addEventListener('touchcancel', onTouchEnd, {passive: true});
    return () => {
      touchTarget.removeEventListener('touchstart', onTouchStart);
      touchTarget.removeEventListener('touchmove', onTouchMove);
      touchTarget.removeEventListener('touchend', onTouchEnd);
      touchTarget.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [rendered, open, enableDrag, stopAnimations, x, y, scale, opacity, backdropProgress, setDraggingAttr]);

  // Keep mobile bottom sheets clear of the iOS / Android software keyboard via visualViewport
  useEffect(() => {
    if (!rendered || !open || typeof window === 'undefined') return;
    const vv = window.visualViewport;
    const scrollBodyEl = scrollBodyRef.current;
    let focusScrollTimer: number | null = null;

    const isEditableTarget = (el: EventTarget | null): el is HTMLElement => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        el.isContentEditable
      );
    };

    const scrollActiveFieldIntoView = (target?: HTMLElement | null) => {
      const body = scrollBodyRef.current;
      if (!body) return;
      const el = target ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      if (!el || !isEditableTarget(el) || !body.contains(el)) return;
      try {
        el.scrollIntoView({block: 'center', behavior: 'smooth'});
      } catch {
        el.scrollIntoView();
      }
    };

    const syncViewport = () => {
      const panelEl = panelRef.current;
      const backdropEl = backdropRef.current;
      const bodyEl = scrollBodyRef.current;
      if (!panelEl || !vv) return;
      const metrics = computeKeyboardViewportMetrics({
        innerHeight: window.innerHeight,
        viewportHeight: vv.height,
        viewportOffsetTop: vv.offsetTop,
      });
      const isCoarse =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches;
      if (window.innerWidth >= 640 && !(isCoarse && metrics.isKeyboardOpen)) {
        panelEl.style.maxHeight = '';
        if (backdropEl) backdropEl.style.paddingBottom = '';
        if (bodyEl) bodyEl.style.scrollPaddingBottom = '';
        return;
      }
      if (metrics.isKeyboardOpen && metrics.maxHeightPx !== null) {
        panelEl.style.maxHeight = `${metrics.maxHeightPx}px`;
        if (backdropEl) backdropEl.style.paddingBottom = `${metrics.keyboardOffset}px`;
        if (bodyEl) bodyEl.style.scrollPaddingBottom = '96px';
        scrollActiveFieldIntoView();
      } else {
        panelEl.style.maxHeight = '';
        if (backdropEl) backdropEl.style.paddingBottom = '';
        if (bodyEl) bodyEl.style.scrollPaddingBottom = '';
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      if (!isEditableTarget(e.target)) return;
      const isCoarse =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches;
      if (window.innerWidth >= 640 && !isCoarse) return;
      const targetEl = e.target;
      if (scrollBodyRef.current) {
        scrollBodyRef.current.style.scrollPaddingBottom = '96px';
      }
      if (focusScrollTimer !== null) window.clearTimeout(focusScrollTimer);
      focusScrollTimer = window.setTimeout(() => {
        focusScrollTimer = null;
        scrollActiveFieldIntoView(targetEl);
      }, 100);
    };

    syncViewport();
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport, {passive: true});
    scrollBodyEl?.addEventListener('focusin', onFocusIn);
    return () => {
      if (focusScrollTimer !== null) window.clearTimeout(focusScrollTimer);
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      scrollBodyEl?.removeEventListener('focusin', onFocusIn);
      const panelEl = panelRef.current;
      const backdropEl = backdropRef.current;
      const bodyEl = scrollBodyRef.current;
      if (panelEl) panelEl.style.maxHeight = '';
      if (backdropEl) backdropEl.style.paddingBottom = '';
      if (bodyEl) bodyEl.style.scrollPaddingBottom = '';
    };
  }, [rendered, open]);

  return {
    rendered,
    isDragging: false,
    backdropRef,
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
