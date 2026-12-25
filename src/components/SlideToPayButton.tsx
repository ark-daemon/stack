import React, {useRef, useState} from 'react';
import {useReducedMotion} from 'motion/react';
import {Check, ChevronRight} from './icons';
import {triggerHaptic} from '../lib/haptics';

export interface SlideToPayButtonProps {
  label: string;
  busyLabel?: string;
  busy?: boolean;
  disabled?: boolean;
  dataId?: string;
  onConfirm: (e: React.MouseEvent | React.PointerEvent) => void;
}

/**
 * Tactile "Slide to Pay" pill for Recurring Bills.
 * Drag the thumb right past 72% (or flick quickly past 38%) with mid-slide
 * haptic tick, OR tap / press Enter/Space for effortless accessibility.
 */
export const SlideToPayButton: React.FC<SlideToPayButtonProps> = React.memo(
  ({label, busyLabel = 'Logging…', busy = false, disabled = false, dataId, onConfirm}) => {
    const prefersReduced = useReducedMotion();
    const trackRef = useRef<HTMLDivElement | null>(null);
    const dragRef = useRef<{
      pointerId: number;
      startX: number;
      startTime: number;
      currentDx: number;
      maxTravel: number;
      moved: boolean;
      halfTicked: boolean;
    } | null>(null);
    const handledByPointerRef = useRef(false);
    const [offsetX, setOffsetX] = useState(0);
    const [dragging, setDragging] = useState(false);

    const knobSize = 28;
    const pad = 4;

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || busy || dragRef.current !== null) return;
      e.stopPropagation();
      const track = trackRef.current;
      if (!track) return;
      const maxTravel = Math.max(24, track.clientWidth - knobSize - pad * 2);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic pointer events without an active pointer ID
      }
      handledByPointerRef.current = false;
      dragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startTime: performance.now(),
        currentDx: 0,
        maxTravel,
        moved: false,
        halfTicked: false,
      };
      setDragging(true);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      e.stopPropagation();
      const dx = Math.max(0, Math.min(drag.maxTravel, e.clientX - drag.startX));
      drag.currentDx = dx;
      if (dx > 6) drag.moved = true;
      if (!drag.halfTicked && dx >= drag.maxTravel * 0.5) {
        drag.halfTicked = true;
        triggerHaptic('selection');
      }
      setOffsetX(dx);
    };

    const cancelDrag = (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      e.stopPropagation();
      dragRef.current = null;
      handledByPointerRef.current = true;
      setDragging(false);
      setOffsetX(0);
    };

    const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      e.stopPropagation();
      dragRef.current = null;
      handledByPointerRef.current = true;
      setDragging(false);

      const elapsedMs = Math.max(16, performance.now() - drag.startTime);
      const velocityPxPerMs = drag.currentDx / elapsedMs;
      const ratio = drag.maxTravel > 0 ? drag.currentDx / drag.maxTravel : 0;
      setOffsetX(0);
      if (!drag.moved || ratio >= 0.72 || (ratio >= 0.38 && velocityPxPerMs > 0.35)) {
        onConfirm(e);
      }
    };

    const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
      e.stopPropagation();
      if (disabled || busy) return;
      if (handledByPointerRef.current) {
        handledByPointerRef.current = false;
        return;
      }
      onConfirm(e);
    };

    const maxApprox = Math.max(24, (trackRef.current?.clientWidth ?? 144) - knobSize - pad * 2);
    const progress = Math.max(0, Math.min(1, offsetX / maxApprox));

    return (
      <div
        ref={trackRef}
        role="button"
        tabIndex={disabled || busy ? -1 : 0}
        aria-disabled={disabled || busy}
        aria-label={label}
        data-mark-paid-btn={dataId}
        data-slide-to-pay
        onClick={handleClick}
        onKeyDown={(e) => {
          if (disabled || busy) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            onConfirm(e as unknown as React.MouseEvent);
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={cancelDrag}
        className={`relative inline-flex h-9 min-w-[140px] select-none touch-pan-y items-center overflow-hidden rounded-full border border-[#15102A]/[0.09] dark:border-white/[0.10] bg-[#F4F3FA] dark:bg-[var(--surface-elevated)] pl-1 pr-3.5 text-xs font-semibold text-[#2B2840] dark:text-[#E5E5EC] transition-colors duration-150 hover:border-brand-ink/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ink/40 shrink-0 ${
          disabled || busy ? 'opacity-55 pointer-events-none' : 'cursor-pointer'
        }`}
      >
        {/* Progressive lilac fill trailing the thumb */}
        <span
          aria-hidden="true"
          style={{
            width: `${Math.min(100, (progress * 100) + (dragging ? 20 : 0))}%`,
            opacity: dragging ? 0.22 + progress * 0.4 : 0,
          }}
          className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-brand-track transition-opacity duration-150"
        />

        {/* Sliding thumb knob */}
        <span
          aria-hidden="true"
          style={{
            transform: prefersReduced ? 'none' : `translate3d(${offsetX.toFixed(1)}px, 0, 0)`,
            transition: dragging || prefersReduced ? 'none' : 'transform 180ms var(--ease-out)',
          }}
          className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white dark:bg-[#2B2C32] text-brand-ink shadow-xs ring-1 ring-black/[0.06] dark:ring-white/[0.10]"
        >
          {progress >= 0.72 ? (
            <Check className="h-3.5 w-3.5" weight="bold" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" weight="bold" />
          )}
        </span>

        {/* Centered label fades gently as thumb slides across */}
        <span
          style={{opacity: Math.max(0.25, 1 - progress * 1.15)}}
          className="relative z-0 flex-1 pl-2 text-center whitespace-nowrap transition-opacity duration-100"
        >
          {busy ? busyLabel : label}
        </span>
      </div>
    );
  }
);

SlideToPayButton.displayName = 'SlideToPayButton';
