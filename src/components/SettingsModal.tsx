import React from 'react';
import { X } from 'lucide-react';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog';
import { SettingsPanel, type SettingsPanelProps } from './SettingsPanel';

interface SettingsModalProps extends SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  ...panelProps
}) => {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop />
      <DialogContent className="w-full max-w-lg p-5 sm:p-6 max-h-[90dvh] overflow-y-auto space-y-5 emil-modal-sheet">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
          <div>
            <DialogTitle className="font-headline text-base font-bold text-[var(--text-primary)]">
              Settings &amp; Preferences
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--text-muted)] mt-0.5">
              stakd • 100% Local-First &amp; Private
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Close settings"
            className="size-8 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="size-4" aria-hidden="true" />
          </DialogClose>
        </div>

        <SettingsPanel {...panelProps} onActionDone={onClose} />
      </DialogContent>
    </Dialog>
  );
};
