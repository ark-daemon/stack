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
import { deleteTransactionWithReversal } from '../db/seed';
import { convertCurrency } from '../services/fx';
import { EXPENSE_CATEGORIES } from '../services/parser';
import { cn, formatCurrency } from '../lib/utils';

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

      // Search query
      if (search.trim()) {
        const q = search.toLowerCase();
        const noteMatch = tx.note?.toLowerCase().includes(q);
        const catMatch = tx.category.toLowerCase().includes(q);
        const srcAcc = accountMap.get(tx.sourceAccountId);
        const dstAcc = tx.targetAccountId
          ? accountMap.get(tx.targetAccountId)
          : null;
        const accMatch =
          srcAcc?.name.toLowerCase().includes(q) ||
          dstAcc?.name.toLowerCase().includes(q);
        if (!noteMatch && !catMatch && !accMatch) return false;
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
    await deleteTransactionWithReversal(txId);
  };

  return (
    <div className="space-y-3.5">
      {/* Top Filter and Search Strip */}
      <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3.5 space-y-3 shadow-xs">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <SearchIcon className="absolute left-3 top-2.5 size-4 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ledger by note, category, or bank..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-[var(--bg-base)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#6366F1]"
            />
          </div>

          {/* Time range selector */}
          <select
            value={timeFilter}
            onChange={(e) =>
              setTimeFilter(e.target.value as 'all' | 'week' | 'month')
            }
            className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-base)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] focus:outline-none"
          >
            <option value="all">All Dates</option>
            <option value="week">This Week</option>
            <option value="month">This Month</option>
          </select>
        </div>

        {/* Type Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedType('all')}
            className={cn(
              'px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors',
              selectedType === 'all'
                ? 'bg-[#6366F1] text-white border-[#6366F1]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
            )}
          >
            All Types
          </button>
          <button
            type="button"
            onClick={() => setSelectedType('expense')}
            className={cn(
              'px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors',
              selectedType === 'expense'
                ? 'bg-rose-500 text-white border-rose-500'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
            )}
          >
            Expenses
          </button>
          <button
            type="button"
            onClick={() => setSelectedType('income')}
            className={cn(
              'px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors',
              selectedType === 'income'
                ? 'bg-emerald-500 text-white border-emerald-500'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
            )}
          >
            Income
          </button>
          <button
            type="button"
            onClick={() => setSelectedType('transfer')}
            className={cn(
              'px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors',
              selectedType === 'transfer'
                ? 'bg-sky-500 text-white border-sky-500'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
            )}
          >
            Transfers
          </button>

          {/* Account Filter Dropdown */}
          <select
            value={selectedAccountId}
            onChange={(e) => setSelectedAccountId(e.target.value)}
            className="px-2 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] focus:outline-none shrink-0"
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#6366F1] text-xs font-semibold text-white transition-transform duration-150 active:scale-95"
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

            {/* Transaction Items */}
            <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden shadow-xs">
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
                    className="p-3 sm:px-4 flex items-center justify-between gap-3 hover:bg-[var(--bg-elevated)]/50 transition-colors"
                  >
                    {/* Icon + Category & Notes */}
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={cn(
                          'size-8.5 rounded-xl flex items-center justify-center shrink-0',
                          tx.type === 'expense' &&
                            'bg-rose-500/15 text-rose-400',
                          tx.type === 'income' &&
                            'bg-emerald-500/15 text-emerald-400',
                          tx.type === 'transfer' &&
                            'bg-sky-500/15 text-sky-400'
                        )}
                      >
                        {tx.type === 'expense' ? (
                          <ArrowUpIcon className="size-4" />
                        ) : tx.type === 'income' ? (
                          <ArrowDownIcon className="size-4" />
                        ) : (
                          <ArrowRightLeftIcon className="size-4" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {tx.note || tx.category}
                          </span>
                          <span className="text-[10px] font-medium px-1.5 py-0.2 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)] shrink-0">
                            {tx.category}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate flex items-center gap-1 mt-0.5">
                          <span>
                            {tx.type === 'transfer'
                              ? `${srcAccount?.name || 'Account'} → ${targetAccount?.name || 'Account'}`
                              : srcAccount?.name || 'Account'}
                          </span>
                          <span>•</span>
                          <span>{format(txDate, 'h:mm a')}</span>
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
                        className="size-7 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center transition-colors active:scale-95"
                        title="Delete and reverse balance change"
                      >
                        <TrashIcon className="size-3.5" />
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
