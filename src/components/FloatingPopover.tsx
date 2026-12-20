import React, {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {prefersReducedMotion} from '../lib/fluidPhysics';
import {computePopoverPosition, type PopoverLayout} from '../lib/popoverPosition';

export {computePopoverPosition, type PopoverLayout};

interface FloatingPopoverProps {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  align?: 'left' | 'right' | 'match';
  minWidth?: number;
  maxWidth?: number;
  offset?: number;
  className?: string;
  children: React.ReactNode;
}

const POPOVER_ENTER_MS = 155;
const POPOVER_EXIT_MS = 105;

export const FloatingPopover: React.FC<FloatingPopoverProps> = ({
  open,
  anchorRef,
  onClose,
  align = 'left',
  minWidth = 240,
  maxWidth = 340,
  offset = 8,
  className = '',
  children,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [rendered, setRendered] = useState(open);
  const renderedRef = useRef(open);
  renderedRef.current = rendered;
  const [entered, setEntered] = useState(open);
  const [settled, setSettled] = useState(false);
  const [coords, setCoords] = useState<PopoverLayout | null>(null);

  const exitTimerRef = useRef<number | null>(null);
  const enterRafRef = useRef<number | null>(null);
  const lastCoordsRef = useRef<PopoverLayout | null>(null);
  const lastChildrenRef = useRef<React.ReactNode>(null);
  const closeOnEscapeRef = useRef(false);

  const [reduced, setReduced] = useState<boolean>(() => prefersReducedMotion());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const clearTimers = useCallback(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (enterRafRef.current !== null) {
      window.cancelAnimationFrame(enterRafRef.current);
      enterRafRef.current = null;
    }
  }, []);

  const calculateLayout = useCallback((): PopoverLayout | null => {
    const anchor = anchorRef.current;
    if (!anchor || typeof window === 'undefined') return null;
    const anchorRect = anchor.getBoundingClientRect();
    const popEl = popoverRef.current;
    // Measure natural scrollHeight so constrained maxHeight doesn't create a shrinking feedback loop
    const measuredWidth = popEl ? popEl.offsetWidth : undefined;
    const measuredHeight = popEl ? Math.max(popEl.scrollHeight, popEl.offsetHeight) : undefined;

    const vv = window.visualViewport;
    const viewportWidth = vv ? Math.round(vv.width) : window.innerWidth;
    const viewportHeight = vv ? Math.round(vv.height) : window.innerHeight;

    return computePopoverPosition({
      anchorRect,
      viewport: {width: viewportWidth, height: viewportHeight},
      measuredWidth,
      measuredHeight,
      align,
      minWidth,
      maxWidth,
      offset,
    });
  }, [anchorRef, align, minWidth, maxWidth, offset]);

  const updatePosition = useCallback(() => {
    const next = calculateLayout();
    if (!next) return;
    lastCoordsRef.current = next;
    setCoords((prev) => {
      if (
        prev &&
        prev.top === next.top &&
        prev.left === next.left &&
        prev.width === next.width &&
        prev.maxHeight === next.maxHeight &&
        prev.placement === next.placement &&
        prev.originX === next.originX &&
        prev.originY === next.originY &&
        prev.fromX === next.fromX &&
        prev.fromY === next.fromY
      ) {
        return prev;
      }
      return next;
    });
  }, [calculateLayout]);

  // Keep snapshot of live children while open so conditional callers don't blank mid-exit
  if (open) {
    lastChildrenRef.current = children;
  }

  useLayoutEffect(() => {
    clearTimers();

    if (open) {
      closeOnEscapeRef.current = false;
      setSettled(false);
      updatePosition();

      if (!renderedRef.current) {
        renderedRef.current = true;
        setRendered(true);
      }
      // Enter immediately so floating popovers inside bottom sheets never stall at opacity: 0
      setEntered(true);

      enterRafRef.current = window.requestAnimationFrame(() => {
        enterRafRef.current = null;
        updatePosition();
      });
      return;
    }

    if (!renderedRef.current) return;

    // Closing: immediately start reversible CSS transition & drop pointer-events on frame 0
    setSettled(false);
    setEntered(false);

    if (closeOnEscapeRef.current) {
      closeOnEscapeRef.current = false;
      const anchorEl = anchorRef.current;
      if (anchorEl && anchorEl.isConnected) {
        anchorEl.focus({preventScroll: true});
      }
    }

    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      lastChildrenRef.current = null;
      lastCoordsRef.current = null;
      setCoords(null);
      renderedRef.current = false;
      setRendered(false);
    }, POPOVER_EXIT_MS + 25);
  }, [open, anchorRef, clearTimers, updatePosition]);

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeOnEscapeRef.current = true;
        onClose();
      }
    };

    let rafId = 0;
    const handleReposition = (e?: Event) => {
      // Ignore internal scroll inside the popover's own scrollable list
      if (e && e.type === 'scroll' && e.target instanceof Node && popoverRef.current?.contains(e.target)) {
        return;
      }
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updatePosition();
      });
    };

    const vv = window.visualViewport;
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => handleReposition())
        : null;
    if (resizeObserver && anchorRef.current) {
      resizeObserver.observe(anchorRef.current);
      if (anchorRef.current.parentElement) {
        resizeObserver.observe(anchorRef.current.parentElement);
      }
    }
    document.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, {capture: true, passive: true});
    vv?.addEventListener('resize', handleReposition);
    vv?.addEventListener('scroll', handleReposition, {passive: true});

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      document.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      vv?.removeEventListener('resize', handleReposition);
      vv?.removeEventListener('scroll', handleReposition);
    };
  }, [open, anchorRef, onClose, updatePosition]);

  if (typeof document === 'undefined' || (!rendered && !open)) return null;

  const activeCoords = open
    ? (coords ?? lastCoordsRef.current ?? calculateLayout())
    : (lastCoordsRef.current ?? coords);

  if (!activeCoords) return null;

  const isVisible = open && entered;
  const activeDurationMs = open ? POPOVER_ENTER_MS : POPOVER_EXIT_MS;
  const closedTransform = reduced
    ? 'none'
    : `translate3d(${(activeCoords.fromX * (open ? 1 : 0.65)).toFixed(1)}px, ${(
        activeCoords.fromY * (open ? 1 : 0.65)
      ).toFixed(1)}px, 0) scale(0.95)`;
  const openTransform = reduced || settled ? 'none' : 'translate3d(0px, 0px, 0) scale(1)';

  return createPortal(
    <div
      ref={popoverRef}
      data-placement={activeCoords.placement}
      data-origin-source="trigger"
      data-open={isVisible ? 'true' : 'false'}
      onTransitionEnd={(e) => {
        if (e.target !== popoverRef.current) return;
        if (open && entered) {
          setSettled(true);
        } else if (!open) {
          clearTimers();
          lastChildrenRef.current = null;
          lastCoordsRef.current = null;
          setCoords(null);
          setRendered(false);
        }
      }}
      style={{
        position: 'fixed',
        top: Math.round(activeCoords.top),
        left: Math.round(activeCoords.left),
        width: activeCoords.width ? Math.round(activeCoords.width) : undefined,
        minWidth: activeCoords.width ? undefined : minWidth,
        maxWidth: `min(${maxWidth}px, calc(100vw - 24px))`,
        maxHeight: Math.round(activeCoords.maxHeight),
        '--popover-max-h': `${Math.round(activeCoords.maxHeight)}px`,
        '--transform-origin': `${Math.round(activeCoords.originX)}px ${activeCoords.originY}`,
        zIndex: 9999,
        transformOrigin: 'var(--transform-origin)',
        opacity: isVisible ? 1 : 0,
        transform: isVisible ? openTransform : closedTransform,
        transition: reduced
          ? `opacity ${activeDurationMs}ms var(--ease-out)`
          : `transform ${activeDurationMs}ms var(--ease-out), opacity ${activeDurationMs}ms var(--ease-out)`,
        pointerEvents: open ? 'auto' : 'none',
      } as React.CSSProperties}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={`flex flex-col overflow-hidden overscroll-contain rounded-[22px] bg-white dark:bg-[#232426] border border-[#15102A]/[0.10] dark:border-white/[0.14] shadow-[var(--shadow-elevated)] ${className}`}
    >
      {open ? children : lastChildrenRef.current}
    </div>,
    document.body
  );
};
