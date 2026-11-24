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
  prefersReducedMotion,
  project,
  rubberband,
  setSheetDepth,
  VelocityTracker,
} from './fluidPhysics';
import {triggerHaptic} from './haptics';

export interface RectSnapshot {
  left: number;
  top: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

interface CapturedTrigger {
  rect: RectSnapshot;
  timestamp: number;
}

const INTERACTIVE_SELECTOR =
  'button, a, [role="button"], [role="switch"], [role="menuitem"], [role="tab"], [data-trigger], summary';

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

  const maxAgeMs = options?.maxAgeMs ?? 550;
  if (lastTrigger && performance.now() - lastTrigger.timestamp <= maxAgeMs) {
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
      const ctrl = animate(panelEl, {opacity: [0, 1]}, {duration: 0.18, ease: 'easeOut'});
      animControlsRef.current = ctrl;
      return () => ctrl.stop();
    }

    const panelRect = panelEl.getBoundingClientRect();
    if (!isVisibleRect(panelRect)) return;

    const triggerRect = resolveTriggerRect({triggerRef, fallbackSelector});

    let originX = panelRect.width * 0.5;
    let originY = 0;
    let fromX = 0;
    let fromY = -8;
    let fromScale = 0.94;

    if (mode === 'disclosure') {
      if (triggerRect) {
        originX = clamp(triggerRect.cx - panelRect.left, 16, Math.max(16, panelRect.width - 16));
        const isTriggerBelow = triggerRect.cy > panelRect.top + panelRect.height * 0.5;
        originY = isTriggerBelow ? panelRect.height : 0;
        fromY = isTriggerBelow ? 8 : -8;
        fromX = clamp((triggerRect.cx - (panelRect.left + originX)) * 0.25, -24, 24);
      }
    } else {
      const panelCx = panelRect.left + panelRect.width / 2;
      const panelCy = panelRect.top + panelRect.height / 2;
      originY = panelRect.height;
      fromY = 24;
      fromScale = 0.88;
      if (triggerRect) {
        originX = clamp(triggerRect.cx - panelRect.left, 0, panelRect.width);
        originY = clamp(triggerRect.cy - panelRect.top, 0, panelRect.height);
        fromX = clamp((triggerRect.cx - panelCx) * 0.24, -120, 120);
        fromY = clamp((triggerRect.cy - panelCy) * 0.24, -108, 108);
      }
    }

    panelEl.style.transformOrigin = `${originX.toFixed(1)}px ${originY.toFixed(1)}px`;

    const ctrl = animate(
      panelEl,
      {
        opacity: [0, 1],
        x: [fromX, 0],
        y: [fromY, 0],
        scale: [fromScale, 1],
      },
      mode === 'disclosure' ? FLUID_SPRINGS.disclosure : FLUID_SPRINGS.sheetEnter
    );

    animControlsRef.current = ctrl;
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
}: UseFluidSheetOptions) {
  const [rendered, setRendered] = useState(open);
  const [isDragging, setIsDragging] = useState(false);

  const panelRef = useRef<HTMLDivElement>(null);
  const depthTokenRef = useRef<symbol>(Symbol('fluid-sheet'));
  const controlsRef = useRef<AnimationPlaybackControls[]>([]);
  const isExitingRef = useRef(false);
  const dismissedByDragRef = useRef(false);
  const lastLaunchVectorRef = useRef<{fromX: number; fromY: number}>({fromX: 0, fromY: 24});
  const closeCallbackRef = useRef(onClose);
  closeCallbackRef.current = onClose;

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
    for (const ctrl of controlsRef.current) {
      ctrl.stop();
    }
    controlsRef.current = [];
  }, []);

  // Sync live backdropProgress (0..1) into the root `--sheet-depth` CSS variable
  useEffect(() => {
    if (!pushBackCanvas) return;
    const token = depthTokenRef.current;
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
  }, [backdropProgress, pushBackCanvas]);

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

      if (reduced) {
        x.set(0);
        y.set(0);
        scale.set(1);
        controlsRef.current = [
          animate(opacity, 1, {duration: 0.18, ease: 'easeOut'}),
          animate(backdropProgress, 1, {duration: 0.18, ease: 'easeOut'}),
        ];
        return;
      }

      if (!wasInterruptingExit) {
        // Measure panel at resting transform (0,0,1) before first paint
        x.set(0);
        y.set(0);
        scale.set(1);
        const panelRect = panelEl.getBoundingClientRect();
        const triggerRect = resolveTriggerRect({triggerRef, fallbackSelector});

        let originX = panelRect.width / 2;
        let originY = panelRect.height;
        let fromX = 0;
        let fromY = 28;

        if (isVisibleRect(panelRect) && triggerRect) {
          const panelCx = panelRect.left + panelRect.width / 2;
          const panelCy = panelRect.top + panelRect.height / 2;
          originX = clamp(triggerRect.cx - panelRect.left, 0, panelRect.width);
          originY = clamp(triggerRect.cy - panelRect.top, 0, panelRect.height);
          fromX = clamp((triggerRect.cx - panelCx) * 0.24, -120, 120);
          fromY = clamp((triggerRect.cy - panelCy) * 0.24, -108, 108);
        }

        lastLaunchVectorRef.current = {fromX, fromY};
        panelEl.style.transformOrigin = `${originX.toFixed(1)}px ${originY.toFixed(1)}px`;

        x.set(fromX);
        y.set(fromY);
        scale.set(0.86);
        opacity.set(0);
        backdropProgress.set(0);
      }

      // Independent X & Y critically damped springs (zero overshoot on open)
      controlsRef.current = [
        animate(x, 0, FLUID_SPRINGS.sheetEnter),
        animate(y, 0, FLUID_SPRINGS.sheetEnter),
        animate(scale, 1, FLUID_SPRINGS.sheetEnter),
        animate(opacity, 1, {duration: 0.18, ease: [0.16, 1, 0.3, 1]}),
        animate(backdropProgress, 1, FLUID_SPRINGS.sheetEnter),
      ];
      return;
    }

    // Closing (`open === false` while still rendered)
    if (dismissedByDragRef.current) {
      // Drag-release already launched the velocity-handed-off exit animation
      return;
    }

    isExitingRef.current = true;
    stopAnimations();

    if (reduced) {
      const fadeOut = animate(opacity, 0, {duration: 0.15, ease: 'easeIn'});
      const scrimOut = animate(backdropProgress, 0, {duration: 0.15, ease: 'easeIn'});
      controlsRef.current = [fadeOut, scrimOut];
      void Promise.all([fadeOut.finished, scrimOut.finished]).then(() => {
        if (isExitingRef.current) {
          isExitingRef.current = false;
          setRendered(false);
        }
      });
      return;
    }

    // Symmetric exit back toward the trigger origin
    const {fromX, fromY} = lastLaunchVectorRef.current;
    const exitX = animate(x, fromX * 0.68, FLUID_SPRINGS.sheetExit);
    const exitY = animate(y, fromY * 0.68, FLUID_SPRINGS.sheetExit);
    const exitScale = animate(scale, 0.9, FLUID_SPRINGS.sheetExit);
    const exitOpacity = animate(opacity, 0, {duration: 0.17, ease: [0.4, 0, 1, 1]});
    const exitBackdrop = animate(backdropProgress, 0, {duration: 0.19, ease: 'easeOut'});

    controlsRef.current = [exitX, exitY, exitScale, exitOpacity, exitBackdrop];

    void Promise.all([exitOpacity.finished, exitBackdrop.finished]).then(() => {
      if (isExitingRef.current) {
        isExitingRef.current = false;
        setRendered(false);
      }
    });
  }, [open, rendered, triggerRef, fallbackSelector, stopAnimations, x, y, scale, opacity, backdropProgress]);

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
      if (!enableDrag || prefersReducedMotion()) return;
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
        setIsDragging(true);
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
        const threshold = Math.min(130, ds.panelHeight * 0.28);
        const nowCrossed = rawY >= threshold;
        if (nowCrossed !== ds.crossedDismiss) {
          ds.crossedDismiss = nowCrossed;
          triggerHaptic('selection');
        }
      }
    },
    [y, scale, backdropProgress]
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

      setIsDragging(false);
      if (!wasCommitted) return;

      const {vy} = ds.tracker.getVelocity(e.timeStamp || performance.now());
      const currentY = y.get();

      // Apple's momentum projection: decide target from where the flick is GOING
      const projectedY = currentY + project(vy, 0.995);
      const dismissThreshold = Math.min(175, ds.panelHeight * 0.34);
      const shouldDismiss = currentY > 12 && projectedY > dismissThreshold && vy > -260;

      if (shouldDismiss) {
        dismissedByDragRef.current = true;
        isExitingRef.current = true;
        const exitTarget = Math.max(ds.panelHeight + 48, 360);

        const yAnim = animate(y, exitTarget, {
          ...FLUID_SPRINGS.sheetExit,
          velocity: vy, // Exact velocity handoff, zero seam!
        });
        const opacityAnim = animate(opacity, 0, {duration: 0.2, ease: 'easeOut'});
        const backdropAnim = animate(backdropProgress, 0, {duration: 0.2, ease: 'easeOut'});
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
    [x, y, scale, opacity, backdropProgress]
  );

  return {
    rendered,
    isDragging,
    panelRef,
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
