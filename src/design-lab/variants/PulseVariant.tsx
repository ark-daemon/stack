import React, {useState} from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  BarChart3,
  Check,
  ChevronDown,
  Home,
  Play,
  Plus,
  Repeat,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Wallet,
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
  NetWorthSolidSpark,
} from './round2Shared';

const RAIL_NAV = [
  {id: 'home', label: 'Home', icon: Home},
  {id: 'activity', label: 'Activity', icon: ArrowLeftRight},
  {id: 'bills', label: 'Bills & Routines', icon: Repeat},
  {id: 'budget', label: 'Budget', icon: SlidersHorizontal},
  {id: 'insights', label: 'Insights', icon: BarChart3},
  {id: 'categories', label: 'Categories', icon: Tag},
] as const;

const MOBILE_TABS = [
  {id: 'home', label: 'Home', icon: Home},
  {id: 'activity', label: 'Activity', icon: ArrowLeftRight},
  {id: 'bills', label: 'Bills', icon: Repeat},
  {id: 'insights', label: 'Insights', icon: BarChart3},
] as const;

/**
 * CONCEPT 8: PULSE
 * Context-Aware Adaptive Home supporting 4 live states:
 * Morning | Payday | Bill Due | Quiet.
 * - Desktop: Slim 64px icon rail + 65/35 2-column layout (Adaptive card + Activity left, Money & Wallets right).
 * - Mobile: Borderless top balance + 2 pinned daily wallet pills (+ 2 more collapsible) + Adaptive card + Activity + floating dock.
 */
export const PulseVariant: React.FC<LabVariantProps> = ({
  showSafeToSpend,
  hideBalances,
  isMobile,
  onAction,
  onToggleHideBalances,
  pulseScenario = 'morning',
  initialWalletsExpanded = false,
}) => {
  const [activeNav, setActiveNav] = useState<string>('home');
  const [showAllWallets, setShowAllWallets] = useState<boolean>(initialWalletsExpanded);
  const [filterAccountId, setFilterAccountId] = useState<string | null>(null);
  const [paidIds, setPaidIds] = useState<string[]>([]);

  const visibleTx = filterAccountId
    ? LAB_TRANSACTIONS.filter((t) => t.accountId === filterAccountId)
    : LAB_TRANSACTIONS;

  const todayTx = visibleTx.filter((t) => t.dayGroup === 'Today');
  const yesterdayTx = visibleTx.filter((t) => t.dayGroup === 'Yesterday');

  const togglePaid = (id: string, name: string) => {
    setPaidIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      onAction(prev.includes(id) ? `Unmarked ${name}` : `Marked ${name} paid`);
      return next;
    });
  };

  const pinnedIds = new Set(['gcash', 'gotyme']);
  const mobileWallets = showAllWallets
    ? LAB_ACCOUNTS
    : LAB_ACCOUNTS.filter((a) => pinnedIds.has(a.id));

  const AdaptiveRightNowCard = () => {
    if (pulseScenario === 'morning') {
      return (
        <div className="rounded-[24px] border border-[#5F5296]/[0.14] dark:border-white/[0.09] bg-gradient-to-br from-[#F4F3FF] to-white dark:from-[#211C3B] dark:to-[#151324] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5F5296] dark:text-[#D6D6FF]">
              <Sparkles className="h-3.5 w-3.5" />
              Morning Routine Ready
            </span>
            <span className="text-[11px] text-[#76728C]">1-tap log</span>
          </div>
          <div className={`grid gap-2 ${isMobile ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {LAB_ROUTINES.slice(0, 2).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onAction(`Logged "${r.name}" (${formatPeso(r.total)})`)}
                className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#19162B] px-3.5 py-2.5 hover:border-[#5F5296]/40 text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EAE8FD] dark:bg-[#29224A] text-[#5F5296] dark:text-[#D6D6FF]">
                    <CategoryIcon icon={r.icon} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{r.name}</p>
                    <p className="text-[11px] text-[#76728C] tabular-nums">{formatPeso(r.total, hideBalances)}</p>
                  </div>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#D6D6FF] text-[#34364A]">
                  <Play className="h-3 w-3" weight="fill" />
                </span>
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (pulseScenario === 'payday') {
      return (
        <div className="rounded-[24px] border border-[#5F5296]/[0.18] dark:border-white/[0.1] bg-gradient-to-r from-[#EEEEFE] via-[#E5E4FF] to-[#D6D6FF] dark:from-[#262045] dark:to-[#1B1733] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/80 dark:bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#5F5296] dark:text-[#D6D6FF]">
              Payday Arrived
            </span>
            <h2 className="mt-1.5 font-display text-base sm:text-lg font-bold text-[#1E1F30] dark:text-white">
              Payday arrived · Split your sweldo in 30s
            </h2>
            <p className="text-xs text-[#54526E] dark:text-white/75">
              BPI Payroll +{formatPeso(52000, hideBalances)} ready to route to bills & savings
            </p>
          </div>
          <button
            type="button"
            onClick={() => onAction('Opened 30s Payday Split')}
            className="inline-flex items-center gap-1.5 rounded-full bg-white hover:bg-[#FAF9FF] px-4 py-2 text-xs font-semibold text-[#34364A] shadow-xs"
          >
            <span>Split Sweldo</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      );
    }

    if (pulseScenario === 'bill_due') {
      return (
        <div className="rounded-[24px] border border-[#5F5296]/[0.15] dark:border-white/[0.09] bg-white dark:bg-[#14121F] p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#5F5296] dark:text-[#D6D6FF]">
              Right Now Checklist
            </span>
            <span className="text-[11px] text-[#76728C]">1 bill · 1 owed</span>
          </div>
          <div className="space-y-2">
            {LAB_BILLS.slice(0, 1).map((bill) => {
              const paid = paidIds.includes(bill.id);
              return (
                <div
                  key={bill.id}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-[#F6F5FD] dark:bg-[#1D1933] px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className={`font-semibold truncate ${paid ? 'line-through opacity-50' : ''}`}>
                      {bill.name}
                    </p>
                    <p className="text-[11px] text-[#76728C]">Due in 2d · {bill.accountName}</p>
                  </div>
                  <CheckBillPill
                    paid={paid}
                    amount={bill.amount}
                    hideBalances={hideBalances}
                    onClick={() => togglePaid(bill.id, bill.name)}
                  />
                </div>
              );
            })}
            {LAB_RECEIVABLES.slice(0, 1).map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 rounded-2xl bg-[#EEF9F3] dark:bg-[#142D22] px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Banknote className="h-4 w-4 shrink-0 text-[#187954] dark:text-[#6EE7B7]" />
                  <span className="font-semibold truncate">
                    Collect from {r.person} ({r.reason})
                  </span>
                </div>
                <span className="font-bold tabular-nums text-[#187954] dark:text-[#6EE7B7] shrink-0">
                  +{formatPeso(r.amount, hideBalances)}
                </span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-full border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] px-4 py-2.5 text-xs">
        <span className="inline-flex items-center gap-2 font-medium text-[#514E66] dark:text-[#C4C0DB]">
          <span className="h-2 w-2 rounded-full bg-[#187954]" />
          <span>Spending pace is 14% lower than last month</span>
        </span>
        <span className="font-semibold text-[#187954] dark:text-[#6EE7B7]">All quiet today</span>
      </div>
    );
  };

  return (
    <div className={`min-h-full bg-[#F7F7FA] dark:bg-[#0C0B14] text-[#141224] dark:text-[#F4F3FB] flex ${isMobile ? 'flex-col' : 'flex-row'}`}>
      {/* SLIM 64px ICON RAIL (Desktop only, 6 core icons, no heavy 14-item list, no duplicate +) */}
      {!isMobile && (
        <aside className="sticky top-0 h-screen max-h-[840px] w-16 shrink-0 border-r border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#12101D] flex flex-col items-center py-4 justify-between">
          <div className="flex flex-col items-center gap-4">
            <StakdMark className="h-9 w-9" />
            <nav className="flex flex-col items-center gap-1.5">
              {RAIL_NAV.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    onClick={() => {
                      setActiveNav(item.id);
                      onAction(`Switched to ${item.label}`);
                    }}
                    className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                      active
                        ? 'bg-[#EAE8FD] dark:bg-[#28224A] text-[#5F5296] dark:text-[#D6D6FF]'
                        : 'text-[#76728C] hover:bg-[#F3F2F8] dark:hover:bg-[#1C192E]'
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5" weight={active ? 'fill' : 'regular'} />
                  </button>
                );
              })}
            </nav>
          </div>
          <button
            type="button"
            title="Settings"
            onClick={() => onAction('Opened Settings')}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#76728C] hover:bg-[#F3F2F8] dark:hover:bg-[#1C192E]"
          >
            <Settings className="h-4.5 w-4.5" />
          </button>
        </aside>
      )}

      {/* MAIN COLUMN */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* TOP HEADER */}
        <header className="sticky top-0 z-20 border-b border-[#15102A]/[0.06] dark:border-white/[0.07] bg-[#F7F7FA]/92 dark:bg-[#0C0B14]/92 backdrop-blur-md">
          <div className={`mx-auto flex items-center justify-between gap-2 ${isMobile ? 'px-3.5 h-13' : 'max-w-[1160px] px-6 h-15'}`}>
            <div className="flex items-center gap-2 min-w-0">
              {isMobile && <StakdMark className="h-7 w-7 shrink-0" />}
              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-bold leading-tight truncate">
                  {isMobile ? `Hi ${LAB_SUMMARY.userName}` : `${LAB_SUMMARY.dateLabel} · ${LAB_SUMMARY.spaceName}`}
                </p>
                {isMobile && (
                  <p className="text-[10px] text-[#76728C] truncate">{LAB_SUMMARY.dateLabel}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <InAppPrivacyButton hideBalances={hideBalances} onToggle={onToggleHideBalances} />
              <InAppAlertButton onClick={() => onAction('Opened Notifications')} />
              {!isMobile && (
                <button
                  type="button"
                  onClick={() => onAction('Opened New Entry')}
                  className="ml-1 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#D6D6FF] hover:bg-[#C9C9FC] px-4 text-xs font-semibold text-[#34364A]"
                >
                  <Plus className="h-3.5 w-3.5" weight="bold" />
                  <span>Log Entry</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* WORKSPACE BODY */}
        <main className={`mx-auto w-full flex-1 ${isMobile ? 'px-3.5 pt-3 pb-4 space-y-3.5' : 'max-w-[1160px] px-6 py-6'}`}>
          {isMobile ? (
            <>
              {/* Mobile Borderless Balance Block */}
              <section className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#76728C]">
                      Ready Cash
                    </p>
                    <h1 className="font-display text-3xl font-bold tabular-nums tracking-tight">
                      {formatPeso(LAB_SUMMARY.liquidCash, hideBalances)}
                    </h1>
                  </div>
                  {showSafeToSpend && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EAE9FF] dark:bg-[#262045] px-3 py-1 text-[11px] font-semibold text-[#5F5296] dark:text-[#D6D6FF]">
                      <Sparkles className="h-3 w-3" />
                      Safe {formatPeso(LAB_SUMMARY.safeToSpend, hideBalances, true)}
                    </span>
                  )}
                </div>

                {/* 2 Pinned Daily Wallet Pills + Collapsible `+ 2 more` */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {mobileWallets.map((acc) => {
                    const active = filterAccountId === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setFilterAccountId(active ? null : acc.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full border pl-1.5 pr-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'border-[#5F5296] bg-[#ECEAFE] dark:bg-[#272047] text-[#5F5296] dark:text-[#D6D6FF]'
                            : 'border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#14121F]'
                        }`}
                      >
                        <AccountLogo
                          name={acc.name}
                          institution={acc.institution}
                          accountType={acc.type}
                          size="xs"
                        />
                        <span>{acc.name.split(' ')[0]}</span>
                        <strong className="tabular-nums">{formatPeso(acc.balance, hideBalances, true)}</strong>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-expanded={showAllWallets}
                    onClick={() => setShowAllWallets((s) => !s)}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#5F5296]/35 px-2.5 py-1 text-[11px] font-semibold text-[#5F5296] dark:text-[#D6D6FF]"
                  >
                    <span>{showAllWallets ? 'Less' : '+ 2 more'}</span>
                    <ChevronDown className={`h-3 w-3 transition-transform ${showAllWallets ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              </section>

              {/* Adaptive Right Now Card */}
              <AdaptiveRightNowCard />

              {/* Today / Yesterday Activity Feed */}
              <section className="rounded-[22px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold">Today & Yesterday</h2>
                  {filterAccountId && (
                    <button
                      type="button"
                      onClick={() => setFilterAccountId(null)}
                      className="text-[11px] font-semibold text-[#5F5296] dark:text-[#C4BFFF]"
                    >
                      All wallets
                    </button>
                  )}
                </div>
                {todayTx.length > 0 && (
                  <div className="space-y-0.5">
                    <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-[#76728C]">Today</p>
                    {todayTx.map((tx) => (
                      <ActivityRowCompact
                        key={tx.id}
                        tx={tx}
                        hideBalances={hideBalances}
                        onClick={() => onAction(`Opened ${tx.merchant}`)}
                      />
                    ))}
                  </div>
                )}
                {yesterdayTx.length > 0 && (
                  <div className="space-y-0.5 pt-1">
                    <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-[#76728C]">Yesterday</p>
                    {yesterdayTx.slice(0, 2).map((tx) => (
                      <ActivityRowCompact
                        key={tx.id}
                        tx={tx}
                        hideBalances={hideBalances}
                        onClick={() => onAction(`Opened ${tx.merchant}`)}
                      />
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : (
            /* DESKTOP 65 / 35 LAYOUT */
            <div className="grid grid-cols-12 gap-5 items-start">
              {/* Left 65% (8 cols): Adaptive "Right Now" Card directly over Recent Activity */}
              <div className="col-span-8 space-y-4">
                <AdaptiveRightNowCard />

                <div className="rounded-[24px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold">
                      {filterAccountId
                        ? `${LAB_ACCOUNTS.find((a) => a.id === filterAccountId)?.name} Timeline`
                        : 'Recent Activity'}
                    </h2>
                    <div className="flex items-center gap-3">
                      {filterAccountId && (
                        <button
                          type="button"
                          onClick={() => setFilterAccountId(null)}
                          className="text-xs font-semibold text-[#5F5296] dark:text-[#C4BFFF]"
                        >
                          Show all
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onAction('Opened full Transactions')}
                        className="text-xs font-semibold text-[#5F5296] dark:text-[#C4BFFF]"
                      >
                        See all
                      </button>
                    </div>
                  </div>

                  {todayTx.length > 0 && (
                    <div className="space-y-1">
                      <p className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-[#76728C]">
                        Today
                      </p>
                      {todayTx.map((tx) => (
                        <ActivityRowCompact
                          key={tx.id}
                          tx={tx}
                          hideBalances={hideBalances}
                          onClick={() => onAction(`Opened ${tx.merchant}`)}
                        />
                      ))}
                    </div>
                  )}

                  {yesterdayTx.length > 0 && (
                    <div className="space-y-1 pt-2 border-t border-[#15102A]/[0.05] dark:border-white/[0.06]">
                      <p className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-[#76728C]">
                        Yesterday
                      </p>
                      {yesterdayTx.map((tx) => (
                        <ActivityRowCompact
                          key={tx.id}
                          tx={tx}
                          hideBalances={hideBalances}
                          onClick={() => onAction(`Opened ${tx.merchant}`)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right 35% (4 cols): Ready Cash / Safe to Spend + Wallets + Quiet Net Worth spark pill */}
              <div className="col-span-4 space-y-4">
                <div className="rounded-[24px] border border-[#5F5296]/[0.14] dark:border-white/[0.09] bg-gradient-to-br from-[#F4F3FF] to-[#E8E7FF] dark:from-[#231D40] dark:to-[#161328] p-5 space-y-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5F5296] dark:text-[#C4BFFF]">
                      Ready Cash
                    </p>
                    <p className="mt-0.5 font-display text-3xl font-bold tabular-nums text-[#1E1F30] dark:text-white">
                      {formatPeso(LAB_SUMMARY.liquidCash, hideBalances)}
                    </p>
                  </div>
                  {showSafeToSpend && (
                    <div className="rounded-2xl bg-white/80 dark:bg-white/[0.08] px-3.5 py-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[#54526E] dark:text-white/75">Safe to Spend</span>
                        <strong className="tabular-nums font-bold text-[#1E1F30] dark:text-white">
                          {formatPeso(LAB_SUMMARY.safeToSpend, hideBalances)}
                        </strong>
                      </div>
                      <p className="mt-0.5 text-[10px] text-[#76728C] dark:text-[#C4BFFF]">
                        After {formatPeso(LAB_SUMMARY.billsBeforePayday, hideBalances)} bills · {LAB_SUMMARY.paydayLabel}
                      </p>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onAction('Opened Check balance')}
                      className="flex-1 rounded-xl bg-white/80 hover:bg-white py-2 text-xs font-semibold text-[#34364A]"
                    >
                      Check balance
                    </button>
                    <button
                      type="button"
                      onClick={() => onAction('Opened Split Payday')}
                      className="flex-1 rounded-xl bg-white/60 hover:bg-white py-2 text-xs font-semibold text-[#5F5296]"
                    >
                      Split Payday
                    </button>
                  </div>
                </div>

                {/* Compact Clickable Wallets */}
                <div className="rounded-[24px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-4 space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-bold">Wallets</span>
                    {filterAccountId && (
                      <button
                        type="button"
                        onClick={() => setFilterAccountId(null)}
                        className="text-[11px] font-semibold text-[#5F5296]"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <div className="space-y-1">
                    {LAB_ACCOUNTS.map((acc) => {
                      const active = filterAccountId === acc.id;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => setFilterAccountId(active ? null : acc.id)}
                          className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                            active ? 'bg-[#ECEAFE] dark:bg-[#272047]' : 'hover:bg-[#F7F6FC] dark:hover:bg-[#1B182C]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <AccountLogo
                              name={acc.name}
                              institution={acc.institution}
                              accountType={acc.type}
                              size="xs"
                            />
                            <span className="text-xs font-semibold truncate">{acc.name}</span>
                          </div>
                          <span className="text-xs font-bold tabular-nums">
                            {formatPeso(acc.balance, hideBalances)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quiet Net Worth Spark Pill */}
                <div className="rounded-[22px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-4 space-y-2">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <p className="text-[11px] text-[#76728C]">Net Worth</p>
                      <p className="font-display text-base font-bold tabular-nums">
                        {formatPeso(LAB_SUMMARY.netWorth, hideBalances)}
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold text-[#187954] dark:text-[#6EE7B7]">
                      {LAB_SUMMARY.netWorthPct}
                    </span>
                  </div>
                  <NetWorthSolidSpark height={40} />
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {isMobile && (
        <MobileBottomThumbNav
          items={MOBILE_TABS}
          activeId={activeNav}
          onSelect={(id) => {
            setActiveNav(id);
            onAction(`Switched to ${id}`);
          }}
          onPlus={() => onAction('Opened New Entry')}
          floating={true}
        />
      )}
    </div>
  );
};
