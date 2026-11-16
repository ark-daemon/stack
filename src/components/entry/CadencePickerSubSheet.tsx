import React from 'react';
import { Check } from 'lucide-react';
import { type RecurrenceCadence } from '../../db';
import { RECURRENCE_CADENCE_OPTIONS } from '../../domain/entryConfig';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { cn } from '../../lib/utils';

interface CadencePickerSubSheetProps {
  isOpen: boolean;
  selectedCadence: RecurrenceCadence;
  onSelect: (cadence: RecurrenceCadence) => void;
  onClose: () => void;
}

export const CadencePickerSubSheet: React.FC<CadencePickerSubSheetProps> = ({
  isOpen,
  selectedCadence,
  onSelect,
  onClose,
}) => {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md rounded-2xl p-5 bg-card border-border">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-center">
            Cadence
          </DialogTitle>
          <DialogDescription className="sr-only">
            Choose recurring payment frequency
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2 mt-2">
          {RECURRENCE_CADENCE_OPTIONS.map((opt) => {
            const active = selectedCadence === opt.id;
            return (
              <Button
                key={opt.id}
                type="button"
                variant="ghost"
                onClick={() => {
                  onSelect(opt.id);
                  onClose();
                }}
                className={cn(
                  'w-full h-auto min-h-[48px] px-4 py-2.5 rounded-2xl border justify-between gap-2 text-left font-normal',
                  active
                    ? 'bg-accent border-primary/40 hover:bg-accent'
                    : 'bg-muted/60 hover:bg-muted border-border/70'
                )}
              >
                <div>
                  <div className="text-sm font-medium text-foreground">
                    {opt.label}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {opt.hint}
                  </div>
                </div>
                {active && (
                  <span className="size-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                    <Check className="size-3 stroke-[2.75]" />
                  </span>
                )}
              </Button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
};
