import React, {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {createPortal} from 'react-dom';
import {prefersReducedMotion} from '../lib/fluidPhysics';

const INITIAL_OPEN_DELAY_MS = 360;
const WARM_WINDOW_MS = 450;
const TOOLTIP_EXIT_MS = 95;
const VIEWPORT_MARGIN = 10;

// Module-level hover-group coordination:
// First tooltip waits INITIAL_OPEN_DELAY_MS; moving to any neighboring tooltip
// within WARM_WINDOW_MS opens immediately with data-instant="true" (0ms transition).
let activeTooltipId: string | null = null;
let lastClosedAt = 0;
const closeListeners = new Map<string, () => void>();

function isFineHoverPointer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

function isHoverGroupWarm(): boolean {
  if (activeTooltipId !== null) return true;
  return Date.now() - lastClosedAt <= WARM_WINDOW_MS;
}

export function resetTooltipHoverGroupForTests() {
  activeTooltipId = null;
  lastClosedAt = 0;
}

interface TooltipCoords {
  top: number;
  left: number;
  side: 'top' | 'bottom';
  originX: number;
}

export interface TooltipProps {
  label: React.ReactNode;
  side?: 'top' | 'bottom';
  offset?: number;
  disabled?: boolean;
  maxWidth?: number;
  children: React.ReactElement<Record<string, unknown>>;
}

export const Tooltip: React.FC<TooltipProps> = ({
  label,
  side = 'top',
  offset = 8,
  disabled = false,
  maxWidth = 240,
  children,
}) => {
  const id = useId();
  const triggerRef = useRef<HTMLElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const enterRafRef = useRef<number | null>(null);

  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [entered, setEntered] = useState(false);
  const [instant, setInstant] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (enterRafRef.current !== null) {
      window.cancelAnimationFrame(enterRafRef.current);
      enterRafRef.current = null;
    }
  }, []);

  const computeCoords = useCallback((): TooltipCoords | null => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === 'undefined') return null;

    const rect = trigger.getBoundingClientRect();
    const tipEl = tooltipRef.current;
    const tipWidth = tipEl ? tipEl.offsetWidth : 120;
    const tipHeight = tipEl ? tipEl.offsetHeight : 30;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const spaceAbove = rect.top - offset - VIEWPORT_MARGIN;
    const spaceBelow = vh - rect.bottom - offset - VIEWPORT_MARGIN;
    let resolvedSide: 'top' | 'bottom' = side;
    if (side === 'top' && spaceAbove < tipHeight && spaceBelow > spaceAbove) {
      resolvedSide = 'bottom';
    } else if (side === 'bottom' && spaceBelow < tipHeight && spaceAbove > spaceBelow) {
      resolvedSide = 'top';
    }

    const triggerCenterX = rect.left + rect.width / 2;
    const rawLeft = triggerCenterX - tipWidth / 2;
    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(vw - VIEWPORT_MARGIN - tipWidth, rawLeft)
    );
    const top =
      resolvedSide === 'top'
        ? Math.max(VIEWPORT_MARGIN, rect.top - offset - tipHeight)
        : Math.min(vh - VIEWPORT_MARGIN - tipHeight, rect.bottom + offset);

    const originX = Math.max(10, Math.min(tipWidth - 10, triggerCenterX - left));

    return {
      top: Math.round(top),
      left: Math.round(left),
      side: resolvedSide,
      originX: Math.round(originX),
    };
  }, [offset, side]);

  const closeImmediate = useCallback(() => {
    clearTimers();
    if (activeTooltipId === id) {
      activeTooltipId = null;
      lastClosedAt = Date.now();
    }
    setOpen(false);
    setEntered(false);
    setRendered(false);
    setInstant(false);
  }, [clearTimers, id]);

  useEffect(() => {
    closeListeners.set(id, closeImmediate);
    return () => {
      closeListeners.delete(id);
      if (activeTooltipId === id) {
        activeTooltipId = null;
        lastClosedAt = Date.now();
      }
      clearTimers();
    };
  }, [id, closeImmediate, clearTimers]);

  const showNow = useCallback(
    (skipMotion: boolean) => {
      // Close any previously open or exiting sibling tooltip immediately so swaps are crisp with zero ghosting
      for (const [otherId, closeOther] of closeListeners.entries()) {
        if (otherId !== id) closeOther();
      }
      activeTooltipId = id;
      setInstant(skipMotion);
      setOpen(true);
      setRendered(true);
    },
    [id]
  );

  const requestOpen = useCallback(
    (source: 'pointer' | 'focus') => {
      if (disabled || !label) return;
      if (source === 'pointer' && !isFineHoverPointer()) return;
      clearTimers();

      if (isHoverGroupWarm()) {
        showNow(true);
        return;
      }

      if (source === 'focus') {
        showNow(false);
        return;
      }

      openTimerRef.current = window.setTimeout(() => {
        openTimerRef.current = null;
        showNow(false);
      }, INITIAL_OPEN_DELAY_MS);
    },
    [clearTimers, disabled, label, showNow]
  );

  const requestClose = useCallback(() => {
    clearTimers();
    if (!open && !rendered) return;
    if (activeTooltipId === id) {
      activeTooltipId = null;
      lastClosedAt = Date.now();
    }
    setOpen(false);
    setEntered(false);
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      setRendered(false);
      setInstant(false);
    }, TOOLTIP_EXIT_MS + 15);
  }, [clearTimers, id, open, rendered]);

  useEffect(() => {
    if (disabled && (open || rendered)) {
      closeImmediate();
    }
  }, [disabled, open, rendered, closeImmediate]);

  useLayoutEffect(() => {
    if (!rendered || !open) return;
    const next = computeCoords();
    if (next) setCoords(next);

    if (instant || prefersReducedMotion()) {
      setEntered(true);
      return;
    }

    setEntered(false);
    enterRafRef.current = window.requestAnimationFrame(() => {
      enterRafRef.current = null;
      const refined = computeCoords();
      if (refined) setCoords(refined);
      setEntered(true);
    });
  }, [rendered, open, instant, computeCoords, label]);

  useEffect(() => {
    if (!open) return;
    const handleScrollOrResize = () => {
      const next = computeCoords();
      if (next) setCoords(next);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        requestClose();
      }
    };
    const handleWindowBlur = () => {
      closeImmediate();
    };
    window.addEventListener('scroll', handleScrollOrResize, {capture: true, passive: true});
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [open, computeCoords, requestClose, closeImmediate]);

  if (!isValidElement(children)) return children;

  const childProps = children.props as Record<string, unknown> & {
    ref?: React.Ref<HTMLElement>;
    onPointerEnter?: (e: React.PointerEvent<HTMLElement>) => void;
    onPointerLeave?: (e: React.PointerEvent<HTMLElement>) => void;
    onPointerDown?: (e: React.PointerEvent<HTMLElement>) => void;
    onFocus?: (e: React.FocusEvent<HTMLElement>) => void;
    onBlur?: (e: React.FocusEvent<HTMLElement>) => void;
    'aria-describedby'?: string;
  };

  const mergedRef = (node: HTMLElement | null) => {
    triggerRef.current = node;
    const existingRef = childProps.ref;
    if (typeof existingRef === 'function') {
      existingRef(node);
    } else if (existingRef && typeof existingRef === 'object') {
      (existingRef as React.MutableRefObject<HTMLElement | null>).current = node;
    }
  };

  const existingDescribedBy = childProps['aria-describedby'];
  const describedBy = open
    ? existingDescribedBy
      ? `${existingDescribedBy} ${id}`
      : id
    : existingDescribedBy;

  const clonedTrigger = cloneElement(children, {
    ref: mergedRef,
    'aria-describedby': describedBy,
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => {
      childProps.onPointerEnter?.(e);
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
        requestOpen('pointer');
      }
    },
    onPointerLeave: (e: React.PointerEvent<HTMLElement>) => {
      childProps.onPointerLeave?.(e);
      requestClose();
    },
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      childProps.onPointerDown?.(e);
      requestClose();
    },
    onFocus: (e: React.FocusEvent<HTMLElement>) => {
      childProps.onFocus?.(e);
      if (e.currentTarget.matches(':focus-visible')) {
        requestOpen('focus');
      }
    },
    onBlur: (e: React.FocusEvent<HTMLElement>) => {
      childProps.onBlur?.(e);
      requestClose();
    },
  });

  const activeCoords = coords ?? (rendered ? computeCoords() : null);
  const isVisible = open && entered;

  return (
    <>
      {clonedTrigger}
      {typeof document !== 'undefined' && rendered && activeCoords && label
        ? createPortal(
            <div
              ref={tooltipRef}
              id={id}
              role="tooltip"
              data-stakd-tooltip
              data-side={activeCoords.side}
              data-open={isVisible ? 'true' : 'false'}
              data-instant={instant ? 'true' : 'false'}
              style={
                {
                  position: 'fixed',
                  top: activeCoords.top,
                  left: activeCoords.left,
                  maxWidth,
                  zIndex: 9995,
                  '--transform-origin': `${activeCoords.originX}px ${
                    activeCoords.side === 'top' ? '100%' : '0%'
                  }`,
                } as React.CSSProperties
              }
              className="stakd-tooltip pointer-events-none select-none rounded-xl border border-[rgba(213,207,255,0.16)] bg-[#1E1D26] dark:bg-[var(--surface-elevated)] px-2.5 py-1.5 text-[11px] font-medium leading-snug text-[#F4F3FA] shadow-[0_10px_28px_-8px_rgba(23,21,46,0.34),0_2px_6px_rgba(23,21,46,0.12)] dark:shadow-[0_14px_32px_-8px_rgba(5,4,12,0.72)] whitespace-pre-wrap break-words"
            >
              {label}
            </div>,
            document.body
          )
        : null}
    </>
  );
};
