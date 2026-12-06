import React, {useState} from 'react';
import {
  ArrowLeftRight,
  Banknote,
  BarChart3,
  Calendar,
  ChevronDown,
  Home,
  Play,
  Plus,
  Repeat,
  Settings,
  Sparkles,
  Wallet,
  X,
} from '../../components/icons';
import {AccountLogo} from '../../components/AccountLogo';
import {CategoryIcon, StakdMark} from '../../components/CategoryIcon';
import {
  formatPeso,
  LAB_ACCOUNTS,
  LAB_BILLS,
  LAB_RECEIVABLES,
  LAB_ROUTINES,
  LAB_SUMMARY,
  LAB_TRANSACTIONS,
  type LabVariantProps,
} from '../labData';
import {
  ActivityRowCompact,
  CheckBillPill,
  InAppAlertButton,
  InAppPrivacyButton,
  MobileBottomThumbNav,
  SpendPulseBars14d,
} from './round2Shared';

const TOP_NAV = [
  {id: 'home', label: 'Overview', icon: Home},
  {id: 'wallets', label: 'Wallets', icon: Wallet},
  {id: 'activity', label: 'Activity', icon: ArrowLeftRight},
  {id: 'bills', label: 'Bills & Routines', icon: Repeat},
  {id: 'insights', label: 'Insights', icon: BarChart3},
] as const;

const MOBILE_TABS = [
  {id: 'home', label: 'Home', icon: Home},
  {id: 'wallets', label: 'Wallets', icon: Wallet},
  {id: 'activity', label: 'Activity', icon: ArrowLeftRight},
  {id: 'bills', label: 'Bills', icon: Repeat},
] as const;

/**
 * CONCEPT 10: LAYERS
 * Soft frosted/layered surfaces over a subtle lilac-tinted canvas.
 * - Leads with Safe to Spend (or swaps cleanly to Ready Cash when Safe to Spend is OFF).
 * - Mobile: Collapsible Wallets drawer + 2-column micro-bento (Routines | Needs Attention) +
 *   Recent Activity + frosted floating bottom dock whose `+` supports long-press/right-click routine fan-out.
 * - Desktop: Frosted floating top pill nav + 12-col structured Bento Grid (7+5, 4+4+4, full-width Activity).
 */
export const LayersVariant: React.FC<LabVariantProps> = ({
  showSafeToSpend,
  hideBalances,
  isMobile,
  onAction,
  onToggleHideBalances,
  initialWalletsExpanded = false,
}) => {
  const [activeNav, setActiveNav] = useState<string>('home');
  const [walletsOpen, setWalletsOpen] = useState<boolean>(initialWalletsExpanded);
  const [filterAccountId, setFilterAccountId] = useState<string | null>(null);
  const [routineFanOpen, setRoutineFanOpen] = useState<boolean>(false);
  const [paidIds, setPaidIds] = useState<string[]>([]);

  const heroAmount = showSafeToSpend ? LAB_SUMMARY.safeToSpend : LAB_SUMMARY.liquidCash;
  const heroTitle = showSafeToSpend ? 'Safe to Spend' : 'Ready Cash';
  const heroSub = showSafeToSpend
    ? `Until Dec 15 · after ${formatPeso(LAB_SUMMARY.billsBeforePayday, hideBalances)} bills`
    : 'Across 4 active banks & wallets';

  const visibleTx = filterAccountId
    ? LAB_TRANSACTIONS.filter((t) => t.accountId === filterAccountId)
    : LAB_TRANSACTIONS;

  const togglePaid = (id: string, name: string) => {
    setPaidIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      onAction(prev.includes(id) ? `Unmarked ${name}` : `Marked ${name} paid`);
      return next;
    });
  };

  const frostedSurface =
    'bg-white/82 dark:bg-[#171426]/82 backdrop-blur-xl border border-white/90 dark:border-white/[0.1] shadow-[0_8px_28px_-14px_rgba(95,82,150,0.2)]';

  return (
    <div className="relative min-h-full bg-gradient-to-br from-[#F4F3FE] via-[#EFEFFD] to-[#F7F6FC] dark:from-[#0C0B14] dark:via-[#110E1F] dark:to-[#0A0912] text-[#141224] dark:text-[#F4F3FB] flex flex-col">
      {/* FROSTED TOP HEADER */}
      <header className="sticky top-0 z-20 px-3.5 sm:px-6 pt-3">
        <div
          className={`mx-auto flex items-center justify-between gap-2 rounded-full px-3.5 sm:px-4 h-13 sm:h-14 ${frostedSurface} ${
            isMobile ? '' : 'max-w-[1220px]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <StakdMark className="h-7 w-7 shrink-0" />
            <span className="font-display text-sm sm:text-base font-bold tracking-tight">stakd</span>
          </div>

          {!isMobile && (
            <nav className="flex items-center gap-1">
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
                        ? 'bg-[#D6D6FF] text-[#34364A]'
                        : 'text-[#5A5770] dark:text-[#A39EC0] hover:bg-[#F3F2FB] dark:hover:bg-white/10'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            <InAppPrivacyButton hideBalances={hideBalances} onToggle={onToggleHideBalances} />
            <InAppAlertButton onClick={() => onAction('Opened Notifications')} />
            {!isMobile && (
              <>
                <button
                  type="button"
                  onClick={() => onAction('Opened Settings')}
                  aria-label="Settings"
                  className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1B182C] text-[#514E66] dark:text-[#C4C0DB]"
                >
                  <Settings className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('Opened New Entry')}
                  className="ml-1 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#D6D6FF] hover:bg-[#C9C9FC] px-4 text-xs font-semibold text-[#34364A]"
                >
                  <Plus className="h-3.5 w-3.5" weight="bold" />
                  <span>Log Entry</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* BENTO CANVAS */}
      <main
        className={`mx-auto w-full flex-1 ${
          isMobile ? 'px-3.5 pt-3 pb-4 space-y-3' : 'max-w-[1220px] px-6 py-6 space-y-4'
        }`}
      >
        {isMobile ? (
          <>
            {/* Mobile Hero: Safe to Spend (or Ready Cash) + Inline Pills + Collapsible Wallets Drawer */}
            <section className={`rounded-[24px] p-4 space-y-3 ${frostedSurface}`}>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#5F5296] dark:text-[#D6D6FF]">
                    <Sparkles className="h-3.5 w-3.5" />
                    {heroTitle}
                  </span>
                  <button
                    type="button"
                    aria-expanded={walletsOpen}
                    onClick={() => setWalletsOpen((o) => !o)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#ECEAFE] dark:bg-[#272047] px-2.5 py-1 text-[11px] font-semibold text-[#5F5296] dark:text-[#D6D6FF]"
                  >
                    <span>Wallets</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform ${walletsOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                </div>
                <h1 className="mt-1 font-display text-3xl font-bold tabular-nums tracking-tight">
                  {formatPeso(heroAmount, hideBalances)}
                </h1>
                <p className="text-[11px] text-[#6E6A85] dark:text-[#A39EC0]">{heroSub}</p>
              </div>

              {/* Subtle inline pills */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {showSafeToSpend && (
                  <span className="rounded-full bg-[#F3F2FC] dark:bg-[#221E38] px-2.5 py-1 font-semibold">
                    Ready Cash <strong className="tabular-nums">{formatPeso(LAB_SUMMARY.liquidCash, hideBalances, true)}</strong>
                  </span>
                )}
                <span className="rounded-full bg-[#F3F2FC] dark:bg-[#221E38] px-2.5 py-1 font-semibold">
                  Net Worth <strong className="tabular-nums">{formatPeso(LAB_SUMMARY.netWorth, hideBalances, true)}</strong>
                </span>
              </div>

              {walletsOpen && (
                <div className="pt-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.08] grid grid-cols-2 gap-1.5">
                  {LAB_ACCOUNTS.map((acc) => {
                    const active = filterAccountId === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setFilterAccountId(active ? null : acc.id)}
                        className={`flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-2 text-left border ${
                          active
                            ? 'border-[#5F5296] bg-[#EAE8FD] dark:bg-[#29224A]'
                            : 'border-[#15102A]/[0.06] bg-white/80 dark:bg-[#1D1930]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <AccountLogo
                            name={acc.name}
                            institution={acc.institution}
                            accountType={acc.type}
                            size="xs"
                          />
                          <span className="text-[11px] font-semibold truncate">{acc.name.split(' ')[0]}</span>
                        </div>
                        <span className="text-[11px] font-bold tabular-nums">
                          {formatPeso(acc.balance, hideBalances, true)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Mobile 2-Column Micro-Bento: 1-Tap Routines | Needs Attention */}
            <section className="grid grid-cols-2 gap-2.5">
              <div className={`rounded-[20px] p-3 space-y-2 ${frostedSurface}`}>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#76728C]">
                  1-Tap Routines
                </span>
                {LAB_ROUTINES.slice(0, 2).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onAction(`Logged "${r.name}"`)}
                    className="w-full flex items-center justify-between gap-1.5 rounded-xl bg-[#F4F3FB] dark:bg-[#211D35] px-2.5 py-1.5 text-left"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold truncate">{r.name}</p>
                      <p className="text-[10px] text-[#76728C] tabular-nums">{formatPeso(r.total, hideBalances)}</p>
                    </div>
                    <Play className="h-3 w-3 shrink-0 text-[#5F5296] dark:text-[#D6D6FF]" weight="fill" />
                  </button>
                ))}
              </div>

              <div className={`rounded-[20px] p-3 space-y-2 ${frostedSurface}`}>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#76728C]">
                  Needs Attention
                </span>
                {LAB_BILLS.slice(0, 1).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => togglePaid(b.id, b.name)}
                    className="w-full rounded-xl bg-[#F4F3FB] dark:bg-[#211D35] px-2.5 py-1.5 text-left"
                  >
                    <p className="text-[11px] font-semibold truncate">{b.name}</p>
                    <p className="text-[10px] font-bold text-[#5F5296] dark:text-[#D6D6FF] tabular-nums">
                      {formatPeso(b.amount, hideBalances)} · {b.dueLabel}
                    </p>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onAction('Opened Owed to You')}
                  className="w-full rounded-xl bg-[#EEF9F3] dark:bg-[#142D22] px-2.5 py-1.5 text-left"
                >
                  <p className="text-[10px] font-semibold text-[#187954] dark:text-[#6EE7B7]">Owed to You</p>
                  <p className="text-[11px] font-bold text-[#187954] dark:text-[#6EE7B7] tabular-nums">
                    +{formatPeso(1670, hideBalances)} (2)
                  </p>
                </button>
              </div>
            </section>

            {/* Mobile Recent Activity */}
            <section className={`rounded-[22px] p-4 space-y-1.5 ${frostedSurface}`}>
              <div className="flex items-center justify-between mb-1">
                <h2 className="font-display text-sm font-bold">Recent Activity</h2>
                <button
                  type="button"
                  onClick={() => setRoutineFanOpen((v) => !v)}
                  className="text-[10px] font-semibold text-[#5F5296] dark:text-[#D6D6FF]"
                >
                  Hold + for routines
                </button>
              </div>
              {visibleTx.slice(0, 4).map((tx) => (
                <ActivityRowCompact
                  key={tx.id}
                  tx={tx}
                  hideBalances={hideBalances}
                  onClick={() => onAction(`Opened ${tx.merchant}`)}
                />
              ))}
            </section>
          </>
        ) : (
          /* DESKTOP 12-COLUMN SOFT BENTO GRID */
          <>
            {/* ROW 1: Safe to Spend Hero (7 cols) + Wallets Card w/ Check balance & Split Payday (5 cols) */}
            <section className="grid grid-cols-12 gap-4 items-stretch">
              <div className={`col-span-7 rounded-[28px] p-6 flex flex-col justify-between ${frostedSurface}`}>
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECEAFE] dark:bg-[#272047] px-3 py-1 text-xs font-semibold text-[#5F5296] dark:text-[#D6D6FF]">
                      <Sparkles className="h-3.5 w-3.5" />
                      {heroTitle}
                    </span>
                    <span className="text-xs font-medium text-[#76728C]">{LAB_SUMMARY.dateLabel}</span>
                  </div>
                  <h1 className="mt-4 font-display text-[40px] font-bold tabular-nums tracking-tight">
                    {formatPeso(heroAmount, hideBalances)}
                  </h1>
                  <p className="mt-1 text-xs text-[#6E6A85] dark:text-[#A39EC0]">{heroSub}</p>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2.5 pt-4 border-t border-[#15102A]/[0.06] dark:border-white/[0.08]">
                  {showSafeToSpend && (
                    <span className="rounded-full bg-[#F5F4FD] dark:bg-[#221E38] px-3.5 py-1.5 text-xs font-medium">
                      Ready Cash <strong className="tabular-nums">{formatPeso(LAB_SUMMARY.liquidCash, hideBalances)}</strong>
                    </span>
                  )}
                  <span className="rounded-full bg-[#F5F4FD] dark:bg-[#221E38] px-3.5 py-1.5 text-xs font-medium">
                    Net Worth <strong className="tabular-nums">{formatPeso(LAB_SUMMARY.netWorth, hideBalances)}</strong>
                  </span>
                  <span className="rounded-full bg-[#E9F8F1] dark:bg-[#143025] px-3.5 py-1.5 text-xs font-semibold text-[#187954] dark:text-[#6EE7B7]">
                    +{LAB_SUMMARY.savingsRate}% kept in Dec
                  </span>
                </div>
              </div>

              <div className={`col-span-5 rounded-[28px] p-5 flex flex-col justify-between space-y-3 ${frostedSurface}`}>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold">Wallets</h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onAction('Opened Check balance')}
                      className="rounded-full bg-[#F3F2FC] dark:bg-[#221E38] px-2.5 py-1 text-[11px] font-semibold text-[#5F5296] dark:text-[#D6D6FF]"
                    >
                      Check balance
                    </button>
                    <button
                      type="button"
                      onClick={() => onAction('Opened Split Payday')}
                      className="rounded-full bg-[#D6D6FF] px-2.5 py-1 text-[11px] font-semibold text-[#34364A]"
                    >
                      Split Payday
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {LAB_ACCOUNTS.map((acc) => {
                    const active = filterAccountId === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setFilterAccountId(active ? null : acc.id)}
                        className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left border transition-colors ${
                          active
                            ? 'border-[#5F5296] bg-[#EAE8FD] dark:bg-[#29224A]'
                            : 'border-[#15102A]/[0.06] bg-white/80 dark:bg-[#1C182E] hover:border-[#5F5296]/35'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <AccountLogo
                            name={acc.name}
                            institution={acc.institution}
                            accountType={acc.type}
                            size="xs"
                          />
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold truncate">{acc.name.split(' ')[0]}</p>
                            <p className="text-[11px] font-bold tabular-nums">
                              {formatPeso(acc.balance, hideBalances, true)}
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* ROW 2: 1-Tap Routines (4 cols) + Needs Attention (4 cols) + 14-Day Pace Mini-Chart (4 cols) */}
            <section className="grid grid-cols-12 gap-4 items-stretch">
              <div className={`col-span-4 rounded-[24px] p-5 space-y-2.5 ${frostedSurface}`}>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold">1-Tap Routines</h2>
                  <button
                    type="button"
                    onClick={() => onAction('Opened Bills & Routines')}
                    className="text-xs font-semibold text-[#5F5296] dark:text-[#C4BFFF]"
                  >
                    Manage
                  </button>
                </div>
                <div className="space-y-2">
                  {LAB_ROUTINES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onAction(`Logged "${r.name}"`)}
                      className="w-full flex items-center justify-between gap-2 rounded-2xl bg-white/80 dark:bg-[#1D1930] px-3 py-2 hover:bg-[#ECEAFE]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CategoryIcon icon={r.icon} className="h-4 w-4 text-[#5F5296] dark:text-[#D6D6FF]" />
                        <span className="text-xs font-semibold truncate">{r.name}</span>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold tabular-nums text-[#5F5296] dark:text-[#D6D6FF]">
                        {formatPeso(r.total, hideBalances)}
                        <Play className="h-3 w-3" weight="fill" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className={`col-span-4 rounded-[24px] p-5 space-y-3 ${frostedSurface}`}>
                <h2 className="font-display text-sm font-bold">Needs Attention</h2>
                <div className="space-y-2">
                  {LAB_BILLS.slice(0, 2).map((b) => {
                    const paid = paidIds.includes(b.id);
                    return (
                      <div key={b.id} className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className={`font-semibold truncate ${paid ? 'line-through opacity-50' : ''}`}>
                            {b.name}
                          </p>
                          <p className="text-[10px] text-[#76728C]">{b.dueLabel}</p>
                        </div>
                        <CheckBillPill
                          paid={paid}
                          amount={b.amount}
                          hideBalances={hideBalances}
                          onClick={() => togglePaid(b.id, b.name)}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="pt-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.08] flex items-center justify-between text-xs text-[#187954] dark:text-[#6EE7B7] font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <Banknote className="h-3.5 w-3.5" />
                    Owed to You (2)
                  </span>
                  <span className="tabular-nums font-bold">+{formatPeso(1670, hideBalances)}</span>
                </div>
              </div>

              <div className={`col-span-4 rounded-[24px] p-5 flex flex-col justify-between ${frostedSurface}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">14-Day Pace</span>
                  <span className="text-[11px] font-semibold text-[#187954] dark:text-[#6EE7B7]">
                    {LAB_SUMMARY.paceVsLastMonth}
                  </span>
                </div>
                <div className="mt-3">
                  <SpendPulseBars14d heightClass="h-24" />
                </div>
                <p className="mt-2 text-[11px] text-[#76728C]">
                  Spent {formatPeso(LAB_SUMMARY.expensesMonth, hideBalances)} of {formatPeso(LAB_SUMMARY.incomeMonth, hideBalances)} in
                </p>
              </div>
            </section>

            {/* ROW 3: Full-Width Recent Activity */}
            <section className={`rounded-[26px] p-5 ${frostedSurface}`}>
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-sm font-bold">
                  {filterAccountId
                    ? `${LAB_ACCOUNTS.find((a) => a.id === filterAccountId)?.name} Activity`
                    : 'Recent Activity'}
                </h2>
                {filterAccountId && (
                  <button
                    type="button"
                    onClick={() => setFilterAccountId(null)}
                    className="text-xs font-semibold text-[#5F5296]"
                  >
                    Show all
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1">
                {visibleTx.map((tx) => (
                  <ActivityRowCompact
                    key={tx.id}
                    tx={tx}
                    hideBalances={hideBalances}
                    onClick={() => onAction(`Opened ${tx.merchant}`)}
                  />
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      {/* LONG-PRESS / RIGHT-CLICK ROUTINE FAN-OUT POPOVER ON MOBILE */}
      {isMobile && routineFanOpen && (
        <div className="sticky bottom-16 z-30 mx-3 mb-2 rounded-[22px] border border-[#5F5296]/25 bg-white/96 dark:bg-[#181529]/96 p-3 shadow-2xl backdrop-blur-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#5F5296] dark:text-[#D6D6FF]">
              Quick Routines
            </span>
            <button
              type="button"
              onClick={() => setRoutineFanOpen(false)}
              className="rounded-full p-1 text-[#76728C]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-1.5">
            {LAB_ROUTINES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setRoutineFanOpen(false);
                  onAction(`Logged "${r.name}" (${formatPeso(r.total)})`);
                }}
                className="w-full flex items-center justify-between gap-2 rounded-xl bg-[#F3F2FC] dark:bg-[#231F3A] px-3 py-2 text-xs font-semibold"
              >
                <span>{r.name}</span>
                <span className="inline-flex items-center gap-1.5 text-[#5F5296] dark:text-[#D6D6FF] tabular-nums">
                  {formatPeso(r.total, hideBalances)}
                  <Play className="h-3 w-3" weight="fill" />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {isMobile && (
        <MobileBottomThumbNav
          items={MOBILE_TABS}
          activeId={activeNav}
          onSelect={(id) => {
            setActiveNav(id);
            onAction(`Switched to ${id}`);
          }}
          onPlus={() => onAction('Opened New Entry')}
          onPlusLongPress={() => setRoutineFanOpen((v) => !v)}
          floating={true}
          frosted={true}
        />
      )}
    </div>
  );
};
