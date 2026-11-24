import React from 'react';
import {
  Bitcoin,
  ChevronRight,
  CreditCard,
  Globe,
  Landmark,
  Shield,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Button as SdkButton } from '@ui-sdk/react/button';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import {
  MODULES,
  type ModuleId,
  type ModuleItemCounts,
} from '../domain/modules';
import { cn } from '../lib/utils';

const MODULE_ICONS: Record<ModuleId, React.ComponentType<{ className?: string }>> = {
  creditCards: CreditCard,
  loans: Landmark,
  insurance: Shield,
  stocks: TrendingUp,
  crypto: Bitcoin,
  forex: Globe,
  goals: Target,
  shared: Users,
};

interface TrackMoreDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  counts: ModuleItemCounts;
  hiddenModules: readonly ModuleId[];
  onToggleHidden: (id: ModuleId, hidden: boolean) => void;
  onOpenModule: (id: ModuleId, startAdd: boolean) => void;
}

export const TrackMoreDialog: React.FC<TrackMoreDialogProps> = ({
  open,
  onOpenChange,
  counts,
  hiddenModules,
  onToggleHidden,
  onOpenModule,
}) => {
  const hiddenSet = new Set(hiddenModules);
  const activeCount = MODULES.filter(
    (m) => counts[m.id] > 0 && !hiddenSet.has(m.id)
  ).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl rounded-xl bg-[var(--bg-surface)] border-[var(--border-subtle)] p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center justify-between gap-3 pr-6">
            <DialogTitle className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              Track more
            </DialogTitle>
            <span className="tabular-nums font-medium text-xs px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              {activeCount} of {MODULES.length} active
            </span>
          </div>
          <DialogDescription className="text-xs text-[var(--text-muted)] pt-1">
            Only modules with items appear in your navigation bar. Add your first
            item to turn one on, or hide any wing anytime.
          </DialogDescription>
        </DialogHeader>

        <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[70dvh] overflow-y-auto">
          {MODULES.map((mod) => {
            const Icon = MODULE_ICONS[mod.id];
            const count = counts[mod.id] ?? 0;
            const isHidden = hiddenSet.has(mod.id);
            const hasItems = count > 0;
            const isActive = hasItems && !isHidden;

            return (
              <div
                key={mod.id}
                className={cn(
                  'rounded-lg border p-3.5 flex flex-col justify-between gap-3 transition-colors',
                  isActive
                    ? 'border-[var(--brand-soft)] bg-[var(--brand-tint)]/60'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                )}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={cn(
                        'size-8 rounded-md flex items-center justify-center shrink-0 border',
                        isActive
                          ? 'bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] border-transparent'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {mod.label}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                        {mod.description}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  {hasItems ? (
                    <>
                      <Field className="w-auto! flex-row! items-center gap-2">
                        <Switch
                          checked={!isHidden}
                          onCheckedChange={(checked) =>
                            onToggleHidden(mod.id, !checked)
                          }
                        >
                          <SwitchThumb />
                        </Switch>
                        <FieldLabel className="text-xs font-medium text-[var(--text-secondary)] cursor-pointer">
                          {isHidden
                            ? `Hidden ${mod.label}`
                            : `Show ${mod.label} (${count})`}
                        </FieldLabel>
                      </Field>

                      <SdkButton
                        type="button"
                        onClick={() => {
                          onOpenChange(false);
                          onOpenModule(mod.id, false);
                        }}
                        className="h-7 px-2.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] inline-flex items-center gap-1"
                      >
                        <span>Open {mod.label}</span>
                        <ChevronRight className="size-3.5" aria-hidden="true" />
                      </SdkButton>
                    </>
                  ) : (
                    <>
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">
                        Dormant
                      </span>
                      <SdkButton
                        type="button"
                        onClick={() => {
                          onOpenChange(false);
                          onOpenModule(mod.id, true);
                        }}
                        className="h-7 px-2.5 rounded-md bg-[var(--text-primary)] text-[var(--bg-surface)] text-xs font-semibold hover:opacity-90 inline-flex items-center gap-1"
                      >
                        <span>{mod.firstItemHint}</span>
                        <ChevronRight className="size-3.5" aria-hidden="true" />
                      </SdkButton>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
};
