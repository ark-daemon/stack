import React, { useState, useMemo } from 'react';
import {
  Search as SearchIcon,
  Trash2 as TrashIcon,
  ArrowUpRight as ArrowUpIcon,
  ArrowDownLeft as ArrowDownIcon,
  ArrowRightLeft as ArrowRightLeftIcon,
  Layers as LayersIcon,
  X as XIcon,
} from 'lucide-react';
import {
  isToday,
  isYesterday,
  isThisWeek,
  isThisMonth,
  format,
  parseISO,
} from 'date-fns';
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@ui-sdk/react/alert-dialog';
import { Button } from '@ui-sdk/react/button';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import {
  type Transaction,
  type Account,
  type CurrencyCode,
} from '../db';
import { reverseTransaction } from '../domain/ledger';
import {
  isPartnerTransactionAttribution,
  useHousehold,
} from '../hooks/useHousehold';
import { convertCurrency } from '../services/fx';
import { cn, formatCurrency } from '../lib/utils';
import { SegmentedControl } from './SegmentedControl';

interface LedgerFeedProps {
  transactions: Transaction[];
  accounts: Account[];
  displayCurrency: CurrencyCode;
  usdToPhp: number;
  compact?: boolean;
  onOpenManualModal: () => void;
  selectedAccountId?: string | null;
  onSelectAccount?: (accountId: string | null) => void;
}

const TIME_ITEMS: { value: 'all' | 'week' | 'month'; label: string }[] = [
  { value: 'all', label: 'All Dates' },
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
];

export const LedgerFeed: React.FC<LedgerFeedProps> = ({
  transactions,
  accounts,
  displayCurrency,
  usdToPhp,
  compact = false,
  onOpenManualModal,
  selectedAccountId: externalSelectedAccountId,
  onSelectAccount,
}) => {
  const household = useHousehold();
  const [search, setSearch] = useState('');
  const [selectedType, setSelectedType] = useState<
    'all' | 'expense' | 'income' | 'transfer'
  >('all');
  const [internalAccountId, setInternalAccountId] = useState<string>('all');
  const [timeFilter, setTimeFilter] = useState<'all' | 'week' | 'month'>('all');

  const effectiveAccountId =
    externalSelectedAccountId !== undefined
      ? externalSelectedAccountId || 'all'
      : internalAccountId;

  const handleAccountFilterChange = (val: string) => {
    setInternalAccountId(val);
    onSelectAccount?.(val === 'all' ? null : val);
  };

  const accountMap = useMemo(() => {
    const map = new Map<string, Account>();
    accounts.forEach((a) => map.set(a.id, a));
    return map;
  }, [accounts]);

  const topAccounts = useMemo(
    () => accounts.filter((a) => !a.isPocket),
    [accounts]
  );

  const accountItems = useMemo(
    () => [
      { value: 'all', label: 'All Accounts' },
      ...topAccounts.map((a) => ({ value: a.id, label: a.name })),
    ],
    [topAccounts]
  );

  const timeItems = useMemo(() => TIME_ITEMS, []);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (selectedType !== 'all' && tx.type !== selectedType) return false;

      if (effectiveAccountId !== 'all') {
        const pocketIds = new Set(
          accounts
            .filter((a) => a.parentAccountId === effectiveAccountId)
            .map((a) => a.id)
        );
        const matchesSource =
          tx.sourceAccountId === effectiveAccountId ||
          pocketIds.has(tx.sourceAccountId);
        const matchesTarget =
          tx.targetAccountId === effectiveAccountId ||
          (tx.targetAccountId ? pocketIds.has(tx.targetAccountId) : false);
        if (!matchesSource && !matchesTarget) {
          return false;
        }
      }

      if (timeFilter !== 'all') {
        const txDate = parseISO(tx.date);
        if (timeFilter === 'week' && !isThisWeek(txDate, { weekStartsOn: 1 })) {
          return false;
        }
        if (timeFilter === 'month' && !isThisMonth(txDate)) return false;
      }

      if (search.trim()) {
        const q = search.toLowerCase();
        const tagQuery = q.replace(/^#/, '');
        const noteMatch = tx.note?.toLowerCase().includes(q);
        const catMatch = tx.category.toLowerCase().includes(q);
        const tagMatch = tx.tags?.some((t) =>
          t.toLowerCase().includes(tagQuery)
        );
        const srcAcc = accountMap.get(tx.sourceAccountId);
        const dstAcc = tx.targetAccountId
          ? accountMap.get(tx.targetAccountId)
          : null;
        const accMatch =
          srcAcc?.name.toLowerCase().includes(q) ||
          dstAcc?.name.toLowerCase().includes(q);
        if (!noteMatch && !catMatch && !accMatch && !tagMatch) return false;
      }

      return true;
    });
  }, [
    transactions,
    accounts,
    selectedType,
    effectiveAccountId,
    timeFilter,
    search,
    accountMap,
  ]);

  const groupedSections = useMemo(() => {
    const groups: { title: string; items: Transaction[]; dailyNet: number }[] =
      [];
    const groupMap = new Map<string, Transaction[]>();

    filteredTransactions.forEach((tx) => {
      const date = parseISO(tx.date);
      let groupKey: string;

      if (isToday(date)) {
        groupKey = 'Today';
      } else if (isYesterday(date)) {
        groupKey = 'Yesterday';
      } else if (isThisWeek(date, { weekStartsOn: 1 })) {
        groupKey = 'Earlier this week';
      } else if (isThisMonth(date)) {
        groupKey = 'Earlier this month';
      } else {
        groupKey = format(date, 'MMMM yyyy');
      }

      const existing = groupMap.get(groupKey) || [];
      existing.push(tx);
      groupMap.set(groupKey, existing);
    });

    groupMap.forEach((items, title) => {
      const dailyNet = items.reduce((sum, item) => {
        const amtDisp = convertCurrency(
          item.amount,
          item.currency,
          displayCurrency,
          usdToPhp
        );
        if (item.type === 'income') return sum + amtDisp;
        if (item.type === 'expense') return sum - amtDisp;
        return sum;
      }, 0);

      groups.push({ title, items, dailyNet });
    });

    return groups;
  }, [filteredTransactions, displayCurrency, usdToPhp]);

  const handleDelete = async (txId: string) => {
    await reverseTransaction(txId);
  };

  const activeAccountFilter =
    effectiveAccountId !== 'all' ? accountMap.get(effectiveAccountId) : null;

  return (
    <div className="space-y-4">
      {!compact && (
        <div className="apple-glass-card p-3.5 shadow-sm space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <Field className="flex-1 min-w-0">
              <FieldLabel className="sr-only">Search transactions</FieldLabel>
              <div className="relative flex items-center bg-[var(--bg-elevated)] rounded-[12px] border border-[var(--border-subtle)] focus-within:border-[var(--brand-primary)] transition-colors">
                <SearchIcon
                  className="size-4 text-[var(--text-muted)] ml-3 shrink-0 pointer-events-none"
                  aria-hidden="true"
                />
                <Input
                  type="text"
                  value={search}
                  onValueChange={(v) => setSearch(v)}
                  placeholder="Search ledger by note, category, or bank..."
                  className="h-auto w-full py-2 px-2.5 bg-transparent border-0 shadow-none text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
              </div>
            </Field>

            <Field className="w-full sm:w-40 shrink-0">
              <FieldLabel className="sr-only">Time range</FieldLabel>
              <Select
                value={timeFilter}
                onValueChange={(v) =>
                  v && setTimeFilter(v as 'all' | 'week' | 'month')
                }
                items={timeItems}
              >
                <SelectTrigger className="w-full h-9 px-2.5 rounded-[12px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {timeItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      <SelectItemIndicator />
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              value={selectedType}
              onChange={setSelectedType}
              ariaLabel="Transaction type filter"
              className="flex-1 min-w-[260px]"
              itemClassName="font-caption-1 font-semibold px-2 sm:px-3 whitespace-nowrap"
              options={[
                { value: 'all', label: 'All' },
                { value: 'expense', label: 'Expenses' },
                { value: 'income', label: 'Income' },
                { value: 'transfer', label: 'Transfers' },
              ]}
            />

            <Field className="w-full sm:w-44 shrink-0">
              <FieldLabel className="sr-only">Filter by account</FieldLabel>
              <Select
                value={effectiveAccountId}
                onValueChange={(v) => v && handleAccountFilterChange(v)}
                items={accountItems}
              >
                <SelectTrigger className="w-full h-9 px-2.5 rounded-[12px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {accountItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      <SelectItemIndicator />
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          {activeAccountFilter && (
            <div className="flex items-center justify-between gap-2 pt-1 text-xs">
              <span className="text-[var(--text-secondary)]">
                Showing activity for{' '}
                <strong className="text-[var(--text-primary)]">
                  {activeAccountFilter.name}
                </strong>
              </span>
              <Button
                type="button"
                onClick={() => handleAccountFilterChange('all')}
                className="btn-auto h-auto px-2.5 py-1 rounded-full bg-[var(--brand-tint)] text-[var(--brand-primary)] font-semibold border-0 flex items-center gap-1 text-xs"
              >
                <XIcon className="size-3" aria-hidden="true" />
                <span>Clear account filter</span>
              </Button>
            </div>
          )}
        </div>
      )}

      {groupedSections.length === 0 ? (
        <div className="apple-glass-card py-12 px-4 text-center space-y-3">
          <div className="mx-auto size-12 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)]">
            <LayersIcon className="size-6" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              No transactions found
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {search
                ? 'Try clearing your search filters or check another date range.'
                : 'Type in the quick entry bar above or tap New Transaction to log your first expense.'}
            </p>
          </div>
          <Button
            type="button"
            onClick={onOpenManualModal}
            className="btn-auto h-auto px-4 py-2 rounded-xl bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] text-xs font-semibold border-0 hover:opacity-90"
          >
            Log first transaction
          </Button>
        </div>
      ) : (
        groupedSections.map((group) => (
          <div key={group.title} className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h4 className="font-footnote font-semibold text-[var(--text-muted)]">
                {group.title}
              </h4>
              <span
                className={cn(
                  'font-footnote font-semibold tabular-nums',
                  group.dailyNet > 0
                    ? 'text-[var(--income-emerald)] dark:text-emerald-400'
                    : group.dailyNet < 0
                    ? 'text-[var(--debt-rose)] dark:text-rose-400'
                    : 'text-[var(--text-muted)]'
                )}
              >
                Net:{' '}
                {group.dailyNet >= 0 && group.dailyNet !== 0 ? '+' : ''}
                {formatCurrency(group.dailyNet, displayCurrency)}
              </span>
            </div>

            <div className="apple-glass-card overflow-hidden divide-y divide-[var(--border-subtle)]">
              {group.items.map((tx) => {
                const srcAccount = accountMap.get(tx.sourceAccountId);
                const targetAccount = tx.targetAccountId
                  ? accountMap.get(tx.targetAccountId)
                  : null;
                const dispAmount = convertCurrency(
                  tx.amount,
                  tx.currency,
                  displayCurrency,
                  usdToPhp
                );
                const txDate = parseISO(tx.date);
                const rowDeleteLabel = `Delete ${tx.note || tx.category} (${tx.id.slice(-4)}) transaction`;

                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--bg-elevated)]/60 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={cn(
                          'size-9 rounded-xl flex items-center justify-center shrink-0 border',
                          tx.type === 'expense' &&
                            'bg-[var(--debt-rose-bg)] text-[var(--debt-rose)] dark:text-rose-400 border-[var(--debt-rose)]/15',
                          tx.type === 'income' &&
                            'bg-[var(--income-emerald-tint)] text-[var(--income-emerald)] dark:text-emerald-400 border-[var(--income-emerald)]/15',
                          tx.type === 'transfer' &&
                            'bg-[var(--accent-blue-tint)] text-[var(--accent-blue)] dark:text-sky-400 border-[var(--accent-blue)]/15'
                        )}
                      >
                        {tx.type === 'expense' ? (
                          <ArrowUpIcon className="size-4.5" strokeWidth={2.2} />
                        ) : tx.type === 'income' ? (
                          <ArrowDownIcon className="size-4.5" strokeWidth={2.2} />
                        ) : (
                          <ArrowRightLeftIcon className="size-4.5" strokeWidth={2.2} />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-subheadline font-semibold text-[var(--text-primary)] truncate">
                            {tx.note || tx.category}
                          </span>
                          <span className="font-caption-2 font-medium px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)] shrink-0">
                            {tx.category}
                          </span>
                        </div>
                        <div className="font-footnote text-[var(--text-muted)] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
                          <span className="truncate max-w-[160px] sm:max-w-none">
                            {tx.type === 'transfer'
                              ? `${srcAccount?.name || 'Account'} → ${targetAccount?.name || 'Account'}`
                              : srcAccount?.name || 'Account'}
                          </span>
                          <span>•</span>
                          <span>{format(txDate, 'h:mm a')}</span>
                          {tx.createdBy && (
                            <>
                              <span>•</span>
                              <span
                                className={cn(
                                  'font-medium px-1.5 py-0.5 rounded-full text-xs whitespace-nowrap',
                                  isPartnerTransactionAttribution(tx, household)
                                    ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                                )}
                              >
                                by {tx.createdBy}
                              </span>
                            </>
                          )}
                          {tx.tags &&
                            tx.tags.length > 0 &&
                            tx.tags.map((tag) => (
                              <span
                                key={tag}
                                className="font-medium px-1.5 py-0.5 rounded-full text-xs bg-[var(--brand-tint)] text-[var(--brand-primary)] whitespace-nowrap"
                              >
                                #{tag}
                              </span>
                            ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right">
                        <div
                          className={cn(
                            'text-sm font-bold tabular-nums',
                            tx.type === 'expense' && 'text-[var(--debt-rose)] dark:text-rose-400',
                            tx.type === 'income' && 'text-[var(--income-emerald)] dark:text-emerald-400',
                            tx.type === 'transfer' && 'text-[var(--accent-blue)] dark:text-sky-400'
                          )}
                        >
                          {tx.type === 'expense'
                            ? '-'
                            : tx.type === 'income'
                            ? '+'
                            : ''}
                          {formatCurrency(dispAmount, displayCurrency)}
                        </div>
                        {tx.currency !== displayCurrency && (
                          <div className="text-xs text-[var(--text-muted)] tabular-nums">
                            {formatCurrency(tx.amount, tx.currency)}
                          </div>
                        )}
                        {tx.type === 'transfer' &&
                          tx.targetAmount !== undefined &&
                          targetAccount &&
                          srcAccount?.currency !== targetAccount.currency && (
                            <div className="text-xs text-[var(--text-muted)] tabular-nums">
                              → {formatCurrency(tx.targetAmount, targetAccount.currency)}
                            </div>
                          )}
                      </div>

                      <AlertDialog>
                        <AlertDialogTrigger
                          aria-label={rowDeleteLabel}
                          className="size-8 rounded-lg text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center bg-transparent border-0"
                          title="Delete and reverse balance change"
                        >
                          <TrashIcon className="size-4" aria-hidden="true" />
                        </AlertDialogTrigger>
                        <AlertDialogBackdrop />
                        <AlertDialogContent className="p-5 max-w-sm">
                          <AlertDialogTitle>Delete this entry?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Removes &ldquo;{tx.note || tx.category}&rdquo; and reverses its balance change.
                          </AlertDialogDescription>
                          <div className="mt-4 flex justify-end gap-2">
                            <AlertDialogClose className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)]">
                              Cancel
                            </AlertDialogClose>
                            <AlertDialogClose
                              value="confirm"
                              data-agent-confirm="Deletes this transaction and reverses its balance impact"
                              action={() => handleDelete(tx.id)}
                              className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold border-0"
                            >
                              Confirm removal
                            </AlertDialogClose>
                          </div>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
};
