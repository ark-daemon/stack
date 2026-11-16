import React, { useMemo, useState } from 'react';
import { CalendarClock, ShieldCheck, AlertTriangle } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import type {
  Account,
  CurrencyCode,
  OlaLoan,
  RecurringBill,
} from '../db';
import { evaluateKinsenasPlanner } from '../domain/portfolio';
import { cn, formatCurrency } from '../lib/utils';
import { SegmentedControl } from './SegmentedControl';

interface KinsenasPlannerCardProps {
  accounts: Account[];
  recurringBills: RecurringBill[];
  loans: OlaLoan[];
  displayCurrency: CurrencyCode;
  usdToPhp: number;
}

export const KinsenasPlannerCard: React.FC<KinsenasPlannerCardProps> = ({
  accounts,
  recurringBills,
  loans,
  displayCurrency,
  usdToPhp,
}) => {
  const [viewCycle, setViewCycle] = useState<'current' | 'next'>('current');

  const summary = useMemo(
    () =>
      evaluateKinsenasPlanner(
        accounts,
        recurringBills,
        loans,
        displayCurrency,
        usdToPhp
      ),
    [accounts, recurringBills, loans, displayCurrency, usdToPhp]
  );

  const isShort = summary.safeToSpendUntilPayday < 0;
  const visibleItems =
    viewCycle === 'current' ? summary.thisCycleItems : summary.nextCycleItems;
  const cutoffDateFormatted = format(
    parseISO(
      viewCycle === 'current'
        ? summary.currentCutoffDateIso
        : summary.nextCutoffDateIso
    ),
    'MMM d'
  );

  return (
    <div className="apple-glass-card p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <CalendarClock className="size-4 text-[var(--brand-primary)] shrink-0" />
          <h3 className="font-semibold text-sm text-[var(--text-primary)] truncate">
            Kinsenas Cashflow
          </h3>
        </div>
        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)] border border-[var(--brand-primary)]/20 whitespace-nowrap shrink-0 tabular-nums">
          {summary.daysRemainingInCycle}d to cutoff
        </span>
      </div>

      <div
        className={cn(
          'rounded-xl border p-3.5 space-y-1',
          isShort
            ? 'bg-rose-500/10 border-rose-500/25'
            : 'bg-emerald-500/10 border-emerald-500/25'
        )}
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold uppercase tracking-wider text-[var(--text-muted)] whitespace-nowrap">
            {isShort ? 'Short Before Payday' : 'Left Until Payday'}
          </span>
          <span className="font-medium text-[var(--text-secondary)] whitespace-nowrap truncate">
            {summary.cycleLabel.split(' (')[0]} • {format(parseISO(summary.currentCutoffDateIso), 'MMM d')}
          </span>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
          <span
            className={cn(
              'text-xl font-bold tracking-normal whitespace-nowrap',
              isShort ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
            )}
          >
            {isShort ? '-' : ''}
            {formatCurrency(
              Math.abs(summary.safeToSpendUntilPayday),
              displayCurrency
            )}
          </span>
          <span className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1 whitespace-nowrap">
            {isShort ? (
              <>
                <AlertTriangle className="size-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>Top up needed</span>
              </>
            ) : (
              <>
                <ShieldCheck className="size-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>
                  ~{formatCurrency(summary.safePerDay, displayCurrency)}/day
                </span>
              </>
            )}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--bg-base)] border border-[var(--border-subtle)] p-3 text-xs tabular-nums">
        <div className="min-w-0">
          <div className="text-xs text-[var(--text-muted)] truncate">Cash Ready</div>
          <div className="font-semibold text-[var(--text-primary)] text-xs whitespace-nowrap truncate mt-0.5">
            {formatCurrency(summary.liquidCashInBase, displayCurrency, {
              compact: true,
            })}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-xs text-[var(--text-muted)] truncate">This Cutoff</div>
          <div className="font-semibold text-rose-600 dark:text-rose-400 text-xs whitespace-nowrap truncate mt-0.5">
            -{formatCurrency(summary.dueThisCycleTotal, displayCurrency, {
              compact: true,
            })}
          </div>
        </div>
        <div className="min-w-0 text-right">
          <div className="text-xs text-[var(--text-muted)] truncate">Next Cutoff</div>
          <div className="font-semibold text-[var(--text-secondary)] text-xs whitespace-nowrap truncate mt-0.5">
            -{formatCurrency(summary.dueNextCycleTotal, displayCurrency, {
              compact: true,
            })}
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <SegmentedControl
          value={viewCycle}
          onChange={setViewCycle}
          ariaLabel="Kinsenas cutoff window"
          itemClassName="py-1.5! px-2.5! text-xs! font-semibold tabular-nums"
          options={[
            { value: 'current', label: `Due Now (${summary.thisCycleItems.length})` },
            { value: 'next', label: `Next Cutoff (${summary.nextCycleItems.length})` },
          ]}
        />

        {visibleItems.length === 0 ? (
          <div className="py-2.5 text-center text-[11px] text-[var(--text-muted)]">
            No bills or OLA dues scheduled by {cutoffDateFormatted}.
          </div>
        ) : (
          <div className="space-y-1.5">
            {visibleItems.slice(0, 4).map((item) => {
              const dueLabel = item.isOverdue
                ? `Overdue (${format(parseISO(item.dueDateIso), 'MMM d')})`
                : format(parseISO(item.dueDateIso), 'MMM d');
              return (
                <div
                  key={`${item.kind}-${item.id}`}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-base)] border border-[var(--border-subtle)] text-[11px]"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={cn(
                        'text-[9px] font-bold px-1.5 py-0.2 rounded uppercase shrink-0',
                        item.kind === 'ola'
                          ? 'bg-rose-500/15 text-rose-400'
                          : 'bg-sky-500/15 text-sky-400'
                      )}
                    >
                      {item.kind === 'ola' ? 'OLA' : 'Bill'}
                    </span>
                    <span className="font-medium text-[var(--text-primary)] truncate">
                      {item.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span
                      className={cn(
                        'text-[10px]',
                        item.isOverdue
                          ? 'text-rose-400 font-semibold'
                          : 'text-[var(--text-muted)]'
                      )}
                    >
                      {dueLabel}
                    </span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {formatCurrency(item.amountInBase, displayCurrency)}
                    </span>
                  </div>
                </div>
              );
            })}
            {visibleItems.length > 4 && (
              <div className="text-[10px] text-center text-[var(--text-muted)]">
                +{visibleItems.length - 4} more due in this window
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
