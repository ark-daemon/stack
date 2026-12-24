import React, {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {ChevronDown, Clock} from './icons';
import {FloatingPopover} from './FloatingPopover';
import {SheetModal} from './SheetModal';
import {getCurrentTimeHHMM} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  clampHour12,
  clampMinute,
  format12hDisplay,
  format12hTo24h,
  parse24hTo12h,
  type TimePeriod,
} from '../lib/timePicker';

export {clampHour12, clampMinute, format12hDisplay, format12hTo24h, parse24hTo12h, type TimePeriod};

const ITEM_HEIGHT = 40; // 40px per row
const VISIBLE_ROWS = 5; // 5 visible rows = 200px drum height
const DRUM_HEIGHT = ITEM_HEIGHT * VISIBLE_ROWS; // 200px
const SPACER_HEIGHT = ITEM_HEIGHT * 2; // 80px top & bottom so first/last items center cleanly

const HOURS_12: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MINUTES_60: readonly number[] = Array.from({length: 60}, (_, i) => i);
const PERIODS: readonly TimePeriod[] = ['AM', 'PM'];

interface TimePickerProps {
  value: string; // HH:mm
  onChange: (nextHHMM: string) => void;
  disabled?: boolean;
  align?: 'left' | 'right';
  ariaLabel?: string;
  className?: string;
  onOpenChange?: (open: boolean) => void;
}

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return isMobile;
}

interface WheelColumnProps<T extends string | number> {
  label: string;
  items: readonly T[];
  selectedIndex: number;
  formatItem: (item: T) => string;
  onSelectIndex: (index: number) => void;
  syncToken: number;
  loop?: boolean;
}

const LOOP_COPIES = 5;
const MIDDLE_COPY = Math.floor(LOOP_COPIES / 2);

function WheelColumn<T extends string | number>({
  label,
  items,
  selectedIndex,
  formatItem,
  onSelectIndex,
  syncToken,
  loop = false,
}: WheelColumnProps<T>) {
  const listRef = useRef<HTMLDivElement>(null);
  const lastReportedRef = useRef<number>(selectedIndex);
  const suppressScrollRef = useRef<boolean>(false);
  const suppressTimerRef = useRef<number | null>(null);
  const recenterTimerRef = useRef<number | null>(null);

  const count = items.length;
  const shouldLoop = loop && count > 2;
  const renderedItems = shouldLoop
    ? Array.from({length: count * LOOP_COPIES}, (_, i) => ({
        value: items[i % count],
        logicalIndex: i % count,
        virtualIndex: i,
        key: `${Math.floor(i / count)}-${String(items[i % count])}`,
      }))
    : items.map((value, i) => ({
        value,
        logicalIndex: i,
        virtualIndex: i,
        key: String(value),
      }));

  const targetVirtualForLogical = useCallback(
    (logicalIdx: number) => (shouldLoop ? MIDDLE_COPY * count + logicalIdx : logicalIdx),
    [count, shouldLoop]
  );

  // Position the scroll wheel cleanly in the middle copy when opened or reset via "Now"
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    lastReportedRef.current = selectedIndex;
    suppressScrollRef.current = true;
    el.scrollTop = targetVirtualForLogical(selectedIndex) * ITEM_HEIGHT;
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
    }
    suppressTimerRef.current = window.setTimeout(() => {
      suppressScrollRef.current = false;
      suppressTimerRef.current = null;
    }, 120);
  }, [syncToken, targetVirtualForLogical]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
      if (recenterTimerRef.current !== null) {
        window.clearTimeout(recenterTimerRef.current);
      }
    };
  }, []);

  const handleScroll = useCallback(() => {
    const el = listRef.current;
    if (!el || suppressScrollRef.current) return;
    const rawVirtual = Math.round(el.scrollTop / ITEM_HEIGHT);
    const maxVirtual = renderedItems.length - 1;
    const clampedVirtual = Math.max(0, Math.min(maxVirtual, rawVirtual));
    const logicalIdx = shouldLoop ? ((clampedVirtual % count) + count) % count : clampedVirtual;
    if (logicalIdx !== lastReportedRef.current) {
      lastReportedRef.current = logicalIdx;
      triggerHaptic('selection');
      onSelectIndex(logicalIdx);
    }

    // Silently jump back to the middle copy once momentum settles so the drum never hits an edge
    if (shouldLoop) {
      if (recenterTimerRef.current !== null) {
        window.clearTimeout(recenterTimerRef.current);
      }
      recenterTimerRef.current = window.setTimeout(() => {
        recenterTimerRef.current = null;
        const node = listRef.current;
        if (!node) return;
        const currentVirtual = Math.round(node.scrollTop / ITEM_HEIGHT);
        const minMiddle = MIDDLE_COPY * count;
        const maxMiddle = minMiddle + count - 1;
        if (currentVirtual < minMiddle - count || currentVirtual > maxMiddle + count) {
          const curLogical = ((currentVirtual % count) + count) % count;
          suppressScrollRef.current = true;
          node.scrollTop = (MIDDLE_COPY * count + curLogical) * ITEM_HEIGHT;
          if (suppressTimerRef.current !== null) {
            window.clearTimeout(suppressTimerRef.current);
          }
          suppressTimerRef.current = window.setTimeout(() => {
            suppressScrollRef.current = false;
            suppressTimerRef.current = null;
          }, 50);
        }
      }, 150);
    }
  }, [count, onSelectIndex, renderedItems.length, shouldLoop]);

  const scrollToVirtual = useCallback(
    (virtualIdx: number) => {
      const clampedVirtual = Math.max(0, Math.min(renderedItems.length - 1, virtualIdx));
      const logicalIdx = shouldLoop ? ((clampedVirtual % count) + count) % count : clampedVirtual;
      const el = listRef.current;
      if (logicalIdx !== lastReportedRef.current) {
        lastReportedRef.current = logicalIdx;
        triggerHaptic('selection');
        onSelectIndex(logicalIdx);
      }
      if (el) {
        el.scrollTo({top: clampedVirtual * ITEM_HEIGHT, behavior: 'smooth'});
      }
    },
    [count, onSelectIndex, renderedItems.length, shouldLoop]
  );

  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label={label}
      tabIndex={0}
      onScroll={handleScroll}
      onKeyDown={(e) => {
        const curVirtual = listRef.current
          ? Math.round(listRef.current.scrollTop / ITEM_HEIGHT)
          : targetVirtualForLogical(selectedIndex);
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          scrollToVirtual(curVirtual + 1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          scrollToVirtual(curVirtual - 1);
        }
      }}
      style={{
        height: `${DRUM_HEIGHT}px`,
        scrollSnapType: 'y mandatory',
        maskImage:
          'linear-gradient(to bottom, transparent 0%, black 22%, black 78%, transparent 100%)',
        WebkitMaskImage:
          'linear-gradient(to bottom, transparent 0%, black 22%, black 78%, transparent 100%)',
      }}
      className="no-scrollbar relative z-10 flex-1 overflow-y-auto overscroll-contain touch-pan-y select-none focus:outline-none"
    >
      <div style={{height: `${SPACER_HEIGHT}px`}} aria-hidden="true" />
      {renderedItems.map((entry) => {
        const isActive = entry.logicalIndex === selectedIndex;
        const rawDist = Math.abs(entry.logicalIndex - selectedIndex);
        const distance = shouldLoop ? Math.min(rawDist, count - rawDist) : rawDist;
        return (
          <button
            key={entry.key}
            type="button"
            role="option"
            aria-selected={isActive}
            onClick={() => scrollToVirtual(entry.virtualIndex)}
            style={{
              height: `${ITEM_HEIGHT}px`,
              scrollSnapAlign: 'center',
            }}
            className={`no-press flex w-full items-center justify-center tabular-nums transition-colors duration-100 ${
              isActive
                ? 'text-lg font-semibold text-[#111820] dark:text-[#F2F2F3]'
                : distance === 1
                  ? 'text-[15px] font-medium text-[#6E6C7A]/80 dark:text-[#8E8F94]/75'
                  : 'text-sm font-normal text-[#8E96A8]/55 dark:text-[#738291]/50'
            }`}
          >
            {formatItem(entry.value)}
          </button>
        );
      })}
      <div style={{height: `${SPACER_HEIGHT}px`}} aria-hidden="true" />
    </div>
  );
}

export const TimePicker: React.FC<TimePickerProps> = ({
  value,
  onChange,
  disabled = false,
  align = 'right',
  ariaLabel = 'Choose time',
  className = '',
  onOpenChange,
}) => {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const isMobile = useIsMobileViewport();
  const [open, setOpen] = useState(false);
  const [syncToken, setSyncToken] = useState(0);

  const initial = parse24hTo12h(value);
  const [hour12, setHour12] = useState<number>(initial.hour12);
  const [minute, setMinute] = useState<number>(initial.minute);
  const [period, setPeriod] = useState<TimePeriod>(initial.period);

  const syncFromValue = useCallback((hhmm: string) => {
    const parsed = parse24hTo12h(hhmm);
    setHour12(parsed.hour12);
    setMinute(parsed.minute);
    setPeriod(parsed.period);
    setSyncToken((t) => t + 1);
  }, []);

  const setOpenState = useCallback(
    (next: boolean) => {
      setOpen(next);
      onOpenChange?.(next);
      if (next) {
        syncFromValue(value);
      }
    },
    [onOpenChange, syncFromValue, value]
  );

  const handleToggle = () => {
    if (disabled) return;
    triggerHaptic('selection');
    setOpenState(!open);
  };

  const handleHourIndex = useCallback(
    (idx: number) => {
      const nextH = HOURS_12[idx] ?? 12;
      setHour12(nextH);
      onChange(format12hTo24h(nextH, minute, period));
    },
    [minute, period, onChange]
  );

  const handleMinuteIndex = useCallback(
    (idx: number) => {
      const nextM = MINUTES_60[idx] ?? 0;
      setMinute(nextM);
      onChange(format12hTo24h(hour12, nextM, period));
    },
    [hour12, period, onChange]
  );

  const handlePeriodIndex = useCallback(
    (idx: number) => {
      const nextP = PERIODS[idx] ?? 'PM';
      setPeriod(nextP);
      onChange(format12hTo24h(hour12, minute, nextP));
    },
    [hour12, minute, onChange]
  );

  const handleSetNow = () => {
    triggerHaptic('selection');
    const nowHHMM = getCurrentTimeHHMM();
    syncFromValue(nowHHMM);
    onChange(nowHHMM);
  };

  const handleDone = () => {
    triggerHaptic('selection');
    onChange(format12hTo24h(hour12, minute, period));
    setOpenState(false);
  };

  const displayLabel = format12hDisplay(value);
  const hourIndex = Math.max(0, HOURS_12.indexOf(hour12));
  const minuteIndex = Math.max(0, Math.min(59, minute));
  const periodIndex = period === 'AM' ? 0 : 1;

  const pickerBody = (
    <div data-time-picker-body className="space-y-3">
      {/* 3-Column Apple iOS Alarm-Style Scroll Wheel Drum */}
      <div
        data-time-picker-wheel
        className="relative flex items-center rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-2 overflow-hidden"
        style={{height: `${DRUM_HEIGHT}px`}}
      >
        {/* Fixed Centered Soft Lilac Selection Highlight Bar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 top-1/2 -translate-y-1/2 h-10 rounded-xl bg-accent/85 dark:bg-[#232426] border border-brand-ink/15 dark:border-white/[0.09]"
        />

        {/* Hour Column (1–12, loops infinitely) */}
        <WheelColumn
          label="Hour"
          items={HOURS_12}
          selectedIndex={hourIndex}
          formatItem={(h) => String(h)}
          onSelectIndex={handleHourIndex}
          syncToken={syncToken}
          loop
        />

        {/* Centered Colon Divider */}
        <span
          aria-hidden="true"
          className="relative z-10 w-3 text-center text-base font-bold text-[#738291] dark:text-[#8E8F94] select-none"
        >
          :
        </span>

        {/* Minute Column (00–59, loops infinitely) */}
        <WheelColumn
          label="Minute"
          items={MINUTES_60}
          selectedIndex={minuteIndex}
          formatItem={(m) => String(m).padStart(2, '0')}
          onSelectIndex={handleMinuteIndex}
          syncToken={syncToken}
          loop
        />

        {/* AM / PM Column */}
        <WheelColumn
          label="AM or PM"
          items={PERIODS}
          selectedIndex={periodIndex}
          formatItem={(p) => p}
          onSelectIndex={handlePeriodIndex}
          syncToken={syncToken}
        />
      </div>

      {/* Footer: Now + Done */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          data-time-picker-now
          onClick={handleSetNow}
          className="min-h-[38px] rounded-xl px-3 text-xs font-semibold text-brand-ink hover:bg-accent transition-colors"
        >
          Now
        </button>
        <button
          type="button"
          data-time-picker-done
          onClick={handleDone}
          className="btn-primary min-h-[38px] rounded-xl px-4 text-xs font-semibold"
        >
          Done
        </button>
      </div>
    </div>
  );

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        data-qe-time-pill
        disabled={disabled}
        aria-label={`${ariaLabel}: ${displayLabel}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={handleToggle}
        className={`w-full min-h-[46px] flex items-center justify-between gap-2 rounded-2xl border px-3.5 text-left text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ink/30 ${
          open
            ? 'border-brand-ink ring-2 ring-brand-ink/15 bg-[#F8F7FC] dark:bg-[var(--surface-input)]'
            : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] hover:border-[#C5C0DA] dark:hover:border-[#383354]'
        } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          <Clock className="h-4 w-4 shrink-0 text-brand-ink" />
          <span
            data-qe-time-display
            className="truncate font-medium tabular-nums text-[#111820] dark:text-[#F2F2F3]"
          >
            {displayLabel}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#738291] transition-transform duration-150 ${
            open ? 'rotate-180 text-brand-ink' : ''
          }`}
        />
      </button>

      {isMobile ? (
        <SheetModal
          open={open}
          title="Select time"
          subtitle="Scroll to pick hour, minute, and AM/PM."
          zIndexClass="z-[60]"
          hideHeaderDivider
          maxWidthClass="sm:max-w-[380px] md:max-w-[380px] md:mx-auto"
          onClose={() => setOpenState(false)}
        >
          {pickerBody}
        </SheetModal>
      ) : (
        <FloatingPopover
          open={open}
          anchorRef={triggerRef}
          onClose={() => setOpenState(false)}
          align={align}
          minWidth={268}
          maxWidth={292}
          className="p-3"
        >
          {pickerBody}
        </FloatingPopover>
      )}
    </div>
  );
};
