import React, {useRef, useState} from 'react';
import {ChevronDown, Clock} from './icons';
import {getCurrentTimeHHMM} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {FloatingPopover} from './FloatingPopover';

interface TimePickerProps {
  value: string; // HH:mm (24h)
  onChange: (nextHHMM: string) => void;
  disabled?: boolean;
  variant?: 'pill' | 'field';
  onOpenChange?: (open: boolean) => void;
}

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const MINUTE_STEPS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55] as const;

function parseHHMM(raw: string): {hour12: number; minute: number; period: 'AM' | 'PM'} {
  const match = /^(\d{1,2}):(\d{2})$/.exec((raw || '').trim());
  if (!match) {
    return parseHHMM(getCurrentTimeHHMM());
  }
  const h24 = Math.min(23, Math.max(0, Number(match[1])));
  const minute = Math.min(59, Math.max(0, Number(match[2])));
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return {hour12, minute, period};
}

function toHHMM(hour12: number, minute: number, period: 'AM' | 'PM'): string {
  let h24 = hour12 % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(Math.min(59, Math.max(0, minute))).padStart(2, '0')}`;
}

function format12Hour(hour12: number, minute: number, period: 'AM' | 'PM'): string {
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}

export const TimePicker: React.FC<TimePickerProps> = ({
  value,
  onChange,
  disabled = false,
  variant = 'pill',
  onOpenChange,
}) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const parsed = parseHHMM(value);
  const displayLabel = format12Hour(parsed.hour12, parsed.minute, parsed.period);

  const setOpenState = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };

  const updateParts = (next: Partial<{hour12: number; minute: number; period: 'AM' | 'PM'}>) => {
    triggerHaptic('selection');
    onChange(
      toHHMM(
        next.hour12 ?? parsed.hour12,
        next.minute ?? parsed.minute,
        next.period ?? parsed.period
      )
    );
  };

  const triggerClass =
    variant === 'field'
      ? 'w-full min-h-[46px] flex items-center justify-between gap-2 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3.5 text-sm font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] hover:border-brand-ink/45 focus:border-brand-ink focus:outline-none disabled:opacity-60'
      : `inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold tabular-nums disabled:opacity-60 ${
          open
            ? 'border-brand-ink bg-[#EFEBFD] dark:bg-[#231B42] text-brand-ink'
            : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#111820] dark:text-[#F1F5F9] hover:border-brand-ink/45'
        }`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label="Transaction time"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          triggerHaptic('selection');
          setOpenState(!open);
        }}
        className={triggerClass}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <Clock className="h-3.5 w-3.5 shrink-0 text-brand-ink" />
          <span className="truncate">{displayLabel}</span>
        </span>
        {variant === 'field' && <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#738291]" />}
      </button>

      <FloatingPopover
        open={open}
        anchorRef={triggerRef}
        onClose={() => setOpenState(false)}
        align="left"
        minWidth={268}
        maxWidth={292}
      >
        <div className="p-3 space-y-3">
          {/* Header: live selected time + AM/PM toggle + Now button */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-[#F1F0F6] dark:bg-[#0F0D18] p-0.5 border border-[#15102A]/[0.06] dark:border-white/[0.08]">
              {(['AM', 'PM'] as const).map((p) => {
                const active = parsed.period === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => updateParts({period: p})}
                    className={`min-h-[28px] rounded-lg px-2.5 text-xs font-semibold ${
                      active
                        ? 'bg-[#D6D6FF] text-[#34364A] dark:bg-[#2E2650] dark:text-[#EDE7FF]'
                        : 'text-[#5A6978] dark:text-[#8A99A8]'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                onChange(getCurrentTimeHHMM());
                setOpenState(false);
              }}
              className="min-h-[28px] rounded-xl bg-[#E6E6FA] dark:bg-[#231B42] px-2.5 text-[11px] font-semibold text-brand-ink hover:opacity-90"
            >
              Now
            </button>
          </div>

          {/* Hour Grid (12, 1..11) */}
          <div className="space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
              Hour
            </span>
            <div className="grid grid-cols-6 gap-1">
              {HOURS_12.map((hr) => {
                const active = parsed.hour12 === hr;
                return (
                  <button
                    key={hr}
                    type="button"
                    onClick={() => updateParts({hour12: hr})}
                    className={`min-h-[32px] rounded-lg text-xs font-semibold tabular-nums ${
                      active
                        ? 'bg-[#D6D6FF] text-[#34364A] ring-1 ring-[#5F5296]/30 dark:bg-[#312659] dark:text-[#EDE7FF]'
                        : 'bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#111820] dark:text-[#E2E8F0] hover:bg-[#EFEBFD] dark:hover:bg-[#1E1A33]'
                    }`}
                  >
                    {hr}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Minute Grid (5-minute presets + exact +/- 1m nudge) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
                Minute
              </span>
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Subtract 1 minute"
                  onClick={() =>
                    updateParts({minute: parsed.minute === 0 ? 59 : parsed.minute - 1})
                  }
                  className="h-6 w-6 rounded-md bg-[#F1F0F6] dark:bg-[#1E1A33] text-xs font-bold text-[#4E5D6C] dark:text-[#C5C0DD]"
                >
                  −
                </button>
                <span className="w-6 text-center text-[11px] font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                  :{String(parsed.minute).padStart(2, '0')}
                </span>
                <button
                  type="button"
                  aria-label="Add 1 minute"
                  onClick={() =>
                    updateParts({minute: parsed.minute === 59 ? 0 : parsed.minute + 1})
                  }
                  className="h-6 w-6 rounded-md bg-[#F1F0F6] dark:bg-[#1E1A33] text-xs font-bold text-[#4E5D6C] dark:text-[#C5C0DD]"
                >
                  +
                </button>
              </div>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {MINUTE_STEPS.map((min) => {
                const active = parsed.minute === min;
                return (
                  <button
                    key={min}
                    type="button"
                    onClick={() => updateParts({minute: min})}
                    className={`min-h-[30px] rounded-lg text-[11px] font-semibold tabular-nums ${
                      active
                        ? 'bg-[#D6D6FF] text-[#34364A] ring-1 ring-[#5F5296]/30 dark:bg-[#312659] dark:text-[#EDE7FF]'
                        : 'bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#C5C0DD] hover:bg-[#EFEBFD] dark:hover:bg-[#1E1A33]'
                    }`}
                  >
                    :{String(min).padStart(2, '0')}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpenState(false)}
            className="btn-primary w-full min-h-[36px] rounded-xl text-xs font-semibold"
          >
            Done · {displayLabel}
          </button>
        </div>
      </FloatingPopover>
    </>
  );
};
