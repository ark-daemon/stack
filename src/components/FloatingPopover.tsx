import React, {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';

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

interface PopoverCoords {
  top: number;
  left: number;
  width?: number;
  placement: 'bottom' | 'top';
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
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const prefersReduced = useReducedMotion();

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;

    const measuredWidth = popoverRef.current?.offsetWidth;
    const measuredHeight = popoverRef.current?.offsetHeight ?? 320;

    const targetWidth =
      align === 'match'
        ? Math.min(Math.max(rect.width, minWidth), vw - margin * 2)
        : Math.min(measuredWidth || minWidth, maxWidth, vw - margin * 2);

    let left = align === 'right' ? rect.right - targetWidth : rect.left;
    if (left + targetWidth > vw - margin) {
      left = vw - margin - targetWidth;
    }
    if (left < margin) {
      left = margin;
    }

    const spaceBelow = vh - rect.bottom - offset - margin;
    const spaceAbove = rect.top - offset - margin;
    const placeTop = spaceBelow < Math.min(measuredHeight, 260) && spaceAbove > spaceBelow;

    const top = placeTop
      ? Math.max(margin, rect.top - offset - measuredHeight)
      : Math.min(vh - margin - Math.min(measuredHeight, vh - margin * 2), rect.bottom + offset);

    setCoords({
      top,
      left,
      width: align === 'match' ? targetWidth : undefined,
      placement: placeTop ? 'top' : 'bottom',
    });
  }, [anchorRef, align, minWidth, maxWidth, offset]);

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

    const handleReposition = () => updatePosition();

    document.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, anchorRef, onClose, updatePosition]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={popoverRef}
          initial={
            prefersReduced
              ? {opacity: 0}
              : {
                  opacity: 0,
                  scale: 0.96,
                  y: coords?.placement === 'top' ? 5 : -5,
                }
          }
          animate={prefersReduced ? {opacity: 1} : {opacity: 1, scale: 1, y: 0}}
          exit={
            prefersReduced
              ? {opacity: 0}
              : {
                  opacity: 0,
                  scale: 0.96,
                  y: coords?.placement === 'top' ? 4 : -4,
                }
          }
          transition={{duration: 0.14, ease: [0.16, 1, 0.3, 1]}}
          style={{
            position: 'fixed',
            top: coords?.top ?? 0,
            left: coords?.left ?? 0,
            visibility: coords ? 'visible' : 'hidden',
            width: coords?.width,
            minWidth: coords?.width ? undefined : minWidth,
            maxWidth: `min(${maxWidth}px, calc(100vw - 24px))`,
            zIndex: 80,
            transformOrigin: coords?.placement === 'top' ? 'bottom center' : 'top center',
          }}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className={`rounded-[22px] bg-white dark:bg-[#14121F] border border-[#15102A]/[0.08] dark:border-white/[0.1] shadow-[0_18px_48px_-12px_rgba(21,16,42,0.22),0_4px_14px_-4px_rgba(21,16,42,0.08)] dark:shadow-[0_22px_56px_-10px_rgba(0,0,0,0.74),0_6px_18px_-4px_rgba(0,0,0,0.5)] ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
