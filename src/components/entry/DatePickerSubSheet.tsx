import React, { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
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
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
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

  const today = new Date();
  const yesterday = subDays(today, 1);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md rounded-2xl p-5 bg-card border-border">
        <DialogHeader className="pr-8">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-base font-bold">Date</DialogTitle>
            <Button
              type="button"
              size="sm"
              aria-label="Confirm selected date"
              onClick={() => {
                const now = new Date();
                const finalIso = isSameDay(draftDate, now)
                  ? now.toISOString()
                  : toNoonIso(draftDate);
                onSelect(finalIso);
                onClose();
              }}
              className="rounded-full gap-1.5"
            >
              <Check className="size-4 stroke-[2.5]" />
              <span>Apply</span>
            </Button>
          </div>
          <DialogDescription className="sr-only">
            Pick the transaction date
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2 mt-2">
          {[
            { label: 'Today', date: today },
            { label: 'Yesterday', date: yesterday },
          ].map((preset) => {
            const active = isSameDay(draftDate, preset.date);
            return (
              <Button
                key={preset.label}
                type="button"
                variant={active ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => {
                  setDraftDate(preset.date);
                  setCursorMonth(startOfMonth(preset.date));
                }}
                className={cn(
                  'rounded-full text-xs font-semibold',
                  active && 'bg-accent text-accent-foreground border-primary/35'
                )}
              >
                {preset.label}
              </Button>
            );
          })}
        </div>

        <div className="flex items-center justify-between mt-3 px-1">
          <span className="font-headline text-sm font-bold">
            {format(cursorMonth, 'MMMM yyyy')}
          </span>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Previous month"
              onClick={() => setCursorMonth((m) => subMonths(m, 1))}
              className="rounded-full text-primary"
            >
              <ChevronLeft className="size-4.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Next month"
              onClick={() => setCursorMonth((m) => addMonths(m, 1))}
              className="rounded-full text-primary"
            >
              <ChevronRight className="size-4.5" />
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 mt-1 text-center">
          {WEEKDAYS.map((wd) => (
            <div
              key={wd}
              className="text-[10px] font-semibold tracking-wider text-muted-foreground py-1"
            >
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {Array.from({ length: daysGrid.leadingEmpty }).map((_, idx) => (
            <div key={`empty-${idx}`} className="h-9" />
          ))}
          {daysGrid.days.map((day) => {
            const isSelected = isSameDay(day, draftDate);
            const isDayToday = isSameDay(day, today);
            return (
              <Button
                key={day.toISOString()}
                type="button"
                variant={isSelected ? 'default' : 'ghost'}
                size="icon-sm"
                onClick={() => setDraftDate(day)}
                className={cn(
                  'size-9 mx-auto rounded-full tabular-nums',
                  !isSelected && isDayToday && 'bg-accent text-primary font-bold'
                )}
              >
                {format(day, 'd')}
              </Button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
};
