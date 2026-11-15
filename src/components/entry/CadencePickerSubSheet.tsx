import React from 'react';
import { Check, X } from 'lucide-react';
import { type RecurrenceCadence } from '../../db';
import { RECURRENCE_CADENCE_OPTIONS } from '../../domain/entryConfig';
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
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 emil-modal-backdrop"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose recurring cadence"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-[28px] sm:rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 shadow-2xl pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] emil-sub-sheet"
      >
        <div className="w-10 h-1 rounded-full bg-neutral-400/40 dark:bg-white/25 mx-auto mb-3 sm:hidden" />

        <div className="relative flex items-center justify-center min-h-[40px] mb-4">
          <button
            type="button"
            aria-label="Close cadence picker"
            onClick={onClose}
            className="absolute left-0 size-10 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] touch-manipulation active:scale-[0.95]"
          >
            <X className="size-4.5" />
          </button>
          <h3 className="font-headline text-base font-bold text-[var(--text-primary)]">
            Cadence
          </h3>
        </div>

        <div className="space-y-2">
          {RECURRENCE_CADENCE_OPTIONS.map((opt) => {
            const active = selectedCadence === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onSelect(opt.id);
                  onClose();
                }}
                className={cn(
                  'w-full min-h-[48px] px-4 py-2.5 rounded-2xl border flex items-center justify-between gap-2 text-left touch-manipulation transition-transform duration-140 active:scale-[0.98]',
                  active
                    ? 'bg-[#007AFF]/12 dark:bg-[#0A84FF]/16 border-[#007AFF]/40'
                    : 'bg-[var(--bg-elevated)]/70 hover:bg-[var(--bg-elevated)] border-[var(--border-subtle)]/70'
                )}
              >
                <div>
                  <div className="text-sm font-medium text-[var(--text-primary)]">
                    {opt.label}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {opt.hint}
                  </div>
                </div>
                {active && (
                  <span className="size-5 rounded-full bg-[#007AFF] dark:bg-[#0A84FF] text-white flex items-center justify-center shrink-0">
                    <Check className="size-3 stroke-[2.75]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
