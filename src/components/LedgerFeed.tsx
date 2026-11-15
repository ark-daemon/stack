import React, { useState, useMemo } from 'react';
import {
  Search as SearchIcon,
  Trash2 as TrashIcon,
  ArrowUpRight as ArrowUpIcon,
  ArrowDownLeft as ArrowDownIcon,
  ArrowRightLeft as ArrowRightLeftIcon,
  Layers as LayersIcon,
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
  type Transaction,
  type Account,
  type CurrencyCode,
} from '../db';
import { reverseTransaction } from '../domain/ledger';
import { convertCurrency } from '../services/fx';
import { EXPENSE_CATEGORIES } from '../services/parser';
import { cn, formatCurrency } from '../lib/utils';
import { SegmentedControl } from './SegmentedControl';

interface LedgerFeedProps {
  transactions: Transaction[];
  accounts: Account[];
  displayCurrency: CurrencyCode;
  usdToPhp: number;
  onOpenManualModal: () => void;
}

export const LedgerFeed: React.FC<LedgerFeedProps> = ({
  transactions,
  accounts,
  displayCurrency,
  usdToPhp,
  onOpenManualModal,
}) => {
  const [search, setSearch] = useState('');
  const [selectedType, setSelectedType] = useState<
    'all' | 'expense' | 'income' | 'transfer'
  >('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('all');
  const [timeFilter, setTimeFilter] = useState<'all' | 'week' | 'month'>('all');

  const accountMap = useMemo(() => {
    const map = new Map<string, Account>();
    accounts.forEach((a) => map.set(a.id, a));
    return map;
  }, [accounts]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      // Type filter
      if (selectedType !== 'all' && tx.type !== selectedType) return false;

      // Category filter
      if (selectedCategory !== 'all' && tx.category !== selectedCategory)
        return false;

      // Account filter
      if (
        selectedAccountId !== 'all' &&
        tx.sourceAccountId !== selectedAccountId &&
        tx.targetAccountId !== selectedAccountId
      ) {
        return false;
      }

      // Time filter
      if (timeFilter !== 'all') {
        const txDate = parseISO(tx.date);
        if (timeFilter === 'week' && !isThisWeek(txDate, { weekStartsOn: 1 }))
          return false;
        if (timeFilter === 'month' && !isThisMonth(txDate)) return false;
      }

      // Search query (matches note, category, account, or #tag)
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
    selectedType,
    selectedCategory,
    selectedAccountId,
    timeFilter,
    search,
    accountMap,
  ]);

  // Group transactions chronologically: Today, Yesterday, Earlier this week, Earlier this month, Older
  const groupedSections = useMemo(() => {
    const groups: { title: string; items: Transaction[]; dailyNet: number }[] =
      [];
    const groupMap = new Map<string, Transaction[]>();

    filteredTransactions.forEach((tx) => {
      const date = parseISO(tx.date);
      let groupKey = 'Older';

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
      // Calculate net daily cashflow in display currency
      const dailyNet = items.reduce((sum, item) => {
        const amtDisp = convertCurrency(
          item.amount,
          item.currency,
          displayCurrency,
          usdToPhp
        );
        if (item.type === 'income') return sum + amtDisp;
        if (item.type === 'expense') return sum - amtDisp;
        return sum; // Transfers are net neutral
      }, 0);

      groups.push({ title, items, dailyNet });
    });

    return groups;
  }, [filteredTransactions, displayCurrency, usdToPhp]);

  const handleDelete = async (txId: string) => {
    await reverseTransaction(txId);
  };

  return (
    <div className="space-y-3.5">
      {/* Top Filter and Search Strip */}
      <div className="apple-glass-card p-3.5 space-y-3 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 bg-[var(--bg-elevated)] rounded-[12px] border border-[var(--border-subtle)] focus-within:border-[#007AFF] dark:focus-within:border-[#0A84FF] transition-colors">
            <SearchIcon className="absolute left-3 top-2.5 size-4 text-[var(--text-muted)]" />
            <input
              type="text"
              enterKeyHint="search"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ledger by note, category, or bank..."
              className="w-full pl-9 pr-3 py-2 bg-transparent font-subheadline text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>

          {/* Time range selector */}
          <select
            value={timeFilter}
            onChange={(e) =>
              setTimeFilter(e.target.value as 'all' | 'week' | 'month')
            }
            className="px-3 py-2 rounded-[12px] bg-[var(--bg-elevated)]/80 border border-[var(--border-subtle)] font-subheadline text-xs text-[var(--text-secondary)] focus:outline-none"
          >
            <option value="all">All Dates</option>
            <option value="week">This Week</option>
            <option value="month">This Month</option>
          </select>
        </div>

        {/* Type Filter: Apple HIG Segmented Control */}
        <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center lg:items-stretch xl:items-center gap-2">
          <SegmentedControl
            value={selectedType}
            onChange={setSelectedType}
            className="w-full sm:flex-1 min-w-0"
            itemClassName="font-caption-1 font-semibold px-1.5 sm:px-2.5 whitespace-nowrap"
            options={[
              { value: 'all', label: 'All' },
              { value: 'expense', label: 'Expenses' },
              { value: 'income', label: 'Income' },
              { value: 'transfer', label: 'Transfers' },
            ]}
          />

          {/* Account Filter Dropdown */}
          <select
            value={selectedAccountId}
            onChange={(e) => setSelectedAccountId(e.target.value)}
            className="w-full sm:w-auto lg:w-full xl:w-auto px-2.5 py-2 sm:py-1.5 rounded-[10px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-caption-1 text-[var(--text-secondary)] focus:outline-none shrink-0"
          >
            <option value="all">All Accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.isPocket ? `↳ ${a.name}` : a.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Chronological Feed */}
      {groupedSections.length === 0 ? (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-8 text-center space-y-3">
          <div className="size-12 rounded-2xl bg-[var(--bg-elevated)] text-[var(--text-muted)] mx-auto flex items-center justify-center">
            <LayersIcon className="size-6" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              No transactions found
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Try adjusting your filters or log your first transaction above.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenManualModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#6366F1] text-xs font-semibold text-white transition-transform duration-160 active:scale-[0.97]"
          >
            Log Transaction
          </button>
        </div>
      ) : (
        groupedSections.map((group) => (
          <div key={group.title} className="space-y-1.5">
            {/* Group Header with Running Net Total */}
            <div className="flex items-center justify-between px-1 text-xs">
              <span className="font-bold text-[var(--text-secondary)] tracking-tight">
                {group.title}
              </span>
              <span
                className={cn(
                  'text-[11px] font-semibold tabular-nums',
                  group.dailyNet > 0
                    ? 'text-emerald-400'
                    : group.dailyNet < 0
                    ? 'text-rose-400'
                    : 'text-[var(--text-muted)]'
                )}
              >
                Net:{' '}
                {formatCurrency(group.dailyNet, displayCurrency, {
                  showSign: true,
                })}
              </span>
            </div>

            {/* Transaction Items: Apple Inset Grouped TableView */}
            <div className="apple-glass-card divide-y divide-[var(--border-subtle)] overflow-hidden">
              {group.items.map((tx) => {
                const srcAccount = accountMap.get(tx.sourceAccountId);
                const targetAccount = tx.targetAccountId
                  ? accountMap.get(tx.targetAccountId)
                  : null;
                const txDate = parseISO(tx.date);
                const dispAmount = convertCurrency(
                  tx.amount,
                  tx.currency,
                  displayCurrency,
                  usdToPhp
                );

                return (
                  <div
                    key={tx.id}
                    className="p-3 sm:px-4 flex items-center justify-between gap-3 hover:bg-[var(--bg-elevated)]/40 active:bg-[var(--bg-elevated)]/60 transition-colors"
                  >
                    {/* Icon + Category & Notes */}
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={cn(
                          'size-9 rounded-[11px] flex items-center justify-center shrink-0 border border-black/5 dark:border-white/10 shadow-2xs',
                          tx.type === 'expense' &&
                            'bg-rose-500/15 text-rose-500 dark:text-rose-400',
                          tx.type === 'income' &&
                            'bg-emerald-500/15 text-emerald-500 dark:text-emerald-400',
                          tx.type === 'transfer' &&
                            'bg-[#007AFF]/15 dark:bg-[#0A84FF]/20 text-[#007AFF] dark:text-[#0A84FF]'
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
                        <div className="flex items-center gap-1.5">
                          <span className="font-subheadline font-semibold text-[var(--text-primary)] truncate">
                            {tx.note || tx.category}
                          </span>
                          <span className="font-caption-2 font-medium px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)] shrink-0">
                            {tx.category}
                          </span>
                        </div>
                        <div className="font-footnote text-[var(--text-muted)] flex flex-wrap items-center gap-x-1 gap-y-0.5 mt-0.5">
                          <span className="truncate max-w-[140px] sm:max-w-none">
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
                                  'font-medium px-1.5 py-0.2 rounded-full text-[10px] whitespace-nowrap',
                                  tx.createdBy !== 'You'
                                    ? 'bg-sky-500/15 text-sky-400'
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
                                className="font-medium px-1.5 py-0.2 rounded-full text-[10px] bg-[#007AFF]/12 dark:bg-[#0A84FF]/15 text-[#007AFF] dark:text-[#38BDF8] whitespace-nowrap"
                              >
                                #{tag}
                              </span>
                            ))}
                        </div>
                      </div>
                    </div>

                    {/* Amount + 1-Tap Delete */}
                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right">
                        <div
                          className={cn(
                            'text-sm font-bold tabular-nums',
                            tx.type === 'expense' && 'text-rose-400',
                            tx.type === 'income' && 'text-emerald-400',
                            tx.type === 'transfer' && 'text-sky-400'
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
                          <div className="text-[10px] text-[var(--text-muted)] tabular-nums">
                            {formatCurrency(tx.amount, tx.currency)}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        aria-label={`Delete ${tx.category} transaction`}
                        onClick={() => handleDelete(tx.id)}
                        className="size-8 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center touch-manipulation transition-transform duration-160 active:scale-[0.97]"
                        title="Delete and reverse balance change"
                      >
                        <TrashIcon className="size-4" />
                      </button>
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
