import React, { useMemo, useState } from 'react';
import {
  format,
  isSameMonth,
  parseISO,
  startOfMonth,
  subMonths,
} from 'date-fns';
import {
  ArrowLeftRight,
  BarChart3,
  CalendarClock,
  Hash,
  Percent,
  PieChart,
  Store,
  TrendingUp,
} from 'lucide-react';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import {
  type Account,
  type CurrencyCode,
  type RecurringBill,
  type Transaction,
} from '../db';
import { convertCurrency } from '../services/fx';
import { SegmentedControl } from './SegmentedControl';
import { Badge } from './ui/badge';
import { Card, CardContent } from './ui/card';
import { formatCurrency } from '../lib/utils';

interface InsightsAnalyticsViewProps {
  transactions: Transaction[];
  accounts: Account[];
  recurring?: RecurringBill[];
  displayCurrency: CurrencyCode;
  usdToPhp: number;
}

const SLICE_PALETTE = [
  '#9A5B0C',
  '#2F5D8A',
  '#15803D',
  '#64748B',
  '#B87314',
  '#B44C4C',
];

export const InsightsAnalyticsView: React.FC<InsightsAnalyticsViewProps> = ({
  transactions,
  accounts,
  recurring = [],
  displayCurrency,
  usdToPhp,
}) => {
  const [range, setRange] = useState<'month' | '3m' | '6m' | '1y'>('6m');
  const [scope, setScope] = useState<'all' | 'personal' | 'shared'>('all');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('all');

  const accountMap = useMemo(() => {
    const map = new Map<string, Account>();
    accounts.forEach((a) => map.set(a.id, a));
    return map;
  }, [accounts]);

  const accountFilterItems = useMemo(
    () => [
      { value: 'all', label: 'All Accounts' },
      ...accounts
        .filter((a) => !a.isPocket)
        .map((a) => ({ value: a.id, label: a.name })),
    ],
    [accounts]
  );

  const monthCount = range === 'month' ? 1 : range === '3m' ? 3 : range === '1y' ? 12 : 6;

  const scopedTx = useMemo(() => {
    const now = new Date();
    const earliest = startOfMonth(subMonths(now, monthCount - 1));
    return transactions.filter((tx) => {
      const d = parseISO(tx.date);
      if (Number.isNaN(d.getTime()) || d < earliest) return false;
      if (
        selectedAccountId !== 'all' &&
        tx.sourceAccountId !== selectedAccountId &&
        tx.targetAccountId !== selectedAccountId
      ) {
        return false;
      }
      if (scope === 'all') return true;
      const src = accountMap.get(tx.sourceAccountId);
      const isShared = Boolean(src?.isShared);
      return scope === 'shared' ? isShared : !isShared;
    });
  }, [transactions, monthCount, scope, selectedAccountId, accountMap]);

  const metrics = useMemo(() => {
    let income = 0;
    let expense = 0;
    const byCategory = new Map<string, number>();
    const byMerchant = new Map<string, number>();
    const byTag = new Map<string, { amount: number; count: number }>();

    scopedTx.forEach((tx) => {
      const amt = convertCurrency(
        tx.amount,
        tx.currency,
        displayCurrency,
        usdToPhp
      );
      if (tx.type === 'income') {
        income += amt;
      } else if (tx.type === 'expense') {
        expense += amt;
        byCategory.set(tx.category, (byCategory.get(tx.category) || 0) + amt);
        const merchant = (tx.note || tx.category).trim();
        byMerchant.set(merchant, (byMerchant.get(merchant) || 0) + amt);
        (tx.tags || []).forEach((t) => {
          const prev = byTag.get(t) || { amount: 0, count: 0 };
          byTag.set(t, { amount: prev.amount + amt, count: prev.count + 1 });
        });
      }
    });

    const net = income - expense;
    const savingsRate =
      income > 0 ? Math.max(-100, Math.round((net / income) * 100)) : 0;

    const categoryRows = Array.from(byCategory.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, amount], idx) => ({
        name,
        amount,
        pct: expense > 0 ? Math.round((amount / expense) * 100) : 0,
        color: SLICE_PALETTE[idx % SLICE_PALETTE.length],
      }));

    const merchantRows = Array.from(byMerchant.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, amount]) => ({
        name,
        amount,
        pct: expense > 0 ? Math.round((amount / expense) * 100) : 0,
      }));

    const tagRows = Array.from(byTag.entries())
      .sort((a, b) => b[1].amount - a[1].amount)
      .slice(0, 5)
      .map(([tag, info]) => ({
        tag,
        amount: info.amount,
        count: info.count,
      }));

    const now = new Date();
    const bucketCount = Math.min(monthCount === 1 ? 6 : monthCount, 12);
    const monthlyTrend = Array.from({ length: bucketCount }, (_, i) => {
      const mDate = subMonths(startOfMonth(now), bucketCount - 1 - i);
      let mExp = 0;
      let mInc = 0;
      transactions.forEach((tx) => {
        if (
          selectedAccountId !== 'all' &&
          tx.sourceAccountId !== selectedAccountId &&
          tx.targetAccountId !== selectedAccountId
        ) {
          return;
        }
        const src = accountMap.get(tx.sourceAccountId);
        if (scope === 'personal' && src?.isShared) return;
        if (scope === 'shared' && !src?.isShared) return;

        const d = parseISO(tx.date);
        if (!Number.isNaN(d.getTime()) && isSameMonth(d, mDate)) {
          const val = convertCurrency(
            tx.amount,
            tx.currency,
            displayCurrency,
            usdToPhp
          );
          if (tx.type === 'expense') mExp += val;
          if (tx.type === 'income') mInc += val;
        }
      });
      const mNet = mInc - mExp;
      const mRate = mInc > 0 ? Math.round((mNet / mInc) * 100) : 0;
      return {
        label: format(mDate, 'MMM'),
        expense: mExp,
        income: mInc,
        net: mNet,
        savingsRate: Math.max(-50, Math.min(100, mRate)),
      };
    });

    return {
      income,
      expense,
      net,
      savingsRate,
      categoryRows,
      merchantRows,
      tagRows,
      monthlyTrend,
    };
  }, [
    scopedTx,
    transactions,
    monthCount,
    scope,
    selectedAccountId,
    accountMap,
    displayCurrency,
    usdToPhp,
  ]);

  const upcomingBills = useMemo(() => {
    return [...recurring]
      .sort(
        (a, b) =>
          parseISO(a.nextDueDate).getTime() - parseISO(b.nextDueDate).getTime()
      )
      .slice(0, 4)
      .map((bill) => {
        const acc = accountMap.get(bill.accountId);
        const converted = convertCurrency(
          bill.amount,
          acc?.currency || 'PHP',
          displayCurrency,
          usdToPhp
        );
        return { ...bill, displayAmount: converted };
      });
  }, [recurring, accountMap, displayCurrency, usdToPhp]);

  const totalRecurringMonthly = useMemo(
    () => upcomingBills.reduce((sum, b) => sum + b.displayAmount, 0),
    [upcomingBills]
  );

  // Donut geometry
  const donutPaths = useMemo(() => {
    const r = 36;
    const circumference = 2 * Math.PI * r;
    return metrics.categoryRows.reduce<
      Array<
        (typeof metrics.categoryRows)[number] & {
          strokeDasharray: string;
          strokeDashoffset: number;
          endOffset: number;
        }
      >
    >((acc, row) => {
      const startOffset = acc.length > 0 ? acc[acc.length - 1].endOffset : 0;
      const len =
        metrics.expense > 0
          ? (row.amount / metrics.expense) * circumference
          : 0;
      acc.push({
        ...row,
        strokeDasharray: `${len} ${circumference}`,
        strokeDashoffset: -startOffset,
        endOffset: startOffset + len,
      });
      return acc;
    }, []);
  }, [metrics]);

  // Line chart geometry for Spending Over Time
  const spendingLineSvg = useMemo(() => {
    const pts = metrics.monthlyTrend;
    const maxV = Math.max(1, ...pts.map((p) => p.expense));
    const width = 260;
    const height = 88;
    const coords = pts.map((p, idx) => {
      const x = pts.length === 1 ? width / 2 : (idx / (pts.length - 1)) * width;
      const y = height - 8 - (p.expense / maxV) * (height - 18);
      return { x, y, ...p };
    });
    const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
    const area =
      coords.length > 0
        ? `0,${height} ${polyline} ${coords[coords.length - 1].x},${height}`
        : '';
    return { coords, polyline, area };
  }, [metrics.monthlyTrend]);

  const maxTrendVal = Math.max(
    1,
    ...metrics.monthlyTrend.map((m) => Math.max(m.expense, m.income))
  );
  const maxAbsNet = Math.max(
    1,
    ...metrics.monthlyTrend.map((m) => Math.abs(m.net))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Insights
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Spending velocity, cash flow balance, savings rate, and tag trends.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            value={range}
            onChange={setRange}
            ariaLabel="Insights timeframe"
            itemClassName="text-xs py-1! px-2.5! font-semibold"
            options={[
              { value: 'month', label: '1M' },
              { value: '3m', label: '3M' },
              { value: '6m', label: '6M' },
              { value: '1y', label: '1Y' },
            ]}
          />
          <SegmentedControl
            value={scope}
            onChange={setScope}
            ariaLabel="Insights account scope"
            itemClassName="text-xs py-1! px-2.5! font-semibold"
            options={[
              { value: 'all', label: 'Combined' },
              { value: 'personal', label: 'Mine' },
              { value: 'shared', label: 'Shared' },
            ]}
          />
          <Field className="w-40">
            <FieldLabel className="sr-only">Filter insights by account</FieldLabel>
            <Select
              value={selectedAccountId}
              onValueChange={(v) => v && setSelectedAccountId(v)}
              items={accountFilterItems}
            >
              <SelectTrigger className="w-full h-8 px-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {accountFilterItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    <SelectItemIndicator />
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      </div>

      {/* 8-Card Insights Grid (4 rows x 2 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. Spending Over Time */}
        <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl ring-0">
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Spending Over Time
              </span>
              <TrendingUp
                className="size-4 text-[var(--brand-primary)]"
                aria-hidden="true"
              />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {formatCurrency(metrics.expense, displayCurrency)}
              </div>
              <span className="text-xs text-[var(--text-muted)]">
                Total outflows in period
              </span>
            </div>

            <div className="pt-2">
              <svg
                viewBox="0 0 260 88"
                className="w-full h-24 overflow-visible"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="stakdSpendArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--brand-primary)" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="var(--brand-primary)" stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                {spendingLineSvg.area && (
                  <polygon
                    points={spendingLineSvg.area}
                    fill="url(#stakdSpendArea)"
                  />
                )}
                {spendingLineSvg.polyline && (
                  <polyline
                    fill="none"
                    stroke="var(--brand-primary)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={spendingLineSvg.polyline}
                  />
                )}
                {spendingLineSvg.coords.map((pt) => (
                  <circle
                    key={pt.label}
                    cx={pt.x}
                    cy={pt.y}
                    r="3.5"
                    fill="var(--bg-surface)"
                    stroke="var(--brand-primary)"
                    strokeWidth="2"
                  />
                ))}
              </svg>
              <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)] pt-1">
                {metrics.monthlyTrend.map((m) => (
                  <span key={m.label}>{m.label}</span>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 2. Category Breakdown */}
        <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl ring-0">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Category Breakdown
              </span>
              <PieChart
                className="size-4 text-[var(--brand-primary)]"
                aria-hidden="true"
              />
            </div>

            {metrics.categoryRows.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                Record expenses to inspect your category split.
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-center gap-5">
                <svg
                  viewBox="0 0 100 100"
                  className="size-28 shrink-0 -rotate-90"
                  aria-hidden="true"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r="36"
                    fill="transparent"
                    stroke="var(--brand-tint)"
                    strokeWidth="14"
                  />
                  {donutPaths.map((seg) => (
                    <circle
                      key={seg.name}
                      cx="50"
                      cy="50"
                      r="36"
                      fill="transparent"
                      stroke={seg.color}
                      strokeWidth="14"
                      strokeDasharray={seg.strokeDasharray}
                      strokeDashoffset={seg.strokeDashoffset}
                    />
                  ))}
                </svg>

                <div className="flex-1 w-full space-y-1.5">
                  {metrics.categoryRows.map((row) => (
                    <div
                      key={row.name}
                      className="flex items-center justify-between text-xs gap-2"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="size-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: row.color }}
                        />
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {row.name}
                        </span>
                      </span>
                      <span className="tabular-nums font-semibold text-[var(--text-secondary)] shrink-0">
                        {row.pct}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 3. Top Merchants */}
        <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl ring-0">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Top Merchants
              </span>
              <Store
                className="size-4 text-[var(--brand-primary)]"
                aria-hidden="true"
              />
            </div>

            {metrics.merchantRows.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                No merchant outflows in this period.
              </div>
            ) : (
              <div className="space-y-3">
                {metrics.merchantRows.map((row) => (
                  <div key={row.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-[var(--text-primary)] truncate">
                        {row.name}
                      </span>
                      <span className="tabular-nums font-semibold text-[var(--text-primary)] shrink-0">
                        {formatCurrency(row.amount, displayCurrency)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--brand-tint)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--brand-primary)]"
                        style={{ width: `${Math.max(4, row.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 4. Income vs Expenses */}
        <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl ring-0">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Income vs Expenses
              </span>
              <BarChart3
                className="size-4 text-[var(--brand-primary)]"
                aria-hidden="true"
              />
            </div>

            <div className="h-32 flex items-end gap-2.5 pt-2">
              {metrics.monthlyTrend.map((m) => (
                <div
                  key={m.label}
                  className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
                >
                  <div className="w-full flex-1 flex items-end justify-center gap-1">
                    <div
                      className="w-3 rounded-t-md bg-[var(--income-emerald)] opacity-85"
                      style={{
                        height: `${Math.max(4, Math.round((m.income / maxTrendVal) * 100))}%`,
                      }}
                      title={`${m.label} income: ${formatCurrency(m.income, displayCurrency)}`}
                    />
                    <div
                      className="w-3 rounded-t-md bg-[var(--debt-rose)] opacity-80"
                      style={{
                        height: `${Math.max(4, Math.round((m.expense / maxTrendVal) * 100))}%`,
                      }}
                      title={`${m.label} expense: ${formatCurrency(m.expense, displayCurrency)}`}
                    />
                  </div>
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    {m.label}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-xs pt-2 border-t border-[var(--border-subtle)]">
              <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
                <span className="size-2 rounded-full bg-[var(--income-emerald)]" />
                Inflows:{' '}
                <strong className="text-[var(--text-primary)] tabular-nums">
                  {formatCurrency(metrics.income, displayCurrency)}
                </strong>
              </span>
              <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
                <span className="size-2 rounded-full bg-[var(--debt-rose)]" />
                Outflows:{' '}
                <strong className="text-[var(--text-primary)] tabular-nums">
                  {formatCurrency(metrics.expense, displayCurrency)}
                </strong>
              </span>
            </div>
          </CardContent>
        </Card>

        {/* 5. Net Cash Flow */}
        <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl ring-0">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Net Cash Flow
              </span>
              <ArrowLeftRight
                className="size-4 text-[var(--brand-primary)]"
                aria-hidden="true"
              />
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <div
                className={
                  metrics.net >= 0
                    ? 'text-2xl font-bold tabular-nums text-[var(--income-emerald)]'
                    : 'text-2xl font-bold tabular-nums text-[var(--debt-rose)]'
                }
              >
                {formatCurrency(metrics.net, displayCurrency, { showSign: true })}
              </div>
              <span className="text-xs text-[var(--text-muted)]">
                Net period surplus/deficit
              </span>
            </div>

            <div className="h-24 flex items-center gap-2">
              {metrics.monthlyTrend.map((m) => {
                const h = Math.max(8, Math.round((Math.abs(m.net) / maxAbsNet) * 100));
                const positive = m.net >= 0;
                return (
                  <div
                    key={m.label}
                    className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                  >
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        className={
                          positive
                            ? 'w-full max-w-[22px] rounded-t-md bg-[var(--income-emerald)] opacity-80'
                            : 'w-full max-w-[22px] rounded-t-md bg-[var(--debt-rose)] opacity-75'
                        }
                        style={{ height: `${h}%` }}
                        title={`${m.label}: ${formatCurrency(m.net, displayCurrency, { showSign: true })}`}
                      />
                    </div>
                    <span className="text-xs font-medium text-[var(--text-muted)]">
                      {m.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* 6. Savings Rate */}
        <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl ring-0">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Savings Rate
              </span>
              <Percent
                className="size-4 text-[var(--brand-primary)]"
                aria-hidden="true"
              />
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <div className="text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {metrics.savingsRate}%
              </div>
              <Badge variant="secondary" className="text-xs">
                Target benchmark: 20%
              </Badge>
            </div>

            <div className="relative pt-2 space-y-2">
              <div className="h-2.5 rounded-full bg-[var(--brand-tint)] overflow-hidden">
                <div
                  className={
                    metrics.savingsRate >= 20
                      ? 'h-full rounded-full bg-[var(--income-emerald)] transition-all'
                      : 'h-full rounded-full bg-[var(--brand-primary)] transition-all'
                  }
                  style={{
                    width: `${Math.min(100, Math.max(0, metrics.savingsRate))}%`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                {metrics.monthlyTrend.map((m) => (
                  <span key={m.label}>
                    {m.label}: {m.savingsRate}%
                  </span>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 7. Upcoming Recurring */}
        <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl ring-0">
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Upcoming Recurring
              </span>
              <CalendarClock
                className="size-4 text-[var(--brand-primary)]"
                aria-hidden="true"
              />
            </div>

            {upcomingBills.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                No scheduled recurring bills yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="text-xl font-bold tabular-nums text-[var(--text-primary)]">
                  {formatCurrency(totalRecurringMonthly, displayCurrency)}
                  <span className="text-xs font-normal text-[var(--text-muted)] ml-1.5">
                    next {upcomingBills.length} upcoming
                  </span>
                </div>
                <div className="space-y-2">
                  {upcomingBills.map((bill) => (
                    <div
                      key={bill.id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--bg-elevated)] text-xs gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--text-primary)] truncate">
                          {bill.name}
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          Due {format(parseISO(bill.nextDueDate), 'MMM d')}
                        </div>
                      </div>
                      <span className="font-bold tabular-nums text-[var(--text-primary)] shrink-0">
                        {formatCurrency(bill.displayAmount, displayCurrency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 8. Tag Leaderboard */}
        <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl ring-0">
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Tag Leaderboard
              </span>
              <Hash
                className="size-4 text-[var(--brand-primary)]"
                aria-hidden="true"
              />
            </div>

            {metrics.tagRows.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                Add #tags in Quick Entry (like #trip or #home) to rank spending
                by project.
              </div>
            ) : (
              <div className="space-y-2">
                {metrics.tagRows.map((row) => (
                  <div
                    key={row.tag}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--bg-elevated)] text-xs gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge variant="secondary" className="text-xs">
                        #{row.tag}
                      </Badge>
                      <span className="text-[var(--text-muted)]">
                        {row.count} {row.count === 1 ? 'entry' : 'entries'}
                      </span>
                    </div>
                    <span className="font-bold tabular-nums text-[var(--text-primary)] shrink-0">
                      {formatCurrency(row.amount, displayCurrency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
