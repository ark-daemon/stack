import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '../lib/utils';

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  activeClassName?: string;
  title?: string;
  ariaLabel?: string;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  itemClassName?: string;
  pillClassName?: string;
  ariaLabel?: string;
}

/**
 * Apple HIG segmented control with an interruptible, GPU-gliding active pill indicator.
 * Preserves semantic `role="tablist"` / `role="tab"` and `data-active` attributes.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className,
  itemClassName,
  pillClassName,
  ariaLabel,
}: SegmentedControlProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean; animate: boolean }>({
    left: 0,
    width: 0,
    ready: false,
    animate: false,
  });

  const measureActive = useCallback(() => {
    const container = containerRef.current;
    const activeBtn = btnRefs.current[value];
    if (!container || !activeBtn) return;

    const nextLeft = activeBtn.offsetLeft;
    const nextWidth = activeBtn.offsetWidth;
    setIndicator((prev) => {
      if (prev.left === nextLeft && prev.width === nextWidth && prev.ready) {
        return prev;
      }
      return {
        left: nextLeft,
        width: nextWidth,
        ready: true,
        animate: prev.ready,
      };
    });
  }, [value]);

  useLayoutEffect(() => {
    measureActive();
  }, [measureActive, options]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => measureActive());
    observer.observe(container);
    return () => observer.disconnect();
  }, [measureActive]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={cn('apple-segmented-control relative', className)}
    >
      {indicator.ready && (
        <span
          aria-hidden="true"
          className={cn(
            'apple-segmented-pill pointer-events-none absolute top-[2px] bottom-[2px] left-0 rounded-[9px] bg-[var(--bg-surface)] shadow-[0_1px_3px_rgba(0,0,0,0.16),0_1px_2px_rgba(0,0,0,0.08)]',
            indicator.animate && 'apple-segmented-pill-animate',
            pillClassName
          )}
          style={{
            width: `${indicator.width}px`,
            transform: `translateX(${indicator.left}px)`,
          }}
        />
      )}

      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              btnRefs.current[option.value] = el;
            }}
            type="button"
            role="tab"
            aria-label={option.ariaLabel}
            aria-selected={isActive}
            data-active={isActive}
            title={option.title}
            onClick={() => onChange(option.value)}
            className={cn(
              'apple-segmented-item relative z-10 cursor-pointer active:scale-[0.98]',
              itemClassName,
              isActive && option.activeClassName
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
