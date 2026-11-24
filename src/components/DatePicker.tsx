import React, {useMemo, useRef, useState} from 'react';
import {Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight, X} from 'lucide-react';
import {formatShortDate, getTodayISO} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {FloatingPopover} from './FloatingPopover';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function parseISODate(iso: string): {year: number; month: number; day: number} | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return null;
  return {year: y, month: m - 1, day: d};
}

function toISODate(year: number, monthIndex: number, day: number): string {
  const dt = new Date(year, monthIndex, day);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function formatDisplayDate(iso: string, variant: 'field' | 'card' | 'icon', todayIso: string): string {
  const parsed = parseISODate(iso);
  if (!parsed) return '';
  const currentYear = Number(todayIso.slice(0, 4));
  if (variant === 'card') {
    if (parsed.year !== currentYear) {
      return `${SHORT_MONTHS[parsed.month]} ${parsed.day}, ${parsed.year}`;
    }
    return formatShortDate(iso);
  }
  return `${SHORT_MONTHS[parsed.month]} ${parsed.day}, ${parsed.year}`;
}

interface DatePickerProps {
  value: string; // YYYY-MM-DD or ''
  onChange: (nextIso: string) => void;
  disabled?: boolean;
  placeholder?: string;
  clearable?: boolean;
  variant?: 'field' | 'card' | 'icon';
  align?: 'left' | 'right';
  label?: string;
  ariaLabel?: string;
  activeIcon?: boolean;
  className?: string;
  onOpenChange?: (open: boolean) => void;
}

export const DatePicker: React.FC<DatePickerProps> = ({
  value,
  onChange,
  disabled = false,
  placeholder = 'Select date',
  clearable = false,
  variant = 'field',
  align = 'left',
  label = 'Date',
  ariaLabel = 'Choose date',
  activeIcon = false,
  className = '',
  onOpenChange,
}) => {
  const todayIso = getTodayISO();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pickingMonthYear, setPickingMonthYear] = useState(false);
  const [view, setView] = useState<{year: number; month: number}>(() => {
    const parsed = parseISODate(value) ?? parseISODate(todayIso)!;
    return {year: parsed.year, month: parsed.month};
  });

  const setOpenState = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
    if (next) {
      const parsed = parseISODate(value) ?? parseISODate(todayIso)!;
      setView({year: parsed.year, month: parsed.month});
      setPickingMonthYear(false);
    }
  };

  const handleToggle = () => {
    if (disabled) return;
    triggerHaptic('selection');
    setOpenState(!open);
  };

  const handleSelectDay = (iso: string) => {
    triggerHaptic('selection');
    onChange(iso);
    setOpenState(false);
  };

  const handleClear = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    triggerHaptic('selection');
    onChange('');
    setOpenState(false);
  };

  const cells = useMemo(() => {
    const first = new Date(view.year, view.month, 1);
    const startOffset = first.getDay();
    const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
    const list: {iso: string; day: number; inMonth: boolean}[] = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      const dt = new Date(view.year, view.month, -i);
      list.push({
        iso: toISODate(dt.getFullYear(), dt.getMonth(), dt.getDate()),
        day: dt.getDate(),
        inMonth: false,
      });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      list.push({
        iso: toISODate(view.year, view.month, d),
        day: d,
        inMonth: true,
      });
    }
    const trailing = (7 - (list.length % 7)) % 7;
    for (let d = 1; d <= trailing; d++) {
      const dt = new Date(view.year, view.month + 1, d);
      list.push({
        iso: toISODate(dt.getFullYear(), dt.getMonth(), dt.getDate()),
        day: dt.getDate(),
        inMonth: false,
      });
    }
    return list;
  }, [view]);

  const formatted = formatDisplayDate(value, variant, todayIso);

  return (
    <>
      {variant === 'icon' ? (
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          onClick={handleToggle}
          aria-label={ariaLabel}
          aria-expanded={open}
          title={ariaLabel}
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
            open || activeIcon || Boolean(value)
              ? 'bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]'
              : 'text-[#738291] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
          } ${className}`}
        >
          <CalendarIcon className="h-4 w-4" />
        </button>
      ) : variant === 'card' ? (
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          onClick={handleToggle}
          aria-expanded={open}
          className={`flex items-center gap-2.5 text-left rounded-2xl border px-3 py-2 transition disabled:opacity-60 ${
            open
              ? 'border-[#5B3FD1] bg-[#F3F0FF]/55 dark:bg-[#221B3D]/55 ring-2 ring-[#5B3FD1]/20'
              : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] hover:border-[#C5C0DA] dark:hover:border-[#383354]'
          } ${className}`}
        >
          <CalendarIcon className="h-4 w-4 shrink-0 text-[#738291] dark:text-[#6E7E8F]" />
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-medium leading-tight text-[#738291] dark:text-[#6E7E8F]">
              {label}
            </span>
            <span className="mt-0.5 block truncate text-xs font-medium text-[#111820] dark:text-[#F1F5F9] tabular-nums">
              {formatted || placeholder}
            </span>
          </span>
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          onClick={handleToggle}
          aria-expanded={open}
          className={`w-full min-h-[46px] flex items-center justify-between gap-2 rounded-2xl border px-3.5 text-left text-sm transition disabled:opacity-60 ${
            open
              ? 'border-[#5B3FD1] ring-2 ring-[#5B3FD1]/20 bg-white dark:bg-[#0F0D18]'
              : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] hover:border-[#C5C0DA] dark:hover:border-[#383354]'
          } ${className}`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <CalendarIcon className="h-4 w-4 shrink-0 text-[#738291] dark:text-[#6E7E8F]" />
            <span
              className={`truncate tabular-nums ${
                formatted
                  ? 'font-medium text-[#111820] dark:text-[#F1F5F9]'
                  : 'text-[#738291] dark:text-[#6E7E8F]'
              }`}
            >
              {formatted || placeholder}
            </span>
          </span>
          <span className="flex items-center gap-1 shrink-0">
            {clearable && value && !disabled && (
              <span
                role="button"
                tabIndex={-1}
                aria-label="Clear date"
                onClick={handleClear}
                className="flex h-6 w-6 items-center justify-center rounded-lg text-[#738291] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] hover:text-[#111820] dark:hover:text-[#F1F5F9] transition"
              >
                <X className="h-3.5 w-3.5" />
              </span>
            )}
            <ChevronDown
              className={`h-4 w-4 text-[#738291] dark:text-[#6E7E8F] transition-transform duration-150 ${
                open ? 'rotate-180 text-[#5B3FD1] dark:text-[#A78BFA]' : ''
              }`}
            />
          </span>
        </button>
      )}

      <FloatingPopover
        open={open}
        anchorRef={triggerRef}
        onClose={() => setOpenState(false)}
        align={align}
        minWidth={286}
        maxWidth={304}
        className="p-3.5"
      >
        {/* Header: < Month Year > */}
        <div className="flex items-center justify-between gap-2 pb-2.5">
          <button
            type="button"
            aria-label={pickingMonthYear ? 'Previous year' : 'Previous month'}
            onClick={() =>
              setView((prev) =>
                pickingMonthYear
                  ? {year: prev.year - 1, month: prev.month}
                  : prev.month === 0
                    ? {year: prev.year - 1, month: 11}
                    : {year: prev.year, month: prev.month - 1}
              )
            }
            className="flex h-8 w-8 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] hover:text-[#111820] dark:hover:text-[#F1F5F9] transition"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setPickingMonthYear((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-sm font-semibold text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
          >
            <span>
              {pickingMonthYear ? view.year : `${MONTHS[view.month]} ${view.year}`}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-[#738291] transition-transform duration-150 ${
                pickingMonthYear ? 'rotate-180' : ''
              }`}
            />
          </button>

          <button
            type="button"
            aria-label={pickingMonthYear ? 'Next year' : 'Next month'}
            onClick={() =>
              setView((prev) =>
                pickingMonthYear
                  ? {year: prev.year + 1, month: prev.month}
                  : prev.month === 11
                    ? {year: prev.year + 1, month: 0}
                    : {year: prev.year, month: prev.month + 1}
              )
            }
            className="flex h-8 w-8 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] hover:text-[#111820] dark:hover:text-[#F1F5F9] transition"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {pickingMonthYear ? (
          <div className="grid grid-cols-3 gap-1.5 py-1">
            {SHORT_MONTHS.map((labelMonth, idx) => {
              const active = idx === view.month;
              return (
                <button
                  key={labelMonth}
                  type="button"
                  onClick={() => {
                    setView((prev) => ({...prev, month: idx}));
                    setPickingMonthYear(false);
                  }}
                  className={`h-9 rounded-xl text-xs font-medium transition ${
                    active
                      ? 'bg-[#5B3FD1] text-white font-semibold'
                      : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
                  }`}
                >
                  {labelMonth}
                </button>
              );
            })}
          </div>
        ) : (
          <>
            {/* Weekday labels */}
            <div className="grid grid-cols-7 gap-0.5 text-center pb-1">
              {WEEKDAYS.map((wd) => (
                <span
                  key={wd}
                  className="py-1 text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F]"
                >
                  {wd}
                </span>
              ))}
            </div>

            {/* Day grid with circular active pill */}
            <div className="grid grid-cols-7 gap-y-1 text-center">
              {cells.map((cell) => {
                const isSelected = cell.iso === value;
                const isToday = cell.iso === todayIso;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => handleSelectDay(cell.iso)}
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full text-xs font-medium tabular-nums transition ${
                      isSelected
                        ? 'bg-[#5B3FD1] text-white font-semibold shadow-xs'
                        : isToday
                          ? 'bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA] font-semibold ring-1 ring-[#5B3FD1]/35'
                          : cell.inMonth
                            ? 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
                            : 'text-[#A0AEBC] dark:text-[#4E4869] hover:bg-[#F1F0F6]/60 dark:hover:bg-[#1C192B]/60'
                    }`}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {/* Footer shortcuts */}
        <div className="mt-2.5 pt-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleSelectDay(todayIso)}
            className="rounded-xl px-2.5 py-1.5 text-xs font-medium text-[#5B3FD1] dark:text-[#A78BFA] hover:bg-[#F3F0FF] dark:hover:bg-[#221B3D] transition"
          >
            Today
          </button>
          {clearable && value ? (
            <button
              type="button"
              onClick={() => handleClear()}
              className="rounded-xl px-2.5 py-1.5 text-xs font-medium text-[#738291] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
            >
              Clear
            </button>
          ) : (
            <span className="text-[11px] font-mono tabular-nums text-[#738291] dark:text-[#6E7E8F]">
              {value || todayIso}
            </span>
          )}
        </div>
      </FloatingPopover>
    </>
  );
};
