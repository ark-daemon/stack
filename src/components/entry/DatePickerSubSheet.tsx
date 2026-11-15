import React, { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  isSameDay,
  parseISO,
  setHours,
  startOfMonth,
  subDays,
  subMonths,
} from 'date-fns';
import { cn } from '../../lib/utils';

interface DatePickerSubSheetProps {
  isOpen: boolean;
  selectedDateIso: string;
  onSelect: (dateIso: string) => void;
  onClose: () => void;
}

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

function toNoonIso(date: Date): string {
  const safe = setHours(
    new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0),
    12
  );
  return safe.toISOString();
}

export const DatePickerSubSheet: React.FC<DatePickerSubSheetProps> = ({
  isOpen,
  selectedDateIso,
  onSelect,
  onClose,
}) => {
  const initialSelected = useMemo(() => {
    const parsed = parseISO(selectedDateIso);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  }, [selectedDateIso]);

  const [draftDate, setDraftDate] = useState<Date>(initialSelected);
  const [cursorMonth, setCursorMonth] = useState<Date>(
    startOfMonth(initialSelected)
  );

  React.useEffect(() => {
    if (isOpen) {
      const parsed = parseISO(selectedDateIso);
      const safe = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
      setDraftDate(safe);
      setCursorMonth(startOfMonth(safe));
    }
  }, [isOpen, selectedDateIso]);

  const daysGrid = useMemo(() => {
    const start = startOfMonth(cursorMonth);
    const end = endOfMonth(cursorMonth);
    const days = eachDayOfInterval({ start, end });
    const leadingEmpty = start.getDay();
    return { days, leadingEmpty };
  }, [cursorMonth]);

  if (!isOpen) return null;

  const today = new Date();
  const yesterday = subDays(today, 1);

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 emil-modal-backdrop"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pick transaction date"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-[28px] sm:rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 shadow-2xl pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] emil-sub-sheet"
      >
        <div className="w-10 h-1 rounded-full bg-neutral-400/40 dark:bg-white/25 mx-auto mb-3 sm:hidden" />

        {/* Header: X, Title, Checkmark */}
        <div className="flex items-center justify-between mb-4">
          <button
            type="button"
            aria-label="Close date picker"
            onClick={onClose}
            className="size-10 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] touch-manipulation active:scale-[0.95]"
          >
            <X className="size-4.5" />
          </button>

          <h3 className="font-headline text-base font-bold text-[var(--text-primary)]">
            Date
          </h3>

          <button
            type="button"
            aria-label="Confirm selected date"
            onClick={() => {
              const now = new Date();
              const finalIso = isSameDay(draftDate, now)
                ? now.toISOString()
                : toNoonIso(draftDate);
              onSelect(finalIso);
              onClose();
            }}
            className="size-10 rounded-full bg-[#007AFF] dark:bg-[#0A84FF] text-white flex items-center justify-center shadow-sm touch-manipulation active:scale-[0.95]"
          >
            <Check className="size-4.5 stroke-[2.5]" />
          </button>
        </div>

        {/* Quick 1-Tap Chips */}
        <div className="flex items-center gap-2 mb-3">
          {[
            { label: 'Today', date: today },
            { label: 'Yesterday', date: yesterday },
          ].map((preset) => {
            const active = isSameDay(draftDate, preset.date);
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setDraftDate(preset.date);
                  setCursorMonth(startOfMonth(preset.date));
                }}
                className={cn(
                  'px-3.5 py-1.5 rounded-full text-xs font-semibold border touch-manipulation active:scale-[0.96]',
                  active
                    ? 'bg-[#007AFF]/15 dark:bg-[#0A84FF]/20 text-[#007AFF] dark:text-[#0A84FF] border-[#007AFF]/35'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Month Navigation */}
        <div className="flex items-center justify-between mb-3 px-1">
          <span className="font-headline text-sm font-bold text-[var(--text-primary)]">
            {format(cursorMonth, 'MMMM yyyy')}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => setCursorMonth((m) => subMonths(m, 1))}
              className="size-9 rounded-full hover:bg-[var(--bg-elevated)] flex items-center justify-center text-[#007AFF] dark:text-[#0A84FF] touch-manipulation active:scale-[0.94]"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => setCursorMonth((m) => addMonths(m, 1))}
              className="size-9 rounded-full hover:bg-[var(--bg-elevated)] flex items-center justify-center text-[#007AFF] dark:text-[#0A84FF] touch-manipulation active:scale-[0.94]"
            >
              <ChevronRight className="size-5" />
            </button>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 gap-1 mb-1 text-center">
          {WEEKDAYS.map((wd) => (
            <div
              key={wd}
              className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] py-1"
            >
              {wd}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-1 text-center">
          {Array.from({ length: daysGrid.leadingEmpty }).map((_, idx) => (
            <div key={`empty-${idx}`} className="h-10" />
          ))}
          {daysGrid.days.map((day) => {
            const isSelected = isSameDay(day, draftDate);
            const isDayToday = isSameDay(day, today);
            return (
              <button
                key={day.toISOString()}
                type="button"
                onClick={() => setDraftDate(day)}
                className={cn(
                  'h-10 w-10 mx-auto rounded-full flex items-center justify-center text-sm font-medium tabular-nums touch-manipulation transition-transform duration-120 active:scale-[0.92]',
                  isSelected
                    ? 'bg-[#007AFF] dark:bg-[#0A84FF] text-white font-bold shadow-xs'
                    : isDayToday
                    ? 'text-[#007AFF] dark:text-[#0A84FF] font-bold bg-[#007AFF]/10'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                )}
              >
                {format(day, 'd')}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
