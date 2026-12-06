import React, {useId, useState} from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  BarChart3,
  Bell,
  Calendar,
  Check,
  ChevronDown,
  FileText,
  Gift,
  Home,
  Play,
  Plus,
  Repeat,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from '../../components/icons';
import {AccountLogo} from '../../components/AccountLogo';
import {CategoryIcon, StakdMark} from '../../components/CategoryIcon';
import {
  formatPeso,
  LAB_ACCOUNTS,
  LAB_BILLS,
  LAB_NET_WORTH_SERIES,
  LAB_RECEIVABLES,
  LAB_ROUTINES,
  LAB_SUMMARY,
  LAB_TRANSACTIONS,
  type LabVariantProps,
} from '../labData';

const TOP_NAV = [
  {id: 'home', label: 'Overview', icon: Home},
  {id: 'wallets', label: 'Wallets', icon: Wallet},
  {id: 'activity', label: 'Activity', icon: ArrowLeftRight},
  {id: 'bills', label: 'Bills & Routines', icon: Repeat},
  {id: 'plan', label: 'Plan & Insights', icon: BarChart3},
] as const;

const MiniSolidArea: React.FC<{height?: number; dark?: boolean}> = ({height = 56, dark = false}) => {
  const gradId = useId();
  const values = LAB_NET_WORTH_SERIES.map((d) => d.value);
  const min = Math.min(...values) * 0.96;
  const max = Math.max(...values) * 1.01;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * 220;
    const y = height - ((v - min) / (max - min)) * (height - 10) - 5;
    return [x, y] as const;
  });
  const lineD = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const areaD = `${lineD} L220,${height} L0,${height} Z`;

  return (
    <svg viewBox={`0 0 220 ${height}`} className="w-full overflow-visible" style={{height}}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={dark ? '#A59EFF' : '#5F5296'} stopOpacity="0.28" />
          <stop offset="100%" stopColor={dark ? '#A59EFF' : '#5F5296'} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#${gradId})`} />
      <path
        d={lineD}
        fill="none"
        stroke={dark ? '#C4BFFF' : '#5F5296'}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={pts[pts.length - 1][0]}
        cy={pts[pts.length - 1][1]}
        r="3.8"
        fill={dark ? '#D6D6FF' : '#5F5296'}
      />
    </svg>
  );
};

/**
 * CONCEPT 1: STAKD HORIZON
 * Zero left sidebar. Crisp top command navigation + Cash Position stacked composition bar +
 * tactile horizontal Wallet Card Carousel + 1-tap Routine launcher + clean bottom Activity & Radar split.
 */
export const HorizonVariant: React.FC<LabVariantProps> = ({
  showSafeToSpend,
  hideBalances,
  isMobile,
  onAction,
}) => {
  const [activeNav, setActiveNav] = useState<string>('home');
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [paidBillIds, setPaidBillIds] = useState<string[]>([]);

  const visibleTx = selectedAccountId
    ? LAB_TRANSACTIONS.filter((t) => t.accountId === selectedAccountId)
    : LAB_TRANSACTIONS;

  const totalAssets = LAB_SUMMARY.liquidCash + LAB_SUMMARY.investments;
  const cashPct = Math.round((LAB_SUMMARY.liquidCash / totalAssets) * 100);
  const investPct = 100 - cashPct;

  return (
    <div className="min-h-full bg-[#F7F7FA] dark:bg-[#0D0C15] text-[#141224] dark:text-[#F4F3FB] flex flex-col">
      {/* TOP BAR (ZERO SIDEBAR!) */}
      <header className="sticky top-0 z-20 border-b border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white/90 dark:bg-[#131120]/90 backdrop-blur-md">
        <div
          className={`mx-auto flex items-center justify-between gap-3 ${
            isMobile ? 'px-4 h-14' : 'max-w-[1180px] px-6 h-16'
          }`}
        >
          {/* Left: Brand + Space pill */}
          <div className="flex items-center gap-2.5 min-w-0">
            <StakdMark className="h-8 w-8 shrink-0" />
            <span className="font-display text-base font-bold tracking-tight">stakd</span>
            {!isMobile && (
              <button
                type="button"
                onClick={() => onAction('Switched shared space view')}
                className="ml-1 inline-flex items-center gap-1 rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-[#F7F7FA] dark:bg-[#1B182C] px-2.5 py-1 text-xs font-medium text-[#514E66] dark:text-[#C4C0DB] hover:border-[#5F5296]/40"
              >
                <span>{LAB_SUMMARY.spaceName}</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </button>
            )}
          </div>

          {/* Center: 5 Clean Top Tabs (Desktop only) */}
          {!isMobile && (
            <nav className="flex items-center gap-1 rounded-full bg-[#F1F0F6] dark:bg-[#1B182C] p-1">
              {TOP_NAV.map((item) => {
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      onAction(`Switched to ${item.label}`);
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-white dark:bg-[#292442] text-[#141224] dark:text-white shadow-xs'
                        : 'text-[#5A5770] dark:text-[#A39EC0] hover:text-[#141224] dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Right: Search + Notifications + Primary Soft Lilac CTA */}
          <div className="flex items-center gap-2">
            {!isMobile && (
              <button
                type="button"
                onClick={() => onAction('Opened quick search')}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1B182C] text-[#514E66] dark:text-[#B8B3D2] hover:text-[#141224]"
                aria-label="Search"
              >
                <Search className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onAction('Opened alerts')}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1B182C] text-[#514E66] dark:text-[#B8B3D2]"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#E04F5F]" />
            </button>
            {!isMobile && (
              <>
                <button
                  type="button"
                  onClick={() => onAction('Opened Settings')}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1B182C] text-[#514E66] dark:text-[#B8B3D2]"
                  aria-label="Settings"
                >
                  <Settings className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('Opened Quick Entry')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#D6D6FF] hover:bg-[#C9C9FC] px-4 text-xs font-semibold text-[#34364A]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Log Entry</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main
        className={`mx-auto w-full flex-1 ${
          isMobile ? 'px-4 pt-4 pb-24 space-y-4' : 'max-w-[1180px] px-6 py-7 space-y-6'
        }`}
      >
        {/* HERO BAND: Total Position + Proportional Composition Bar + Solid Curve */}
        <section className="rounded-[26px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 sm:p-6 shadow-[0_2px_10px_rgba(21,16,42,0.03)]">
          <div className={`grid gap-6 ${isMobile ? 'grid-cols-1' : 'grid-cols-12 items-center'}`}>
            <div className={isMobile ? '' : 'col-span-7 space-y-4'}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#5F5296] dark:text-[#C4BFFF]">
                    {LAB_SUMMARY.dateLabel} · All Wallets & Assets
                  </p>
                  <h1 className="mt-1 font-display text-3xl sm:text-[38px] font-bold tabular-nums tracking-tight">
                    {formatPeso(LAB_SUMMARY.netWorth, hideBalances)}
                  </h1>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E9F8F1] dark:bg-[#143025] px-2.5 py-1 text-xs font-semibold text-[#187954] dark:text-[#6EE7B7]">
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  {formatPeso(LAB_SUMMARY.netWorthDelta, hideBalances, true)} ({LAB_SUMMARY.netWorthPct})
                </span>
              </div>

              {/* Stacked Composition Bar (Replaces Cash Captain's 4 vertical rows!) */}
              <div className="mt-4 space-y-2">
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#EFEFF5] dark:bg-[#221F35]">
                  <div
                    className="h-full bg-[#5F5296] dark:bg-[#9D94F8]"
                    style={{width: `${cashPct}%`}}
                    title="Ready Cash"
                  />
                  <div
                    className="h-full bg-[#C7C4FF] dark:bg-[#4C437A]"
                    style={{width: `${investPct}%`}}
                    title="Investments"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#5F5296] dark:bg-[#9D94F8]" />
                    <span className="text-[#6E6A85] dark:text-[#9D98BA]">Ready Cash</span>
                    <strong className="tabular-nums font-semibold">
                      {formatPeso(LAB_SUMMARY.liquidCash, hideBalances, isMobile)}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#C7C4FF] dark:bg-[#4C437A]" />
                    <span className="text-[#6E6A85] dark:text-[#9D98BA]">Investments</span>
                    <strong className="tabular-nums font-semibold">
                      {formatPeso(LAB_SUMMARY.investments, hideBalances, isMobile)}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#187954]" />
                    <span className="text-[#6E6A85] dark:text-[#9D98BA]">Dec Saved</span>
                    <strong className="tabular-nums font-semibold text-[#187954] dark:text-[#6EE7B7]">
                      +{formatPeso(LAB_SUMMARY.netMonth, hideBalances, true)} ({LAB_SUMMARY.savingsRate}%)
                    </strong>
                  </span>
                </div>
              </div>

              {/* Optional Safe to Spend inline strip */}
              {showSafeToSpend && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F4F3FE] dark:bg-[#1E1A33] px-3.5 py-2.5 border border-[#5F5296]/[0.12]">
                  <div className="flex items-center gap-2 text-xs">
                    <Sparkles className="h-3.5 w-3.5 text-[#5F5296] dark:text-[#C4BFFF]" />
                    <span className="font-medium text-[#4F4A68] dark:text-[#D5D1EE]">
                      Safe to Spend until Dec 15:
                    </span>
                    <strong className="tabular-nums font-bold text-[#141224] dark:text-white">
                      {formatPeso(LAB_SUMMARY.safeToSpend, hideBalances)}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAction('Opened Payday Split')}
                    className="text-[11px] font-semibold text-[#5F5296] dark:text-[#C4BFFF] hover:underline"
                  >
                    Split Payday
                  </button>
                </div>
              )}
            </div>

            {/* Right: Crisp Solid 6M Curve + Cash In/Out Pill Pair */}
            <div className={isMobile ? 'space-y-3' : 'col-span-5 space-y-3 border-l border-[#15102A]/[0.06] dark:border-white/[0.07] pl-6'}>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#514E66] dark:text-[#B8B3D2]">6-Month Growth</span>
                <span className="text-[#187954] dark:text-[#6EE7B7] font-medium">
                  {LAB_SUMMARY.paceVsLastMonth}
                </span>
              </div>
              <MiniSolidArea height={64} />
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="rounded-xl bg-[#F7F7FA] dark:bg-[#1B182C] px-3 py-2">
                  <p className="text-[11px] text-[#76728C]">Dec Money In</p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#187954] dark:text-[#6EE7B7]">
                    +{formatPeso(LAB_SUMMARY.incomeMonth, hideBalances, true)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F7F7FA] dark:bg-[#1B182C] px-3 py-2">
                  <p className="text-[11px] text-[#76728C]">Dec Money Out</p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
                    -{formatPeso(LAB_SUMMARY.expensesMonth, hideBalances, true)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* TACTILE WALLET CARDS CAROUSEL (Click any card to filter Activity below!) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold tracking-tight">
              Your Wallets
              {selectedAccountId && (
                <button
                  type="button"
                  onClick={() => setSelectedAccountId(null)}
                  className="ml-2 text-xs font-medium text-[#5F5296] dark:text-[#C4BFFF] hover:underline"
                >
                  Clear filter
                </button>
              )}
            </h2>
            <button
              type="button"
              onClick={() => onAction('Opened Check Balance')}
              className="text-xs font-semibold text-[#5F5296] dark:text-[#C4BFFF] hover:underline"
            >
              Check balance
            </button>
          </div>
          <div className={`grid gap-3 ${isMobile ? 'grid-cols-2' : 'grid-cols-4'}`}>
            {LAB_ACCOUNTS.map((acc) => {
              const selected = selectedAccountId === acc.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setSelectedAccountId(selected ? null : acc.id)}
                  className={`text-left rounded-[22px] border p-4 bg-white dark:bg-[#14121F] transition-all ${
                    selected
                      ? 'border-[#5F5296] bg-[#F7F6FF] dark:bg-[#1D1933] ring-2 ring-[#D6D6FF]'
                      : 'border-[#15102A]/[0.07] dark:border-white/[0.08] hover:border-[#5F5296]/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <AccountLogo name={acc.name} institution={acc.institution} accountType={acc.type} size="sm" />
                    <span className="rounded-full bg-white/80 dark:bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-[#6E6A85] dark:text-[#A8A3C4]">
                      {acc.type === 'bank' ? 'Bank' : 'Wallet'}
                    </span>
                  </div>
                  <p className="mt-3 text-xs font-medium text-[#514E66] dark:text-[#B8B3D2] truncate">
                    {acc.name}
                  </p>
                  <p className="mt-0.5 font-display text-lg font-bold tabular-nums">
                    {formatPeso(acc.balance, hideBalances)}
                  </p>
                  <p className="mt-1 text-[11px] text-[#76728C] dark:text-[#8E89A8] truncate">
                    {acc.changeLabel}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* 1-TAP ROUTINE LAUNCHER STRIP */}
        <section className="rounded-[22px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-[#76728C]">
              1-Tap Routines
            </span>
            <button
              type="button"
              onClick={() => onAction('Opened Bills & Routines')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#5F5296] dark:text-[#C4BFFF]"
            >
              <span>Manage in Bills & Routines</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className={`grid gap-2.5 ${isMobile ? 'grid-cols-1' : 'grid-cols-3'}`}>
            {LAB_ROUTINES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onAction(`Logged "${r.name}" (${formatPeso(r.total)})`)}
                className="group flex items-center justify-between gap-3 rounded-2xl border border-[#15102A]/[0.06] dark:border-white/[0.07] bg-[#F8F7FC] dark:bg-[#1A172B] px-3.5 py-2.5 hover:border-[#5F5296]/40 text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAE8FD] dark:bg-[#29224A] text-[#5F5296] dark:text-[#D6D6FF]">
                    <CategoryIcon icon={r.icon} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{r.name}</p>
                    <p className="text-[11px] text-[#76728C] truncate">
                      {r.legs} {r.legs === 1 ? 'item' : 'items'} · {formatPeso(r.total, hideBalances)}
                    </p>
                  </div>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#D6D6FF] text-[#34364A] group-hover:scale-105 transition-transform">
                  <Play className="h-3 w-3" weight="fill" />
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* BOTTOM 2-COLUMN SPLIT: RECENT ACTIVITY + BILLS & OWED RADAR */}
        <section className={`grid gap-4 ${isMobile ? 'grid-cols-1' : 'grid-cols-12'}`}>
          {/* Activity Feed */}
          <div className={`${isMobile ? '' : 'col-span-7'} rounded-[24px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5`}>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-bold">
                {selectedAccountId
                  ? `${LAB_ACCOUNTS.find((a) => a.id === selectedAccountId)?.name} Activity`
                  : 'Recent Activity'}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E9F8F1] dark:bg-[#143025] px-2.5 py-0.5 text-[11px] font-semibold text-[#187954] dark:text-[#6EE7B7]">
                <Gift className="h-3 w-3" />
                +{formatPeso(LAB_SUMMARY.cashbackMonth, hideBalances)} cashback
              </span>
            </div>
            <div className="divide-y divide-[#15102A]/[0.06] dark:divide-white/[0.06]">
              {visibleTx.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#F4F3FA] dark:bg-[#1F1C33] text-[#5F5296] dark:text-[#D6D6FF]">
                      <CategoryIcon icon={tx.categoryIcon} className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold truncate">{tx.merchant}</p>
                        {tx.note && (
                          <span title={tx.note} className="text-[#76728C]">
                            <FileText className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#76728C]">
                        <span>{tx.accountName}</span>
                        <span>·</span>
                        <span>{tx.dayGroup} {tx.timeLabel}</span>
                        {tx.tags?.slice(0, 1).map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md bg-[#F1F0F8] dark:bg-[#231F38] px-1.5 py-0.5 text-[10px] font-medium text-[#5F5296] dark:text-[#C4BFFF]"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-bold tabular-nums ${
                        tx.type === 'income'
                          ? 'text-[#187954] dark:text-[#6EE7B7]'
                          : 'text-[#141224] dark:text-[#F4F3FB]'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatPeso(tx.amount, hideBalances)}
                    </p>
                    {tx.cashback && (
                      <p className="text-[10px] font-semibold text-[#187954] dark:text-[#6EE7B7]">
                        +{formatPeso(tx.cashback, hideBalances)} back
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Radar: Upcoming Bills + Owed to You */}
          <div className={`${isMobile ? '' : 'col-span-5'} space-y-4`}>
            <div className="rounded-[24px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-sm font-bold flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-[#5F5296] dark:text-[#C4BFFF]" />
                  <span>Upcoming Bills</span>
                </h2>
                <span className="text-xs font-semibold tabular-nums text-[#76728C]">
                  {formatPeso(LAB_SUMMARY.billsBeforePayday, hideBalances)}
                </span>
              </div>
              <div className="space-y-2.5">
                {LAB_BILLS.map((bill) => {
                  const paid = paidBillIds.includes(bill.id);
                  return (
                    <div
                      key={bill.id}
                      className="flex items-center justify-between gap-2 rounded-2xl bg-[#F8F7FC] dark:bg-[#1A172B] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className={`text-xs font-semibold truncate ${paid ? 'line-through opacity-50' : ''}`}>
                          {bill.name}
                        </p>
                        <p className="text-[11px] text-[#76728C]">
                          {bill.dueLabel} · {bill.accountName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-bold tabular-nums">
                          {formatPeso(bill.amount, hideBalances)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setPaidBillIds((prev) =>
                              prev.includes(bill.id) ? prev.filter((x) => x !== bill.id) : [...prev, bill.id]
                            );
                            onAction(paid ? `Unmarked ${bill.name}` : `Marked ${bill.name} paid`);
                          }}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                            paid
                              ? 'bg-[#E9F8F1] text-[#187954]'
                              : 'bg-[#D6D6FF] text-[#34364A] hover:bg-[#C9C9FC]'
                          }`}
                        >
                          {paid ? <Check className="h-3 w-3" /> : 'Pay'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-[24px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-sm font-bold flex items-center gap-1.5">
                  <Banknote className="h-4 w-4 text-[#187954]" />
                  <span>Owed to You</span>
                </h2>
                <span className="text-xs font-bold tabular-nums text-[#187954] dark:text-[#6EE7B7]">
                  {formatPeso(1670, hideBalances)}
                </span>
              </div>
              <div className="space-y-2">
                {LAB_RECEIVABLES.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 text-xs py-1">
                    <div className="min-w-0">
                      <span className="font-semibold">{r.person}</span>
                      <span className="text-[#76728C]"> · {r.reason}</span>
                    </div>
                    <span className="font-bold tabular-nums shrink-0">
                      {formatPeso(r.amount, hideBalances)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* MOBILE BOTTOM PILL DOCK */}
      {isMobile && (
        <nav className="sticky bottom-3 mx-3 mb-2 flex items-center justify-around rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#181529]/95 px-2 py-2 shadow-lg backdrop-blur-md">
          {TOP_NAV.slice(0, 4).map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`flex flex-col items-center gap-0.5 rounded-full px-3 py-1 text-[10px] font-semibold ${
                  active ? 'text-[#5F5296] dark:text-[#D6D6FF]' : 'text-[#76728C]'
                }`}
              >
                <Icon className="h-4.5 w-4.5" weight={active ? 'fill' : 'regular'} />
                <span>{item.id === 'bills' ? 'Bills' : item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onAction('Opened Quick Entry')}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#D6D6FF] text-[#34364A] shadow-md"
            aria-label="New transaction"
          >
            <Plus className="h-5 w-5" weight="bold" />
          </button>
        </nav>
      )}
    </div>
  );
};
