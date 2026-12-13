import React, {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {MOTION_EASINGS} from '../lib/fluidPhysics';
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
  const [coords, setCoords] = useState<PopoverLayout | null>(null);
  const prefersReduced = useReducedMotion();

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

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);
    return () => window.cancelAnimationFrame(raf);
  }, [open, updatePosition]);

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
    document.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, {capture: true, passive: true});
    vv?.addEventListener('resize', handleReposition);
    vv?.addEventListener('scroll', handleReposition);

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      document.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      vv?.removeEventListener('resize', handleReposition);
      vv?.removeEventListener('scroll', handleReposition);
    };
  }, [open, anchorRef, onClose, updatePosition]);

  if (typeof document === 'undefined') return null;

  // Compute initial layout synchronously on the opening render frame so motion `initial` animates immediately from trigger
  const activeCoords = open ? (coords ?? calculateLayout()) : null;

  return createPortal(
    <AnimatePresence>
      {open && activeCoords && (
        <motion.div
          ref={popoverRef}
          data-placement={activeCoords.placement}
          data-origin-source="trigger"
          initial={
            prefersReduced
              ? {opacity: 0}
              : {
                  opacity: 0,
                  scale: 0.94,
                  x: activeCoords.fromX,
                  y: activeCoords.fromY,
                }
          }
          animate={prefersReduced ? {opacity: 1} : {opacity: 1, scale: 1, x: 0, y: 0}}
          exit={
            prefersReduced
              ? {opacity: 0}
              : {
                  opacity: 0,
                  scale: 0.94,
                  x: activeCoords.fromX * 0.7,
                  y: activeCoords.fromY * 0.7,
                }
          }
          transition={{duration: 0.09, ease: MOTION_EASINGS.easeOut}}
          onAnimationComplete={() => {
            if (open && popoverRef.current) {
              popoverRef.current.style.transform = 'none';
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
            zIndex: 9999,
            transformOrigin: `${Math.round(activeCoords.originX)}px ${activeCoords.originY}`,
          } as React.CSSProperties}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className={`flex flex-col overflow-hidden rounded-[22px] bg-white dark:bg-[#1B1B20] border border-[#15102A]/[0.08] dark:border-white/[0.09] shadow-[0_18px_48px_-12px_rgba(21,16,42,0.22),0_4px_14px_-4px_rgba(21,16,42,0.08)] dark:shadow-[0_22px_56px_-10px_rgba(0,0,0,0.74),0_6px_18px_-4px_rgba(0,0,0,0.5)] ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
