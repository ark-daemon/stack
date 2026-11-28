import React, {useCallback, useEffect, useRef, useState} from 'react';
import {useReducedMotion} from 'motion/react';
import {triggerHaptic} from '../lib/haptics';

interface HoldToConfirmButtonProps {
  onConfirm: () => void | Promise<void>;
  disabled?: boolean;
  busy?: boolean;
  holdMs?: number;
  label: string;
  holdingLabel?: string;
  busyLabel?: string;
  className?: string;
}

/**
 * Tactile hold-to-confirm destructive action button:
 * - Sweeps an inset fill overlay with linear timing over `holdMs` (default 2000ms)
 * - Snaps back cleanly over 200ms `var(--ease-out)` on early release
 * - Under `prefers-reduced-motion: reduce`, swaps the sweep for a 160ms opacity fade + countdown
 */
export const HoldToConfirmButton: React.FC<HoldToConfirmButtonProps> = ({
  onConfirm,
  disabled = false,
  busy = false,
  holdMs = 2000,
  label,
  holdingLabel = 'Keep holding…',
  busyLabel = 'Working…',
  className = '',
}) => {
  const prefersReduced = useReducedMotion();
  const [isHolding, setIsHolding] = useState(false);
  const [remainingSec, setRemainingSec] = useState(Math.ceil(holdMs / 1000));

  const completeTimerRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const holdingRef = useRef(false);
  const onConfirmRef = useRef(onConfirm);
  onConfirmRef.current = onConfirm;

  const clearTimers = useCallback(() => {
    if (completeTimerRef.current !== null) {
      window.clearTimeout(completeTimerRef.current);
      completeTimerRef.current = null;
    }
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  const cancelHold = useCallback(() => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    clearTimers();
    setIsHolding(false);
    setRemainingSec(Math.ceil(holdMs / 1000));
  }, [clearTimers, holdMs]);

  useEffect(() => clearTimers, [clearTimers]);

  const startHold = useCallback(() => {
    if (disabled || busy || holdingRef.current) return;
    holdingRef.current = true;
    setIsHolding(true);
    setRemainingSec(Math.ceil(holdMs / 1000));
    triggerHaptic('selection');

    const startedAt = performance.now();
    if (prefersReduced) {
      countdownTimerRef.current = window.setInterval(() => {
        const left = Math.max(0, holdMs - (performance.now() - startedAt));
        setRemainingSec(Math.max(1, Math.ceil(left / 1000)));
      }, 120);
    }

    completeTimerRef.current = window.setTimeout(() => {
      holdingRef.current = false;
      clearTimers();
      setIsHolding(false);
      triggerHaptic('impact');
      void onConfirmRef.current();
    }, holdMs);
  }, [disabled, busy, holdMs, prefersReduced, clearTimers]);

  const text = busy
    ? busyLabel
    : isHolding
      ? prefersReduced
        ? `Hold ${remainingSec}s…`
        : holdingLabel
      : label;

  return (
    <button
      type="button"
      disabled={disabled || busy}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        startHold();
      }}
      onPointerUp={cancelHold}
      onPointerCancel={cancelHold}
      onPointerLeave={cancelHold}
      onBlur={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          cancelHold();
        }
      }}
      aria-label={`${label} (press and hold ${Math.round(holdMs / 1000)} seconds)`}
      className={`relative overflow-hidden select-none touch-none ${className}`}
    >
      {prefersReduced ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[#8E2231] dark:bg-[#9F2434]"
          style={{
            opacity: isHolding ? 0.55 : 0,
            transition: 'opacity 160ms cubic-bezier(0.23, 1, 0.32, 1)',
          }}
        />
      ) : (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[#8E2231] dark:bg-[#9F2434]"
          style={{
            clipPath: isHolding ? 'inset(0 0% 0 0)' : 'inset(0 100% 0 0)',
            transition: isHolding
              ? `clip-path ${holdMs}ms linear`
              : 'clip-path 200ms cubic-bezier(0.23, 1, 0.32, 1)',
          }}
        />
      )}
      <span className="relative z-10 whitespace-nowrap" aria-live="polite">
        {text}
      </span>
    </button>
  );
};
